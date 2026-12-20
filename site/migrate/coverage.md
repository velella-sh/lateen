---
title: Migration coverage
description: See what moves automatically, what needs a manual rewrite, and where Lateen has no equivalent.
layout: doc
permalink: /migrate/coverage/
toc: false
---

This report compares the Material for MkDocs and Nextra reference inventories with focused examples run through Mizzen. The inventory counts stay visible while you filter.

::migration-report-page{snapshot=2026-12-20}

## How to read the results

- **Automatic:** the importer rewrote the example to a Lateen directive with full accuracy for that sample.
- **Manual migration:** Lateen has an equivalent, but the audit did not verify an automatic rewrite. The after example shows what to write instead.
- **No equivalent:** the inventory explicitly records a gap and explains why. These entries still have a source example and importer evidence.
- **Unknown:** the mapping has no current, recognized importer evidence. It does not count as automatic.

A file marked `full` in Mizzen can contain syntax that was carried through unchanged. This page counts verified rewrites, not a project-wide migration success rate. See the [Material guide](/migrate/material/), [Nextra guide](/migrate/nextra/), and [reproduction and embedding contract](https://github.com/velella-sh/lateen/blob/main/spec/migration-report-page/v1.md).
