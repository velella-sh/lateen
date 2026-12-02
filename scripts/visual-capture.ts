// Captures the default-look fixture with one published version of the theme, or with this checkout,
// so two versions can be compared case by case (the public before-and-after gallery, #1368).
//
// A published version is fetched as its npm tarball and nothing else: `npm pack` downloads that one
// file, it is unpacked in a temporary folder, and the build resolves its dependencies from this
// checkout's node_modules. The same matrix shoots both versions, so the case names match.
//
// Setup: npm ci && npx playwright install chromium
// Usage: node scripts/visual-capture.ts --version <x.y.z | current> --out <folder> [--only <case substring>]
// Writes <out>/<case>.png for every default-look case, and <out>/index.json describing them.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright";
import { DEFAULT_LOOK_BASE, buildFixture } from "../test/visual/fixtures/build.ts";
import { capture, expandMatrix, launchChromium, loadMatrix, newVisualContext, startServer, type MatrixEntry, type VisualMatrix } from "../visual/index.ts";
import { withCleanup } from "./runner-cleanup.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** The package that carries the theme on npm. */
export const PACKAGE = "@velella/lateen";

/** The version name that means the checkout this script runs from. */
export const CURRENT = "current";

/** How many pages one browser shoots with at once. */
const PARALLEL_PAGES = 4;

/** `current`, or a plain release number such as `0.2.5`; a range, a tag or a path is refused. */
export function isVersion(value: string): boolean {
  return value === CURRENT || /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(value);
}

/** One image of the capture, as the index describes it. */
export interface CaptureRow {
  readonly case: string;
  readonly name: string;
  readonly path: string;
  readonly theme: string;
  readonly width: string;
  readonly lang: string;
  readonly dir: string;
  readonly file: string;
}

export interface CaptureIndex {
  readonly version: string;
  readonly capturedAt: string;
  readonly cases: readonly CaptureRow[];
}

/** The entries the capture shoots: every case of the default-look fixture, optionally narrowed by name. */
export function captureEntries(matrix: VisualMatrix, only?: string): MatrixEntry[] {
  return expandMatrix(matrix).filter((entry) => entry.fixture === "default" && (only === undefined || entry.case.includes(only)));
}

/** The index of a finished capture, in the stable order of the matrix. */
export function captureIndex(version: string, entries: readonly MatrixEntry[], capturedAt: string): CaptureIndex {
  return {
    version,
    capturedAt,
    cases: entries.map((entry) => ({
      case: entry.case,
      name: entry.name,
      path: entry.path,
      theme: entry.theme,
      width: entry.widthName,
      lang: entry.lang,
      dir: entry.dir,
      file: `${entry.case}.png`,
    })),
  };
}

/**
 * The folder of the theme to build with. `current` is this checkout. A version is fetched as its npm
 * tarball into `work`, unpacked, and given this checkout's node_modules so nothing else is downloaded.
 */
export function themeFolder(version: string, work: string): string {
  if (!isVersion(version)) throw new Error(`"${version}" is not a release number or "${CURRENT}"`);
  if (version === CURRENT) return ROOT;
  const pack = spawnSync("npm", ["pack", `${PACKAGE}@${version}`, "--silent", "--pack-destination", work], { cwd: work, encoding: "utf8" });
  if (pack.error !== undefined) throw pack.error;
  if (pack.status !== 0) throw new Error(`npm pack ${PACKAGE}@${version} failed\n${pack.stderr}`);
  const tarball = pack.stdout.trim().split("\n").at(-1);
  if (tarball === undefined || tarball === "") throw new Error(`npm pack ${PACKAGE}@${version} named no tarball`);
  const unpack = spawnSync("tar", ["-xzf", join(work, tarball), "-C", work], { encoding: "utf8" });
  if (unpack.status !== 0) throw new Error(`could not unpack ${tarball}\n${unpack.stderr}`);
  const theme = join(work, "package");
  symlinkSync(join(ROOT, "node_modules"), join(theme, "node_modules"), "dir");
  return theme;
}

export interface CaptureOptions {
  readonly version: string;
  readonly out: string;
  readonly only?: string;
  readonly matrix?: VisualMatrix;
}

/** Builds the default-look fixture with `version` and shoots every case into `out`. Returns the index it wrote. */
export async function captureVersion(options: CaptureOptions): Promise<CaptureIndex> {
  const out = resolve(options.out);
  const wanted = captureEntries(options.matrix ?? loadMatrix(), options.only);
  if (wanted.length === 0) throw new Error("the matrix has no default-look case to capture");
  const work = mkdtempSync(join(tmpdir(), "lateen-capture-"));
  try {
    const theme = themeFolder(options.version, work);
    const site = join(work, "site");
    buildFixture(join(site, DEFAULT_LOOK_BASE), join(work, "staging"), "default", theme, options.version !== CURRENT);
    // A release without a page's layout was built without that page (see `buildFixture`): it has no shot of it.
    const entries = wanted.filter((entry) => existsSync(join(site, DEFAULT_LOOK_BASE, entry.path, "index.html")));
    if (entries.length === 0) throw new Error(`${options.version} built none of the default-look pages`);
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });

    await withCleanup(async (cleanup) => {
      const server = await startServer(site, "");
      cleanup.add(() => server.close());
      const browser = await launchChromium();
      cleanup.add(() => browser.close());
      const viewports = [...new Map(entries.map((entry) => [`${entry.width}x${entry.height}`, { width: entry.width, height: entry.height }])).values()];
      for (const viewport of viewports) {
        const context = await newVisualContext(browser, server.url, viewport);
        try {
          const pending = entries.filter((entry) => entry.width === viewport.width && entry.height === viewport.height);
          const pages = Math.min(PARALLEL_PAGES, pending.length);
          await Promise.all(
            Array.from({ length: pages }, async (_, worker) => {
              const page: Page = await context.newPage();
              for (let i = worker; i < pending.length; i += pages) {
                const entry = pending[i] as MatrixEntry;
                await capture(page, `${server.url}${DEFAULT_LOOK_BASE}${entry.path}`, join(out, `${entry.case}.png`), {
                  theme: entry.theme,
                  ...(entry.maxHeight === undefined ? {} : { maxHeight: entry.maxHeight }),
                });
              }
            }),
          );
        } finally {
          await context.close();
        }
      }
    });
    const index = captureIndex(options.version, entries, new Date().toISOString());
    writeFileSync(join(out, "index.json"), `${JSON.stringify(index, null, 2)}\n`);
    return index;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** The shots of a finished capture folder, without the index. */
export function shotsIn(dir: string): string[] {
  return readdirSync(dir).filter((file) => file.endsWith(".png")).sort();
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const value = (flag: string): string | undefined => {
    const at = argv.indexOf(flag);
    return at === -1 ? undefined : argv[at + 1];
  };
  const version = value("--version");
  const out = value("--out");
  if (version === undefined || out === undefined) {
    throw new Error("usage: node scripts/visual-capture.ts --version <x.y.z | current> --out <folder> [--only <case substring>]");
  }
  const only = value("--only");
  const index = await captureVersion({ version, out, ...(only === undefined ? {} : { only }) });
  console.log(`captured ${index.cases.length} cases with ${index.version} into ${resolve(out)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(`FAIL: ${(error as Error).message}`);
    process.exitCode = 1;
  });
}
