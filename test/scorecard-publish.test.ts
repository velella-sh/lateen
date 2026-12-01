import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { approvalAt, chartsOf, publish } from "../scorecard/publish.ts";
import type { ScorecardReport } from "../src/scorecard-report.ts";
import { fixtureReport } from "./scorecard-fixture.ts";

function setup(approval: Record<string, unknown>) {
  const dir = mkdtempSync(join(tmpdir(), "publish-"));
  const report = fixtureReport();
  const reportDir = join(dir, "report");
  mkdirSync(reportDir);
  writeFileSync(join(reportDir, "report.json"), JSON.stringify(report));
  for (const site of report.sites) {
    for (const raw of [site.axe.raw, site.size.raw, site.lighthouse.raw, site.noJs.raw, site.rtl.raw]) {
      mkdirSync(dirname(join(reportDir, raw)), { recursive: true });
      writeFileSync(join(reportDir, raw), "{}");
    }
  }
  const approvalFile = join(dir, "approval.json");
  writeFileSync(approvalFile, JSON.stringify(approval));
  const siteDir = join(dir, "site");
  mkdirSync(siteDir);
  return { dir, reportDir, approvalFile, siteDir, id: report.id };
}

test("without approval only the Lateen row and its raw files are published", () => {
  const { dir, reportDir, approvalFile, siteDir, id } = setup({ approved: false });
  try {
    const result = publish(reportDir, { siteDir, approvalFile });
    assert.deepEqual(result.shown, ["lateen"]);
    const latest = JSON.parse(readFileSync(join(siteDir, "_data/scorecard/latest.json"), "utf8")) as ScorecardReport;
    assert.deepEqual(latest.sites.map((site) => site.name), ["lateen"]);
    assert.ok(existsSync(join(siteDir, "scorecard/reports", id, "raw/lateen/axe.json")));
    assert.ok(!existsSync(join(siteDir, "scorecard/reports", id, "raw/other")));
    assert.doesNotMatch(readFileSync(join(siteDir, "scorecard/reports", id, "report.json"), "utf8"), /"other"/);
    assert.ok(existsSync(join(siteDir, "scorecard/badge.json")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("with a recorded approval every site is published", () => {
  const { dir, reportDir, approvalFile, siteDir } = setup({ approved: true, by: "a maintainer", date: "2026-12-01" });
  try {
    assert.deepEqual(publish(reportDir, { siteDir, approvalFile }).shown, ["lateen", "other"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an approval must say who gave it and when", () => {
  const { dir, approvalFile } = setup({ approved: true });
  try {
    assert.throws(() => approvalAt(approvalFile), /records who approved/);
    writeFileSync(approvalFile, JSON.stringify({ approved: "yes" }));
    assert.throws(() => approvalAt(approvalFile), /true or false/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a missing raw report or a missing report fails instead of publishing a number with no source", () => {
  const { dir, reportDir, approvalFile, siteDir } = setup({ approved: false });
  try {
    rmSync(join(reportDir, "raw/lateen/rtl.json"));
    assert.throws(() => publish(reportDir, { siteDir, approvalFile }), /raw\/lateen\/rtl\.json/);
    assert.throws(() => publish(join(dir, "nothing"), { siteDir, approvalFile }), /report\.json is missing/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the chart data has one value per site, in the table's order", () => {
  const charts = chartsOf(fixtureReport() as unknown as ScorecardReport);
  assert.deepEqual(charts.js?.map((row) => row.site), ["Lateen", "Other"]);
  assert.equal(charts.js?.[0]?.value, 40000);
  assert.equal(charts.performance?.[0]?.value, 96);
});

test("the committed approval keeps competitors hidden until the maintainers say otherwise", () => {
  const committed = approvalAt(new URL("../scorecard/approval.json", import.meta.url).pathname);
  assert.equal(committed.approved, false);
});
