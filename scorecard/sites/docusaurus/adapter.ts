// The Docusaurus row: the classic preset (`@docusaurus/preset-classic`, which bundles `theme-classic`)
// with its default theme, no custom CSS, no swizzling.
//
// Versions: @docusaurus/core and @docusaurus/preset-classic 3.10.2 are the newest stable releases on npm
// (engines: node >=20, so they run on Node 24). react and react-dom 19.3.1 are the newest stable releases
// and inside the declared peer range (^18 || ^19). All four are pinned exactly, and package-lock.json pins
// the rest of the tree for `npm ci`.
//
// RTL: documented i18n. `i18n.locales: ["en", "fa"]` with
// `localeConfigs.fa.direction = "rtl"` in docusaurus.config.js. Docusaurus then writes
// `<html lang="fa" dir="rtl">` on every Persian page and loads its RTL stylesheet variant. Persian content lives in
// `docs-fa/` and English in `docs/` (see below for why not `i18n/fa/docusaurus-plugin-content-docs/current/`).
//
// Search: the classic preset ships NO search (Algolia DocSearch needs an external account and
// `themeConfig.algolia`; local search is a third-party plugin). None is added, so there is no search box
// and nothing to work with JavaScript off. The navbar, sidebar, and content are server-rendered
// static HTML and readable and navigable without JavaScript.
//
// Why not the i18n folder: the docs plugin takes its list of pages only from the `docs/` folder and uses
// `i18n/fa/docusaurus-plugin-content-docs/current/` only to replace a file of the same name there, so a Persian
// site with different file names (and fewer pages) would list the 15 English pages too. docusaurus.config.js
// therefore sets the docs `path` per locale (English `docs`, Persian `docs-fa`), read from
// DOCUSAURUS_CURRENT_LOCALE in a getter because the config module is loaded once.
//
// Deviations from defaults, all via documented options: `docs.routeBasePath: "/"` serves docs at the root
// (no landing page; the first corpus page is the home); `blog: false`; a title and URL
// (required); `localeDropdown` in the navbar so the two languages are reachable from each other (the
// default navbar has no such item); explicit `slug` front matter (the first page is `/`) to keep the `NN-` prefix, which Docusaurus
// otherwise strips from file names; `sidebar_position` from the corpus order.
//
// URL scheme: English `/<slug>/`, Persian `/fa/<slug>/`; the first page is `/` and `/fa/` (the default locale has no prefix). One build
// of all locales goes into one outDir.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pagesOf, rewriteLinks, type Corpus, type CorpusPage } from "../../corpus.ts";
import { runBin, type SiteAdapter } from "../../adapter.ts";

// The first page (order 1) is the docs home at `/` (`slug: /`); Docusaurus needs a page there for the navbar title link.
const isHome = (page: CorpusPage): boolean => page.order === 1;
const urlOf = (page: CorpusPage): string => `${page.lang === "fa" ? "/fa" : ""}/${isHome(page) ? "" : `${page.slug}/`}`;

function front(page: CorpusPage): string {
  return `---\ntitle: ${JSON.stringify(page.title)}\ndescription: ${JSON.stringify(page.description)}\nslug: ${JSON.stringify(isHome(page) ? "/" : `/${page.slug}`)}\nsidebar_position: ${page.order}\n---\n\n`;
}

const adapter: SiteAdapter = {
  name: "docusaurus",
  label: "Docusaurus",
  theme: "the classic preset's default theme (`theme-classic`), no custom CSS",
  packages: ["@docusaurus/core", "@docusaurus/preset-classic"],
  urlOf,
  convert(corpus: Corpus, workDir) {
    const dirs = { en: join(workDir, "docs"), fa: join(workDir, "docs-fa") };
    for (const dir of [...Object.values(dirs), join(workDir, "static/assets")]) {
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
    }
    for (const asset of corpus.assets) writeFileSync(join(workDir, "static/assets", asset), readFileSync(join(corpus.dir, "assets", asset)));
    for (const lang of ["en", "fa"] as const) {
      for (const page of pagesOf(corpus, lang)) {
        writeFileSync(join(dirs[lang], `${page.slug}.md`), `${front(page)}${rewriteLinks(page.body, lang, corpus, urlOf)}`);
      }
    }
  },
  build(workDir, outDir) {
    runBin("docusaurus", ["build", "--out-dir", outDir], workDir, { DOCUSAURUS_TELEMETRY_DISABLED: "1", CI: "true" });
  },
};

export default adapter;
