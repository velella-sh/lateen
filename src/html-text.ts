/**
 * Drops every HTML tag, repeating until none is left: removing one tag can join the pieces of another
 * (`<scrip<script>t>` becomes `<script>` after one pass), so a single pass is not enough.
 */
export function stripTags(html: string): string {
  let text = html;
  for (;;) {
    const next = text.replace(/<[^>]*>/g, "");
    if (next === text) break;
    text = next;
  }
  return text;
}
