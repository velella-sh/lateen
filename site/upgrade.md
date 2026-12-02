---
title: Upgrade guide
description: What changes when a site moves to Lateen 0.2.7 or 0.2.6, with the deprecated tokens, markup changes, new options, and the 0.2.2 to 0.2.3 steps.
layout: doc
permalink: /upgrade/
---

## Upgrade to 0.2.7

Lateen 0.2.7 adds features and removes nothing. A site that bumps the package keeps building, and the deprecated token aliases from 0.2.6 still resolve.

```sh
npm install @velella/lateen@^0.2.7 @velella/mizzen@^0.2.8
```

New options and pages to adopt:

| What | Where |
| --- | --- |
| `theme.options.toc.collapsible` (default `true`) turns the Hide outline row off | [Page outline](/toc/) |
| `layout: book` with `book.section` prints a section as one document | [Book layout](/book/) |
| `social:` in a site now gets a readable default share card for every preset | [Social cards](/social-cards/) |
| The public theme gallery and scorecard | [/themes/](/themes/) and [/scorecard/](/scorecard/) |
| `@velella/lateen/stability` checks a site against the stable theme API | [Theme API stability](/stability/) |

A site that sets the engine's `{.no-toc}` flag or `toc: { min, max }` now lists the same headings in the side outline and the narrow-page disclosure. Deprecated tokens are removed in a later release; move to the replacements in the [token list](#deprecated-token-aliases) when you can.

## Upgrade to 0.2.6

Lateen 0.2.6 redraws the theme's look and adds components, and it keeps every layout, component, option and translation key that a 0.2.5 site uses. A site that only bumps the package keeps building. Its pages look different, and one set of CSS custom properties is deprecated.

```sh
npm install @velella/lateen@^0.2.6 @velella/mizzen@^0.2.8
```

The theme needs Mizzen 0.2.8 or later and declares the theme contract it reads (`contract: { major: 1, minMinor: 1 }`). An engine that implements an older or different contract reports `theme.contract-unsupported` instead of building. Both packages install together with `npm ci` and no config change.

Do these in order:

