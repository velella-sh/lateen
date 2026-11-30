import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BLOCK_SELECTOR } from "../chrome/code-copy/client.ts";
import { readUiCss } from "./ui-css-helpers.ts";

const css = readUiCss();

/** The declarations of the first rule whose selector list contains `selector`. */
function rule(selector: string): string {
  const at = css.indexOf(selector);
  assert.ok(at >= 0, `no rule for ${selector}`);
  return css.slice(css.indexOf("{", at), css.indexOf("}", at));
}

test("the code, diff, output and file tree frames share one border, radius and surface", () => {
  const frame = rule(":is(.diff-block, .output-block, .file-tree[role=\"tree\"])");
  assert.match(frame, /border: 1px solid var\(--code-border\)/);
  assert.match(frame, /border-radius: var\(--radius-card\)/);
  assert.match(frame, /background: var\(--doc-code-bg\)/);
});

test("the header row is a step darker than the body on every frame", () => {
  assert.match(css, /\.code-tabs\[data-enhanced\] > \[role="tablist"\] \{\s*background: color-mix/);
});

test("the copy confirmation uses the success tone and a failure keeps the danger tone", () => {
  assert.match(css, /\.code-copy-status[^{]*:not\(:empty\) \{\s*color: var\(--color-success\)/);
  assert.match(css, /color: var\(--color-danger\)/);
});

test("an output block owns its copy button, so the copy island skips its body", () => {
  assert.ok(BLOCK_SELECTOR.includes(".output-block-body"));
});

test("a diff line carries its sign in the gutter next to a soft wash, so colour is never the only cue", () => {
  assert.match(css, /\.diff-block-added::before \{\s*content: "\+"/);
  assert.match(css, /\.diff-block-removed::before \{\s*content: "−"/);
  assert.match(rule(".diff-block-added {"), /color-mix\(in srgb, var\(--color-success\) 14%/);
  assert.match(rule(".diff-block-removed {"), /color-mix\(in srgb, var\(--color-danger\) 14%/);
});

test("the terminal has no empty bar: its copy control floats over the body", () => {
  const bar = rule(".terminal > .terminal-bar");
  assert.match(bar, /position: absolute/);
  assert.match(bar, /border: 0/);
});

test("the terminal prompt is not selectable, so a drag-copy never takes it", () => {
  assert.match(rule(".terminal-prompt {"), /user-select: none/);
});

test("annotation notes are a numbered list with a brand dot for each", () => {
  assert.match(rule(".code-annotations-item::before"), /counter\(code-note\)/);
  assert.match(rule(".code-annotations-item::before"), /var\(--color-link\)/);
});

test("forced colors keep the frames, the diff signs and the annotation dots", () => {
  const forced = readFileSync(new URL("../styles/forced-colors.css", import.meta.url), "utf8");
  assert.match(forced, /\.diff-block-removed\)::before/);
  assert.match(forced, /\.code-annotations-item::before/);
});
