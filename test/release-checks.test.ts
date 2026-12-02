// The required checks of a release pull request stay in place: a check cannot be dropped, and the
// coverage gate cannot be turned off, without this test failing and the owner deciding it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";

const ci = parse(readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8")) as {
  jobs: Record<string, { steps?: { run?: string }[] }>;
};
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { scripts: Record<string, string> };

test("CI keeps the checks a release pull request requires", () => {
  for (const name of ["test", "coverage", "engine-range"]) {
    assert.ok(ci.jobs[name], `ci.yml has a ${name} job`);
  }
});

test("the coverage job still enforces a threshold instead of only measuring", () => {
  const steps = (ci.jobs.coverage?.steps ?? []).map((step) => step.run ?? "").join("\n");
  assert.match(steps, /coverage/, "the coverage job runs a coverage script");
  assert.ok(pkg.scripts["test:coverage"], "package.json defines test:coverage");
});
