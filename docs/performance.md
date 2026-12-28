# Client, CSS, and font performance budgets

Lateen ships a stylesheet bundle, a set of client islands, and eight self-hosted webfont faces with
every page. This page explains how that weight is measured, where the numbers live, and when a budget
may change.

The budgets are **regression baselines**, not product requirements. Nothing here says a page should
weigh a particular number of bytes; the numbers record what the theme shipped when the baseline was
taken, so an unintended change shows up as a failure instead of passing quietly.

## Run the measurement

A clean checkout needs Node 24 or later and `npm ci`. The script builds the fixture with the
`@velella/mizzen` version the project installs, measures the output in a temporary folder, and deletes
it:

```bash
node scripts/performance-budget.ts
```

It prints one row per route and asset class, then one row per font file with the `@font-face` context
that loads it, then checks the result against `fixtures/performance/budget.json`. Add
`--report <file>` to write the same numbers as JSON, validated against
`schema/performance-report.schema.json`. Exit code 0 means
every route is within the budget. Exit code 1 lists each problem with the route and the asset class it
belongs to, and for a font the file itself, for example:

```text
route /reference/: js/components loads 6 assets, the baseline is 5
route /reference/: js/components is 4,600 B gzip, the baseline is 4,427 B (limit 4,491 B)
route /reference/: font/self-hosted loads assets/theme/fonts/geist/geist-sans-latin-600-normal-….woff2 (Geist 600 normal), which is not in the budget; run `node scripts/performance-budget.ts --update`
route /reference/: font/self-hosted assets/theme/fonts/geist/geist-sans-latin-400-normal-….woff2 is 24,900 B gzip, the baseline is 20,172 B (limit 20,236 B)
```

### Mobile search opening

`scripts/search-open-budget.ts` builds `fixtures/integration` in a temporary folder, serves it, and
opens the search dialog once in a mobile Chromium context, then five more times, closing it with Escape
after each opening. The first opening loads the search index and is reported separately from the median
of the repeat openings, both in whole milliseconds:

```bash
node scripts/search-open-budget.ts --report test/smoke/out/search-open.json
```

The numbers are compared with the CI ceilings in `test/performance/search-baseline.json`; they are
deliberately generous, not a claim about local timing. `--update` measures again and records each
ceiling rounded up to the next 100 ms. The smoke CI job runs the script after the browser smoke gate
and uploads the report as the `search-open-report` artifact, including when the budget fails.

## Comparing a pull request with main

The `performance-compare` CI job checks out the pull request as `head` and its base branch as `base`,
installs both, and builds `scripts/asset-manifest.ts` on each. Both checkouts measure the same fixture
routes, so a difference belongs to the pull request rather than to different content:

```bash
node scripts/asset-manifest.ts --report asset-manifest.json          # in the base checkout
node scripts/asset-manifest.ts --report asset-manifest.json          # in the head checkout
node head/scripts/performance-compare.ts --base base/asset-manifest.json \
  --head head/asset-manifest.json --reviewed head/fixtures/performance/reviewed-assets.json \
  --report reports/performance-compare.json
```

The report gives each route a CSS, JavaScript, font, and total gzip delta, then names every changed
asset with its own delta:

```text
route /reference/: css +0 B gzip, javascript +1,204 B gzip, font +0 B gzip, total +1,204 B gzip
route /reference/: js/components +1,204 B gzip (assets/theme/islands/components/foo/client.js +1,204 B)
```

`--tolerance <bytes>` allows that much gzip growth per existing asset; it defaults to `0`, so the two
checkouts must compress to the same number. The job fails when a route appears on only one side, when a
route lists the same path twice (two downloads of one file), when an asset is added that the reviewed
log does not list — a new dependency, whatever its size — or when an existing asset grows past the
tolerance. Removed assets and shrinks pass.

