# Local MCP connection guide

## Upstream audit (Mizzen 0.2.9)

The [Mintlify MCP guide](https://www.mintlify.com/docs/ai/model-context-protocol) at
[45eb3e8](https://github.com/mintlify/docs/blob/45eb3e8f7e61b9e4562149edb90f5f0ce0b4da67/ai/model-context-protocol.mdx)
has client tabs, commands and configuration examples, install links, discovery, and authentication.
`fixtures/mcp-connect/upstream/model-context-protocol.mdx` contains the Claude Code and Codex tabs
from both the instructions and the worked example (verbatim excerpts). The published CLI rejects
`import mintlify` as an unknown importer. `mizzen import mdx fixtures/mcp-connect/upstream
--fail-on-manual` reports four `mdx.component` manual errors and converts no page. These are manual
conversion items rather than a silent omission; a migration must review them.

| Upstream surface | Lateen mapping |
| --- | --- |
| Client tabs and copyable setup | `mcp-connect` delegates to the existing `code-tabs` and code-copy chrome. |
| Search and read tools | Document local Mizzen capabilities and negotiated fallbacks. |
| Hosted HTTP URL, install links and discovery | Manual / out of scope for local stdio. No endpoint is synthesized. |
| OAuth, credentials and feedback writes | Manual / out of scope; no secrets or write tools are enabled. |
| Codex TOML and web Claude connectors | Manual; not supported by the published `--print-config` client list. |

## Contract and acceptance

The only author input is an optional tab group `id`; the view uses the official `ClientDescriptor`
id and name fields. The four supported ids are verified against the installed CLI. There is no
site-specific configuration schema, path input, URL, token or edit flag. The shell expands `pwd`
on the reader's machine; `--print-config` writes the client-specific JSON with the actual path,
including spaces and Unicode. A moved project requires a fresh configuration. Unsupported clients
and remote setups require manual instructions. Unknown author attributes are inert.

The read-mode surface uses the existing Sailcloth document and code tabs: a local/read-only
explanation, setup command, client selection and copy, capabilities, then verification. Plain HTML
shows every command in order; the existing tab island enhances it when JavaScript is available.
Print shows every command, and RTL retains the command's left-to-right reading order. A page-gated
stylesheet lets the four tabs wrap and reserves a separate copy row at narrow widths; the registry
attaches the existing code-tabs island only on pages that use it.

The acceptance fixture checks the exact generated commands, client configuration keys, absolute
path with spaces and Unicode, absence of edit flags and injected markup, no-JS visibility, keyboard
navigation, print, forced colors, reduced motion, and 320px reflow. The importer fixture freezes
the manual gap, and a clean install builds the public directive using the packed theme.
