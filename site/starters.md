---
title: Starters
description: Explore the sites that ship with Lateen, with a live demo and copyable configuration for each starter.
layout: doc
permalink: /starters/
---

Open a live demo to explore a starter, or copy its create command and configuration to build your own site.
Run the commands from a project with [Mizzen and Lateen installed](/install/).

## API reference

An API reference built from one OpenAPI 3.1 file: an overview page and one page per operation. It has no request runner.

![Homepage of the api starter](/lateen/starter-previews/api.webp)

[Open the api live demo](https://velella.sh/lateen/starters/api/) · [Browse api source](https://github.com/velella-sh/lateen/tree/main/starters/api)

### Create a api site

```sh
npx mizzen init my-api --theme node_modules/@velella/lateen --starter api
```

<details>
<summary>View the api configuration</summary>

```yaml
# An API reference for an invented service, read by Mizzen. Replace the title, url, and repository.
title: Buoy API
description: Buoy is an invented tide-reading API, used here to show a complete API reference site.
lang: en
url: https://example.com
base: ""
languages:
  - code: en
    name: English
    prefix: ""
  - code: fa
    name: فارسی
    prefix: /fa
navigation: _data/navigation.yml
search: { text: 300 }
apiReference:
  source: openapi.yaml
  path: /reference/
repository:
  url: https://github.com/example/buoy
  branch: main
  dir: ""
theme:
  name: "@velella/lateen"
  options:
    footer:
      copyright: "© Example"
      license: "MIT license"
```

</details>

## Blog

A blog for one writer: a home page, three posts, an archive, author pages and a feed, with no comment system and no external script.

![Homepage of the blog starter](/lateen/starter-previews/blog.webp)

[Open the blog live demo](https://velella.sh/lateen/starters/blog/) · [Browse blog source](https://github.com/velella-sh/lateen/tree/main/starters/blog)

### Create a blog site

```sh
npx mizzen init my-blog --theme node_modules/@velella/lateen --starter blog
```

<details>
<summary>View the blog configuration</summary>

```yaml
# A blog for an invented writer, read by Mizzen. Replace the title, url, and repository.
title: Saltmarsh Notes
description: Saltmarsh Notes is an invented blog, used here to show posts, an archive, authors and a feed.
lang: en
url: https://example.com
base: ""
languages:
  - code: en
    name: English
    prefix: ""
  - code: fa
    name: فارسی
    prefix: /fa
navigation: _data/navigation.yml
search: { text: 300 }
blog:
  posts: posts
  route: blog
  archive: archive
  authors: true
  feed: true
  pageSize: 10
repository:
  url: https://github.com/example/saltmarsh
  branch: main
  dir: ""
theme:
  name: "@velella/lateen"
  options:
    footer:
      copyright: "© Example"
      license: "CC BY 4.0"
```

</details>

## Changelog

A release notes site for one product: a home page that points at the latest release, a changelog, a versions page, a feed page and a guide to adding a release.

![Homepage of the changelog starter](/lateen/starter-previews/changelog.webp)

[Open the changelog live demo](https://velella.sh/lateen/starters/changelog/) · [Browse changelog source](https://github.com/velella-sh/lateen/tree/main/starters/changelog)

### Create a changelog site

```sh
npx mizzen init my-changelog --theme node_modules/@velella/lateen --starter changelog
```

<details>
<summary>View the changelog configuration</summary>

```yaml
# A changelog site for an invented product, read by Mizzen. Replace the title, url, and repository.
title: Tidewater
description: Tidewater is an invented product, used here to show a complete changelog site.
lang: en
url: https://example.com
base: ""
search: { text: 300 }
repository:
  url: https://github.com/example/tidewater
  branch: main
  dir: ""
theme:
  name: "@velella/lateen"
  options:
    footer:
      copyright: "© Example"
      license: "MIT license"
```

</details>

## Data

A data site for one invented catalogue: record pages, a list page, a timeline, a data explorer and a guide to changing the data.

![Homepage of the data starter](/lateen/starter-previews/data.webp)

[Open the data live demo](https://velella.sh/lateen/starters/data/) · [Browse data source](https://github.com/velella-sh/lateen/tree/main/starters/data)

### Create a data site

```sh
npx mizzen init my-data --theme node_modules/@velella/lateen --starter data
```

<details>
<summary>View the data configuration</summary>

```yaml
# A catalogue site for an invented field-kit collection, read by Mizzen. Replace the title, url, data, and statuses.
title: Driftwood
description: Driftwood is an invented field-kit catalogue, used here to show a complete data site.
lang: en
url: https://example.com
base: ""
search: { text: 300 }
repository:
  url: https://github.com/example/driftwood
  branch: main
  dir: ""
collections:
  kits:
    source: _data/kits.yml
    id: id
    template: _templates/kit.md
    permalink: /kits/{id}/
    schema: _data/kits.schema.json
    dates: [added, updated]
    references:
      companions: kits
    lifecycle:
      field: status
      states: [in-service, maintenance, retired]
      retired: [retired]
      replacement: replaced_by
      url: retain
    views:
      notes:
        template: _templates/kit-notes.md
        permalink: /kits/{id}/notes/
    search:
      filters: [category, status]
      sort: [updated]
    changelog:
      track: [status]
      pages: true
    index:
      fields: [id, name, category, status, updated, weight_grams, pieces]
calendars:
  kit-updates:
    collection: kits
    events:
      - name: update
        field: updated
        title: "{name} updated"
feeds:
  kit-updates:
    collection: kits
    title: Driftwood kit updates
    date: updated
    formats: [atom, rss, json]
theme:
  name: "@velella/lateen"
  options:
    status:
      values:
        in-service:
          tone: positive
          label: In service
          description: Ready to pack and use.
        maintenance:
          tone: caution
          label: Needs care
          description: Usable, but a part needs attention.
        retired:
          tone: neutral
          label: Retired
          description: Kept for the record only.
    footer:
      copyright: "© Example"
      license: "MIT license"
```

</details>

## Documentation

A documentation site for one tool: home page, getting started, two reference pages, a changelog and a not-found page.

![Homepage of the docs starter](/lateen/starter-previews/docs.webp)

[Open the docs live demo](https://velella.sh/lateen/starters/docs/) · [Browse docs source](https://github.com/velella-sh/lateen/tree/main/starters/docs)

### Create a docs site

```sh
npx mizzen init my-docs --theme node_modules/@velella/lateen --starter docs
```

<details>
<summary>View the docs configuration</summary>

```yaml
# A documentation site for an invented tool, read by Mizzen. Replace the title, url, and repository.
title: Sandbar
description: Sandbar is an invented task runner, used here to show a complete documentation site.
lang: en
url: https://example.com
base: ""
languages:
  - code: en
    name: English
    prefix: ""
  - code: fa
    name: فارسی
    prefix: /fa
  - code: ar
    name: العربية
    prefix: /ar
search: { text: 300 }
repository:
  url: https://github.com/example/sandbar
  branch: main
  dir: ""
theme:
  name: "@velella/lateen"
  options:
    footer:
      copyright: "© Example"
      license: "MIT license"
```

</details>

## Guide and catalogue

Markdown documentation next to a catalogue generated from data.

![Homepage of the mixed starter](/lateen/starter-previews/mixed.webp)

[Open the mixed live demo](https://velella.sh/lateen/starters/mixed/) · [Browse mixed source](https://github.com/velella-sh/lateen/tree/main/starters/mixed)

### Create a mixed site

```sh
npx mizzen init my-mixed --theme node_modules/@velella/lateen --starter mixed
```

<details>
<summary>View the mixed configuration</summary>

```yaml
title: Juniper station guide
description: A Markdown guide and a data catalogue for an invented observation network.
lang: en
url: https://example.com
base: ""
languages:
  - { code: en, name: English, prefix: "" }
  - { code: fa, name: فارسی, prefix: /fa }
  - { code: ar, name: العربية, prefix: /ar }
collections:
  stations:
    source: _data/stations.yml
    template: _templates/station.md
    permalink: /stations/{id}/
theme:
  name: "@velella/lateen"
```

</details>

## Periodic report

A gallery for the latest reporting run, dated snapshots, and an archive.

![Homepage of the report starter](/lateen/starter-previews/report.webp)

[Open the report live demo](https://velella.sh/lateen/starters/report/) · [Browse report source](https://github.com/velella-sh/lateen/tree/main/starters/report)

### Create a report site

```sh
npx mizzen init my-report --theme node_modules/@velella/lateen --starter report
```

<details>
<summary>View the report configuration</summary>

```yaml
title: Tidemark report
description: Invented monthly measurements from a coastal monitoring team.
lang: en
url: https://example.com
base: ""
languages:
  - { code: en, name: English, prefix: "" }
  - { code: fa, name: فارسی, prefix: /fa }
  - { code: ar, name: العربية, prefix: /ar }
collections:
  current:
    source: _data/2026-06.yml
    search:
      filters: [station]
      sort: [samples]
  may:
    source: _data/2026-05.yml
outputs: { check-report: true }
theme:
  name: "@velella/lateen"
```

</details>
