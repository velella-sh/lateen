// The VitePress row: the default theme, unmodified beyond documented options.
//
// Versions: vitepress 1.6.4 is the `latest` dist-tag on npm (2.0.0-alpha.* is only on `next`, so not stable).
// vue 3.5.46 is the newest 3.5 release, which satisfies VitePress's own range (^3.5.13). Both are pinned
// exactly in package.json and package-lock.json. VitePress declares no Node engine floor; it builds on Node 24.
//
// Layout: English is the `root` locale (the documented way to have one default-language locale), so its pages
// are at /<slug>.html; Persian is the `fa` locale at /fa/<slug>.html. `cleanUrls` is left at its documented
// default (false), so every page is built as a .html file.
//
// RTL: the `fa` locale sets `lang: 'fa'` and `dir: 'rtl'` (the documented locale options). VitePress writes
// both onto <html>. The default theme's own RTL support is whatever those options give; nothing else is added.
//
// Search: `themeConfig.search = { provider: 'local' }` is included. It is an opt-in documented option, not a
// default (without it the default theme has no search at all). It is built entirely on the client: a
// MiniSearch index is a JavaScript bundle loaded by the search dialog, so with JavaScript off there is NO
// working search; the search button is only rendered by Vue, and the static HTML has no search form or fallback.
//
// Deviations from defaults: the search option above; the `fa` locale's translated title, description,
// language label and sidebar group title; and the output folder, passed as `--outDir` by the builder. English pages
// have no home layout: the corpus index is an ordinary page. No custom CSS, no theme extension, no theme tuning.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pagesOf, rewriteLinks, type Corpus, type CorpusPage } from "../../corpus.ts";
import { runBin, type SiteAdapter } from "../../adapter.ts";

// Without cleanUrls, VitePress writes <path>.html and links to <path>.html.
const urlOf = (page: CorpusPage): string => (page.lang === "en" ? `/${page.slug}.html` : `/fa/${page.slug}.html`);

function front(page: CorpusPage): string {
  return `---\ntitle: ${JSON.stringify(page.title)}\ndescription: ${JSON.stringify(page.description)}\n---\n\n`;
}

function config(corpus: Corpus): string {
  const sidebar = (lang: "en" | "fa", text: string) => [
    { text, items: pagesOf(corpus, lang).map((page) => ({ text: page.title, link: urlOf(page).replace(/\.html$/, "") })) },
  ];
  const settings = {
    title: "Field weather network",
    description: "A small community network of weather stations.",
    cleanUrls: false,
    locales: {
      root: { label: "English", lang: "en", themeConfig: { sidebar: sidebar("en", "Guide") } },
      fa: {
        label: "فارسی",
        lang: "fa",
        dir: "rtl",
        title: "شبکهٔ ایستگاه‌های هواشناسی",
        description: "شبکهٔ کوچک ایستگاه‌های هواشناسی محلی.",
        themeConfig: { sidebar: sidebar("fa", "راهنما") },
      },
    },
    themeConfig: { search: { provider: "local" } },
  };
  return `import { defineConfig } from "vitepress";\n\nexport default defineConfig(${JSON.stringify(settings, null, 2)});\n`;
}

const adapter: SiteAdapter = {
  name: "vitepress",
  label: "VitePress",
  theme: "the VitePress default theme, with local search enabled",
  packages: ["vitepress", "vue"],
  urlOf,
  convert(corpus, workDir) {
    const docs = join(workDir, "docs");
    rmSync(docs, { recursive: true, force: true });
    mkdirSync(join(docs, ".vitepress"), { recursive: true });
    mkdirSync(join(docs, "fa"), { recursive: true });
    mkdirSync(join(docs, "public/assets"), { recursive: true });
    for (const asset of corpus.assets) writeFileSync(join(docs, "public/assets", asset), readFileSync(join(corpus.dir, "assets", asset)));
    for (const page of corpus.pages) {
      const body = rewriteLinks(page.body, page.lang, corpus, urlOf);
      writeFileSync(join(docs, page.lang === "en" ? "" : "fa", `${page.slug}.md`), `${front(page)}${body}`);
    }
    writeFileSync(join(docs, ".vitepress/config.ts"), config(corpus));
  },
  build(workDir, outDir) {
    runBin("vitepress", ["build", "docs", "--outDir", outDir], workDir);
  },
};

export default adapter;
