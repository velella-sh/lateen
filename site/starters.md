---
title: Starters
description: Seven complete sites that ship with Lateen, each one built and served here as a live demo.
layout: doc
permalink: /starters/
---

A starter is a complete small site someone copies to begin their own. Lateen ships seven; each one is
built and served below, and the source is the folder linked from its demo.

| Starter | What it is | Demo |
| --- | --- | --- |
| `docs` | A documentation site for one tool: home page, getting started, two reference pages, a changelog and a not-found page. | [/lateen/starters/docs/](https://velella.sh/lateen/starters/docs/) |
| `changelog` | A release notes site for one product: a home page that points at the latest release, a changelog, a versions page, a feed page and a guide to adding a release. | [/lateen/starters/changelog/](https://velella.sh/lateen/starters/changelog/) |
| `data` | A data site for one invented catalogue: record pages, a list page, a timeline, a data explorer and a guide to changing the data. | [/lateen/starters/data/](https://velella.sh/lateen/starters/data/) |
| `report` | A gallery for the latest reporting run, with an archive of dated snapshots and a publishing guide. | [Report demo](https://velella.sh/lateen/starters/report/) |
| `mixed` | A Markdown field guide and a station catalogue with generated record pages. | [Mixed demo](https://velella.sh/lateen/starters/mixed/) |
| `api` | An API reference built from one OpenAPI 3.1 file: an overview page and one page per operation, with an optional Persian language and no request runner. | [/lateen/starters/api/](https://velella.sh/lateen/starters/api/) |
| `blog` | A blog for one writer: a home page, three posts, an archive, author pages and a feed, with an optional Persian language. | [/lateen/starters/blog/](https://velella.sh/lateen/starters/blog/) |

Every demo is a build of the folder in `starters/` at the same commit, with its base set to the demo
path and `noindex` on every page. A starter that fails its check is not published.

## Start from one

```sh
npx mizzen init my-site --theme node_modules/@velella/lateen --starter docs
npx mizzen init my-api --theme node_modules/@velella/lateen --starter api
npx mizzen init my-blog --theme node_modules/@velella/lateen --starter blog
```

The source of each starter is on GitHub: [docs](https://github.com/velella-sh/lateen/tree/main/starters/docs),
[changelog](https://github.com/velella-sh/lateen/tree/main/starters/changelog),
[data](https://github.com/velella-sh/lateen/tree/main/starters/data),
[report](https://github.com/velella-sh/lateen/tree/main/starters/report),
[mixed](https://github.com/velella-sh/lateen/tree/main/starters/mixed),
[api](https://github.com/velella-sh/lateen/tree/main/starters/api), and
[blog](https://github.com/velella-sh/lateen/tree/main/starters/blog).
