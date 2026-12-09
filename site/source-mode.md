---
title: Source mode
description: Show where every block came from, with a file and line beside it, and open it in an editor or on the forge.
layout: doc
permalink: /source-mode/
---

Source mode puts a `file:line` label beside every block that has a known position: a code fence, a
status, a record fact, a component that keeps its source span. Each label copies the position, and,
when the site names a repository or an editor template, links the same lines there.

Use the Source mode switch above the page content or choose “Source mode” in the command palette.
The choice is remembered per browser. Labels appear beneath the blocks they describe.

While the mode is on, the switch shows its pressed state and a small bar adds the number of sourced
blocks with one Exit control, so the mode and the way out are both visible at a glance. Press Escape
to leave the mode from anywhere on the page, or press the switch again.

## Live example

This page is the example. Turn on Source mode to see the file and line next to the code fence below. The switch is hidden until the island runs, so a reader without JavaScript never sees a
control that would do nothing.

```ts
export const answer = 42;
```

## Options

| Option | What it does |
| --- | --- |
| `theme.options.sourceMode.editor` | URL template for opening a block in a local editor. Must include `{path}`; `{line}` and `{column}` are optional. Only editor-handler schemes such as `vscode`, `cursor`, `zed`, `idea`, and `subl` are accepted; `http`, `https`, `javascript`, `data`, and `file` are rejected. |
| `repository.url` | The forge the labels link to. GitHub and GitLab URLs get line links; any other host gets no link. |
| `repository.branch` | The branch the forge links point at. |

The first time an editor link is used, the reader gives the folder of their checkout; it is kept in
local storage and never sent anywhere. Without a template, a repository, or that folder, the label is
still a copy button.

## Without JavaScript

The server hides the switch, adds no labels, and leaves the page exactly as it is. The `?source=<file>:<line>`
query turns the mode on and focuses the block at that position when the island runs; without it, the
page simply opens at the top.

## Share a source-to-agent demo

The [source-to-agent demo](/source-to-agent-demo/#source-to-agent-demo) is a shareable static HTML
example. The directive renders the selected text, the exact prompt, and a read-only preview of adding
a Node.js requirement comment above that text. It never contacts an agent or applies an edit.

With Lateen installed, use `:::source-to-agent-demo{lines="6" sha256=…}` around a published shell
example on a public documentation page. `lines` counts from 1 in the page's Mizzen Markdown twin
(including blank lines, excluding front matter); use `start-end` for a range. Pin `sha256` to the
selected UTF-8 text with LF between lines and no added trailing newline. Check the published twin
to confirm the coordinates. If the range or digest no longer matches, the demo withholds both the
prompt and preview. Keep at most 20 lines and 4,000 characters in the selection. Use a page without
private or audience-restricted blocks: Mizzen filters those blocks from rendered HTML, and the demo
does not read selections from a Markdown twin that may still carry their source.

## Accessibility

The switch is a button with `aria-pressed`, the label actions are buttons and links with their own
names, and every change is announced in a live region in the page language. The labels are decorative
for the article text and are neither focusable nor read until the mode is on; the active bar and its
Exit control are `hidden` while the mode is off, so they stay out of the tab order too.
