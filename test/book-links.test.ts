import assert from "node:assert/strict";
import { test } from "node:test";
import { attrs } from "./integration-helpers.ts";
import { englishBook, persianBook } from "./helpers/book.ts";

for (const [name, site] of [["English", englishBook()], ["Persian", persianBook()]] as const) {
  const book = site.document("/book/");

  test(`${name} book: every id is unique across the document`, () => {
    const ids = attrs(book, "[id]", "id");
    assert.equal(new Set(ids).size, ids.length, `duplicate ids: ${ids.filter((id, i) => ids.indexOf(id) !== i).join(", ")}`);
  });

  test(`${name} book: repeated heading names get a distinct id per chapter`, () => {
    const counts = new Map<string, number>();
    for (const id of attrs(book, "[id]", "id")) {
      const suffix = id.split("--")[1];
      if (suffix !== undefined) counts.set(suffix, (counts.get(suffix) ?? 0) + 1);
    }
    assert.ok([...counts.values()].some((count) => count >= 2), "expected a repeated heading in more than one chapter");
  });

  test(`${name} book: no internal link leaves the book`, () => {
    const ids = new Set(attrs(book, "[id]", "id"));
    for (const href of attrs(book, "main a[href]", "href")) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("/")) continue;
      assert.ok(href.startsWith("#"), `unexpected relative link ${href}`);
      assert.ok(ids.has(decodeURIComponent(href.slice(1))), `link ${href} has no target in the book`);
    }
    const pages = ["/guide/", "/guide/install/", "/guide/configure/", "/guide/reference/cli/"];
    for (const href of attrs(book, ".book-chapter-body a[href]", "href")) {
      assert.ok(!pages.some((page) => href === page || href.startsWith(`${page}#`)), `${href} still points at a page of the book`);
    }
  });
}

test("a link to a page of the book becomes an anchor, with or without a fragment", () => {
  const hrefs = attrs(englishBook().document("/book/"), ".book-chapter-body a[href]", "href");
  assert.ok(hrefs.includes("#c2-guide-install"));
  assert.ok(hrefs.includes("#c3-guide-configure--next-steps"));
});

test("a link to a page outside the book and an external link stay absolute", () => {
  const hrefs = attrs(englishBook().document("/book/"), ".book-chapter-body a[href]", "href");
  assert.ok(hrefs.includes("/other/"));
  assert.ok(hrefs.some((href) => /^https:/.test(href) && new URL(href).host === "nodejs.org"));
});

test("a link-looking string inside a code block is left as written", () => {
  const code = englishBook().document("/book/").querySelector("#c2-guide-install pre")?.textContent ?? "";
  assert.match(code, /\/guide\/configure\//);
});
