---
title: Bidi profile
description: Check isolation, code direction, quotation punctuation, numerals, calendars, mixed text and reflow on Persian, Arabic and Hebrew HTML with bidi-profile/v1.
layout: doc
permalink: /bidi-profile/
---

`bidi-profile/v1` checks whether mixed-direction HTML keeps its authored order. It runs against independent HTML as well as a Lateen build; the site does not need Mizzen, a component directive, or a Lateen stylesheet. The [open specification](https://github.com/velella-sh/lateen/blob/main/spec/bidi-profile/v1.md) defines every `BP-*` rule and its measurement method.

## Run a profile

Install Playwright and Chromium once in the project that runs the check. Playwright is an optional peer: an unavailable browser produces `unknown`, never a passing result.

```sh
npm install -D @velella/lateen playwright
npx playwright install chromium
```

Pass raw HTML, an `http(s)` URL, or a list of pages. Page names must be unique. URLs must not contain credentials.

```js
import { readFileSync } from "node:fs";
import { bidiProfileMarkdown, runBidiProfile } from "@velella/lateen/conformance";

const report = await runBidiProfile({
  pages: [
    { name: "fa", html: readFileSync("./dist/fa/index.html", "utf8") },
    { name: "ar", html: readFileSync("./dist/ar/index.html", "utf8") },
    { name: "he", url: "https://docs.example/he/" },
  ],
});

console.log(report.status, report.summary);
console.log(bidiProfileMarkdown(report));
```

To reuse an existing Chromium instance, pass `{ browser }` as the second argument. Pass `{ browser: null }` when a run must not start a browser; all checks then report `unknown`.

## What it checks

| Area | Rules | Measurement |
| --- | --- | --- |
| Language and isolation | BP-001, BP-010, BP-011 | Root language and direction, computed isolation, and no invisible bidi controls. |
| Code and punctuation | BP-020, BP-030 | Left-to-right isolated technical elements and isolated opposite-direction quotations. |
| Numerals and calendars | BP-040, BP-041 | One decimal digit script per text node, exact ISO dates, and isolated localized values. |
| Mixed text and reflow | BP-050, BP-060 | Isolated opposite-direction prose and no page overflow at 320 CSS pixels (400% zoom from 1280). |

The JSON result follows [`bidi-profile-report.schema.json`](https://velella.sh/lateen/schema/bidi-profile-report.schema.json). Every page has one result per rule, with `pass`, `fail`, or `unknown`. A failed measurement is `unknown`, not `pass`; any failed rule makes the run `fail`. Reports contain no timestamp, so the same browser behavior produces the same output.

Checks run with JavaScript disabled. Raw HTML runs from an isolated test origin. URL pages can request only their own origin; cross-origin requests are blocked. The checker writes nothing to the site and adds no script, stylesheet, font, or other asset to pages that do not use it.

The passing Persian, Arabic and Hebrew corpus and one failing page per rule live under [`fixtures/bidi-profile`](https://github.com/velella-sh/lateen/tree/main/fixtures/bidi-profile). The installed-package acceptance test runs the complete corpus and a known broken page from a clean project outside the repository.

Explore the [bidirectional text gallery](../bidi-gallery/) for live examples and downloadable light and dark screenshots.
