import { h } from "preact";
import type { Component } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { commitHref, formatNumber } from "../../src/report.ts";
import {
  behindOf,
  scorecardReportOf,
  totalsOf,
  type MeasureId,
  type Range,
  type Row,
  type ScorecardReport,
  type ScorecardSite,
} from "../../src/scorecard-report.ts";
import { baseOf, withBase } from "../../src/url.ts";

/** The Markdown directive this component handles: `::scorecard-report{from=scorecard/latest part=results}`. */
export const directive = "scorecard-report";

/** Default key in `site.data` when the directive names no `from`. */
export const DEFAULT_FROM = "scorecard/latest";

export const OPTIONS = ["from", "part"] as const;

/** The parts a page can ask for: the results table, the check rows behind it, or the tool versions. */
export const PARTS = ["results", "checks", "versions"] as const;
export type Part = (typeof PARTS)[number];

export const CLASS = "scorecard-report";

export type ScorecardReportProps = {
  /** Dot- or slash-separated key in `site.data` that holds the report; defaults to `scorecard/latest`. */
  readonly from?: string;
  /** `results` (default), `checks` or `versions`. */
  readonly part?: string;
};

/** Where a published report's raw files live: next to the page, under the run's id. */
export function rawHref(base: string, report: ScorecardReport, raw: string): string {
  return withBase(base, `/scorecard/reports/${report.id}/${raw}`);
}

/** A table inside a keyboard-scrollable region. */
function table(label: string, head: readonly string[], rows: readonly (readonly unknown[])[]) {
  return h(
    "div",
    { class: `${CLASS}-scroll`, role: "region", "aria-label": label, tabIndex: 0 },
    h(
      "table",
      { class: `${CLASS}-table` },
      h("caption", { class: `${CLASS}-caption` }, label),
      h("thead", null, h("tr", null, ...head.map((text) => h("th", { scope: "col" }, text)))),
      h("tbody", null, ...rows.map((cells, index) => h("tr", null, ...cells.map((cell, column) => (column === 0 ? h("th", { scope: "row" }, cell as never) : h("td", null, cell as never)))))),
    ),
  );
}

function link(href: string, text: string) {
  return h("a", { href, dir: "ltr" }, text);
}

/** `median (min to max)` in the page language's digits, linked to the raw report; a run with no Lighthouse data shows a dash. */
function rangeCell(lang: string, range: Range | undefined, href: string) {
  if (range === undefined) return "–";
  const format = (value: number): string => formatNumber(lang, value);
  return link(href, t(lang, "scorecard_report_range", { median: format(range.median), min: format(range.min), max: format(range.max) }));
}

function passedCell(lang: string, passed: { ok: number; total: number }, href: string) {
  return link(href, t(lang, "scorecard_report_of", { ok: formatNumber(lang, passed.ok), total: formatNumber(lang, passed.total) }));
}

const MEASURE_KEY: Readonly<Record<MeasureId, string>> = {
  findings: "scorecard_report_findings",
  js: "scorecard_report_js",
  css: "scorecard_report_css",
  performance: "scorecard_report_performance",
  accessibility: "scorecard_report_accessibility",
  lcp: "scorecard_report_lcp",
  noJs: "scorecard_report_no_js",
  rtl: "scorecard_report_rtl",
};

