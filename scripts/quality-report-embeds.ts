import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ReportSet } from "@velella/mizzen/contracts";
import { runPublicReportProfile } from "../src/conformance.ts";
import {
  createQualityReportEmbed,
  qualityReportEmbedJson,
  qualityReportEmbedSvg,
  type QualityReportMetricSource,
} from "../src/quality-report-embeds.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
type Mutable<T> = T extends readonly (infer Item)[] ? Mutable<Item>[] : T extends object ? { -readonly [Key in keyof T]: Mutable<T[Key]> } : T;

const fixtureRoot = join(root, "fixtures/quality-report-embeds");
const read = (path: string): unknown => JSON.parse(readFileSync(join(fixtureRoot, path), "utf8"));
const manifest = read("manifest.json") as {
  report: string;
  sources: string;
  scope: string;
  revision: string;
  checks: string[];
  asOf: string;
  maxAgeDays: number;
  run: string;
  links: { json: string; svg: string };
};

/** Every committed site artifact, keyed by its repository-relative path. */
export async function qualityReportEmbedFiles(): Promise<Record<string, string>> {
  const source = read(manifest.report) as ReportSet;
  const sources = read(manifest.sources) as QualityReportMetricSource[];
  const normalize = (report: ReportSet, asOf = manifest.asOf) => runPublicReportProfile({
    report,
    scope: manifest.scope,
    revision: manifest.revision,
    checks: manifest.checks,
    asOf,
    maxAgeDays: manifest.maxAgeDays,
  });
  const failedSource = structuredClone(source) as Mutable<ReportSet>;
  failedSource.runs[0]!.checks.find((check) => check.id === "bidi")!.status = "failed";
  const publicRoot = "https://velella.sh/lateen/quality-report-embeds";
  const artifact = async (name: string, report: ReportSet, asOf = manifest.asOf) => createQualityReportEmbed({
    report: await normalize(report, asOf),
    run: manifest.run,
    metrics: sources.map((source) => ({ ...source, report: name === "card" ? `${publicRoot}/report-set.json` : `${publicRoot}/report-set-${name}.json` })),
    links: { json: `${publicRoot}/${name}.json`, svg: `${publicRoot}/${name}.svg` },
  });
  const pass = await artifact("card", source);
  const fail = await artifact("fail", failedSource);
  const stale = await artifact("stale", source, "2027-01-01");
  return {
    "site/_data/quality-report.json": qualityReportEmbedJson(pass),
    "site/_data/quality-report-fail.json": qualityReportEmbedJson(fail),
    "site/_data/quality-report-stale.json": qualityReportEmbedJson(stale),
    "test/visual/fixtures/site/_data/quality-report.json": qualityReportEmbedJson(pass),
    "test/visual/fixtures/site/_data/quality-report-fail.json": qualityReportEmbedJson(fail),
    "site/quality-report-embeds/card.json": qualityReportEmbedJson(pass),
    "site/quality-report-embeds/card.svg": qualityReportEmbedSvg(pass),
    "site/quality-report-embeds/badge.svg": qualityReportEmbedSvg(pass, { format: "badge" }),
    "site/quality-report-embeds/report-set.json": `${JSON.stringify(source, null, 2)}\n`,
    "site/quality-report-embeds/fail.json": qualityReportEmbedJson(fail),
    "site/quality-report-embeds/fail.svg": qualityReportEmbedSvg(fail),
    "site/quality-report-embeds/fail-badge.svg": qualityReportEmbedSvg(fail, { format: "badge" }),
    "site/quality-report-embeds/report-set-fail.json": `${JSON.stringify(failedSource, null, 2)}\n`,
    "site/quality-report-embeds/stale.json": qualityReportEmbedJson(stale),
    "site/quality-report-embeds/stale.svg": qualityReportEmbedSvg(stale),
    "site/quality-report-embeds/stale-badge.svg": qualityReportEmbedSvg(stale, { format: "badge" }),
    "site/quality-report-embeds/report-set-stale.json": `${JSON.stringify(source, null, 2)}\n`,
  };
}

async function main(write: boolean): Promise<void> {
  const files = await qualityReportEmbedFiles();
  const stale: string[] = [];
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    if (write) {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    } else if (!existsSync(target) || readFileSync(target, "utf8") !== content) stale.push(path);
  }
  if (stale.length > 0) throw new Error(`quality report embeds are stale: ${stale.join(", ")}; run npm run quality:embeds`);
  console.log(`${write ? "wrote" : "checked"} ${Object.keys(files).length} quality report embed artifacts`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.includes("--write"));
