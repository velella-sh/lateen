import assert from "node:assert/strict";
import { test } from "node:test";
import { captureEntries, captureIndex } from "../../scripts/visual-capture.ts";
import { loadMatrix } from "../../scripts/test-visual.ts";
import { CARD_CASE, CARD_TEMPLATE, DEFAULT_VIEW, cardTemplate, allViews, galleryPages, galleryRows, labelOf, pageFor, pathOf, slugOf } from "../../scripts/visual-gallery.ts";

const matrix = loadMatrix();
const after = captureIndex("current", captureEntries(matrix), "2026-11-30T10:00:00.000Z");
// The older release did not know the blog layout, so it has no shot of it.
const before = captureIndex("0.2.5", captureEntries(matrix).filter((entry) => entry.name !== "default-blog"), "2026-11-29T10:00:00.000Z");
const meta = { before, after, commit: "0123456789abcdef" };

test("every combination of theme, width and direction has one page, and the default one is the landing page", () => {
  const views = allViews();
  assert.equal(views.length, 12);
  assert.equal(new Set(views.map(pathOf)).size, 12);
  assert.equal(pathOf(DEFAULT_VIEW), "/redesign/");
  assert.equal(slugOf({ theme: "dark", width: "mobile", dir: "rtl" }), "dark-mobile-rtl");
  const files = galleryPages(meta).map(([file]) => file);
  assert.ok(files.includes("redesign.md"));
  assert.ok(files.includes("redesign/dark-mobile-rtl.md"));
  assert.equal(new Set(files).size, 12);
});

test("a row pairs the two shots of a layout, and says when the old release has none", () => {
  const rows = galleryRows(before, after, DEFAULT_VIEW);
  const home = rows.find((row) => row.name === "default-home");
  assert.equal(home?.before, "default-home-light-desktop.webp");
  assert.equal(home?.after, "default-home-light-desktop.webp");
  const blog = rows.find((row) => row.name === "default-blog");
  assert.equal(blog?.before, undefined);
  assert.equal(blog?.after, "default-blog-light-desktop.webp");
  assert.equal(labelOf("default-list-paged"), "list paged");
});

test("the right-to-left view holds only the Persian cases", () => {
  const rows = galleryRows(before, after, { theme: "dark", width: "tablet", dir: "rtl" });
  assert.ok(rows.length > 0);
  assert.ok(rows.every((row) => row.name.endsWith("-fa")));
});

test("a page shows the commit and the capture date, links the other views, and names no product", () => {
  const page = pageFor(meta, DEFAULT_VIEW);
  assert.match(page, /permalink: \/redesign\//);
  assert.match(page, /`0123456`/);
  assert.match(page, /2026-11-30/);
  assert.match(page, /\*\*light\*\* · \[dark\]\(\/redesign\/dark-desktop-ltr\/\)/);
  assert.match(page, /\[mobile\]\(\/redesign\/light-mobile-ltr\/\)/);
  assert.match(page, /!\[home, 0\.2\.5\]\(img\/before\/default-home-light-desktop\.webp\)/);
  assert.match(page, /Not in this release/);
  const inner = pageFor(meta, { theme: "dark", width: "mobile", dir: "ltr" });
  assert.match(inner, /\(\.\.\/img\/after\//);
});

test("every gallery page asks for the share card, and the card shows the pair under the page title", () => {
  for (const [, markdown] of galleryPages(meta)) assert.match(markdown, new RegExp(`^social: ${CARD_TEMPLATE}$`, "m"));
  assert.ok(captureEntries(matrix).some((entry) => entry.case === CARD_CASE), "the card's pair is a real case");
  const svg = cardTemplate("QUJD", "REVG", "0.2.5", "0123456");
  assert.match(svg, /width="1200" height="630"/);
  assert.match(svg, /<text data-slot="title"/);
  assert.equal(svg.match(/href="data:image\/png;base64,/g)?.length, 2);
  assert.doesNotMatch(svg, /<script|http:\/\/(?!www\.w3\.org)/);
});
