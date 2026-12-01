// Reads the shared corpus (scorecard/corpus) into pages every site converter can lay out in its
// own tool's content tree. The corpus is plain Markdown: a page has a title, a description, an order,
// a body, and links to other pages written as `[text](./NN-slug.md)`.
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const CORPUS_DIR = join(root, "scorecard/corpus");

export const LANGUAGES = ["en", "fa"] as const;
export type Language = (typeof LANGUAGES)[number];

export interface CorpusPage {
  readonly lang: Language;
  /** The file name without `.md`, for example `02-getting-started`. Unique within a language. */
  readonly slug: string;
  /** Absolute path of the corpus file. */
  readonly file: string;
  readonly title: string;
  readonly description: string;
  readonly order: number;
  /** The Markdown after the front matter, links and images untouched. */
  readonly body: string;
}

export interface Corpus {
  readonly dir: string;
  readonly pages: readonly CorpusPage[];
  /** File names in `assets/`; pages refer to them as `/assets/<name>`. */
  readonly assets: readonly string[];
}

/** Splits a Markdown file into its front matter and body. A file without front matter is an error. */
export function splitFrontMatter(source: string, file: string): { data: Record<string, unknown>; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source);
  if (match === null) throw new Error(`${file}: the corpus page has no front matter`);
  const data = parse(match[1] as string) as unknown;
  if (typeof data !== "object" || data === null) throw new Error(`${file}: the front matter is not a mapping`);
  return { data: data as Record<string, unknown>, body: (match[2] as string).replace(/^\n+/, "") };
}

/** Loads every page of every language, ordered by language then `order`. */
export function loadCorpus(dir: string = CORPUS_DIR): Corpus {
  const pages: CorpusPage[] = [];
  for (const lang of LANGUAGES) {
    for (const name of readdirSync(join(dir, lang)).filter((file) => file.endsWith(".md")).sort()) {
      const file = join(dir, lang, name);
      const { data, body } = splitFrontMatter(readFileSync(file, "utf8"), file);
      const { title, description, order } = data;
      if (typeof title !== "string" || typeof description !== "string" || typeof order !== "number") {
        throw new Error(`${file}: the front matter needs a string title, a string description and a number order`);
      }
      pages.push({ lang, slug: basename(name, ".md"), file, title, description, order, body });
    }
  }
  pages.sort((a, b) => LANGUAGES.indexOf(a.lang) - LANGUAGES.indexOf(b.lang) || a.order - b.order);
  return { dir, pages, assets: readdirSync(join(dir, "assets")).sort() };
}

/** Matches `](./slug.md)` and `](./slug.md#fragment)`; images and external links never match. */
const PAGE_LINK = /\]\(\.\/([a-z0-9-]+)\.md(#[^)]*)?\)/g;

/**
 * Rewrites every link between corpus pages. `target` receives the linked page's slug and returns the
 * URL (or relative path) the tool wants; the fragment is kept. A link to a slug the language does not
 * have is an error, so a converter cannot ship a broken internal link.
 */
export function rewriteLinks(body: string, lang: Language, corpus: Corpus, target: (page: CorpusPage) => string): string {
  return body.replace(PAGE_LINK, (_whole, slug: string, fragment: string | undefined) => {
    const page = corpus.pages.find((candidate) => candidate.lang === lang && candidate.slug === slug);
    if (page === undefined) throw new Error(`a ${lang} page links to ./${slug}.md, which does not exist`);
    return `](${target(page)}${fragment ?? ""})`;
  });
}

/** The pages of one language, in sidebar order. */
export function pagesOf(corpus: Corpus, lang: Language): readonly CorpusPage[] {
  return corpus.pages.filter((page) => page.lang === lang);
}