1. Rebuild and refresh your visual baselines once: the type scale, header, footer, code frames and search all changed.
2. Search your own CSS for the [deprecated tokens](#deprecated-token-aliases) and move to the replacements before they are removed.
3. Read [markup changes](#markup-changes) if your site overrides a unit, ships CSS that targets theme classes, or tests the HTML.
4. Adopt the [new components and options](#new-components-and-options) you want.

### Deprecated token aliases

The design-system tokens in 0.2.6 use one naming scheme: `--palette-*` for the raw palette, `--color-*` for roles. The old names still resolve, each as a one-line pointer to its replacement, so a site that reads one keeps working. They are deprecated in 0.2.6 and **will be removed in 0.2.7**, one release later. `--space-*` and `--radius-*` are tokens, not aliases, and stay. The [token spec](https://github.com/velella-sh/lateen/blob/main/docs/spec/tokens/v1.md) is the source of this list, and [Tokens and options](/tokens/) documents the tokens.

| Deprecated | Use |
| --- | --- |
| `--night`, `--night-raised`, `--sail`, `--sail-soft`, `--mist`, `--mist-edge`, `--foam`, `--foam-sunk`, `--shell`, `--blue`, `--blue-lift`, `--ink` | `--palette-` plus the same name: `--palette-night`, `--palette-night-raised`, `--palette-sail`, `--palette-sail-soft`, `--palette-mist`, `--palette-mist-edge`, `--palette-foam`, `--palette-foam-sunk`, `--palette-shell`, `--palette-blue`, `--palette-blue-lift`, `--palette-ink` |
| `--background`, `--color-background` | `--color-canvas` |
| `--foreground`, `--card-foreground`, `--popover-foreground`, `--secondary-foreground`, `--accent-foreground`, `--color-foreground`, `--color-card-foreground`, `--color-secondary-foreground` | `--color-text` |
| `--card`, `--popover`, `--color-card` | `--color-surface-card` |
| `--primary`, `--color-primary` | `--color-brand` |
| `--primary-foreground`, `--color-primary-foreground` | `--color-on-brand` |
| `--secondary`, `--muted`, `--color-secondary`, `--color-muted` | `--color-surface` |
| `--muted-foreground`, `--color-muted-foreground` | `--color-muted` |
| `--accent`, `--field-a`, `--field-b`, `--glow` | `--color-brand-subtle` |
| `--border`, `--input` | `--color-border` |
| `--ring`, `--color-ring` | `--color-focus` |
| `--link` | `--color-link` |
| `--radius` | `--radius-lg` |
| `--chart-1`, `--chart-2`, `--chart-3` | `--chart-cat-1`, `--chart-cat-2`, `--chart-cat-3` |

Note that `--color-muted` was an alias for a surface and is now the muted text role, and `--color-muted-foreground` points to it. If your CSS reads `--color-muted` as a background, change it to `--color-surface`.

### Markup changes

These change the HTML a page writes. Selectors that target the old markup need an update; text, links and Markdown source are the same.

- **Notice bar.** The untranslated-page notice, the drift banner and the version notice move out of the article into a bar under the header. See [Layouts](/layouts/).
- **Page header.** The breadcrumb, Page tools, title, description and facts sit on one header grid with one divider above the body. Every article layout (changelog, list, gallery, post, blog archive, API reference, guide index) uses it, and Source mode, downloads, subscribe and feeds are in Page tools.
- **Header and footer.** The header is one row with a language menu; on a phone it is one bar with the logo, search and the menu button, and the drawer holds the theme control. The footer sits on the page background with one hairline.
- **Code in one frame.** Code blocks, code tabs, terminal, diff, output and file tree share one frame: a quiet header row with the language or file name and a ghost Copy button. Code tabs act as that header, and diff signs sit in the gutter. The **Wrap lines** toggle is removed, and a long example previews its first lines when closed. See [Code](/components/code/) and [Code tabs](/components/code-tabs/).
- **Steps.** Steps keep their numbers and progress state with the new item spacing. See [Steps](/components/steps/).
- **Field lists.** Facts and key-value rows share the header grid and the key-value markup, with tabular figures. See [Key value](/components/key-value/).
- **Tables.** Figure columns end-align with tabular figures and scroll inside their own frame on small screens.
- **Search.** The dialog has type icons, section paths and designed empty states; the header button is a link to `/search/` that works without JavaScript.
- **API reference.** Examples are grouped as tabs, and the page uses the new header. See [API reference](/layouts/api-reference/).

A site with its own overrides or CSS should run `checkSitePolicy` from `@velella/lateen/visual`. It reports each override with a CSS sidecar, each stylesheet and each inline style the site ships.

### New components and options

| What | Where |
| --- | --- |
| Progress: a number, text and a native `<progress>` bar, from a value, data or segments | [Progress](/components/progress/) |
| Timeline predicted ranges with `predicted` and `confidence` fields | [Timeline](/components/timeline/) |
| Tool island: a `::tool-island` directive for a page whose logic is one Mizzen tool module | [Tool island](/components/tool-island/) |
| Family sites: each family site with its preset, a shot and a link | [Family sites](/family/) |
| Check reports in the doc layout, with findings, comparisons, trends and the public JSON | [Reports](/reports/) |
| Chart options: grouped bars, `format`, `domain`, `reference`, `href`, `missing` and `zoom` | [Charts](/components/charts/) |
| `theme.options.images.zoom: auto` enlarges wide Markdown images; the default is `off` | [Figure](/components/figure/) |
| `checkSitePolicy` and `findUnstyled` exports | `@velella/lateen/visual` |
| The redesign gallery of every layout in both themes, published at [/redesign/](https://velella.sh/lateen/redesign/) | [Visual gates](/visual-gates/) |

### If something looks different

Pages that render differently after the bump are expected: body text is 17px, headings, code frames, header and footer changed. Content, order and links are the same. If a page lost content or a deprecated token stopped working, open an issue with the page and the version you upgraded from. Do not rely on a deprecated token: it will be removed in a later release.

## Upgrade from 0.2.2 to 0.2.3

From 0.2.2 to 0.2.3, Lateen is additive. Every layout, component, option, translation key, and default that a 0.2.2 site uses still works, and a site that only bumps the package renders the same pages.

```sh
npm install @velella/lateen@^0.2.3 @velella/mizzen@^0.2.5
```

The theme needs Mizzen 0.2.5 or later. The engine owns collections, blogs, OpenAPI inputs, blog routes, version routing, and theme overrides; the theme only renders what the engine plans. `npm ci` in a 0.2.2 project installs both without a config change. The base stylesheet and the theme script grow in this release, so a site with a strict byte budget should rerun its own checks.

Everything below is optional. Adopt one section at a time and rebuild.

### New page layouts

| Layout | What it adds | Docs |
| --- | --- | --- |
| `record` | One data record: title, summary, facts, status, body sections, history, calendar, and the record's source position. | [Record layout](/layouts/record/) |
| `list` | A collection index as a table, cards, or a dated list, with groups, counts, pagination, and an empty note. | [List layout](/layouts/list/) |
| `post` | A blog post with the docs shell, date, author, highlighted body, and an archive link. The engine also writes the archive, one page per author, and a feed. | [Blog layout](/layouts/post/) |
| `api-reference`, `api-reference-index` | One OpenAPI operation, and the generated reference index, from a pinned document. | [API reference](/layouts/api-reference/) |
| `gallery` | A collection as a grid of cards with facet filters, a sort choice, and an optional "add yours" card. | [Gallery](/components/gallery/) |
| `guide` | A task page with a summary bar, status, reading time, and related guides. | [Guide layout](/components/guide/) |
| `embedded` | A chrome-free view of one record for an iframe, with a full-page link, no script, and `noindex`. | [Embed example](/embed-example/) |

The `doc`, `tutorial`, `home`, `api`, `changelog`, `versions`, `search-results`, and `not-found` layouts keep their 0.2.2 content and section order. The docs shell gains the page actions, source mode, and search additions described below.

### New page chrome

- **Announcement bar.** `theme.options.announcement` adds a dismissible bar with an `id`, `text`, `href`, and `tone`. See [Tokens and options](/tokens/).
- **Footer and logo.** `theme.options.footer` and `theme.options.logo` add the site footer, its links, and the header mark. `theme.options.favicon` adds the icon links. See [Tokens and options](/tokens/).
- **Network.** `theme.options.network` adds a project switcher, a network footer, and a search scope for a family of sites. See [Network chrome](/components/network/).
- **Feedback.** The "Was this page helpful?" widget is removed in 0.2.4. A `theme.options.feedback` block is still accepted and ignored, so you can delete it at your own pace.
- **Report an issue.** The report link opens a prefilled issue with the page title, address, source, language, and version. Configure it with `theme.options.reportIssue` or `repository.url`. See [Report issue](/components/report-issue/).
- **Edit by heading.** `theme.options.editPage.headingLinks: true` adds a suggest-an-edit link under every heading. See [Tokens and options](/tokens/).
- **Source mode.** A switch shows `file:line` beside every block, remembers the choice, and opens the file in a configured editor. See [Source mode](/source-mode/).
- **Ask your agent.** Search gains an "Ask your agent" row that builds a prompt from the question and the related pages, copies it, or opens a configured provider. See [Ask your agent](/ask-agent/).

### New components

The component reference has the syntax, every option, and a live example for each one.

| Area | Components |
| --- | --- |
| Data views | [Timeline](/components/timeline/), [Compare](/components/compare/), [Data explorer](/components/data-explorer/), [Dated list](/components/dated-list/), [Charts](/components/charts/), [Gallery](/components/gallery/), [Record history](/components/record-history/), [Stale notice](/components/stale-notice/), [Add to calendar](/components/add-to-calendar/), [Related guides](/components/guide/) |
| Status and evidence | [Status and status legend](/components/status/), [Trust panel](/components/trust-panel/), [Drift banner](/components/drift-banner/), [Tested chip](/components/tested-chip/), [Accessibility, performance, and WCAG reports](/components/reports/) |
| Commands and install | [Install tabs and CLI demo](/components/cli-demo/), [Terminal](/components/terminal/), [Output block](/components/output-block/) |
| Embeds and media | [Embed code](/components/embed-code/), [Embed](/components/embed/), [Figure](/components/figure/), [Video](/components/video/) |
| Glossary and terms | [Glossary and inline terms](/components/glossary/) |
| Page tools | [Page tool](/layouts/) inside the docs shell, plus [code annotations](/components/code/) and [Mermaid diagrams](/components/mermaid/) |
| Showpiece home | [Showpiece home](/showpiece/): hero, backdrop, motif, stat strip, feature grid, frame, and call to action |

### Options are now schema-checked

`theme.options` is documented as a JSON Schema at [`schema/options.schema.json`](https://github.com/velella-sh/lateen/blob/main/schema/options.schema.json). It lists every block, its type, and its default. The schema is the complete list; the pages above explain what each unit does with its block.

A site can point an editor at it:

```yaml
# yaml-language-server: $schema=node_modules/@velella/lateen/schema/options.schema.json
theme:
  options: {}
```

### Adopt a starter

The three starters build with 0.2.3 and are updated to the new layouts:

```sh
npx mizzen init my-site --theme node_modules/@velella/lateen --starter data
```

See [Starters](/starters/) for what each one contains.

### For theme authors

This release adds cover for the theme's own work: the [design refinement](/refinement/) rules and tokens, the [visual gates](/visual-gates/), the [performance budget](/performance/) and [accessibility](/accessibility/) reports, the [reports index](/reports/), and theme [overrides](https://github.com/velella-sh/lateen/blob/main/docs/overrides.md). They do not change a site's build.

### If something looks different

A 0.2.2 site is expected to render the same pages. `test/upgrade-0.2.test.ts` builds `fixtures/upgrade-0.2.2/` with this checkout and compares it with the HTML that the `v0.2.2` tag wrote; a difference that is not in its reviewed list fails the test. If your site differs, open an issue with the page and the version you upgraded from.
