// The public scorecard report as a page reads it: a guard over `site.data` in the style of
// `src/report.ts`, and the arithmetic the page needs (per-site totals, and where Lateen is behind).
// A report this unit did not write, or one missing a field, is not a report: the page shows a message
// and the build's docs check fails, so a missing report can never publish an empty table.
import type { Site } from "@velella/mizzen/contracts";
import { isRecord, textOf as text } from "./guards.ts";
import { count, reportAt } from "./report.ts";

export const SCORECARD_REPORT = "lateen/scorecard";

export interface Impacts {
  readonly minor: number;
  readonly moderate: number;
  readonly serious: number;
  readonly critical: number;
}
export interface Bytes {
  readonly raw: number;
  readonly gzip: number;
}
export interface Range {
  readonly min: number;
  readonly median: number;
  readonly max: number;
}
export interface Row {
  readonly id: string;
  readonly label: string;
  readonly ok: boolean;
  readonly checked: string;
  readonly seen: string;
}
export interface ScorecardSite {
  readonly name: string;
  readonly label: string;
  readonly theme: string;
  readonly versions: readonly { readonly package: string; readonly version: string }[];
  readonly axe: { readonly pages: number; readonly rules: Impacts; readonly nodes: Impacts; readonly raw: string };
  readonly size: { readonly mean: { readonly js: Bytes; readonly css: Bytes; readonly font: Bytes }; readonly raw: string };
  readonly lighthouse: { readonly pages: readonly { readonly url: string; readonly performance: Range; readonly accessibility: Range; readonly lcp: Range }[]; readonly raw: string };
  readonly noJs: { readonly rows: readonly Row[]; readonly raw: string };
  readonly rtl: { readonly rows: readonly Row[]; readonly raw: string };
}
export interface ScorecardReport {
  readonly id: string;
  readonly commit: string;
  readonly date: string;
  readonly tools: Readonly<Record<string, string>>;
  readonly corpus: { readonly pages: number; readonly english: number; readonly persian: number };
  readonly lighthouse: { readonly formFactor: string; readonly rttMs: number; readonly throughputKbps: number; readonly cpuSlowdownMultiplier: number; readonly runs: number; readonly pages: readonly string[] };
  readonly sites: readonly ScorecardSite[];
}

function impactsOf(value: unknown): Impacts | undefined {
  if (!isRecord(value)) return undefined;
  const [minor, moderate, serious, critical] = [value.minor, value.moderate, value.serious, value.critical].map(count);
  return minor === undefined || moderate === undefined || serious === undefined || critical === undefined ? undefined : { minor, moderate, serious, critical };
}

function bytesOf(value: unknown): Bytes | undefined {
  if (!isRecord(value)) return undefined;
  const raw = count(value.raw);
  const gzip = count(value.gzip);
  return raw === undefined || gzip === undefined ? undefined : { raw, gzip };
}

function rangeOf(value: unknown): Range | undefined {
  if (!isRecord(value)) return undefined;
  const [min, median, max] = [value.min, value.median, value.max].map((entry) => (typeof entry === "number" && Number.isFinite(entry) && entry >= 0 ? entry : undefined));
  return min === undefined || median === undefined || max === undefined ? undefined : { min, median, max };
}

/** A raw path stays inside the report folder: relative, with no `..` and no scheme. */
function rawOf(value: unknown): string | undefined {
  const path = text(value);
  return path !== undefined && /^[A-Za-z0-9._/-]+$/.test(path) && !path.split("/").includes("..") && !path.startsWith("/") ? path : undefined;
}

function rowsOf(value: unknown): { rows: Row[]; raw: string } | undefined {
  if (!isRecord(value) || !Array.isArray(value.rows)) return undefined;
  const raw = rawOf(value.raw);
  if (raw === undefined) return undefined;
  const rows: Row[] = [];
  for (const entry of value.rows) {
    if (!isRecord(entry)) return undefined;
    const [id, label, checked, seen] = [entry.id, entry.label, entry.checked, entry.seen].map(text);
    if (id === undefined || label === undefined || checked === undefined || seen === undefined || typeof entry.ok !== "boolean") return undefined;
    rows.push({ id, label, ok: entry.ok, checked, seen });
  }
  return rows.length === 0 ? undefined : { rows, raw };
}

