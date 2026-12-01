// The outline's collapse button (#1453): markup, option, session memory, keyboard path, RTL and no-JS default.
import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToString } from "preact-render-to-string";
import type { ChromeProps, Heading, Page, Site, SourcePos } from "@velella/mizzen/contracts";
import toc, { outlineToggle, tocFold } from "../chrome/toc/index.ts";
import scrollspy, { type TocDocument, type TocElement, type TocScroller, type TocToggle } from "../chrome/toc/client.ts";
import { tocCollapsible } from "../src/options.ts";
import { readUiCss } from "./ui-css-helpers.ts";
import { siteConfig } from "./helpers/site.ts";

const pos: SourcePos = { file: "docs/a.md", line: 1, column: 1, endLine: 2, endColumn: 1 };
const headings: Heading[] = [
  { depth: 2, id: "one", text: "One", pos },
  { depth: 2, id: "two", text: "Two", pos },
];

function props(options: Record<string, unknown> = {}, lang = "en"): ChromeProps {
  const page: Page = {
    url: "/a/",
    source: pos,
    frontMatter: { title: "A" },
    title: "A",
    lang,
    dir: lang === "en" ? "ltr" : "rtl",
    headings,
    html: "",
    markdown: "",
    kind: "doc",
  };
  const site: Site = { config: siteConfig({ theme: { options } }), pages: [page], nav: {}, data: {}, collections: {} };
  return { site, page, trail: [], pager: {} };
}

test("the button names what it controls, starts hidden and open, and carries a visible label", () => {
  const out = renderToString(toc(props()) as never);
  assert.match(out, /<button type="button" class="toc-toggle" hidden aria-expanded="true" aria-controls="toc-list" data-toc-toggle>/);
  assert.match(out, /<ul id="toc-list">/, "aria-controls points at the list");
  assert.match(out, /<span class="toc-toggle-hide">Hide outline<\/span><span class="toc-toggle-show">Show outline<\/span>/);
  assert.match(renderToString(toc(props({}, "fa")) as never), /پنهان کردن فهرست/);
});

test("theme.options.toc.collapsible: false renders today's outline, and a non-boolean stops the build", () => {
  assert.equal(tocCollapsible(undefined), true);
  assert.equal(tocCollapsible({ toc: { collapsible: false } }), false);
  assert.throws(() => tocCollapsible({ toc: { collapsible: "no" } }), /theme\.options\.toc\.collapsible/);
  const out = renderToString(toc(props({ toc: { collapsible: false } })) as never);
  assert.doesNotMatch(out, /toc-toggle|data-toc-toggle/);
});

test("the narrow-page fold has no collapse button", () => {
  assert.doesNotMatch(renderToString(tocFold(props()) as never), /toc-toggle/);
});

test("the stylesheet shows the label for the state, mirrors the arrow in RTL, and hides the list when collapsed", () => {
  const css = readUiCss();
  assert.match(css, /\.toc-toggle\[aria-expanded="true"\] \.toc-toggle-show/);
  assert.match(css, /\.toc-toggle\[aria-expanded="false"\] \.toc-toggle-hide/);
  assert.match(css, /\.toc-toggle:dir\(rtl\) \.toc-toggle-icon/);
  assert.match(css, /\.toc\[data-collapsed\] :is\(h2, ul\)\s*\{\s*display: none/);
  // Logical properties only: the rail sits on the inline end in both directions.
  const block = css.slice(css.indexOf(".toc-head {"), css.indexOf(".toc[data-toc-branch]"));
  assert.doesNotMatch(block, /\b(?:left|right|margin-left|margin-right|padding-left|padding-right)\s*:/);
});

class Panel implements TocScroller {
  attrs = new Map<string, string>();
  scrollTop = 0;
  getBoundingClientRect() {
    return { top: 0, bottom: 0, height: 0 };
  }
  contains() {
    return false;
  }
  scrollTo() {}
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
  }
  removeAttribute(name: string) {
    this.attrs.delete(name);
  }
}

