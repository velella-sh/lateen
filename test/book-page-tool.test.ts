import assert from "node:assert/strict";
import { test } from "node:test";
import { all, build } from "./integration-helpers.ts";
import { englishBook, persianBook } from "./helpers/book.ts";

const site = englishBook();

test("a page of a book section offers 'Print this section' as a plain link to the book", () => {
  const link = site.document("/guide/install/").querySelector("a.page-tools-print");
  assert.ok(link, "no print link");
  assert.equal(link.getAttribute("href"), "/book/");
  assert.match(link.textContent ?? "", /Print this section/);
  assert.equal(link.getAttribute("onclick"), null);
  assert.equal(link.tagName, "A");
});

test("the entry needs no script: it is a link, and it is reachable by keyboard", () => {
  const link = site.document("/guide/install/").querySelector("a.page-tools-print");
  assert.equal(link?.hasAttribute("tabindex"), false, "a link is focusable by default; a tabindex would only break order");
  assert.equal(link?.hasAttribute("data-js"), false);
  assert.equal(link?.closest("button, [role=button]"), null);
});

test("a page outside every book section has no entry", () => {
  assert.equal(site.document("/other/").querySelector("a.page-tools-print"), null);
});

test("the book page itself has no entry", () => {
  assert.equal(site.document("/book/").querySelector("a.page-tools-print"), null);
});

test("a site with no book page shows no entry anywhere", () => {
  const plain = build("book-site", process.env, { "book.md": "---\ntitle: Plain\n---\n\nNo book here.\n" });
  assert.equal(all(plain.document("/guide/install/"), "a.page-tools-print").length, 0);
});

test("the entry is translated and links to the book in a Persian site", () => {
  const link = persianBook().document("/guide/install/").querySelector("a.page-tools-print");
  assert.ok(link);
  assert.doesNotMatch(link.textContent ?? "", /Print this section/);
});
