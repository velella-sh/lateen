// Plain content images keep the first image eager for LCP and lazy-load later images, with async
// decoding, while an authored loading/decoding value stays untouched. The built-page case proves the
// attributes reach the HTML a consumer site publishes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { articleHtml } from "../src/article-html.ts";
import { build } from "./integration-helpers.ts";

test("the first content image stays eager and later images load lazily with async decoding", () => {
  const source = '<p><img src="/first.png" alt="First" width="640" height="360"></p><p><img src="/later.png" alt="Later"></p>';
  const html = articleHtml(source);
  assert.match(html, /<img src="\/first\.png" alt="First" width="640" height="360" loading="eager" decoding="async">/);
  assert.match(html, /<img src="\/later\.png" alt="Later" loading="lazy" decoding="async">/);
});

test("authored loading and decoding values are preserved", () => {
  const source = '<p><img src="/hero.png" alt="Hero" loading="eager" decoding="sync"></p><p><img src="/next.png" alt="Next" loading="lazy"></p>';
  const html = articleHtml(source);
  assert.match(html, /<img src="\/hero\.png" alt="Hero" loading="eager" decoding="sync">/);
  assert.match(html, /<img src="\/next\.png" alt="Next" loading="lazy" decoding="async">/);
});

test("a later page segment can turn off the eager first image", () => {
  const html = articleHtml('<p><img src="/lead.png" alt="Lead"></p>', "en", undefined, { eagerFirst: false });
  assert.match(html, /loading="lazy"/);
  assert.doesNotMatch(html, /loading="eager"/);
});

test("a self-closing image gets the delivery attributes too", () => {
  const html = articleHtml('<p><img src="/hero.png" alt="Hero"/></p>');
  assert.match(html, /loading="eager"/);
  assert.match(html, /decoding="async"/);
});

test("a built Markdown page publishes the image delivery attributes", () => {
  const site = build("integration", process.env, {
    "images.md": '---\ntitle: Images\nlayout: doc\npermalink: /images/\n---\n\n![One](/one.png)\n\n![Two](/two.png)\n',
  });
  const page = site.html("/images/");
  assert.match(page, /<img src="\/one\.png" alt="One" loading="eager" decoding="async">/);
  assert.match(page, /<img src="\/two\.png" alt="Two" loading="lazy" decoding="async">/);
});

test("a tutorial only marks the document's first image eager, not each step's first image", () => {
  const site = build("integration", process.env, {
    "tutorial-images.md": [
      "---",
      "title: Images Tutorial",
      "layout: tutorial",
      "permalink: /tutorial-images/",
      "steps:",
      "  - { title: First, id: first }",
      "  - { title: Second, id: second }",
      "  - { title: Third, id: third }",
      "---",
      "",
      "## First",
      "",
      "<!-- <img src=\"/old.png\" alt=\"Old\"> -->",
      "",
      "## Second",
      "",
      "![One](/one.png)",
      "",
      "## Third",
      "",
      "![Two](/two.png)",
      "",
    ].join("\n"),
  });
  const page = site.html("/tutorial-images/");
  assert.match(page, /<img src="\/one\.png" alt="One" loading="eager" decoding="async">/);
  assert.match(page, /<img src="\/two\.png" alt="Two" loading="lazy" decoding="async">/);
});

test("a book only marks the first chapter image eager", () => {
  const site = build("book-site", process.env, {
    "guide/index.md": "---\ntitle: Overview\n---\n\n![Cover](/cover.png)\n",
    "guide/install.md": "---\ntitle: Install\n---\n\n![Step](/step.png)\n",
  });
  const page = site.html("/book/");
  assert.match(page, /<img src="\/cover\.png" alt="Cover" loading="eager" decoding="async">/);
  assert.match(page, /<img src="\/step\.png" alt="Step" loading="lazy" decoding="async">/);
});