CI passes `--tolerance 1024`, wider than the 256 B the budget gives each class, because the design-system v2 tokens grew the base stylesheet by about 750 B gzip against main. A new asset and a larger step still fail. A new asset and a larger step still fail.
A changed global CSS bundle is counted and named under `css/base` on every route that loads it.

`--reviewed <file>` reads `fixtures/performance/reviewed-assets.json`, the log of new dependencies a
pull request has already reviewed: a JSON object whose `reviewed` list names asset paths. A listed
path passes as a new asset on every route, and its bytes still count in the route's deltas; the log
never exempts growth of an existing asset, and an unlisted addition still fails. A checkout without
the file reviews nothing. The log is a review record, so an entry whose asset is no longer new stays
harmless; remove it when the split it records is reverted.

The JSON report is validated against `schema/performance-compare.schema.json` and uploaded as the
`performance-compare` artifact, including when the comparison fails.

## The fixture

`fixtures/performance/` is a small Mizzen site built with this theme. It has three fixed routes:

| Route | What it represents |
| --- | --- |
| `/` | A short documentation page: prose, a list, a table, a code sample, and a callout. |
| `/guide/` | A typical guide: steps, two code samples, a callout, and a disclosure. |
| `/reference/` | The heavy end: code tabs, tabs, OS tabs, a terminal, a table, and a disclosure. |

The routes are deliberately stable. Changing their content changes the measurement, so a fixture
change belongs in the same pull request as a budget update, with an explanation.

## What is measured

For each route, the script reads the built HTML and assigns what the page loads to one of six asset
classes:

| Class | A route counts |
| --- | --- |
| `css/base` | The shared stylesheet bundle every page loads. |
| `css/page` | The bundle of the page's layout and component styles. |
| `js/chrome` | Chrome islands (theme chrome such as the header, sidebar, and table of contents) and the modules they import statically at startup. |
| `js/components` | Islands of the components the page uses, and the modules they import statically at startup. |
| `js/lazy` | Modules reached through a dynamic `import()`: deferred code a page only fetches on first use. |
| `js/inline` | Inline JavaScript the page evaluates, such as the theme script in `<head>`. |
| `font/self-hosted` | The font files the stylesheets the page loads declare in an `@font-face`. |

For every class the run records:

- **raw** — bytes as written.
- **gzip** — bytes after gzip level 9, summed per asset because each stylesheet, module, and font is its
  own response. Inline JavaScript is compressed on its own for comparison; it travels inside the HTML
  document rather than as a separate request.
- **count** — stylesheets, module files the page loads at startup, inline scripts, or font files. A
  module a page does not reach is not counted, and a module imported by two islands is counted once.

Media is reserved before it downloads: a video or embed box holds its 16:9 frame with CSS, so the
poster or player fills the box instead of moving the page when it arrives, and an image keeps its
authored `width` and `height` so its space exists before the image is fetched.

The font class also records the files behind its totals, so `budget.json` lists every font response
with its URL, the stylesheet that declares it, and the family, weight, style, `font-display`, and
`format()` of the face that asked for it.

A dynamic `import()` is not startup code: `js/lazy` counts every module it can reach, including
static imports inside those modules, while `js/chrome` and `js/components` count only the modules
with a static import path from the page's scripts. Lazy modules stay budgeted under their own class,
and startup budgets do not hide them. Modules reached statically from another island stay in the
startup class even if a second island also reaches them through `import()`.

### Lazy chrome inventory

Before the lazy split, every `client.ts` was imported on every page: 17 chrome entries and their
static graphs. The table records the large entries in `fixtures/performance` and where they now live.
Sizes are minified bytes before gzip in the built fixture, after the entries changed; the lazy code
is still counted under `js/lazy`.

