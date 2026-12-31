const MARGIN_LETTER = /^[A-Ha-h]$/;
const PAGE_NUMBER = /^\d{1,4}$/;
const NEW_PARAGRAPH = /^(\d{1,3}\.(\d+)?\s|\([a-z0-9]{1,3}\)\s|HELD\b|Held:|ORDER\b|JUDGMENT\b)/;

export function readable(text: string): string[] {
  const paragraphs: string[] = [];
  let current = "";
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || MARGIN_LETTER.test(line) || PAGE_NUMBER.test(line)) continue;
    if (current && NEW_PARAGRAPH.test(line)) {
      paragraphs.push(current);
      current = line;
    } else if (/[a-z]-$/.test(current)) {
      current = current.slice(0, -1) + line;
    } else {
      current = current ? `${current} ${line}` : line;
    }
  }
  if (current) paragraphs.push(current);
  return paragraphs;
}
