import React, { useState, useRef, useCallback, useEffect } from 'react';
import { referenceIndex } from '@site/src/data/referenceIndex';
import Link from '@docusaurus/Link';
import { useLocation } from '@docusaurus/router';

const MAX_RESULTS = 30;
const SNIPPET_RADIUS = 120; // chars of context either side of match

function highlight(text, term) {
  if (!term) return text;
  const parts = text.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
  return parts.map((p, i) =>
    p.toLowerCase() === term.toLowerCase()
      ? <mark key={i} className="ref-search__mark">{p}</mark>
      : p
  );
}

function buildSnippet(content, term) {
  if (!content) return null;
  const idx = content.toLowerCase().indexOf(term.toLowerCase());
  if (idx === -1) return null;
  const start = Math.max(0, idx - SNIPPET_RADIUS);
  const end = Math.min(content.length, idx + term.length + SNIPPET_RADIUS);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < content.length ? '…' : '';
  return <>{prefix}{highlight(content.slice(start, end), term)}{suffix}</>;
}

export default function ReferenceSearch() {
  const location = useLocation();
  const initialQ = new URLSearchParams(location.search).get('q') || '';
  const [query, setQuery] = useState(initialQ);
  const [results, setResults] = useState(() => {
    if (!initialQ.trim()) return [];
    const tl = initialQ.toLowerCase();
    const scored = referenceIndex
      .map(entry => {
        const inH = entry.heading.toLowerCase().includes(tl);
        const inC = (entry.content || '').toLowerCase().includes(tl);
        const inP = entry.pageTitle.toLowerCase().includes(tl);
        if (!inH && !inC && !inP) return null;
        return { entry, score: (inH ? 100 : 0) + (inP ? 10 : 0) + (inC ? 1 : 0) };
      })
      .filter(Boolean);
    scored.sort((a, b) => b.score - a.score);
    return scored.map(s => s.entry);
  });
  const timerRef = useRef(null);

  const search = useCallback((raw) => {
    const term = raw.trim();
    if (!term) { setResults([]); return; }

    const tl = term.toLowerCase();
    const scored = [];

    for (const entry of referenceIndex) {
      const headingLc = entry.heading.toLowerCase();
      const contentLc = (entry.content || '').toLowerCase();
      const pageLc = entry.pageTitle.toLowerCase();

      const inHeading = headingLc.includes(tl);
      const inContent = contentLc.includes(tl);
      const inPage = pageLc.includes(tl);

      if (!inHeading && !inContent && !inPage) continue;

      // Score: heading match > page title match > content match
      const score = (inHeading ? 100 : 0) + (inPage ? 10 : 0) + (inContent ? 1 : 0);
      scored.push({ entry, score });
    }

    scored.sort((a, b) => b.score - a.score);
    setResults(scored.slice(0, MAX_RESULTS).map(s => s.entry));
  }, []);

  const handleChange = useCallback((e) => {
    const v = e.target.value;
    setQuery(v);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => search(v), 150);
  }, [search]);

  const handleClear = useCallback(() => {
    setQuery('');
    setResults([]);
  }, []);

  const url = (r) => r.anchor ? `${r.pagePath}#${r.anchor}` : r.pagePath;

  return (
    <div className="ref-search">
      <div className="ref-search__bar">
        <span className="ref-search__icon" aria-hidden>🔍</span>
        <input
          type="search"
          className="ref-search__input"
          placeholder="Search all reference pages — e.g. tipAmount, pre-auth, reversal…"
          value={query}
          onChange={handleChange}
          autoFocus
          aria-label="Search reference docs"
        />
        {query && (
          <button className="ref-search__clear" onClick={handleClear} aria-label="Clear">✕</button>
        )}
      </div>

      {query && (
        <p className="ref-search__count">
          {results.length === 0
            ? `No results for "${query}"`
            : `${results.length}${results.length === MAX_RESULTS ? '+' : ''} result${results.length !== 1 ? 's' : ''} for "${query}"`}
        </p>
      )}

      {results.length > 0 && (
        <ul className="ref-search__list">
          {results.map((r, i) => {
            const snippet = buildSnippet(r.content, query.trim());
            return (
              <li key={i} className="ref-search__item">
                <Link to={url(r)} className="ref-search__link">
                  <div className="ref-search__breadcrumb">
                    <span className="ref-search__page">{highlight(r.pageTitle, query.trim())}</span>
                    {r.heading && (
                      <>
                        <span className="ref-search__sep"> › </span>
                        <span className="ref-search__heading">{highlight(r.heading, query.trim())}</span>
                      </>
                    )}
                  </div>
                  {snippet && (
                    <div className="ref-search__snippet">{snippet}</div>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