function siteOf(value: unknown): ScorecardSite | undefined {
  if (!isRecord(value) || !isRecord(value.axe) || !isRecord(value.size) || !isRecord(value.lighthouse) || !Array.isArray(value.versions)) return undefined;
  const [name, label, theme] = [value.name, value.label, value.theme].map(text);
  if (name === undefined || label === undefined || theme === undefined) return undefined;
  const versions = value.versions.flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const [pkg, version] = [entry.package, entry.version].map(text);
    return pkg === undefined || version === undefined ? [] : [{ package: pkg, version }];
  });
  const rules = impactsOf(value.axe.rules);
  const nodes = impactsOf(value.axe.nodes);
  const axePages = count(value.axe.pages);
  const axeRaw = rawOf(value.axe.raw);
  const mean = isRecord(value.size.mean) ? value.size.mean : undefined;
  const [js, css, font] = [mean?.js, mean?.css, mean?.font].map(bytesOf);
  const sizeRaw = rawOf(value.size.raw);
  const lighthouseRaw = rawOf(value.lighthouse.raw);
  const noJs = rowsOf(value.noJs);
  const rtl = rowsOf(value.rtl);
  if (versions.length === 0 || rules === undefined || nodes === undefined || axePages === undefined || axeRaw === undefined) return undefined;
  if (js === undefined || css === undefined || font === undefined || sizeRaw === undefined || lighthouseRaw === undefined || noJs === undefined || rtl === undefined) return undefined;
  const pages = Array.isArray(value.lighthouse.pages)
    ? value.lighthouse.pages.flatMap((entry) => {
        if (!isRecord(entry)) return [];
        const url = text(entry.url);
        const [performance, accessibility, lcp] = [entry.performance, entry.accessibility, entry.lcp].map(rangeOf);
        return url === undefined || performance === undefined || accessibility === undefined || lcp === undefined ? [] : [{ url, performance, accessibility, lcp }];
      })
    : [];
  return {
    name,
    label,
    theme,
    versions,
    axe: { pages: axePages, rules, nodes, raw: axeRaw },
    size: { mean: { js, css, font }, raw: sizeRaw },
    lighthouse: { pages, raw: lighthouseRaw },
    noJs: { rows: noJs.rows, raw: noJs.raw },
    rtl: { rows: rtl.rows, raw: rtl.raw },
  };
}

/** The scorecard report at `from`, or undefined when the data is not one `scorecard/run.ts` wrote. */
export function scorecardReportOf(site: Site, from: string | undefined): ScorecardReport | undefined {
  const data = reportAt(site, from, SCORECARD_REPORT);
  if (data === undefined) return undefined;
  const [id, commit, date] = [data.id, data.commit, data.date].map(text);
  if (id === undefined || commit === undefined || date === undefined || !/^[A-Za-z0-9._-]+$/.test(id)) return undefined;
  if (!isRecord(data.tools) || !isRecord(data.corpus) || !isRecord(data.lighthouse) || !Array.isArray(data.sites)) return undefined;
  const tools: Record<string, string> = {};
  for (const [key, value] of Object.entries(data.tools)) {
    const version = text(value);
    if (version === undefined) return undefined;
    tools[key] = version;
  }
  const [pages, english, persian] = [data.corpus.pages, data.corpus.english, data.corpus.persian].map(count);
  const lighthouse = data.lighthouse;
  const [rttMs, throughputKbps, cpuSlowdownMultiplier, runs] = [lighthouse.rttMs, lighthouse.throughputKbps, lighthouse.cpuSlowdownMultiplier, lighthouse.runs].map(count);
  const formFactor = text(lighthouse.formFactor);
  if (pages === undefined || english === undefined || persian === undefined) return undefined;
  if (rttMs === undefined || throughputKbps === undefined || cpuSlowdownMultiplier === undefined || runs === undefined || formFactor === undefined) return undefined;
  const sites: ScorecardSite[] = [];
  for (const entry of data.sites) {
    const parsed = siteOf(entry);
    if (parsed === undefined) return undefined;
    sites.push(parsed);
  }
  if (sites.length === 0) return undefined;
  const lighthousePages = Array.isArray(lighthouse.pages) ? lighthouse.pages.flatMap((entry) => text(entry) ?? []) : [];
  return {
    id,
    commit,
    date,
    tools,
    corpus: { pages, english, persian },
    lighthouse: { formFactor, rttMs, throughputKbps, cpuSlowdownMultiplier, runs, pages: lighthousePages },
    sites,
  };
}

