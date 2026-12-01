import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { ComponentProps } from "@velella/mizzen/contracts";
import { renderToString } from "preact-render-to-string";
import bleed, { directive } from "../components/bleed/index.ts";

const css = readFileSync(new URL("../styles/src/components.css", import.meta.url), "utf8");

function render(props: Record<string, string>, html = "<table></table>"): string {
  return renderToString(bleed({ props, html, page: {}, site: {} } as unknown as ComponentProps) as never);
}

test("the directive is bleed", () => {
  assert.equal(directive, "bleed");
});

test("renders the body in a block with a side class", () => {
  assert.equal(render({}), '<div class="bleed bleed-both"><table></table></div>');
  assert.match(render({ side: "start" }), /bleed-start/);
  assert.match(render({ side: "end" }), /bleed-end/);
  assert.match(render({ side: "left" }), /bleed-both/);
});

test("growth uses logical properties only, so RTL reaches the correct side", () => {
  const block = css.slice(css.indexOf(".bleed {"), css.indexOf(".key-value {"));
  assert.match(block, /margin-inline:\s*calc\(-1 \* var\(--bleed-reach\)\)/);
  assert.match(block, /margin-inline-start:/);
  assert.match(block, /margin-inline-end:/);
  assert.doesNotMatch(block, /margin-(left|right)|\b(left|right):/);
});

test("it grows only on wide screens and stops at the gutter, never into the sidebar or table of contents", () => {
  assert.match(css, /@media screen and \(width > 74rem\)\s*\{[^}]*\.bleed\s*\{[^}]*--bleed-reach:\s*calc\(var\(--space-gutter-toc\) - var\(--space-4\)\)/);
});

test("print puts it back in the column", () => {
  assert.match(css, /@media print\s*\{[\s\S]*\.bleed\s*\{[^}]*margin-inline:\s*0/);
});
