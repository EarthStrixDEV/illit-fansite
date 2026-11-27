/** Strips Markdown syntax down to the words a reader sees. Good enough for counting and excerpts. */
function plainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_~`|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Thai and Korean have no spaces between words, so count those characters at a reading rate of their own. */
const CJK = /[฀-๿぀-ヿ㐀-鿿가-힯]/g;

/** Reading time in whole minutes, at least 1. About 220 words per minute, or 500 Thai/CJK characters. */
export function readingMinutes(md: string): number {
  const text = plainText(md);
  if (!text) return 1;
  const cjk = text.match(CJK)?.length ?? 0;
  const words = text.replace(CJK, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220 + cjk / 500));
}

/** First `max` characters of the plain text, cut at a word boundary where there is one, with an ellipsis. */
export function excerptFrom(md: string, max = 160): string {
  const text = plainText(md);
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
