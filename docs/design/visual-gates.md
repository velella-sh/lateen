# Visual gates

The `visual-gates` epic (#493) tests how the theme looks, not only how it behaves. This note fixes
what is compared, how, and the numbers every later issue (#495 to #507) uses. A later issue that
needs a different number changes this note first.

## What is gated

A screenshot of each layout and each component in the gallery, in light and dark, left-to-right and
right-to-left, at a mobile, a tablet and a desktop width. The exact matrix is in
`test/visual/matrix.json`; this note fixes only the rules it follows. Behavior stays with `test:a11y`
and `test:performance`; the visual gate answers one question: did the pixels of a page that did not
mean to change, change?

## The component state matrix

The page cases come from `test/visual/matrix.json`. The interaction cases come from
`test/visual/states.json`: one entry per component with a `client.ts`, naming only the states its
control really has. `test/visual/inventory.json` names every component the gallery covers.

`node scripts/visual-matrix.ts` derives every `<component>-<state>` case from the inventory and the
state list, prints them, and fails when an interactive component has no entry, an entry names no
inventory component, or a component or state appears twice. The checked JSON is the source of truth,
so there is nothing to regenerate: add the entry for a new client component, do not rewrite the
others. `npm test` runs the same check (`test/visual/matrix.test.ts`), so the CI test job already
proves it from a clean checkout and needs no separate step.

## Component fixture contracts

The component fixture gate checks every shipped component's server-rendered state and, for the
components with screen-only behavior, its print rule in `styles/print.css`:

```bash
node --test test/visual/inventory.test.ts
```

It writes `test/visual/out/component-contracts.json` as the CI evidence, with the checked and
exempt component names and any failure. The contract map lives in `test/visual/inventory.test.ts`;
`diff-block`, `output-block`, `video` and `mermaid` are exempt because paper loses none of their
content and the global link, code and figure rules already cover them.

## Runner

**Playwright, Chromium only**, using the `playwright` devDependency already in `package.json`.
Why: it is already installed and pinned for `test:a11y`, it drives the same fixture and docs sites,
and a second browser would double the baselines and the flakes without finding a different kind of
fault. Firefox and WebKit rendering differences are not a theme concern we can gate by pixels.

Shots are deterministic by construction:

- One pinned runner image for the visual job, `ubuntu-24.04`, never `ubuntu-latest`, and the
  Playwright version from `package-lock.json`. Raising either is a baseline change (see below).
- The bundled fonts in `fonts/` only; the page waits for `document.fonts.ready` before the shot.
- Viewports `375×844` (mobile), `768×900` (tablet) and `1280×900` (desktop), `deviceScaleFactor: 1`,
  fixed locale and time zone (`UTC`), no network.
- `prefers-reduced-motion: reduce`, animations and transitions disabled, caret hidden, scrollbars
  hidden, and no hover or focus unless the case is an interaction state (#502).
- Full-page shots, capped at 4000 px of height; a taller page is cropped and the case says so.

## Two fixtures

The matrix shoots two sites, and a case names the one it uses (`"fixture": "default"` selects the second).

| Fixture | Config | Look | Why |
| --- | --- | --- | --- |
| main | `test/visual/fixtures/mizzen.yml` | The graphite preset and the example fonts | The gallery and the interaction states, stable under a deliberate brand |
| default look | `test/visual/fixtures/default/mizzen.yml`, built under `/default-look` | No preset and no font override: the bundled Manrope and Vazirmatn | What a site gets with no styling work, one case per layout |

The default-look fixture also turns on what the layouts need: the blog and its archive, the API
reference from `openapi.json`, an embedded view of the books collection, the English language, the
repository link and the announcement bar. The drift evidence in `_data/drift.json` is keyed by exact
URL, so the build rewrites its keys under `/default-look`.

Every layout of the theme (each file under `layouts/` except `base.ts`, and the blog) has a
default-look case in both themes at three widths; `test/visual/matrix.test.ts` fails when a new
layout has none. The right-to-left cases are the Persian home, document, API and list pages. The
API reference has no Persian case: the engine's API reference is single-language.

A unit that no captured page renders must be listed under `exempt` in `test/visual/inventory.json`
with the reason (for example, the footer needs a `network` block). `test/visual/inventory.test.ts`
builds the default look and fails when an unrendered unit is not exempt, or an exempt one renders.

## The public gallery

`/redesign/` on the docs site shows every default-look layout in the last release next to the
deployed commit. The deploy builds both with `scripts/visual-capture.ts` (`--version 0.2.5` fetches
that release's npm tarball and nothing else; `--version current` is the checkout), then
`scripts/visual-gallery.ts` converts the shots to WebP no wider than 800 px and writes the pages. The
pages and images are generated on each deploy and never committed (`site/redesign.md` and
`site/redesign/` are in `.gitignore`). Theme, width and direction are plain links, one page per
combination, so the gallery works without a script. Each page states the commit and the capture date.
Each page asks the engine for a share card (`social: redesign`). The script writes the template `_templates/social/redesign.svg` (the page title, the home page in the release and in the commit, side by side) and Mizzen 0.2.8 draws it from the theme-independent template; the theme renders nothing. The font is the shipped Source Sans 3, set bold, in `site/fonts/social/`. The step is `continue-on-error`: a failed capture drops the gallery, not the deploy.

## Report-only pixels (off in CI)

During the 0.2.6 redesign the visual job ran with `VISUAL_PIXELS=report`, so parallel pull requests
did not conflict on baseline files. That ended once the new baselines were recorded on CI
(`visual-regression-8`): the job no longer sets the variable, and a pixel difference, a layout
finding, a missing baseline or a changed baseline without the `visual-change` label fails it.
`test/visual/baselines/` holds baselines for both fixtures and the full matrix, recorded on the
pinned runner. The switch stays in `scripts/test-visual.ts` for a local look: `VISUAL_PIXELS=report`
prints each `DIFF` and keeps the exit code green. It is not a default and CI does not use it.

## Comparer

**A small function of our own**, in `scripts/visual-compare.ts`, with no new dependency. Why: the
job is narrow (two same-size PNGs, one threshold, one share), Node's built-in `node:zlib` decodes
and encodes PNG, and a dependency such as `pixelmatch` plus `pngjs` would add two packages to audit
and, because sites get the tool from the package (#505), to ship. The function is about a hundred
lines and is unit-tested with synthetic images.

Rules the function follows:

1. Images of different sizes fail without a pixel comparison; the report gives both sizes.
2. A pixel is **changed** when its colour distance exceeds the threshold. The distance is the
   perceptual YIQ delta that `pixelmatch` popularised (alpha blended onto white first), normalised to
   `0..1`, so the numbers carry over if the comparer is ever swapped.
3. The case fails when the share of changed pixels is above the limit.
4. Anti-aliasing is not special-cased. The pinned image and fonts make it stable, and a fuzzy rule
   would hide a one-pixel border change, which is exactly what this gate is for.
5. The output is a diff image (changed pixels in red over a dimmed copy of the baseline) and a
   JSON line with the size, the changed count and the share.

## The numbers

| Setting | Value |
| --- | --- |
| Per-pixel threshold | `0.1` (normalised YIQ delta) |
| Largest share of changed pixels | `0.1%` (0.001) of the image |
| Baseline location | `test/visual/baselines/<case>.png` |
| Baseline format | PNG, 8-bit RGB, no metadata chunks |
| Size of one baseline | 550 KiB at most |
| Size of all baselines | 32 MiB at most (raised from 22 MiB for the default-look cases) |
| Runs per case before a failure counts | 1 (a flaky case is fixed or removed, not retried; #506) |

The size caps are checked by the gate itself, so the repository cannot grow without a decision. A
case over its cap is cropped, shrunk to a smaller fixture, or dropped. Raising the total cap is a
change to this note.

## Where baselines come from

Baselines are recorded **only on CI**, on the pinned image, and committed from there. A baseline made
on a developer machine is never stored: fonts, rasteriser and OS differ, and a local baseline would
make CI red or, worse, hide a change. A developer who wants a local look runs the gate and reads the
diff images; to update, they add the `record-baselines` label to the pull request, or run the workflow on the branch (Actions → record-baselines → Run workflow). It records on the pinned runner, commits only `test/visual/baselines`, and adds the `visual-change` label. A push made with the workflow token does not start CI, so the workflow also dispatches `ci.yml` on the branch; its checks appear on the new head commit. A pull request skips the browser and size gates (visual, a11y, smoke with its acceptance gate, performance-compare) only when every changed file is under `docs/` or `changelog.d/`, is a Markdown file in the repository root, is a top-level `test/*.ts` unit test, is `.github/CODEOWNERS`, or is `scripts/test-changed.ts` or `scripts/new-component.ts`. Markdown under `site/`, `fixtures/`, `starters/` and `recipes/` is content the gates read, so it runs them. The `test` job always runs.

## What is masked

A masked region is painted a solid colour in the page before the shot, so the baseline never holds a
value that changes with the calendar or the release:

| Masked | Where it shows |
| --- | --- |
| Dates and times | The last-updated line, the page footer, the report-issue link, any `<time>` element |
| Version numbers | The version switcher, the footer's package and engine versions, the build commit |
| Counts that follow the content of the build | The search result count and the page's reading time |

Rules: the mask is applied by a fixed selector list kept in `scripts/test-visual.ts`, plus any
element with `data-visual-mask`; the mask keeps the element's box, so layout is still compared. A
fixture site uses fixed dates and versions where it can, and the mask covers the docs site, which
cannot. Nothing else is masked: a region that is hard to keep stable is fixed at its source, not
hidden.

## When a baseline may change

A baseline changes **only in a pull request that says so**: the pull request carries the
`visual-change` label, its description says what changed and why, and the changed baselines are
reviewed as images in the diff. A pull request that changes any file under `test/visual/baselines/`
without the label turns CI red, and a pull request that changes the rendering of any case without
changing its baseline and without the label turns CI red too (#504). Raising the runner image or the
Playwright version is such a change.

## What the later issues use

- #496 (runner) and #499 (matrix): the runner settings and the matrix rules above.
- #497 (comparer): the comparer rules and the `0.1` and `0.1%` numbers.
- #498 (update flow): CI-only recording and the label rule.
- #500, #501: the token and layout checks are independent of the pixels and follow the same pinned runner.
- #503 (first baselines): recorded from CI after `refinement` and `showpiece` finish, within the size caps.
- #504 (CI) and #505 (site tool): the label rule, and the same comparer and numbers exposed as a
  package export with Playwright optional.
