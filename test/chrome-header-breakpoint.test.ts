import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../styles/src/chrome.css", import.meta.url), "utf8");

// The deployed smoke test found a tablet width (768px) with no theme toggle and no menu button: the menu button
// showed below 768px while the toggle hid at 768px and under. Both must cut at the same strict width.
test("the menu button and the hidden theme toggle share one breakpoint", () => {
  const menu = /@media \(width < (\d+)px\) \{\s*\.site-header \.shell-menu:not\(\[hidden\]\)/.exec(css);
  assert.ok(menu, "the menu button has a width media query");
  const toggle = /@media \(width < (\d+)rem\) \{[^@]*?\[data-js\] \.site-header \.theme-toggle \{\s*display: none;/.exec(css);
  assert.ok(toggle, "the theme toggle hides under a strict width media query");
  assert.equal(Number(menu[1]), Number(toggle[1]) * 16);
  assert.ok(!/@media \(max-width: 48rem\) \{\s*\/\* Keep the compact/.test(css), "no inclusive 48rem query hides the toggle at 768px");
});
