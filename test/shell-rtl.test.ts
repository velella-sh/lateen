// The shell in right-to-left pages (#1307): every arrow, chevron, marker, sticky column, and the
// drawer side follows the reading direction. The rules live in CSS, so the test reads the source
// sheet: shell rules use logical properties, and each directional glyph has a mirror rule.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readUiCss } from "./ui-css-helpers.ts";

const css = readUiCss();
const SHELL_FILES = ["chrome.css", "navigation.css", "responsive.css", "document.css"] as const;

function ruleBodies(source: string): { selector: string; body: string }[] {
  const out: { selector: string; body: string }[] = [];
  for (const match of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    out.push({ selector: match[1]!.trim(), body: match[2]! });
  }
  return out;
}

test("shell rules name no physical side except the logo and the reading bar's origin", () => {
  const physical = /(?:^|[;\s])(?:margin|padding|border)-(?:left|right)\s*:|(?:^|[;\s])(?:left|right)\s*:|text-align\s*:\s*(?:left|right)/;
  // The brand mark is a drawn logo, which never mirrors; the reading bar's origin is set per direction.
  const allowed = /^\s*\.(?:brand-mark::after|progress)\b/;
  const offenders: string[] = [];
  for (const file of SHELL_FILES) {
    const source = readFileSync(new URL(`../styles/src/${file}`, import.meta.url), "utf8");
    for (const { selector, body } of ruleBodies(source)) {
      if (physical.test(body) && !allowed.test(selector)) offenders.push(`${file}: ${selector.replace(/\s+/g, " ")}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test("the pager, breadcrumb, and home arrows mirror in right-to-left pages", () => {
  assert.match(css, /\[dir="rtl"\]\s*:is\([^)]*\.pager-arrow[^)]*\.breadcrumb-sep[^)]*\)\s*\{\s*transform:\s*scaleX\(-1\)/);
});

test("the sidebar and table-of-contents chevrons point to the reading end in right-to-left pages", () => {
  assert.match(css, /summary:dir\(rtl\)::after\s*\{\s*rotate:\s*135deg/);
});

test("the drawer opens from the reading-order edge and slides from it", () => {
  assert.match(css, /\.drawer\[data-enhanced\]\s*\{[^}]*inset-inline:\s*0 auto/);
  assert.match(css, /\.drawer\[data-enhanced\]:dir\(rtl\)\s*\{\s*translate:\s*100% 0/);
  assert.match(css, /\.drawer\[data-enhanced\]\[open\]:dir\(rtl\)\s*\{\s*translate:\s*100% 0/);
});

test("the reading bar fills from the right edge in right-to-left pages", () => {
  assert.match(css, /\[dir="rtl"\]\s*\.progress\s*\{\s*transform-origin:\s*right center/);
  assert.match(css, /\.progress\s*\{[^}]*inset-inline-start:\s*0/);
});

test("the language list opens toward the reading end in right-to-left pages", () => {
  assert.match(css, /\[dir="rtl"\]\s*\.language-switcher-list/);
});
