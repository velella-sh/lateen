import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";
import { compareReports } from "../scripts/api-compare.ts";
import { buildReport, staleReason } from "../scripts/api-report.ts";
import { rmSync, tempTree, themeFixture } from "./helpers/api-fixture.ts";

const LEVELS = { stable: ["component:alpha", "option:known", "option:known.child"], internal: [] };
const ROOT = new URL("../", import.meta.url).pathname;

/** The fixture report before and after its `known.child` option is removed. */
function removal() {
  const before = tempTree(themeFixture());
  const after = tempTree(themeFixture({ "schema/options.schema.json": JSON.stringify({ properties: { known: {} } }) }));
  try {
    return { base: buildReport(before, [], LEVELS), head: buildReport(after, [], LEVELS) };
  } finally {
    rmSync(before, { recursive: true });
    rmSync(after, { recursive: true });
  }
}

test("the committed API report is current, and a stale one names the command that refreshes it", () => {
  assert.equal(staleReason(ROOT), undefined, "run `npm run api:report` and commit api/lateen.api.json");
  const root = tempTree(themeFixture({ "api/lateen.api.json": "{}\n" }));
  try {
    assert.match(staleReason(root) ?? "", /api\/lateen\.api\.json is stale\. Run `npm run api:report`/);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test("a missing report and a level map entry for a removed item are reported", () => {
  const missing = tempTree(themeFixture());
  const stale = tempTree(themeFixture({ "api/levels.json": JSON.stringify({ stable: ["option:gone"], internal: [] }) }));
  try {
    assert.match(staleReason(missing) ?? "", /api\/lateen\.api\.json is missing/);
    assert.match(staleReason(stale) ?? "", /option:gone/);
  } finally {
    rmSync(missing, { recursive: true });
    rmSync(stale, { recursive: true });
  }
});

test("removing a stable option without a deprecation record fails with the item's name", () => {
  const { base, head } = removal();
  const violations = compareReports(base, head, []);
  assert.deepEqual(violations.map((violation) => violation.item), ["option:known.child"]);
  assert.match(violations[0]?.reason ?? "", /option:known\.child was removed without a deprecation record/);
});

test("a removal is allowed after a release with a deprecation record and a changelog fragment that names it", () => {
  const { base, head } = removal();
  const announced = {
    ...base,
    items: base.items.map((item) => (item.id === "option:known.child" ? { ...item, deprecated: { since: "0.2.6", removedIn: "0.2.7" } } : item)),
  };
  assert.equal(compareReports(announced, head, ["Remove `option:known.child`."]).length, 0);
  const noFragment = compareReports(announced, head, ["Something else."]);
  assert.match(noFragment[0]?.reason ?? "", /no changelog fragment in changelog\.d names it/);
});

test("a stable item that lost its level fails, and an addition or a change to an experimental item does not", () => {
  const { base, head } = removal();
  const lowered = { ...base, items: base.items.map((item) => (item.id === "component:alpha" ? { ...item, level: "experimental" as const } : item)) };
  assert.deepEqual(compareReports(base, lowered).map((violation) => violation.item), ["component:alpha"]);
  assert.equal(compareReports(head, base).length, 0, "adding an item is not breaking");
  const experimental = { ...base, items: base.items.filter((item) => item.id !== "layout:main") };
  assert.equal(compareReports({ ...base, items: base.items.map((item) => (item.id === "layout:main" ? { ...item, level: "experimental" as const } : item)) }, experimental).length, 0);
});

test("CI compares the report with the base branch and runs the staleness check through npm test", () => {
  const workflow = parse(readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8")) as {
    jobs: Record<string, { if?: string; steps: { run?: string }[] }>;
  };
  const job = workflow.jobs["api-compat"];
  assert.ok(job, "ci.yml has an api-compat job");
  assert.match(job.if ?? "", /pull_request/);
  const commands = job.steps.map((step) => step.run ?? "").join("\n");
  assert.match(commands, /scripts\/api-compare\.ts --base base\/api\/lateen\.api\.json --head head\/api\/lateen\.api\.json --fragments head\/changelog\.d/);
});
