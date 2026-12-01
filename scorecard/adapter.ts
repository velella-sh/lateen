// The contract between the shared builder (scorecard/build.ts) and one site folder
// (scorecard/sites/<name>/adapter.ts). A site folder holds the project files of one documentation tool at
// exact versions: its package.json and lockfile (or requirements.txt with hashes), its static
// configuration, and an adapter that turns the corpus into that tool's content layout.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Corpus, CorpusPage, Language } from "./corpus.ts";

export const root = fileURLToPath(new URL("../", import.meta.url));

export interface SiteAdapter {
  /** The folder name under scorecard/sites/; also the folder under scorecard/out/. */
  readonly name: string;
  /** The name the page shows, for example `Starlight`. */
  readonly label: string;
  /** The tool's default theme, as the method page names it. */
  readonly theme: string;
  /**
   * The packages whose installed versions the report records, for example `["astro", "@astrojs/starlight"]`.
   * For a Python tool these are pip distribution names.
   */
  readonly packages: readonly string[];
  /**
   * Writes the corpus into `workDir` in the tool's content layout, with the tool's documented
   * right-to-left setting for the Persian pages. `workDir` already holds a copy of the site folder.
   * This only writes files: it must not need the tool's packages, so the converter test runs without an install.
   */
  convert(corpus: Corpus, workDir: string): void;
  /** Builds the static site into `outDir`, served from the root of a web server (no base path). */
  build(workDir: string, outDir: string): void;
  /** The URL path a corpus page is served at, starting with `/`, as the browser requests it. */
  urlOf(page: CorpusPage): string;
}

/** Runs a command and shows its output only when it fails. */
export function run(command: string, args: readonly string[], cwd: string, env: Record<string, string> = {}): void {
  try {
    execFileSync(command, args, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024 });
  } catch (error) {
    const failure = error as { stdout?: Buffer; stderr?: Buffer; message: string };
    throw new Error(`${command} ${args.join(" ")} failed in ${cwd}\n${failure.stdout?.toString() ?? ""}\n${failure.stderr?.toString() ?? ""}`);
  }
}

/** Runs a locally installed npm binary from `workDir/node_modules/.bin`. */
export function runBin(bin: string, args: readonly string[], cwd: string, env: Record<string, string> = {}): void {
  run(join(cwd, "node_modules/.bin", bin), args, cwd, env);
}

/** The installed version of an npm package in `workDir`. */
export function npmVersion(workDir: string, packageName: string): string {
  const file = join(workDir, "node_modules", packageName, "package.json");
  if (!existsSync(file)) throw new Error(`${packageName} is not installed in ${workDir}`);
  return (JSON.parse(readFileSync(file, "utf8")) as { version: string }).version;
}

/** The installed version of a pip distribution in the virtual environment of `workDir`. */
export function pipVersion(workDir: string, distribution: string): string {
  const out = execFileSync(join(workDir, ".venv/bin/python"), ["-m", "pip", "show", distribution], { cwd: workDir, encoding: "utf8" });
  const match = /^Version: (.+)$/m.exec(out);
  if (match === null) throw new Error(`${distribution} is not installed in ${workDir}`);
  return (match[1] as string).trim();
}

/** Copies a site folder into a fresh work folder, leaving out anything a previous run generated. */
export function prepareWorkDir(siteDir: string, workDir: string): void {
  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(dirname(workDir), { recursive: true });
  cpSync(siteDir, workDir, {
    recursive: true,
    filter: (source) => !/(^|\/)(node_modules|\.venv)$/.test(source),
  });
}

/** A converter's `urlOf` for a layout of `/<lang>/<slug>/`; the English overview may be the root. */
export function slugPath(page: CorpusPage, prefix: Record<Language, string> = { en: "/en", fa: "/fa" }): string {
  return `${prefix[page.lang]}/${page.slug}/`;
}
