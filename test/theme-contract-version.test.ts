import assert from "node:assert/strict";
import { test } from "node:test";
import { THEME_CONTRACT_MAJOR, THEME_CONTRACT_MINOR } from "@velella/mizzen/contracts";
import { theme } from "../src/index.ts";

// Mirrors the engine's rule: a different major, or a minor newer than the engine's, is
// `theme.contract-unsupported`. The engine reads `theme.contract` from the manifest.
function supported(range: { major: number; minMinor?: number }, major: number, minor: number): boolean {
  return range.major === major && (range.minMinor ?? 0) <= minor;
}

test("the theme declares a contract range the installed engine implements", () => {
  assert.deepEqual(theme.contract, { major: 1, minMinor: 1 });
  assert.equal(supported(theme.contract, THEME_CONTRACT_MAJOR, THEME_CONTRACT_MINOR), true);
});

test("an engine with another major or an older minor is not supported", () => {
  assert.equal(supported(theme.contract, THEME_CONTRACT_MAJOR + 1, THEME_CONTRACT_MINOR), false);
  assert.equal(supported(theme.contract, THEME_CONTRACT_MAJOR, 0), false);
});
