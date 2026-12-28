import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { h } from "preact";
import type { ComponentProps } from "@velella/mizzen/contracts";
import { codeBackgrounds } from "../../src/brand.ts";
import { adjustShiki, type CodeBackdrops } from "../../src/syntax-contrast.ts";

export { adjustShiki } from "../../src/syntax-contrast.ts";
export type { CodeBackdrops } from "../../src/syntax-contrast.ts";
import { annotationLineId, parseFenceMeta, renderAnnotations } from "./annotations.ts";
import { isDiffLang, markDiffLines, stripDiffMarkers } from "./diff.ts";
import { decodeEntities } from "./escape.ts";
import { decorateLines, type LineRange } from "./lines.ts";
import { codeTitleHtml } from "./title.ts";
import { escapeHtml } from "./escape.ts";
import { t } from "../../i18n/index.ts";
import { parseSpan } from "../../src/source-span.ts";
import type { HighlighterCore, LanguageRegistration, ThemeRegistration } from "shiki/core";

type ShikiCore = typeof import("shiki/core");
type ShikiEngine = typeof import("shiki/engine/javascript");
type ShikiLangs = typeof import("shiki/langs");

/** The Markdown directive this component handles: `:::code{lang="ts"}`. */
export const directive = "code";

/** Class on the `<pre>`; `style.css` styles it. */
export const CODE_CLASS = "code";

/** A code block longer than this many lines starts collapsed, with the full text still in the DOM. */
export const COLLAPSE_AFTER = 20;

/** Class on the disclosure around a long code block. */
export const COLLAPSE_CLASS = "code-details";

/** Class on the disclosure's summary. */
export const COLLAPSE_SUMMARY_CLASS = "code-details-summary";

type Mode = "light" | "dark";
type TokenEntry = { $value: string; $extensions?: { lateen?: { dark?: string } } };

