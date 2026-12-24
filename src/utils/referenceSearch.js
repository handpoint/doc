// Search logic shared by the navbar search box and the search page (/reference/reference-search).
// It has no React and no imports, so scripts/__tests__/reference-search.test.js can test it.

export function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalise(text) {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

// A whole-word match, so that the alias "amex" does not match inside "amexco".
function wordPattern(word) {
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(word)}(?=$|[^a-z0-9])`);
}

/**
 * Returns the terms to look for: the query first, then the query with each alias of a word in it.
 * aliasGroups is a list of groups of equal names, in lowercase, for example
 * [['american express', 'amex'], ['level 2', 'level ii']].
 */
export function expandQuery(query, aliasGroups = []) {
  const q = normalise(query);
  if (!q) return [];
  const terms = [q];
  for (const group of aliasGroups) {
    for (const name of group) {
      const pattern = wordPattern(name);
      if (!pattern.test(q)) continue;
      for (const other of group) {
        if (other === name) continue;
        const variant = q.replace(pattern, (match, before) => before + other);
        if (!terms.includes(variant)) terms.push(variant);
      }
    }
  }
  return terms;
}

/**
 * Scores each index entry against the query and its aliases. A heading match counts most, then the
 * page title, then the content. A whole-word match ranks above a match inside a longer word, and a match
 * on the words that were typed ranks above a match on an alias.
 * Returns [{ entry, term }], best first. term is the word that matched, for the highlight.
 */
export function searchReferenceIndex(index, query, aliasGroups = []) {
  const terms = expandQuery(query, aliasGroups);
  if (!terms.length) return [];
  const results = [];
  for (const entry of index) {
    const heading = entry.heading.toLowerCase();
    const page = entry.pageTitle.toLowerCase();
    const content = (entry.content || '').toLowerCase();
    let best = null;
    terms.forEach((term, i) => {
      const word = wordPattern(term);
      // A whole-word match counts in full. A match inside a longer word ("guid" in "guides") counts half.
      const field = (text, weight) => (!text.includes(term) ? 0 : word.test(text) ? weight : weight / 2);
      const score = field(heading, 100) + field(page, 10) + field(content, 1);
      if (!score) return;
      const weighted = i === 0 ? score + 0.5 : score;
      if (!best || weighted > best.score) best = { score: weighted, term };
    });
    if (best) results.push({ entry, term: best.term, score: best.score });
  }
  results.sort((a, b) => b.score - a.score);
  return results.map(({ entry, term }) => ({ entry, term }));
}

/** The text around the first match of term, or null when the content does not contain it. */
export function snippetAround(content, term, radius) {
  if (!content || !term) return null;
  const idx = content.toLowerCase().indexOf(term.toLowerCase());
  if (idx === -1) return null;
  const start = Math.max(0, idx - radius);
  const end = Math.min(content.length, idx + term.length + radius);
  return (start > 0 ? '…' : '') + content.slice(start, end) + (end < content.length ? '…' : '');
}
