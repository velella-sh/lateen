// A pure logic module: input in, records out. No DOM, no markup, no styling hint.
// Type words: `slow` takes three seconds and stops when cancelled, `boom` throws, and an empty text has no data.
type Input = { kind: "file"; name: string; type: string; bytes: Uint8Array } | { kind: "paste"; text: string } | { kind: "url"; value: string };

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new Error("aborted"));
    });
  });

export default {
  contractVersion: 1,
  name: "word-counter",
  inputs: ["file", "paste", "url"],
  accept: [".txt", "text/plain"],
  maxInputBytes: 65536,
  async run(input: Input, context: { signal: AbortSignal }) {
    const text = input.kind === "file" ? new TextDecoder().decode(input.bytes) : input.kind === "paste" ? input.text : input.value;
    if (/\bboom\b/.test(text)) throw new Error("boom");
    if (/\bslow\b/.test(text)) await wait(3000, context.signal);
    const words = text.split(/\s+/).filter((w) => w !== "");
    if (words.length === 0) return { status: "no-data", message: "The text has no words.", records: [] };
    if (/\bproblem\b/.test(text)) return { status: "error", message: "The text mentions a problem, so the count was not trusted.", records: [] };
    const records = words.map((word, index) => ({ word, length: word.length, position: index + 1, source: `https://example.com/words/${encodeURIComponent(word)}` }));
    const short = records.flatMap((r, i) => (r.length <= 3 ? [i] : []));
    const long = records.flatMap((r, i) => (r.length > 3 ? [i] : []));
    return {
      status: "ok",
      message: `Counted ${words.length} words.`,
      records,
      summary: [
        { label: "Words", value: words.length },
        { label: "Short", value: short.length },
        { label: "Long", value: long.length },
      ],
      groups: [
        { label: "Up to 3 letters", records: short },
        { label: "4 letters or more", records: long },
      ],
      downloads: [{ name: "words.csv", mediaType: "text/csv", text: ["word,length", ...records.map((r) => `${r.word},${r.length}`)].join("\n") }],
    };
  },
};