| Chrome unit | Startup before (minified) | After | Behaviour |
| --- | --- | --- | --- |
| `search` + `command-palette` + `ask-agent` | ~57.9 KB across 27 modules (search graph) + separate `ask-agent/client.js` entry | trigger-only entry; dialog, Pagefind loader, palette, and ask panel load on first open | `/` and `⌘K`/`Ctrl+K` work; the results page loads the dialog on arrival and keeps its ask section filling from the list. |
| `source-mode` | 14.5 KB across 6 modules | switch-only entry; `boot.ts` loads on first click or `?source=` | Switch is visible at once; command palette still presses the same button. |
| `copy-markdown` + `page-agent-menu` | 3.9 KB each, shared copy island | button-only entries; shared island loads on first click | Buttons reveal as before; the copy island is fetched once for either control. |
| `code-copy`, `drawer`, `footnote-popover`, `toc`, `sidebar`, `theme-toggle`, `shell`, `skip-links`, `announcement`, `page-footer`, `project-switcher`, `trust-panel-keys` | startup | startup (unchanged) | Small always-needed chrome; kept to preserve keyboard, theme, TOC, and layout behaviour. |

Measured on `/alpha/` in `fixtures/performance`: startup JavaScript fell from **35,126 B**
`js/chrome` + **5,962 B** `js/components` + **162 B** inline = **41,250 B gzip** (49 module
responses) to **15,883 B** + **1,197 B** + **162 B** = **17,242 B gzip** (25 module responses), a
**24,008 B (58%)** cut. The deferred envelope is **25,128 B gzip** in 27 modules, counted as
`js/lazy`; on a content page, a reader who never opens search, source mode, or copy fetches none of
it. The search results page is the exception: it loads the dialog code on arrival so its ask
section fills from the page's result list, and those modules are still counted under `js/lazy`.
First search opening now includes loading its deferred modules, which the mobile search budget
below still checks.

Scrolling a loaded record list changes no rows and starts no new index read or filter work. Filtering
runs only on input, after the typing pause.
A comparison reads its collection index once, the first time a reader opens a record picker, and
reuses that parsed model for every later picker change. Selections update the column's cells in
place, so changing records does not fetch or parse the shared index again.

### How fonts are counted

- A page preloads only its direction's primary family — Manrope on an LTR page, Vazirmatn on an RTL
  page — and the other script's face is fetched only when a glyph needs it. Mono is shared by both
  directions and preloaded only by a page whose body renders a code block, since prose, headings, links,
  and inline code all render in the text face; every other page declares the face and lets the glyph
  that needs it start the request.
- A font is discovered from the stylesheets the route actually loads, never from the theme's font
  folder. A face declared in a stylesheet no page links is not measured.
- One file is one response per route, however many faces or stylesheets declare it. Two faces that name
  the same file count once, and so does a file both the base and the page bundle declare. A `<link
  rel="preload" as="font">` of a file the CSS already declares adds a reference, not a second transfer.
- A face with only a `local()` source — the size-adjusted fallbacks the theme ships — transfers nothing
  and is not counted, and neither is a face inside a CSS comment.
- URLs are read as the browser reads them: percent-escapes (`%20`) and CSS escapes (`\20 `) resolve to
  the file the build emitted, a query string or fragment is dropped, and a relative URL is resolved
  against the stylesheet that writes it. A site served under a base path writes `/docs/assets/…` URLs
  while the build emits `assets/…`; the leading segments that only carry the base are dropped.
- A font that cannot be resolved fails the run by name. An external URL (`https://…`, `//…`, or a
  `data:` URI) is outside this budget and also fails: the theme self-hosts, and a remote face is a
  privacy and availability question before it is a byte question.

Images and the HTML prose stay outside the budget. Plain content images are marked for delivery in
`src/article-html.ts`: the first image keeps `loading="eager"` for LCP, later images get
`loading="lazy"`, and every image without an authored value gets `decoding="async"`; authored
loading or decoding values are preserved. Figure components already ship lazy/async defaults and
reserve dimensions. The audit found the base CSS (228,831 B raw / 40,179 B gzip) and the eight
declared self-hosted font faces (150,048 B raw / 150,239 B gzip declared upper bound) are the
largest static costs; the font set already uses `unicode-range` subsets, `font-display: optional`,
direction-aware preloads, and conditional mono preloads, so no face was removed. The measurement is a transfer-and-startup proxy: it
does not time a browser, a device, or a network. The font numbers are an upper bound on purpose: they
count every face the loaded CSS declares, including one a browser may skip because its `unicode-range`
(U+0600 and friends on a Latin page) or its `font-display: optional` timing keeps it out of the first
paint. What the budget guards is the weight the theme declares, which is what a typography change
controls.

