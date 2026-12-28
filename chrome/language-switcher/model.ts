import type { Direction, LanguageConfig, LinkTag, Page, Site, SiteConfig } from "@velella/mizzen/contracts";
import { languages as shippedCatalogs, t } from "../../i18n/index.ts";
import { safeHref as safeUrl, withBase } from "../../src/url.ts";

/** A language as the switcher reads it: a normalised root-relative prefix (`""` or `/fa`). */
export interface SwitcherLanguage {
  /** BCP 47 tag, such as `fa`. */
  readonly code: string;
  /** Name shown on the link, in that language. */
  readonly name: string;
  /** URL prefix of this language's pages, `""` for the default language. */
  readonly prefix: string;
}

/** The alternate URL block `_data/languages.yml` may carry; see the README for the shape. */
type Alternates = Readonly<Record<string, unknown>>;

/** The path a page's translations share: its URL without `base` and its language prefix. */
interface PagePaths {
  /** The configured language the URL belongs to, when one matches. */
  readonly current: SwitcherLanguage | undefined;
  /** The path the language prefixes are added to, with a trailing slash. */
  readonly rest: string;
}

/** The language a fallback link really opens, named in its own language. */
interface ActualLanguage {
  /** BCP 47 tag of the page the link opens. */
  readonly code: string;
  /** Name shown for that page's language. */
  readonly name: string;
  /** That page's text direction. */
  readonly dir: Direction;
}

/** What one configured language means for the page being rendered. */
export interface LanguageEntry {
  /** The configured language this entry stands for. */
  readonly language: SwitcherLanguage;
  /** `current` is this page, `translated` has its own page, `fallback` opens another language, `missing` has none. */
  readonly state: "current" | "translated" | "fallback" | "missing";
  /** Where the entry goes; absent when no equivalent page exists. */
  readonly href?: string;
  /** The page's real language, set only for a fallback. */
  readonly actual?: ActualLanguage;
}

/** The guidance language and the words the switcher shows, all read in the page's language. */
export interface SwitcherLabels {
  /** Language of the guidance text. */
  readonly lang: string;
  /** Direction of the guidance text. */
  readonly dir: Direction;
  /** The landmark's accessible name. */
  readonly label: string;
  /** The word marking the current language. */
  readonly current: string;
  /** The screen-reader text for a page that is not in its configured language. */
  readonly unavailable: string;
}

/** Compares by code point, never by locale. */
function byCodePoint(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** A language tag in the form matching compares: trimmed, lower case, `_` read as `-`. */
function tagKey(tag: string): string {
  return tag.trim().toLowerCase().replace(/_/g, "-");
}

/** The tag and each shorter form: `pt-BR-x` → `["pt-br-x", "pt-br", "pt"]`. */
function tagChain(tag: string): readonly string[] {
  const parts = tagKey(tag).split("-").filter((part) => part !== "");
  const chain: string[] = [];
  for (let length = parts.length; length > 0; length--) chain.push(parts.slice(0, length).join("-"));
  return chain;
}

/** A URL or prefix as its non-empty path segments: `/fa/guide/` → `["fa", "guide"]`. */
function pathSegments(path: string): readonly string[] {
  return path
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/^\/+/, "")
    .split("/")
    .filter((segment) => segment.length > 0);
}

/** `true` when `segments` starts with every segment of `prefix`. */
function startsWithSegments(segments: readonly string[], prefix: readonly string[]): boolean {
  return prefix.every((part, index) => segments[index] === part);
}

/** A configured prefix as the switcher writes it: `""` or `/fa`, never `fa/`. */
function normalizePrefix(prefix: string): string {
  const segments = pathSegments(prefix);
  return segments.length === 0 ? "" : `/${segments.join("/")}`;
}

interface LanguageSpec {
  readonly language: SwitcherLanguage;
  readonly key: string;
  readonly segments: readonly string[];
}

interface LanguageConfigContext {
  readonly languages: readonly SwitcherLanguage[];
  readonly specs: readonly LanguageSpec[];
  readonly byKey: ReadonlyMap<string, SwitcherLanguage>;
  readonly specByKey: ReadonlyMap<string, LanguageSpec>;
  readonly byPrefix: readonly LanguageSpec[];
  readonly baseSegments: readonly string[];
}

