// Reviews the family sites with the visual checks (epic org-sites #1269; issue org-sites-3 #1400).
//
// For each site in the network file (site/network.lock.json) the script builds the site from its public
// repository with the theme of this checkout, shoots its key pages in both themes at two widths, and
// runs the layout checks (overflow, clipped text, small targets, measure), the unstyled-element check
// and the site policy check. The shots go into the redesign gallery as /redesign/family/, and the
// findings go into a report. With `--issues` it also opens one theme issue for each finding that needs a
// theme change. It never pushes to a family repository: each one is only cloned, read and built.
//
// Setup: npm ci && npm run ui:build && npx playwright install chromium
// Usage: node scripts/family-review.ts --site site [--out <folder>] [--only <id,id>] [--issues]
//   --site    the Lateen site source folder; the gallery pages and images are written into it
//   --out     where the report is written; test/family-review/out by default
//   --only    review only these site ids
//   --issues  open a theme issue for each finding that needs a theme change; off by default
// Run it after scripts/visual-gallery.ts, which clears /redesign/ before it writes.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright";
import { parse } from "yaml";
import { checkSitePolicy, findUnstyled, launchChromium, newVisualContext, startServer, capture, type PolicyFinding, type Theme } from "../visual/index.ts";
import { checkPage, formatFinding, type PageFinding } from "./visual-checks.ts";
import { convertToWebp } from "./visual-gallery.ts";
import { prepareSite } from "./family-prepare.ts";
import { withCleanup } from "./runner-cleanup.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** The organization the family sites are cloned from. */
export const ORG = "velella-sh";

/** The folders a site's source may sit in, in the order they are tried. */
export const SITE_FOLDERS = [".", "site", "docs"] as const;

/** The most pages shot for one site, the home page included. */
export const MAX_PAGES = 5;

/** The widths and themes every key page is shot in. */
export const VIEWS = [
  { width: "desktop", size: { width: 1280, height: 900 } },
  { width: "mobile", size: { width: 390, height: 844 } },
] as const;
export const THEMES: readonly Theme[] = ["light", "dark"];

/** The path of the gallery page, and of the folder that holds its images, in the Lateen site. */
export const GALLERY_PAGE = "redesign/family.md";
export const GALLERY_IMAGES = "redesign/family/img";

/** The data file, in the Lateen site, that the family page reads. It is generated and never committed. */
export const FAMILY_DATA = "_data/family-review.json";

/** One project of the network file. */
export interface NetworkProject {
  readonly id: string;
  readonly path: string;
  readonly title: string;
  readonly public?: boolean;
  readonly manifest?: { readonly pages?: readonly { readonly path: string; readonly title?: string }[] };
}

/** One family site to review. */
export interface FamilySite {
  readonly id: string;
  readonly title: string;
  /** The site's base path, such as `/mizzen`. */
  readonly base: string;
  /** `owner/name` of the public repository. */
  readonly repository: string;
  /** The pages to shoot, as paths under the base path. */
  readonly pages: readonly string[];
  /** True for this repository's own site: it is built from the checkout, not cloned. */
  readonly own: boolean;
}

/** The public sites of a network file, in the order of the file. */
export function familySites(lock: { readonly projects: readonly NetworkProject[] }, only?: readonly string[]): FamilySite[] {
  return lock.projects
    .filter((project) => project.public !== false && (only === undefined || only.includes(project.id)))
    .map((project) => ({
      id: project.id,
      title: project.title,
      base: `/${project.path}`,
      repository: `${ORG}/${project.id}`,
      pages: keyPages((project.manifest?.pages ?? []).map((page) => page.path)),
      own: project.id === "lateen",
    }));
}

/**
 * The key pages of a site: the home page, then the shallowest pages in the order of the manifest,
 * spread so one section does not fill the list. The error page and file-like paths are left out.
 */
