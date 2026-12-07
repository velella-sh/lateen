import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  STUDIO_PRESETS,
  optionsYaml,
  overridesOf,
  parseStudioShare,
  studioShareFragment,
  studioShareUrl,
  type StudioPreset,
  type StudioShareState,
} from "../components/brand-studio/model.ts";
import { resolveBrand } from "../src/brand.ts";

interface Fixture {
  readonly name: string;
  readonly fragment: string;
  readonly canonical: string;
  readonly invalid: readonly string[];
  readonly state: StudioShareState | null;
  readonly yaml: string | null;
}

const document = JSON.parse(readFileSync(new URL("../docs/spec/theme-studio-share/fixtures.json", import.meta.url), "utf8")) as {
  version: number;
  cases: readonly Fixture[];
};
const spec = readFileSync(new URL("../docs/spec/theme-studio-share/v1.md", import.meta.url), "utf8");
const presets = Object.fromEntries(STUDIO_PRESETS.map((name) => {
  const { brand, problems } = resolveBrand({ preset: name });
  assert.ok(brand && typeof brand.accent === "string" && typeof brand.neutral === "string");
  assert.deepEqual(problems, []);
  return [name, brand];
})) as Record<string, StudioPreset>;

test("the fixture version and public parameter list are frozen", () => {
  assert.equal(document.version, 1);
  assert.ok(document.cases.length >= 8);
  assert.match(spec, /`\/theme-studio\/`/);
  for (const key of ["studio", "preset", "accent", "neutral", "radius", "density", "sans", "mono", "mode"]) {
    assert.match(spec, new RegExp(`\`${key}\``), `the spec names ${key}`);
  }
});

for (const fixture of document.cases) {
  test(fixture.name, () => {
    const restored = parseStudioShare(fixture.fragment, presets);
    assert.deepEqual(restored.state ?? null, fixture.state);
    assert.deepEqual(restored.invalid, fixture.invalid);
    assert.equal(restored.fragment, fixture.canonical);
    if (fixture.state === null || fixture.yaml === null) return;

    const selected = presets[fixture.state.preset];
    assert.ok(selected);
    const overrides = overridesOf(selected, fixture.state);
    assert.ok(overrides);
    assert.equal(optionsYaml(fixture.state.preset, overrides), fixture.yaml);
    if (fixture.canonical !== "") assert.equal(studioShareFragment(fixture.state, presets), fixture.canonical);
  });
}

test("a copied URL keeps the base path and other query values but removes the legacy preset", () => {
  const state = document.cases[0]?.state;
  assert.ok(state);
  const url = studioShareUrl("https://example.com/docs/theme-studio/?preset=clay&lang=en#old", state, presets);
  assert.equal(url, `https://example.com/docs/theme-studio/?lang=en${document.cases[0]?.canonical ?? ""}`);
});
