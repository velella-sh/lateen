import type { Heading, NavGroup, NavItem, Page, Site } from "@velella/mizzen/contracts";
import { isRecord } from "./guards.ts";
import {
  attributeOf,
  closest,
  createElement,
  elementsOf,
  parseFragment,
  removeNode,
  replaceNode,
  serializeFragment,
  setAttribute,
  textContent,
  type HtmlElement,
} from "./html-ast.ts";

/**
 * The model behind `layout: book`: one branch of the navigation turned into chapters, and each
 * chapter's body made safe to sit beside the others in one document.
 *
 * The engine decides the order (`site.nav`) and supplies each page's HTML. This file only places
 * pages together, gives every id a chapter prefix, and points links that stay inside the book at the
 * chapter that holds them. It reads nothing from disk and computes nothing the engine already gives.
 */

/** Separates a chapter's id from an id that came from its page, so two chapters never share one. */
export const ID_SEPARATOR = "--";

/** The origin a relative address is resolved against. `.invalid` never resolves, so it never matches a real site. */
const LOCAL_ORIGIN = "https://book.invalid";

/** The attributes whose value is one or more ids on the same page. */
const ID_REFERENCES = [
  "aria-labelledby",
  "aria-describedby",
  "aria-controls",
  "aria-owns",
  "aria-details",
  "aria-activedescendant",
  "for",
  "headers",
  "popovertarget",
  "list",
  "form",
] as const;

/** A heading of a chapter that the contents list links to. */
export interface BookHeading {
  /** The id the heading has inside the book. */
  readonly id: string;
  readonly text: string;
}

/** One page of the section, placed as a chapter. */
export interface BookChapter {
  readonly page: Page;
  /** The chapter's section id, and the prefix of every id inside it. */
  readonly id: string;
  /** The id of the chapter's own heading. */
  readonly titleId: string;
  readonly title: string;
  /** The titles of the navigation groups the page sits in, below the section itself. */
  readonly parts: readonly string[];
  /** The chapter's `h2` headings, for the contents list. */
  readonly headings: readonly BookHeading[];
  /** The page body with unique ids and in-book links. */
  readonly html: string;
}

/** An entry of the contents: a group of chapters under a title, or one chapter. */
export type BookNode =
  | { readonly kind: "part"; readonly title: string; readonly children: readonly BookNode[] }
  | { readonly kind: "chapter"; readonly chapter: BookChapter };

/** A section that was found and has chapters. */
export interface Book {
  readonly ok: true;
  /** The title of the section: its navigation group's title, or the list's name. */
  readonly title: string;
  /** The contents tree, in navigation order. */
  readonly nodes: readonly BookNode[];
  /** Every chapter in reading order. */
  readonly chapters: readonly BookChapter[];
}

/** A section that cannot be printed, with the reason the author needs. */
export interface BookProblem {
  readonly ok: false;
  readonly reason: "missing" | "unknown" | "empty";
  /** The `book.section` value as written; empty when the page gave none. */
  readonly section: string;
}

/** True when a navigation item is a group. */
function isGroup(item: NavItem): item is NavGroup {
  return "children" in item;
}

/** A title in the form paths compare it: trimmed, lower case. */
function titleKey(title: string): string {
  return title.trim().toLowerCase();
}

/** The `book.section` front matter as written, or `undefined` when it holds no usable text. */
export function sectionOf(page: Pick<Page, "frontMatter">): string | undefined {
  const book = page.frontMatter.book;
  if (!isRecord(book)) return undefined;
  const section = book.section;
  return typeof section === "string" && section.trim() !== "" ? section.trim() : undefined;
}