const configContexts = new WeakMap<SiteConfig, LanguageConfigContext>();

function resolveLanguagesRaw(config: SiteConfig): readonly SwitcherLanguage[] {
  const configured = config.languages.filter((language: LanguageConfig) => typeof language.code === "string" && language.code.trim() !== "");
  if (configured.length === 0) return [{ code: config.lang, name: config.lang, prefix: "" }];

  const seen = new Set<string>();
  const languages: SwitcherLanguage[] = [];
  for (const language of configured) {
    const code = language.code.trim();
    const key = tagKey(code);
    if (seen.has(key)) continue;
    seen.add(key);
    const name = typeof language.name === "string" && language.name.trim() !== "" ? language.name : code;
    languages.push({ code, name, prefix: normalizePrefix(language.prefix) });
  }
  return languages;
}

function configContext(config: SiteConfig): LanguageConfigContext {
  const cached = configContexts.get(config);
  if (cached !== undefined) return cached;
  const languages = resolveLanguagesRaw(config);
  const specs: LanguageSpec[] = languages.map((language) => ({
    language,
    key: tagKey(language.code),
    segments: pathSegments(language.prefix),
  }));
  const byKey = new Map<string, SwitcherLanguage>();
  const specByKey = new Map<string, LanguageSpec>();
  for (const spec of specs) {
    if (!byKey.has(spec.key)) byKey.set(spec.key, spec.language);
    if (!specByKey.has(spec.key)) specByKey.set(spec.key, spec);
  }
  const byPrefix = [...specs].sort((a, b) =>
    b.segments.length - a.segments.length || byCodePoint(a.language.code, b.language.code)
  );
  const context: LanguageConfigContext = {
    languages,
    specs,
    byKey,
    specByKey,
    byPrefix,
    baseSegments: pathSegments(config.base),
  };
  configContexts.set(config, context);
  return context;
}

/**
 * The languages the switcher lists: `config.languages` in config order, else the site language alone.
 * Entries without a code are dropped, and a repeated code keeps its first entry, so the list is as
 * deterministic as the config it reads.
 */
export function resolvedLanguages(config: SiteConfig): readonly SwitcherLanguage[] {
  return configContext(config).languages;
}

/**
 * The path a page's translations share: the page URL with `base` and its own language prefix removed.
 * The language is the configured one whose code equals `page.lang`, else the one whose prefix the URL
 * starts with, exactly as the engine groups translations. Longest prefixes win, so `/ja-jp/` is not
 * split at `/ja`.
 */
export function pagePaths(config: SiteConfig, page: Pick<Page, "url" | "lang">): PagePaths {
  const context = configContext(config);
  let segments = pathSegments(page.url);

  const { baseSegments } = context;
  if (baseSegments.length > 0 && startsWithSegments(segments, baseSegments)) segments = segments.slice(baseSegments.length);

  const byCodeSpec = context.specByKey.get(tagKey(page.lang));
  let byPrefixSpec: LanguageSpec | undefined;
  for (const spec of context.byPrefix) {
    if (startsWithSegments(segments, spec.segments)) {
      byPrefixSpec = spec;
      break;
    }
  }

  const currentSpec = byCodeSpec !== undefined && startsWithSegments(segments, byCodeSpec.segments)
    ? byCodeSpec
    : byPrefixSpec;
  const current = currentSpec?.language;
  const currentPrefix = currentSpec?.segments ?? [];
  const rest = currentPrefix.length > 0 && startsWithSegments(segments, currentPrefix)
    ? segments.slice(currentPrefix.length)
    : segments;

  return { current, rest: rest.length === 0 ? "/" : `/${rest.join("/")}/` };
}

/** The URL one language shows for `rest`: `base`, the language prefix, and the rest of the path. */
export function hrefFor(config: SiteConfig, language: SwitcherLanguage, rest: string): string {
  const segments = [...pathSegments(language.prefix), ...pathSegments(rest)];
  return `${config.base}${segments.length === 0 ? "/" : `/${segments.join("/")}/`}`;
}

