---
title: What's changed
description: See the pages added, removed, moved, and modified between two documentation builds.
layout: doc
permalink: /whats-changed/
---

This example uses illustrative builds to show how a comparison reads.

::whats-changed-story{local=true}

## Publish a comparison

Generate the report from two public builds built for the same site URL and base path using
[Mizzen's site diff](https://velella.sh/mizzen/site-diff/) (Mizzen 0.2.9 or newer). With Lateen installed as your theme, run:

```sh
npx mizzen diff baseline-build current-build --format json > site/_data/site-diff.json
```

Add `site/whats-changed.md`:

```markdown
---
title: What's changed
layout: doc
permalink: /whats-changed/
---

::whats-changed-story{local=true}
```

Build and publish as usual. The public artifact is the static HTML report at `/whats-changed/`, under
your site's base path if it has one. The directive reads the official `site-diff.schema.json` v1
format from `_data`; new fields are ignored. The page does not need to publish or fetch the input JSON.
For permanent links to individual comparisons, give each archived report its own permalink and
use `::whats-changed-story{from=release-diff}` to read `_data/release-diff.json` on that page.

## What stays in this browser

With `local=true`, a browser remembers the head build of the live report. If the saved build matches
the next report's baseline, the page marks that report as changes since the last visit. A first visit,
blocked storage, or an older build outside the available comparison leaves the public report as is.
Mizzen's output describes one pair of builds; the theme cannot show a comparison for a skipped build
without a public report for that pair. Leave `local` off on archived comparisons.

The saved build is never added to links or sent over the network. The report itself works without JavaScript.
