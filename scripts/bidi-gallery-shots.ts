// Refresh the six downloadable WebP screenshots: npm run ui:build, then
// node scripts/bidi-gallery-shots.ts (requires Chromium and cwebp on PATH).
import { execFileSync } from "node:child_process";
import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { launchChromium, newVisualContext, settle, startServer } from "../visual/index.ts";
import { withCleanup } from "./runner-cleanup.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const languages = ["fa", "ar", "he"] as const;
const themes = ["light", "dark"] as const;
const base = "/lateen";

await withCleanup(async (cleanup) => {
  const scratch = cleanup.tempDir("lateen-bidi-gallery-");
  const out = join(scratch, "site");
  execFileSync(process.execPath, [join(root, "node_modules/.bin/mizzen"), "build", "site", "--theme", ".", "--out", out], { cwd: root, stdio: "inherit" });
  const server = await startServer(out, base);
  cleanup.add(() => server.close());
  const browser = await launchChromium();
  cleanup.add(() => browser.close());
  const context = await newVisualContext(browser, server.url, { width: 900, height: 650 });
  const page = await context.newPage();
  const png = join(scratch, "shot.png");

  for (const lang of languages) {
    for (const theme of themes) {
      await settle(page, `${server.url}${base}/bidi-gallery/${lang}/`, { theme });
      const actual = await page.locator("html").evaluate((html) => `${html.lang}/${html.dir}/${html.dataset.theme}`);
      if (actual !== `${lang}/rtl/${theme}`) throw new Error(`Unexpected screenshot state: ${actual}`);
      await page.screenshot({ path: png, animations: "disabled", caret: "hide", scale: "css" });
      execFileSync("cwebp", ["-quiet", "-q", "85", png, "-o", join(scratch, `${lang}-${theme}.webp`)]);
    }
  }

  for (const lang of languages) {
    for (const theme of themes) {
      copyFileSync(join(scratch, `${lang}-${theme}.webp`), join(root, "site/bidi-gallery", lang, `${theme}.webp`));
    }
  }
});
