/*
 * Page agent menu entry: reveals the hidden copy button and loads the shared copy island on first
 * click, so the menu ships no copy code until the reader uses it.
 */

import { wireCopyButton } from "../copy-markdown/wire.ts";

wireCopyButton("[data-page-agent-copy]", "[data-page-agent-status]", () => import("../copy-markdown/island.ts"));
