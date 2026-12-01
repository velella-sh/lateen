---
title: Command line
---

## Options

Every option is described below. Return to [Overview](/guide/).

## Long output

```sh
mizzen build site --theme @velella/lateen --out output/site --base /handbook/ --as-of 2026-12-01 --some-very-long-option-name=an-equally-long-value-that-would-run-past-the-edge-of-a-printed-page-if-it-did-not-wrap
```

| Name | Description | Default |
| --- | --- | --- |
| `--out` | The folder the site is written to, which is created when it does not exist yet. | `output` |
| `--theme` | The theme package or folder. | none |
| `--base` | The path the site is served under. | `/` |
