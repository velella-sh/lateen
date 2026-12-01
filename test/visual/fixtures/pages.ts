// The page set of the visual fixture site, in one list so the screenshot matrix (#499) can read it.
// Every entry is a URL path, the layout it uses and its language. Pages come from two places: the
// accessibility fixture (`from: "accessibility"`, reused as is) and this folder (`from: "gallery"`).
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type FixtureLang = "en" | "fa" | "ar";
export type FixtureLayout =
  | "api"
  | "api-reference"
  | "api-reference-index"
  | "blog"
  | "book"
  | "changelog"
  | "doc"
  | "embedded"
  | "gallery"
  | "guide"
  | "guide-index"
  | "home"
  | "list"
  | "not-found"
  | "post"
  | "quickstart"
  | "record"
  | "search-results"
  | "tutorial"
  | "versions";

export interface FixturePage {
  readonly name: string;
  /** URL path of the built page, with a trailing slash except for `/404.html`. */
  readonly path: string;
  /** Source file, relative to the folder it comes from. */
  readonly file: string;
  readonly from: "accessibility" | "gallery";
  readonly layout: FixtureLayout;
  readonly lang: FixtureLang;
}

const LANGS: readonly { readonly lang: FixtureLang; readonly prefix: string }[] = [
  { lang: "en", prefix: "" },
  { lang: "fa", prefix: "fa/" },
  { lang: "ar", prefix: "ar/" },
];

/** A page of the accessibility fixture, in every language it exists in. */
function shared(name: string, slug: string, layout: FixtureLayout, langs: readonly FixtureLang[]): FixturePage[] {
  return LANGS.filter((l) => langs.includes(l.lang)).map((l) => ({
    name: l.lang === "en" ? name : `${name} ${l.lang}`,
    path: `/${l.prefix}${slug === "index" ? "" : `${slug}/`}`,
    file: `${l.prefix}${slug}.md`,
    from: "accessibility" as const,
    layout,
    lang: l.lang,
  }));
}

export const ALL_LANGS: readonly FixtureLang[] = ["en", "fa", "ar"];

/** The fixture's pages: the layouts, the accessibility pages and the component gallery. */
export const PAGES: readonly FixturePage[] = [
  ...shared("home", "index", "home", ALL_LANGS).map((p) => (p.lang === "en" ? p : { ...p, layout: "doc" as const })),
  ...shared("document", "doc", "doc", ["en", "fa"]),
  ...shared("api", "api", "api", ["en", "fa"]),
  ...shared("changelog", "changelog", "changelog", ["en"]),
  ...shared("search results", "search", "search-results", ["en"]),
  ...shared("tutorial", "tutorial", "tutorial", ["en"]),
  ...shared("versions", "versions", "versions", ["en"]),
  ...shared("reports", "reports", "doc", ALL_LANGS),
  ...shared("cli demo", "cli-demo", "doc", ALL_LANGS),
  ...shared("brand", "brand", "doc", ALL_LANGS),
  ...shared("refinement", "refinement", "doc", ALL_LANGS),
  { name: "not found", path: "/404.html", file: "404.md", from: "accessibility", layout: "not-found", lang: "en" },
  ...LANGS.map((l): FixturePage => ({
    name: l.lang === "en" ? "gallery" : `gallery ${l.lang}`,
    path: `/${l.prefix}gallery/`,
    file: `${l.prefix}gallery.md`,
    from: "gallery",
    layout: "doc",
    lang: l.lang,
  })),
];

/**
 * A page the default-look fixture builds with no source file of its own: the engine writes it from a
 * collection, a view, the blog or the OpenAPI source. The screenshot matrix shoots these too.
 */
export interface GeneratedPage {
  readonly name: string;
  readonly path: string;
  readonly layout: FixtureLayout;
  readonly lang: FixtureLang;
}

export const GENERATED_PAGES: readonly GeneratedPage[] = [
  { name: "book record", path: "/books/a/", layout: "record", lang: "en" },
  { name: "book embedded", path: "/books/a/embed/", layout: "embedded", lang: "en" },
  { name: "blog archive", path: "/blog/archive/", layout: "blog", lang: "en" },
  { name: "blog post", path: "/blog/newer/", layout: "post", lang: "en" },
  { name: "api reference index", path: "/reference/", layout: "api-reference-index", lang: "en" },
  { name: "api reference operation", path: "/reference/createWidget/", layout: "api-reference", lang: "en" },
];

/** The pages that exist only in the default-look fixture, from files: see `stageLayoutPages` in build.ts. */
export const LAYOUT_PAGES: readonly FixturePage[] = [
  { name: "books", path: "/books/", file: "books.md", from: "accessibility", layout: "list", lang: "en" },
  { name: "books fa", path: "/fa/books/", file: "fa/books.md", from: "accessibility", layout: "list", lang: "fa" },
  { name: "book gallery", path: "/gallery-layout/", file: "gallery-layout.md", from: "accessibility", layout: "gallery", lang: "en" },
  { name: "guide", path: "/guide/install/", file: "guide/install.md", from: "accessibility", layout: "guide", lang: "en" },
  { name: "book", path: "/book/", file: "book.md", from: "gallery", layout: "book", lang: "en" },
  { name: "guide index", path: "/guides/", file: "guide-index.md", from: "gallery", layout: "guide-index", lang: "en" },
  { name: "books paged", path: "/books-paged/", file: "paginated-list.md", from: "gallery", layout: "list", lang: "en" },
  { name: "inventory", path: "/inventory/", file: "inventory.md", from: "gallery", layout: "doc", lang: "en" },
  { name: "quickstart", path: "/quickstart/", file: "quickstart.md", from: "gallery", layout: "quickstart", lang: "en" },
  { name: "data time", path: "/data-time/", file: "data-time.md", from: "accessibility", layout: "list", lang: "en" },
  { name: "collection api", path: "/collection-api/", file: "collection-api.md", from: "gallery", layout: "doc", lang: "en" },
];

/** Every page a matrix entry may name: the fixture's own and the default-look fixture's. */
export const ALL_PAGES: readonly (FixturePage | GeneratedPage)[] = [...PAGES, ...LAYOUT_PAGES, ...GENERATED_PAGES];

/** The gallery pages, one per language. */
export const GALLERY_PAGES: readonly FixturePage[] = PAGES.filter((p) => p.from === "gallery");

/** The component folders of the theme, sorted: the names the gallery must show. */
/** Components the article layouts mount themselves; the gallery has no directive to show them. */
export const LAYOUT_ONLY: ReadonlySet<string> = new Set(["add-to-calendar", "collection-api-schema", "record-history", "stale-notice"]);

export function componentNames(): string[] {
  const dir = fileURLToPath(new URL("../../../components/", import.meta.url));
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !LAYOUT_ONLY.has(entry.name))
    .map((entry) => entry.name)
    .sort();
}
