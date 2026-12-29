# Tool island

How Lateen draws a public tool: a page whose logic is one pure module and whose interface is this
theme's. The engine owns the contract, the bundle, the size budget and the module conformance test
(`tool-island` in Mizzen 0.2.8). This note fixes the theme's side (#1266). The result mapping is the
spec in [docs/spec/tool-island-ui/v1.md](../spec/tool-island-ui/v1.md).

## Decisions

- **One component, no new result components.** `::tool-island` draws the frame, the inputs, the
  states and the result. A result is built from the markup of `stat-strip` and `table`, so it looks
  like the rest of the site and a theme override of those restyles it.
- **Time is data, not a component.** A record key `timeline` turns a table into a month slider with
  counts, so a site over dated data writes no markup. The engine contract is unchanged.
- **A graph is data too.** A record key `tree` draws nested native disclosures from the records, built
  as they open. No layout engine or canvas is needed, and keyboard and screen readers work unaided.
- **The module draws nothing.** It cannot ask for markup, a class or a style. Values are set as text;
  a link is made only from an http(s) or root-relative address.
- **The server knows the page, the island knows the module.** The server writes the heading, the
  author's description and the way to do it without JavaScript. Which inputs show depends on the
  module's `inputs`, which only the browser can read, so the input frame stays hidden until the module
  has loaded and passed the contract check.
- **Without JavaScript the page still helps.** The description and the other way (`fallback`, with an
  optional `href`) are visible. They hide when the island starts.
- **The address is the only network the theme reads.** The `url` input reads the fragment (or the
  `input` parameter). Fetching from a service is the module's job, and only when the page declares
  `network: true`.
- **Deferred if the contract is missing.** If the engine does not provide the contract, the epic is
  recorded as deferred; a consumer does not build a replacement with its own HTML.

## Layout

One column inside a bordered card, the widths of the prose around it. The drop area is the label of
the real file field, which stays in the page, so a keyboard, a screen reader and a drop all reach the
same control. **Run** is the primary action; **Cancel** and **Copy link** are outline buttons that
appear only when they can act. The status line sits under the buttons and is the only live region.
The result is separated by a rule and starts with a heading that takes focus.

Logical properties only. The tables scroll inside `table-scroll` on a narrow screen, and the buttons
wrap.

## Numbers

| What | Value |
| --- | --- |
| Largest input when the module names none | 1 MiB |
| Longest fragment written back to the address | 2000 characters |
| Island code on a page without the directive | 0 bytes |

## Gates

`test/tool-island*.test.ts` cover the markup, every state, the fragment, downloads and the spec. The
sample site is `fixtures/tool-island`: a mock counter module with no HTML or CSS that returns every
record type. Visual baselines for the states are recorded by the visual-regression epic (#1370).
