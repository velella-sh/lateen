// Regenerate the docs catalogue with: node scripts/starter-catalogue.ts
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { listStarters, manifestProblems, root, startersDir } from "./check-starters.ts";

export const catalogueFile = join(root, "site/starters.md");

function prose(text: string): string {
  return text.trim().replace(/\s+/g, " ").replace(/[&<>\\`*_\[\]#!~]/g, (char) => `&#${char.charCodeAt(0)};`);
}

export function starterCatalogue(directory: string): string {
  const names = listStarters(directory);
  if (names.length === 0) throw new Error("No starters found");
  const entries = names.map((name) => {
    if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error(`Invalid starter name: ${name}`);
    const source = join(directory, name);
    const { problems } = manifestProblems(source);
    if (problems.length > 0) throw new Error(`${name}: ${problems.join("; ")}`);
    const { title, description } = JSON.parse(readFileSync(join(source, "starter.json"), "utf8")) as {
      title: string;
      description: string;
    };
    const config = readFileSync(join(source, "mizzen.yml"), "utf8").trimEnd();
    const fence = "`".repeat(Math.max(2, ...(config.match(/`+/g) ?? []).map((run) => run.length)) + 1);
    return `## ${prose(title)}

${prose(description)}

![Homepage of the ${name} starter](/lateen/starter-previews/${name}.webp)

[Open the ${name} live demo](https://velella.sh/lateen/starters/${name}/) · [Browse ${name} source](https://github.com/velella-sh/lateen/tree/main/starters/${name})

### Create a ${name} site

\`\`\`sh
npx mizzen init my-${name} --theme node_modules/@velella/lateen --starter ${name}
\`\`\`

<details>
<summary>View the ${name} configuration</summary>

${fence}yaml
${config}
${fence}

</details>`;
  });
  return `---
title: Starters
description: Explore the sites that ship with Lateen, with a live demo and copyable configuration for each starter.
layout: doc
permalink: /starters/
---

Open a live demo to explore a starter, or copy its create command and configuration to build your own site.
Run the commands from a project with [Mizzen and Lateen installed](/install/).

${entries.join("\n\n")}
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(catalogueFile, starterCatalogue(startersDir));
}
