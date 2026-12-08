---
title: Localization contract
description: Check English, Persian and Arabic message catalogs, plurals, numerals, direction, interpolation and explicit author-content fallback with localization-contract/v1.
layout: doc
permalink: /localization-contract/
---

`localization-contract/v1` checks UI catalogs and expected reader-visible output without a browser. It uses the existing i18n catalog schema and Mizzen's public readiness statuses. The [open specification](https://github.com/velella-sh/lateen/blob/main/spec/localization-contract/v1.md) defines every `LC-*` rule and measurement.

## Run the contract

```sh
npm install -D @velella/lateen
```

Provide English, Persian and Arabic catalogs, then name the outputs an implementation must produce. A counted case reads the plural key selected by `Intl.PluralRules`; `{n}` receives the locale-formatted count.

```js
import { localizationContractMarkdown, runLocalizationContract } from "@velella/lateen/conformance";

const report = await runLocalizationContract({
  catalogs: [
    { locale: "en", messages: { items_one: "{n} item", items_other: "{n} items" } },
    { locale: "fa", messages: { items_one: "{n} مورد", items_other: "{n} مورد" } },
    { locale: "ar", messages: { items_one: "{n} عنصر", items_other: "{n} عنصر" } },
  ],
  cases: [{
    name: "english-one",
    locale: "en",
    key: "items",
    count: 1,
    expected: { text: "1 item", plural: "one", direction: "ltr" },
  }],
});

console.log(report.status, report.summary);
console.log(localizationContractMarkdown(report));
```

A missing key, missing placeholder value, wrong plural, wrong digits, wrong direction or mismatched output is a failed check. Invalid or unsupported locales and malformed public input reject the run. UI messages do not silently fall back to English, the key itself, or another plural form.

## Author content fallback

UI catalog completeness is different from an untranslated page or title. `authorStrings` records that difference explicitly:

```js
const authorStrings = [{
  name: "untranslated-guide",
  requestedLocale: "fa",
  contentLocale: "en",
  sourceText: "Installation",
  text: "Installation",
  direction: "ltr",
  fallback: true,
}];
```

Fallback must be marked, preserve the author's text, and use the actual content language's direction. A Persian page request rendering this English string therefore records `fallback: true` and `direction: "ltr"`; it must not pretend the string is Persian.

The JSON result follows [`localization-contract-report.schema.json`](https://velella.sh/lateen/schema/localization-contract-report.schema.json). The Markdown report is escaped plain text and rejects stale report contracts. Reports have no timestamp and are deterministic for the same input and runtime locale behavior.

This is Node-only tooling. It starts no browser and adds no JavaScript, stylesheet, font or other asset to a site. The passing corpus and one failing input per rule live under [`fixtures/localization-contract`](https://github.com/velella-sh/lateen/tree/main/fixtures/localization-contract). Installed-package acceptance runs the public import and TypeScript declarations from a clean project outside the repository.