export function keyPages(paths: readonly string[], max: number = MAX_PAGES): string[] {
  const pages = paths.filter((path) => path.endsWith("/") && path !== "/");
  const depth = (path: string): number => path.split("/").filter(Boolean).length;
  const sections = new Set<string>();
  const picked: string[] = [];
  for (const path of [...pages].sort((a, b) => depth(a) - depth(b))) {
    const section = path.split("/")[1] as string;
    if (sections.has(section)) continue;
    sections.add(section);
    picked.push(path);
    if (picked.length === max - 1) break;
  }
  return ["/", ...picked];
}

/** The folder under `repo` that holds `mizzen.yml`, or `undefined` when none does. */
export function findSiteFolder(repo: string): string | undefined {
  for (const folder of SITE_FOLDERS) {
    const candidate = resolve(repo, folder);
    if (existsSync(join(candidate, "mizzen.yml")) || existsSync(join(candidate, "mizzen.yaml"))) return candidate;
  }
  return undefined;
}

/** One reviewed page in one view. */
export interface Shot {
  readonly page: string;
  readonly theme: Theme;
  readonly width: string;
  /** The image name inside the site's gallery folder. */
  readonly file: string;
}

/** What is known about one site after the review. */
export interface SiteResult {
  readonly site: FamilySite;
  /** Why the site could not be built or shot; absent when it was. */
  readonly failure?: string;
  /** The engine's errors when the build exited with errors but still wrote the site; the pages were shot anyway. */
  readonly buildErrors?: string;
  /** The preset the site names in `theme.options.preset`; `default` when it names none. Absent when the site was not fetched. */
  readonly preset?: string;
  readonly shots: readonly Shot[];
  readonly layout: readonly PageFinding[];
  readonly unstyled: readonly { readonly page: string; readonly entry: string; readonly rule: string; readonly selector: string }[];
  readonly policy: readonly PolicyFinding[];
}

/** The image name of a shot: `home-light-desktop.png`, `guide-install-dark-mobile.png`. */
export function shotFile(page: string, theme: Theme, width: string): string {
  const slug = page.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "home";
  return `${slug}-${theme}-${width}.png`;
}

/** The preset a site config names in `theme.options.preset`, or `default` when it names none. */
export function presetOf(config: string): string {
  try {
    const theme = (parse(config) as { theme?: { options?: { preset?: unknown } } } | null)?.theme;
    const preset = theme?.options?.preset;
    return typeof preset === "string" && preset.trim() !== "" ? preset.trim() : "default";
  } catch {
    return "default";
  }
}

/** The data file the family page reads: each site with its preset, its link and its home page shot. */
export function familyData(results: readonly SiteResult[]): { tool: string; version: 1; sites: Record<string, string>[] } {
  return {
    tool: "lateen/family-review",
    version: 1,
    sites: results.flatMap((r) => {
      if (r.preset === undefined) return [];
      const shot = r.shots.find((s) => s.page === "/" && s.theme === "light" && s.width === "desktop");
      return [
        {
          id: r.site.id,
          title: r.site.title,
          preset: r.preset,
          url: `https://velella.sh${r.site.base}/`,
          ...(shot === undefined ? {} : { cover: `/${GALLERY_IMAGES}/${r.site.id}/${shot.file.replace(/\.png$/, ".webp")}` }),
        },
      ];
    }),
  };
}

/** One theme issue, for one rule of one site. */
export interface ThemeIssue {
  readonly title: string;
  readonly body: string;
}

/**
 * The theme issues a result calls for. Layout and unstyled findings are the theme's to fix, one issue for
 * each site and rule. Policy findings are the site's own, so they are only reported, never filed here.
 */
export function themeIssues(result: SiteResult): ThemeIssue[] {
  const groups = new Map<string, string[]>();
  for (const f of result.layout) groups.set(f.check, [...(groups.get(f.check) ?? []), formatFinding(f)]);
  for (const f of result.unstyled) groups.set(f.rule, [...(groups.get(f.rule) ?? []), `${f.page} [${f.entry}] ${f.rule} ${f.selector}`]);
  return [...groups].map(([rule, lines]) => ({
    title: `[family-review] ${result.site.title}: ${rule}`,
    body: [
      `The family review (#1400) found \`${rule}\` on ${result.site.title} (https://github.com/${result.site.repository}),`,
      "built with the current theme checkout and no `theme.overrides`.",
      "",
      ...[...new Set(lines)].slice(0, 20).map((line) => `- ${line}`),
      ...(lines.length > 20 ? ["", `…and ${lines.length - 20} more.`] : []),
      "",
      "Part of #1269.",
    ].join("\n"),
  }));
}

