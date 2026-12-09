---
title: Personal reading view
description: Find a comfortable way to read, then share a preview.
layout: doc
permalink: /personal-reading-view/
toc: false
---

:::personal-reading-view
## Reading sample

A good documentation page helps you keep your place. Clear headings show where to start, and a comfortable line length makes it easier to follow each paragraph.

Try reading this short passage at a few different sizes. A narrow line can be easier to follow, while relaxed spacing gives each line more room.
:::

## Share your settings

Changes are saved in this browser for reading previews on this site. **Copy preview link** shares the current settings without sending them to the server. Opening a shared preview temporarily overrides your saved settings; changing a control saves the resulting choices. **Reset** restores the defaults.

## Add a reading preview to your docs

Wrap a Markdown sample in a `:::personal-reading-view` block. The sample is readable without JavaScript; the controls are enabled once the browser can use them. Pages without the block do not load its stylesheet or script.

```markdown
:::personal-reading-view
## Reading sample

Your sample text goes here.
:::
```

See the [versioned link contract](https://github.com/velella-sh/lateen/blob/main/docs/spec/personal-reading-view/v1.md).
