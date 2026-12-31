/** Where the last sentence starts. A sentence ends with . ! or ? followed by a space, so 3.5 and example.com stay whole. */
export function lastSentenceStart(text: string): number {
  const end = text.trimEnd().length;
  let start = 0;
  for (const m of text.matchAll(/[.!?]+\s+/g)) {
    const next = m.index! + m[0].length;
    if (next < end && text.slice(0, m.index).trim()) start = next;
  }
  return start;
}
