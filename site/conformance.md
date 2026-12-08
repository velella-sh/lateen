---
title: Conformance
description: Run reader, bidi and visual conformance suites through one public Node export and emit equivalent JSON and Markdown reports.
layout: doc
permalink: /conformance/
---

`conformance-export/v1` runs the public reader, bidi and visual contracts together. It works with independent HTML and built sites; a consuming project does not import Lateen source paths. The [open specification](https://github.com/velella-sh/lateen/blob/main/spec/conformance-export/v1.md) defines the aggregate statuses and report contract.

## Run every suite

Install Playwright and Chromium in the project that runs the checks. Playwright remains an optional peer.

```sh
npm install -D @velella/lateen playwright
npx playwright install chromium
```

Pass the existing options for each suite. The visual example records reviewed baselines only because `update: true` is explicit; omit it for comparisons.

```js
import { readFileSync } from "node:fs";
import { runConformance } from "@velella/lateen/conformance";

const html = readFileSync("./dist/index.html", "utf8");
const { report, markdown } = await runConformance({
  reader: { pages: [{ name: "home", html }] },
  bidi: { pages: [{ name: "home", html }] },
  visual: {
    site: "dist",
    pages: [{ name: "home", path: "/", direction: "ltr", scheme: "light" }],
    baselines: "visual-baselines",
    out: "visual-output",
  },
});

console.log(report.status, report.summary);
console.log(markdown);
```

To reuse a Chromium instance, pass `{ browser }` as the second argument. Pass `{ browser: null }` to prohibit browser startup. If the browser is explicitly disabled or cannot be installed and started, all three suites are `not-run`, with zero passes; an unrun suite is never success.

The aggregate JSON follows [`conformance-export-report.schema.json`](https://velella.sh/lateen/schema/conformance-export-report.schema.json) and embeds each executed suite's existing public report. `markdown` is equivalent to `conformanceMarkdown(report)`. Aggregate counts count suites, not individual checks. Failure wins over unknown, unknown over not-run, and not-run over pass.

This is Node-only tooling and adds no JavaScript, stylesheet, font or other asset to the site being checked. Reader and bidi retain their no-JavaScript, keyboard, screen-reader, reflow, print, forced-colors and reduced-motion measurements; visual retains its local-only capture, baseline and pixel-evidence rules.
