---
title: Quality report embeds
description: Share accessible SVG, JSON and no-JavaScript HTML cards built from public quality reports.
layout: doc
permalink: /quality-report-embeds/
---

`quality-report-embeds/v1` turns a normalized [public report profile](/public-report-profile/) into a card or badge. Every metric links to its raw report and measurement method. The examples use a deterministic fixture, not a live conformance claim.

::quality-report-embeds{from=quality-report}

## Compact badges

::quality-report-embeds{from=quality-report format=badge}

::quality-report-embeds{from=quality-report-fail format=badge}

::quality-report-embeds{from=quality-report-stale format=badge}

The badge links to its JSON artifact, where all four raw-report and method links remain available. Pass, failure and unknown are written in words and use different icons; color is never the only signal.

## Missing or stale data

A stale, unrun, inapplicable or missing result displays as **unknown**, never as a pass. The original `public-report-profile/v1` state remains in `sourceStatus` so the JSON explains why the result is unknown.

::quality-report-embeds{from=quality-report-stale}

A missing or malformed value in `site.data` renders the same visible missing-report note as the other report components. No empty or partial artifact can present itself as a clean result.

## Create an artifact

Start with Mizzen's official `ReportSet`, normalize it with the public profile, then create the shared embed model. The four source IDs are `a11y`, `performance`, `reader` and `bidi`; each names its expected check and its two public HTTPS links.

```js
import { readFileSync, writeFileSync } from "node:fs";
import { runPublicReportProfile } from "@velella/lateen/conformance";
import {
  createQualityReportEmbed,
  qualityReportEmbedJson,
  qualityReportEmbedSvg,
} from "@velella/lateen/quality-report-embeds";

const report = await runPublicReportProfile({
  report: JSON.parse(readFileSync("report-set.json", "utf8")),
  scope: "docs-en",
  revision: "0123abcd",
  checks: ["a11y", "performance", "reader", "bidi"],
  asOf: "2026-12-08",
  maxAgeDays: 14,
});
const artifact = createQualityReportEmbed({
  report,
  run: "current",
  metrics: JSON.parse(readFileSync("quality-sources.json", "utf8")),
  links: {
    json: "https://docs.example.com/quality/card.json",
    svg: "https://docs.example.com/quality/card.svg",
  },
});
writeFileSync("card.json", qualityReportEmbedJson(artifact));
writeFileSync("card.svg", qualityReportEmbedSvg(artifact));
writeFileSync("badge.svg", qualityReportEmbedSvg(artifact, { format: "badge" }));
```

Generation is deterministic and does not read the wall clock, fetch the network or start a browser. The artifact validates against [`quality-report-embed.schema.json`](/schema/quality-report-embed.schema.json); the open contract is [`spec/quality-report-embeds/v1.md`](https://github.com/velella-sh/lateen/blob/main/spec/quality-report-embeds/v1.md).

## Render the HTML

Write the JSON into a data file such as `_data/quality-report.json`, then use the directive. It renders the complete card on the server and adds no script, island or font. Its style sidecar loads only on pages that use the directive.

```markdown
::quality-report-embeds{from=quality-report}
::quality-report-embeds{from=quality-report format=badge}
```

- `from` — the `/`-separated path in `site.data`. Default: `quality-report`.
- `format` — `card` (default) or `badge`.

Download the deterministic examples: [card JSON](card.json), [card SVG](card.svg), [badge SVG](badge.svg), and their [raw ReportSet](report-set.json). The [failing](fail.json) and [stale](stale.json) artifacts exercise the other public states.
