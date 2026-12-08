# Bidirectional text gallery

The gallery is a documentation site surface. Its input is Mizzen's existing Markdown page format: `layout: doc`, a stable `permalink`, and `lang` and `dir: rtl` for each sample. It takes no runtime input and registers no component, island, package export, or schema. To reuse a sample in another project, build its Markdown with the installed `@velella/lateen` theme.

The index is `/bidi-gallery/`, relative to the configured site base. The sample routes are `fa/`, `ar/`, and `he/` below the index. Each sample has `light.webp` and `dark.webp` at its own route. These are 900 × 650 screenshots of the built page in Chromium and can be opened or saved directly. The index and images work without JavaScript and are not requested by unrelated pages.

The source pages are the passing fixtures: each contains native prose, `config/site.yml`, `v0.2.9`, a fenced command, a table, and a direction-aware back link. The browser acceptance test checks their public output at an alternate site base and at 320 CSS pixels. An unknown language route or missing filename must return 404. Screenshot links use fixed same-origin paths; there is no dynamic URL or HTML interpolation.

After changing a sample or its presentation, run `npm run ui:build` and `node scripts/bidi-gallery-shots.ts` with Chromium and `cwebp` installed. Review and commit the six refreshed screenshots with the source change.