/** The Markdown report of a review: one section for each site. */
export function reportMarkdown(results: readonly SiteResult[], commit: string, date: string): string {
  const lines = ["# Family sites review", "", `Theme commit \`${commit.slice(0, 7)}\`, reviewed ${date}.`, "", "| Site | Pages shot | Layout | Unstyled | Policy |", "| --- | --- | --- | --- | --- |"];
  for (const r of results) {
    const shot = r.failure === undefined ? String(new Set(r.shots.map((s) => s.page)).size) : "failed";
    lines.push(`| ${r.site.title} | ${shot} | ${r.layout.length} | ${r.unstyled.length} | ${r.policy.length} |`);
  }
  for (const r of results) {
    lines.push("", `## ${r.site.title}`, "", `Repository: https://github.com/${r.site.repository}`, "");
    if (r.failure !== undefined) lines.push(`Could not be reviewed: ${r.failure}`, "");
    const all = [
      ...r.layout.map(formatFinding),
      ...r.unstyled.map((f) => `${f.page} [${f.entry}] ${f.rule} ${f.selector}`),
      ...r.policy.map((f) => `policy ${f.rule} ${f.file}${f.line === undefined ? "" : `:${f.line}`}: ${f.message}`),
    ];
    if (r.buildErrors !== undefined) lines.push(`The site's own build exits with errors, so it was shot as written: ${r.buildErrors}`, "");
    if (all.length === 0 && r.failure === undefined && r.buildErrors === undefined) lines.push("No findings.", "");
    else for (const line of [...new Set(all)]) lines.push(`- ${line}`);
  }
  return `${lines.join("\n")}\n`;
}

