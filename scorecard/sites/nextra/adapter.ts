// The Nextra row: Nextra 4 with `nextra-theme-docs` on Next.js (App Router), its default theme, built as a
// static export from the shared corpus. No custom CSS, no theme tuning, no component overrides.
//
// Versions (exact, the newest stable releases of each as of the lock, all running on Node 24):
//   next 16.4.6          latest dist-tag; Nextra 4 declares `next >=14`.
//   react / react-dom 19.3.1   latest dist-tag; Next 16 requires React 19.
//   nextra 4.6.1, nextra-theme-docs 4.6.1   latest dist-tag; the theme pins nextra to its own version.
//   zod 4.1.13           NOT the newest. Nextra declares `zod ^4.1.12`, but zod 4.6.7 (the latest) makes the theme's
//                        `<Layout>` throw "expected nonoptional, received undefined at children" on every page, so
//                        the newest 4.1.x is pinned directly. Nothing else in the site uses zod.
//   pagefind 1.6.0 (dev)   latest stable; Nextra's default search (a `<Search>` in the theme's navbar) loads
//                          the index from `/_pagefind/`, and the index is built after `next build`.
//
// RTL: Nextra's i18n guide puts `<html lang={lang} dir={dir}>` in `app/[lang]/layout.jsx` and renders the
// theme's `<Layout>` and `nextra/components` `<Head>` inside it. The setting used is exactly that:
// `<html lang="fa" dir="rtl" suppressHydrationWarning>` for the `fa` segment, `lang="en" dir="ltr"` for `en`.
// `<Layout>` is also given `i18n={[{ locale, name }]}`, which shows the theme's language switcher.
//
// Search with JavaScript off: there is none. Search is Pagefind's client-side index queried by the theme's
// search box, which is a script-driven component; without JavaScript the box does nothing. Navigation still
// works from the server-rendered sidebar, table of contents and links.
//
// Deviations from the defaults:
//   - `unstable_shouldAddLocaleToLinks: true` (Nextra's documented option for i18n without its middleware) and
//     `i18n: { locales, defaultLocale }` in the Next config (Nextra reads it to find `content/<lang>/`).
//   - `output: "export"`, `trailingSlash: true` and `images.unoptimized: true`, which Next requires for a static
//     export served by a plain file server. Pages are `/<lang>/<slug>/`.
//   - Nextra's i18n guide adds a `middleware.js` that redirects `/` to a locale. Middleware cannot run in a
//     static export, so it is omitted; the site root has no page, and each language is reached at `/en/...`
//     or `/fa/...`. Next's own `i18n` config key is not used (it is Pages Router only).
//   - The Pagefind step is Nextra's documented `postbuild` script, pointed at the export (`out/`) because
//     the default site (`.next/server/app`) is not what a static export serves.
//   - A `jsconfig.json` is written (React JSX) only because the work folder sits inside a repository whose
//     tsconfig.json selects Preact; a standalone Nextra project does not need it.
//   - Titles in the sidebar come from `_meta.js` (the documented way to order and name pages); the `order`
//     front matter is turned into the key order of `_meta.js`.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pagesOf, rewriteLinks, LANGUAGES, type Corpus, type CorpusPage } from "../../corpus.ts";
import { run, slugPath, type SiteAdapter } from "../../adapter.ts";

const urlOf = (page: CorpusPage): string => slugPath(page);

const nextConfig = `import nextra from "nextra";

const withNextra = nextra({ unstable_shouldAddLocaleToLinks: true });

export default withNextra({
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  i18n: { locales: ["en", "fa"], defaultLocale: "en" },
});
`;

// The work folder sits inside a repository whose tsconfig.json selects Preact for JSX; a jsconfig.json of its own
// stops Next from picking that one up and keeps JSX on React.
const jsconfig = `{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "react" } }\n`;

const mdxComponents = `import { useMDXComponents as getDocsMDXComponents } from "nextra-theme-docs";

const docsComponents = getDocsMDXComponents();

export const useMDXComponents = (components) => ({
  ...docsComponents,
  ...components,
});
`;

