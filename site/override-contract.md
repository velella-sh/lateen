---
title: Override contract
description: Check component and layout overrides, allowed names, site-contained paths and function exports with override-contract/v1.
layout: doc
permalink: /override-contract/
---

`override-contract/v1` checks a site's existing `theme.overrides` map without editing or forking its theme. The [open specification](https://github.com/velella-sh/lateen/blob/main/spec/override-contract/v1.md) defines every `OC-*` rule. It uses Mizzen's public `ThemeOverridesConfig` and `ReadinessStatus` contracts; it adds no configuration key or browser runtime.

## Check a site

Run the checker in the project that holds the site and its installed theme. No browser is needed.

```js
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { overrideContractMarkdown, runOverrideContract } from "@velella/lateen/conformance";

const themeRoot = dirname(fileURLToPath(import.meta.resolve("@velella/lateen/package.json")));
const report = await runOverrideContract({ siteRoot: resolve("site"), themeRoot });

console.log(report.status, report.summary);
console.log(overrideContractMarkdown(report));
```

The checker reads `site/mizzen.yml`, discovers the installed theme's component and layout names, and imports only override files whose paths stay inside the site. It writes nothing, starts no browser, and makes no network requests.

## Configuration and rendering

```yaml
theme:
  name: "@velella/lateen"
  overrides:
    components:
      related-guides: overrides/related-guides.ts
    layouts:
      doc: overrides/doc.ts
```

An override replaces the whole named unit. Every unit not listed remains the theme's. A broken override is an error, not a silent fallback. Layout helper slots are not additional override names; a layout replacement owns the slots it places. An optional `<file>.css` sidecar supplies the replacement's CSS, and this contract adds no client island.

Build the same site normally after checking it:

```sh
npx mizzen build site --out dist
```

## Rules and diagnostics

| Rule | Check | Failure diagnostic |
| --- | --- | --- |
| OC-001 | The existing override config has the public shape. | `overrides.invalid-config` |
| OC-002 | No component or layout name is repeated in its YAML map. | `overrides.invalid-config` |
| OC-010 | The component or layout exists in the selected theme. | `overrides.unknown-unit` |
| OC-020 | The module path is relative and remains inside the site after symlinks. | `overrides.outside-site` |
| OC-021 | The contained module is an existing regular file. | `overrides.missing-file` |
| OC-022 | The module loads and default-exports a function. | `overrides.invalid-export` |

The JSON result follows [`override-contract-report.schema.json`](https://velella.sh/lateen/schema/override-contract-report.schema.json). Checks are `pass`, `fail`, or `unknown`; a check prevented by an earlier error is `unknown`, never a pass. Reports contain no timestamp or absolute machine path, and Markdown output escapes configured names and messages.

The passing and failing sites under [`fixtures/override-contract`](https://github.com/velella-sh/lateen/tree/main/fixtures/override-contract) cover every rule. The installed-package acceptance test also builds an external site and verifies both the selected overrides and the unchanged theme fallback.
