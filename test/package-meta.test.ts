// What npm shows about the package: the approved description, homepage and keywords.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { description: string; homepage: string; keywords: string[] };

test("the keywords are the approved list, in order", () => {
  assert.deepEqual(pkg.keywords, ["docs", "documentation", "docs-theme", "theme", "rtl", "accessibility", "ai-agents", "mizzen", "velella"]);
});

test("the description and the homepage are the approved ones", () => {
  assert.equal(pkg.description, "A docs theme for people and agents, built on Mizzen.");
  assert.equal(pkg.homepage, "https://velella.sh/lateen/");
});
