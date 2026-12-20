import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { API_CASE_NAMES, previousVersion } from "./api-stability.ts";
import { README_CASE_NAMES } from "./readme-assets.ts";
import { STARTER_CASE } from "./starter-previews.ts";
import { READER_JOURNEY_CASE } from "./reader-journey.ts";
import { CASES } from "./cases.ts";
import { ledgerProblems, changelogProblems, type FeatureLedger } from "./ledger.ts";
import { root } from "../integration-helpers.ts";

const ledger = JSON.parse(readFileSync(join(root, "test/acceptance/features.json"), "utf8")) as FeatureLedger;
const externalCases = [...API_CASE_NAMES, ...README_CASE_NAMES, STARTER_CASE, READER_JOURNEY_CASE];

test("every shipped feature has an executable case and every deferred feature a reason", () => {
  assert.deepEqual(ledgerProblems(ledger, CASES, externalCases), []);
  assert.ok(ledger.shipped.length > 0, "the ledger ships no feature");
  assert.ok(ledger.deferred.length > 0, "the ledger defers no feature");
});

test("the changelog does not list a deferred feature as shipped", () => {
  const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
  assert.deepEqual(changelogProblems(ledger, changelog), []);
});

test("a shipped feature may name a case outside CASES only when it is passed in", () => {
  assert.equal(ledgerProblems(ledger, CASES).length, externalCases.length);
});

test("the previous version is the highest published release below the current one", () => {
  const published = ["0.2.4", "0.2.5", "0.2.10", "0.3.0-beta.1", "0.2.6", "0.3.0"];
  assert.equal(previousVersion(published, "0.2.6"), "0.2.5");
  assert.equal(previousVersion(published, "0.3.0"), "0.2.10");
  assert.equal(previousVersion(["0.2.6"], "0.2.6"), undefined);
  assert.equal(previousVersion([], "0.2.6"), undefined);
});
