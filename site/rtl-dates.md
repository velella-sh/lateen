---
title: RTL dates
description: Check Solar Hijri, Hijri and Gregorian date view models, authored precision, UTC determinism and chronological ordering with rtl-dates/v1.
layout: doc
permalink: /rtl-dates/
---

`rtl-dates/v1` checks date view models against independent `Intl.DateTimeFormat` output without a browser. It uses Mizzen's public readiness statuses. The [open specification](https://github.com/velella-sh/lateen/blob/main/spec/rtl-dates/v1.md) defines every `RD-*` rule and measurement.

## Run the contract

```sh
npm install -D @velella/lateen
```

Provide each engine-provided ISO date and the value an implementation rendered from it. English defaults to Gregorian and Latin digits, Persian to Solar Hijri and Extended Arabic-Indic digits, and Arabic to Hijri and Arabic-Indic digits. Regional tags and explicit calendar or numbering-system overrides are supported.

```js
import { rtlDatesMarkdown, runRtlDates } from "@velella/lateen/conformance";

const report = await runRtlDates({
  cases: [{
    name: "persian-nowruz",
    locale: "fa-IR",
    date: "2026-03-21",
    rendered: { datetime: "2026-03-21", text: "۱ فروردین ۱۴۰۵" },
  }],
});

console.log(report.status, report.summary);
console.log(rtlDatesMarkdown(report));
```

A year-only or month-only value keeps its authored precision in both `datetime` and visible text; no day is invented. A complete ISO instant is formatted at its UTC day, so a host time zone cannot move it. Invalid locales, impossible dates and malformed input reject the run.

## Ordering and manual items

An order compares exact case-name sequences against the UTC timeline. Its `direction` is `ltr` or `rtl`, and its `order` is `ascending` or `descending`; RTL presentation never changes chronology. Every item must appear exactly once.

An implementation that cannot map a date uses `rendered: null` with a non-empty `manualReason`. That case is explicitly `unknown`, not silently dropped or marked as passing. A null value without a manual reason fails.

The JSON result follows [`rtl-dates-report.schema.json`](https://velella.sh/lateen/schema/rtl-dates-report.schema.json). The Markdown report is escaped plain text and rejects stale report contracts. Reports have no timestamp and are deterministic for the same input and runtime locale behavior.

This is Node-only tooling. It starts no browser and adds no JavaScript, stylesheet, font or other asset to a site. The passing corpus and one failing input per rule live under [`fixtures/rtl-dates`](https://github.com/velella-sh/lateen/tree/main/fixtures/rtl-dates). Installed-package acceptance runs the public import and TypeScript declarations from a clean project outside the repository.
