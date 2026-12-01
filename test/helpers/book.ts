// Builds the shared `book-site` fixture in English or Persian, with optional long content, for the book tests.
import { build, type BuiltSite } from "../integration-helpers.ts";

/** A very long command line and a wide table: the content a printed page must wrap, not clip. */
const LONG_CODE = `mizzen build site --theme @velella/lateen --out output/site --base /handbook/ --as-of 2026-12-01 --some-very-long-option-name=${"an-equally-long-value-".repeat(12)}end`;

function longBody(heading: string, intro: string): string {
  const rows = Array.from({ length: 60 }, (_, index) => `| \`--option-${index}\` | Description of option ${index}, written long enough to wrap inside its cell. | \`${index}\` |`);
  return `---\ntitle: ${heading}\n---\n\n${intro}\n\n\`\`\`sh\n${LONG_CODE}\n\`\`\`\n\n| Name | Description | Default |\n| --- | --- | --- |\n${rows.join("\n")}\n`;
}

/** The English book, with a long-content chapter when `long` is set. */
export function englishBook(long = false): BuiltSite {
  return build("book-site", process.env, long ? { "guide/reference/cli.md": longBody("Command line", "Every option is described below.") } : {});
}

/** The Persian book: the same section with Persian titles, a right-to-left site language. */
export function persianBook(long = false): BuiltSite {
  const cli = long ? longBody("خط فرمان", "همهٔ گزینه‌ها در ادامه آمده است.") : "---\ntitle: خط فرمان\n---\n\n## گزینه‌ها\n\nبه [نمای کلی](/guide/) برگردید.\n";
  return build("book-site", process.env, {
    "mizzen.yml": "title: دفترچه نمونه\nlang: fa\ntheme:\n  options: {}\n",
    "guide/index.md": "---\ntitle: نمای کلی\n---\n\nاین دفترچه سه بخش دارد. با [نصب](/guide/install/) شروع کنید.\n\n## گام‌های بعدی\n\nمتن.\n",
    "guide/install.md": "---\ntitle: نصب\n---\n\n## پیش‌نیازها\n\nمتن.\n\n## گام‌های بعدی\n\nمتن.\n",
    "guide/configure.md": "---\ntitle: پیکربندی\n---\n\n## گزینه‌ها\n\nمتن.\n",
    "guide/reference/cli.md": cli,
    "book.md": "---\ntitle: دفترچه\nlayout: book\nnoindex: true\nsearch: false\nbook:\n  section: دفترچه\n  version: \"1.0\"\n---\n",
    "_data/navigation.yml": "main:\n  - title: دفترچه\n    children:\n      - title: نمای کلی\n        url: /guide/\n      - title: نصب\n        url: /guide/install/\n      - title: پیکربندی\n        url: /guide/configure/\n      - title: خط فرمان\n        url: /guide/reference/cli/\n",
  });
}
