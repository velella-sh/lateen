---
title: Scorecard
description: Lateen measured next to the default themes of other documentation tools, on one corpus, with every number linked to its raw report.
layout: doc
permalink: /scorecard/
---

Lateen says it is accessible, light and right-to-left first. This page turns those claims into numbers.
The same corpus of English and Persian pages is built with Lateen and with the default theme of other
documentation tools, then measured the same way. Nothing on this page is typed in by hand: the table, the
charts and the list of places where Lateen is behind are all drawn from one report file.

Read [how it was measured](/scorecard/method/) before you rely on a number. It lists every exact version and
what automation cannot prove.

## Results

::scorecard-report{from=scorecard/latest}

## Size and speed

Gzip bytes per page for scripts and for styles, as the mean over the corpus. Lower is better.

::bar-chart{from="scorecard.charts.js" category="site" value="value" title="JavaScript per page, gzip bytes"}

::bar-chart{from="scorecard.charts.css" category="site" value="value" title="CSS per page, gzip bytes"}

The Lighthouse performance score is the median of the runs, averaged over the sampled pages. Higher is better.

::bar-chart{from="scorecard.charts.performance" category="site" value="value" title="Lighthouse performance, median score"}

## The checks behind the counts

Each count above is a number of plain checks. This is every check, what it looked at, and what it saw.

::scorecard-report{from=scorecard/latest part=checks}

## Reproduce it

From a checkout on Node 24:

```bash
npm ci
node scorecard/build.ts
node scorecard/run.ts
```

`build.ts` installs each tool from its own lockfile and builds the corpus. `run.ts` measures every build and
writes a versioned report, validated against
[`schema/scorecard.schema.json`](https://github.com/velella-sh/lateen/blob/main/schema/scorecard.schema.json).
The [method page](/scorecard/method/) has the details.
