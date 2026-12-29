---
title: Tool island
description: The input, working, result and download interface for a page whose logic is one pure module.
layout: doc
permalink: /components/tool-island/
---

A tool page keeps its logic in one module that takes an input and returns records. The theme draws
everything else: the input fields, the working and cancel states, the result, the files to save and
the shareable address. The module contains no HTML and no CSS.

## Use it

Name the module in the page's front matter, then place the directive where the tool should appear.

```md
---
title: Word counter
tool:
  module: tool/counter.ts
---

:::tool-island{title="Count words" fallback="Run `wc -w` in a terminal." href="/guide/cli/"}
Give the tool a text file, paste text, or open a shared link. Nothing leaves this device.
:::
```

The body of the directive is the description. A page without a `tool` module shows the description only.

| Option | What it does |
| --- | --- |
| `title` | The heading of the tool. The page title when left out. |
| `fallback` | One sentence that says how to do the same thing without JavaScript. |
| `href` | Where that other way lives; a root-relative or http(s) address. |

## What the reader gets

- **Inputs** the module accepts: a file (drag and drop or choose, within the module's size limit),
  pasted text, and an input in the address after `#`.
- **A working state** with **Cancel**, announced in one live region. A cancelled run leaves no result.
- **A result** with a summary, tables grouped as the module groups them, source links, a message for
  no data or an error, and files to save. Focus moves to the result heading.
- **A time slider** when records carry a `timeline`: a list of states, each with an optional start
  month, a label and a tone. The reader picks a month, and each row's state and the count per state
  follow. The data shape is in the result display spec.
- **A tree** when records carry a `tree`: each node lists the records under it, and branches open on
  demand. The tables stay as the list view of the same records.
- **Copy link** after a successful pasted run, when the module accepts the address as input.
- Without JavaScript, the description and the other way stay visible.

Each part of a result and what the theme draws for it is in the
[result display spec](https://github.com/velella-sh/lateen/blob/main/docs/spec/tool-island-ui/v1.md).