/** Read a token file next to this theme's tokens, or `undefined` when it is not there yet. */
function readTokens(file: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(readFileSync(new URL(`../../tokens/${file}`, import.meta.url), "utf8")) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

/** Token name to the TextMate scopes it colors. */
const SCOPES: Record<string, string[]> = {
  comment: ["comment", "punctuation.definition.comment"],
  keyword: ["keyword", "storage", "storage.type", "keyword.operator.new"],
  string: ["string", "string.regexp"],
  number: ["constant.numeric", "constant.language", "constant"],
  function: ["entity.name.function", "support.function", "meta.function-call"],
  tag: ["entity.name.tag", "support.class.component", "entity.name.type", "entity.other.attribute-name"],
  punctuation: ["punctuation", "meta.brace"],
};

/**
 * The Shiki theme for one mode. `code.light.json` or `code.dark.json` (a Shiki theme) wins when present;
 * otherwise the theme is built from the `code` group of `names.json`.
 */
export function buildTheme(mode: Mode): ThemeRegistration {
  const file = readTokens(`code.${mode}.json`);
  if (file) return { name: `lateen-${mode}`, type: mode, ...file } as ThemeRegistration;
  const group = ((readTokens("names.json") ?? {}).code ?? {}) as Record<string, TokenEntry>;
  const pick = (name: string): string => {
    const token = group[name];
    return (mode === "dark" ? token?.$extensions?.lateen?.dark : undefined) ?? token?.$value ?? "inherit";
  };
  return {
    name: `lateen-${mode}`,
    type: mode,
    colors: { "editor.background": pick("bg"), "editor.foreground": pick("fg") },
    settings: [
      { settings: { foreground: pick("fg"), background: pick("bg") } },
      ...Object.entries(SCOPES).map(([name, scope]) => ({ scope, settings: { foreground: pick(name) } })),
    ],
  };
}

/** Shiki is loaded on the first highlighted block, not when the theme's layouts are imported. */
let themeRequire: NodeRequire | undefined;
let grammarRequire: NodeRequire | undefined;
let highlighter: HighlighterCore | undefined;

function requireTheme(id: string): unknown {
  themeRequire ??= createRequire(import.meta.url);
  return themeRequire(id);
}

function requireGrammar(id: string): unknown {
  if (grammarRequire === undefined) {
    const entry = createRequire(import.meta.url).resolve("shiki/core");
    grammarRequire = createRequire(entry);
  }
  return grammarRequire(id);
}

function get(): HighlighterCore {
  if (highlighter !== undefined) return highlighter;
  const { createHighlighterCoreSync } = requireTheme("shiki/core") as ShikiCore;
  const { createJavaScriptRegexEngine } = requireTheme("shiki/engine/javascript") as ShikiEngine;
  const created = createHighlighterCoreSync({
    themes: [buildTheme("light"), buildTheme("dark")],
    langs: [],
    engine: createJavaScriptRegexEngine(),
  });
  for (const lang of DEFAULT_LANGUAGES) {
    const grammar = requireGrammar(`@shikijs/langs/${lang}`) as { default: LanguageRegistration[] };
    created.loadLanguageSync(grammar.default);
  }
  highlighter = created;
  return created;
}

/** Languages whose grammar is loaded. Only these are highlighted; anything else renders as plain text. */
export function loadedLanguages(): string[] {
  return get().getLoadedLanguages();
}

/** One bundled grammar module and the loader that imports it. Aliases share the same loader. */
type GrammarModule = { default: LanguageRegistration[] };
type GrammarLoader = () => Promise<GrammarModule>;
type GrammarLoaders = Record<string, GrammarLoader | undefined>;

/** Imports in flight or done, keyed by loader: one grammar module is imported once for every caller. */
const imports = new Map<GrammarLoader, Promise<GrammarModule>>();

/** The module for a bundled loader, shared with every caller; a rejection is not cached, so a later call retries it. */
function importGrammar(load: GrammarLoader): Promise<GrammarModule> {
  let module = imports.get(load);
  if (!module) {
    module = load();
    imports.set(load, module);
    module.catch(() => {
      if (imports.get(load) === module) imports.delete(load);
    });
  }
  return module;
}

/**
 * Load the grammars a site uses, and only those. Call it once before rendering, with the languages found in the
 * site's code fences. Unknown names are ignored.
 *
 * Distinct grammars import concurrently, overlapping callers share one import, and registration happens in the
 * requested order, so the loaded set and the highlighted output do not depend on which import settles first.
 * A grammar that fails to import or register rejects this call and stays unloaded; the other grammars in the
 * same call still load, and a later call retries the failed one.
 */
export async function loadGrammars(langs: Iterable<string>, loaders?: GrammarLoaders): Promise<void> {
  const hl = get();
  const table = (loaders ?? (requireTheme("shiki/langs") as ShikiLangs).bundledLanguages) as GrammarLoaders;
  const loaded = new Set(hl.getLoadedLanguages());
  const requested = new Map<string, GrammarLoader>();
  for (const lang of langs) {
    const load = table[lang];
    if (load && !loaded.has(lang)) requested.set(lang, load);
  }
  const names = [...requested.keys()];
  const results = await Promise.allSettled(names.map((name) => importGrammar(requested.get(name)!)));
  const failed: string[] = [];
  const errors: unknown[] = [];
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      failed.push(names[index]!);
      errors.push(result.reason);
      return;
    }
    try {
      hl.loadLanguageSync(result.value.default);
    } catch (error) {
      failed.push(names[index]!);
      errors.push(error);
    }
  });
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, `Could not load grammars: ${failed.join(", ")}`);
}

/**
 * Grammars loaded with the highlighter on its first highlighted block, so a code block works without the
 * site listing its languages: the ones a docs site writes most. A site that needs another calls {@link loadGrammars}.
 */
export const DEFAULT_LANGUAGES = [
  "bash", "css", "diff", "html", "javascript", "json", "markdown", "powershell", "shellscript", "toml", "tsx", "typescript", "yaml",
] as const;

/** Short names a fence may use for a loaded grammar. */
const ALIASES: Record<string, string> = { sh: "shellscript", shell: "shellscript", zsh: "shellscript", js: "javascript", ts: "typescript", md: "markdown", yml: "yaml", ps1: "powershell" };

