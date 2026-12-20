---
title: From a question to your agent
description: Follow a real documentation journey from finding an answer to sharing its source with your agent.
layout: guide
permalink: /reader-journey-demo/
toc: false
guide:
  from: A question
  to: A prompt
---

Find an answer in real docs, read it, copy its published source, and hand it to the agent you already use.

## Your reader journey

:::steps
1. **Find an answer**

   Search for `install Lateen` and open **Install and quickstart**.

   :button[Search the docs]{href="/search/?q=install%20Lateen"}

   Without JavaScript, use the browser's Find command in the [documentation index](../llms.txt) or [browse directly to the install guide](../install/).

2. **Read the guide**

   Follow the published instructions. Explore the reading controls if you prefer a different text size or width.

   ::link-card{href=/install/ title="Install and quickstart" description="Read the published guide."}

   [Personal reading view](../personal-reading-view/)

3. **Copy the source**

   Copy the sample command or open the published Markdown and select its exact text.

   ```sh
   npm install @velella/lateen
   ```

   [Open Markdown source](../source-to-agent-demo/index.md)

4. **Take it to your agent**

   Review the exact prompt and proposed edit. Copy the prompt or select it manually.

   :button[Review the prompt]{href=/source-to-agent-demo/}
:::

:::callout{type=note title="Your data stays with you"}
The demo does not contact an agent or apply changes. You choose where to take the prompt.
:::
