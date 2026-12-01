export interface TextPart {
  text: string;
  hit: boolean;
}

/**
 * Splits text into plain and highlighted parts, so a template can wrap hits in <mark>
 * without building HTML strings (which would need escaping).
 * highlight('Warning light on', ['light']) -> [{ 'Warning ', false }, { 'light', true }, { ' on', false }]
 */
export function highlight(text: string, terms: readonly string[]): TextPart[] {
  const words = terms.filter((t) => t.trim().length > 0).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (words.length === 0) return [{ text, hit: false }];

  // Longest first, so "warning light" wins over "light" when both are terms.
  words.sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${words.join('|')})`, 'gi');
  // split() with a capture group keeps the matches: they land at the odd positions.
  return text
    .split(pattern)
    .map((part, i) => ({ text: part, hit: i % 2 === 1 }))
    .filter((part) => part.text.length > 0);
}
