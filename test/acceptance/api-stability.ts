/**
 * The two acceptance cases of the stability promise (spec/theme-api/v1.md), run against the packed
 * tarball and not the checkout:
 *
 * - `api-report-stable`: the tarball's API report is compared with the one of the previous published
 *   version. Every stable item that is gone needs a deprecation record in that previous report (TA-010).
 * - `api-stability-external`: `@velella/lateen/stability` loads from the clean project the tarball was
 *   installed into, with no bin entry, and checks the docs site and a starter. The reports follow the
 *   shape the schema promises and the sites use no internal item (TA-030, TA-031).
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compareReports } from "../../scripts/api-compare.ts";
import type { ApiReport, StabilityReport } from "../../src/stability.ts";
import type { CaseResult } from "./ledger.ts";

export const API_CASE_NAMES = ["api-report-stable", "api-stability-external"] as const;

/** `a.b.c` as numbers, or undefined for a prerelease or anything else. */
function release(version: string): [number, number, number] | undefined {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return match === null ? undefined : [Number(match[1]), Number(match[2]), Number(match[3])];
}

function older(a: [number, number, number], b: [number, number, number]): boolean {
  return a[0] !== b[0] ? a[0] < b[0] : a[1] !== b[1] ? a[1] < b[1] : a[2] < b[2];
}

/** The highest published release below `current`, or undefined when there is none. */
export function previousVersion(published: readonly string[], current: string): string | undefined {
  const now = release(current);
  if (now === undefined) return undefined;
  let best: [number, number, number] | undefined;
  for (const version of published) {
    const parsed = release(version);
    if (parsed !== undefined && older(parsed, now) && (best === undefined || older(best, parsed))) best = parsed;
  }
  return best?.join(".");
}

function run(command: string, args: readonly string[], cwd: string): string {
  return execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

/** Compares the installed API report with the previous published version's. A missing baseline passes. */
export function runApiReportStable(root: string, project: string, work: string): CaseResult {
  const name = "api-report-stable";
  try {
    const installed = join(project, "node_modules/@velella/lateen");
    const head = JSON.parse(readFileSync(join(installed, "api/lateen.api.json"), "utf8")) as ApiReport;
    const { name: packageName, version } = JSON.parse(readFileSync(join(installed, "package.json"), "utf8")) as { name: string; version: string };
    let published: string[] = [];
    try {
      const listed = JSON.parse(run("npm", ["view", packageName, "versions", "--json"], work)) as string | string[];
      published = Array.isArray(listed) ? listed : [listed];
    } catch {
      // An unpublished package, or no registry: there is no previous release to compare with.
    }
    const previous = previousVersion(published, version);
    if (previous === undefined) return { name, ok: true };
    const folder = join(work, "previous");
    mkdirSync(folder, { recursive: true });
    const tarball = run("npm", ["pack", `${packageName}@${previous}`, "--silent", "--pack-destination", folder], work).trim().split("\n").pop() ?? "";
    try {
      run("tar", ["-xzf", tarball, "-C", folder, "package/api/lateen.api.json"], folder);
    } catch {
      // The release has no API report: it predates the stability promise.
    }
    const file = join(folder, "package/api/lateen.api.json");
    // A release before the report existed is the first report.
    if (!existsSync(file)) return { name, ok: true };
    const changelog = join(root, "changelog.d");
    const fragments = existsSync(changelog)
      ? readdirSync(changelog).filter((entry) => entry.endsWith(".md")).map((entry) => readFileSync(join(changelog, entry), "utf8"))
      : [];
    const violations = compareReports(JSON.parse(readFileSync(file, "utf8")) as ApiReport, head, fragments);
    return violations.length === 0 ? { name, ok: true } : { name, ok: false, error: violations.map((violation) => violation.reason).join("; ") };
  } catch (error) {
    return { name, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Node does not strip types under node_modules; the engine registers the same hook for the theme. */
const LOADER = `
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith(".ts")) return nextLoad(url, context);
    return { format: "module", shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), "utf8"), { mode: "strip" }) };
  },
});
const { checkSite } = await import("@velella/lateen/stability");
const reports = process.argv.slice(1).map((dir) => checkSite(dir));
process.stdout.write(JSON.stringify(reports));
`;

/** Runs the checker from the clean project on the docs site and a starter. */
export function runApiStabilityExternal(root: string, project: string): CaseResult {
  const name = "api-stability-external";
  try {
    const installed = JSON.parse(readFileSync(join(project, "node_modules/@velella/lateen/package.json"), "utf8")) as { bin?: unknown; exports?: Record<string, unknown> };
    if (installed.bin !== undefined) throw new Error("the package has a bin entry; the checker is a library export");
    if (installed.exports?.["./stability"] === undefined) throw new Error("the package does not export ./stability");
    cpSync(join(root, "site"), join(project, "docs-site"), { recursive: true, filter: (source) => !source.includes("node_modules") });
    const starter = join(project, "node_modules/@velella/lateen/starters/docs");
    const targets = ["docs-site", ...(existsSync(join(starter, "mizzen.yml")) ? [starter] : [])];
    const output = run(process.execPath, ["--input-type=module", "-e", LOADER, ...targets], project);
    const reports = JSON.parse(output) as StabilityReport[];
    if (reports.length !== targets.length) throw new Error(`expected ${targets.length} reports, got ${reports.length}`);
    for (const report of reports) {
      if (report.reportVersion !== 1 || report.tool !== "@velella/lateen/stability") throw new Error("the report is not a version 1 stability report");
      if (!Array.isArray(report.findings) || report.rules.length === 0) throw new Error("the report has no findings list or no rules");
      const internal = report.findings.filter((finding) => finding.rule === "TA-012");
      if (internal.length > 0) throw new Error(`a site uses internal items: ${internal.map((finding) => finding.item).join(", ")}`);
    }
    return { name, ok: true };
  } catch (error) {
    return { name, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
