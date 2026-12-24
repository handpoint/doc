import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useHistory } from '@docusaurus/router';
import loadReferenceIndex from '@site/src/utils/loadReferenceIndex';
import { escapeRegExp, searchReferenceIndex, snippetAround } from '@site/src/utils/referenceSearch';

const DROPDOWN_MAX = 8;

function highlight(text, term) {
  if (!term) return text;
  const parts = text.split(new RegExp(`(${escapeRegExp(term)})`, 'gi'));
  return parts.map((p, i) =>
    p.toLowerCase() === term.toLowerCase()
      ? <mark key={i} className="ns-mark">{p}</mark>
      : p
  );
}

export default function ReferenceSearchNavbarItem() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [data, setData] = useState(null);
  const [activeIdx, setActiveIdx] = useState(-1);
  const inputRef = useRef(null);
  const containerRef = useRef(null);
  const timerRef = useRef(null);
  const history = useHistory();

  const url = (r) => r.anchor ? `${r.pagePath}#${r.anchor}` : r.pagePath;
  const allResultsUrl = `/reference/reference-search?q=${encodeURIComponent(query)}`;

  const runSearch = useCallback((v) => {
    const all = data && v.trim() ? searchReferenceIndex(data.referenceIndex, v, data.searchAliases) : [];
    setResults(all.slice(0, DROPDOWN_MAX));
    setTotalMatches(all.length);
    setActiveIdx(-1);
  }, [data]);

  // The index loads when the search box opens. Search again when it arrives.
  useEffect(() => { if (data) runSearch(query); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleChange = useCallback((e) => {
    const v = e.target.value;
    setQuery(v);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => runSearch(v), 120);
  }, [runSearch]);

  const openSearch = useCallback(() => {
    setOpen(true);
    loadReferenceIndex().then(setData, () => {});
    setTimeout(() => inputRef.current?.focus(), 0);
  }, []);

  const closeSearch = useCallback(() => {
    setOpen(false);
    setQuery('');
    setResults([]);
    setTotalMatches(0);
    setActiveIdx(-1);
  }, []);

  const navigate = useCallback((target) => {
    closeSearch();
    history.push(target);
  }, [closeSearch, history]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (!containerRef.current?.contains(e.target)) closeSearch();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, closeSearch]);

  // Keyboard navigation
  const handleKeyDown = useCallback((e) => {
    const itemCount = results.length + (query.trim() ? 1 : 0); // results + "view all"
    if (e.key === 'Escape') { closeSearch(); return; }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx(i => Math.min(i + 1, itemCount - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx(i => Math.max(i - 1, -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIdx === results.length) {
        navigate(allResultsUrl); // "View all results" row
      } else if (activeIdx >= 0 && results[activeIdx]) {
        navigate(url(results[activeIdx].entry));
      } else if (query.trim()) {
        navigate(allResultsUrl);
      }
    }
  }, [results, activeIdx, query, allResultsUrl, navigate, url]);

  return (
    <div className="ns-wrap" ref={containerRef}>
      {/* Collapsed trigger */}
      {!open && (
        <button className="ns-trigger" onClick={openSearch} aria-label="Search reference docs">
          <svg className="ns-trigger__icon" viewBox="0 0 20 20" fill="currentColor" width="18" height="18">
            <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
          </svg>
          <span className="ns-trigger__label">Search docs…</span>
        </button>
      )}

      {/* Expanded search */}
      {open && (
        <div className="ns-expanded">
          <div className="ns-bar">
            <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16" className="ns-bar__icon">
              <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
            </svg>
            <input
              ref={inputRef}
              type="search"
              className="ns-bar__input"
              placeholder="Search reference docs…"
              value={query}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              aria-label="Search reference documentation"
              aria-expanded={results.length > 0}
              aria-autocomplete="list"
            />
            <button className="ns-bar__close" onClick={closeSearch} aria-label="Close search">✕</button>
          </div>

          {query.trim() && (
            <div className="ns-dropdown" role="listbox">
              {results.length === 0 ? (
                <div className="ns-dropdown__empty">{data ? `No results for "${query}"` : 'Loading…'}</div>
              ) : (
                <>
                  {results.map(({ entry: r, term }, i) => {
                    const snippet = snippetAround(r.content, term, 60);
                    return (
                      <a
                        key={i}
                        href={url(r)}
                        className={`ns-result${activeIdx === i ? ' ns-result--active' : ''}`}
                        onClick={(e) => { e.preventDefault(); navigate(url(r)); }}
                        role="option"
                        aria-selected={activeIdx === i}
                      >
                        <div className="ns-result__breadcrumb">
                          <span className="ns-result__page">{highlight(r.pageTitle, term)}</span>
                          {r.heading && (
                            <>
                              <span className="ns-result__sep"> › </span>
                              <span className="ns-result__heading">{highlight(r.heading, term)}</span>
                            </>
                          )}
                        </div>
                        {snippet && (
                          <div className="ns-result__snippet">{highlight(snippet, term)}</div>
                        )}
                      </a>
                    );
                  })}
                  <a
                    href={allResultsUrl}
                    className={`ns-all-results${activeIdx === results.length ? ' ns-result--active' : ''}`}
                    onClick={(e) => { e.preventDefault(); navigate(allResultsUrl); }}
                    role="option"
                    aria-selected={activeIdx === results.length}
                  >
                    View all {totalMatches} results for "{query}" →
                  </a>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