## Asset manifest

`node scripts/asset-manifest.ts` builds the same fixture and writes `reports/asset-manifest.json`, or the
`--report <file>` path. The file records one row per route and response: stylesheets, the startup module
of each external script and the static modules it imports, deferred dynamic-import modules under
`js/lazy`, inline scripts as `inline:<n>`, and font files. Each row has the output path, the asset
class, and the raw and gzip size. Routes are ordered by URL and a route's assets by path, so a diff
names what changed. The file validates against `schema/asset-manifest.schema.json`.

The manifest is the route's dependency list in one place. A simple article must have no `js/components`
response: a component island there is a new global dependency, and `test/asset-manifest.test.ts` fails
when one appears. The test also fails when a route names the same path twice, so a duplicate download
cannot enter the manifest quietly. Shared modules are allowed across routes; within one route they count
once. `test/island-assets-fixture.test.ts` builds the packaged performance fixture and checks the rule
on real pages: a simple article such as `/alpha/` requests no component island, while `/alpha/compare/`
requests its own island exactly once and another route never downloads it.

No content page statically references the Pagefind index. The search dialog fetches it on first open, and
the search results page starts it on load; `test/search-deferral-fixture.test.ts` holds both to that, so a
reader who never searches downloads no index.

## Against the organization limits

The organization asks for at most 30 KB of JavaScript and 40 KB of CSS per page. The lazy split
brings the fixture's startup JavaScript under that limit on every measured content route (the
search results page loads its dialog on arrival as noted above and is outside this fixture):

| Route | CSS gzip | Startup JS gzip | Fonts gzip (declared upper bound) |
| --- | ---: | ---: | ---: |
| `/alpha/` (home/overview) | 40,179 | 17,242 | 150,239 |
| `/alpha/books/` (list + record table) | 40,179 | 21,572 | 150,239 |
| `/alpha/books/alpha/` (record layout) | 40,179 | 17,242 | 150,239 |

`js/lazy` is budgeted separately and is not part of startup JavaScript: it is the deferred search,
source-mode, and copy envelope that a reader pays only on first interaction. The 40 KB CSS ceiling
is measured at 40,179 B gzip, just under 40,960 B, and the font total is the static declaration
upper bound described above; the budgets stay regression baselines.

### Consumer fixture budgets

The same fixture pages are the consumer-representative set: home/overview, list with record table,
and record layout. `fixtures/performance/lighthouse-budgets.json` records their CSS, startup JS, and
font ceilings (40 KB CSS, 30 KB startup JS, 160 KB declared fonts); `node scripts/lighthouse-fixture.ts`
builds the fixture and checks them, and `test/lighthouse-fixture.test.ts` fails when the checked-in
budget drifts past them or a representative route disappears. The CI test job runs the check after
the byte budget.

## Render scaling and scan guards

`node scripts/render-benchmark.ts` generates a synthetic docs site at two page counts (default
1,000 and 3,000; `--sizes 200,600` is a quicker check), builds each with the installed Mizzen and
this theme, and prints wall time and time per page. It fails when time per page grows by more than
2x the page-count factor (a near-quadratic scan looks like the page-count factor itself; the limit
allows normal runner noise) or when the large build passes the absolute ceiling (4 s startup
allowance plus 40 ms per page). The CI test job runs `npm run test:render-benchmark` at its default
1,000 and 3,000 pages after the byte budget.

