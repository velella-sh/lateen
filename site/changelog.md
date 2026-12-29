---
title: Changelog
description: What changed in Lateen, release by release. Dates are UTC.
layout: changelog
permalink: /changelog/
releases:
  - version: 0.2.11
    date: 2026-12-29
    categories: Added
    body: |
      <p>A tool result can carry a tree, such as a dependency graph. Branches open on demand and work with the keyboard.</p>
      <p><a href="https://github.com/velella-sh/lateen/blob/main/CHANGELOG.md">Read the complete package changelog</a>.</p>
  - version: 0.2.10
    date: 2026-12-28
    categories: Changed
    body: |
      <p>Large sites reuse indexes for page and record lookups. Rendering uses lighter HTML parsing, and search, source mode, and copy Markdown load JavaScript on demand. The deprecated CSS token aliases still work and are scheduled for removal in 0.3.0.</p>
      <p><a href="https://github.com/velella-sh/lateen/blob/main/CHANGELOG.md">Read the complete package changelog</a>.</p>
  - version: 0.2.9
    date: 2026-12-27
    categories: Added,Changed,Fixed
    body: |
      <p>Adds a time slider over dated tool results, a docs health dashboard, a reader conformance export, public contract checkers, personal reading previews and more. The deprecated 0.2.6 token aliases now go in 0.2.10.</p>
      <p><a href="https://github.com/velella-sh/lateen/blob/main/CHANGELOG.md">Read the complete package changelog</a>.</p>
  - version: 0.2.8
    date: 2026-12-02
    categories: Changed,Fixed
    body: |
      <p>A patch release that fixes the check run after publishing, so releases finish with an attestation and a GitHub Release. The deprecated 0.2.6 token aliases now go in 0.2.9.</p>
      <p><a href="https://github.com/velella-sh/lateen/blob/main/CHANGELOG.md">Read the complete package changelog</a>.</p>
  - version: 0.2.7
    date: 2026-12-02
    categories: Added,Changed,Fixed
    body: |
      <p>Adds release quality gates (Scorecard gate, Mizzen range check, attestation), a growth snapshot, a theme gallery, social cards, a print book, a table of contents control and a stable theme API report. The deprecated 0.2.6 token aliases are kept and now go in 0.2.8.</p>
      <p><a href="https://github.com/velella-sh/lateen/blob/main/CHANGELOG.md">Read the complete package changelog</a>.</p>
  - version: 0.2.6
    date: 2026-12-01
    categories: Added,Changed
    body: |
      <p>Adds check reports, image and chart zoom, a tool island, progress and predicted states, a family sites page, and a site policy check. Moves to the new design tokens and layout shell; the old token names still resolve and are deprecated. This release requires <code>@velella/mizzen@^0.2.8</code>.</p>
      <p><a href="https://github.com/velella-sh/lateen/blob/main/CHANGELOG.md">Read the complete package changelog</a>.</p>
  - version: 0.2.5
    date: 2026-11-24
    categories: Added,Changed,Fixed
    body: |
      <p>Adds opt-in Velella family presets, Theme Studio for trying presets, colors, and fonts, schema fields on collection and record pages, and links to the versioned data API.</p>
      <p>Groups Page tools, calms the navigation chrome around the article, and gives every page one type and rhythm system. Fixes boolean schema references, reproducible syntax highlighting, and the edit link on aggregate records.</p>
      <p><a href="https://github.com/velella-sh/lateen/blob/main/CHANGELOG.md">Read the complete package changelog</a>.</p>
  - version: 0.2.4
    date: 2026-11-22
    categories: Added,Changed,Fixed
    body: |
      <p>Polishes the doc chrome: callouts, sidebar and table-of-contents markers, a Page tools menu, search, and the end-of-article pager.</p>
      <p>Removes the page feedback widget and the per-block edit button. A <code>theme.options.feedback</code> block is still accepted and ignored. Adds a <code>quote</code> component, figures with several images, and release gates for the exact candidate commit.</p>
      <p><a href="https://github.com/velella-sh/lateen/blob/main/CHANGELOG.md">Read the complete package changelog</a>.</p>
  - version: 0.2.3
    date: 2026-11-19
    categories: Added,Changed,Fixed
    body: |
      <p>Adds record, list, blog, API reference, gallery, guide, and embedded layouts; data, evidence, command, and embed components; starters, theme overrides, and visual gates.</p>
      <p>Refines tokens, components, and chrome, completes English, Persian, and Arabic translations, and fixes oversized fallback fonts. This release requires <code>@velella/mizzen@^0.2.5</code>.</p>
      <p><a href="https://github.com/velella-sh/lateen/blob/main/CHANGELOG.md">Read the complete package changelog</a>.</p>
  - version: 0.2.2
    date: 2026-11-14
    categories: Changed
    body: |
      <ul>
        <li>Moves the code copy control to a small icon button inside the block, with a localized accessible name and no-JavaScript fallback.</li>
        <li>Places reading time as quiet metadata under the title.</li>
      </ul>
  - version: 0.2.1
    date: 2026-11-14
    categories: Fixed
    body: |
      <ul>
        <li>Loads component styles on every page, including components rendered directly by layouts.</li>
        <li>Restores code copy and trust-panel keyboard behavior, fixes changelog label contrast, and keeps repeated version-diff ids unique.</li>
        <li>Applies the site base path to root-relative images and media.</li>
      </ul>
  - version: 0.2.0
    date: 2026-11-13
    categories: Added,Changed,Fixed
    body: |
      <p>The first complete Lateen theme, with layouts, chrome, components, search, agent actions, trust evidence, internationalization, RTL, and accessibility and performance gates.</p>
      <p>Every layout, chrome unit, and component covers keyboard, no-JavaScript, right-to-left, print, and agent paths.</p>
---
