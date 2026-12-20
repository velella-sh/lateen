import { h } from "preact";
import type { ClientDescriptor, ComponentProps } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { idBase } from "../code-tabs/index.ts";

/** The clients accepted by the published Mizzen CLI's --print-config option. */
export const CLIENTS = [
  { id: "claude-code", name: "Claude Code" },
  { id: "claude-desktop", name: "Claude Desktop" },
  { id: "cursor", name: "Cursor" },
  { id: "vscode", name: "VS Code" },
] as const satisfies readonly Pick<ClientDescriptor, "id" | "name">[];

export type McpConnectProps = {
  /** Unique prefix when more than one guide appears on a page. */
  id?: string;
};

/** The CLI owns the configuration; no authored path, URL, credentials or edit flags enter the command. */
export default function mcpConnect({ props, page, renderComponent }: ComponentProps<McpConnectProps>) {
  const id = idBase(typeof props.id === "string" && props.id.trim() !== "" ? props.id : "mcp-connect");
  const blocks = CLIENTS.map(({ id: client }) =>
    `<pre><code class="language-bash">npx --no-install mizzen mcp "$(pwd)" --print-config ${client}</code></pre>`,
  ).join("\n");
  const tabs = renderComponent("code-tabs", {
    id,
    group: id,
    labels: JSON.stringify(CLIENTS.map(({ name }) => name)),
  }, blocks);

  return h("div", { class: "mcp-connect" },
    h("p", null, t(page.lang, "mcp_connect_local")),
    h("div", { dangerouslySetInnerHTML: { __html: tabs } }),
    h("p", null, t(page.lang, "mcp_connect_config")),
  );
}