class Button implements TocToggle {
  hidden = true;
  attrs = new Map<string, string>([["aria-expanded", "true"]]);
  listeners = new Set<() => void>();
  constructor(kind = "") {
    this.attrs.set("data-toc-toggle", kind);
  }
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
  }
  addEventListener(_type: "click", listener: () => void) {
    this.listeners.add(listener);
  }
  removeEventListener(_type: "click", listener: () => void) {
    this.listeners.delete(listener);
  }
  /** A real button turns Enter and Space into a click, so the keyboard path is this one. */
  click() {
    for (const listener of [...this.listeners]) listener();
  }
}

function page(buttons: Button | Button[] | null, panel: Panel | null) {
  const list = buttons === null ? [] : Array.isArray(buttons) ? buttons : [buttons];
  const document = {
    querySelectorAll: (selector: string) => (selector === "[data-toc-toggle]" ? list : []) as unknown as TocElement[],
    querySelector: (_selector: string) => panel as unknown as TocScroller | null,
    getElementById: () => null,
  } satisfies TocDocument;
  return document;
}

function memory(initial?: string) {
  const store = new Map<string, string>(initial === undefined ? [] : [["lateen:toc-collapsed", initial]]);
  return {
    store,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  };
}

test("the island reveals the button, toggles aria-expanded with the panel, and remembers the choice", () => {
  const button = new Button();
  const panel = new Panel();
  const storage = memory();
  const stop = scrollspy({ document: page(button, panel), sessionStorage: storage });

  assert.equal(button.hidden, false);
  assert.equal(button.attrs.get("aria-expanded"), "true");
  assert.equal(panel.getAttribute("data-collapsed"), null);

  button.click();
  assert.equal(button.attrs.get("aria-expanded"), "false");
  assert.equal(panel.getAttribute("data-collapsed"), "");
  assert.equal(storage.store.get("lateen:toc-collapsed"), "1");

  button.click();
  assert.equal(button.attrs.get("aria-expanded"), "true");
  assert.equal(panel.getAttribute("data-collapsed"), null);
  assert.equal(storage.store.get("lateen:toc-collapsed"), "0");

  stop();
  assert.equal(button.listeners.size, 0, "stopping removes the listener");
});

test("a collapsed choice from earlier in the session is restored on the next page", () => {
  const button = new Button();
  const panel = new Panel();
  scrollspy({ document: page(button, panel), sessionStorage: memory("1") });
  assert.equal(panel.getAttribute("data-collapsed"), "");
  assert.equal(button.attrs.get("aria-expanded"), "false");
});

test("blocked storage leaves the outline open and the button working", () => {
  const button = new Button();
  const panel = new Panel();
  const blocked = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  scrollspy({ document: page(button, panel), sessionStorage: blocked });
  assert.equal(panel.getAttribute("data-collapsed"), null);
  button.click();
  assert.equal(panel.getAttribute("data-collapsed"), "");
});

test("without a button (option off) or without scripting support the outline is untouched", () => {
  const panel = new Panel();
  scrollspy({ document: page(null, panel), sessionStorage: memory("1") });
  assert.equal(panel.getAttribute("data-collapsed"), null);
  assert.equal(typeof scrollspy({}), "function");
});

test("the Page tools row is the same control: markup, narrow-page hiding, and one state for both buttons", () => {
  const out = renderToString(outlineToggle(props()) as never);
  assert.match(out, /<button type="button" class="page-tools-outline" hidden aria-expanded="true" aria-controls="toc-list" data-toc-toggle="tools">/);
  assert.match(out, /Hide outline<\/span><span class="toc-toggle-show">Show outline/);
  assert.equal(outlineToggle(props({ toc: { collapsible: false } })), null);
  const css = readUiCss();
  assert.match(css, /\.toc\[data-toc-tools\]:not\(\[data-collapsed\]\) \.toc-toggle\s*\{\s*display: none/);

  const own = new Button();
  const row = new Button("tools");
  const panel = new Panel();
  scrollspy({ document: page([own, row], panel), sessionStorage: memory() });
  assert.equal(panel.getAttribute("data-toc-tools"), "", "the outline's own button yields to the row");
  assert.equal(row.hidden, false);
  row.click();
  assert.equal(panel.getAttribute("data-collapsed"), "");
  assert.equal(own.attrs.get("aria-expanded"), "false");
  assert.equal(row.attrs.get("aria-expanded"), "false");
  own.click();
  assert.equal(panel.getAttribute("data-collapsed"), null);
  assert.equal(row.attrs.get("aria-expanded"), "true");
});
