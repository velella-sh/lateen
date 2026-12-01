---
title: Layouts
description: "The page layouts Lateen provides, and how a page picks one."
layout: doc
permalink: /layouts/
---

## Choosing one

A page picks a layout with `layout` in its front matter, or gets one from `defaults` in the site config. `mizzen build` uses `doc` when neither sets one.

## Reading

| Layout | What it renders |
| --- | --- |
| `doc` | The docs page: header, sidebar, breadcrumb, article, table of contents, pager, and page footer. Front matter `status`, `since`, and `replaced_by` add the page-status banner. |
| `home` | The docs home: a hero, action buttons, and section cards from `hero`, `actions`, and `sections` in front matter. Set `home.specimens: false` to omit the example component strip. |
| `guide` | The task page: the docs shell with a summary bar from `guide.from`, `guide.to`, `guide.time`, and `guide.risk`, reading time, and related guides. [Guide layout](/components/guide/) is a live example. |
| `base` | The document shell: `<head>`, skip link, theme script, and slots for the header, sidebar, main column, aside, and footer. The other layouts build on it; a page does not name it. |

### Sidebar sibling pages

Set `theme.options.navigation.siblings: true` to list the current page's local sibling pages under its
navigation group. The sidebar reads their titles and URLs from the engine's page list and adds only the
pages the navigation does not already show, so existing links, the current-page marker, and the groups'
open/closed behavior are unchanged. Off by default.

```yaml
theme:
  options:
    navigation:
      siblings: true
```

### The page frame

Every reading layout sits in one shell. At 1280 px it is three columns: the sidebar, the article, and the table of contents. The column widths come from the layout tokens, and the side columns are sticky and scroll on their own.

- **Header:** the logo, the section tabs, a search button, the language menu, and the theme toggle, in one line. The "this page has not been translated yet" notice is a bar under the header, not part of it.
- **Below 768 px:** the header becomes a bar with the logo, search, and a menu button. The menu opens a drawer that holds the sidebar, the language and version menus, and the theme control. Escape and the close button leave the drawer, and focus returns to the menu button. Every target is at least 24 px.
- **Below 74 rem:** the table of contents moves above the article as an "On this page" disclosure.
- **Without JavaScript:** the drawer is absent. The header keeps its language menu, and the sidebar shows above the article.
- **Right to left:** the columns, the drawer edge, the chevrons, the arrows, and the reading bar mirror on pages whose `dir` is `rtl`. Code and logos do not mirror.
- **Print:** the shell is hidden and the article prints alone. **Forced colors:** the bar, the menus, and every current marker keep an edge or a filled highlight.

The interface strings are in `i18n/en.json`, `i18n/fa.json`, and `i18n/ar.json`.

## Collections

| Layout | What it renders |
| --- | --- |
| `list` | The list page: a collection's records as a table, cards, or a dated list, with groups, a count, pagination, and an empty note. [List layout](/layouts/list/) is a live example. |
| `record` | One record from a data collection: title, summary, status, a facts panel, and the body's sections. [Record layout](/layouts/record/) is the reference and a live example. |
| `post` | A blog post: the docs shell with the date, author, description, highlighted body, and an archive link. The archive and author pages use `list`. [Blog layout](/layouts/post/) is the reference. |
| `gallery` | The collection page: one responsive card per record, with facet filters, a sort choice, a count, and an empty note. [Gallery layout](/components/gallery/) is a live example. |

## Reference

| Layout | What it renders |
| --- | --- |
| `api` | A hand-written API page: the docs article beside a panel of examples that stays in view on wide screens. [API layout](/layouts/api/) shows it. |
| `api-reference` | One operation of a pinned OpenAPI document: method, path, parameters, request body, responses, schemas, and examples. [API reference layout](/layouts/api-reference/) explains the generated front matter. |
| `api-reference-index` | The generated reference index: the document title, version, description, and grouped operation links. |
| `versions` | The versions index: a page's versions from `site.data.docsVersions` or the `versions` front matter key, each row linked to the same page when it exists and marked with Latest, Deprecated, or Dev in text. |
| `search-results` | Search results, naming the active scope in an empty state and linking the same query in the other scope, plus the [ask your agent](/ask-agent/) section, which hands a question from search to the reader's own agent. |
| `not-found` | The 404 page, with base-aware home and documentation-search links that work without JavaScript. |
| `book` | A navigation section as one printable document: a cover, a contents list, and a chapter for every page. [Print the guide](/print/) shows it. See [Print a section as a book](#print-a-section-as-a-book). |

The `home` layout can also build a showpiece page from a hero, a stat strip, a feature grid, a framed demo, and a closing call to action. [Showpiece home](/showpiece/) is a live example, with every front-matter key and an adoption checklist.

### Print a section as a book

A page with `layout: book` brings one section of the navigation into a single document, to print or to save as a PDF.

```yaml
---
title: Lateen guide
layout: book
permalink: /book/
noindex: true
search: false
book:
  section: Start
  version: "1.0"
---
```

`book.section` is the title of a navigation group, or the titles of nested groups joined by `/` (`Guides/Install`); a list name may come first (`main/Guides`). The layout renders the cover (site title, section title, `book.version` and the build date), the contents with each chapter's `h2` headings, and one chapter for every page of the group in navigation order. A section that is missing, unknown, or empty shows an error to the author in place of the book.

- Ids are prefixed with the chapter, so they are unique across the document.
- A link to another page of the book becomes an anchor inside it, with or without a fragment. Every other link is left absolute, and links in code are not changed.
- The book is `noindex` and carries no search body, so it adds no duplicate results. Set `noindex: true` and `search: false` in the front matter so the sitemap and the index leave it out too.
- Printing works in Chromium and Firefox, left to right and right to left. Page numbers and the running header use named `@page` rules, so other pages print as before. Long code wraps, table headers repeat on every page, and figures stay with their captions.
- The pages of a section that has a book get a plain "Print this section" link in their page tools. A page outside every book has none.

Each layout is `layouts/<name>.ts`; the rules for adding one are in `layouts/README.md`.
