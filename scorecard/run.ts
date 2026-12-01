// The scorecard runner: `node scorecard/run.ts` measures every site `node scorecard/build.ts` built and
// writes one versioned report with the raw output of every measure beside it. Findings and bytes are exact
// and repeat byte for byte; Lighthouse numbers carry the range of their runs.
//
//   node scorecard/run.ts [--report <dir>] [--only a,b] [--lighthouse-runs N]
//
// The report folder defaults to scorecard/reports/<run id>. A run needs a built corpus: run build.ts first.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright";
import { schemaAt, writeReport } from "../scripts/report.ts";
import { OUT_DIR, type BuiltPage, type BuiltSite } from "./build.ts";
import { measureAxe } from "./measures/axe.ts";
import { measureLighthouse, THROTTLING } from "./measures/lighthouse.ts";
import { measureNoJs } from "./measures/no-js.ts";
import { measureRtl } from "./measures/rtl.ts";
import { measureSize } from "./measures/size.ts";
import { serve } from "./serve.ts";

export const root = fileURLToPath(new URL("../", import.meta.url));

export interface RunOptions {
  /** The folder for `report.json` and `raw/`. */
  readonly reportDir: string;
  readonly only?: readonly string[];
  readonly lighthouseRuns: number;
  /** The folder holding `build.json` and each site's output. */
  readonly outDir?: string;
}

function versionAt(file: string): string {
  return (JSON.parse(readFileSync(file, "utf8")) as { version: string }).version;
}

/** The installed version of a package, read from the nearest `node_modules` above `from` (some packages hide their `package.json` from `require`). */
function packageVersion(packageName: string, from: string): string {
  for (let dir = from; ; dir = dirname(dir)) {
    const file = join(dir, "node_modules", packageName, "package.json");
    if (existsSync(file)) return versionAt(file);
    if (dirname(dir) === dir) throw new Error(`${packageName} is not installed above ${from}`);
  }
}

function git(args: readonly string[]): string {
  return execFileSync("git", [...args], { cwd: root, encoding: "utf8" }).trim();
}

/** The commit that identifies a run; there is no clock, so the date is the commit's own date. */
export function commitAndDate(): { commit: string; date: string } {
  const fromEnv = process.env.LATEN_COMMIT ?? process.env.GITHUB_SHA;
  const commit = fromEnv !== undefined && /^[0-9a-f]{7,40}$/.test(fromEnv) ? fromEnv : git(["rev-parse", "HEAD"]);
  return { commit, date: git(["show", "-s", "--format=%cs", commit]) };
}

/** The pages a measure samples; a sample that a site does not have is left out. */
export function sample(pages: readonly BuiltPage[]): { all: BuiltPage[]; lighthouse: BuiltPage[]; noJs: BuiltPage[]; rtl: BuiltPage[] } {
  const english = pages.filter((page) => page.lang === "en");
  const persian = pages.filter((page) => page.lang === "fa");
  const pick = (list: readonly BuiltPage[], ...slugs: string[]): BuiltPage[] => slugs.map((slug) => list.find((page) => page.slug === slug)).filter((page): page is BuiltPage => page !== undefined);
  const firstPersian = persian.slice(0, 1);
  return {
    all: [...pages],
    lighthouse: [...pick(english, "01-index", "12-reference-index"), ...firstPersian],
    noJs: [...pick(english, "01-index", "05-reading-data", "12-reference-index"), ...firstPersian],
    rtl: persian,
  };
}

function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => (address !== null && typeof address === "object" ? resolvePort(address.port) : reject(new Error("no free port"))));
    });
  });
}

