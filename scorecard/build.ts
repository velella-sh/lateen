// Builds every site of the scorecard from its own lockfile into scorecard/out/<name>/ with one command:
//   node scorecard/build.ts [--only starlight,lateen] [--skip-install]
// Each site is built from a copy of its folder in scorecard/work/<name>/, so a build never leaves
// generated files in the repository and never reads anything from the Lateen checkout other than the
// packed tarball the Lateen row installs.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { npmVersion, pipVersion, prepareWorkDir, root, run, type SiteAdapter } from "./adapter.ts";
import { loadCorpus, type Corpus, type CorpusPage, type Language } from "./corpus.ts";
import { fileFor } from "./serve.ts";

export const SITES_DIR = join(root, "scorecard/sites");
export const OUT_DIR = join(root, "scorecard/out");
export const WORK_DIR = join(root, "scorecard/work");

/** A site adapter that also knows how to install itself when the default (a lockfile) does not apply. */
export interface Installable extends SiteAdapter {
  install?(workDir: string): void;
}

export interface BuiltPage {
  readonly lang: Language;
  readonly slug: string;
  readonly title: string;
  /** The URL path the page is served at. */
  readonly url: string;
}

export interface BuiltSite {
  readonly name: string;
  readonly label: string;
  readonly theme: string;
  /** Installed version of each package the adapter names. */
  readonly versions: Readonly<Record<string, string>>;
  readonly out: string;
  readonly pages: readonly BuiltPage[];
}

/** The names of the site folders, sorted: `lateen` first because its row is the one that is always shown. */
export function siteNames(): string[] {
  return readdirSync(SITES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(SITES_DIR, entry.name, "adapter.ts")))
    .map((entry) => entry.name)
    .sort((a, b) => (a === "lateen" ? -1 : b === "lateen" ? 1 : a.localeCompare(b)));
}

export async function loadAdapter(name: string): Promise<Installable> {
  const module = (await import(pathToFileURL(join(SITES_DIR, name, "adapter.ts")).href)) as { default: Installable };
  if (module.default.name !== name) throw new Error(`scorecard/sites/${name}/adapter.ts names itself ${module.default.name}`);
  return module.default;
}

/** Installs the site's dependencies from its lock: `npm ci`, or hash-checked pip into a virtual environment. */
export function installDependencies(adapter: Installable, workDir: string): void {
  if (adapter.install !== undefined) {
    adapter.install(workDir);
  } else if (existsSync(join(workDir, "package-lock.json"))) {
    run("npm", ["ci", "--no-audit", "--no-fund"], workDir);
  } else if (existsSync(join(workDir, "requirements.txt"))) {
    run("python3", ["-m", "venv", ".venv"], workDir);
    run(join(workDir, ".venv/bin/pip"), ["install", "--require-hashes", "--no-deps", "--disable-pip-version-check", "-r", "requirements.txt"], workDir);
  } else {
    throw new Error(`${adapter.name}: no package-lock.json, requirements.txt or install() to install from`);
  }
}

/** The problems with a built site: a corpus page that is not at the URL the adapter says. */
export function missingPages(adapter: SiteAdapter, corpus: Corpus, out: string): string[] {
  const problems: string[] = [];
  for (const page of corpus.pages) {
    if (fileFor(out, adapter.urlOf(page)) === undefined) problems.push(`${adapter.name}: ${page.lang}/${page.slug} is not built at ${adapter.urlOf(page)}`);
  }
  return problems;
}

export interface BuildOptions {
  readonly install?: boolean;
  readonly corpus?: Corpus;
}

/** Builds one site and checks every corpus page is where `urlOf` says. */
export function buildSite(adapter: Installable, options: BuildOptions = {}): BuiltSite {
  const corpus = options.corpus ?? loadCorpus();
  const workDir = join(WORK_DIR, adapter.name);
  const out = join(OUT_DIR, adapter.name);
  prepareWorkDir(join(SITES_DIR, adapter.name), workDir);
  if (options.install !== false) installDependencies(adapter, workDir);
  adapter.convert(corpus, workDir);
  run("rm", ["-rf", out], root);
  mkdirSync(out, { recursive: true });
  adapter.build(workDir, out);
  const problems = missingPages(adapter, corpus, out);
  if (problems.length > 0) throw new Error(problems.join("\n"));
  return {
    name: adapter.name,
    label: adapter.label,
    theme: adapter.theme,
    versions: versionsOf(adapter, workDir),
    out,
    pages: corpus.pages.map((page: CorpusPage) => ({ lang: page.lang, slug: page.slug, title: page.title, url: adapter.urlOf(page) })),
  };
}

function versionsOf(adapter: SiteAdapter, workDir: string): Record<string, string> {
  const versions: Record<string, string> = {};
  for (const name of adapter.packages) versions[name] = installedVersion(workDir, name);
  return versions;
}

function installedVersion(workDir: string, packageName: string): string {
  if (existsSync(join(workDir, ".venv"))) return pipVersion(workDir, packageName);
  return npmVersion(workDir, packageName);
}

export async function main(argv: readonly string[] = process.argv.slice(2)): Promise<void> {
  const onlyIndex = argv.indexOf("--only");
  const only = onlyIndex === -1 ? undefined : (argv[onlyIndex + 1] ?? "").split(",").filter(Boolean);
  const names = siteNames().filter((name) => only === undefined || only.includes(name));
  if (names.length === 0) throw new Error(`no site matches ${only?.join(",") ?? "(none)"}; the sites are ${siteNames().join(", ")}`);
  const built: BuiltSite[] = [];
  for (const name of names) {
    console.log(`building ${name}`);
    built.push(buildSite(await loadAdapter(name), { install: !argv.includes("--skip-install") }));
  }
  mkdirSync(OUT_DIR, { recursive: true });
  const manifestFile = join(OUT_DIR, "build.json");
  // A partial build keeps the sites it did not rebuild.
  const kept = existsSync(manifestFile) ? (JSON.parse(readFileSync(manifestFile, "utf8")) as { sites: BuiltSite[] }).sites.filter((site) => !names.includes(site.name)) : [];
  const sites = [...built, ...kept].sort((a, b) => siteNames().indexOf(a.name) - siteNames().indexOf(b.name));
  writeFileSync(manifestFile, `${JSON.stringify({ sites }, null, 2)}\n`);
  console.log(`built ${built.map((site) => site.name).join(", ")}; manifest ${manifestFile}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(`FAIL: ${(error as Error).message}`);
    process.exitCode = 1;
  });
}
