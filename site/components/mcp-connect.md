---
title: Connect to local MCP
description: Connect an agent to your local Mizzen documentation, with copyable read-only configuration commands.
layout: doc
permalink: /components/mcp-connect/
---

Mizzen's local Model Context Protocol (MCP) server lets an agent search and read your documentation.
The client starts a local process over standard input and output (stdio). No hosted endpoint or
credential is needed, and editing is disabled by default.

## 1. Open your project

Install [Mizzen](/install/) (version 0.2.9 or later) locally and open the directory containing your
site's `mizzen.yml` in a terminal. The commands use the locally installed CLI through `npx`.
These commands use the absolute path of the current directory, so the client can start the server
from another working directory. They work in Bash, zsh and PowerShell. In Windows Command Prompt,
replace `$(pwd)` with the absolute project directory inside the double quotes.

## 2. Generate your client configuration

Choose your client and copy its command. Run it locally to produce the JSON configuration that
Mizzen prints for your actual project.

::mcp-connect

Merge the generated server entry into the existing client configuration; do not replace unrelated
entries. The printed JSON uses `mcpServers` for Claude Code, Claude Desktop and Cursor, and `servers`
for VS Code. Use the client's local MCP configuration:

| Client | Configuration location |
| --- | --- |
| Claude Code | Project `.mcp.json` |
| Claude Desktop | `claude_desktop_config.json` in the app's developer settings |
| Cursor | Project `.cursor/mcp.json` or the user's MCP settings |
| VS Code | Workspace `.vscode/mcp.json` |

For a separately located theme, add `--theme` and its absolute directory as two arguments to the
generated `args` array; the published CLI does not include that option in its printed configuration.

## 3. What your agent can do

- Search the docs, list pages and retrieve page Markdown and source references.
- Inspect diagnostics and stale pages, and query records when the site declares collections.
- Propose an edit as a diff without applying it.

The available tools and resources depend on the installed Mizzen version, site and negotiated client
capabilities. This guide does not enable `--allow-edits`. See the
[Mizzen MCP documentation](https://velella.sh/mizzen/mcp/) for the full capability and fallback rules.

## Verify the connection

Restart or reconnect the client and ask it to list the Mizzen tools or search your documentation.
If the project moves, regenerate the configuration. If the installed version or client is not
supported, consult `mizzen --help` and the client's local stdio setup instructions. Remote HTTP,
authentication, and hosted installation links require separate manual setup.

## Use on your own site

Write the block directive on its own line:

```markdown
::mcp-connect
```

Use an explicit, unique `id` for each additional guide on the same page:

```markdown
::mcp-connect{id="another-project"}
```

The component accepts no server URL, command, credential, path, or editing option. Configuration is
generated on the reader's machine by the official CLI. Without JavaScript, every client command is
visible and selectable under its own heading. Printing includes every command too.
