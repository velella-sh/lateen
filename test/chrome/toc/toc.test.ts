import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Fragment } from "preact";
import type { ChromeProps, Heading, Page, Pager, Site, SourcePos, Trail } from "@velella/mizzen/contracts";
import toc, { tocFold } from "../../../chrome/toc/index.ts";
import { siteConfig } from "../../helpers/site.ts";

const pos: SourcePos = { file: "docs/guide/install.md", line: 3, column: 1, endLine: 9, endColumn: 1 };

const config = siteConfig({ base: "/example" });

const trail: Trail = [];
const pager: Pager = {};

function pageWith(headings: Heading[], lang = "en"): Page {
  return {
    url: "/example/guide/install/",
    source: pos,
    frontMatter: { title: "Install" },
    title: "Install",
    lang,
    dir: lang === "en" ? "ltr" : "rtl",
    headings,
    html: "",
    markdown: "",
    kind: "doc",
  };
}

function props(headings: Heading[], lang = "en"): ChromeProps {
  const page = pageWith(headings, lang);
  const site: Site = { config, pages: [page], nav: {}, data: {}, collections: {} };
  return { site, page, trail, pager };
}

type VNode = { type: unknown; props: { children?: unknown; [key: string]: unknown } };

function isVNode(node: unknown): node is VNode {
  return typeof node === "object" && node !== null && "type" in node && "props" in node;
}

/** Minimal Preact vnode → HTML string for assertions (no render-to-string dependency). */
function html(node: unknown): string {
  if (node == null || node === false || node === true) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(html).join("");
  if (!isVNode(node)) return "";
  if (node.type === Fragment) return html(node.props.children);
  if (typeof node.type === "function") return html((node.type as (p: object) => unknown)(node.props));
  const tag = node.type as string;
  const { children, ...rest } = node.props;
  const attrs = Object.entries(rest)
    .filter(([, value]) => value != null && value !== false)
    .map(([key, value]) => (value === true ? ` ${key}` : ` ${key}="${String(value)}"`))
    .join("");
  return `<${tag}${attrs}>${html(children)}</${tag}>`;
}

function heading(depth: Heading["depth"], id: string, text: string): Heading {
  return { depth, id, text, pos };
}

const names = JSON.parse(readFileSync(new URL("../../../tokens/names.json", import.meta.url), "utf8")) as Record<
  string,
  Record<string, unknown>
>;
const tokenNames = new Set(
  Object.entries(names).flatMap(([group, entries]) => Object.keys(entries).map((name) => `${group}-${name}`)),
);

test("hidden when the page has fewer than two h2/h3 headings", () => {
  assert.equal(toc(props([])), null);
  assert.equal(toc(props([heading(2, "one", "One")])), null);
  assert.equal(toc(props([heading(1, "title", "Title"), heading(2, "one", "One")])), null);
});

test("preserves the h2 and h3 hierarchy in the landmark and fold", () => {
  const page = props([
    heading(1, "title", "Title"),
    heading(2, "pick", "Pick a mode"),
    heading(3, "gem", "Gem"),
    heading(2, "build", "Build"),
    heading(4, "deep", "Deep"),
  ]);
  const out = html(toc(page));
  const fold = html(tocFold(page));

  assert.match(out, /<nav class="toc" aria-labelledby="toc-title"><div class="toc-head"><h2 id="toc-title">On this page<\/h2>/);
  assert.doesNotMatch(out, /toc-fold/);
  assert.match(fold, /<details class="toc-fold">/);
  assert.match(
    fold,
    /<summary><span class="toc-fold-title">On this page<\/span><span class="toc-fold-current" data-toc-current=""><\/span><\/summary>/,
    "the closed fold shows its title and an empty slot for the section in view",
  );
  assert.doesNotMatch(out + fold, /#title|#deep/);
  assert.match(
    out,
    /<nav[\s\S]*<ul id="toc-list"><li><a href="#pick">Pick a mode<\/a><ul><li><a href="#gem">Gem<\/a><\/li><\/ul><\/li><li><a href="#build">Build<\/a><\/li><\/ul>/,
  );
  assert.match(
    fold,
    /<details[\s\S]*<ul><li><a href="#pick">Pick a mode<\/a><ul><li><a href="#gem">Gem<\/a><\/li><\/ul><\/li><li><a href="#build">Build<\/a><\/li><\/ul>/,
  );
});

test("the label names the navigation landmark from its own heading", () => {
  const out = html(toc(props([heading(2, "pick", "Pick a mode"), heading(2, "build", "Build")])));
  const labelId = /aria-labelledby="([^"]+)"/.exec(out)?.[1];
  assert.ok(labelId, "the landmark is labelled");
  assert.match(out, new RegExp(`<h2 id="${labelId}">On this page</h2>`));
});

test("the label follows the page language", () => {
  const headings = [heading(2, "pick", "Pick a mode"), heading(2, "build", "Build")];
  assert.match(html(toc(props(headings, "fa"))), /<h2 id="toc-title">در این صفحه<\/h2>/);
  assert.match(html(toc(props(headings, "ar"))), /<h2 id="toc-title">في هذه الصفحة<\/h2>/);
});


test("honours {.no-toc} headings and a page-level range or opt-out", () => {
  const headings: Heading[] = [
    { depth: 2, id: "a", text: "A", pos },
    { depth: 2, id: "skip", text: "Skip", toc: false, pos },
    { depth: 3, id: "b", text: "B", pos },
    { depth: 4, id: "c", text: "C", pos },
  ];
  const render = (page: Page) => {
    const site: Site = { config, pages: [page], nav: {}, data: {}, collections: {} };
    return String(JSON.stringify(toc({ site, page, trail, pager })));
  };
  const base = pageWith(headings);
  assert.doesNotMatch(render(base), /#skip|#c"/);
  assert.match(render({ ...base, toc: { min: 2, max: 4 } }), /#c/);
  assert.equal(toc({ site: { config, pages: [base], nav: {}, data: {}, collections: {} }, page: { ...base, toc: false }, trail, pager }), null);
});
