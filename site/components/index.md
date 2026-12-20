---
title: Components
description: Markdown syntax, options, and live examples for every Lateen component.
layout: doc
permalink: /components/
redirect_from:
  - /blocks/
  - /blocks/audio/
  - /blocks/chart/
  - /blocks/citation/
  - /blocks/compare/
  - /blocks/download/
  - /blocks/gallery/
  - /blocks/hero/
  - /blocks/logos/
  - /blocks/people/
  - /blocks/pricing/
  - /blocks/pull-quote/
  - /blocks/stats/
  - /blocks/testimonial/
  - /blocks/timeline/
---

## In the library

<div class="component-directory">

| Component | Use it for |
| --- | --- |
| [Abbreviation](./abbr/) | An abbreviation with its explanation, for keyboard, touch, no JavaScript and print. |
| [Add to calendar](./add-to-calendar/) | Download a record's `.ics` file or subscribe to its calendar. |
| [Badge](./badge/) | A short status label, such as a version or a beta marker. |
| [Bleed](./bleed/) | A block that uses the space beside the article column on wide screens. |
| [Button](./button/) | A link drawn as a button, with a primary and a secondary look. |
| [Callout](./callout/) | A note, tip, important point, warning, or caution. |
| [Cards](./cards/) | A responsive grid of linked cards, used by the home layout. |
| [Changelog entry](./changelog-entry/) | One release with a version, a date, and categories. |
| [Charts](./charts/) | Bar, stacked bar, and line charts drawn at build time, with their values in a table. |
| [Citation](./citation/) | A copyable citation with the work's title, address, and available source and date. |
| [CLI demo](./cli-demo/) | A terminal session and an install command as fixed, copyable text. |
| [Code](./code/) | Code highlighted at build time, with a copy button when JavaScript runs. |
| [Code tabs](./code-tabs/) | The same example in several languages or package managers, as tabs. |
| [Compare](./compare/) | Records side by side, with the differing rows marked. |
| [Data explorer](./data-explorer/) | Search, filter, and sort a collection in the browser, with a search page fallback. |
| [Dated list](./dated-list/) | Records grouped by month in the site's calendar. |
| [Details](./details/) | A native disclosure that the reader can open and close. |
| [Diff block](./diff-block/) | Added, removed, and context lines, with a copy of the new file. |
| [Drift banner](./drift-banner/) | A warning above a page whose documentation has drifted from the code. |
| [Embed](./embed/) | A video or another page in a lazy iframe. |
| [Embed code](./embed-code/) | The snippet that embeds one of this site's pages elsewhere, with a preview. |
| [Endpoint](./endpoint/) | An HTTP method, path, parameters, and body for API reference pages. |
| [Figure](./figure/) | An image with alt text, a caption, and a credit, in light and dark. |
| [File tree](./file-tree/) | A folder structure with a note per entry. |
| [Gallery layout](./gallery/) | A collection as cards, with facet filters, a sort choice, a count, and an empty note. |
| [Glossary](./glossary/) | Every term as a lettered list, and inline terms that open their definition in place. |
| [Guide layout](./guide/) | A layout for step-by-step guides, with a summary bar and related guides. |
| [Heading anchor](./heading-anchor/) | A link icon on every h2 to h4, added automatically. |
| [Icon](./icon/) | An icon from the bundled Lucide set, inline in running text. |
| [Kbd](./kbd/) | A keyboard key or key combination. |
| [Key-value list](./key-value/) | Properties, options, or metadata as a two-column list of keys and values. |
| [Link card](./link-card/) | One link that reads as a card, for next steps and related pages. |
| [MCP connection](./mcp-connect/) | Copyable local, read-only Mizzen MCP setup commands. |
| [Mermaid](./mermaid/) | A Mermaid diagram rendered to inline SVG at build time, with its source kept. |
| [Network chrome](./network/) | A project switcher, a network footer, and a scope choice for a site in a network. |
| [OS tabs](./os-tabs/) | Install instructions grouped by operating system, defaulting to the reader's system. |
| [Output block](./output-block/) | The result of a command, apart from the command above it. |
| [Page status](./page-status/) | An experimental, beta, or deprecated banner from front matter. |
| [Preset preview](./preset-preview/) | One preset of the theme in its own scoped block, with the options to copy. |
| [Progress](./progress/) | A number, text and a bar for progress, from a value, from data, or in several segments. |
| [Reading time](./reading-time/) | A chip under the title with the page's reading time and word count. |
| [Record history](./record-history/) | A record's own change events, newest first, with old and new values. |
| [Report issue](./report-issue/) | A prefilled link that opens an issue for the current page. |
| [Reports](./reports/) | An accessibility report, a performance budget, and the WCAG checklist, from site data. |
| [Schema table](./schema-table/) | A JSON Schema from `_data` as a table of properties. |
| [Stale notice](./stale-notice/) | A caution note under the title when a page's covered files changed since its review. |
| [State](./state/) | What a page shows when it is empty, failed, or not found, with a way forward. |
| [Status](./status/) | A short status label with a tone and icon, and a legend of the site's status values. |
| [Status banner](./status-banner/) | A page-level deprecated, experimental, or old-version banner, with a replacement link. |
| [Steps](./steps/) | A numbered sequence or tutorial. |
| [Symbol popover](./symbol-popover/) | A symbol whose signature and reference page appear on hover or focus. |
| [Table](./table/) | Markdown tables in a labelled, keyboard-scrollable region. |
| [Tabs](./tabs/) | Any sections as tabs, following one chosen label across the page and later pages. |
| [Tags](./tags/) | A wrapping list of tag chips, as links or plain text. |
| [Terminal](./terminal/) | A shell session with commands and their output. |
| [Tested chip](./tested-chip/) | The pass or fail result of a page's examples, next to a code block. |
| [Timeline](./timeline/) | Rows on one time axis, with phases, status tones, and a readable table. |
| [Trust panel](./trust-panel/) | A chip under the title that opens the page's trust level, examples, drift, reviewer, and actions. |
| [Variables form](./variables-form/) | Inputs that fill a page's code-example variables with the reader's own values. |
| [Version badge](./version-badge/) | A version badge that says when a feature was added, changed, or removed. |
| [Version diff](./version-diff/) | A section-by-section comparison of two versions, with a text label for every change. |
| [Video](./video/) | A click-to-load video with a poster and a link that works without JavaScript. |

</div>

## Using directives

A container directive (`:::name` … `:::`) wraps a Markdown body. A leaf directive (`::name`) stands alone on its own line. Set component options as attributes, for example `:::callout{type=warning}`. Mizzen resolves the directive name to the matching folder under `components/`.

Use [Source mode](/source-mode/) to see the file and line for each block. Customize the theme with [Brand options](/brand-options/) or start with one of the [Presets](/presets/).

## Code tabs

Run the docs locally with your preferred package manager.

:::code-tabs{labels='["npm","pnpm","yarn"]'}
```bash
npx mizzen dev .
```

```bash
pnpm exec mizzen dev .
```

```bash
yarn mizzen dev .
```
:::
