import assert from "node:assert/strict";
import { test } from "node:test";
import { judge } from "../scripts/scorecard-gate.ts";

test("a score of 7 or more passes", () => {
  assert.equal(judge(7, "0.2.7", undefined).ok, true);
  assert.equal(judge(8.4, "0.2.7", undefined).ok, true);
});

test("a lower score stops the release without an accepted gap", () => {
  assert.equal(judge(6.9, "0.2.7", undefined).ok, false);
  assert.equal(judge(6.9, "0.2.7", { version: "0.2.6", reason: "old" }).ok, false, "another version's gap does not count");
  assert.equal(judge(6.9, "0.2.7", { version: "0.2.7", reason: " " }).ok, false, "a gap needs a reason");
});

test("a lower score passes with the maintainer's accepted gap for this version", () => {
  const verdict = judge(6.2, "0.2.7", { version: "0.2.7", reason: "branch protection pending" });
  assert.equal(verdict.ok, true);
  assert.match(verdict.message, /branch protection pending/);
});

test("a missing score never passes", () => {
  assert.equal(judge(undefined, "0.2.7", undefined).ok, false);
  assert.equal(judge(Number.NaN, "0.2.7", undefined).ok, false);
});
