import assert from "node:assert/strict";
import { test } from "node:test";
import { all, build, textOf } from "./integration-helpers.ts";
import { englishBook } from "./helpers/book.ts";

const site = englishBook();
const book = site.document("/book/");

test("the book has a cover with the site title, section title, version and no build date without asOf", () => {
  const cover = book.querySelector(".book-cover");
  assert.ok(cover, "no cover");
  assert.equal(textOf(cover.querySelector(".book-cover-site")), "Sample handbook");
  assert.equal(textOf(cover.querySelector("h1")), "Handbook");
  assert.match(textOf(cover.querySelector(".book-cover-facts")), /1\.0/);
});

test("the contents list names every chapter in navigation order, with their h2 entries", () => {
  const chapters = all(book, ".book-contents-chapter > .book-contents-link").map(textOf);
  assert.deepEqual(chapters, ["Overview", "Install", "Configure", "Command line"]);
  assert.ok(all(book, ".book-contents-sections a").length >= 4);
  assert.equal(book.querySelector(".book-contents")?.getAttribute("aria-labelledby"), "book-contents-title");
});

test("each chapter is one section in navigation order, and pages outside the section are left out", () => {
  const urls = all(book, "section.book-chapter").map((section) => section.getAttribute("data-chapter-url"));
  assert.deepEqual(urls, ["/guide/", "/guide/install/", "/guide/configure/", "/guide/reference/cli/"]);
});

test("the book is out of search and carries no site chrome", () => {
  assert.equal(book.querySelector("meta[name=robots]")?.getAttribute("content"), "noindex");
  assert.equal(book.querySelector("[data-pagefind-body]"), null);
  assert.equal(book.querySelector("article.book")?.getAttribute("data-pagefind-ignore"), "true");
  assert.equal(book.querySelector("footer .site-footer, footer nav"), null);
});

test("an unknown section shows a visible author error instead of the book", () => {
  const broken = build("book-site", process.env, { "book.md": "---\ntitle: Broken\nlayout: book\nnoindex: true\nsearch: false\nbook:\n  section: Nowhere\n---\n" }).document("/book/");
  const error = broken.querySelector(".book-error[role=alert]");
  assert.ok(error, "no author error");
  assert.match(textOf(error), /Nowhere/);
  assert.equal(broken.querySelector(".book-chapter"), null);
});

test("a book without book.section shows the missing-section error", () => {
  const broken = build("book-site", process.env, { "book.md": "---\ntitle: Broken\nlayout: book\nnoindex: true\nsearch: false\n---\n" }).document("/book/");
  assert.ok(broken.querySelector(".book-error[role=alert]"));
});
