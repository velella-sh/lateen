---
title: Family sites
description: The Velella sites built with Lateen, each with its preset and a shot from the family review.
layout: doc
permalink: /family/
---

Every public Velella project documents itself with Lateen. Each card below shows the site's home page
as the latest family review shot it, the preset the site names in `theme.options.preset`, and a link to
the live site. A site uses only presets and theme options: none of them carries its own HTML or CSS, and
`mizzen check` with the [site policy](/standards/) fails a site that does.

::family-sites{from=family-review}

## Where the cards come from

The deploy runs `scripts/family-review.ts` before it builds this site. The script builds each public
site of the network file with the theme at the deployed commit, shoots its pages, and writes
`_data/family-review.json`: one entry for each site with its title, preset, address and home page shot.
The cards above are that file and nothing else, so a new site in the network file appears here after the
next deploy. A build with no review data shows a note instead of an empty list. The full set of shots,
in both themes and at two widths, is at `/redesign/family/` when the deploy has produced one.
