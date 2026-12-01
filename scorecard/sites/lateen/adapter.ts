// The Lateen row: the same corpus, built with the packed Lateen tarball and the exact published Mizzen,
// in a clean folder, with the default preset and no overrides. This is what a user installs, so it is
// not built from the checkout's source (the acceptance gate does the same).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stringify } from "yaml";
import { LANGUAGES, pagesOf, rewriteLinks, type Corpus, type CorpusPage } from "../../corpus.ts";
import { root, run, slugPath, type SiteAdapter } from "../../adapter.ts";

/** The exact installed engine, not the range in package.json. */
export function mizzenVersion(): string {
  return (JSON.parse(readFileSync(join(root, "node_modules/@velella/mizzen/package.json"), "utf8")) as { version: string }).version;
}

/** Packs this checkout into `into` and returns the tarball path. A test or the release can name a published spec instead. */
export function pack(into: string, spec: string | undefined = process.env.SCORECARD_LATEEN_SPEC): string {
  const args = spec === undefined ? ["pack", "--json", "--pack-destination", into] : ["pack", spec, "--json", "--pack-destination", into];
  const output = JSON.parse(execFileSync("npm", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] })) as Record<string, { filename: string }>;
  const [tarball] = Object.values(output);
  if (tarball === undefined) throw new Error("npm pack produced no tarball");
  return join(into, tarball.filename);
}

const urlOf = (page: CorpusPage): string => slugPath(page);

function front(page: CorpusPage): string {
  const lines = [
    `title: ${JSON.stringify(page.title)}`,
    `description: ${JSON.stringify(page.description)}`,
    "layout: doc",
    `permalink: ${urlOf(page)}`,
    `lang: ${page.lang}`,
    ...(page.lang === "fa" ? ["dir: rtl"] : []),
    `order: ${page.order}`,
  ];
  return `---\n${lines.join("\n")}\n---\n\n`;
}

const adapter: SiteAdapter & { install(workDir: string): void } = {
  name: "lateen",
  label: "Lateen",
  theme: "the default `lateen` preset, with no overrides",
  packages: ["@velella/lateen", "@velella/mizzen"],
  urlOf,
  install(workDir) {
    const tarballs = join(workDir, ".tarball");
    mkdirSync(tarballs, { recursive: true });
    const tarball = pack(tarballs);
    run("npm", ["install", "--no-audit", "--no-fund", "--no-save", tarball, `@velella/mizzen@${mizzenVersion()}`], workDir);
    rmSync(tarballs, { recursive: true, force: true });
  },
  convert(corpus: Corpus, workDir) {
    const site = join(workDir, "site");
    rmSync(site, { recursive: true, force: true });
    mkdirSync(join(site, "assets"), { recursive: true });
    for (const asset of corpus.assets) writeFileSync(join(site, "assets", asset), readFileSync(join(corpus.dir, "assets", asset)));
    // The sidebar is the site's navigation file: one group per language, as a user writes it.
    const nav = LANGUAGES.map((lang) => ({
      title: lang === "fa" ? "راهنما" : "Guide",
      children: pagesOf(corpus, lang).map((page) => ({ title: page.title, url: urlOf(page) })),
    }));
    mkdirSync(join(site, "_data"), { recursive: true });
    writeFileSync(join(site, "_data/navigation.yml"), stringify({ main: nav }));
    for (const page of corpus.pages) {
      const dir = join(site, page.lang, page.slug);
      mkdirSync(dir, { recursive: true });
      const body = rewriteLinks(page.body, page.lang, corpus, urlOf);
      writeFileSync(join(dir, "index.md"), `${front(page)}${body}`);
    }
    writeFileSync(
      join(site, "index.md"),
      "---\ntitle: Field weather network\ndescription: A small community network of weather stations.\nlayout: doc\npermalink: /\n---\n\nSee the [English guide](/en/01-index/) or the [Persian guide](/fa/01-index/).\n",
    );
    writeFileSync(
      join(site, "mizzen.yml"),
      [
        "title: Field weather network",
        "description: A small community network of weather stations.",
        "lang: en",
        "url: https://example.com",
        'base: ""',
        "languages:",
        "  - { code: en, name: English, prefix: /en }",
        "  - { code: fa, name: فارسی, prefix: /fa }",
        "theme:",
        '  name: "@velella/lateen"',
        "",
      ].join("\n"),
    );
  },
  build(workDir, outDir) {
    run(join(workDir, "node_modules/.bin/mizzen"), ["build", "site", "--out", outDir], workDir);
  },
};

export default adapter;
