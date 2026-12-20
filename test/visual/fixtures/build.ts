// Builds the visual fixture site. The pages of the accessibility fixture are linked into a staging
// folder, not copied, next to the gallery pages of this folder, so there is one copy of each page.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { linkSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PAGES } from "./pages.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const HERE = fileURLToPath(new URL("./", import.meta.url));
const A11Y_SITE = join(ROOT, "test/accessibility/fixtures/site");
const GALLERY_SITE = join(HERE, "site");
// The blog and the API reference are shot from the data of their own fixtures, linked, not copied.
const BLOG_FIXTURE = join(ROOT, "fixtures/blog");
const API_REFERENCE_FIXTURE = join(ROOT, "fixtures/api-reference");

/** The accessibility fixture's folders the pages need: data for the reports and the brand fonts. */
const SHARED_FOLDERS = ["_data", "fonts"];

/** The gallery's own folders: its image and its data (the reports, the schema, the variables and the drift evidence). */
const GALLERY_FOLDERS = ["assets", "_data", "_templates", "tool"];

/** Hard-links a file, or every file under a folder, to `at`. The engine skips symbolic links; a hard link shares the bytes and is not a copy. */
function link(target: string, at: string): void {
  mkdirSync(dirname(at), { recursive: true });
  if (statSync(target).isDirectory()) {
    for (const entry of readdirSync(target).sort()) link(join(target, entry), join(at, entry));
    return;
  }
  linkSync(target, at);
}

/** The fixtures: the main one matches the accessibility fixture; `default` has no preset and no font override. */
export type FixtureName = "main" | "default";

/** The base path the default-look fixture is built under, so one server can hold both fixtures. */
export const DEFAULT_LOOK_BASE = "/default-look";

/**
 * The pages only the default-look fixture shoots: one page for each layout the main fixture has no
 * page for (the guide pages, the guide index, the quickstart, the blog, the API reference and the
 * embedded record). The main fixture stays as it is, so the accessibility gate and its baselines hold.
 */
function stageLayoutPages(dir: string): void {
  // The guide index and the quickstart have no page in the accessibility fixture.
  link(join(GALLERY_SITE, "guide-index.md"), join(dir, "guide-index.md"));
  link(join(GALLERY_SITE, "quickstart.md"), join(dir, "quickstart.md"));
  link(join(GALLERY_SITE, "book.md"), join(dir, "book.md"));
  link(join(GALLERY_SITE, "paginated-list.md"), join(dir, "paginated-list.md"));
  // The guide pages in every language, and the embed template the books' embedded view uses.
  for (const prefix of ["", "fa/", "ar/"]) link(join(A11Y_SITE, `${prefix}guide`), join(dir, `${prefix}guide`));
  link(join(A11Y_SITE, "fa/data-time.md"), join(dir, "fa/data-time.md"));
  link(join(A11Y_SITE, "books.md"), join(dir, "books.md"));
  link(join(A11Y_SITE, "fa/books.md"), join(dir, "fa/books.md"));
  link(join(A11Y_SITE, "_templates/books-embed.md"), join(dir, "_templates/books-embed.md"));
  // The blog posts and authors, and the OpenAPI source of the API reference.
  link(join(BLOG_FIXTURE, "posts"), join(dir, "posts"));
  link(join(BLOG_FIXTURE, "_data/authors.yml"), join(dir, "_data/authors.yml"));
  link(join(API_REFERENCE_FIXTURE, "openapi.json"), join(dir, "openapi.json"));
}

