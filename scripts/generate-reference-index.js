#!/usr/bin/env node
/**
 * Generates src/data/referenceIndex.js — a searchable index of all reference page sections, and the
 * search aliases from data/glossary.yaml.
 * Run: node scripts/generate-reference-index.js
 * Re-run whenever reference pages or the glossary change.
 */

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const ROOT = path.join(__dirname, '..');
const REFERENCE_DIR = path.join(ROOT, 'docs/reference');
const GLOSSARY_FILE = path.join(ROOT, 'data/glossary.yaml');
const OUTPUT = path.join(ROOT, 'src/data/referenceIndex.js');

// Text kept per section. Error-code and field tables are long, and a match past the limit is lost.
const MAX_SECTION_CHARS = 6000;

function parseFrontmatter(raw) {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) return { id: null, title: null, unlisted: false, rest: raw };
  const block = match[1];
  const rest = raw.slice(match[0].length);
  const idMatch = block.match(/^id:\s*["']?(.+?)["']?\s*$/m);
  const titleMatch = block.match(/^title:\s*["']?(.+?)["']?\s*$/m);
  return {
    id: idMatch ? idMatch[1].trim() : null,
    title: titleMatch ? titleMatch[1].trim() : null,
    // An unlisted page is out of the sidebar and the sitemap, so the search leaves it out too.
    unlisted: /^unlisted:\s*true\s*$/m.test(block),
    rest,
  };
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')           // strip HTML/JSX tags
    .replace(/[^\w\s-]/g, ' ')         // remove special chars
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

// A table row becomes its cells, separated by " · ". A divider row (|---|---|) is removed.
function tableRowToText(line) {
  const trimmed = line.trim();
  if (/^\|?[\s|:-]+\|?$/.test(trimmed)) return '';
  return trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
    .filter(Boolean)
    .join(' · ');
}

/**
 * Makes the searchable text of a section. Tables and inline code stay searchable: developers search
 * error codes, field names and enum values. Fenced code blocks are left out.
 */
function stripMarkdown(text) {
  // Keep inline code as it is written. The other rules below would change it, for example the
  // emphasis rule would remove the underscores of SURCHARGE_NOT_ENABLED.
  const code = [];
  const protect = (s) => `\u0000${code.push(s) - 1}\u0000`;
  return text
    .replace(/```[\s\S]*?```/g, '')                                   // fenced code blocks
    .replace(/`([^`\n]+)`/g, (m, c) => protect(c))                     // inline code → kept
    .replace(/^\s*\|.*\|\s*$/gm, (row) => tableRowToText(row))         // table rows → cells
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')                         // links/images → text
    .replace(/^#+\s+/gm, '')                                           // heading markers
    .replace(/(^|[^\w])([*_]{1,3})(?=\S)([^*_\n]+?)\2(?=[^\w]|$)/gm, '$1$3') // bold/italic, whole words only
    .replace(/^>\s*/gm, '')                                            // blockquotes
    .replace(/^[-*+]\s+/gm, '')                                        // list bullets
    .replace(/^\d+\.\s+/gm, '')                                        // ordered lists
    .replace(/^import\s+.+$/gm, '')                                    // MDX imports
    .replace(/<[^>]+>/g, ' ')                                          // JSX/HTML tags
    .replace(/\{[^}]+\}/g, '')                                         // JSX expressions
    .replace(/:::[\w]*/g, '')                                          // Docusaurus admonitions
    .replace(/\u0000(\d+)\u0000/g, (m, i) => code[Number(i)])           // inline code back
    .replace(/\s{2,}/g, ' ')                                           // collapse whitespace
    .trim();
}

function extractSections(content) {
  const lines = content.split('\n');
  const sections = [];
  let currentHeading = null;
  let currentAnchor = null;
  let currentLevel = 0;
  let currentLines = [];
  let inCodeBlock = false;

  const flush = () => {
    if (currentHeading) {
      const raw = currentLines.join('\n');
      const text = stripMarkdown(raw).slice(0, MAX_SECTION_CHARS);
      sections.push({ heading: currentHeading, anchor: currentAnchor, level: currentLevel, content: text });
    }
    currentLines = [];
  };

  for (const line of lines) {
    if (line.startsWith('```')) { inCodeBlock = !inCodeBlock; currentLines.push(line); continue; }
    if (inCodeBlock) { currentLines.push(line); continue; }

    const h2 = line.match(/^## (.+?)(?:\s*\{#([^}]+)\})?\s*$/);
    const h3 = line.match(/^### (.+?)(?:\s*\{#([^}]+)\})?\s*$/);

    if (h2) {
      flush();
      const text = h2[1].replace(/<[^>]+>/g, '').trim();
      currentHeading = text;
      currentAnchor = h2[2] || slugify(text);
      currentLevel = 2;
    } else if (h3) {
      flush();
      const text = h3[1].replace(/<[^>]+>/g, '').trim();
      currentHeading = text;
      currentAnchor = h3[2] || slugify(text);
      currentLevel = 3;
    } else {
      currentLines.push(line);
    }
  }
  flush();
  return sections;
}

/**
 * One group per glossary term that has aliases: the term and its aliases, in lowercase. A search for one
 * name also finds the others. A part in parentheses is left out of the term: "Transaction ID (GUID)" gives
 * "transaction id", and "guid" comes from the aliases.
 */
function buildAliasGroups(glossary) {
  const groups = [];
  for (const t of (glossary && glossary.terms) || []) {
    if (!t.aliases || !t.aliases.length) continue;
    const names = [t.term.replace(/\s*\([^)]*\)\s*$/, ''), ...t.aliases]
      .map((n) => String(n).toLowerCase().replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const unique = [...new Set(names)];
    if (unique.length > 1) groups.push(unique);
  }
  return groups;
}

function buildIndex(referenceDir) {
  const files = fs.readdirSync(referenceDir)
    .filter(f => /\.(md|mdx)$/.test(f))
    .sort();

  const index = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(referenceDir, file), 'utf8');
    const { id, title, unlisted, rest } = parseFrontmatter(raw);
    if (unlisted) continue;

    const pageId = id || file.replace(/\.mdx?$/, '');
    const pageTitle = title || pageId;
    const pagePath = `/reference/${pageId}`;

    for (const s of extractSections(rest)) {
      index.push({
        pageTitle,
        pagePath,
        heading: s.heading,
        anchor: s.anchor,
        level: s.level,
        content: s.content,
      });
    }
  }
  return { index, fileCount: files.length };
}

function main() {
  const { index, fileCount } = buildIndex(REFERENCE_DIR);
  const glossary = fs.existsSync(GLOSSARY_FILE) ? yaml.load(fs.readFileSync(GLOSSARY_FILE, 'utf8')) : null;
  const aliases = buildAliasGroups(glossary);

  const output = `// Auto-generated by scripts/generate-reference-index.js — do not edit manually.
// Re-run: node scripts/generate-reference-index.js
export const referenceIndex = ${JSON.stringify(index, null, 2)};

// Groups of equal names, from the aliases in data/glossary.yaml.
export const searchAliases = ${JSON.stringify(aliases, null, 2)};
`;

  fs.writeFileSync(OUTPUT, output, 'utf8');
  console.log(`Done — ${index.length} sections indexed across ${fileCount} files, ${aliases.length} alias groups.`);
}

if (require.main === module) main();

module.exports = { parseFrontmatter, stripMarkdown, tableRowToText, extractSections, buildAliasGroups, slugify };
