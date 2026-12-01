---
title: Stability
description: What Lateen promises about its options, components, layouts and tokens, how an item moves from experimental to stable, how a removal is announced, and how a site checks which of those it uses.
layout: doc
permalink: /stability/
---

Every option, component, prop, layout, chrome unit, CSS custom property and package export that a site can name has one level. The levels and the rules that govern them are an open specification, [Lateen theme API stability, version 1](https://github.com/velella-sh/lateen/blob/main/spec/theme-api/v1.md). Each rule has an ID that starts with `TA-`, and the checker names that ID in what it reports.

## The three levels

| Level | Promise |
| --- | --- |
| `stable` | Changes only after one release in which it is deprecated, with a replacement and a removal release named (TA-010, TA-021). |
| `experimental` | May change or go in any release (TA-011). A new item starts here (TA-002). |
| `internal` | Exists for the theme itself. A site should not use it (TA-012). |

## A deprecated item keeps working

A deprecated item still works until the release that removes it. The build prints one warning for it, once per build, with the replacement and the release that removes it (TA-020). The 0.2.6 token aliases such as `--night` are the current example: they resolve to `--palette-night` and go in 0.2.7. The [upgrade guide](/upgrade/#deprecated-token-aliases) lists them all.

## The API report

The package ships `api/lateen.api.json`, generated from the code and committed with it. Each release links its own copy, so you can read the promise of the version you run. The report for this release is at `https://github.com/velella-sh/lateen/blob/v0.2.6/api/lateen.api.json`; replace `v0.2.6` with the tag of the version you use. The tests fail when the file is stale, and a pull request that removes a stable item without a deprecation record fails CI (TA-003, TA-010).

## Check your site

The checker reads your `mizzen.yml`, your Markdown and your override files, compares them with the API report of the installed package, and changes nothing. It needs no build and no engine.

```js
import { checkSite } from "@velella/lateen/stability";

const report = checkSite("./my-site");
console.log(report.summary);
for (const finding of report.findings) console.log(finding.rule, finding.item, finding.file, finding.message);
```

The result is JSON that follows [`stability-report.schema.json`](https://velella.sh/lateen/schema/stability-report.schema.json). A finding does not fail anything on its own: your site decides what it accepts. A deprecated or internal item is the usual reason to fail a check, and an experimental one is the usual reason to read the changelog before upgrading.

| Rule | Reported when |
| --- | --- |
| TA-011 | The site uses an experimental item. |
| TA-012 | The site uses an internal item. |
| TA-022 | The site uses a deprecated item. The finding carries the replacement and the removal release. |
| TA-032 | An option or override name is not in the API report. |
