import { h } from "preact";
import { isRecord, textOf } from "../../src/guards.ts";
import type { Chrome, Page, Site } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { basePath, safeHref, withBase } from "../../src/url.ts";
import { CURRENT, INDEX_FILE, versionOf, versionPath } from "../../src/docs-versions.ts";

/** Class on the navigation landmark. */
export const NAV_CLASS = "version-switcher";

/** Class on the native disclosure that holds the list. */
export const DETAILS_CLASS = "version-switcher-details";

/** Class on the disclosure control. */
export const SUMMARY_CLASS = "version-switcher-summary";

/** Class on the visible label inside the summary. */
export const LABEL_CLASS = "version-switcher-label";

/** Class on the current version's name inside the summary. */
export const VALUE_CLASS = "version-switcher-value";

/** Class on the decorative disclosure marker. */
export const MARKER_CLASS = "version-switcher-marker";

/** Class on the list of versions. */
export const LIST_CLASS = "version-switcher-list";

/** Class on one list item. */
export const ITEM_CLASS = "version-switcher-item";

/** Class on one version's link. */
export const LINK_CLASS = "version-switcher-link";

/** Class on a version's name inside its link. */
export const VERSION_CLASS = "version-switcher-version";

/** Class on the "current version" badge next to the current version's name. */
export const CURRENT_CLASS = "version-switcher-current";

/** Class on the note that a version has no copy of this page and links its home. */
export const HOME_CLASS = "version-switcher-home";

/** The i18n key with the label of the control and the name of its list. */
export const LABEL_KEY = "versions";

/** The i18n key with the text that marks the current version. */
export const CURRENT_KEY = "version_current";

/** The i18n key with the text that marks a link to a version home instead of this page. */
export const HOME_KEY = "version_home";

/** One version a page can switch to. */
export interface VersionLink {
  /** The version's name, shown as written in the data. */
  readonly version: string;
  /** The URL to visit for this page in that version, or the version's home when the page is missing there. */
  readonly url: string;
  /** Whether this entry is the page being rendered. */
  readonly current: boolean;
  /** Whether `url` is the version's home because this page does not exist in that version. */
  readonly home: boolean;
}

/** One entry after parsing: a version, the page's URL in it, and an optional version home. */
interface Entry {
  /** The version's name. */
  readonly version: string;
  /** The page's URL in that version, as the data wrote it. */
  readonly url: string;
  /** The version's home URL, when the data gives one instead of leaving it to be derived. */
  readonly home?: string;
}

/** One page's versions as the data wrote them. */
interface DataPage {
  /** The page's path or URL, as the data keyed it. */
  readonly key: string;
  /** The page's versions, in the data's order. */
  readonly entries: readonly Entry[];
}

/** `site.data.docsVersions`, normalized: its pages and the URL-to-page lookup the N17 output writes. */
interface VersionsData {
  /** Every page the file lists. */
  readonly pages: readonly DataPage[];
  /** URL (with `base`) to page path, from the file's `byUrl` member. */
  readonly byUrl: ReadonlyMap<string, string>;
}

/** Parses one `{ version, url, status? }` entry; anything missing a name or a URL is skipped. */
function entryOf(value: unknown): Entry | undefined {
  if (!isRecord(value)) return undefined;
  const version = textOf(value.version);
  const url = textOf(value.url);
  if (version === undefined || url === undefined) return undefined;
  const home = textOf(value.home);
  return { version, url, ...(home === undefined ? {} : { home }) };
}

/**
 * The entries in a versions value. An array is a list of `{ version, url }` objects. An object maps a version to a
 * URL or to an entry, which covers the terse `{ v1: "/v1/guide/", v2: "/v2/guide/" }` form. Unknown members are
 * ignored.
 */
function entriesOf(value: unknown): Entry[] {
  if (Array.isArray(value)) {
    const out: Entry[] = [];
    for (const item of value) {
      const entry = entryOf(item);
      if (entry !== undefined) out.push(entry);
    }
    return out;
  }
  if (!isRecord(value)) return [];

  const out: Entry[] = [];
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string") {
      const url = textOf(item);
      if (url !== undefined) out.push({ version: key, url });
      continue;
    }
    if (!isRecord(item)) continue;
    const url = textOf(item.url);
    if (url === undefined) continue;
    const home = textOf(item.home);
    out.push({ version: textOf(item.version) ?? key, url, ...(home === undefined ? {} : { home }) });
  }
  return out;
}

/**
 * `site.data.docsVersions`, read as either the N17 `versions.json` shape
 *
 * ```json
 * { "pages": [{ "path": "guide/install.md", "versions": [{ "version": "v1", "url": "/v1/guide/install/" }] }] }
 * ```
 *
 * with an optional `byUrl` lookup, or as a simple page-to-versions map
 *
 * ```json
 * { "/guide/install/": [{ "version": "v1", "url": "/v1/guide/install/" }] }
 * ```
 *
 * where a key is a page URL (with or without `base`) or a page path. An array is one page's list. Returns undefined
 * when there is nothing usable.
 */
