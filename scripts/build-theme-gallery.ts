// Builds the gallery fixture once per preset as a live site under `<out>/themes/<preset>/`. Each build gets the
// site's base plus the preset's path, so its assets and links resolve under the cell path, and `noindex` on every
// page so no cell enters a search index. A preset that fails the engine's check or build stops the run with its name.
// Every preset file in `tokens/presets/` joins the gallery without editing this script, except the names in
// EXCLUDED_PRESETS below.
// Usage: node scripts/build-theme-gallery.ts --out <built-site> [--base /lateen] [--preset <name>]
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";
import { presetNames } from "../src/brand.ts";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const fixtureDir = join(root, "fixtures/theme-gallery");

const MIZZEN = join(root, "node_modules/@velella/mizzen/bin/mizzen.js");

/**
 * Presets the gallery leaves out. A product's preset goes here if the public-text rule does not allow its name to
 * appear on the deployed site. It is empty today: the family presets appear by preset name, without an introduction.
 */
export const EXCLUDED_PRESETS: readonly string[] = [];

/** One layout the gallery shows, and the page of the fixture that draws it. */
export interface GalleryLayout {
  readonly layout: string;
  /** Path of the page inside one build, relative to the language root; empty for the home page. */
  readonly path: string;
}

/** One reading direction of the fixture, and the path prefix of its pages. */
export interface GalleryDirection {
  readonly direction: "ltr" | "rtl";
  /** Empty for the default language, `fa/` for the Persian copy. */
  readonly prefix: string;
}

export interface GalleryManifest {
  readonly layouts: readonly GalleryLayout[];
  readonly directions: readonly GalleryDirection[];
}

/** Reads the fixture's list of layouts and directions. It is the source of truth for the cells of every preset. */
export function loadManifest(dir: string = fixtureDir): GalleryManifest {
  const manifest = JSON.parse(readFileSync(join(dir, "gallery.json"), "utf8")) as GalleryManifest;
  if (manifest.layouts.length === 0 || manifest.directions.length === 0) throw new Error("gallery.json lists no layout or no direction");
  return manifest;
}

/** The presets the gallery builds: every preset file, without the excluded names, sorted. */
export function galleryPresets(): string[] {
  return presetNames().filter((name) => !EXCLUDED_PRESETS.includes(name));
}

/** The path of one cell inside a preset's build, such as `fa/doc/`. */
export function cellPath(layout: GalleryLayout, direction: GalleryDirection): string {
  return `${direction.prefix}${layout.path}`;
}

/** The fixture config with the preset chosen, the cell base set, and every page marked `noindex`. */
export function galleryConfig(config: string, preset: string, base: string): string {
  const parsed = parse(config) as Record<string, unknown>;
  const theme = (parsed.theme ?? {}) as Record<string, unknown>;
  const options = (theme.options ?? {}) as Record<string, unknown>;
  const defaults = Array.isArray(parsed.defaults) ? parsed.defaults : [];
  return stringify({
    ...parsed,
    base,
    theme: { ...theme, options: { preset, ...options } },
    defaults: [...defaults, { path: "", values: { noindex: true } }],
  });
}

/** Every cell page a finished build must hold, as paths under `<out>/themes/<preset>/`. */
export function missingCells(out: string, preset: string, manifest: GalleryManifest = loadManifest()): string[] {
  const missing: string[] = [];
  for (const layout of manifest.layouts) {
    for (const direction of manifest.directions) {
      const page = join(out, "themes", preset, cellPath(layout, direction), "index.html");
      if (!existsSync(page)) missing.push(`${preset}/${cellPath(layout, direction)}`);
    }
  }
  return missing;
}

/** Checks and builds one preset into `out/themes/<preset>`. */
function buildPreset(preset: string, out: string, base: string): void {
  const work = mkdtempSync(join(tmpdir(), `lateen-gallery-${preset}-`));
  try {
    cpSync(fixtureDir, work, { recursive: true, filter: (path) => !path.endsWith("gallery.json") && !path.includes(".mizzen") });
    const config = join(work, "mizzen.yml");
    writeFileSync(config, galleryConfig(readFileSync(config, "utf8"), preset, `${base}/themes/${preset}`));

    const check = spawnSync(process.execPath, [MIZZEN, "check", work, "--theme", root], { encoding: "utf8", timeout: 120_000 });
    if (check.status !== 0) throw new Error(`${preset} failed its check:\n${check.stderr || check.stdout}`);
    const build = spawnSync(process.execPath, [MIZZEN, "build", work, "--theme", root, "--out", join(out, "themes", preset)], {
      encoding: "utf8",
      timeout: 120_000,
    });
    if (build.status !== 0) throw new Error(`${preset} failed its build:\n${build.stderr || build.stdout}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** Builds every gallery preset, or the named ones, and fails if any cell page is missing. Returns the preset names built. */
export function buildGallery(out: string, base = "/lateen", only: readonly string[] = galleryPresets()): string[] {
  const cleanBase = base.replace(/\/$/, "");
  const manifest = loadManifest();
  const known = galleryPresets();
  for (const preset of only) if (!known.includes(preset)) throw new Error(`${preset} is not a gallery preset (known: ${known.join(", ")})`);
  for (const preset of only) {
    buildPreset(preset, out, cleanBase);
    const missing = missingCells(out, preset, manifest);
    if (missing.length > 0) throw new Error(`${preset} built without ${missing.length} cell page(s): ${missing.join(", ")}`);
  }
  return [...only];
}

export function main(argv = process.argv.slice(2)): number {
  const value = (flag: string): string | undefined => {
    const at = argv.indexOf(flag);
    return at === -1 ? undefined : argv[at + 1];
  };
  const out = value("--out");
  if (out === undefined) {
    console.error("usage: node scripts/build-theme-gallery.ts --out <built-site> [--base /lateen] [--preset <name>]");
    return 2;
  }
  const preset = value("--preset");
  if (preset !== undefined && !galleryPresets().includes(preset)) {
    console.error(`unknown or excluded preset: ${preset}`);
    return 2;
  }
  try {
    const names = buildGallery(out, value("--base") ?? "/lateen", preset === undefined ? undefined : [preset]);
    for (const name of names) console.log(`built themes/${name}`);
    return 0;
  } catch (error) {
    console.error(`FAIL: ${(error as Error).message}`);
    return 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main());
