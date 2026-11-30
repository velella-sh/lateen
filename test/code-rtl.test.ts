import assert from "node:assert/strict";
import { test } from "node:test";
import { readUiCss } from "./ui-css-helpers.ts";

const css = readUiCss();

/** The declarations of the first rule whose selector list contains `selector`. */
function rule(selector: string): string {
  const at = css.indexOf(selector);
  assert.ok(at >= 0, `no rule for ${selector}`);
  return css.slice(css.indexOf("{", at), css.indexOf("}", at));
}

test("code text stays left to right on a right-to-left page", () => {
  assert.match(rule(".diff-block-lines {"), /direction: ltr/);
  assert.match(rule(".file-tree-row {"), /direction: ltr/);
  assert.match(rule(".code-title-name {"), /direction: ltr/);
});

test("the header row, the tab strip and the gutter use logical properties, so they mirror", () => {
  const header = rule(":is(.code-copy-bar, .terminal-bar, .api-reference-example > figcaption) {");
  assert.match(header, /padding-inline:/);
  const terminal = rule(".terminal > .terminal-bar");
  assert.match(terminal, /inset-inline-end/);
  assert.doesNotMatch(terminal, /\bright:|\bleft:/);
  assert.match(rule(".diff-block-line {"), /padding-inline:/);
});

test("line numbers and code text are never mirrored", () => {
  assert.doesNotMatch(rule(".code .line[data-line] {"), /direction: rtl|scaleX\(-1\)/);
});
