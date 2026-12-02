// Prints one JSON record of public growth numbers for a release day: GitHub stars, forks,
// watchers and dependents, and npm weekly downloads and dependents. It reads public APIs with
// the default read token only and sends nothing about the package or the site.
// Usage: node scripts/growth-snapshot.ts [--version <version>] [--date <YYYY-MM-DD>]
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const REPO = "velella-sh/lateen";
export const PACKAGE = "@velella/lateen";

export interface Snapshot {
  readonly date: string;
  readonly version: string;
  readonly github: { readonly stars: number; readonly forks: number; readonly watchers: number; readonly dependents: number | null };
  readonly npm: { readonly weeklyDownloads: number; readonly dependents: number | null };
}

/** Reads the first integer that follows a label in a page, such as `Repositories 12`. Pure. */
export function countAfter(html: string, label: string): number | null {
  const match = new RegExp(`${label}[^0-9]{0,200}?([0-9][0-9,]*)`, "i").exec(html.replace(/<[^>]*>/g, " "));
  return match ? Number(match[1]!.replaceAll(",", "")) : null;
}

/** Builds the record from the raw API responses. Pure. */
export function buildSnapshot(input: {
  date: string;
  version: string;
  repo: { stargazers_count: number; forks_count: number; subscribers_count: number };
  dependentsPage: string;
  downloads: { downloads: number };
  npmPage: string;
}): Snapshot {
  return {
    date: input.date,
    version: input.version,
    github: {
      stars: input.repo.stargazers_count,
      forks: input.repo.forks_count,
      watchers: input.repo.subscribers_count,
      dependents: countAfter(input.dependentsPage, "Repositories"),
    },
    npm: {
      weeklyDownloads: input.downloads.downloads,
      dependents: countAfter(input.npmPage, "Dependents"),
    },
  };
}

async function get(url: string, json: boolean): Promise<unknown> {
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  const headers: Record<string, string> = { "user-agent": "growth-snapshot" };
  if (token && url.startsWith("https://api.github.com/")) headers.authorization = `Bearer ${token}`;
  const response = await fetch(url, { headers });
  if (!response.ok) {
    if (!json) return "";
    throw new Error(`${url} answered ${response.status}`);
  }
  return json ? response.json() : response.text();
}

export async function main(argv = process.argv.slice(2)): Promise<void> {
  const flag = (name: string) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
  const version = flag("--version") ?? (JSON.parse(readFileSync("package.json", "utf8")) as { version: string }).version;
  const date = flag("--date") ?? new Date().toISOString().slice(0, 10);
  const [repo, dependentsPage, downloads, npmPage] = await Promise.all([
    get(`https://api.github.com/repos/${REPO}`, true),
    get(`https://github.com/${REPO}/network/dependents`, false),
    get(`https://api.npmjs.org/downloads/point/last-week/${PACKAGE}`, true),
    get(`https://www.npmjs.com/package/${PACKAGE}?activeTab=dependents`, false),
  ]);
  const snapshot = buildSnapshot({
    date,
    version,
    repo: repo as never,
    dependentsPage: dependentsPage as string,
    downloads: downloads as never,
    npmPage: npmPage as string,
  });
  console.log(JSON.stringify(snapshot));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: Error) => {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  });
}
