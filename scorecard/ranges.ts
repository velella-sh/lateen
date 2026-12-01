// The lowest, middle and highest of a set of runs. Lighthouse numbers move from run to run, so the
// scorecard publishes the range of its runs and never a single lucky number.
export interface Range {
  readonly min: number;
  readonly median: number;
  readonly max: number;
}

/** The range of `values`; the median of an even count is the mean of the two middle values. */
export function rangeOf(values: readonly number[]): Range {
  if (values.length === 0) throw new Error("a range needs at least one run");
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? (sorted[middle] as number) : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
  return { min: sorted[0] as number, median, max: sorted[sorted.length - 1] as number };
}

/** Rounds to `digits` decimals, so a report never carries floating-point noise. */
export function round(value: number, digits = 0): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
