import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { loadMatrix } from "../../scripts/test-visual.ts";
import { CURRENT, captureEntries, captureIndex, captureVersion, isVersion, shotsIn, themeFolder } from "../../scripts/visual-capture.ts";

const matrix = loadMatrix();

let hasChromium = true;
try {
  await (await chromium.launch()).close();
} catch {
  hasChromium = false;
}
const skip = hasChromium ? false : "Chromium is not installed (npx playwright install chromium)";

test("a version is a release number or the checkout, never a range, a tag or a path", () => {
  for (const good of ["0.2.5", "1.0.0", "0.3.0-rc.1", CURRENT]) assert.ok(isVersion(good), good);
  for (const bad of ["latest", "^0.2.5", "0.2", "../0.2.5", "0.2.5 && rm", "https://example.com/a.tgz", ""]) assert.ok(!isVersion(bad), bad);
  assert.throws(() => themeFolder("latest", tmpdir()), /not a release number/);
});

test("the capture shoots the default-look cases of the matrix, and only those", () => {
  const entries = captureEntries(matrix);
  assert.ok(entries.length > 0);
  assert.ok(entries.every((entry) => entry.fixture === "default"));
  assert.equal(new Set(entries.map((entry) => entry.case)).size, entries.length);
  assert.deepEqual(
    captureEntries(matrix, "default-record-light").map((entry) => entry.case),
    ["default-record-light-mobile", "default-record-light-tablet", "default-record-light-desktop"],
  );
});

test("the index names every case with its theme, width, language and file", () => {
  const entries = captureEntries(matrix, "default-home-fa-dark");
  const index = captureIndex("0.2.5", entries, "2026-11-30T00:00:00.000Z");
  assert.equal(index.version, "0.2.5");
  assert.equal(index.cases.length, 3);
  assert.deepEqual(index.cases[0], {
    case: "default-home-fa-dark-mobile",
    name: "default-home-fa",
    path: "/fa/",
    theme: "dark",
    width: "mobile",
    lang: "fa",
    dir: "rtl",
    file: "default-home-fa-dark-mobile.png",
  });
});

test("the checkout is captured into a folder with one shot per case and an index", { skip }, async () => {
  const out = mkdtempSync(join(tmpdir(), "lateen-capture-test-"));
  try {
    const index = await captureVersion({ version: CURRENT, out, only: "default-quickstart-light-mobile" });
    assert.deepEqual(shotsIn(out), ["default-quickstart-light-mobile.png"]);
    assert.ok(existsSync(join(out, "index.json")));
    assert.deepEqual(JSON.parse(readFileSync(join(out, "index.json"), "utf8")), index);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("unknownLayoutFiles names the pages an older theme has no layout for, and nothing else", async () => {
  const { unknownLayoutFiles } = await import("./fixtures/build.ts");
  const output = [
    'book.md:11:1  render.unknown-layout  Page /default-look/book/ names the layout "book", which the theme does not have.',
    "  help: Use a layout from the theme's layouts/ folder.",
    'book.md:12:1  render.unknown-layout  Page /default-look/book/ names the layout "book", which the theme does not have.',
    '_data/record-table.json:2:3  render.unknown-layout  Page /default-look/ar/books/a/ names the layout "record", which the theme does not have.',
    'gallery.md:66:1  render.unknown-component  Unknown component "bleed".',
  ].join("\n");
  assert.deepEqual(unknownLayoutFiles(output), ["book.md"]);
  assert.deepEqual(unknownLayoutFiles("nothing to report"), []);
});
