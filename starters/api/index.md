---
title: Buoy API
description: Read tide heights over HTTP. Invented sample API.
layout: home
permalink: /
hero:
  eyebrow: Invented sample API
  title: Tide heights over HTTP
  lead: "Three endpoints that show how an API reference reads. Everything here is sample text, so replace it with your own."
actions:
  - label: Open the reference
    url: /reference/
    primary: true
sections:
  - title: Reference
    url: /reference/
    description: One page for each operation.
    icon: "M5 4h10l4 4v12H5zM14 4v5h5M9 13h6M9 17h6"
    links:
      - title: List stations
        url: /reference/listStations/
        meta: GET
      - title: Get a station
        url: /reference/getStation/
        meta: GET
      - title: List readings
        url: /reference/listReadings/
        meta: GET
---

## Base URL

All requests go to `https://api.example.com/v1`. Responses are JSON.

## Errors

A missing resource answers `404` with a body that has one field, `message`.

This reference has no "try it" feature. Copy a request into your own client.
