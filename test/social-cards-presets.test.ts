// Every card is readable on every preset: the text and footer reach 4.5:1 against what they sit on, in all nine
// presets, and a build with each preset draws the Latin, Persian, Arabic and Hebrew cards without a missing glyph.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { test } from "node:test";
import { presetNames } from "../src/brand.ts";
import { contrast, parseHex } from "../src/color.ts";
import { resolveSocial } from "../src/social.ts";
import { build, root, tempDir } from "./integration-helpers.ts";
import { withoutComments } from "./helpers/svg-comments.ts";

const PRESETS = presetNames();

const ratio = (a: string | undefined, b: string | undefined): number => {
  const first = a === undefined ? undefined : parseHex(a);
  const second = b === undefined ? undefined : parseHex(b);
  assert.ok(first !== undefined && second !== undefined, `${a} on ${b}`);
  return contrast(first, second);
};

/** The text colour and the surface it is drawn on, for each template, read from the template itself. */
function pairs(template: string, tokens: Record<string, string | undefined>): Array<[string, number]> {
  const svg = withoutComments(readFileSync(join(root, "social", `${template}.svg`), "utf8"));
  const colour = (name: string): string | undefined => tokens[name.replace(/^token\(|\)$/g, "")];
  const rects = [...svg.matchAll(/<rect[^>]*fill="(token\(color-[a-z-]+\))"/g)].map((match) => match[1] ?? "");
  const surface = svg.includes("color-surface-raised") ? "token(color-surface-raised)" : (rects[0] ?? "");
  return [...svg.matchAll(/<text[^>]*fill="(token\(color-[a-z-]+\))"/g)].map((match) => {
    const text = match[1] ?? "";
    const under = text === "token(color-on-brand)" ? "token(color-brand)" : surface;
    return [`${text} on ${under}`, ratio(colour(text), colour(under))];
  });
}

test("there are nine presets and a default to check", () => {
  assert.equal(PRESETS.length, 9);
});

for (const preset of [undefined, ...PRESETS]) {
  test(`every card's text reaches 4.5:1 on the ${preset ?? "default"} preset`, () => {
    const { tokens } = resolveSocial(preset === undefined ? {} : { preset });
    for (const template of ["default", "doc", "record", "home"]) {
      const found = pairs(template, tokens);
      assert.ok(found.length >= 2, `${template} has text to check`);
      for (const [label, value] of found) assert.ok(value >= 4.5, `${template}: ${label} is ${value.toFixed(2)}:1 on ${preset ?? "default"}`);
    }
  });
}

const CARDS = [
  "assets/social/doc.png",
  "assets/social/index.png",
  "assets/social/record/tide-gauge.png",
  ...["fa", "ar", "he"].flatMap((lang) => [`assets/social/${lang}.png`, `assets/social/${lang}/doc.png`, `assets/social/${lang}/record/tide-gauge.png`]),
  ...["en", "fa", "ar", "he"].map((lang) => `assets/social/long/${lang}.png`),
];
const MIZZEN = join(root, "node_modules/@velella/mizzen/bin/mizzen.js");

/** Builds the fixture on a preset, without the page that is meant to be truncated, and returns what the engine said. */
function buildOn(preset: string): { out: string; report: string } {
  const source = tempDir("lateen-social-source-");
  const out = tempDir("lateen-social-out-");
  cpSync(join(root, "fixtures/social-cards"), source, { recursive: true, filter: (path) => !path.includes(`${sep}.mizzen`) && !path.includes(`${sep}extreme`) });
  appendFileSync(join(source, "mizzen.yml"), `theme:\n  options:\n    preset: ${preset}\n`);
  const run = spawnSync(process.execPath, [MIZZEN, "build", source, "--out", out, "--theme", root], { encoding: "utf8", env: { ...process.env, NODE_V8_COVERAGE: "" } });
  assert.equal(run.status, 0, run.stderr || run.stdout);
  return { out, report: `${run.stdout}${run.stderr}` };
}

for (const preset of PRESETS) {
  test(`the ${preset} preset draws every card, in every script, without a missing glyph or a truncated title`, () => {
    const { out, report } = buildOn(preset);
    for (const card of CARDS) {
      assert.ok(existsSync(join(out, card)), `${card} was not drawn`);
      assert.equal(readFileSync(join(out, card)).subarray(1, 4).toString("latin1"), "PNG", card);
    }
    assert.doesNotMatch(report, /social\.missing-glyph/, "a title used a glyph the card fonts lack");
    assert.doesNotMatch(report, /social\.truncated/, "a title did not fit its slot");
  });
}

test("a title longer than its slot is shortened and reported, not silently cut", () => {
  const site = build("social-cards");
  assert.ok(existsSync(join(site.out, "assets/social/extreme/en.png")));
  const run = spawnSync(process.execPath, [MIZZEN, "build", join(root, "fixtures/social-cards"), "--out", tempDir("lateen-social-extreme-"), "--theme", root], { encoding: "utf8", env: { ...process.env, NODE_V8_COVERAGE: "" } });
  assert.match(`${run.stdout}${run.stderr}`, /social\.truncated[\s\S]*\/extreme\/en\//);
  assert.doesNotMatch(`${run.stdout}${run.stderr}`, /social\.truncated[^\n]*\/long\//);
});
