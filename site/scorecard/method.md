---
title: Scorecard method
description: How the public scorecard is built and measured, every exact tool version, and what automation cannot prove.
layout: doc
permalink: /scorecard/method/
---

The [scorecard](/scorecard/) compares Lateen with the default themes of other documentation tools. This page
says how, so you can repeat it, and where the method stops. It holds no results: those live on the scorecard,
each linked to its raw report.

## What is compared

One corpus, written once in plain Markdown, is built by each tool with its own default theme. The corpus is
a small field-weather manual: English pages, including one long reference page, and Persian pages for the
right-to-left checks. It is released under CC0 in `scorecard/corpus`.

Each tool lives in its own folder under `scorecard/sites/<name>/` with its own lockfile and an adapter that
lays the corpus out the way that tool documents. The adapter only converts content and sets the tool's
documented right-to-left option for Persian. It adds no plugin, no custom CSS and no tuning. Where a tool
needed a setting to build at all, the adapter says so in its header comment, and that comment is the record.
No competitor package is a dependency of Lateen itself.

Lateen is built from the packed tarball (`npm pack`) with the exact Mizzen the tarball resolves, so the row
measures what a user installs, not the source tree.

Mintlify is not compared. It is a hosted service with a closed theme: its output cannot be pinned to a version
or rebuilt offline, so a number for it could not be reproduced.

## What is measured

Every built page is served from a local static server and measured with a pinned Chromium.

- **Accessibility findings.** axe-core on every page, with scripts on, in a light colour scheme at 1280 pixels.
  The scorecard counts violating elements of serious and critical impact. This is a count of what axe can see.
- **Shipped bytes.** Every script, stylesheet and font a page requests from its own origin, counted raw and as
  gzip at level 9, as the mean per page. The page's own HTML is not counted.
- **Lighthouse.** Performance and accessibility scores and the main timings on a few sampled pages, with
  simulated mobile throttling at fixed values. Lighthouse varies from run to run, so each page is measured
  several times and the scorecard shows the median with the lowest and highest run.
- **Without JavaScript.** The same pages opened with scripts off: is the text there, do the navigation links
  exist, is search usable, is there a skip link.
- **Right to left.** The Persian pages: the computed direction, the language, the side of the sidebar, sideways
  overflow, and code staying left to right. Where a tool puts `dir="rtl"` is recorded, because a reader sees the
  effective direction, not the attribute.

Findings and byte counts are exact and repeat on the same commit. Lighthouse numbers are ranges.

## Exact versions

These are the versions the latest published run measured.

::scorecard-report{from=scorecard/latest part=versions}

## What automation cannot prove

- **Accessibility.** axe finds a part of the problems a person meets. A clean axe run does not mean a page is
  accessible, and a Lighthouse accessibility score of 100 does not either. Nothing here replaces testing with a
  screen reader, keyboard-only use or real readers.
- **Right to left.** The checks look at direction, side and overflow. They do not judge whether a Persian page
  reads well, whether mixed-direction text breaks, or whether the typography is right.
- **Defaults are a choice.** A default theme is what a new user gets, not the best each tool can do. A tool
  configured by an expert can score better. The scorecard says what the default does.
- **Setup fairness.** The adapters follow each tool's documentation, but a maintainer of that tool may know a
  better default. A competitor's row appears only after the owner has reviewed how it was set up, and a report of
  a wrong setup is a bug to fix.
- **Pages and machines.** The corpus is small and the measuring machine is one machine. Lighthouse in particular
  moves with the machine; compare ranges from the same run, not across runs.
- **Features.** The scorecard counts what it measures. Search quality, plugins, versioning and writing
  experience are outside it.

Places where Lateen is behind another default theme are published by the scorecard, from the same data, next to
the table.

## Run it yourself

From a checkout on Node 24, with Chromium for Playwright installed (`npx playwright install chromium`):

```bash
npm ci
node scorecard/build.ts
node scorecard/run.ts --report scorecard/reports/mine
```

`node scorecard/build.ts --only lateen` builds one row. `node scorecard/run.ts --only lateen` measures one row.
Add `--lighthouse-runs 0` to skip Lighthouse. A report that does not satisfy
[`schema/scorecard.schema.json`](https://github.com/velella-sh/lateen/blob/main/schema/scorecard.schema.json)
is never written. The scheduled workflow runs the same two commands and opens a pull request with the new
report; nothing is published without review.
