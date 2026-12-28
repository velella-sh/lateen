// A proxy-array counter for cache tests: every property read, including method lookup and indexed
// access, is counted so a test can prove a lookup is served from an index instead of a new scan.

export interface CountedArray<T> {
  readonly value: readonly T[];
  reads(): number;
  prop(name: string): number;
  reset(): void;
}

export function countingArray<T>(items: readonly T[]): CountedArray<T> {
  let reads = 0;
  const props = new Map<string, number>();
  const value = new Proxy([...items] as T[], {
    get(target, prop, receiver) {
      reads += 1;
      if (typeof prop === "string") props.set(prop, (props.get(prop) ?? 0) + 1);
      return Reflect.get(target, prop, receiver);
    },
  });
  return {
    value,
    reads: () => reads,
    prop: (name) => props.get(name) ?? 0,
    reset: () => {
      reads = 0;
      props.clear();
    },
  };
}
