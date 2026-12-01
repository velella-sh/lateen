---
title: Share cards
description: Every page gets a share card drawn from the theme's templates, in the colours of your preset, in Latin, Arabic and Hebrew scripts.
layout: doc
permalink: /social-cards/
---

A share card is the 1200 by 630 picture that a chat or a feed shows when someone links a page. Mizzen draws one per page from an SVG template. Lateen ships the templates, the fonts and the colours, so a site that turns cards on gets a readable card on any preset without writing a template.

## Turn cards on

Add `social` to `mizzen.yml`. An empty mapping is enough.

```yaml
social: {}
```

Every page now gets the `default` card. A page picks another card with `social:` in its front matter, and `social: false` turns its card off.

## The four cards

| Template | For | Look |
| --- | --- | --- |
| `default` | Any page | Section, title, description and site name on the canvas. |
| `doc` | Documentation pages | The same slots as `default`; name it to make the choice explicit. |
| `record` | A record from a collection | A raised sheet with a brand hairline above the title. |
| `home` | The home page | The brand colour as the background, with the title and description centered. |

The card fills `title`, `description` and `site` for you. It also reads `section` from a page's front matter, so `section: Guides` adds a small label above the title.

## Colours follow your preset

The card is always drawn in the light scheme, because it is read as a small picture on a page you do not control. Its colours are the same design tokens the page uses (canvas, raised surface, heading, muted, border, brand and on-brand), resolved from `theme.options.preset` and `theme.options.brand`. Change the preset and every card changes with it. The theme checks that the text and the footer reach a contrast ratio of at least 4.5 to 1 on every preset.

## Scripts and directions

The cards carry three bold fonts, each subset to what a title needs: Manrope for Latin, Vazirmatn for Arabic script, so Persian and Arabic titles draw too, and Noto Sans Hebrew. The three together add about 50 KB to the package. A right-to-left title starts on the right, and the shapes are symmetric, so no card needs mirroring.

A title that does not fit in two lines shrinks first, then ends with an ellipsis, and the build prints `social.truncated`. A glyph that none of the fonts has prints `social.missing-glyph`.

## Use a card of your own

A template in the site's `_templates/social/` wins over the theme's template of the same name. Copy one from the theme's `social/` folder, change it, and keep the `token(...)` colours so that it follows the preset.