/** Lays out the staging folder at `dir` and returns it. Only the pages in PAGES are linked in. */
export function stageFixture(dir: string, fixture: FixtureName = "main"): string {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  link(fixture === "default" ? join(HERE, "default/mizzen.yml") : join(HERE, "mizzen.yml"), join(dir, "mizzen.yml"));
  // The default look ships its own fonts; only the main fixture needs the example fonts.
  for (const folder of SHARED_FOLDERS) {
    if (fixture === "default" && folder === "fonts") continue;
    link(join(A11Y_SITE, folder), join(dir, folder));
  }
  for (const page of PAGES) {
    link(join(page.from === "gallery" ? GALLERY_SITE : A11Y_SITE, page.file), join(dir, page.file));
  }
  // The gallery layout has no directive of its own, so its state shots need a page that uses it.
  link(join(A11Y_SITE, "gallery-layout.md"), join(dir, "gallery-layout.md"));
  // The subscribe panel's copy button lives on a list page with a calendar.
  link(join(A11Y_SITE, "data-time.md"), join(dir, "data-time.md"));
  link(join(ROOT, "test/acceptance/site/personal-reading-view.md"), join(dir, "personal-reading-view.md"));
  // The inventory page holds states that would change the screenshot matrix, and the stale notice.
  link(join(GALLERY_SITE, "collection-api.md"), join(dir, "collection-api.md"));
  link(join(GALLERY_SITE, "inventory.md"), join(dir, "inventory.md"));
  link(join(ROOT, "fixtures/docs-health-dashboard/dashboard.md"), join(dir, "docs-health.md"));
  link(join(ROOT, "site/_data/docs-health-dashboard.json"), join(dir, "_data/docs-health-dashboard.json"));
  link(join(ROOT, "fixtures/migration-report-page/report.md"), join(dir, "migration-coverage.md"));
  link(join(ROOT, "site/_data/migration.json"), join(dir, "_data/migration.json"));
  for (const source of ["material", "nextra"]) {
    const file = `_data/migration-audit/2026-12-20/${source}.json`;
    link(join(ROOT, "site", file), join(dir, file));
  }
  link(join(ROOT, "site/_data/site-diff.json"), join(dir, "_data/site-diff.json"));
  link(join(A11Y_SITE, "stale.md"), join(dir, "stale.md"));
  if (fixture === "default") stageLayoutPages(dir);
  for (const entry of readdirSync(GALLERY_SITE, { withFileTypes: true })) {
    if (entry.isDirectory() && GALLERY_FOLDERS.includes(entry.name)) link(join(GALLERY_SITE, entry.name), join(dir, entry.name));
  }
  if (fixture === "default") rebaseDrift(dir);
  return dir;
}

/** The drift evidence is keyed by exact URL, base included, so the default look's copy gets its `/default-look` prefix. */
function rebaseDrift(dir: string): void {
  const file = join(dir, "_data/drift.json");
  const pages = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  rmSync(file); // The file is a hard link: remove it so the original keeps its bytes.
  writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(pages).map(([url, v]) => [`/default-look${url}`, v])), null, 2));
}

/** The files a failed build blames for a layout the theme does not have: the only error an older release raises on today's pages. */
export function unknownLayoutFiles(output: string): string[] {
  const files = new Set<string>();
  for (const line of output.replace(/\x1b\[[0-9;]*m/g, "").split("\n")) {
    const match = /^(\S+?):\d+:\d+\s+render\.unknown-layout\s/.exec(line);
    if (match?.[1] !== undefined && !match[1].startsWith("_data/")) files.add(match[1]);
  }
  return [...files].sort();
}

/**
 * Builds the fixture into `out` with the theme of this checkout, or the theme folder `theme`. Throws when the build fails.
 * With `dropUnrenderable`, a page whose layout the theme does not have is left out and the build runs again, so an
 * older release can be shot with today's fixture: the pages it has no layout for are simply not in its capture.
 */
export function buildFixture(
  out: string,
  staging = join(ROOT, `.mizzen/visual/fixture-src-${randomUUID()}`),
  fixture: FixtureName = "main",
  theme: string = ROOT,
  dropUnrenderable = false,
): void {
  stageFixture(staging, fixture);
  try {
    const bin = join(dirname(createRequire(import.meta.url).resolve("@velella/mizzen/package.json")), "bin/mizzen.js");
    for (let attempt = 0; ; attempt++) {
      const result = spawnSync(process.execPath, [bin, "build", staging, "--theme", theme, "--out", out], {
        cwd: ROOT,
        encoding: "utf8",
      });
      if (result.error !== undefined) throw result.error;
      if (result.status === 0) return;
      const dropped = dropUnrenderable && attempt < 3 ? unknownLayoutFiles(`${result.stdout}\n${result.stderr}`) : [];
      if (dropped.length === 0) throw new Error(`mizzen build failed\n${result.stdout}\n${result.stderr}`);
      for (const file of dropped) rmSync(join(staging, file), { force: true });
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
