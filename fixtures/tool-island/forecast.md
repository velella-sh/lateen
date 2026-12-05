---
title: Repository forecast
description: Inspects local files privately or fetches a public repository after approval.
layout: doc
permalink: /forecast/
tool:
  module: tool/forecast.ts
  maxBytes: 65536
  network: true
---

:::tool-island{title="Forecast" fallback="Run the CLI locally." href="https://example.com/cli" privateInputs=true urlLabel="Public repository" networkNotice="Fetches public metadata from api.github.com." networkAction="Fetch repository"}
Drop a private file or paste text to run locally, or enter a public repository and approve the network request.
:::
