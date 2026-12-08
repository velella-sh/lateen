---
title: Public report profile
description: Read an independent Mizzen ReportSet with explicit pass, fail, unknown, not-run, stale and not-applicable semantics using public-report-profile/v1.
layout: doc
permalink: /public-report-profile/
---

`public-report-profile/v1` reads an existing public check report without treating missing execution or evidence as success. The producer does not need Lateen or Mizzen; only the reader installs Lateen. The [open specification](https://github.com/velella-sh/lateen/blob/main/spec/public-report-profile/v1.md) defines every `PRP-*` rule and all six result states.

## Read a report

Pass untrusted JSON in Mizzen's official `ReportSet` version 1 format, the expected scope and check IDs, and any explicit not-applicable checks. No browser or network access is needed.

```js
import { readFileSync } from "node:fs";
import { publicReportProfileMarkdown, runPublicReportProfile } from "@velella/lateen/conformance";

const report = await runPublicReportProfile({
  report: JSON.parse(readFileSync("./report-set.json", "utf8")),
  scope: "docs-en",
  revision: "0123abcd",
  checks: ["links", "headings", "print"],
  notApplicable: ["print"],
  asOf: "2026-12-08",
  maxAgeDays: 14,
});

console.log(report.status, report.summary);
console.log(publicReportProfileMarkdown(report));
```

The checker validates the input with the official schema installed with Mizzen. Run IDs and check IDs must be unique, comparisons must name existing runs, and evidence must use HTTPS URLs without credentials. `notApplicable` must be a subset of `checks`.

## Result semantics

| State | What it means |
| --- | --- |
| `pass` | The check passed with complete coverage, evidence, matching scope and requested revision, and satisfied freshness. |
| `fail` | A current, in-scope check failed. |
| `unknown` | The result is unknown, or a claimed pass lacks evidence, complete coverage, or a usable recording date. |
| `not-run` | An expected check is absent or the producer skipped it. |
| `stale` | Scope or requested revision differs, or the recording is older than `maxAgeDays`. |
| `not-applicable` | The caller explicitly declared the check not applicable and no current failure contradicts it. |

`asOf` and `maxAgeDays` must be supplied together. Age is measured in whole UTC calendar days; the reader never uses the wall clock. Omit both when no freshness limit applies. Extra reported checks remain in the result, so an unexpected failure cannot disappear.

The JSON result follows [`public-report-profile-report.schema.json`](https://velella.sh/lateen/schema/public-report-profile-report.schema.json). Markdown renders the same view model as escaped plain text and does not reproduce evidence URLs. This is Node-only tooling and adds no script, stylesheet, font, or other asset to a site.

The independent passing and failing reports live under [`fixtures/public-report-profile`](https://github.com/velella-sh/lateen/tree/main/fixtures/public-report-profile). The installed-package acceptance test reads one from a clean project and verifies that removing its evidence changes the result to `unknown`, never `pass`.
