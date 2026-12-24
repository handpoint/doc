import React, { useState, useRef, useCallback, useEffect } from 'react';
import Link from '@docusaurus/Link';
import { useLocation } from '@docusaurus/router';
import loadReferenceIndex from '@site/src/utils/loadReferenceIndex';
import { escapeRegExp, searchReferenceIndex, snippetAround } from '@site/src/utils/referenceSearch';

const MAX_RESULTS = 30;
const SNIPPET_RADIUS = 120; // chars of context either side of match

function highlight(text, term) {
  if (!term) return text;
  const parts = text.split(new RegExp(`(${escapeRegExp(term)})`, 'gi'));
  return parts.map((p, i) =>
    p.toLowerCase() === term.toLowerCase()
      ? <mark key={i} className="ref-search__mark">{p}</mark>
      : p
  );
}

export default function ReferenceSearch() {
  const location = useLocation();
  const initialQ = new URLSearchParams(location.search).get('q') || '';
  const [query, setQuery] = useState(initialQ);
  const [results, setResults] = useState([]);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    let active = true;
    loadReferenceIndex().then(
      (loaded) => { if (active) setData(loaded); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, []);

  const search = useCallback((raw) => {
    if (!data || !raw.trim()) { setResults([]); return; }
    setResults(searchReferenceIndex(data.referenceIndex, raw, data.searchAliases).slice(0, MAX_RESULTS));
  }, [data]);

  // Run the query from the URL (?q=) once the index has loaded.
  useEffect(() => { search(query); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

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
          placeholder="Search all reference pages — e.g. customerReference, pre-auth, Amex…"
          value={query}
          onChange={handleChange}
          autoFocus
          aria-label="Search reference docs"
        />
        {query && (
          <button className="ref-search__clear" onClick={handleClear} aria-label="Clear">✕</button>
        )}
      </div>

      {failed && (
        <p className="ref-search__count">The search index did not load. Reload the page to try again.</p>
      )}

      {query && data && (
        <p className="ref-search__count">
          {results.length === 0
            ? `No results for "${query}"`
            : `${results.length}${results.length === MAX_RESULTS ? '+' : ''} result${results.length !== 1 ? 's' : ''} for "${query}"`}
        </p>
      )}

      {results.length > 0 && (
        <ul className="ref-search__list">
          {results.map(({ entry: r, term }, i) => {
            const snippet = snippetAround(r.content, term, SNIPPET_RADIUS);
            return (
              <li key={i} className="ref-search__item">
                <Link to={url(r)} className="ref-search__link">
                  <div className="ref-search__breadcrumb">
                    <span className="ref-search__page">{highlight(r.pageTitle, term)}</span>
                    {r.heading && (
                      <>
                        <span className="ref-search__sep"> › </span>
                        <span className="ref-search__heading">{highlight(r.heading, term)}</span>
                      </>
                    )}
                  </div>
                  {snippet && (
                    <div className="ref-search__snippet">{highlight(snippet, term)}</div>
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
