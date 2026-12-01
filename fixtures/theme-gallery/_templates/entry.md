---
title: "{name}"
description: "{summary}"
layout: record
social: record
noindex: true
record:
  summary: summary
  status: status
  facts:
    - field: area
      label: Area
    - field: checked
      label: Last checked
      kind: date
    - field: readings
      label: Readings
      kind: number
    - field: tags
      label: Tags
      kind: list
---
:field[summary]

Every value on this page is a field of one entry in the collection. The rest of the entries sit in the same list, so a page and its row never disagree.
