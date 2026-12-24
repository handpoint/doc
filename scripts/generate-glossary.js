// @ts-check
'use strict';

const yaml = require('js-yaml');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const GLOSSARY_FILE = path.join(ROOT, 'data', 'glossary.yaml');
const OUTPUT_FILE = path.join(ROOT, 'docs', 'reference', 'glossary.md');

// Anchors of the hand-written glossary page that this generated page replaced. Each one is kept
// next to its term, so that existing links still work. The other old anchors equal a term ID.
const OLD_ANCHORS = {
  AVS: ['avs-address-verification-service'],
  'Callback URL': ['callbackurl'],
  Cygma: ['procharge'],
  'Financial status': ['finstatus'],
  MOTO: ['moto-mail-order--telephone-order'],
  P2PE: ['p2pe-point-to-point-encryption'],
  'Surcharge parameters': ['feecalculation'],
  'Tax on fee': ['taxonfee'],
  'Transaction reference': ['transactionreference'],
  'Transaction result ID': ['transactionresultid'],
  // Terms renamed on 2026-12-24 keep the anchor of their old name.
  'American Express MID': ['amex-mid'],
  'Back-office API': ['back-office'],
  'Callback retry': ['callback-retry-schedule', 'terminal-recovery-loop'],
  'Cloud mode': ['integrated-mode'],
  'Connection status': ['connection-state'],
  'Customer reference': ['merchant-reference'],
  'Debug device': ['debug-terminal'],
  'Demo acquirer': ['viscusdummy'],
  'Handpoint Payments App': ['payments-app'],
  'Production device': ['production-terminal'],
  'Remote refund (MOTO)': ['remote-refund'],
  'Remote reversal (MOTO)': ['remote-reversal'],
  'Remote sale (MOTO)': ['remote-sale'],
  'Shared secret key (SSK)': ['ssk', 'shared-secret-handpoint_shared_secret'],
  'Transaction ID (GUID)': ['guid', 'transactionid'],
};

// The page is MDX, so these characters in a heading or a definition would break the build far from the YAML.
const MDX_EXPRESSION_OR_TAG = /[{}<]/;
const MDX_PROBLEM = 'has "{", "}" or "<", which MDX reads as an expression or a tag.';

function termId(term) {
  return term.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// A prefix keeps a category anchor apart from a term anchor: "Fee mitigation" is both.
function categoryId(category) {
  return `category-${category.id}`;
}

/** Throws one error that lists every problem, so that a data fix needs one run. */
function validate(glossary, oldAnchors) {
  const categories = new Set(glossary.categories.map((c) => c.id));
  const terms = new Set(glossary.terms.map((t) => t.term));
  const ids = new Map(glossary.categories.map((c) => [categoryId(c), `category ${c.id}`]));
  const errors = [];
  // An alias that is on two terms would join their search results.
  const aliasOwners = new Map();
  for (const c of glossary.categories) {
    if (MDX_EXPRESSION_OR_TAG.test(c.title)) errors.push(`The category title "${c.title}" ${MDX_PROBLEM}`);
  }
  for (const t of glossary.terms) {
    if (!t.term) {
      errors.push(`A term with the definition "${t.definition}" has no name.`);
      continue;
    }
    if (MDX_EXPRESSION_OR_TAG.test(t.term)) errors.push(`The term "${t.term}" ${MDX_PROBLEM}`);
    if (!termId(t.term)) errors.push(`The term "${t.term}" gives an empty anchor.`);
    if (!t.category) errors.push(`Term "${t.term}" has no category.`);
    else if (!categories.has(t.category)) errors.push(`Term "${t.term}" has the unknown category "${t.category}".`);
    if (!t.definition) errors.push(`Term "${t.term}" has no definition.`);
    else if (MDX_EXPRESSION_OR_TAG.test(t.definition)) {
      errors.push(`The definition of "${t.term}" ${MDX_PROBLEM}`);
    }
    for (const i of t.identifiers || []) {
      if (i.includes('`')) errors.push(`The identifier "${i}" of "${t.term}" has a backtick.`);
    }
    for (const a of t.aliases || []) {
      if (typeof a !== 'string' || !a.trim()) errors.push(`An alias of "${t.term}" is not a text.`);
      else if (MDX_EXPRESSION_OR_TAG.test(a) || a.includes('`')) {
        errors.push(`The alias "${a}" of "${t.term}" has "{", "}", "<" or a backtick.`);
      } else {
        const key = a.trim().toLowerCase();
        if (aliasOwners.has(key)) errors.push(`The alias "${a}" is on "${aliasOwners.get(key)}" and "${t.term}".`);
        aliasOwners.set(key, t.term);
      }
    }
    const anchors = [termId(t.term), ...(oldAnchors[t.term] || [])];
    for (const id of anchors) {
      if (ids.has(id)) errors.push(`"${ids.get(id)}" and "${t.term}" have the same anchor "${id}".`);
      ids.set(id, t.term);
    }
  }
  for (const term of Object.keys(oldAnchors)) {
    if (!terms.has(term)) errors.push(`Old anchors refer to the term "${term}", which is not in the glossary.`);
  }
  if (errors.length) throw new Error(`data/glossary.yaml is not valid:\n${errors.join('\n')}`);
}

function buildEntry(t, oldAnchors) {
  const lines = [];
  for (const id of oldAnchors[t.term] || []) lines.push(`<a id="${id}"></a>`);
  lines.push(`### ${t.term} {#${termId(t.term)}}`, '', t.definition);
  if (t.aliases && t.aliases.length) lines.push('', `Also called: ${t.aliases.join(', ')}.`);
  if (t.identifiers && t.identifiers.length) {
    lines.push('', `Identifiers: ${t.identifiers.map((i) => `\`${i}\``).join(', ')}`);
  }
  return lines.join('\n');
}

function buildSection(category, terms, oldAnchors) {
  const heading = `## ${category.title} {#${categoryId(category)}}`;
  return [heading, ...terms.map((t) => buildEntry(t, oldAnchors))].join('\n\n');
}

function buildGlossaryPage(glossary, oldAnchors = OLD_ANCHORS) {
  validate(glossary, oldAnchors);
  const sections = glossary.categories
    .map((c) => ({ category: c, terms: glossary.terms.filter((t) => t.category === c.id) }))
    .filter((s) => s.terms.length)
    .map((s) => buildSection(s.category, s.terms, oldAnchors));
  return [
    '---',
    'title: Glossary',
    'sidebar_position: 2',
    'description: Definitions for key terms used across Handpoint developer documentation — acquirers, identifiers, transaction lifecycle, and integration concepts.',
    'toc_max_heading_level: 2',
    '---',
    '',
    '{/* Generated from data/glossary.yaml by scripts/generate-glossary.js. Do not edit this file. */}',
    '',
    '# Glossary',
    '',
    'Each term names one concept, and each concept has one term. The terms are grouped by category.',
    '',
    sections.join('\n\n'),
    '',
  ].join('\n');
}

function main() {
  const glossary = yaml.load(fs.readFileSync(GLOSSARY_FILE, 'utf8'));
  fs.writeFileSync(OUTPUT_FILE, buildGlossaryPage(glossary));
  console.log(`✓ Generated docs/reference/glossary.md (${glossary.terms.length} terms)`);
}

if (require.main === module) main();

module.exports = { termId, buildGlossaryPage };