function dataOf(value: unknown): VersionsData | undefined {
  if (Array.isArray(value)) {
    const entries = entriesOf(value);
    return entries.length === 0 ? undefined : { pages: [{ key: "", entries }], byUrl: new Map() };
  }
  if (!isRecord(value)) return undefined;

  const byUrl = new Map<string, string>();
  if (isRecord(value.byUrl)) {
    for (const [url, path] of Object.entries(value.byUrl)) {
      if (typeof path === "string") byUrl.set(url, path);
    }
  }

  if (Array.isArray(value.pages)) {
    const pages: DataPage[] = [];
    for (const item of value.pages) {
      if (!isRecord(item)) continue;
      const key = textOf(item.path) ?? textOf(item.url);
      if (key === undefined) continue;
      const entries = entriesOf(item.versions);
      if (entries.length > 0) pages.push({ key, entries });
    }
    return pages.length === 0 ? undefined : { pages, byUrl };
  }

  const pages: DataPage[] = [];
  for (const [key, item] of Object.entries(value)) {
    if (key === "pages" || key === "byUrl") continue;
    const entries = entriesOf(item);
    if (entries.length > 0) pages.push({ key, entries });
  }
  return pages.length === 0 ? undefined : { pages, byUrl };
}

/** A source path or data key with forward slashes and no leading `./`. */
function normalizedPath(value: string): string {
  return value.replace(/\\/g, "/").replace(/^(\.\/)+/, "");
}

interface IndexedPage {
  readonly page: DataPage;
  readonly order: number;
}

/** Lookups over one versions data file, built once per Site. */
interface DataIndex {
  readonly byKey: ReadonlyMap<string, DataPage>;
  readonly byAnyUrl: ReadonlyMap<string, IndexedPage>;
  readonly byKeyUrl: ReadonlyMap<string, IndexedPage>;
  readonly byNormalizedKey: ReadonlyMap<string, IndexedPage>;
  readonly entries: ReadonlyMap<DataPage, ReadonlyMap<string, Entry>>;
}

interface VersionContext {
  readonly base: string;
  readonly defaultVersion: string | undefined;
  readonly data: VersionsData | undefined;
  readonly homes: ReadonlyMap<string, string> | undefined;
  readonly index: DataIndex | undefined;
}

const contexts = new WeakMap<Site, VersionContext>();

function indexData(data: VersionsData, base: string): DataIndex {
  const byKey = new Map<string, DataPage>();
  const byAnyUrl = new Map<string, IndexedPage>();
  const byKeyUrl = new Map<string, IndexedPage>();
  const byNormalizedKey = new Map<string, IndexedPage>();
  const entries = new Map<DataPage, ReadonlyMap<string, Entry>>();
  const add = (map: Map<string, IndexedPage>, key: string, value: IndexedPage): void => {
    if (!map.has(key)) map.set(key, value);
  };
  data.pages.forEach((page, order) => {
    if (!byKey.has(page.key)) byKey.set(page.key, page);
    const indexed = { page, order };
    for (const entry of page.entries) add(byAnyUrl, withBase(base, entry.url), indexed);
    const keyUrl = withBase(base, page.key);
    add(byAnyUrl, keyUrl, indexed);
    add(byKeyUrl, keyUrl, indexed);
    add(byNormalizedKey, normalizedPath(page.key), indexed);
    const byVersion = new Map<string, Entry>();
    for (const entry of page.entries) if (!byVersion.has(entry.version)) byVersion.set(entry.version, entry);
    entries.set(page, byVersion);
  });
  return { byKey, byAnyUrl, byKeyUrl, byNormalizedKey, entries };
}

function contextOf(site: Site): VersionContext {
  const cached = contexts.get(site);
  if (cached !== undefined) return cached;
  const base = basePath(site.config.base);
  const data = dataOf(site.data.docsVersions) ?? (isRouting(site.data.versions) ? undefined : dataOf(site.data.versions));
  const context: VersionContext = {
    base,
    defaultVersion: defaultVersionOf(site),
    data,
    homes: data === undefined ? undefined : homesOf(data, base),
    index: data === undefined ? undefined : indexData(data, base),
  };
  contexts.set(site, context);
  return context;
}

/**
 * The data page that holds `page`, through `byUrl`, an entry's URL, a URL-shaped key, or the page's source path.
 * The default release's canonical page has the version folder in its source but not in the data's path key, so the
 * default version is stripped before comparing.
 */
