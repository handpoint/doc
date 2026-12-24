const { parseFrontmatter, stripMarkdown, tableRowToText, buildAliasGroups } = require('../generate-reference-index');
const { expandQuery, searchReferenceIndex, snippetAround } = require('../../src/utils/referenceSearch');

describe('stripMarkdown', () => {
  test('keeps the cells of a table, and removes the divider row', () => {
    const md = [
      '| Code | Meaning |',
      '|---|---|',
      '| `4258` `SURCHARGE_NOT_ENABLED` | The merchant is not configured to surcharge |',
    ].join('\n');
    const text = stripMarkdown(md);
    expect(text).toContain('4258 SURCHARGE_NOT_ENABLED · The merchant is not configured to surcharge');
    expect(text).not.toContain('---');
  });

  test('keeps inline code as written, with its underscores and braces', () => {
    expect(stripMarkdown('Send `customerReference` and `{guid}`.')).toBe('Send customerReference and {guid}.');
  });

  test('keeps the underscores of an identifier outside code', () => {
    expect(stripMarkdown('The reason is FEE_AMOUNT_MISSING.')).toBe('The reason is FEE_AMOUNT_MISSING.');
  });

  test('still removes emphasis around whole words', () => {
    expect(stripMarkdown('This is **important** and _soon_.')).toBe('This is important and soon.');
  });

  test('leaves out fenced code blocks', () => {
    expect(stripMarkdown('Before\n```kotlin\nval secret = 1\n```\nAfter')).toBe('Before After');
  });
});

describe('parseFrontmatter', () => {
  test('reads unlisted: true, so that the index leaves the page out', () => {
    expect(parseFrontmatter('---\ntitle: SAF\nunlisted: true\n---\n# SAF').unlisted).toBe(true);
    expect(parseFrontmatter('---\ntitle: SAF\n---\n# SAF').unlisted).toBe(false);
  });
});

describe('tableRowToText', () => {
  test('returns an empty string for an aligned divider row', () => {
    expect(tableRowToText('| :--- | :---: |')).toBe('');
  });
});

describe('buildAliasGroups', () => {
  test('makes one lowercase group per term with aliases, without the part in parentheses', () => {
    const glossary = {
      terms: [
        { term: 'American Express', aliases: ['Amex', 'AMEX'] },
        { term: 'Transaction ID (GUID)', aliases: ['GUID'] },
        { term: 'PAN' },
      ],
    };
    expect(buildAliasGroups(glossary)).toEqual([
      ['american express', 'amex'],
      ['transaction id', 'guid'],
    ]);
  });

  test('returns no groups when there is no glossary', () => {
    expect(buildAliasGroups(null)).toEqual([]);
  });
});

describe('expandQuery', () => {
  const groups = [['american express', 'amex'], ['level 2', 'level ii']];

  test('adds the other names of an alias', () => {
    expect(expandQuery('Amex', groups)).toEqual(['amex', 'american express']);
  });

  test('replaces an alias inside a longer query', () => {
    expect(expandQuery('amex refund', groups)).toEqual(['amex refund', 'american express refund']);
  });

  test('matches whole words only', () => {
    expect(expandQuery('amexco', groups)).toEqual(['amexco']);
  });

  test('returns nothing for an empty query', () => {
    expect(expandQuery('   ', groups)).toEqual([]);
  });
});

describe('searchReferenceIndex', () => {
  const index = [
    { pageTitle: 'Cards', heading: 'American Express', content: 'Receipts print the counter.' },
    { pageTitle: 'Receipts', heading: 'Counter', content: 'Required for Amex.' },
    { pageTitle: 'Other', heading: 'Nothing', content: 'No match here.' },
  ];
  const groups = [['american express', 'amex']];

  test('finds the entries that use any name of the group, and says which name matched', () => {
    const results = searchReferenceIndex(index, 'amex', groups);
    expect(results.map((r) => [r.entry.heading, r.term])).toEqual([
      ['American Express', 'american express'],
      ['Counter', 'amex'],
    ]);
  });

  test('ranks a whole-word match above a match inside a longer word', () => {
    const entries = [
      { pageTitle: 'Matrix', heading: 'Related guides', content: '' },
      { pageTitle: 'Glossary', heading: 'Transaction ID (GUID)', content: '' },
    ];
    expect(searchReferenceIndex(entries, 'guid').map((r) => r.entry.heading)).toEqual(['Transaction ID (GUID)', 'Related guides']);
  });

  test('works without aliases', () => {
    expect(searchReferenceIndex(index, 'counter')).toHaveLength(2);
  });
});

describe('snippetAround', () => {
  test('returns the text around the match, with ellipses', () => {
    expect(snippetAround('aaaa needle bbbb', 'needle', 2)).toBe('…a needle b…');
  });

  test('returns null when the term is not in the content', () => {
    expect(snippetAround('aaaa', 'needle', 2)).toBeNull();
  });
});
