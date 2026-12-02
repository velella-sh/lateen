import assert from "node:assert/strict";
import { test } from "node:test";
import { registryReadme } from "./acceptance/readme-assets.ts";

test("the registry README is the package document's for the latest version", () => {
  const packument = { readme: "latest", "dist-tags": { latest: "0.2.7" }, versions: { "0.2.7": {} } };
  assert.equal(registryReadme(packument, "0.2.7"), "latest");
});

test("an older version without its own README has none, and its own README wins when present", () => {
  const packument = { readme: "latest", "dist-tags": { latest: "0.2.7" }, versions: { "0.2.6": {}, "0.2.5": { readme: "old" } } };
  assert.equal(registryReadme(packument, "0.2.6"), undefined);
  assert.equal(registryReadme(packument, "0.2.5"), "old");
});