/** The text of a `book` front-matter key, or `undefined` when it is not a usable string or number. */
export function bookText(page: Pick<Page, "frontMatter">, key: string): string | undefined {
  const book = page.frontMatter.book;
  if (!isRecord(book)) return undefined;
  const value = book[key];
  if (typeof value === "number") return String(value);
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** A found branch of the navigation: its title and its items. */
interface Branch {
  readonly title: string;
  readonly items: readonly NavItem[];
}

/** Follows group titles from `items`, one per segment, and returns the group the last one names. */
function descend(items: readonly NavItem[], segments: readonly string[]): NavGroup | undefined {
  let level = items;
  let group: NavGroup | undefined;
  for (const segment of segments) {
    group = level.filter(isGroup).find((candidate) => titleKey(candidate.title) === titleKey(segment));
    if (group === undefined) return undefined;
    level = group.children;
  }
  return group;
}

/**
 * The branch a section path names. The path is the titles of nested navigation groups joined by `/`,
 * such as `Guides/Install`. It may start with the name of a navigation list (`main/Guides`); without
 * one, every list is searched in order. A path that is only a list name takes the whole list.
 */
export function branchOf(site: Pick<Site, "nav">, section: string): Branch | undefined {
  const segments = section.split("/").map((part) => part.trim()).filter((part) => part !== "");
  if (segments.length === 0) return undefined;
  const [first = "", ...rest] = segments;
  const list = site.nav[first];
  if (list !== undefined) {
    if (rest.length === 0) return { title: first, items: list };
    const group = descend(list, rest);
    if (group !== undefined) return { title: group.title, items: group.children };
  }
  for (const items of Object.values(site.nav)) {
    const group = descend(items, segments);
    if (group !== undefined) return { title: group.title, items: group.children };
  }
  return undefined;
}

/** A page address in the form pages are compared by: decoded, with a trailing slash, no `index.html`. */
export function urlKey(pathname: string): string {
  let path = pathname;
  try {
    path = decodeURI(pathname);
  } catch {
    // A malformed escape is compared as written.
  }
  path = path.replace(/\/index\.html$/i, "/");
  const last = path.slice(path.lastIndexOf("/") + 1);
  return path.endsWith("/") || last.includes(".") ? path : `${path}/`;
}

/** A readable, lower-case slug of a page address: its path segments joined by `-`, with no repeated `-`. */
function slugOf(url: string): string {
  const slug = urlKey(url)
    .split("/")
    .filter((part) => part !== "")
    .join("-")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug === "" ? "home" : slug;
}

/** Chapter ids that no two chapters share: `c<number>-<slug>`, so equal slugs still differ. */
export function chapterId(index: number, url: string): string {
  return `c${index + 1}-${slugOf(url)}`;
}

/** The ids a value lists, split on whitespace. */
function tokens(value: string): string[] {
  return value.split(/\s+/).filter((token) => token !== "");
}

/** `id` inside the chapter `chapter`. */
function scoped(chapter: string, id: string): string {
  return `${chapter}${ID_SEPARATOR}${id}`;
}

/** A fragment as the id it names: percent escapes decoded when they are valid. */
function fragmentId(fragment: string): string {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

/** What a link resolves to, as the chapter map sees it. */
interface Targets {
  /** Chapter ids by page address key. */
  readonly byUrl: ReadonlyMap<string, string>;
  /** The origin of the site's own absolute `url`, so a link written with it counts as a link inside the site. */
  readonly siteOrigin: string | undefined;
}

/** The origin of an absolute site address, or `undefined`. */
function originOf(url: string | undefined): string | undefined {
  if (url === undefined || url === "") return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

/** The page key of a navigation address, or `undefined` for an address on another site. */
function navKey(url: string, siteOrigin: string | undefined): string | undefined {
  try {
    const resolved = new URL(url, LOCAL_ORIGIN);
    const local = resolved.origin === LOCAL_ORIGIN || (siteOrigin !== undefined && resolved.origin === siteOrigin);
    return local ? urlKey(resolved.pathname) : undefined;
  } catch {
    return undefined;
  }
}

/** Replaces `element` with a heading of another level that keeps its attributes and content. */
function retag(element: HtmlElement, name: string): void {
  const parent = element.parentNode;
  if (parent === null) return;
  const replacement = createElement(
    name,
    element.attrs.map((attribute) => [attribute.name, attribute.value] as const),
    element.childNodes,
  );
  replaceNode(parent, element, [replacement]);
}

/**
 * Moves every heading one level down, so the chapter's own title is the only `h2` and the page's
 * sections sit under it. `h6` stays. A leading `h1` that repeats the chapter title is dropped.
 */
function demoteHeadings(root: ReturnType<typeof parseFragment>, title: string): void {
  const first = elementsOf(root, (element) => element.tagName === "h1")[0];
  if (first !== undefined && textContent(first).trim() === title.trim()) {
    const parent = first.parentNode;
    if (parent !== null) removeNode(parent, first);
  }
  for (const heading of elementsOf(root, (element) => /^h[1-5]$/.test(element.tagName))) {
    retag(heading, `h${Number(heading.tagName.slice(1)) + 1}`);
  }
}

/** True when `element` sits inside code, whose text is shown as written and never linked. */
function inCode(element: HtmlElement): boolean {
  return closest(element, (ancestor) => ancestor.tagName === "pre" || ancestor.tagName === "code") !== undefined;
}

/**
 * Rewrites one address found in a chapter. An address that names a page of the book becomes the anchor
 * of its chapter, keeping a fragment as an id inside that chapter. A same-page fragment points inside
 * its own chapter. Any other address on this site becomes a root-relative path, so it still works from
 * the book's URL; addresses on other sites are left as written.
 */
function rewriteAddress(value: string, page: Page, chapter: string, targets: Targets): string {
  if (value === "") return value;
  if (value.startsWith("#")) return value === "#" ? value : `#${scoped(chapter, fragmentId(value.slice(1)))}`;
  let resolved: URL;
  try {
    resolved = new URL(value, new URL(page.url, LOCAL_ORIGIN));
  } catch {
    return value;
  }
  const local = resolved.origin === LOCAL_ORIGIN || (targets.siteOrigin !== undefined && resolved.origin === targets.siteOrigin);
  if (!local) return value;
  const target = targets.byUrl.get(urlKey(resolved.pathname));
  if (target !== undefined) {
    const fragment = resolved.hash.slice(1);
    return fragment === "" ? `#${target}` : `#${scoped(target, fragmentId(fragment))}`;
  }
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}

/**
 * A page body prepared for the book: every `id` and every attribute that points at one carries the
 * chapter's prefix; links to pages of the book, with or without a fragment, point at the chapter's
 * in-document anchor; other site links and image addresses are made root-relative; headings sit one
 * level lower. Links inside code blocks are left as they are.
 */
export function chapterHtml(html: string, page: Page, chapter: string, targets: Targets): string {
  const root = parseFragment(html);
  const elements = elementsOf(root);

  for (const element of elements) {
    const id = attributeOf(element, "id");
    if (id !== undefined) setAttribute(element, "id", scoped(chapter, id));
  }
  for (const name of ID_REFERENCES) {
    for (const element of elements) {
      const value = attributeOf(element, name);
      if (value !== undefined) {
        setAttribute(element, name, tokens(value).map((id) => scoped(chapter, id)).join(" "));
      }
    }
  }
  for (const element of elements) {
    if (element.tagName !== "a" && element.tagName !== "area") continue;
    const href = attributeOf(element, "href");
    if (href === undefined || inCode(element)) continue;
    setAttribute(element, "href", rewriteAddress(href, page, chapter, targets));
  }
  for (const element of elements) {
    const href = attributeOf(element, "href");
    if (element.tagName !== "use" || href === undefined || !href.startsWith("#")) continue;
    setAttribute(element, "href", rewriteAddress(href, page, chapter, targets));
  }
  for (const element of elements) {
    if (!["img", "source", "video", "audio", "track"].includes(element.tagName)) continue;
    const src = attributeOf(element, "src");
    if (src === undefined || src === "" || src.startsWith("#")) continue;
    setAttribute(element, "src", rewriteAddress(src, page, chapter, { byUrl: new Map(), siteOrigin: targets.siteOrigin }));
  }
  demoteHeadings(root, page.title);
  return serializeFragment(root);
}

/** The `h2` headings of a page, as the contents list shows them. */
function chapterHeadings(headings: readonly Heading[], chapter: string): BookHeading[] {
  return headings
    .filter((heading) => heading.depth === 2 && heading.id !== "" && heading.text.trim() !== "")
    .map((heading) => ({ id: scoped(chapter, heading.id), text: heading.text }));
}

/** True when a page is itself a book, which cannot be a chapter of another. */
function isBook(page: Page): boolean {
  return page.frontMatter.layout === "book";
}

/** Page lookups for one site: URL keys for chapters, and the book page that prints each section. */
interface BookSiteIndex {
  readonly pagesByKey: ReadonlyMap<string, Page>;
  readonly bookPageByKey?: ReadonlyMap<string, Page>;
}

const bookSiteIndexes = new WeakMap<object, BookSiteIndex>();

function bookSiteIndex(site: Pick<Site, "pages" | "nav" | "config">): BookSiteIndex {
  const cached = bookSiteIndexes.get(site);
  if (cached !== undefined) return cached;
  const pagesByKey = new Map<string, Page>();
  for (const candidate of site.pages) pagesByKey.set(urlKey(candidate.url), candidate);
  const index: BookSiteIndex = { pagesByKey };
  bookSiteIndexes.set(site, index);
  return index;
}

/**
 * Reads the book a page asks for: walks the branch of `site.nav` named by `book.section` in order and
 * places each page it links to as a chapter. A link that names no page of the site (an external link,
 * a page the build did not write), another book, or a page already placed is skipped. A group that
 * ends with no chapter does not appear in the contents.
 */
export function bookOf(site: Site, page: Page, pageHtmlOf: (page: Page) => string = (chapterPage) => chapterPage.html): Book | BookProblem {
  const section = sectionOf(page);
  if (section === undefined) return { ok: false, reason: "missing", section: "" };
  const branch = branchOf(site, section);
  if (branch === undefined) return { ok: false, reason: "unknown", section };

  const siteOrigin = originOf(site.config.url);
  const pages = bookSiteIndex(site).pagesByKey;

  // First pass: the chapters and their ids, so a link in an early chapter can point at a later one.
  const placed = new Set<string>([urlKey(page.url)]);
  const order: { readonly page: Page; readonly parts: readonly string[] }[] = [];
  const collect = (items: readonly NavItem[], parts: readonly string[]): void => {
    for (const item of items) {
      if (isGroup(item)) {
        collect(item.children, [...parts, item.title]);
        continue;
      }
      const key = navKey(item.url, siteOrigin);
      const found = key === undefined ? undefined : pages.get(key);
      if (key === undefined || found === undefined || placed.has(key) || isBook(found)) continue;
      placed.add(key);
      order.push({ page: found, parts });
    }
  };
  collect(branch.items, []);
  if (order.length === 0) return { ok: false, reason: "empty", section };

  const byUrl = new Map<string, string>();
  order.forEach((entry, index) => byUrl.set(urlKey(entry.page.url), chapterId(index, entry.page.url)));
  const targets: Targets = { byUrl, siteOrigin };

  const chapters = new Map<string, BookChapter>();
  order.forEach((entry, index) => {
    const id = chapterId(index, entry.page.url);
    chapters.set(urlKey(entry.page.url), {
      page: entry.page,
      id,
      titleId: `${id}-title`,
      title: entry.page.title,
      parts: entry.parts,
      headings: chapterHeadings(entry.page.headings, id),
      html: chapterHtml(pageHtmlOf(entry.page), entry.page, id, targets),
    });
  });

  // Second pass: the contents tree, with groups that hold no chapter left out.
  const emitted = new Set<string>();
  const tree = (items: readonly NavItem[]): BookNode[] => {
    const nodes: BookNode[] = [];
    for (const item of items) {
      if (isGroup(item)) {
        const children = tree(item.children);
        if (children.length > 0) nodes.push({ kind: "part", title: item.title, children });
        continue;
      }
      const key = navKey(item.url, siteOrigin);
      const chapter = key === undefined ? undefined : chapters.get(key);
      if (key === undefined || chapter === undefined || emitted.has(key)) continue;
      emitted.add(key);
      nodes.push({ kind: "chapter", chapter });
    }
    return nodes;
  };
  const nodes = tree(branch.items);
  const ordered: BookChapter[] = [];
  const walk = (list: readonly BookNode[]): void => {
    for (const node of list) {
      if (node.kind === "part") walk(node.children);
      else ordered.push(node.chapter);
    }
  };
  walk(nodes);
  return { ok: true, title: branch.title, nodes, chapters: ordered };
}

/** The urls of every page of the site that a branch of the navigation links to, as page keys. */
function linkedKeys(items: readonly NavItem[], siteOrigin: string | undefined, out = new Set<string>()): Set<string> {
  for (const item of items) {
    if (isGroup(item)) {
      linkedKeys(item.children, siteOrigin, out);
      continue;
    }
    const key = navKey(item.url, siteOrigin);
    if (key !== undefined) out.add(key);
  }
  return out;
}

/**
 * The book page that prints the section `page` belongs to: the first page with `layout: book` (by
 * URL) whose `book.section` branch links to `page`. It is `undefined` when the site has no such book,
 * and for a book page itself. It reads only the page list and the navigation, so it is cheap to ask on
 * every page.
 */
export function bookPageFor(site: Pick<Site, "pages" | "nav" | "config">, page: Page): Page | undefined {
  if (isBook(page)) return undefined;
  const index = bookSiteIndex(site);
  let bookPageByKey = index.bookPageByKey;
  if (bookPageByKey === undefined) {
    const map = new Map<string, Page>();
    const siteOrigin = originOf(site.config.url);
    for (const candidate of site.pages) {
      if (!isBook(candidate)) continue;
      const section = sectionOf(candidate);
      if (section === undefined) continue;
      const branch = branchOf(site, section);
      if (branch === undefined) continue;
      for (const key of linkedKeys(branch.items, siteOrigin)) {
        if (!map.has(key)) map.set(key, candidate);
      }
    }
    bookPageByKey = map;
    bookSiteIndexes.set(site, { ...index, bookPageByKey });
  }
  return bookPageByKey.get(urlKey(page.url));
}
