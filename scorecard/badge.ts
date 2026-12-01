// The shields.io endpoint for the scorecard: `site/scorecard/badge.json`, read by
// https://img.shields.io/endpoint?url=… . It states Lateen's own row only, so it never names a competitor.
import type { ScorecardReport } from "../src/scorecard-report.ts";
import { totalsOf } from "../src/scorecard-report.ts";

export interface Badge {
  readonly schemaVersion: 1;
  readonly label: string;
  readonly message: string;
  readonly color: "brightgreen" | "yellow" | "red";
}

/** The badge for a report: serious and critical axe elements, then right-to-left and no-JavaScript checks passed. */
export function badgeOf(report: Pick<ScorecardReport, "sites">): Badge {
  const lateen = report.sites.find((site) => site.name === "lateen");
  if (lateen === undefined) throw new Error("the report has no Lateen row, so there is nothing to badge");
  const totals = totalsOf(lateen);
  const clean = totals.nodes === 0 && totals.rtl.ok === totals.rtl.total;
  const message = `${totals.nodes} axe findings · RTL ${totals.rtl.ok}/${totals.rtl.total} · no-JS ${totals.noJs.ok}/${totals.noJs.total}`;
  return { schemaVersion: 1, label: "scorecard", message, color: clean ? (totals.noJs.ok === totals.noJs.total ? "brightgreen" : "yellow") : "red" };
}