/** Highlight the same source identically regardless of build load. */
function highlightedHtml(text: string, language: string, backdrops?: CodeBackdrops): string {
  const highlighter = get();
  const grammar = ALIASES[language] ?? language;
  return adjustShiki(
    highlighter.codeToHtml(text, {
      lang: highlighter.getLoadedLanguages().includes(grammar) ? grammar : "text",
      themes: { light: "lateen-light", dark: "lateen-dark" },
      defaultColor: false,
      // A wall-clock cutoff can leave partial tokens. Use line length to bound the work.
      tokenizeTimeLimit: 0,
      tokenizeMaxLineLength: 20_000,
    }),
    backdrops,
  );
}

const TAG = /<[^>]*>/g;

/** `html` with every tag dropped. It repeats until nothing is left to drop, so removing one tag cannot join the pieces of another. */
function stripTags(html: string): string {
  let text = html;
  for (;;) {
    const next = text.replace(TAG, "");
    if (next === text) return text;
    text = next;
  }
}

/**
 * The code text inside a rendered body: tags dropped, entities decoded (named, decimal, and hexadecimal).
 * The result is plain text, not HTML: it may hold `<` again after decoding, and every caller hands it to the
 * highlighter, which escapes it. A number that is no code point is left as written.
 */
export function sourceText(html: string): string {
  return decodeEntities(stripTags(html)).replace(/\n$/, "");
}

