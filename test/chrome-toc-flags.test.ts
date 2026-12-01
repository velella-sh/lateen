// The author's outline flags (#1454): the side outline and the narrow-page fold list the same headings,
// and a page without flags keeps the h2 and h3 rule.
import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToString } from "preact-render-to-string";
import type { ChromeProps, Heading, Page, Site, SourcePos } from "@velella/mizzen/contracts";
import toc, { tocFold } from "../chrome/toc/index.ts";
import { siteConfig } from "./helpers/site.ts";

const pos: SourcePos = { file: "docs/a.md", line: 1, column: 1, endLine: 2, endColumn: 1 };
const h = (depth: Heading["depth"], id: string, extra: Partial<Heading> = {}): Heading => ({
  depth,
  id,
  text: id.toUpperCase(),
  pos,
  ...extra,
});

function props(headings: Heading[], extra: Partial<Page> = {}): ChromeProps {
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
    ...extra,
  };
  const site: Site = { config: siteConfig(), pages: [page], nav: {}, data: {}, collections: {} };
  return { site, page, trail: [], pager: {} };
}

const hrefs = (out: string): string[] => [...out.matchAll(/href="#([^"]+)"/g)].map((match) => match[1] ?? "");
const side = (p: ChromeProps) => hrefs(renderToString(toc(p) as never));
const fold = (p: ChromeProps) => hrefs(renderToString(tocFold(p) as never));

const fixture = [
  h(1, "title"),
  h(2, "a"),
  h(3, "a1"),
  h(3, "hidden", { toc: false }),
  h(4, "a1x"),
  h(2, "b"),
  h(3, "b1"),
  h(4, "b1x"),
  h(2, "c"),
];

test("excluded headings and a level range give equal side and fold lists", () => {
  const p = props(fixture, { toc: { min: 2, max: 4 } });
  assert.deepEqual(side(p), ["a", "a1", "a1x", "b", "b1", "b1x", "c"]);
  assert.deepEqual(fold(p), side(p));
});

test("a narrower range drops the deeper levels from both lists", () => {
  const p = props(fixture, { toc: { min: 3, max: 3 } });
  assert.deepEqual(side(p), ["a1", "b1"]);
  assert.deepEqual(fold(p), side(p));
});

test("a page whose toc is false lists nothing in either place", () => {
  const p = props(fixture, { toc: false });
  assert.deepEqual(side(p), []);
  assert.deepEqual(fold(p), []);
});

test("a page without flags keeps the h2 and h3 rule", () => {
  const p = props(fixture);
  assert.deepEqual(side(p), ["a", "a1", "b", "b1", "c"]);
  assert.deepEqual(fold(p), side(p));
  assert.doesNotMatch(renderToString(toc(p) as never), /data-toc-deep/);
});

test("an excluded heading keeps its anchor in the article, so its URL stays stable", () => {
  // The outline never rewrites ids: an excluded heading is only left out of the list.
  const p = props(fixture, { html: '<h3 id="hidden">HIDDEN</h3>' });
  assert.doesNotMatch(renderToString(toc(p) as never), /#hidden/);
  assert.match(p.page.html, /id="hidden"/);
});
