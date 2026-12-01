// Shoots every cell of the built gallery in light and dark at desktop and mobile width, with the browser, flags and
// page contract of the visual gate, and writes four compressed images next to each built cell under the names that
// `site/_data/theme-gallery.json` already carries. It fails when an image is missing or a cell has none.
// The images are build output and are never committed.
//
// Setup: npm ci && npx playwright install chromium
// Usage: node scripts/theme-gallery-shots.ts --out <built-site> [--base /lateen] [--preset <name>] [--check]
//   --check only verifies that every cell has its images; it shoots nothing.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright";
import { launchChromium, newVisualContext, settle, startServer, type Theme } from "../visual/index.ts";
import { galleryPresets, loadManifest, type GalleryManifest } from "./build-theme-gallery.ts";
import { galleryData, IMAGE_NAMES, type GalleryCell, type ImageKey } from "./theme-gallery-data.ts";
import { withCleanup } from "./runner-cleanup.ts";

/** The two widths every cell is shot at, in CSS pixels. The height is the first screen, not the whole page. */
export const SIZES = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
} as const;

/** JPEG quality of every image: small files, and the same bytes for the same pixels. */
export const JPEG_QUALITY = 82;

/** How many pages one browser shoots with at once. */
const PARALLEL_PAGES = 4;

interface Shot {
  readonly cell: GalleryCell;
  readonly key: ImageKey;
  readonly theme: Theme;
  readonly size: keyof typeof SIZES;
}

const KEYS: readonly { readonly key: ImageKey; readonly theme: Theme; readonly size: keyof typeof SIZES }[] = [
  { key: "light", theme: "light", size: "desktop" },
  { key: "dark", theme: "dark", size: "desktop" },
  { key: "lightMobile", theme: "light", size: "mobile" },
  { key: "darkMobile", theme: "dark", size: "mobile" },
];

/** The file an image path of the data names, inside a built site. */
export function imageFile(out: string, path: string): string {
  return join(out, path);
}

/** The cells of every given preset, as the data file lists them. */
export function galleryCells(presets: readonly string[] = galleryPresets(), manifest: GalleryManifest = loadManifest()): GalleryCell[] {
  return galleryData(presets, manifest).presets.flatMap((preset) => [...preset.cells]);
}

/** Every cell image that is not in the built site, as `<image path>`. A cell with no page is reported too. */
export function missingImages(out: string, cells: readonly GalleryCell[]): string[] {
  const missing: string[] = [];
  for (const cell of cells) {
    if (!existsSync(join(out, cell.url, "index.html"))) {
      missing.push(`${cell.id}: the cell page is missing`);
      continue;
    }
    for (const { key } of KEYS) if (!existsSync(imageFile(out, cell.images[key]))) missing.push(cell.images[key]);
  }
  return missing;
}

/** Throws with the list of missing images, or returns when every cell has its four. */
export function requireImages(out: string, cells: readonly GalleryCell[]): void {
  const missing = missingImages(out, cells);
  if (missing.length > 0) throw new Error(`${missing.length} gallery image(s) missing:\n${missing.join("\n")}`);
}

/** The hash of every image of the cells, keyed by image path, for comparing two runs. */
export function imageHashes(out: string, cells: readonly GalleryCell[]): Record<string, string> {
  const hashes: Record<string, string> = {};
  for (const cell of cells) {
    for (const { key } of KEYS) {
      const path = cell.images[key];
      hashes[path] = createHash("sha256").update(readFileSync(imageFile(out, path))).digest("hex");
    }
  }
  return hashes;
}

/** Shoots the images of the given cells into the built site `out`, whose pages sit under `base`. */
export async function shootGallery(out: string, cells: readonly GalleryCell[], base = "/lateen"): Promise<number> {
  const site = resolve(out);
  const mount = base.replace(/\/$/, "");
  const shots: Shot[] = cells.flatMap((cell) => KEYS.map((entry) => ({ cell, ...entry })));
  await withCleanup(async (cleanup) => {
    const server = await startServer(site, mount);
    cleanup.add(() => server.close());
    const browser = await launchChromium();
    cleanup.add(() => browser.close());
    for (const size of Object.keys(SIZES) as (keyof typeof SIZES)[]) {
      const pending = shots.filter((shot) => shot.size === size);
      const context = await newVisualContext(browser, server.url, SIZES[size]);
      try {
        const pages = Math.min(PARALLEL_PAGES, pending.length);
        await Promise.all(
          Array.from({ length: pages }, async (_, worker) => {
            const page: Page = await context.newPage();
            for (let i = worker; i < pending.length; i += pages) {
              const shot = pending[i] as Shot;
              const file = imageFile(site, shot.cell.images[shot.key]);
              mkdirSync(dirname(file), { recursive: true });
              await settle(page, `${server.url}${mount}${shot.cell.url}`, { theme: shot.theme });
              const bytes = await page.screenshot({ type: "jpeg", quality: JPEG_QUALITY, animations: "disabled", caret: "hide", scale: "css" });
              writeFileSync(file, bytes);
            }
          }),
        );
      } finally {
        await context.close();
      }
    }
  });
  requireImages(site, cells);
  return shots.length;
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const value = (flag: string): string | undefined => {
    const at = argv.indexOf(flag);
    return at === -1 ? undefined : argv[at + 1];
  };
  const out = value("--out");
  if (out === undefined) {
    console.error("usage: node scripts/theme-gallery-shots.ts --out <built-site> [--base /lateen] [--preset <name>] [--check]");
    return 2;
  }
  const preset = value("--preset");
  const cells = galleryCells(preset === undefined ? undefined : [preset]);
  try {
    if (argv.includes("--check")) {
      requireImages(resolve(out), cells);
      console.log(`${cells.length} cells have their images`);
      return 0;
    }
    const count = await shootGallery(out, cells, value("--base") ?? "/lateen");
    console.log(`shot ${count} images for ${cells.length} cells`);
    return 0;
  } catch (error) {
    console.error(`FAIL: ${(error as Error).message}`);
    return 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await main());
