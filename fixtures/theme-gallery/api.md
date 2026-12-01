---
title: Entries API
description: Read and write the entries of a notebook over HTTP.
layout: api
permalink: /api/
examples:
  - title: Read one entry
    lang: bash
    code: |
      curl https://example.com/api/entries/tide-gauge
  - title: Response
    lang: json
    code: |
      {
        "id": "tide-gauge",
        "name": "Tide gauge",
        "readings": 62
      }
---

The entries API returns the notebook's entries as JSON. Every request is read-only unless it says otherwise.

## Read an entry

:::endpoint{method=get path="/api/entries/{id}" parameters='[{"name":"id","type":"string","required":true,"description":"The entry id."}]'}
Returns one entry with its latest reading count.
:::

A missing id returns `404` and an empty body.

## Add a reading

:::endpoint{method=post path="/api/entries/{id}/readings" parameters='[{"name":"id","type":"string","required":true,"description":"The entry id."}]'}
Adds one reading to an entry and returns it.
:::

| Field | Type | What it does |
| --- | --- | --- |
| `value` | number | The reading, in the unit of the entry. |
| `note` | string | A short note that stays with the reading. |

:::callout{type=caution title="Readings are not editable"}
Send a new reading instead. The old one stays in the history.
:::
