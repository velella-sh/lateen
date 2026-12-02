// Stops a release when the day's public OpenSSF Scorecard score is below the bar, unless the
// maintainer recorded an accepted gap for this exact version with a reason.
// Usage: node scripts/scorecard-gate.ts --version <version> [--min 7] [--accepted <file>] [--score-file <json>]
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const MIN_SCORE = 7;
export const SCORECARD_URL = "https://api.securityscorecards.dev/projects/github.com/velella-sh/lateen";
export const ACCEPTED_FILE = ".github/scorecard-accepted-gap.json";

export interface AcceptedGap {
  readonly version: string;
  readonly reason: string;
}

export interface Verdict {
  readonly ok: boolean;
  readonly message: string;
}

/** Whether a recorded gap covers this version and states a reason. Pure. */
export function gapAccepted(gap: unknown, version: string): gap is AcceptedGap {
  if (typeof gap !== "object" || gap === null) return false;
  const { version: v, reason } = gap as Partial<AcceptedGap>;
  return v === version && typeof reason === "string" && reason.trim() !== "";
}

/** The release verdict for one day's score. Pure. */
export function judge(score: unknown, version: string, gap: unknown, min = MIN_SCORE): Verdict {
  if (typeof score !== "number" || !Number.isFinite(score)) {
    return { ok: false, message: "the Scorecard API returned no numeric score" };
  }
  if (score >= min) return { ok: true, message: `Scorecard ${score} is at least ${min}` };
  if (gapAccepted(gap, version)) {
    return { ok: true, message: `Scorecard ${score} is below ${min}; the maintainer accepted the gap for ${version}: ${gap.reason}` };
  }
  return {
    ok: false,
    message: `Scorecard ${score} is below ${min} and no accepted gap for ${version} is recorded in ${ACCEPTED_FILE}. List the findings for the maintainer, who fixes the repository settings or records the acceptance with a reason.`,
  };
}

function flag(argv: readonly string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
}

export async function main(argv = process.argv.slice(2)): Promise<void> {
  const version = flag(argv, "--version");
  if (version === undefined) throw new Error("usage: node scripts/scorecard-gate.ts --version <version> [--min 7] [--accepted <file>] [--score-file <json>]");
  const scoreFile = flag(argv, "--score-file");
  const body = scoreFile
    ? (JSON.parse(readFileSync(scoreFile, "utf8")) as { score?: unknown })
    : ((await (await fetch(SCORECARD_URL, { headers: { accept: "application/json" } })).json()) as { score?: unknown });
  const acceptedFile = flag(argv, "--accepted") ?? ACCEPTED_FILE;
  const gap = existsSync(acceptedFile) ? (JSON.parse(readFileSync(acceptedFile, "utf8")) as unknown) : undefined;
  const verdict = judge(body.score, version, gap, Number(flag(argv, "--min") ?? MIN_SCORE));
  console.log(verdict.message);
  if (!verdict.ok) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: Error) => {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  });
}