function writeRaw(reportDir: string, site: string, name: string, value: unknown): string {
  const file = join(reportDir, "raw", site, `${name}.json`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
  return relative(reportDir, file).split("\\").join("/");
}

export async function measureSite(browser: Browser, port: number, site: BuiltSite, options: RunOptions): Promise<Record<string, unknown>> {
  const server = await serve(site.out);
  const picks = sample(site.pages);
  const urls = (pages: readonly BuiltPage[]): string[] => pages.map((page) => page.url);
  try {
    console.log(`measuring ${site.name}`);
    const axe = await measureAxe(browser, server.url, urls(picks.all));
    const size = await measureSize(browser, server.url, urls(picks.all));
    const noJs = await measureNoJs(browser, server.url, urls(picks.noJs));
    const rtl = await measureRtl(browser, server.url, urls(picks.rtl));
    const lighthouse = options.lighthouseRuns > 0 ? await measureLighthouse(port, server.url, urls(picks.lighthouse), options.lighthouseRuns) : { pages: [], raw: [] };
    return {
      name: site.name,
      label: site.label,
      theme: site.theme,
      versions: Object.entries(site.versions).map(([name, version]) => ({ package: name, version })),
      axe: { pages: axe.pages, rules: axe.rules, nodes: axe.nodes, raw: writeRaw(options.reportDir, site.name, "axe", axe.raw) },
      size: { pages: size.pages, mean: size.mean, raw: writeRaw(options.reportDir, site.name, "size", size.pages) },
      lighthouse: { pages: lighthouse.pages, raw: writeRaw(options.reportDir, site.name, "lighthouse", lighthouse.raw) },
      noJs: { rows: noJs.rows, raw: writeRaw(options.reportDir, site.name, "no-js", noJs.raw) },
      rtl: { rows: rtl.rows, raw: writeRaw(options.reportDir, site.name, "rtl", rtl.raw) },
    };
  } finally {
    await server.close();
  }
}

export async function runScorecard(options: Omit<RunOptions, "reportDir"> & { reportDir?: string }): Promise<string> {
  const outDir = options.outDir ?? OUT_DIR;
  const manifestFile = join(outDir, "build.json");
  if (!existsSync(manifestFile)) throw new Error(`${manifestFile} is missing: run node scorecard/build.ts first`);
  const built = (JSON.parse(readFileSync(manifestFile, "utf8")) as { sites: BuiltSite[] }).sites.filter((site) => options.only === undefined || options.only.includes(site.name));
  if (built.length === 0) throw new Error("no built site matches; run node scorecard/build.ts first");
  const lateen = built.find((site) => site.name === "lateen");
  if (lateen === undefined) throw new Error("the Lateen row is missing: a scorecard always measures Lateen too");

  const { commit, date } = commitAndDate();
  const id = `${lateen.versions["@velella/lateen"]}-${commit.slice(0, 7)}`;
  const reportDir = options.reportDir ?? join(root, "scorecard/reports", id);
  mkdirSync(reportDir, { recursive: true });

  const port = await freePort();
  const browser = await chromium.launch({ args: [`--remote-debugging-port=${port}`] });
  try {
    const sites: Record<string, unknown>[] = [];
    for (const site of built) sites.push(await measureSite(browser, port, site, { ...options, reportDir }));
    const first = built[0] as BuiltSite;
    const picks = sample(first.pages);
    const report = {
      tool: "lateen/scorecard",
      version: 1,
      id,
      commit,
      date,
      tools: {
        node: process.versions.node,
        playwright: packageVersion("playwright", root),
        axe: packageVersion("axe-core", root),
        lighthouse: packageVersion("lighthouse", join(root, "scorecard")),
        chromium: browser.version(),
      },
      corpus: { pages: first.pages.length, english: first.pages.filter((page) => page.lang === "en").length, persian: first.pages.filter((page) => page.lang === "fa").length },
      lighthouse: { ...THROTTLING, runs: options.lighthouseRuns, pages: picks.lighthouse.map((page) => page.slug) },
      sites,
    };
    writeReport(join(reportDir, "report.json"), schemaAt("scorecard.schema.json"), report);
  } finally {
    await browser.close();
  }
  return reportDir;
}

export function parseArgs(argv: readonly string[]): Omit<RunOptions, "reportDir"> & { reportDir?: string } {
  const value = (flag: string): string | undefined => {
    const index = argv.indexOf(flag);
    if (index === -1) return undefined;
    const next = argv[index + 1];
    if (next === undefined || next.startsWith("--")) throw new Error(`${flag} needs a value`);
    return next;
  };
  const dir = value("--report");
  const runs = Number(value("--lighthouse-runs") ?? "3");
  if (!Number.isInteger(runs) || runs < 0) throw new Error("--lighthouse-runs needs a whole number, 0 or more");
  const only = value("--only")?.split(",").filter(Boolean);
  return {
    ...(dir === undefined ? {} : { reportDir: isAbsolute(dir) ? dir : join(root, dir) }),
    ...(only === undefined ? {} : { only }),
    lighthouseRuns: runs,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runScorecard(parseArgs(process.argv.slice(2))).then(
    (dir) => console.log(`scorecard report in ${dir}`),
    (error: unknown) => {
      console.error(`FAIL: ${(error as Error).message}`);
      process.exitCode = 1;
    },
  );
}
