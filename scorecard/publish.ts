// Publishes one scorecard run into the docs site: `node scorecard/publish.ts <report folder>`.
// The page reads `site/_data/scorecard/latest.json`; every number links to the raw files copied under
// `site/scorecard/reports/<run id>/`; the badge is `site/scorecard/badge.json`. Until the owner has
// approved the competitor setups (`scorecard/approval.json`), only the Lateen row is published, and none
// of the other rows' raw files are copied.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { schemaAt, writeReport } from "../scripts/report.ts";
import { totalsOf, type ScorecardReport, type Totals } from "../src/scorecard-report.ts";
import { badgeOf } from "./badge.ts";

export const root = fileURLToPath(new URL("../", import.meta.url));

export interface Approval {
  readonly approved: boolean;
}

export function approvalAt(file: string): Approval {
  const data = JSON.parse(readFileSync(file, "utf8")) as { approved?: unknown; by?: unknown; date?: unknown };
  if (typeof data.approved !== "boolean") throw new Error(`${file}: "approved" must be true or false`);
  if (data.approved && (typeof data.by !== "string" || data.by === "" || typeof data.date !== "string" || data.date === "")) {
    throw new Error(`${file}: an approval records who approved it ("by") and when ("date")`);
  }
  return { approved: data.approved };
}

export interface PublishOptions {
  /** The site folder; defaults to the repository's `site`. */
  readonly siteDir?: string;
  readonly approvalFile?: string;
}

/** The numbers a chart directive reads: one row per site, in the table's order. */
export function chartsOf(report: Pick<ScorecardReport, "sites">): Record<string, { site: string; value: number }[]> {
  const rows = (pick: (totals: Totals) => number | undefined): { site: string; value: number }[] =>
    report.sites.flatMap((site) => {
      const value = pick(totalsOf(site));
      return value === undefined ? [] : [{ site: site.label, value }];
    });
  return { js: rows((totals) => totals.js), css: rows((totals) => totals.css), performance: rows((totals) => totals.performance?.median) };
}

export function publish(reportDir: string, options: PublishOptions = {}): { id: string; shown: string[] } {
  const siteDir = options.siteDir ?? join(root, "site");
  const approval = approvalAt(options.approvalFile ?? join(root, "scorecard/approval.json"));
  const file = join(reportDir, "report.json");
  if (!existsSync(file)) throw new Error(`${file} is missing: run node scorecard/run.ts first`);
  const full = JSON.parse(readFileSync(file, "utf8")) as ScorecardReport;
  const shown = full.sites.filter((site) => approval.approved || site.name === "lateen");
  if (!shown.some((site) => site.name === "lateen")) throw new Error("the report has no Lateen row");
  const report = { ...full, sites: shown };
  const schema = schemaAt("scorecard.schema.json");

  const runDir = join(siteDir, "scorecard/reports", full.id);
  rmSync(runDir, { recursive: true, force: true });
  for (const site of shown) {
    for (const raw of [site.axe.raw, site.size.raw, site.lighthouse.raw, site.noJs.raw, site.rtl.raw]) {
      const from = join(reportDir, raw);
      if (!existsSync(from)) throw new Error(`the raw report ${raw} of ${site.name} is missing from ${reportDir}`);
      mkdirSync(dirname(join(runDir, raw)), { recursive: true });
      cpSync(from, join(runDir, raw));
    }
  }
  writeReport(join(runDir, "report.json"), schema, report);
  writeReport(join(siteDir, "_data/scorecard/latest.json"), schema, report);
  writeFileSync(join(siteDir, "_data/scorecard/charts.json"), `${JSON.stringify(chartsOf(report), null, 2)}\n`);
  mkdirSync(join(siteDir, "scorecard"), { recursive: true });
  writeFileSync(join(siteDir, "scorecard/badge.json"), `${JSON.stringify(badgeOf(report), null, 2)}\n`);
  return { id: full.id, shown: shown.map((site) => site.name) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const dir = process.argv[2];
    if (dir === undefined) throw new Error("usage: node scorecard/publish.ts <report folder>");
    const result = publish(isAbsolute(dir) ? dir : join(root, dir));
    console.log(`published ${result.id} with ${result.shown.join(", ")}`);
  } catch (error) {
    console.error(`FAIL: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}
