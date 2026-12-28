import type { Page, Site } from "@velella/mizzen/contracts";
import { textOf } from "../../src/guards.ts";
import { safeHref, withBase } from "../../src/url.ts";

/** One public post, as the engine's blog front matter carries it. */
export interface BlogPost {
  readonly title: string;
  readonly date: string;
  readonly author: string;
  readonly url: string;
  readonly description?: string;
}

function mapping(value: unknown): Readonly<Record<string, unknown>> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : undefined;
}

/** The blog block of a page, or undefined when the page is not a blog page. */
export function blogOf(page: Page): Readonly<Record<string, unknown>> | undefined {
  return mapping(page.frontMatter.blog);
}

/** The kind of blog page: `post`, `archive`, or `author`. */
export function blogKindOf(page: Page): "post" | "archive" | "author" | undefined {
  const kind = blogOf(page)?.kind;
  return kind === "post" || kind === "archive" || kind === "author" ? kind : undefined;
}

/** A string value with content, or undefined. */
function stringOf(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/** The posts a blog page lists, dropping entries the engine shape does not match. */
export function postsOf(page: Page): BlogPost[] {
  const posts = blogOf(page)?.posts;
  if (!Array.isArray(posts)) return [];
  return posts.flatMap((entry) => {
    const post = mapping(entry);
    const title = stringOf(post?.title);
    const date = stringOf(post?.date);
    const author = stringOf(post?.author);
    const url = stringOf(post?.url);
    if (post === undefined || title === undefined || date === undefined || author === undefined || url === undefined) {
      return [];
    }
    const description = stringOf(post.description);
    return [{ title, date, author, url, ...(description === undefined ? {} : { description }) }];
  });
}

/** The author record an author page carries, or undefined on every other page. */
export function blogAuthorOf(page: Page): Readonly<Record<string, unknown>> | undefined {
  return mapping(blogOf(page)?.author);
}

/** An author record from `_data/authors.yml` by id. */
export function authorOf(site: Site, id: string): Readonly<Record<string, unknown>> | undefined {
  return mapping(mapping(site.data.authors)?.[id]);
}

/** The author's display name: the record's `name`, else the id the post wrote. */
export function authorNameOf(site: Site, id: string): string {
  return stringOf(authorOf(site, id)?.name) ?? id;
}

/** Display fields from the engine's author record, with local assets under the site's base. */
export function authorProfileOf(site: Site, record: Readonly<Record<string, unknown>> | undefined, fallbackName: string) {
  const name = textOf(record?.name) ?? fallbackName;
  const avatar = safeHref(record?.avatar);
  const image = avatar ?? safeHref(record?.image);
  const link = safeHref(record?.url);
  return {
    name,
    bio: textOf(record?.bio),
    image: image === undefined ? undefined : withBase(site.config.base, image),
    alt: textOf(avatar === undefined ? record?.imageAlt : record?.avatarAlt) ?? name,
    link: link === undefined ? undefined : withBase(site.config.base, link),
  };
}

interface BlogSiteIndex {
  readonly authors: ReadonlyMap<string, Page>;
  readonly archive: Page | undefined;
}

const blogIndexes = new WeakMap<Site, BlogSiteIndex>();

/** Author pages and the first archive page, found in one pass over the pages. */
function blogIndexOf(site: Site): BlogSiteIndex {
  const cached = blogIndexes.get(site);
  if (cached !== undefined) return cached;
  const authors = new Map<string, Page>();
  let archive: Page | undefined;
  for (const page of site.pages) {
    const blog = blogOf(page);
    if (blog === undefined) continue;
    if (archive === undefined && blog.kind === "archive") archive = page;
    if (blog.kind !== "author") continue;
    const id = mapping(blog.author)?.id;
    if (typeof id === "string" && !authors.has(id)) authors.set(id, page);
  }
  const index: BlogSiteIndex = { authors, archive };
  blogIndexes.set(site, index);
  return index;
}

/** The page that lists a post's author, when the site publishes one. */
export function authorPageOf(site: Site, id: string): Page | undefined {
  return blogIndexOf(site).authors.get(id);
}

/** The site's first archive page, if it publishes one. */
export function blogArchivePageOf(site: Site): Page | undefined {
  return blogIndexOf(site).archive;
}

/** The archive URL: the configured route under the site's base, never the build's output folder. */
export function archiveUrlOf(site: Site): string {
  const base = site.config.base;
  const route = (site.config.blog?.route ?? "blog").replace(/^\/+|\/+$/g, "");
  const name = (site.config.blog?.archive ?? "archive").replace(/^\/+|\/+$/g, "");
  return `${base}/${route}/${name}/`;
}
