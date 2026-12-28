import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { Link } from "lucide";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import type { Page } from "@velella/mizzen/contracts";
import { ANCHOR_CLASS, LEVELS, TEXT_CLASS } from "../components/heading-anchor/index.ts";
import { REGION_ATTRIBUTE, WRAPPER_CLASS } from "../components/table/index.ts";
import { t } from "../i18n/index.ts";
import { articleHtml, imageZoom, pageHtml, ZOOM_MIN_WIDTH } from "../src/article-html.ts";
import { chapterHtml } from "../src/book.ts";
import { icon, iconHtml } from "../src/icon.ts";
import { mathHtml } from "../src/math-html.ts";
import { zoomable } from "../src/zoom.ts";

function referenceAnchorMarkdownHeadings(fragment: DocumentFragment, lang: string): boolean {
  const label = t(lang, "heading_anchor_label");
  const headings = Array.from(fragment.querySelectorAll(LEVELS.map((level) => `${level}[id][data-src]`).join(",")));
  let changed = false;
  for (const heading of headings) {
    const id = heading.id;
    if (!id || heading.querySelector(`.${ANCHOR_CLASS}`)) continue;
    const text = fragment.ownerDocument.createElement("span");
    text.id = `heading-text-${id}`;
    text.className = TEXT_CLASS;
    text.append(...heading.childNodes);
    heading.append(text);
    heading.setAttribute("aria-labelledby", text.id);
    heading.setAttribute("data-heading-anchor", "");
    const name = (text.textContent ?? "").replace(/\s+/g, " ").trim() || id;
    const anchor = h(
      "a",
      { class: ANCHOR_CLASS, href: `#${id}`, "aria-label": `${label}: ${name}` },
      icon({ node: Link }),
    );
    heading.insertAdjacentHTML("beforeend", renderToString(anchor));
    changed = true;
  }
  return changed;
}

