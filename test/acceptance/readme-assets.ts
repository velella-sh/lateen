/**
 * The acceptance case of the README (#1441), run against the packed tarball. The README is the npm page, so its
 * images must resolve from where npm shows it:
 *
 * - `readme-assets`: the installed README names release tags (never `main`), the tag is the installed version's
 *   when releasing, and every image it takes from this repository is committed. On a release tag
 *   (GITHUB_REF_TYPE=tag) each address is fetched; with README_REGISTRY_CHECK=1 the registry's own copy of the
 *   README is checked for the same addresses, which is what npm renders.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { imageProblems, readmeImageUrls, repositoryImages, unresolved } from "../../scripts/readme-urls.ts";
import type { CaseResult } from "./ledger.ts";

export const README_CASE_NAMES = ["readme-assets"] as const;

export async function runReadmeAssets(root: string, project: string, env: NodeJS.ProcessEnv = process.env): Promise<CaseResult> {
  const name = "readme-assets";
  try {
    const installed = join(project, "node_modules/@velella/lateen");
    const { version, name: packageName } = JSON.parse(readFileSync(join(installed, "package.json"), "utf8")) as { version: string; name: string };
    const readme = readFileSync(join(installed, "README.md"), "utf8");
    const releasing = env.GITHUB_REF_TYPE === "tag";
    const problems = imageProblems(readme, version, releasing);
    for (const image of repositoryImages(readme)) {
      if (!existsSync(join(root, image.path))) problems.push(`${image.url} names ${image.path}, which is not in the repository`);
    }
    if (releasing) problems.push(...(await unresolved(readmeImageUrls(readme))));
    if (env.README_REGISTRY_CHECK === "1") {
      const response = await fetch(`https://registry.npmjs.org/${packageName}/${version}`);
      if (!response.ok) problems.push(`the registry answered ${response.status} for ${packageName}@${version}`);
      else {
        const published = ((await response.json()) as { readme?: string }).readme ?? "";
        for (const url of readmeImageUrls(readme)) if (!published.includes(url)) problems.push(`the registry's README does not carry ${url}`);
      }
    }
    return problems.length === 0 ? { name, ok: true } : { name, ok: false, error: problems.join("; ") };
  } catch (error) {
    return { name, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
