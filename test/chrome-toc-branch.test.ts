// Deep outlines (#1455): when the outline lists level 4, only the branch being read stays open.
import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToString } from "preact-render-to-string";
import type { ChromeProps, Heading, Page, Site, SourcePos } from "@velella/mizzen/contracts";
import toc from "../chrome/toc/index.ts";
import scrollspy, { type TocDocument, type TocElement, type TocScroller } from "../chrome/toc/client.ts";
import { readUiCss } from "./ui-css-helpers.ts";
import { siteConfig } from "./helpers/site.ts";

const pos: SourcePos = { file: "docs/a.md", line: 1, column: 1, endLine: 2, endColumn: 1 };
const h = (depth: Heading["depth"], id: string): Heading => ({ depth, id, text: id, pos });

function props(headings: Heading[], toc?: Page["toc"]): ChromeProps {
  const page: Page = {
    url: "/a/",
    source: pos,
    frontMatter: { title: "A" },
    title: "A",
    lang: "en",
    dir: "ltr",
    headings,
    html: "",
    markdown: "",
    kind: "doc",
    ...(toc === undefined ? {} : { toc }),
  };
  const site: Site = { config: siteConfig(), pages: [page], nav: {}, data: {}, collections: {} };
  return { site, page, trail: [], pager: {} };
}

const four = [h(2, "a"), h(3, "a1"), h(4, "a1x"), h(2, "b"), h(3, "b1"), h(4, "b1x")];

test("the outline marks itself deep only when it lists level 4", () => {
  assert.match(renderToString(toc(props(four, { min: 2, max: 4 })) as never), /<nav class="toc"[^>]* data-toc-deep/);
  assert.doesNotMatch(renderToString(toc(props(four)) as never), /data-toc-deep/);
  assert.doesNotMatch(renderToString(toc(props(four, { min: 2, max: 3 })) as never), /data-toc-deep/);
});

test("the stylesheet opens the current branch from aria-current and never animates the change", () => {
  const css = readUiCss();
  assert.match(css, /\.toc\[data-toc-branch\] li > ul\s*\{\s*display: none/);
  assert.match(css, /\.toc\[data-toc-branch\] li:is\(:focus-within, :has\(a\[aria-current="true"\]\)\) > ul\s*\{\s*display: grid/);
  const rules = css.slice(css.indexOf(".toc[data-toc-branch]"), css.indexOf(".toc-fold {"));
  assert.doesNotMatch(rules, /transition|animation/);
});

class Panel implements TocScroller {
  attrs = new Map<string, string>();
  scrollTop = 0;
  constructor(deep: boolean) {
    if (deep) this.attrs.set("data-toc-deep", "");
  }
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

function run(panel: Panel) {
  const link: TocElement = {
    id: "l",
    getAttribute: (name) => (name === "href" ? "#a" : null),
    setAttribute() {},
    removeAttribute() {},
    getBoundingClientRect: () => ({ top: 0, bottom: 0, height: 0 }),
  };
  const heading: TocElement = { ...link, id: "a", getAttribute: () => null };
  const document = {
    querySelectorAll: (selector: string): TocElement[] => (selector === "[data-toc-toggle]" ? [] : [link]),
    querySelector: (selector: string) => (selector === ".toc" ? panel : null),
    getElementById: () => heading,
  } satisfies TocDocument;
  class Observer {
    observe() {}
    disconnect() {}
  }
  return scrollspy({ document, IntersectionObserver: Observer as never, matchMedia: () => ({ matches: true }) });
}

test("the island switches branch mode on for a deep outline and leaves a shallow one fully open", () => {
  const deep = new Panel(true);
  run(deep);
  assert.equal(deep.getAttribute("data-toc-branch"), "");

  const shallow = new Panel(false);
  run(shallow);
  assert.equal(shallow.getAttribute("data-toc-branch"), null);
});

test("without the island every level is open: branch mode is never in the server markup", () => {
  assert.doesNotMatch(renderToString(toc(props(four, { min: 2, max: 4 })) as never), /data-toc-branch/);
});
