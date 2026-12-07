---
title: Reader profile
description: Check landmarks, headings, keyboard focus, reflow, print, no-JavaScript navigation and readable text on any HTML site with reader-profile/v1.
layout: doc
permalink: /reader-profile/
---

`reader-profile/v1` checks whether readers can reach and read an HTML page. It runs against independent HTML as well as a Lateen build; the site does not need Mizzen, a component directive, or a Lateen stylesheet. The [open specification](https://github.com/velella-sh/lateen/blob/main/spec/reader-profile/v1.md) defines every `RP-*` rule and its measurement method.

## Run a profile

Install Playwright and Chromium once in the project that runs the check. Playwright is an optional peer: an unavailable browser produces `unknown`, never a passing result.

```sh
npm install -D @velella/lateen playwright
npx playwright install chromium
```

Pass raw HTML, an `http(s)` URL, or a list of pages. Page names must be unique. URLs must not contain credentials.

```js
import { readFileSync } from "node:fs";
import { readerProfileMarkdown, runReaderProfile } from "@velella/lateen/conformance";

const report = await runReaderProfile({
  pages: [
    { name: "home", html: readFileSync("./dist/index.html", "utf8") },
    { name: "guide", url: "https://docs.example/guide/" },
  ],
});

console.log(report.status, report.summary);
console.log(readerProfileMarkdown(report));
```

To reuse an existing Chromium instance, pass `{ browser }` as the second argument. Pass `{ browser: null }` when a run must not start a browser; all checks then report `unknown`.

## What it checks

| Area | Rules | Measurement |
| --- | --- | --- |
| Landmarks and headings | RP-001, RP-002, RP-010, RP-011 | Main and navigation landmarks, one primary heading, and heading order. |
| Keyboard | RP-020, RP-021 | Tab stops, visible focus, and a first link that skips to main. |
| Reflow and print | RP-030, RP-040 | Horizontal overflow at 320 CSS pixels (400% zoom from 1280), printable main content, and no printed navigation. |
| No JavaScript | RP-050, RP-051 | Readable main text and a real navigation link with scripts off. |
| Reading and direction | RP-060, RP-061, RP-062 | Language, body font size, leading, line length, and declared/computed direction. |
| User preferences | RP-070, RP-071 | Focus in forced colors and no continuing animation in reduced-motion mode. |

The JSON result follows [`reader-profile-report.schema.json`](https://velella.sh/lateen/schema/reader-profile-report.schema.json). Every page has one result per rule, with `pass`, `fail`, or `unknown`. A failed measurement is `unknown`, not `pass`; any failed rule makes the run `fail`. Reports contain no timestamp, so the same browser behavior produces the same output.

Raw HTML runs from an isolated test origin. URL pages can request only their own origin; cross-origin requests are blocked. The checker writes nothing to the site and adds no script, stylesheet, font, or other asset to pages that do not use it.

Each rule has a passing and failing fixture under [`fixtures/reader-profile`](https://github.com/velella-sh/lateen/tree/main/fixtures/reader-profile). The installed-package acceptance test runs the public export against a non-Lateen HTML page in a clean project.