function isMapping(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The `alternates` block from `_data/languages.yml`, when the file provides one. */
function alternatesOf(data: Readonly<Record<string, unknown>>): Alternates | undefined {
  const languages = data["languages"];
  if (!isMapping(languages)) return undefined;
  const alternates = languages["alternates"];
  return isMapping(alternates) ? alternates : undefined;
}

/**
 * The languages to try when a page has none in the wanted language: `_data/languages.yml`'s
 * `fallback` list when it provides one, else the site language. An explicit empty list means no
 * fallback, exactly as the engine reads it.
 */
function fallbackChain(config: SiteConfig, data: Readonly<Record<string, unknown>>): readonly string[] {
  const languages = data["languages"];
  if (isMapping(languages)) {
    const fallback = languages["fallback"];
    if (Array.isArray(fallback)) {
      const chain = fallback
        .filter((entry): entry is string => typeof entry === "string")
        .map((entry) => entry.trim())
        .filter((entry) => entry !== "");
      if (fallback.length === 0 || chain.length > 0) return chain;
    }
  }
  return [config.lang];
}

/**
 * The page's key in the alternate map: its non-empty `translation_key`, else the shared path.
 */
function identityOf(page: Pick<Page, "frontMatter">, rest: string): string {
  const key = page.frontMatter.translation_key;
  if (typeof key === "string" && key.trim() !== "") return key.trim();
  return rest;
}

/** The alternate entry for `code` in `entry`, matched exactly first and then case-insensitively. */
function entryFor(entry: unknown, code: string): string | undefined {
  if (!isMapping(entry)) return undefined;
  const exact = entry[code];
  if (typeof exact === "string") return exact;

  const wanted = tagKey(code);
  for (const [key, value] of Object.entries(entry)) {
    if (tagKey(key) === wanted && typeof value === "string") return value;
  }
  return undefined;
}

/**
 * A configured URL as the link uses it: an absolute `http`/`https` URL is kept; a root-relative path
 * gets `base`, like the header logo. Anything else is refused, so a YAML value cannot inject a script.
 */
function safeHref(base: string, value: string): string | undefined {
  const href = safeUrl(value);
  return href === undefined ? undefined : withBase(base, href);
}

/** The alternate map's URL for `identity` and `language`, when it gives a safe one. */
function mappedHref(
  alternates: Alternates | undefined,
  identity: string,
  language: SwitcherLanguage,
  base: string,
): string | undefined {
  if (alternates === undefined) return undefined;
  const entry = alternates[identity];
  const value = entryFor(entry, language.code);
  return value === undefined ? undefined : safeHref(base, value);
}

interface PageIdentity {
  readonly current: SwitcherLanguage | undefined;
  readonly rest: string;
  readonly identity: string;
}

interface LanguageSiteContext {
  readonly context: LanguageConfigContext;
  readonly alternates: Alternates | undefined;
  readonly chain: readonly string[];
  readonly identities: WeakMap<Page, PageIdentity>;
  readonly entries: WeakMap<Page, readonly LanguageEntry[]>;
  translationIndex?: ReadonlyMap<string, ReadonlyMap<string, Page>>;
  directions?: ReadonlyMap<string, Direction>;
}

const siteContexts = new WeakMap<Site, LanguageSiteContext>();
const EMPTY_TRANSLATIONS: ReadonlyMap<string, Page> = new Map();

function siteContext(site: Site): LanguageSiteContext {
  const cached = siteContexts.get(site);
  if (cached !== undefined) return cached;
  const data = site.data ?? {};
  const context: LanguageSiteContext = {
    context: configContext(site.config),
    alternates: alternatesOf(data),
    chain: fallbackChain(site.config, data),
    identities: new WeakMap(),
    entries: new WeakMap(),
  };
  siteContexts.set(site, context);
  return context;
}

function identityOfPage(site: Site, context: LanguageSiteContext, page: Page): PageIdentity {
  const cached = context.identities.get(page);
  if (cached !== undefined) return cached;
  const { current, rest } = pagePaths(site.config, page);
  const value = { current, rest, identity: identityOf(page, rest) };
  context.identities.set(page, value);
  return value;
}

/**
 * The pages that share each identity, by lower-case language tag. Pages are read in URL order so a
 * repeated language gives the same page every time. Assets are left out: a translation is a page to
 * read, not a file to download.
 */
function translationIndexFor(
  site: Site,
  context: LanguageSiteContext,
): ReadonlyMap<string, ReadonlyMap<string, Page>> {
  if (context.translationIndex !== undefined) return context.translationIndex;
  const index = new Map<string, Map<string, Page>>();
  const pages = [...site.pages].sort((a, b) => byCodePoint(a.url, b.url));
  for (const candidate of pages) {
    if (candidate.kind === "asset") continue;
    const identity = identityOfPage(site, context, candidate).identity;
    let translations = index.get(identity);
    if (translations === undefined) {
      translations = new Map();
      index.set(identity, translations);
    }
    const key = tagKey(candidate.lang);
    if (!translations.has(key)) translations.set(key, candidate);
  }
  context.translationIndex = index;
  return index;
}

/** The direction of the first page in `tag`, when the site builds any. */
export function languageDirectionOf(site: Site, tag: string): Direction | undefined {
  const context = siteContext(site);
  if (context.directions === undefined) {
    const directions = new Map<string, Direction>();
    for (const page of site.pages) {
      const key = tagKey(page.lang);
      if (!directions.has(key)) directions.set(key, page.dir);
    }
    context.directions = directions;
  }
  return context.directions.get(tagKey(tag));
}

/** The name and direction of a page's language, as the config or the page itself gives them. */
function actualLanguageOf(context: LanguageSiteContext, page: Page): ActualLanguage {
  const configured = context.context.byKey.get(tagKey(page.lang));
  return { code: page.lang, name: configured?.name ?? page.lang, dir: page.dir };
}

/**
 * Where one configured language leads for this page. The current language opens the page itself; an
 * explicit alternate or a page in that language is a translation; a page in a shorter tag or in the
 * fallback chain is a fallback; anything else is missing, and is never given a guessed URL.
 */
function languageEntry(
  site: Site,
  context: LanguageSiteContext,
  page: Page,
  language: SwitcherLanguage,
  current: SwitcherLanguage | undefined,
  identity: string,
  alternates: Alternates | undefined,
  translations: () => ReadonlyMap<string, Page>,
  chain: readonly string[],
): LanguageEntry {
  const mapped = mappedHref(alternates, identity, language, site.config.base);
  if (current !== undefined && tagKey(current.code) === tagKey(language.code)) {
    return { language, state: "current", href: mapped ?? page.url };
  }
  if (mapped !== undefined) return { language, state: "translated", href: mapped };

  const translated = translations();
  for (const tag of [language.code, ...chain]) {
    for (const form of tagChain(tag)) {
      const found = translated.get(form);
      if (found === undefined) continue;
      if (form === tagKey(language.code)) return { language, state: "translated", href: found.url };
      return { language, state: "fallback", href: found.url, actual: actualLanguageOf(context, found) };
    }
  }

  return { language, state: "missing" };
}

/**
 * The language and direction the interface guidance is read in: the page's own, since guidance
 * describes the page being read. A regional tag keeps its full tag (`fa-IR` reads the `fa` catalog
 * through the i18n fallback); a tag no shipped catalog covers, even by primary subtag, reads English
 * left-to-right, so the stamp always matches the text actually shown.
 */
export function guidanceOf(page: Pick<Page, "lang" | "dir">): { readonly lang: string; readonly dir: Direction } {
  const primary = tagKey(page.lang).split("-")[0] ?? "";
  return (shippedCatalogs as readonly string[]).includes(primary)
    ? { lang: page.lang, dir: page.dir }
    : { lang: "en", dir: "ltr" };
}

/**
 * The guidance language and every word the switcher shows, read in the language of the page being
 * read: guidance about this page speaks its own reader's language, not the site's default. The
 * missing-translation text is included, so a fallback link and an unavailable language announce the
 * same reason in the same language.
 */
export function switcherLabels(page: Pick<Page, "lang" | "dir">): SwitcherLabels {
  const guidance = guidanceOf(page);
  return {
    lang: guidance.lang,
    dir: guidance.dir,
    label: t(guidance.lang, "language"),
    current: t(guidance.lang, "language_current"),
    unavailable: t(guidance.lang, "translation_missing"),
  };
}

/**
 * A site URL made absolute: an `http`/`https` URL is kept, and a root-relative path gets the site's
 * `url` in front. Without a `url` there is no absolute form, so metadata is left out rather than
 * written as a relative `hreflang` a crawler cannot use.
 */
function absoluteUrl(config: SiteConfig, value: string): string | undefined {
  const origin = (config.url ?? "").replace(/\/+$/, "");
  if (origin === "") return undefined;
  if (/^https?:\/\//i.test(value)) return value;
  if (!value.startsWith("/")) return undefined;
  return `${origin}${value}`;
}

/** The front matter's `canonical_url` when it is a site path or an https link; anything else is ignored. */
function namedCanonical(page: Pick<Page, "frontMatter">): string | undefined {
  const value = page.frontMatter.canonical_url;
  if (typeof value !== "string") return undefined;
  const named = value.trim();
  return /^(?:https:\/\/|\/(?![/\\]))/.test(named) ? named : undefined;
}

/**
 * The page's canonical link: a front-matter `canonical_url` (a versioned copy names its default release),
 * else its own URL, made absolute under the configured site `url`. `undefined` when there is no site
 * `url` for a path. An empty or unsafe `canonical_url` is ignored.
 */
export function canonicalLink(site: Site, page: Pick<Page, "url" | "frontMatter">): LinkTag | undefined {
  const href = absoluteUrl(site.config, namedCanonical(page) ?? page.url);
  return href === undefined ? undefined : { rel: "canonical", href };
}

/**
 * The page's `<link rel="alternate" hreflang>` tags: one per configured language that has a real page
 * for this content, in config order, plus `x-default`. A missing page and a page served by a fallback
 * are not translations, so neither is advertised. `x-default` is the default language's page when it
 * exists, else it is omitted. URLs stay absolute through the same model the switcher links to, so
 * `base`, version segments, `translation_key` routes, and explicit alternates are kept. A site with
 * no `url`, or one language, emits none: there is nothing absolute or nothing to alternate.
 */
export function alternateLinks(site: Site, page: Page): LinkTag[] {
  const languages = resolvedLanguages(site.config);
  if (languages.length < 2) return [];

  const links: LinkTag[] = [];
  const seen = new Set<string>();
  let xDefault: string | undefined;
  for (const entry of languageEntries(site, page)) {
    if (entry.state !== "current" && entry.state !== "translated") continue;
    if (entry.href === undefined) continue;
    const href = absoluteUrl(site.config, entry.href);
    if (href === undefined || seen.has(href)) continue;
    seen.add(href);
    links.push({ rel: "alternate", href, attrs: { hreflang: entry.language.code } });
    if (tagKey(entry.language.code) === tagKey(site.config.lang)) xDefault = href;
  }

  if (xDefault !== undefined) links.push({ rel: "alternate", href: xDefault, attrs: { hreflang: "x-default" } });
  return links;
}

/**
 * The language entries the switcher shows for a page, in config order. The header control and the
 * mobile selector read this one model, so both offer exactly the pages the site really builds.
 */
export function languageEntries(site: Site, page: Page): readonly LanguageEntry[] {
  const context = siteContext(site);
  const cached = context.entries.get(page);
  if (cached !== undefined) return cached;
  const { current, identity } = identityOfPage(site, context, page);
  let translations: ReadonlyMap<string, Page> | undefined;
  const translationsOfIdentity = (): ReadonlyMap<string, Page> => {
    if (translations === undefined) {
      translations = translationIndexFor(site, context).get(identity) ?? EMPTY_TRANSLATIONS;
    }
    return translations;
  };
  const entries = context.context.languages.map((language) =>
    languageEntry(
      site,
      context,
      page,
      language,
      current,
      identity,
      context.alternates,
      translationsOfIdentity,
      context.chain,
    ),
  );
  context.entries.set(page, entries);
  return entries;
}