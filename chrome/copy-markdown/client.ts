/*
 * Copy Markdown entry: reveals the hidden button and loads the copy island on first click, so a
 * reader who never copies the page downloads none of the copy code.
 */

import { wireCopyButton } from "./wire.ts";

wireCopyButton("[data-copy-markdown-button]", "[data-copy-markdown-status]", () => import("./island.ts"));
