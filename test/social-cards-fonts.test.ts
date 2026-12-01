// The card fonts are WOFF files subset to what a title needs: one bold face for each script. The renderer reads
// TTF, OTF and WOFF, not WOFF2, and every font ships with its licence.
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { test } from "node:test";
import { SOCIAL_FONTS } from "../src/social.ts";

const at = (path: string): URL => new URL(`../${path}`, import.meta.url);

test("there is one font for each script", () => {
  assert.equal(SOCIAL_FONTS.length, 3);
});

for (const path of SOCIAL_FONTS) {
  test(`${path} is a WOFF font with a licence beside it`, () => {
    const bytes = readFileSync(at(path));
    assert.equal(bytes.subarray(0, 4).toString("latin1"), "wOFF", "the renderer reads WOFF, not WOFF2");
    assert.ok(existsSync(at(`${dirname(path)}/LICENSE`)), "the font's licence ships with it");
  });

  test(`${path} is subset`, () => {
    assert.ok(statSync(at(path)).size < 40 * 1024, "a subset face is small; do not ship a full family");
  });
}

test("the card fonts together stay under 64 KiB", () => {
  const total = SOCIAL_FONTS.reduce((sum, path) => sum + statSync(at(path)).size, 0);
  assert.ok(total < 64 * 1024, `${total} bytes`);
});
