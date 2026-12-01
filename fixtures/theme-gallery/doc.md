---
title: Record a survey
description: Set up a notebook, add a route and write the first reading.
layout: doc
permalink: /doc/
---

A survey is a route with a few stops and a reading at each one. This page walks through one from the empty notebook to the first saved reading, and shows every block the theme draws in an article.

## Set up the notebook

Install the command line tool with the package manager you already use:

:::code-tabs{labels='["npm","pnpm"]'}
```bash
npm install --save-dev fieldnotes
```

```bash
pnpm add --save-dev fieldnotes
```
:::

:::callout{type=note title="Requirements"}
Fieldnotes needs Node 24 or later. Run `node --version` to check.
:::

### Choose a folder

Pick a folder that is safe to commit, then:

1. Create the folder and move into it.
2. Run `fieldnotes init` to write the starting file.
3. Open `fieldnotes.yml` and give the notebook a name.

## Add a route

Each stop has a name, a place and a reading type. Keep the names short, because they appear in every list.

```yaml
route:
  name: North shore
  stops:
    - name: Pier
      reading: tide
    - name: Dunes
      reading: wind
```

The project now looks like this:

:::file-tree{label="Project layout"}
- notebook/
  - **fieldnotes.yml** # the route file
  - readings/
    - 2026-02-10.json
  - images/
:::

::figure{src="images/survey-map.svg" alt="A survey route with four marked stops." caption="The north shore route and its four stops." width=640 height=320}

## Choose a reading type

| Type | Unit | When to use it |
| --- | --- | --- |
| `tide` | metres | A stop beside moving water. |
| `wind` | knots | An open stop with no cover. |
| `soil` | grams | A stop where a jar is filled. |

- Use one type per stop.
- Write the unit once, in the route file.
- Keep a short note beside any odd reading.

:::callout{type=tip title="Read at the same time"}
Two readings at different hours are hard to compare. Pick a time and keep it.
:::

:::callout{type=warning title="Do not edit saved readings"}
A saved reading is the record. Add a new one and mark the old one as replaced.
:::

## Save a reading

```bash
fieldnotes add --stop Pier --value 2.4
```

Run `fieldnotes list` to see the readings in order. The count is `2` after this one, and the newest is first.

:::details{summary="What if the stop name is wrong?"}
The command stops and lists the names it knows. Nothing is written until the name matches.
:::

## Next

Read the [entries API](../api/) or open the [first entry](../record/tide-gauge/).
