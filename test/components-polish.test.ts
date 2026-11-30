import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { numberMarkup } from "../components/steps/index.ts";

const SRC = new URL("../styles/src/", import.meta.url).pathname;
const FOCUS_HOMES = new Set(["components.css", "primitives.css"]);
const css = (name: string): string => readFileSync(join(SRC, name), "utf8");

test("only components.css and primitives.css own a :focus-visible rule", () => {
  const offenders = readdirSync(SRC)
    .filter((name) => name.endsWith(".css") && !FOCUS_HOMES.has(name))
    .filter((name) => css(name).includes(":focus-visible"));
  assert.deepEqual(offenders, []);
});

test("one focus recipe and the surface classes live in primitives.css", () => {
  const primitives = css("primitives.css");
  for (const cls of [".surface", ".surface-raised", ".surface-interactive"]) {
    assert.ok(primitives.includes(cls), `${cls} is defined`);
  }
  assert.ok(/(^|\n)\s*:focus-visible\s*\{/.test(css("components.css")), "the global focus ring is defined");
});

test("every pill kind shares one recipe", () => {
  const primitives = css("primitives.css");
  assert.match(primitives, /:is\(\.pill, \.badge, \.status, \.version-badge, \.tested-chip, \.tag\)/);
});

test("a step number keeps its word screen-reader-only around the digits", () => {
  const html = numberMarkup(2, "en");
  assert.match(html, /<span class="step-word">Step <\/span>/);
  assert.match(html, /<span class="step-digit">2<\/span>/);
});