const layout = `import { Footer, Layout, Navbar } from "nextra-theme-docs";
import { Head } from "nextra/components";
import { getPageMap } from "nextra/page-map";
import "nextra-theme-docs/style.css";

export const metadata = {
  title: { default: "Field weather network", template: "%s - Field weather network" },
  description: "A small community network of weather stations.",
};

const languages = [
  { locale: "en", name: "English" },
  { locale: "fa", name: "فارسی" },
];

export function generateStaticParams() {
  return languages.map(({ locale }) => ({ lang: locale }));
}

export default async function RootLayout({ children, params }) {
  const { lang } = await params;
  const pageMap = await getPageMap("/" + lang);
  return (
    <html lang={lang} dir={lang === "fa" ? "rtl" : "ltr"} suppressHydrationWarning>
      <Head />
      <body>
        <Layout
          navbar={<Navbar logo={<b>Field weather network</b>} />}
          pageMap={pageMap}
          footer={<Footer>Field weather network</Footer>}
          i18n={languages}
        >
          {children}
        </Layout>
      </body>
    </html>
  );
}
`;

const page = `import { generateStaticParamsFor, importPage } from "nextra/pages";
import { useMDXComponents as getMDXComponents } from "../../../mdx-components.js";

export const generateStaticParams = generateStaticParamsFor("mdxPath", "lang");

export async function generateMetadata(props) {
  const params = await props.params;
  const { metadata } = await importPage(params.mdxPath, params.lang);
  return metadata;
}

const Wrapper = getMDXComponents().wrapper;

export default async function Page(props) {
  const params = await props.params;
  const { default: MDXContent, toc, metadata, sourceCode } = await importPage(params.mdxPath, params.lang);
  return (
    <Wrapper toc={toc} metadata={metadata} sourceCode={sourceCode}>
      <MDXContent {...props} params={params} />
    </Wrapper>
  );
}
`;

function front(page: CorpusPage): string {
  return `---\ntitle: ${JSON.stringify(page.title)}\ndescription: ${JSON.stringify(page.description)}\n---\n\n`;
}

const adapter: SiteAdapter = {
  name: "nextra",
  label: "Nextra",
  theme: "the default `nextra-theme-docs` theme, with no custom CSS",
  packages: ["next", "nextra", "nextra-theme-docs"],
  urlOf,
  convert(corpus: Corpus, workDir) {
    for (const dir of ["app", "content", "public"]) rmSync(join(workDir, dir), { recursive: true, force: true });
    mkdirSync(join(workDir, "app/[lang]/[[...mdxPath]]"), { recursive: true });
    mkdirSync(join(workDir, "public/assets"), { recursive: true });
    writeFileSync(join(workDir, "next.config.mjs"), nextConfig);
    writeFileSync(join(workDir, "jsconfig.json"), jsconfig);
    writeFileSync(join(workDir, "mdx-components.js"), mdxComponents);
    writeFileSync(join(workDir, "app/[lang]/layout.jsx"), layout);
    writeFileSync(join(workDir, "app/[lang]/[[...mdxPath]]/page.jsx"), page);
    for (const asset of corpus.assets) writeFileSync(join(workDir, "public/assets", asset), readFileSync(join(corpus.dir, "assets", asset)));
    for (const lang of LANGUAGES) {
      const dir = join(workDir, "content", lang);
      mkdirSync(dir, { recursive: true });
      const meta = pagesOf(corpus, lang).map((p) => `  ${JSON.stringify(p.slug)}: ${JSON.stringify(p.title)},\n`).join("");
      writeFileSync(join(dir, "_meta.js"), `export default {\n${meta}};\n`);
      for (const p of pagesOf(corpus, lang)) {
        writeFileSync(join(dir, `${p.slug}.md`), `${front(p)}${rewriteLinks(p.body, lang, corpus, urlOf)}`);
      }
    }
  },
  build(workDir, outDir) {
    run("npm", ["run", "build"], workDir, { NEXT_TELEMETRY_DISABLED: "1" });
    cpSync(join(workDir, "out"), outDir, { recursive: true });
  },
};

export default adapter;