/** The old JSDOM implementations, kept here only as the byte-for-byte reference. */
function referenceMathHtml(html: string, lang: string): string {
  if (!/<math\b[^>]*\bdisplay\s*=\s*["']block["']/i.test(html)) return html;
  const fragment = JSDOM.fragment(html);
  const blocks = [...fragment.querySelectorAll('math[display="block"]')].filter(
    (math) => math.closest(".math-scroll") === null,
  );
  if (blocks.length === 0) return html;
  const container = fragment.ownerDocument.createElement("div");
  for (const math of blocks) {
    const scroll = fragment.ownerDocument.createElement("div");
    scroll.className = "math-scroll";
    scroll.dir = "ltr";
    scroll.tabIndex = 0;
    scroll.setAttribute("role", "region");
    scroll.setAttribute("aria-label", t(lang, "math_equation"));
    math.replaceWith(scroll);
    scroll.append(math);
  }
  container.append(fragment);
  return container.innerHTML;
}

function referenceImageDelivery(source: string): string {
  if (!/<img[\s/>]/i.test(source)) return source;
  const fragment = JSDOM.fragment(source);
  const images = [...fragment.querySelectorAll("img")];
  if (images.length === 0) return source;
  images.forEach((img, index) => {
    if (!img.hasAttribute("loading")) img.setAttribute("loading", index === 0 ? "eager" : "lazy");
    if (!img.hasAttribute("decoding")) img.setAttribute("decoding", "async");
  });
  const container = fragment.ownerDocument.createElement("div");
  container.append(fragment);
  return container.innerHTML;
}

function referencePageHtml(source: string, lang: string): string {
  const html = referenceImageDelivery(referenceMathHtml(source, lang));
  if (!/<h[2-4]\b/i.test(html)) return html;
  const fragment = JSDOM.fragment(html);
  if (!referenceAnchorMarkdownHeadings(fragment, lang)) return html;
  const container = fragment.ownerDocument.createElement("div");
  container.append(fragment);
  return container.innerHTML;
}

function referenceZoomImages(html: string, lang: string, prefix: string): string {
  if (!/<img[\s>]/i.test(html)) return html;
  const fragment = JSDOM.fragment(html);
  const images = [...fragment.querySelectorAll("img")].filter((img) => {
    if (img.getAttribute("zoom") === "false") return false;
    if (img.closest("a, figure, button, [popover], [class*='figure'], [data-component]") !== null) return false;
    const width = Number(img.getAttribute("width"));
    return Number.isInteger(width) && width > ZOOM_MIN_WIDTH && (img.getAttribute("src") ?? "") !== "";
  });
  if (images.length === 0) return html;
  const container = fragment.ownerDocument.createElement("div");
  images.forEach((img, index) => {
    const props: Record<string, string> = {};
    for (const { name, value } of [...img.attributes]) props[name] = value;
    const panel = zoomable({
      id: `${prefix}${index + 1}`,
      lang,
      alt: img.getAttribute("alt") ?? "",
      trigger: h("img", props),
      full: img.getAttribute("src") ?? "",
    });
    img.replaceWith(JSDOM.fragment(renderToString(panel)));
  });
  container.append(fragment);
  return container.innerHTML;
}

function referenceArticleHtml(source: string, lang = "en", zoom?: { prefix?: string }): string {
  const html = zoom === undefined ? referencePageHtml(source, lang) : referenceZoomImages(referencePageHtml(source, lang), lang, zoom.prefix ?? "image-zoom-");
  if (!/<table[\s>]/i.test(html)) return html;
  const fragment = JSDOM.fragment(html);
  const tables = [...fragment.querySelectorAll("table:not([class]), table[class='table']")].filter(
    (table) => table.closest(`.${WRAPPER_CLASS}`) === null,
  );
  if (tables.length === 0) return html;
  const container = fragment.ownerDocument.createElement("div");
  for (const table of tables) {
    const scroll = container.ownerDocument.createElement("div");
    scroll.className = `${WRAPPER_CLASS} markdown-table-scroll`;
    scroll.setAttribute(REGION_ATTRIBUTE, "");
    scroll.tabIndex = 0;
    const caption = table.querySelector(":scope > caption")?.textContent?.trim();
    if (caption) {
      scroll.setAttribute("role", "region");
      scroll.setAttribute("aria-label", caption);
    }
    table.replaceWith(scroll);
    scroll.append(table);
  }
  container.append(fragment);
  return container.innerHTML;
}

const headingCases = [
  `<h2 id="install" data-src="docs/a.md:1:1-1:8">Install</h2>`,
  `<h2 id="a&amp;b" data-src="x" class='foo'>Read <code>npm</code> &amp; <em>setup</em></h2>`,
  `<h3 id="empty" data-src="s"><!-- comment --></h3>`,
  `<h2 data-src="s">No id</h2><h1 id="top" data-src="s">Title</h1>`,
  `<h2 id="already" data-src="s"><span class="heading-anchor">old</span>Hi</h2>`,
  `<section><h4 id="nested" data-src="s">Nested <strong>bold</strong> &lt;x&gt;</h4></section>`,
  `<h2 id="rtl" data-src="s">راهنمای نصب</h2>`,
  `<h2 id="x" data-src="s">a</h2><h3 id="x" data-src="s">b</h3>`,
  `<pre><code>&lt;h2 id="x"&gt;not a heading&lt;/h2&gt;</code></pre>`,
  `<DIV CLASS="x"><H3 ID="up" DATA-SRC="s">Up</H3></DIV>`,
];

const mathCases = [
  `<p>inline</p><math display="block"><mi>x</mi></math>`,
  `<div class="math-scroll"><math display="block"><mi>z</mi></math></div>`,
  `<math display='block'><mi>a</mi></math><p><math display="block"><mi>b</mi></math></p>`,
  `<p><math display="inline"><mi>x</mi></math></p>`,
  `<math display="block" class="wide"><mrow><mi>x</mi></mrow></math>`,
];

const tableCases = [
  `<table><caption> Deploy &amp; test </caption><tr><td>x</td></tr></table>`,
  `<table class="table"><tr><td>x</td></tr></table><table class="other"><tr><td>y</td></tr></table>`,
  `<div class="table-scroll"><table><tr><td>x</td></tr></table></div><table><tr><td>y</td></tr></table>`,
  `<table><caption>   </caption><tr><td>x</td></tr></table>`,
  `<table><caption> A <code>code</code> </caption><tr><td>1</td></tr></table>`,
  `<table><thead><tr><th scope="col">A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>`,
];

const zoomCases = [
  `<p><img src="/big.png" alt="Big" width="1200" height="600"></p>`,
  `<p><img src="/a.png" alt="A &amp; B" width="1200"></p><p><img src="/b.png" width="800"></p>`,
  `<p><img src="/s.png" alt="s" width="300"></p><p><a href="/x"><img src="/l.png" width="1200"></a></p>`,
  `<figure><img src="/f.png" width="1200"></figure><button><img src="/b.png" width="1200"></button>`,
  `<p><img src="/o.png" width="1200" zoom="false"></p><p><img src="/p.png" width="1200" popover></p>`,
  `<p><img src="/c.png" class="figure-img" width="1200"></p><div data-component><img src="/d.png" width="1200"></div>`,
  `<p><img src="" width="1200" alt="empty"><img src="/n.png" width="720.5" alt="fraction"></p>`,
  `<p><img src="/big.png" class="hero" data-x="1" width="1200" zoom="true" alt="x"></p>`,
];

test("heading anchors match the JSDOM output byte for byte", () => {
  for (const html of headingCases) {
    assert.equal(pageHtml(html, "en"), referencePageHtml(html, "en"), html);
  }
  assert.equal(pageHtml(headingCases[6]!, "fa"), referencePageHtml(headingCases[6]!, "fa"));
});

test("math scroll boxes match the JSDOM output byte for byte", () => {
  for (const html of mathCases) {
    assert.equal(mathHtml(html, "en"), referenceMathHtml(html, "en"), html);
  }
  assert.equal(mathHtml(mathCases[0]!, "fa"), referenceMathHtml(mathCases[0]!, "fa"));
});

test("table wrappers match the JSDOM output byte for byte", () => {
  for (const html of tableCases) {
    assert.equal(articleHtml(html), referenceArticleHtml(html), html);
  }
});

test("zoom panels match the JSDOM output byte for byte", () => {
  const zoom = imageZoom({ images: { zoom: "auto" } });
  for (const html of zoomCases) {
    assert.equal(articleHtml(html, "en", zoom), referenceArticleHtml(html, "en", zoom), html);
  }
  const prefixed = imageZoom({ images: { zoom: "auto" } }, "step-");
  assert.equal(articleHtml(zoomCases[0]!, "fa", prefixed), referenceArticleHtml(zoomCases[0]!, "fa", prefixed));
});

test("the render path does not import or construct JSDOM", () => {
  for (const file of ["src/article-html.ts", "src/math-html.ts", "src/book.ts", "src/html-ast.ts"]) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /\bfrom\s+["']jsdom["']|\bJSDOM\b/, file);
  }
});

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
const LOCAL_ORIGIN = "https://book.invalid";
const ID_SEPARATOR = "--";

interface ChapterTargets {
  readonly byUrl: ReadonlyMap<string, string>;
  readonly siteOrigin: string | undefined;
}

function refUrlKey(pathname: string): string {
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

function refScoped(chapter: string, id: string): string {
  return `${chapter}${ID_SEPARATOR}${id}`;
}

function refFragmentId(fragment: string): string {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

function refRewriteAddress(value: string, page: Page, chapter: string, targets: ChapterTargets): string {
  if (value === "") return value;
  if (value.startsWith("#")) return value === "#" ? value : `#${refScoped(chapter, refFragmentId(value.slice(1)))}`;
  let resolved: URL;
  try {
    resolved = new URL(value, new URL(page.url, LOCAL_ORIGIN));
  } catch {
    return value;
  }
  const local = resolved.origin === LOCAL_ORIGIN || (targets.siteOrigin !== undefined && resolved.origin === targets.siteOrigin);
  if (!local) return value;
  const target = targets.byUrl.get(refUrlKey(resolved.pathname));
  if (target !== undefined) {
    const fragment = resolved.hash.slice(1);
    return fragment === "" ? `#${target}` : `#${refScoped(target, refFragmentId(fragment))}`;
  }
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}

function referenceChapterHtml(html: string, page: Page, chapter: string, targets: ChapterTargets): string {
  const fragment = JSDOM.fragment(html);
  const root = fragment.ownerDocument.createElement("div");
  root.append(fragment);
  const tokens = (value: string): string[] => value.split(/\s+/).filter((token) => token !== "");
  for (const element of Array.from(root.querySelectorAll("[id]"))) {
    element.setAttribute("id", refScoped(chapter, element.getAttribute("id") ?? ""));
  }
  for (const name of ID_REFERENCES) {
    for (const element of Array.from(root.querySelectorAll(`[${name}]`))) {
      element.setAttribute(name, tokens(element.getAttribute(name) ?? "").map((id) => refScoped(chapter, id)).join(" "));
    }
  }
  for (const element of Array.from(root.querySelectorAll("a[href], area[href]"))) {
    if (element.closest("pre, code") !== null) continue;
    element.setAttribute("href", refRewriteAddress(element.getAttribute("href") ?? "", page, chapter, targets));
  }
  for (const element of Array.from(root.querySelectorAll("use[href^='#']"))) {
    element.setAttribute("href", refRewriteAddress(element.getAttribute("href") ?? "", page, chapter, targets));
  }
  for (const element of Array.from(root.querySelectorAll("img[src], source[src], video[src], audio[src], track[src]"))) {
    const src = element.getAttribute("src") ?? "";
    if (src === "" || src.startsWith("#")) continue;
    element.setAttribute("src", refRewriteAddress(src, page, chapter, { byUrl: new Map(), siteOrigin: targets.siteOrigin }));
  }
  const first = root.querySelector("h1");
  if (first !== null && (first.textContent ?? "").trim() === page.title.trim()) first.remove();
  for (const heading of Array.from(root.querySelectorAll("h1, h2, h3, h4, h5"))) {
    const replacement = root.ownerDocument.createElement(`h${Number(heading.tagName.slice(1)) + 1}`);
    for (const { name: attribute, value } of Array.from(heading.attributes)) replacement.setAttribute(attribute, value);
    replacement.append(...Array.from(heading.childNodes));
    heading.replaceWith(replacement);
  }
  return root.innerHTML;
}

const chapterPage = { url: "/guide/install/", title: "Install" } as unknown as Page;
const chapterTargets: ChapterTargets = {
  byUrl: new Map([
    ["/guide/install/", "c1-guide-install"],
    ["/guide/configure/", "c2-guide-configure"],
  ]),
  siteOrigin: "https://example.com",
};

const chapterCases = [
  `<h2 id="setup" aria-labelledby="setup other" for="setup  missing">Setup</h2><p id="p">Text</p>`,
  `<a id="a" href="#setup">Local</a><a href="/guide/configure/">Configure</a><a href="/guide/configure/#next">Next</a><a href="/other/">Other</a><a href="https://nodejs.org/x">External</a><a href="relative/path">Relative</a>`,
  `<pre><code><a href="/guide/configure/">no link</a></code></pre><p><code>href</code></p>`,
  `<img src="/guide/configure/img.png"><source src="https://example.com/guide/install/a.png"><video src="#poster"></video><audio src=""></audio><track src="rel.vtt">`,
  `<h1>Install</h1><h1>Other</h1><h2>Sub</h2><h3>Deep</h3><h4>D4</h4><h5>D5</h5><h6>D6</h6>`,
  `<svg><use xlink:href="#a" href="#a"></use><use href="#b"></use><use xlink:href="#a"></use></svg><a href="#a">x</a>`,
  `<svg><a xlink:href="/guide/configure/" href="/guide/configure/">svg link</a></svg>`,
  `<div id="one" aria-description="ignored"><span id="two" aria-describedby="one two" headers="one"></span></div>`,
];

test("book chapter rewriting matches the JSDOM output byte for byte", () => {
  for (const html of chapterCases) {
    assert.equal(
      chapterHtml(html, chapterPage, "c0-test", chapterTargets),
      referenceChapterHtml(html, chapterPage, "c0-test", chapterTargets),
      html,
    );
  }
});

test("icon markup keeps missing and empty classes distinct through the cache", () => {
  const options = { node: Link };
  const empty = renderToString(icon({ ...options, class: "" }));
  const missing = renderToString(icon(options));
  assert.notEqual(empty, missing);
  assert.equal(iconHtml({ ...options, class: "" }), empty);
  assert.equal(iconHtml(options), missing);
  assert.equal(iconHtml({ ...options, class: "" }), empty);
});
