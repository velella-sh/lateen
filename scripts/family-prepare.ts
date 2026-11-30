// Prepares a family site for the review build (#1400). Some sites generate data before `mizzen build`
// (a pinned data release, generated reference pages, site tools). Those steps are the site's own, in its
// GitHub Pages workflow, so the review replays them instead of copying them here: every `run:` step of the
// job that builds the site, up to the build step, in a temporary checkout. `uses:` steps are skipped (the
// review has its own Node), and so is any step that runs Mizzen itself (the review builds with this theme).
// Only the organization's own public repositories are replayed, and never with a token beyond the user's `gh` login.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

/** One step of a workflow job. */
export interface WorkflowStep {
  readonly name?: string;
  readonly run?: string;
  readonly uses?: string;
  readonly if?: string;
  readonly env?: Readonly<Record<string, string>>;
}

interface Workflow {
  readonly jobs?: Readonly<Record<string, { readonly env?: Record<string, string>; readonly steps?: readonly WorkflowStep[] }>>;
}

/** What a replay needs from the run: the places GitHub would give a job. */
export interface StepContext {
  readonly temp: string;
  readonly sha: string;
  readonly token: string;
}

const BUILD = /\bmizzen"?\s+build\b/;
const MIZZEN = /\bmizzen"?\s+(build|check|doctor)\b|bin\/mizzen/;

/** The `${{ ... }}` expressions a replay can answer, with this run's values; others are left for the caller to refuse. */
export function expand(text: string, context: StepContext): string {
  return text
    .replaceAll("${{ runner.temp }}", context.temp)
    .replaceAll("${{ github.sha }}", context.sha)
    .replaceAll("${{ github.token }}", context.token);
}

/** True when a text still holds an expression the replay cannot answer. */
export function hasExpression(text: string): boolean {
  return text.includes("${{");
}

/**
 * The job and steps to replay: the first job with a step that runs `mizzen build`, and that job's steps before the
 * build, without `uses:` steps, conditional steps and steps that run Mizzen. `undefined` when no workflow builds a site.
 */
export function prepareSteps(workflows: readonly string[]): { steps: WorkflowStep[]; env: Record<string, string> } | undefined {
  for (const text of workflows) {
    const workflow = parse(text) as Workflow | null;
    for (const job of Object.values(workflow?.jobs ?? {})) {
      const all = job.steps ?? [];
      const at = all.findIndex((step) => step.run !== undefined && BUILD.test(step.run));
      if (at === -1) continue;
      const steps = all.slice(0, at).filter((step) => step.run !== undefined && step.if === undefined && !MIZZEN.test(step.run));
      return { steps, env: job.env ?? {} };
    }
  }
  return undefined;
}

/** Whether the replay must install the dependencies first: the repository has a lockfile and no step installs. */
export function needsInstall(steps: readonly WorkflowStep[], hasLock: boolean): boolean {
  return hasLock && !steps.some((step) => /\bnpm (ci|install)\b/.test(step.run ?? "") && !/site-tools/.test(step.run ?? ""));
}

/** Parses the `KEY=value` lines a step appends to `$GITHUB_ENV`. */
export function parseEnvFile(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const at = line.indexOf("=");
    if (at > 0) out[line.slice(0, at)] = line.slice(at + 1);
  }
  return out;
}

export interface Prepared {
  /** The environment the build runs in: what the steps put in `$GITHUB_ENV`. */
  readonly env: Record<string, string>;
  /** The steps that ran, by name. */
  readonly ran: readonly string[];
}

/** Replays the preparation of the site in `repo`. Throws with the name of the step and its last output lines. */
export function prepareSite(repo: string, work: string, context: Omit<StepContext, "temp">): Prepared {
  const workflows = existsSync(join(repo, ".github/workflows"))
    ? readdirSync(join(repo, ".github/workflows")).filter((f) => /\.ya?ml$/.test(f)).map((f) => readFileSync(join(repo, ".github/workflows", f), "utf8"))
    : [];
  const plan = prepareSteps(workflows);
  const temp = join(work, "runner-temp");
  mkdirSync(temp, { recursive: true });
  const envFile = join(work, "github-env");
  writeFileSync(envFile, "");
  const full: StepContext = { ...context, temp };
  const base = (): NodeJS.ProcessEnv => ({ ...process.env, RUNNER_TEMP: temp, GITHUB_ENV: envFile, GITHUB_OUTPUT: join(work, "github-output"), GITHUB_SHA: context.sha, GITHUB_WORKSPACE: repo, GH_TOKEN: context.token, CI: "true", ...parseEnvFile(readFileSync(envFile, "utf8")) });
  const exec = (name: string, script: string, env: Record<string, string>): void => {
    if (hasExpression(script) || Object.values(env).some(hasExpression)) throw new Error(`${name}: uses a GitHub expression the review cannot answer`);
    const out = spawnSync("bash", ["-eo", "pipefail", "-c", script], { cwd: repo, encoding: "utf8", env: { ...base(), ...env }, maxBuffer: 64 * 1024 * 1024 });
    if (out.error !== undefined) throw out.error;
    if (out.status !== 0) throw new Error(`${name}: ${(out.stderr || out.stdout).trim().split("\n").slice(-2).join(" | ")}`);
  };
  const ran: string[] = [];
  if (plan === undefined) return { env: {}, ran };
  if (needsInstall(plan.steps, existsSync(join(repo, "package-lock.json")))) {
    exec("install", "npm ci --no-audit --no-fund", {});
    ran.push("install");
  }
  for (const [i, step] of plan.steps.entries()) {
    const name = step.name ?? `step ${i + 1}`;
    const env = Object.fromEntries(Object.entries({ ...plan.env, ...step.env }).map(([k, v]) => [k, expand(String(v), full)]));
    exec(name, expand(step.run as string, full), env);
    ran.push(name);
  }
  return { env: parseEnvFile(readFileSync(envFile, "utf8")), ran };
}
