/** A suggestion list prepared once, so each keystroke only compares strings. */

export type SuggestTerm = string | { name: string; also?: string };

interface IndexedTerm {
  name: string;
  /** The name in lower case, accents removed. */
  text: string;
  /** Words of the name, then its short forms. */
  words: string[];
  /** How often this hospital has written it. */
  uses: number;
}

export type SuggestIndex = IndexedTerm[];

const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const wordsOf = (value: string) => value.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Joins the ready-made list with the terms already in use. A term in both keeps
 * the ready-made spelling and gains the count.
 */
export function buildSuggestIndex(
  terms: readonly SuggestTerm[],
  used: readonly { name: string; uses: number }[] = []
): SuggestIndex {
  const index = new Map<string, IndexedTerm>();
  const add = (name: string, also: string, uses: number) => {
    const text = plain(name);
    if (!text) return;
    const existing = index.get(text);
    if (existing) existing.uses += uses;
    else index.set(text, { name, text, words: [...wordsOf(text), ...wordsOf(plain(also))], uses });
  };

  for (const term of terms) {
    if (typeof term === 'string') add(term, '', 0);
    else add(term.name, term.also ?? '', 0);
  }
  for (const term of used) add(term.name.trim(), '', term.uses);

  // Sorted once here, so a search can keep this order inside each rank.
  return [...index.values()].sort((a, b) => b.uses - a.uses || a.text.localeCompare(b.text));
}

/**
 * Best matches first: the exact term, then names that start with the text, then
 * names where every typed word starts a word ("bro acu" finds Acute bronchitis).
 */
export function searchSuggestions(
  index: SuggestIndex,
  typed: string,
  { limit = 8, minLength = 2 }: { limit?: number; minLength?: number } = {}
): string[] {
  const text = plain(typed);
  if (text.length < minLength) return [];
  const typedWords = wordsOf(text);
  if (typedWords.length === 0) return [];

  const ranks: string[][] = [[], [], []];
  for (const term of index) {
    if (term.text === text) ranks[0].push(term.name);
    else if (term.text.startsWith(text)) ranks[1].push(term.name);
    else if (typedWords.every((typedWord) => term.words.some((word) => word.startsWith(typedWord)))) {
      ranks[2].push(term.name);
    }
  }
  return ranks.flat().slice(0, limit);
}
