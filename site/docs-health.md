---
title: Docs health
description: Quality, test coverage, budgets, conformance and deferred items for one documentation revision.
layout: doc
permalink: /docs-health/
toc: false
---

Every result links to the evidence for the revision shown below. Local builds use an illustrative fixture (`0123abcd`); the public deployment replaces it with the recorded release evidence. A missing or unfinished gate is shown as not run or unknown.

::docs-health-dashboard

## Read the dashboard

The counts include every displayed check, including checks appearing in more than one card. They use the six states of the [public report profile](/public-report-profile/). A coverage pass means a measurement was collected, rather than meeting an unspecified percentage target. Performance budgets refer to the fixture asset gate, not field performance. The reader and bidirectional text profiles cover the pages named in their evidence. CI evidence that is not yet available at deployment time stays not run.

The deferred card records the acceptance ledger's explicit deferrals. They remain not run, even if the ledger itself was reviewed. The JSON download and this page render the same revision-specific artifact. The raw ReportSet records missing or stale results too; links to a stale run are withheld from current evidence.

## Publish your own snapshot

Use Mizzen's official `ReportSet` with the run IDs and expected checks listed in the [versioned contract](https://github.com/velella-sh/lateen/blob/main/spec/docs-health-dashboard/v1.md). You can add further checks and metrics to each run. Publish the raw report and dashboard JSON under paths containing the exact revision.

```js
import { readFileSync, writeFileSync } from "node:fs";
import { createDocsHealthDashboard, docsHealthDashboardJson } from "@velella/lateen/conformance";

const revision = "0123abcd";
const base = `https://docs.example.com/health/${revision}`;
const artifact = await createDocsHealthDashboard({
  report: JSON.parse(readFileSync("report-set.json", "utf8")),
  scope: "docs-en",
  revision,
  source: `${base}/report-set.json`,
  json: `${base}/dashboard.json`,
});
const content = docsHealthDashboardJson(artifact);
writeFileSync("_data/docs-health-dashboard.json", content);
writeFileSync("dashboard.json", content);
```

Publish `dashboard.json` and the unchanged `report-set.json` at their declared URLs. Reference the data from Markdown with `::docs-health-dashboard{from=docs-health-dashboard}`. Missing or invalid data shows a visible missing-report message. No additional client script, font, or global stylesheet is needed.

The JSON format is documented in the [artifact schema](/schema/docs-health-dashboard.schema.json). The illustrative [raw ReportSet](0123abcd/report-set.json) and [dashboard JSON](0123abcd/dashboard.json) remain available for reproducible examples.