/** The gallery page: every site's shots, as a table of images for each page, with the findings above them. */
export function galleryMarkdown(results: readonly SiteResult[], commit: string, date: string): string {
  const lines = [
    "---",
    "title: Family sites",
    "description: The Velella family sites built with the current theme, shot in both themes at two widths.",
    "layout: doc",
    "permalink: /redesign/family/",
    "---",
    "",
    `Each site was built from its public repository with the theme at commit \`${commit.slice(0, 7)}\`, reviewed ${date}.`,
    "The shots are generated by the deploy and are not committed.",
    "",
  ];
  for (const r of results) {
    const findings = r.layout.length + r.unstyled.length + r.policy.length;
    lines.push(`## ${r.site.title}`, "", r.failure === undefined ? `${findings} ${findings === 1 ? "finding" : "findings"}.` : `Could not be reviewed: \`${r.failure.replaceAll("`", "'").replaceAll("{{", "{ {")}\``, "");
    for (const page of [...new Set(r.shots.map((s) => s.page))]) {
      lines.push(`### \`${r.site.base}${page}\``, "", "| | Light | Dark |", "| --- | --- | --- |");
      for (const view of VIEWS) {
        const cell = (theme: Theme): string => {
          const shot = r.shots.find((s) => s.page === page && s.theme === theme && s.width === view.width);
          return shot === undefined ? "Not captured" : `![${r.site.title} ${page}, ${theme}, ${view.width}](img/${r.site.id}/${shot.file.replace(/\.png$/, ".webp")})`;
        };
        lines.push(`| ${view.width} | ${cell("light")} | ${cell("dark")} |`);
      }
      lines.push("");
    }
  }
  return lines.join("\n");
}

function run(command: string, args: string[], cwd?: string): string {
  const out = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (out.error !== undefined) throw out.error;
  if (out.status !== 0) throw new Error(`${command} ${args.join(" ")} failed\n${(out.stderr || out.stdout).trim().slice(-600)}`);
  return out.stdout;
}

/** Clones a public repository, shallow and read-only, and returns the folder of its site. */
function fetchSite(site: FamilySite, work: string): { repo: string; folder: string } {
  if (site.own) return { repo: ROOT, folder: resolve(ROOT, "site") };
  const repo = join(work, site.id);
  run("git", ["clone", "--depth", "1", "--quiet", `https://github.com/${site.repository}.git`, repo]);
  const found = findSiteFolder(repo);
  if (found === undefined) throw new Error(`no mizzen.yml in ${SITE_FOLDERS.join(", ")}`);
  return { repo, folder: found };
}

/** The lines of a failed build that name an error, such as `data.source-missing  Collection ...`, first three. */
export function buildErrors(output: string): string {
  const lines = output.split("\n").filter((line) => /\b[a-z-]+\.[a-z-]+\s{2}\S/.test(line) || /^error\b/i.test(line));
  return (lines.length === 0 ? output.trim().split("\n").slice(-3) : lines.slice(0, 3)).map((line) => line.trim().replace(/^\S+:\d+(?::\d+)?\s+/, "")).join(" | ");
}

/**
 * Builds the site with this checkout's theme. A build that exits with errors but still writes pages (the engine
 * does) is reviewed, with its errors kept; one that writes no home page fails.
 */
function buildSite(folder: string, id: string, work: string, env: Record<string, string>): { out: string; errors?: string } {
  const out = join(work, `${id}-out`);
  const build = spawnSync(join(ROOT, "node_modules/.bin/mizzen"), ["build", folder, "--theme", ROOT, "--out", out], { encoding: "utf8", env: { ...process.env, ...env } });
  if (build.error !== undefined) throw build.error;
  if (build.status === 0) return { out };
  const errors = buildErrors(`${build.stdout}\n${build.stderr}`);
  if (!existsSync(join(out, "index.html"))) throw new Error(`the site does not build with the generic command: ${errors}`);
  return { out, errors };
}

async function reviewSite(site: FamilySite, work: string, shots: string): Promise<SiteResult> {
  let folder: string;
  let repo: string;
  try {
    ({ repo, folder } = fetchSite(site, work));
  } catch (error) {
    return { site, failure: (error as Error).message.split("\n")[0] as string, shots: [], layout: [], unstyled: [], policy: [] };
  }
  const configFile = ["mizzen.yml", "mizzen.yaml"].map((name) => join(folder, name)).find((file) => existsSync(file));
  const preset = presetOf(configFile === undefined ? "" : readFileSync(configFile, "utf8"));
  const policy = site.own ? [] : checkSitePolicy(folder).findings;
  let out: string;
  let errors: string | undefined;
  try {
    const env = site.own ? {} : prepareSite(repo, join(work, `${site.id}-prepare`), { sha: "0".repeat(40), token: run("gh", ["auth", "token"]).trim() }).env;
    ({ out, errors } = buildSite(folder, site.id, work, env));
  } catch (error) {
    return { site, preset, failure: (error as Error).message.split("\n")[0] as string, shots: [], layout: [], unstyled: [], policy };
  }
  const taken: Shot[] = [];
  const layout: PageFinding[] = [];
  const unstyled: SiteResult["unstyled"][number][] = [];
  mkdirSync(join(shots, site.id), { recursive: true });
  await withCleanup(async (cleanup) => {
    const server = await startServer(out, site.base);
    cleanup.add(() => server.close());
    const browser = await launchChromium();
    cleanup.add(() => browser.close());
    for (const view of VIEWS) {
      const context = await newVisualContext(browser, server.url, view.size);
      try {
        const page: Page = await context.newPage();
        for (const path of site.pages) {
          for (const theme of THEMES) {
            const file = shotFile(path, theme, view.width);
            try {
              await capture(page, `${server.url}${site.base}${path}`, join(shots, site.id, file), { theme });
            } catch (error) {
              console.error(`  ${site.id} ${path} ${theme} ${view.width}: ${(error as Error).message.split("\n")[0]}`);
              continue;
            }
            taken.push({ page: path, theme, width: view.width, file });
            if (theme !== "light") continue;
            layout.push(...(await checkPage(page, `${site.base}${path}`, view.width)));
            for (const f of await findUnstyled(page)) unstyled.push({ page: `${site.base}${path}`, entry: view.width, rule: f.rule, selector: f.selector });
          }
        }
      } finally {
        await context.close();
      }
    }
  });
  const failure = taken.length === 0 ? `no page of ${site.base} could be shot` : undefined;
  return { site, preset, ...(failure === undefined ? {} : { failure }), ...(errors === undefined ? {} : { buildErrors: errors }), shots: taken, layout, unstyled, policy };
}

export interface ReviewOptions {
  readonly site: string;
  readonly out: string;
  readonly only?: readonly string[];
  readonly issues: boolean;
}

/** Reviews every family site, writes the gallery page and images into the Lateen site and the report into `out`. */
export async function reviewFamily(options: ReviewOptions): Promise<SiteResult[]> {
  const lock = JSON.parse(readFileSync(join(resolve(options.site), "network.lock.json"), "utf8")) as { projects: NetworkProject[] };
  const sites = familySites(lock, options.only);
  if (sites.length === 0) throw new Error("the network file lists no site to review");
  const commit = run("git", ["rev-parse", "HEAD"], ROOT).trim();
  const date = new Date().toISOString().slice(0, 10);
  const results: SiteResult[] = [];
  await withCleanup(async (cleanup) => {
    const work = cleanup.tempDir("lateen-family-");
    const shots = join(work, "shots");
    for (const site of sites) {
      console.log(`reviewing ${site.id}`);
      results.push(await reviewSite(site, work, shots));
    }
    const target = join(resolve(options.site), GALLERY_IMAGES);
    rmSync(join(resolve(options.site), "redesign/family"), { recursive: true, force: true });
    await convertToWebp(
      results.flatMap((r) => r.shots.map((s) => ({ from: join(shots, r.site.id, s.file), to: join(target, r.site.id, s.file.replace(/\.png$/, ".webp")) }))),
    );
  });
  mkdirSync(join(resolve(options.site), "redesign"), { recursive: true });
  writeFileSync(join(resolve(options.site), GALLERY_PAGE), galleryMarkdown(results, commit, date));
  mkdirSync(join(resolve(options.site), "_data"), { recursive: true });
  writeFileSync(join(resolve(options.site), FAMILY_DATA), `${JSON.stringify(familyData(results), null, 2)}\n`);
  mkdirSync(resolve(options.out), { recursive: true });
  writeFileSync(join(resolve(options.out), "family-review.md"), reportMarkdown(results, commit, date));
  writeFileSync(join(resolve(options.out), "family-review.json"), `${JSON.stringify(results, null, 2)}\n`);
  if (options.issues) {
    for (const issue of results.flatMap(themeIssues)) {
      const open = run("gh", ["issue", "list", "--repo", `${ORG}/lateen`, "--state", "open", "--search", `"${issue.title}" in:title`, "--json", "title"]);
      if ((JSON.parse(open) as { title: string }[]).some((i) => i.title === issue.title)) continue;
      run("gh", ["issue", "create", "--repo", `${ORG}/lateen`, "--title", issue.title, "--body", issue.body]);
      console.log(`opened: ${issue.title}`);
    }
  }
  return results;
}

function arg(name: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? undefined : process.argv[at + 1];
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const site = arg("site");
  if (site === undefined) {
    console.error("usage: node scripts/family-review.ts --site <site folder> [--out <folder>] [--only <id,id>] [--issues]");
    process.exit(1);
  }
  const only = arg("only")?.split(",");
  const results = await reviewFamily({
    site,
    out: arg("out") ?? join(ROOT, "test/family-review/out"),
    ...(only === undefined ? {} : { only }),
    issues: process.argv.includes("--issues"),
  });
  const total = results.reduce((n, r) => n + r.layout.length + r.unstyled.length + r.policy.length, 0);
  console.log(`reviewed ${results.length} sites: ${total} findings`);
}
