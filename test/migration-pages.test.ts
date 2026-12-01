// The "coming from" pages are generated from the data, never written by hand.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { load, pages, renderPage } from "../scripts/migration-pages.ts";

const data = load();

test("each page on disk is exactly what the data renders", () => {
  for (const page of pages) {
    assert.equal(readFileSync(new URL(`../${page.file}`, import.meta.url), "utf8"), renderPage(data, page.from), page.file);
  }
});

test("every row with a Lateen equivalent shows a live example or links to one", () => {
  for (const page of pages) {
    const text = renderPage(data, page.from);
    for (const row of data.rows.filter((entry) => entry.from === page.from && entry.lateen !== undefined)) {
      assert.ok(text.includes(`### ${row.name}`), row.id);
      if (row.example !== undefined) {
        // The syntax appears once in a code fence and once unfenced, so the engine renders it.
        assert.ok(text.split(row.example).length >= 3, `${row.id} is not rendered`);
      } else assert.ok(text.includes(`](${row.see ?? row.lateen!.page})`), row.id);
    }
  }
});

test("not-planned rows and their reasons are in the page", () => {
  const text = renderPage(data, "nextra");
  assert.match(text, /## Not planned/);
  assert.match(text, /Playground/);
});

test("a competitor's status is stated with its read date", () => {
  assert.match(renderPage(data, "material"), /2027-05-05 \(read 2026-11-26/);
  assert.match(renderPage(data, "material"), /read from \[its component list\]\([^)]+\) on 2026-12-01/);
});
