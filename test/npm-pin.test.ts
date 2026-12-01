import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));

test("the CI npm pin matches packageManager and the lockfile carries an integrity hash", () => {
  const wanted = String(read("package.json").packageManager).replace(/^npm@/, "");
  assert.equal(read("tools/npm/package.json").dependencies.npm, wanted);
  const lock = read("tools/npm/package-lock.json");
  assert.equal(lock.packages["node_modules/npm"].version, wanted);
  assert.match(lock.packages["node_modules/npm"].integrity, /^sha512-/);
});
