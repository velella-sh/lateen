---
title: Visual gates
description: How the screenshot gate runs, how to read a diff, and how a site checks its own pages.
layout: doc
permalink: /visual-gates/
---

The visual gate answers one question: did the pixels of a page that did not mean to change, change?
It shoots every layout and every component gallery page in light and dark, left-to-right and
right-to-left, at mobile, tablet and desktop widths. Each shot is compared with a committed
baseline. The settings and the numbers are in
[`docs/design/visual-gates.md`](https://github.com/velella-sh/lateen/blob/main/docs/design/visual-gates.md).

## Run the checks

From a clean checkout on Node 24:

```bash
npm ci
npx playwright install chromium
npm run test:visual
npm run check:design
```

`test:visual` builds the fixture site, shoots the matrix and the gallery's interaction states, and
compares each image. `check:design` checks the tokens and layout independently of the pixels. The
CI `visual` job runs both on `ubuntu-24.04`.

The same run checks every page for horizontal overflow, clipped text and controls smaller than 24 by
24 CSS pixels, and fails with each finding's page, selector and matrix entry.

## Two fixtures, every layout

The matrix shoots two sites. The main fixture uses the graphite preset and example fonts, and holds
the component gallery and the interaction states. The default-look fixture uses no preset and the
bundled fonts, and shoots every layout in light and dark at three widths, plus the Persian home,
document, API and list pages right-to-left. A test fails when a new layout has no default-look case,
or when a theme unit renders in no captured page without a recorded reason.

The CI `visual` job is blocking: a pixel difference, a layout finding, a missing baseline, or a
changed baseline without the `visual-change` label fails it. The baselines for both fixtures were
recorded on CI. Setting `VISUAL_PIXELS=report` prints each pixel difference without failing, for a
local look; CI does not use it.

## See the change

The redesign gallery at `/redesign/` (built on each deploy, so a local build has no such page) shows each layout in the last release next to the deployed commit,
with the commit and the capture date on every page. The deploy generates it with
`node scripts/visual-capture.ts --version <release>` and `node scripts/visual-gallery.ts`; the shots
are not committed.

## Review the family sites

`node scripts/family-review.ts --site site` builds each site of the network file from its public
repository with this checkout's theme. It shoots the home page and a few key pages in light and dark at
desktop and mobile widths, runs the overflow, clipped-text, small-target, measure and unstyled-element
checks, and runs the site policy check on the source. The shots become `/redesign/family/`, and the
findings are written to `family-review.md` and `family-review.json`. A site that generates data before its build is prepared by replaying the `run` steps of its own
Pages workflow in a temporary checkout; a build that exits with errors but still writes pages is shot,
and its errors go in the report. The script's issues option opens a theme issue for each layout
finding; nothing is ever pushed to a family repository.

## Read a diff

A pass prints one `ok` line per case. A failure prints the case and the changed share, and writes
four images into `test/visual/out/review/`:

- `<case>.before.png` is the committed baseline.
- `<case>.after.png` is the new shot.
- `<case>.diff.png` paints the changed pixels red over a faded copy of the baseline.
- `<case>.side-by-side.png` puts before, after and diff in one image.

A case with no baseline fails and names the missing file. A shot that fails once is retaken; when
the second take passes, the run prints `flaky <case>: passed on the second take` and the CI summary
marks the row `flaky`. The tolerance is never raised to hide a flaky shot.

To look at one case while working:

```bash
node scripts/test-visual.ts --only gallery
```

`--only` keeps the cases whose name contains the text. `--out <folder>` writes the shots somewhere
other than `test/visual/out/`.

## Update the baselines

A baseline changes only in a pull request that says so. Record it with:

```bash
node scripts/test-visual.ts --update
```

Then commit the changed `test/visual/baselines/` images, add the `visual-change` label to the pull
request, and explain in the description what changed and why. A pull request that changes a baseline
without the label fails the `visual` job. Record baselines on the pinned CI image rather than a
developer machine: fonts and the rasteriser differ locally. Every image stays under 550 KiB and the
whole folder under 32 MiB; `node --test test/visual/baselines.test.ts` checks both.

## Check your own site

A site runs the same comparer and review flow at each release, after its build. Playwright is an
optional peer dependency:

```bash
npm i -D playwright
npx playwright install chromium
```

```ts
import { writeFile } from "node:fs/promises";
import { visualCheck } from "@velella/lateen/visual";

const result = await visualCheck({
  site: "dist",
  pages: [
    { name: "home", path: "/", javaScript: false },
    { name: "home-rtl-dark", path: "/", viewport: "mobile", direction: "rtl", scheme: "dark" },
    { name: "home-reflow", path: "/", viewport: { width: 320, height: 900 }, forcedColors: true },
    { name: "home-print", path: "/", media: "print" },
  ],
  baselines: "test/visual-baselines",
  out: "test/visual-output",
});

await writeFile("test/visual-output/report.json", `${JSON.stringify(result.report, null, 2)}\n`);
await writeFile("test/visual-output/report.md", result.markdown);
for (const line of result.lines) console.log(line);
if (!result.ok) process.exit(1);
```

`site` is the built folder and `baselines` is the folder of committed images. Set `update: true` to
record those images instead of comparing. Pages have stable names and can select a named or custom
viewport, LTR/RTL, light/dark, screen/print, forced colors and whether page scripts run. Defaults are
desktop, LTR, light, screen, no forced colors and JavaScript enabled. An optional second argument,
`{ browser }`, reuses an existing Chromium instance and leaves it open; `runConformance` uses this to
share one browser across all three suites.

The versioned JSON report and its equivalent Markdown include the actual Chromium and Playwright
versions, loaded local font families, scenario settings, comparison status and portable artifact
paths. A real difference includes before, after, diff and side-by-side PNGs. The contract and its
pass/fail fixtures are frozen in `spec/visual-regression-contract/v1.md` and
`schema/visual-regression-contract-report.schema.json`.

Pin Playwright in the site's lockfile and use the Chromium it installs; the checker never selects a
system browser. Keep fonts local and versioned with the site: external requests are blocked and the
shot waits for `document.fonts.ready`. A platform font fallback is not a portable baseline.

The same label rule applies: a change to a site's baselines belongs in a pull request that says what
changed. The checker is Node-only and adds no assets to the pages it checks.
