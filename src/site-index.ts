import type { Collection, DataRecord, Page, Site } from "@velella/mizzen/contracts";

/** The parts of a Site that a page lookup reads. */
export type SitePages = Pick<Site, "pages"> & { readonly config?: Pick<Site["config"], "base"> };

/** Page lookups shared by the render units, built once per Site. */
export interface SitePageIndex {
  /** The first page at each URL, matching `site.pages.find(page => page.url === …)`. */
  readonly byUrl: ReadonlyMap<string, Page>;
  /** The first page at each URL path without trailing slashes, for embed-code lookups. */
  readonly byPathKey: ReadonlyMap<string, Page>;
  /** The first record page for each collection/id, matching `site.pages.find(page => page.record…)`. */
  readonly recordPages: ReadonlyMap<string, Page>;
  /** The last record page URL for each collection/id, where the URL index counts the view pages. */
  readonly recordUrls: ReadonlyMap<string, string>;
  /** Pages grouped by their parent folder URL, in site order. */
  readonly pagesByFolder: ReadonlyMap<string, readonly Page[]>;
  /** Whether the site builds the `/search/` results page the header links to. */
  readonly hasSearchPage: boolean;
  /** The first page a 404 links to for search: `/search/` or any `search-results` layout page. */
  readonly searchResultsPage: Page | undefined;
}

const EMPTY_PAGES: readonly Page[] = [];
const pageIndexes = new WeakMap<object, SitePageIndex>();
const recordIndexes = new WeakMap<Collection, ReadonlyMap<string, DataRecord>>();

/** The folder a page URL lives in, with the site base kept on the root page. */
export function parentUrl(url: string, base: string): string {
  const trimmed = url.endsWith("/") ? url.slice(0, -1) : url;
  const cut = trimmed.lastIndexOf("/");
  const parent = cut <= 0 ? "/" : trimmed.slice(0, cut + 1);
  return parent === "/" && base !== "" ? `${base}/` : parent;
}

/** A URL as the path key compare ignores a trailing slash: `/guide/` and `/guide` are one page. */
export function urlPathKey(value: string): string {
  try {
    return new URL(value, "https://x.invalid").pathname.replace(/\/+$/, "");
  } catch {
    return value;
  }
}

function recordKey(collection: string, id: string): string {
  return `${collection}\u0000${id}`;
}

function buildPageIndex(site: SitePages): SitePageIndex {
  const byUrl = new Map<string, Page>();
  const byPathKey = new Map<string, Page>();
  const recordPages = new Map<string, Page>();
  const recordUrls = new Map<string, string>();
  const pagesByFolder = new Map<string, Page[]>();
  const base = site.config?.base ?? "";
  let hasSearchPage = false;
  let searchResultsPage: Page | undefined;

  for (const page of site.pages) {
    if (!byUrl.has(page.url)) byUrl.set(page.url, page);
    const pathKey = urlPathKey(page.url);
    if (!byPathKey.has(pathKey)) byPathKey.set(pathKey, page);

    const record = page.record;
    if (record !== undefined) {
      const key = recordKey(record.collection, record.id);
      if (!recordPages.has(key)) recordPages.set(key, page);
      recordUrls.set(key, page.url);
    }

    const folder = parentUrl(page.url, base);
    const folderPages = pagesByFolder.get(folder);
    if (folderPages === undefined) pagesByFolder.set(folder, [page]);
    else folderPages.push(page);

    if (page.url === "/search/") hasSearchPage = true;
    if (
      searchResultsPage === undefined &&
      (page.url === "/search/" || page.frontMatter?.layout === "search-results")
    ) {
      searchResultsPage = page;
    }
  }

  return { byUrl, byPathKey, recordPages, recordUrls, pagesByFolder, hasSearchPage, searchResultsPage };
}

/** The shared page index for a Site, built on first use and never more than once per Site. */
export function sitePageIndex(site: SitePages): SitePageIndex {
  const cached = pageIndexes.get(site);
  if (cached !== undefined) return cached;
  const index = buildPageIndex(site);
  pageIndexes.set(site, index);
  return index;
}

/** The first page at `url`; `url` already carries the site base, as page URLs do. */
export function pageOfUrl(site: SitePages, url: string): Page | undefined {
  return sitePageIndex(site).byUrl.get(url);
}

/** The first page whose URL path (ignoring a trailing slash) matches `value`. */
export function pageOfPath(site: SitePages, value: string): Page | undefined {
  return sitePageIndex(site).byPathKey.get(urlPathKey(value));
}

/** The first page built from a record, matching the engine's page order. */
export function recordPageOf(site: SitePages, collection: string, id: string): Page | undefined {
  return sitePageIndex(site).recordPages.get(recordKey(collection, id));
}

/** The URL of a record's page; with several views, the last URL in page order. */
export function recordUrlOf(site: SitePages, collection: string, id: string): string | undefined {
  return sitePageIndex(site).recordUrls.get(recordKey(collection, id));
}

/** The pages in one folder, in site order. */
export function pagesInFolder(site: SitePages, folder: string): readonly Page[] {
  return sitePageIndex(site).pagesByFolder.get(folder) ?? EMPTY_PAGES;
}

/** Whether the site builds the `/search/` results page. */
export function hasSearchPage(site: SitePages): boolean {
  return sitePageIndex(site).hasSearchPage;
}

/** The page the 404 links to for search, if the site builds one. */
export function searchResultsPageOf(site: SitePages): Page | undefined {
  return sitePageIndex(site).searchResultsPage;
}

/** The records of a collection keyed by id, first record winning on a repeated id. */
export function recordsById(collection: Collection | undefined): ReadonlyMap<string, DataRecord> | undefined {
  if (collection === undefined) return undefined;
  const cached = recordIndexes.get(collection);
  if (cached !== undefined) return cached;
  const byId = new Map<string, DataRecord>();
  for (const record of collection.records) {
    if (!byId.has(record.id)) byId.set(record.id, record);
  }
  recordIndexes.set(collection, byId);
  return byId;
}

/** One record of a collection by id, without scanning its records. */
export function recordOf(
  site: Pick<Site, "collections"> | undefined,
  collection: string,
  id: string,
): DataRecord | undefined {
  return recordsById(site?.collections?.[collection])?.get(id);
}