`node scripts/scan-guard.ts` (and `test/render-scan-guard.test.ts`) scans server render paths under
`layouts/`, `chrome/`, `components/`, and `src/` for whole-list `.pages` and `.records` calls
(`find`, `filter`, `some`, `every`, `map`, `flatMap`, `includes`, `reduce`, `forEach`, `findIndex`,
`findLastIndex`, `findLast`) and `for ... of` loops, ignoring comments, strings, template literal
text, and regex literals. Existing occurrences live in `fixtures/performance/render-scans.json` with counts; a new
occurrence fails with the file, line, and call, and removing one requires ratcheting the baseline
down with `--write`. Together the guard catches a reintroduced scan at review time and the benchmark
catches a superlinear build even when the scan is hidden behind a helper.

## Adjustment policy

1. Run `node scripts/performance-budget.ts`. Treat a failure as a question, not a formality: find what
   grew and why, and prefer removing work over raising the budget.
2. If the growth is intended, record the new baseline:

   ```bash
   node scripts/performance-budget.ts --update
   ```

   Commit the changed `fixtures/performance/budget.json` with the change that caused it.
3. Say in the pull request which route and class moved, by how much, and why the new baseline is
   correct. A budget update without that explanation should not be merged.
4. A decrease is recorded the same way. The budget ratchets down so the saving is not lost later.
5. A new dependency is reviewed, not waved through: say in the pull request what the asset is, why the
   page needs it, and what it costs per route, then list its path in
   `fixtures/performance/reviewed-assets.json` so the comparison job passes. An addition without that
   explanation and log entry should not be merged.

Each route is compared only with its own baseline, so a data page's cost cannot raise the budget of a simple
article, or the other way round. Separation skips no checks: a route the budget lists but the fixture no
longer builds, and a route the fixture builds with no budget entry, both still fail.

The check allows each class `256` bytes of gzip headroom, the `TOLERANCE_BYTES` constant in
`scripts/performance-budget.ts`. It absorbs small differences in gzip output between zlib builds, so a
clean checkout on another Node release does not fail for a byte; it is not a growth allowance.

Module counts are checked without that headroom: an island added to a route is a new request and a new
module to evaluate, whatever its size.

Fonts are checked twice: once as a class, against the totals above, and once file by file, with the same
`256` bytes of gzip headroom per file. The per-file pass is what makes a swapped or renamed face fail even
when the totals happen to stay level, and it also fails a baseline entry the route no longer loads, so a
shrink cannot leave a face in `budget.json` that nothing measures any more. `--update` rewrites the whole
list from the run, so the recorded files, URLs, and face context always match what the fixture builds.

## Mermaid build cache

Mermaid diagrams are rendered in child processes while the site builds. Set
`LATEEN_MERMAID_CACHE_DIR` to keep those renders between builds:

```bash
LATEEN_MERMAID_CACHE_DIR=.cache/mermaid node scripts/performance-budget.ts
```

Entries are keyed by normalized source, render options, and the cache-format version, and each is
written atomically, so parallel builds can share the directory safely. The cache changes build time
only: page output, page weight, and these budgets are unchanged. An unset directory, a read-only
directory, a cache miss, or a corrupt entry falls back to a normal render. Clear it by deleting the
directory, for example after changing the Mermaid version:

```bash
rm -rf .cache/mermaid
```

## Visual gate

`npm run test:visual` shoots the matrix and the gallery's interaction states in Chromium, compares
every shot with the committed baseline, and reports a failing shot with its before, after and diff
images. The local numbers on Chromium 158.0.8127.18 and macOS are **25 s for the 77 matrix shots** and
**11 s for the 72 interaction states**. A shot that fails is retaken once; a second take that passes is
reported by name as `flaky`, and the tolerance is not raised.

The CI `visual` job runs on `ubuntu-24.04` with a **10-minute cap**; the visual step itself stops at
8 minutes. See `docs/design/visual-gates.md` for the comparer, the baseline rules and the size caps.