function pageOf(context: VersionContext, page: Page): DataPage | undefined {
  const data = context.data!;
  const index = context.index!;
  const base = context.base;
  const pageUrl = page.url;
  const path = data.byUrl.get(pageUrl) ?? (page.aliasOf === undefined ? undefined : data.byUrl.get(page.aliasOf));
  if (path !== undefined) {
    const found = index.byKey.get(path);
    if (found !== undefined) return found;
  }
  const byPageUrl = index.byAnyUrl.get(pageUrl);
  const byAlias = page.aliasOf === undefined ? undefined : index.byKeyUrl.get(page.aliasOf);
  if (byPageUrl !== undefined || byAlias !== undefined) {
    if (byPageUrl === undefined) return byAlias!.page;
    if (byAlias === undefined || byPageUrl.order <= byAlias.order) return byPageUrl.page;
    return byAlias.page;
  }

  const source = normalizedPath(page.source.file);
  const prefix = context.defaultVersion === undefined ? undefined : `${context.defaultVersion}/`;
  const versions = prefix !== undefined && source.startsWith(prefix) ? [source, source.slice(prefix.length)] : [source];
  let found: IndexedPage | undefined;
  for (const version of versions) {
    const candidate = index.byNormalizedKey.get(version);
    if (candidate !== undefined && (found === undefined || candidate.order < found.order)) found = candidate;
  }
  return found?.page;
}

/**
 * The version's home from an entry's URL: the folder that holds the version. The segment equal to the version name
 * wins, so `/docs/v1/guide/` gives `/docs/v1/`; otherwise the first segment after `base` does. Data can set `home`
 * on an entry to override it.
 */
function homeOf(base: string, version: string, url: string, declared: string | undefined): string {
  if (declared !== undefined) return withBase(base, declared);
  if (!url.startsWith("/")) return url;
  const rest = base !== "" && url.startsWith(`${base}/`) ? url.slice(base.length) : url;
  const parts = rest.split("/").filter((part) => part !== "");
  const at = parts.indexOf(version);
  const segments = at >= 0 ? parts.slice(0, at + 1) : parts.slice(0, 1);
  return segments.length === 0 ? `${base}/` : `${base}/${segments.join("/")}/`;
}

/** Every version the data knows, in first-seen order, with its home. */
function homesOf(data: VersionsData, base: string): ReadonlyMap<string, string> {
  const homes = new Map<string, string>();
  for (const page of data.pages) {
    for (const entry of page.entries) {
      if (!homes.has(entry.version)) homes.set(entry.version, homeOf(base, entry.version, entry.url, entry.home));
    }
  }
  return homes;
}

/** True for the engine's routing file (`_data/versions.yml`), whose keys are not switcher versions. */
function isRouting(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    ("default" in value || "old" in value)
  );
}

/** The release served at canonical URLs, from `_data/versions.yml`; `current` and invalid values are undefined. */
function defaultVersionOf(site: Site): string | undefined {
  const value = site.data.versions;
  if (!isRecord(value)) return undefined;
  const name = textOf(value.default);
  return name === CURRENT ? undefined : name;
}

interface Release {
  readonly pages: Map<string, Page>;
  home?: Page;
}

const published = new WeakMap<Site, ReadonlyMap<string, Release>>();

/** Index each published release once. Its versioned URL stays stable when the default changes. */
function releasesOf(site: Site): ReadonlyMap<string, Release> {
  const cached = published.get(site);
  if (cached !== undefined) return cached;
  const releases = new Map<string, Release>();
  const defaultVersion = defaultVersionOf(site);
  for (const page of site.pages) {
    if (page.kind !== "doc") continue;
    const version = versionOf(page) ?? CURRENT;
    if (version === CURRENT && defaultVersion !== undefined) continue;
    const release = releases.get(version) ?? { pages: new Map<string, Page>() };
    const path = versionPath(page);
    if (page.aliasOf !== undefined || !release.pages.has(path)) {
      release.pages.set(path, page);
      if (INDEX_FILE.test(path)) release.home = page;
    }
    releases.set(version, release);
  }
  const compare = new Intl.Collator("en", { numeric: true }).compare;
  const ordered = new Map([...releases].sort(([a], [b]) => compare(a, b)));
  published.set(site, ordered);
  return ordered;
}

function publishedLinks(site: Site, page: Page): readonly VersionLink[] | undefined {
  const releases = releasesOf(site);
  const current = versionOf(page) ?? CURRENT;
  const path = versionPath(page);
  if (releases.size < 2 || !releases.get(current)?.pages.has(path)) return undefined;
  if (current === CURRENT && ![...releases].some(([name, release]) => name !== CURRENT && release.pages.has(path))) return undefined;
  return [...releases].flatMap(([version, release]) => {
    const peer = release.pages.get(path);
    const url = safeHref((peer ?? release.home)?.url, ["https:"]);
    return url === undefined ? [] : [{ version, url, current: current === version, home: peer === undefined }];
  });
}

