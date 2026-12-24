const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { buildGlossaryPage, termId } = require('../generate-glossary');

const categories = [
  { id: 'devices', title: 'Devices' },
  { id: 'cards', title: 'Cards' },
  { id: 'unused', title: 'Unused' },
];
const term = (name, category, extra = {}) => ({ term: name, category, definition: `${name} definition.`, ...extra });
const page = (terms, oldAnchors = {}) => buildGlossaryPage({ categories, terms }, oldAnchors);
const anchorsOf = (markdown) => [...markdown.matchAll(/\{#([^}]+)\}|<a id="([^"]+)"><\/a>/g)].map((m) => m[1] || m[2]);

describe('buildGlossaryPage', () => {
  test('groups the terms by category, in the order of the categories', () => {
    const md = page([term('PAN', 'cards'), term('Terminal', 'devices'), term('CVV', 'cards')]);
    const headings = md.split('\n').filter((l) => l.startsWith('## ') || l.startsWith('### '));
    expect(headings).toEqual([
      '## Devices {#category-devices}',
      '### Terminal {#terminal}',
      '## Cards {#category-cards}',
      '### PAN {#pan}',
      '### CVV {#cvv}',
    ]);
  });

  test('leaves out a category with no terms', () => {
    expect(page([term('PAN', 'cards')])).not.toContain('Unused');
  });

  test('shows the identifiers in code format, and no identifiers line when there are none', () => {
    const md = page([term('Card token', 'cards', { identifiers: ['cardToken', 'CARD_TOKEN'] }), term('PAN', 'cards')]);
    expect(md).toContain('Identifiers: `cardToken`, `CARD_TOKEN`');
    expect(md.match(/Identifiers:/g)).toHaveLength(1);
  });

  test('shows the aliases after the definition, and no aliases line when there are none', () => {
    const md = page([term('American Express', 'cards', { aliases: ['Amex'] }), term('PAN', 'cards')]);
    expect(md).toContain('American Express definition.\n\nAlso called: Amex.');
    expect(md.match(/Also called:/g)).toHaveLength(1);
  });

  test('does not show the sources', () => {
    expect(page([term('PAN', 'cards', { sources: ['docs/reference/pan.md'] })])).not.toContain('docs/reference/pan.md');
  });

  test('puts an old anchor just before the heading of its term', () => {
    const md = page([term('Cygma', 'cards')], { Cygma: ['procharge'] });
    expect(md).toContain('<a id="procharge"></a>\n### Cygma {#cygma}');
  });

  test('keeps every anchor of the hand-written glossary page', () => {
    const glossary = yaml.load(fs.readFileSync(path.join(__dirname, '../../data/glossary.yaml'), 'utf8'));
    const anchors = anchorsOf(buildGlossaryPage(glossary));
    const oldPageAnchors = [
      'acquirer', 'admin-fee', 'authorization-code', 'avs-address-verification-service', 'batch-close',
      'callbackurl', 'card-token', 'cash-discount', 'dual-pricing', 'emerchantpay', 'emv', 'epi',
      'fee-mitigation', 'feecalculation', 'finstatus', 'moto-mail-order--telephone-order',
      'p2pe-point-to-point-encryption', 'partial-approval', 'paysafe', 'paystrax', 'pre-authorization',
      'procharge', 'settlement', 'shared-secret-handpoint_shared_secret', 'surcharge', 'taxonfee',
      'tip-adjustment', 'tokenex', 'transaction-feed-api', 'transactionid', 'transactionreference',
      'transactionresultid', 'undefined', 'viscusdummy',
    ];
    expect(anchors).toEqual(expect.arrayContaining(oldPageAnchors));
    expect(new Set(anchors).size).toBe(anchors.length);
  });

  describe('stops with an error', () => {
    test('when a term has no category', () => {
      expect(() => page([{ term: 'PAN', definition: 'd' }])).toThrow('Term "PAN" has no category.');
    });
    test('when a term has an unknown category', () => {
      expect(() => page([term('PAN', 'money')])).toThrow('Term "PAN" has the unknown category "money".');
    });
    test('when a term has no definition', () => {
      expect(() => page([{ term: 'PAN', category: 'cards' }])).toThrow('Term "PAN" has no definition.');
    });
    test('when two terms have the same anchor', () => {
      expect(() => page([term('Sub-MID', 'cards'), term('Sub MID', 'cards')])).toThrow('"Sub-MID" and "Sub MID" have the same anchor "sub-mid"');
    });
    test('when an old anchor is the anchor of another term', () => {
      expect(() => page([term('PAN', 'cards'), term('CVV', 'cards')], { CVV: ['pan'] })).toThrow('have the same anchor "pan"');
    });
    test('when an old anchor refers to a term that is not in the glossary', () => {
      expect(() => page([term('PAN', 'cards')], { ProCharge: ['procharge'] })).toThrow('the term "ProCharge", which is not in the glossary');
    });
    test('when a term has no name', () => {
      expect(() => page([{ category: 'cards', definition: 'The card number.' }])).toThrow('A term with the definition "The card number." has no name.');
    });
    test('when a definition has a character that MDX reads as code', () => {
      expect(() => page([term('PAN', 'cards', { definition: 'Up to {19} digits.' })])).toThrow('The definition of "PAN" has "{", "}" or "<"');
      expect(() => page([term('PAN', 'cards', { definition: 'Has <19 digits.' })])).toThrow('The definition of "PAN" has "{", "}" or "<"');
    });
    test('when a term name or a category title has a character that MDX reads as code', () => {
      expect(() => page([term('Amount <limit>', 'cards')])).toThrow('The term "Amount <limit>" has "{", "}" or "<"');
      expect(() => buildGlossaryPage({ categories: [{ id: 'cards', title: 'Cards {all}' }], terms: [term('PAN', 'cards')] }, {}))
        .toThrow('The category title "Cards {all}" has "{", "}" or "<"');
    });
    test('when a term name gives an empty anchor', () => {
      expect(() => page([term('—', 'cards')])).toThrow('The term "—" gives an empty anchor.');
    });
    test('when an identifier has a backtick', () => {
      expect(() => page([term('PAN', 'cards', { identifiers: ['card`Number'] })])).toThrow('The identifier "card`Number" of "PAN" has a backtick.');
    });
    test('when an alias has a character that MDX reads as code, or a backtick', () => {
      expect(() => page([term('PAN', 'cards', { aliases: ['{pan}'] })])).toThrow('The alias "{pan}" of "PAN" has "{", "}", "<" or a backtick.');
      expect(() => page([term('PAN', 'cards', { aliases: ['`pan`'] })])).toThrow('The alias "`pan`" of "PAN" has');
    });
    test('when an alias is not a text', () => {
      expect(() => page([term('PAN', 'cards', { aliases: [16] })])).toThrow('An alias of "PAN" is not a text.');
    });
    test('when two terms have the same alias', () => {
      expect(() => page([term('PAN', 'cards', { aliases: ['Card number'] }), term('Card', 'cards', { aliases: ['card number'] })]))
        .toThrow('The alias "card number" is on "PAN" and "Card".');
    });
    test('with every problem in one message', () => {
      expect(() => page([{ term: 'PAN' }, { term: 'CVV', category: 'cards' }])).toThrow(/PAN" has no category[\s\S]*CVV" has no definition/);
    });
  });
});

describe('termId', () => {
  test('is the term in lowercase, with a hyphen for each run of other characters', () => {
    expect(termId('Pre-authorization capture')).toBe('pre-authorization-capture');
    expect(termId('Transaction result ID')).toBe('transaction-result-id');
    expect(termId('PAX (Store)')).toBe('pax-store');
  });
});
