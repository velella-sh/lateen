---
title: Button
description: A link drawn as a button, with a primary and a secondary look.
layout: doc
permalink: /components/button/
---

A button is a link that looks like one, for the one action a page wants a reader to take. It is always an anchor, never a `<button>`, so it works without JavaScript and has no click handler. It is the equivalent of Material for MkDocs' `.md-button`.

## Syntax

```markdown
:button[Get started]{href=/install/ variant=primary}
:button[Read the source]{href=https://github.com/velella-sh/lateen variant=secondary}
```

## Options

| Name | Type | Default | What it does |
| --- | --- | --- | --- |
| `href` | string | required | An `https` URL, a path on this site, or a fragment such as `#install`. Anything else is refused. |
| `variant` | `primary` or `secondary` | `primary` | The look. An unknown value is primary. |

## Example

:button[Install]{href=/install/ variant=primary} :button[Components]{href=/components/ variant=secondary}

An unsafe address shows an error instead of a link: :button[Run]{href="javascript:alert(1)"}.

## Notes

- The button is at least 44 by 44 pixels, and has the design system's focus ring.
- Links to other sites get `rel="noopener"`.
- Use one primary button per section. Plain links stay plain links.