const versionResults = new WeakMap<Site, WeakMap<Page, readonly VersionLink[] | undefined>>();

function computeVersionsOf(site: Site, page: Page): readonly VersionLink[] | undefined {
  const context = contextOf(site);
  const { base, data } = context;

  if (data !== undefined) {
    const current = pageOf(context, page);
    if (current === undefined) return publishedLinks(site, page);

    const homes = context.homes!;
    const entries = context.index!.entries.get(current);
    const links: VersionLink[] = [];
    for (const [version, home] of homes) {
      const entry = entries?.get(version);
      const url = entry === undefined ? home : withBase(base, entry.url);
      if (safeHref(url, ["https:"]) === undefined) continue;
      links.push({
        version,
        url,
        current: entry !== undefined && url === page.url,
        home: entry === undefined,
      });
    }
    // The default release answers at both its canonical and versioned URLs; the canonical page matches no entry,
    // so mark the release the routing file names as default.
    if (!links.some((link) => link.current) && !links.some((link) => link.url === page.url)) {
      const fallback = versionOf(page) ?? context.defaultVersion;
      const index = links.findIndex((link) => link.version === fallback);
      if (index >= 0) links[index] = { ...links[index]!, current: true };
    }
    return links.length === 0 ? undefined : links;
  }

  const entries = entriesOf(page.frontMatter.versions);
  if (entries.length === 0) return publishedLinks(site, page);

  const links: VersionLink[] = [];
  for (const entry of entries) {
    const url = withBase(base, entry.url);
    if (safeHref(url, ["https:"]) === undefined) continue;
    links.push({
      version: entry.version,
      url,
      current: url === page.url || (page.aliasOf !== undefined && entry.version === versionOf(page)),
      home: false,
    });
  }
  return links.length === 0 ? undefined : links;
}

/** The versions a page can switch between, from explicit data, front matter, or published releases. */
export function versionsOf(site: Site, page: Page): readonly VersionLink[] | undefined {
  let byPage = versionResults.get(site);
  if (byPage === undefined) {
    byPage = new WeakMap();
    versionResults.set(site, byPage);
  }
  if (byPage.has(page)) return byPage.get(page);
  const versions = computeVersionsOf(site, page);
  byPage.set(page, versions);
  return versions;
}

/**
 * The version switcher: a native `<details>` whose list links the same page in every version the site keeps, with the
 * current one marked. A page that is missing from another version links that version's home instead, and that entry
 * says so in the page language and carries `data-version-target="home"` (a page link carries `"page"`). It reads
 * `_data/docsVersions.*` (the N17 `versions.json` shape or a page-to-versions map) and falls back to the page's `versions`
 * front matter. Fewer than two versions, or a page the data does not list, renders nothing. `<details>`/`<summary>`
 * are keyboard operable with no script; the header places it, and it hides behind the summary until opened.
 */
const versionSwitcher: Chrome = ({ site, page }) => {
  const versions = versionsOf(site, page);
  if (versions === undefined || versions.length < 2) return null;

  const current = versions.find((version) => version.current);
  const versionLabel = (version: string) => version === CURRENT ? t(page.lang, "version_current_docs") : version;

  return h(
    "nav",
    { class: NAV_CLASS, "aria-label": t(page.lang, LABEL_KEY) },
    h(
      "details",
      { class: DETAILS_CLASS },
      h(
        "summary",
        { class: SUMMARY_CLASS },
        h("span", { class: LABEL_CLASS }, t(page.lang, LABEL_KEY)),
        current === undefined ? null : h("bdi", { class: VALUE_CLASS, dir: current.version === CURRENT ? "auto" : "ltr" }, versionLabel(current.version)),
        h("span", { class: MARKER_CLASS, "aria-hidden": "true" }, "▾"),
      ),
      h(
        "ul",
        { class: LIST_CLASS },
        ...versions.map((version) =>
          h(
            "li",
            { class: ITEM_CLASS },
            h(
              "a",
              {
                class: LINK_CLASS,
                href: version.url,
                "data-version-target": version.home ? "home" : "page",
                ...(version.current ? { "aria-current": "true" } : {}),
              },
              h("bdi", { class: VERSION_CLASS, dir: version.version === CURRENT ? "auto" : "ltr" }, versionLabel(version.version)),
              version.current
                ? h("span", { class: CURRENT_CLASS }, t(page.lang, CURRENT_KEY))
                : version.home
                  ? h("span", { class: HOME_CLASS }, t(page.lang, HOME_KEY))
                  : null,
            ),
          ),
        ),
      ),
    ),
  );
};

export default versionSwitcher;