/** The language named by a `language-x` class in the body, when the props give none. */
function langFromBody(html: string): string | undefined {
  return /class="[^"]*\blanguage-([\w+#-]+)/.exec(html)?.[1];
}

/**
 * A stable DOM id for a block from its source span: `code-docs-a-md-3-1-9-12`. Letters, digits,
 * `_` and `-` survive; everything else becomes `-`, so an id is safe in CSS and in a URL fragment.
 * The span is unique within a page, so two blocks never share an id.
 */
export function blockId(src: string): string {
  const slug = src
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return `code-${slug || "block"}`;
}

/**
 * The accessible name of a code block that has no title: its language in the page language, or just "Code"
 * for plain text. A block is a focusable, scrollable `group`, so a keyboard user hears what they landed on.
 */
export function codeLabel(pageLang: string, language: string): string {
  return language === "text" ? t(pageLang, "code_block") : t(pageLang, "code_block_language", { lang: language });
}

export type CodeProps = {
  /** Language of the fence. */
  lang?: string;
  /** Source position, kept as `data-src` on the `pre`. */
  src?: string;
};

/**
 * Code highlighted at build time. Colors are emitted as `--shiki-light` and `--shiki-dark` variables on each
 * token, and `style.css` picks one with `light-dark()`, so the theme switch needs no rebuild and no
 * highlighting runs in the browser.
 */
export default function code({ props, html, page, site, renderComponent }: ComponentProps<CodeProps>) {
  const lang = (typeof props.lang === "string" ? props.lang.trim() : "") || langFromBody(html) || "text";
  const text = sourceText(html);
  // No page-start fallback: the engine stamps the directive's own span on the root, so each block
  // keeps a precise, unique source identity instead of all blocks sharing the page's first line.
  const src = typeof props.src === "string" ? props.src : undefined;
  // A fence marked `mermaid` is a diagram, not text; `mermaidComponents` in the engine sends fences
  // straight to the mermaid component, and this keeps `:::code{lang=mermaid}` working too.
  if (lang === "mermaid") {
    return renderComponent("mermaid", { source: text, ...(src ? { src } : {}) }, html);
  }
  const out = highlightedHtml(text, lang, codeBackgrounds(site.config?.theme?.options));
  const inner = /<code[^>]*>([\s\S]*)<\/code>/.exec(out)?.[1] ?? "";
  const block = src === undefined ? undefined : blockId(src);
  const decorated = block === undefined ? inner : decorateLines(inner, { block, lang: page.lang });
  const pre = h(
    "pre",
    {
      class: CODE_CLASS,
      tabindex: 0,
      ...(block === undefined ? {} : { id: block }),
      role: "group",
      "aria-label": codeLabel(typeof page.lang === "string" ? page.lang : "en", lang),
      "data-lang": lang,
      ...(block === undefined ? {} : { "data-src": src }),
    },
    h("code", { dangerouslySetInnerHTML: { __html: decorated } }),
  );
  if (text.split("\n").length <= COLLAPSE_AFTER) return pre;
  return h(
    "details",
    { class: COLLAPSE_CLASS },
    h("summary", { class: COLLAPSE_SUMMARY_CLASS }, t(typeof page.lang === "string" ? page.lang : "en", "cli_demo_show_all")),
    pre,
  );
}

/**
 * A plain Markdown fence as the engine writes it: `<pre data-src [data-code]><code class="language-x">…</code></pre>`.
 * Only quoted values are matched, so a `>` inside `data-code`'s JSON (an annotation may hold one) is not
 * mistaken for the end of the tag.
 */
const FENCE = /<pre((?:\s[^\s=>]+="[^"]*")*)><code((?:\s+[^\s=>]+=(?:"[^"]*"|'[^']*'))*)>([\s\S]*?)<\/code><\/pre>/g;

/** A stable id on any highlighted `<pre class="code">` that has a source span but no id yet. */
const IDENTIFY = /<pre class="code"((?:\s[^\s=>]+="[^"]*")*)>/g;

/** The value of one quoted attribute in a tag's attribute text. */
function attribute(attrs: string, name: string): string | undefined {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(attrs)?.[1];
}

/** Mizzen block ids are ASCII slugs. Unrecognized attributes leave the older identity in use. */
function stableId(attrs: string): string | undefined {
  const value = attribute(attrs, "data-block");
  return value !== undefined && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value) ? blockId(value) : undefined;
}

/**
 * The attributes the replacement `<pre>` keeps: class merges with the theme's own, and the names the
 * replacement writes are dropped so the tag never carries a duplicate attribute. A component's `<pre>`
 * (such as an output block) keeps its class and the behaviour its island looks for.
 */
function keptAttributes(attrs: string): { readonly extraClass: string; readonly rest: string; readonly originalId?: string } {
  const originalId = attribute(attrs, "id");
  const extraClass = attribute(attrs, "class") ?? "";
  const rest = attrs.replace(/\s(?:class|id|tabindex|data-lang)="[^"]*"/g, "");
  return originalId === undefined ? { extraClass, rest } : { extraClass, rest, originalId };
}

/** First displayed source line for a code block read from another file. */
function snippetStart(src: string | undefined, pageSource: string | undefined, text: string): number | undefined {
  if (src === undefined) return undefined;
  const span = parseSpan(decodeEntities(src));
  if (span === undefined || span.file === pageSource) return undefined;
  if (pageSource === undefined && /\.(?:md|markdown)$/i.test(span.file)) return undefined;
  // Raw snippets span exactly their code. Included Markdown fences also span their opening marker.
  const hasFence = span.endLine - span.line + 1 > text.split("\n").length;
  return span.line + (hasFence ? 1 : 0);
}

/**
 * Highlights the plain fences in a rendered body, so a fence and the `:::code` directive look the same.
 * Each fence becomes the markup {@link code} writes, with its language as `data-lang` and its `data-src` kept.
 * The engine's `data-code` adds the fence's title bar, highlighted and numbered lines, diff marks, and notes.
 * Every highlighted block that has a span but no id gets {@link blockId}, including a directive block whose
 * span the engine stamped after the component ran. A `mermaid` fence is left alone: the engine sends it to
 * the diagram component.
 */
export function highlightFences(html: string, backdrops?: CodeBackdrops, lang = "en", pageSource?: string): string {
  if (!html.includes("<pre")) return html;
  return html
    .replace(FENCE, (match, attrs: string, codeAttrs: string, body: string) => {
      const codeAttributes = [...codeAttrs.matchAll(/\s+([^\s=>]+)=(?:"([^"]*)"|'([^']*)')/g)];
      const classAttr = codeAttributes.find(([, name]) => name === "class");
      const fenceLang = (classAttr?.[2] ?? classAttr?.[3])?.match(/(?:^|\s)language-([\w+#-]+)(?=\s|$)/)?.[1];
      const codeData = codeAttributes.filter(([, name]) => /^data-[\w-]+$/.test(name ?? ""))
        .map(([raw]) => raw).join("");
      const classes = attribute(attrs, "class")?.split(/\s+/) ?? [];
      if (fenceLang === "mermaid" || classes.includes(CODE_CLASS) || classes.includes("terminal-body")) return match;
      const name = fenceLang ?? "text";
      const meta = parseFenceMeta(attribute(attrs, "data-code"));
      const text = sourceText(body);
      const out = highlightedHtml(text, name, backdrops);
      const inner = /<code[^>]*>([\s\S]*)<\/code>/.exec(out)?.[1] ?? "";
      const src = attribute(attrs, "data-src");
      const firstLine = snippetStart(src, pageSource, text);
      const sourceId = src === undefined ? undefined : blockId(src);
      const stable = stableId(attrs);
      const kept = keptAttributes(attrs);
      const oldId = kept.originalId ?? sourceId;
      const lineBase = stable ?? oldId;
      const block = stable ?? blockId(src ?? "");
      const legacy = oldId !== undefined && oldId !== lineBase ? oldId : undefined;
      let decorated = inner;
      if (meta !== undefined || lineBase !== undefined) {
        const annotations = meta?.annotations ?? [];
        decorated = decorateLines(inner, {
          ...(meta === undefined ? {} : { highlight: meta.highlight }),
          numbers: meta?.showLineNumbers === true || firstLine !== undefined,
          ...(firstLine === undefined ? {} : { firstLine }),
          ...(lineBase === undefined ? {} : { block: lineBase, lang }),
          ...(legacy === undefined ? {} : { legacyBlock: legacy }),
          ...(annotations.length === 0 ? {} : {
            lineId: annotationLineId(block, annotations, firstLine),
            ...(stable === undefined || sourceId === undefined ? {} : { legacyLineId: annotationLineId(sourceId, annotations) }),
          }),
        });
      }
      if (meta !== undefined) {
        if (isDiffLang(name) || meta.diff) decorated = stripDiffMarkers(decorated);
        decorated = markDiffLines(decorated, { ins: meta.ins, del: meta.del });
      }
      const idAttr = lineBase === undefined ? "" : ` id="${lineBase}"`;
      const alias = legacy === undefined ? "" : `<span id="${legacy}"></span>`;
      const className = kept.extraClass === "" ? CODE_CLASS : `${CODE_CLASS} ${kept.extraClass}`;
      const titleId = meta === undefined || (meta.title ?? "").trim() === "" ? undefined : `${block}-title`;
      const title = meta === undefined ? "" : codeTitleHtml(meta.title, titleId);
      const labelled = ` role="group"${titleId === undefined ? ` aria-label="${escapeHtml(codeLabel(lang, name))}"` : ` aria-labelledby="${titleId}"`}`;
      const notes = meta === undefined ? "" : renderAnnotations(meta.annotations, block, lang, firstLine);
      const pre = `<pre class="${className}" tabindex="0"${idAttr}${labelled} data-lang="${name}"${kept.rest}><code${codeData}>${alias}${decorated}</code></pre>`;
      if (decorated.split("\n").length <= COLLAPSE_AFTER) return `${title}${pre}${notes}`;
      const summary = `<summary class="${COLLAPSE_SUMMARY_CLASS}">${escapeHtml(t(lang, "cli_demo_show_all"))}</summary>`;
      return `${title}<details class="${COLLAPSE_CLASS}">${summary}${pre}</details>${notes}`;
    })
    .replace(IDENTIFY, (match, attrs: string) => {
      if (/\sid=/.test(attrs)) return match;
      const src = attribute(attrs, "data-src");
      const id = stableId(attrs) ?? (src === undefined ? undefined : blockId(src));
      return id === undefined ? match : `<pre class="${CODE_CLASS}" id="${id}"${attrs}>`;
    });
}