/** One site's numbers, as the table shows them. Lighthouse values are undefined when the run took none. */
export interface Totals {
  readonly serious: number;
  readonly nodes: number;
  readonly js: number;
  readonly css: number;
  readonly performance: Range | undefined;
  readonly accessibility: Range | undefined;
  readonly lcp: Range | undefined;
  readonly noJs: { readonly ok: number; readonly total: number };
  readonly rtl: { readonly ok: number; readonly total: number };
}

function rangeMean(ranges: readonly Range[]): Range | undefined {
  if (ranges.length === 0) return undefined;
  const mean = (pick: (range: Range) => number): number => Math.round(ranges.reduce((sum, range) => sum + pick(range), 0) / ranges.length);
  return { min: mean((range) => range.min), median: mean((range) => range.median), max: mean((range) => range.max) };
}

export function totalsOf(site: ScorecardSite): Totals {
  const passed = (rows: readonly Row[]): { ok: number; total: number } => ({ ok: rows.filter((row) => row.ok).length, total: rows.length });
  return {
    serious: site.axe.rules.serious + site.axe.rules.critical,
    nodes: site.axe.nodes.serious + site.axe.nodes.critical,
    js: site.size.mean.js.gzip,
    css: site.size.mean.css.gzip,
    performance: rangeMean(site.lighthouse.pages.map((page) => page.performance)),
    accessibility: rangeMean(site.lighthouse.pages.map((page) => page.accessibility)),
    lcp: rangeMean(site.lighthouse.pages.map((page) => page.lcp)),
    noJs: passed(site.noJs.rows),
    rtl: passed(site.rtl.rows),
  };
}

export type MeasureId = "findings" | "js" | "css" | "performance" | "accessibility" | "lcp" | "noJs" | "rtl";

/** A measure Lateen does not lead, with the site that is ahead and both values. */
export interface Behind {
  readonly measure: MeasureId;
  readonly site: ScorecardSite;
  readonly lateen: number;
  readonly other: number;
}

const MEASURES: readonly { id: MeasureId; lowerIsBetter: boolean; value: (totals: Totals) => number | undefined }[] = [
  { id: "findings", lowerIsBetter: true, value: (totals) => totals.nodes },
  { id: "js", lowerIsBetter: true, value: (totals) => totals.js },
  { id: "css", lowerIsBetter: true, value: (totals) => totals.css },
  { id: "performance", lowerIsBetter: false, value: (totals) => totals.performance?.median },
  { id: "accessibility", lowerIsBetter: false, value: (totals) => totals.accessibility?.median },
  { id: "lcp", lowerIsBetter: true, value: (totals) => totals.lcp?.median },
  { id: "noJs", lowerIsBetter: false, value: (totals) => totals.noJs.ok },
  { id: "rtl", lowerIsBetter: false, value: (totals) => totals.rtl.ok },
];

/**
 * Every measure where another row beats Lateen, with the best other row for that measure. The page
 * prints these from the data, so Lateen cannot look better than the numbers say.
 */
export function behindOf(sites: readonly ScorecardSite[]): Behind[] {
  const lateen = sites.find((site) => site.name === "lateen");
  if (lateen === undefined) return [];
  const own = totalsOf(lateen);
  const others = sites.filter((site) => site !== lateen).map((site) => ({ site, totals: totalsOf(site) }));
  const behind: Behind[] = [];
  for (const measure of MEASURES) {
    const mine = measure.value(own);
    if (mine === undefined) continue;
    let best: { site: ScorecardSite; value: number } | undefined;
    for (const other of others) {
      const value = measure.value(other.totals);
      if (value === undefined) continue;
      const better = measure.lowerIsBetter ? value < mine : value > mine;
      const beats = best === undefined || (measure.lowerIsBetter ? value < best.value : value > best.value);
      if (better && beats) best = { site: other.site, value };
    }
    if (best !== undefined) behind.push({ measure: measure.id, site: best.site, lateen: mine, other: best.value });
  }
  return behind;
}