function results(report: ScorecardReport, lang: string, base: string, from: string, commit: string | undefined) {
  const raw = (_site: ScorecardSite, file: string): string => rawHref(base, report, file);
  const rows = report.sites.map((site) => {
    const totals = totalsOf(site);
    return [
      site.label,
      link(raw(site, site.axe.raw), formatNumber(lang, totals.nodes)),
      link(raw(site, site.size.raw), formatNumber(lang, totals.js)),
      link(raw(site, site.size.raw), formatNumber(lang, totals.css)),
      rangeCell(lang, totals.performance, raw(site, site.lighthouse.raw)),
      rangeCell(lang, totals.accessibility, raw(site, site.lighthouse.raw)),
      rangeCell(lang, totals.lcp, raw(site, site.lighthouse.raw)),
      passedCell(lang, totals.noJs, raw(site, site.noJs.raw)),
      passedCell(lang, totals.rtl, raw(site, site.rtl.raw)),
    ];
  });
  const behind = behindOf(report.sites);
  const format = (measure: MeasureId, value: number): string => (measure === "noJs" || measure === "rtl" ? t(lang, "scorecard_report_of", { ok: formatNumber(lang, value), total: formatNumber(lang, report.sites[0]?.[measure === "noJs" ? "noJs" : "rtl"].rows.length ?? 0) }) : formatNumber(lang, value));
  return [
    h("p", { class: `${CLASS}-summary` }, t(lang, "scorecard_report_summary", { id: report.id, date: report.date, sites: formatNumber(lang, report.sites.length), pages: formatNumber(lang, report.corpus.pages), english: formatNumber(lang, report.corpus.english), persian: formatNumber(lang, report.corpus.persian) }), " ", h("span", { class: `${CLASS}-commit` }, `${t(lang, "scorecard_report_commit")}: `, commit === undefined ? h("code", { dir: "ltr" }, report.commit) : h("a", { href: commit, dir: "ltr" }, h("code", null, report.commit)))),
    table(
      t(lang, "scorecard_report_table"),
      [
        t(lang, "scorecard_report_site"),
        t(lang, "scorecard_report_findings"),
        t(lang, "scorecard_report_js"),
        t(lang, "scorecard_report_css"),
        t(lang, "scorecard_report_performance"),
        t(lang, "scorecard_report_accessibility"),
        t(lang, "scorecard_report_lcp"),
        t(lang, "scorecard_report_no_js"),
        t(lang, "scorecard_report_rtl"),
      ],
      rows,
    ),
    report.sites.length === 1 ? h("p", { class: `${CLASS}-lateen-only`, role: "note" }, t(lang, "scorecard_report_lateen_only")) : null,
    h("h3", null, t(lang, "scorecard_report_behind_title")),
    behind.length === 0
      ? h("p", { class: `${CLASS}-behind-none` }, t(lang, "scorecard_report_behind_none"))
      : [
          h("p", null, t(lang, "scorecard_report_behind_intro")),
          h("ul", { class: `${CLASS}-behind` }, ...behind.map((entry) => h("li", { "data-measure": entry.measure }, t(lang, "scorecard_report_behind_item", { measure: t(lang, MEASURE_KEY[entry.measure]), site: entry.site.label, other: format(entry.measure, entry.other), lateen: format(entry.measure, entry.lateen) })))),
        ],
    h("p", { class: `${CLASS}-raw`, "data-report": from }, link(rawHref(base, report, "report.json"), `${t(lang, "scorecard_report_raw")}: ${report.id}`)),
  ];
}

function checkRows(lang: string, label: string, sites: readonly ScorecardSite[], pick: (site: ScorecardSite) => readonly Row[]) {
  const ids = [...new Set(sites.flatMap((site) => pick(site).map((row) => row.id)))];
  const head = [t(lang, "scorecard_report_check"), ...sites.map((site) => site.label)];
  const rows = ids.map((id) => {
    const first = sites.flatMap((site) => pick(site).filter((row) => row.id === id))[0];
    return [
      first?.label ?? id,
      ...sites.map((site) => {
        const row = pick(site).find((entry) => entry.id === id);
        if (row === undefined) return "–";
        return h("span", { class: row.ok ? "scorecard-report-pass" : "scorecard-report-fail", "data-ok": String(row.ok) }, `${t(lang, row.ok ? "scorecard_report_pass" : "scorecard_report_fail")}: ${row.seen}`);
      }),
    ];
  });
  return [h("h3", null, label), table(label, head, rows)];
}

function checks(report: ScorecardReport, lang: string) {
  return [
    ...checkRows(lang, t(lang, "scorecard_report_checks_nojs"), report.sites, (site) => site.noJs.rows),
    ...checkRows(lang, t(lang, "scorecard_report_checks_rtl"), report.sites, (site) => site.rtl.rows),
  ];
}

function versions(report: ScorecardReport, lang: string) {
  const rows = report.sites.flatMap((site) => site.versions.map((entry) => [site.label, h("code", { dir: "ltr" }, entry.package), h("code", { dir: "ltr" }, entry.version)]));
  const tools = Object.entries(report.tools).map(([name, version]) => [name, h("code", { dir: "ltr" }, version)]);
  return [
    table(t(lang, "scorecard_report_versions"), [t(lang, "scorecard_report_site"), t(lang, "scorecard_report_package"), t(lang, "scorecard_report_version")], rows),
    table(t(lang, "scorecard_report_tools"), [t(lang, "scorecard_report_package"), t(lang, "scorecard_report_version")], tools),
  ];
}

/**
 * The public scorecard: one table of numbers per run, each linked to the raw report it was computed
 * from, the checks behind the no-JavaScript and right-to-left counts, the exact versions, and the
 * measures where Lateen is behind. It reads `site.data` and shows a visible message when the report is
 * absent or malformed, so a missing report never reads as a clean table. It ships no script.
 */
const scorecardReport: Component<ScorecardReportProps> = ({ props, site, page }) => {
  const from = typeof props.from === "string" && props.from.trim() !== "" ? props.from.trim() : DEFAULT_FROM;
  const lang = page.lang;
  const report = scorecardReportOf(site, from);
  if (report === undefined) {
    return h("p", { class: "report-missing", role: "note", "data-report": from }, t(lang, "report_missing", { name: from }));
  }
  const requested = typeof props.part === "string" ? props.part.trim() : "results";
  const part: Part = (PARTS as readonly string[]).includes(requested) ? (requested as Part) : "results";
  const base = baseOf(site);
  const body = part === "checks" ? checks(report, lang) : part === "versions" ? versions(report, lang) : results(report, lang, base, from, commitHref(site.config, report.commit));
  return h("section", { class: CLASS, "data-report": from, "data-part": part }, ...body);
};

export default scorecardReport;
