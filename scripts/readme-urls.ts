// The images of the README and where they must resolve from. The README is also the npm page, so its image
// addresses are absolute, and they name `main`, so they show before any release tag exists. A release tag is still accepted. This file holds the pure rules; the acceptance case
// `readme-assets` and the unit tests call them.

/** The repository every README image comes from. */
export const RAW_BASE = "https://raw.githubusercontent.com/velella-sh/lateen/";

/** Every image address in the README, in order: `<img src>`, `<source srcset>` and Markdown images. */
export function readmeImageUrls(readme: string): string[] {
  const urls: string[] = [];
  for (const match of readme.matchAll(/<(?:img|source)\b[^>]*?\b(?:src|srcset)="([^"\s]+)"/g)) urls.push(match[1] ?? "");
  for (const match of readme.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) urls.push(match[1] ?? "");
  return urls;
}

/** The addresses that live in this repository, as `{ tag, path }`; badges and other hosts are not returned. */
export function repositoryImages(readme: string): { url: string; tag: string; path: string }[] {
  const found: { url: string; tag: string; path: string }[] = [];
  for (const url of readmeImageUrls(readme)) {
    if (!url.startsWith(RAW_BASE)) continue;
    const [tag = "", ...path] = url.slice(RAW_BASE.length).split("/");
    found.push({ url, tag, path: path.join("/") });
  }
  return found;
}

/** `a.b.c` as numbers, or undefined for anything else. */
function release(version: string): [number, number, number] | undefined {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return match === null ? undefined : [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** True when version `a` is lower than `b`. */
function older(a: readonly number[], b: readonly number[]): boolean {
  for (let at = 0; at < 3; at++) if (a[at] !== b[at]) return (a[at] as number) < (b[at] as number);
  return false;
}

/**
 * Every way the README's images break the rule. Each repository image must name a release tag that is `v` plus a
 * version, never a branch; with `exact`, that tag must be `v<version>` (the release check), and without it the tag
 * may be the release being prepared, which is the package version or a later one.
 */
export function imageProblems(readme: string, version: string, exact = false): string[] {
  const problems: string[] = [];
  const current = release(version);
  const images = repositoryImages(readme);
  if (images.length === 0) problems.push("the README has no image from this repository");
  for (const image of images) {
    if (image.tag === "main") continue;
    const tag = release(image.tag);
    if (!image.tag.startsWith("v") || tag === undefined) {
      problems.push(`${image.url} names "${image.tag}", not a release tag`);
      continue;
    }
    if (current === undefined) continue;
    if (exact ? image.tag !== `v${version}` : older(tag, current)) {
      problems.push(`${image.url} names ${image.tag}, which does not match ${version}${exact ? " (a release must name its own tag)" : ""}`);
    }
  }
  return problems;
}

/** The images that are not reachable at their address: network lookups, one HEAD request each. */
export async function unresolved(urls: readonly string[], fetcher: (url: string) => Promise<{ ok: boolean; status: number }> = (url) => fetch(url, { method: "HEAD" })): Promise<string[]> {
  const failed: string[] = [];
  for (const url of [...new Set(urls)]) {
    try {
      const response = await fetcher(url);
      if (!response.ok) failed.push(`${url} answered ${response.status}`);
    } catch (error) {
      failed.push(`${url} failed: ${(error as Error).message}`);
    }
  }
  return failed;
}
