// One preset's build holds a page for every layout and direction, marked noindex and under its own address; a
// preset that does not build stops the run with its name; and the images of two runs are byte for byte the same.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildGallery, galleryConfig, loadManifest, missingCells } from "../scripts/build-theme-gallery.ts";
import { galleryData } from "../scripts/theme-gallery-data.ts";
import { imageHashes, missingImages, requireImages, shootGallery } from "../scripts/theme-gallery-shots.ts";
import { launchChromium } from "../visual/index.ts";

const scratch = (): string => mkdtempSync(join(tmpdir(), "lateen-gallery-test-"));

test("the gallery config sets the preset, the cell base and noindex, and keeps the rest", () => {
  const config = galleryConfig('title: Fieldnotes\nbase: ""\ntheme:\n  name: "@velella/lateen"\n  options:\n    brand:\n      density: compact\n', "plum", "/lateen/themes/plum");
  assert.match(config, /^base: \/lateen\/themes\/plum$/m);
  assert.match(config, /preset: plum/);
  assert.match(config, /density: compact/);
  assert.match(config, /noindex: true/);
  assert.match(config, /title: Fieldnotes/);
});

test("a preset builds every cell page, in its own direction, and is marked noindex", () => {
  const out = scratch();
  try {
    assert.deepEqual(buildGallery(out, "/lateen", ["harbor"]), ["harbor"]);
    assert.deepEqual(missingCells(out, "harbor"), []);
    const manifest = loadManifest();
    for (const layout of manifest.layouts) {
      for (const direction of manifest.directions) {
        const html = readFileSync(join(out, "themes", "harbor", direction.prefix + layout.path, "index.html"), "utf8");
        assert.match(html, /<meta name="robots" content="noindex"\s*\/?>/, `${layout.layout} ${direction.direction} is indexed`);
        assert.match(html, new RegExp(`<html[^>]*dir="${direction.direction}"`), `${layout.layout} ${direction.direction} has the wrong direction`);
        assert.ok(html.includes("/lateen/themes/harbor/assets/"), `${layout.layout} assets leave the cell base`);
      }
    }
    assert.deepEqual(missingCells(out, "plum"), loadManifest().layouts.flatMap((layout) => loadManifest().directions.map((direction) => `plum/${direction.prefix}${layout.path}`)));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("a preset that does not build stops the run and names itself", () => {
  const out = scratch();
  try {
    assert.throws(() => buildGallery(out, "/lateen", ["no-such-preset"]), /no-such-preset/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("missing images and missing cell pages fail the image step", () => {
  const out = scratch();
  try {
    const cells = galleryData(["harbor"]).presets[0]!.cells;
    assert.equal(missingImages(out, cells).length, cells.length);
    assert.throws(() => requireImages(out, cells), /gallery image\(s\) missing/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

const browser = await launchChromium().then(
  async (instance) => {
    await instance.close();
    return true;
  },
  () => false,
);

test("two runs on the same commit give identical image hashes", { skip: browser ? false : "Chromium is not installed" }, async () => {
  const out = scratch();
  try {
    buildGallery(out, "/lateen", ["harbor"]);
    const cells = galleryData(["harbor"]).presets[0]!.cells.filter((cell) => cell.layout === "doc");
    assert.equal(cells.length, 2);
    await shootGallery(out, cells, "/lateen");
    requireImages(out, cells);
    const first = imageHashes(out, cells);
    await shootGallery(out, cells, "/lateen");
    assert.deepEqual(imageHashes(out, cells), first);
    assert.equal(Object.keys(first).length, 8);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
