---
title: Theme Studio
description: Tune a preset on a live sample, then copy the settings for your docs.
layout: doc
permalink: /theme-studio/
---

::brand-studio

## Share a configuration

Choose **Copy link** to copy a versioned URL for the current preset, colors, fonts, corner radius,
density, and preview mode. The settings live in the URL fragment, so they are not sent to a server.
Opening the link in a clean browser restores the same preview and YAML. If a value is invalid or
unknown, Theme Studio removes it from the URL, restores the remaining valid settings, and explains
what it removed. Existing `?preset=` links continue to work.

## Apply the settings

Merge the generated `preset` and `brand` keys into `theme.options` in your `mizzen.yml`.
Keep any other options already in that file. If you chose a different font, download
the file and put it at the path shown beside the download link, relative to the site root.

The default example uses Harbor:

```yaml
theme:
  options:
    preset: harbor
```

Run `npx mizzen check` from the site folder. See [all five presets](../presets/), [every preset in every layout](../themes/) and the [brand options reference](../brand-options/).
