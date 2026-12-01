/** The markup with every `<!-- ... -->` comment removed, found by position so no pattern has to match a comment end. */
export function withoutComments(markup: string): string {
  let out = "";
  let from = 0;
  for (;;) {
    const start = markup.indexOf("<!--", from);
    if (start === -1) return out + markup.slice(from);
    out += markup.slice(from, start);
    const end = markup.indexOf("-->", start + 4);
    if (end === -1) return out;
    from = end + 3;
  }
}
