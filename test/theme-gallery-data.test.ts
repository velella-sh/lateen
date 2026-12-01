// The gallery data is the contract between the fixture, the build, the images and the page: every preset and
// layout yields a cell with a stable address, every snippet is a valid option set, and the committed files match.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fixtureDir, galleryPresets, loadManifest, root } from "../scripts/build-theme-gallery.ts";
import {
  DATA_FILE,
  PAGE_FILE,
  PRESET_DESCRIPTIONS,
  galleryData,
  presetSnippet,
  renderGalleryData,
  renderGalleryPage,
  snippetProblems,
  staleFiles,
} from "../scripts/theme-gallery-data.ts";

test("every preset gets one cell per layout and direction, at a stable address", () => {
  const data = galleryData();
  const manifest = loadManifest();
  assert.deepEqual(data.presets.map((preset) => preset.name), galleryPresets());
  assert.equal(data.presets.length, 9);
  for (const preset of data.presets) {
    assert.equal(preset.cells.length, manifest.layouts.length * manifest.directions.length);
    assert.equal(preset.cells.length, 8);
  }
  const urls = data.presets.flatMap((preset) => preset.cells.map((cell) => cell.url));
  assert.equal(new Set(urls).size, 72, "cell addresses are unique");
  assert.ok(urls.includes("/themes/harbor/fa/doc/"));
  assert.ok(urls.includes("/themes/clay/record/tide-gauge/"));
});

test("the fixture has a page for every layout and direction its manifest lists", () => {
  const manifest = loadManifest();
  for (const layout of manifest.layouts.filter((entry) => entry.layout !== "record")) {
    for (const direction of manifest.directions) {
      const folder = `${direction.prefix}${layout.path}`.replace(/\/$/, "");
      const files = folder === "" ? ["index.md"] : [`${folder}.md`, `${folder}/index.md`];
      assert.ok(files.some((file) => existsSync(join(fixtureDir, file))), `no fixture page for ${layout.layout} ${direction.direction}`);
    }
  }
  const record = manifest.layouts.find((entry) => entry.layout === "record");
  assert.ok(record !== undefined, "the manifest lists a record layout");
  assert.match(readFileSync(join(fixtureDir, "_data/entries.yml"), "utf8"), new RegExp(record.path.split("/")[1] ?? "tide-gauge"));
});

test("the data is the same on every run", () => {
  assert.equal(renderGalleryData(galleryData()), renderGalleryData(galleryData()));
  assert.equal(renderGalleryPage(galleryData()), renderGalleryPage(galleryData()));
});

test("the committed data file and page match what the presets and fixture produce", () => {
  assert.deepEqual(staleFiles(), [], "run `node scripts/theme-gallery-data.ts`");
  assert.ok(DATA_FILE.endsWith("site/_data/theme-gallery.json"));
  assert.ok(PAGE_FILE.endsWith("site/themes.md"));
});

test("a stale file is reported", () => {
  assert.deepEqual(staleFiles({ data: join(root, "package.json"), page: PAGE_FILE }), [join(root, "package.json")]);
  assert.deepEqual(staleFiles({ data: DATA_FILE, page: join(root, "no-such-page.md") }), [join(root, "no-such-page.md")]);
});

test("every snippet is valid against the options schema and resolves to its preset", () => {
  for (const preset of galleryData().presets) {
    assert.deepEqual(snippetProblems(preset.snippet, preset.name), [], preset.name);
    assert.equal(preset.snippet, presetSnippet(preset.name));
  }
  assert.notDeepEqual(snippetProblems("theme:\n  options:\n    preset: nope\n", "nope"), []);
  assert.notDeepEqual(snippetProblems("theme:\n  options:\n    preset: harbor\n    surprise: 1\n", "harbor"), []);
  assert.notDeepEqual(snippetProblems(presetSnippet("clay"), "harbor"), []);
});

test("every preset has a description, and a preset without one stops the data build", () => {
  for (const name of galleryPresets()) assert.ok((PRESET_DESCRIPTIONS[name] ?? "").length > 10, name);
  assert.throws(() => galleryData(["harbor", "plum", "no-description-yet"]), /no-description-yet/);
});

test("the page links every cell as plain text and names every image", () => {
  const page = renderGalleryPage(galleryData());
  for (const preset of galleryData().presets) {
    for (const cell of preset.cells) assert.ok(page.includes(`](https://velella.sh/lateen${cell.url})`), cell.url);
    assert.ok(page.includes(`## ${preset.name.charAt(0).toUpperCase()}${preset.name.slice(1)}`));
    assert.ok(page.includes(preset.snippet.trimEnd()));
    assert.ok(page.includes(`(#${preset.name})`), "a jump link, so the list filters without script");
  }
  assert.match(page, /!\[Harbor preset, Home layout, left to right, light theme\./);
  assert.match(page, /!\[Harbor preset, Home layout, left to right, dark theme\./);
});
