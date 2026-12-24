# Handpoint docs: contributor guide

This guide covers the conventions, structure, and components used across this documentation site. Read it before adding or editing content so your contribution feels consistent with the rest of the docs.

---

## Repository layout

```
docs/
  acquirers/        One MDX file per acquirer (epi.mdx, paysafe-tsys.mdx…)
  back-office/      Back office REST API pages
  guides/           Use-case / vertical guides (restaurant, clinic…)
  reference/        Cross-cutting reference docs (AVS, partial approval, devices…)
  release-notes/    Release notes index
src/
  components/       React components used in MDX (FlavorSection, AcquirerPageHeader…)
  css/custom.css    All custom styles — one file, sections separated by comments
  data/             Static data used by components (acquirerCaps.js, acquirers.js…)
sidebars.js         Sidebar definitions for all doc sections
```

---

## Writing guidelines

These guidelines apply to all text that a reader sees. That text includes pages, partials, page titles, descriptions, sidebar labels, admonition titles, link text, tables and the skill files in `static/.well-known/skills/`.

They are guidelines, not strict rules. If a guideline makes a sentence less clear, write the clearer sentence. Three sections are different: "Text that never changes", "Headings and anchors" and "Generated files". They protect code, links and the build, so follow them every time.

### Terms

- Use one term for each concept where you can. The [glossary page](docs/reference/glossary.md) gives each term and its definition. Its source is `data/glossary.yaml`. Read the definition before you use a term.
- Choose the term by its meaning in the sentence, not by the word. Some words have more than one meaning in these docs, for example "status", "void", "reference", "callback", "cloud" and "key". Prefer the term of the meaning, for example "financial status", "Interac void" or "transaction reference".
- A terminal is the record in TMS or Console. A device is the physical hardware with a serial number. Write "card reader" for HiLite only.
- A short form, for example "token" for "card token", is fine when the page uses that word for one concept only.
- If readers search for a term by another name, add that name to the `aliases` of the term, for example `Amex` for "American Express". The site search then finds the term by either name, and the glossary shows the aliases.
- If a concept has no term, describe it in a few words. If the concept will stay in the docs, think about adding a term to `data/glossary.yaml` in the same pull request. A term for one fix or one scenario does not need a glossary entry.
- Keep a definition short: one or two sentences of at most 25 words each. Say what the term is. Facts that change often, for example the acquirers that support a feature, belong on the pages, not in the definition.
- A concept of another company, for example its sandbox, its simulator or its SDK callbacks, keeps the name that the company uses.
- Code identifiers keep their names, also when the term is different: `moToSale`, `moToPreAuthorization`, `motoEnabled`, `avsForMoto`, `MoToOptions`, `hapi.motoSale()`, `MOTO_NOT_ENABLED`.

### Spelling

- Prefer US English in prose: "authorization", "canceled", "color".
- Identifiers keep their spelling, in code format: `authorisationCode`, `AUTHORISED`. The prose around them can still use US English.
- When prose names an enum value or a field name, put it in code format, with its exact spelling: `UNDEFINED`, `transactionReference`.

### Case

- Prefer sentence case for headings, page titles, sidebar labels and admonition titles. In sentence case, only the first word and names start with a capital letter.
- Inside a sentence, write a common noun in lowercase, also when it is a glossary term: "Send a pre-authorization reversal."
- Write a Handpoint product name in the form that Handpoint uses: "Cloud API", "Android PAX", "Transaction Feed API".
- Write the name of another company or product as its owner writes it, also at the start of a sentence: "emerchantpay", "Interac", "PAXStore".
- Write an acronym in capital letters with no periods. Its plural adds "s" with no apostrophe: "MIDs".

### Hyphens

- Prefer no hyphen after the prefixes pre-, re-, non-, co-, sub- and un-: "reenter", "nonrefundable", "subtotal".
- Keep the hyphen if the word is confusing without it, or if the stem starts with a capital letter: "re-sign" (sign again), "non-EMV".
- "Pre-authorization" and the glossary terms that have a hyphen keep it.
- A compound modifier before a noun usually takes a hyphen. The same words after the noun do not: "a card-not-present transaction", "the card is not present".

### Short forms

- Prefer the full word: "pre-authorization", "transaction", "configuration". A short form in code stays as it is.
- Industry acronyms need no expansion: EMV, PIN, MOTO, PAN, CVV.
- For other acronyms, write the full name at its first use on a page, with the acronym in parentheses: "address verification service (AVS)". After that, the acronym is enough.

### Text that never changes

A change to this text breaks code, a link or a quote. Leave it as it is:

- Code spans, code blocks, identifiers, field and method names, enum values, endpoints and URLs.
- Link targets. In `[text](target)`, change only the text.
- JSX and HTML tags and their attributes, import and export lines, and MDX comments.
- Quoted messages that a screen, a log or an API shows, and standard labels such as the ISO 8583 response descriptions.
- Release notes in `docs/release-notes/`. They record the names that were in use at that time. To correct a note, add a new one.

### Headings and anchors

- If you change the text of a heading, keep its old anchor: `### Keyed entry {#key-entry-sale}`. Other pages and other sites link to it.
- Give each heading on a page its own anchor. If two headings have the same anchor, a link goes to the first one only.
- Do not add `{#...}` in `static/.well-known/skills/`. The site serves those files as plain Markdown, with no heading IDs.

### Generated files

`yarn generate` writes these files, and it replaces any edit in them. Edit their source, run `yarn generate`, and commit the generated files with the source.

| Generated file | Source |
|---|---|
| The page of each active acquirer in `data/acquirers.yaml` that has no `skip-generate`, for example `docs/acquirers/epi.mdx` | `data/acquirers.yaml`, `data/capabilities.yaml`, `data/processors.yaml`, `src/partials/functions/` |
| `src/data/acquirers.js`, `src/data/acquirerDetails.js`, `src/data/acquirerMatrix.js`, `src/data/capabilities.js`, `static/llms.txt` | `data/acquirers.yaml`, `data/capabilities.yaml` |
| `src/data/referenceIndex.js` | The pages in `docs/reference/` |
| `docs/reference/glossary.md` | `data/glossary.yaml` |

`docs/acquirers/smartboard.mdx` is not generated. Edit it directly.

After you change a YAML file or a partial, run `node scripts/validate.js`. It stops with exit code 1 when the YAML files and the partials do not agree. [AGENTS.md](AGENTS.md) explains the data model.

### Before you open a pull request

1. Run `yarn generate` and `node scripts/validate.js`. Commit the generated files.
2. Read the text that you changed against these guidelines. If you keep text that does not follow a guideline, for example a quote, you can say why in the pull request.
3. Run `yarn test`.
4. Run `yarn docusaurus clear && yarn build`. The build passes even when a link or an anchor is broken, so read the warnings in its output.

### Sources

- Spelling and words: Google developer documentation style guide, [word list](https://developers.google.com/style/wordlist) and [spelling](https://developers.google.com/style/spelling).
- Hyphens: Microsoft Writing Style Guide, [hyphens](https://learn.microsoft.com/en-us/style-guide/punctuation/dashes-hyphens/hyphens) and [the pre- entry](https://learn.microsoft.com/en-us/style-guide/a-z-word-list-term-collections/p/pre).
- "Pre-authorization": the card networks name this authorization type with a hyphen, and most processors use that form.
- The name of a company or a product: the website of its owner.

---

## Acquirer page structure

Every acquirer page (`docs/acquirers/*.mdx`) follows this layout:

```mdx
---
id: <slug>
title: "<Acquirer name>"
description: "Geography. Supports: <comma-separated capability IDs>."
geography: "<US, Canada | Europe | …>"
status: active
card-brands: [Visa, Mastercard, …]
capabilities:
  sale: true
  refund: true
  # … list all supported capabilities
integration-paths:
  - cloud-api
  - android-pax
  # … list supported paths
last-reviewed: "YYYY-MM-DD"
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';
import NotSupported from '@site/src/components/NotSupported';
import AcquirerPageHeader from '@site/src/components/AcquirerPageHeader';
import FlavorSection from '@site/src/components/FlavorSection';

<AcquirerPageHeader currentSlug="<slug>" />

## Functionalities

## Sale {#sale}

### EMV sale {#emv-sale}
…

### Keyed entry {#key-entry-sale}
…
```

**Section order** inside each acquirer page:

1. Sale
2. Refund
3. Reversal (full → partial reversal subsection)
4. Tip adjustment
5. Pre-authorization (create → capture → capture reversal → increase/decrease)
6. Remote sale (card token)
7. Remote refund
8. Tokenization
9. Money remittance
10. Batching
11. Void (Interac-only acquirers)

Only include sections for capabilities the acquirer actually supports.

---

## Section template

Each `###` subsection inside a functionality follows this order. Omit subheadings that have nothing to say.

```mdx
### <Name> {#anchor}

<FlavorSection description="…" paths={[…]}>

<description — one sentence, what it does>

#### When to use it
<one paragraph>

#### Implementation notes

1. …
2. …

#### Code

<Tabs groupId="integration-path">
…
</Tabs>

#### Parameters

| Name | Type | Required | Description |
|---|---|---|---|
…

#### Errors

| Code | Meaning | Recovery |
|---|---|---|
…

#### Testing

…

</FlavorSection>
```

---

## Components

### `<AcquirerPageHeader currentSlug="…" />`

**Required** as the first element in every acquirer page, before any headings. Renders the acquirer selector and integration-path filter. Pass the page's own slug as `currentSlug`.

### `<FlavorSection description="…" paths={[…]}>`

Wraps a code variant that applies to specific integration paths. The `paths` array controls which integration-path selections show this block. The `description` is the label shown in the collapsed summary row.

```jsx
<FlavorSection description="On-device · chip, contactless, or magstripe" paths={["cloud-api","android-pax","android-hilite"]}>
…
</FlavorSection>
```

Available path values: `cloud-api`, `android-pax`, `android-hilite`, `ios-hilite`, `cordova`, `cordova-pax`, `cordova-hilite`, `windows-sdk-pax`, `windows-sdk-bt`, `javascript-sdk`.

### `<NotSupported />`

Drop inside a `<FlavorSection>` to mark a path as explicitly not supported (shows a "Not supported" badge rather than hiding).

### `<ComingSoon />`

Same as `NotSupported` but for planned features. Use sparingly — only when there is a concrete roadmap item.

---

## Callout conventions

| Type | When to use |
|---|---|
| `:::info` | Availability constraints, acquirer-specific scope (geography, merchant enablement) |
| `:::note` | Implementation gotchas, behavior that is not obvious and that applies to most readers |
| `:::warning` | Actions with financial or compliance consequences (batch close, refund deadlines) |
| `:::tip` | Optional optimizations or shortcuts |
| `:::danger` | Never use for docs content — reserved for breaking changes in release notes |

**Do not** use a blanket callout at the top of a page to summarize acquirer restrictions. Place each restriction as an implementation note under the specific section it applies to.

---

## Heading sizes and hierarchy

```
## Sale                    ← h2: main functionality section
### EMV sale               ← h3: flavor / variant (indented, smaller, left-border accent)
#### What this does        ← h4: sub-section within a flavor
```

The CSS enforces this hierarchy automatically — do not override heading sizes with HTML or inline styles.

---

## Adding a new acquirer page

1. Copy an existing page (e.g. `omnipay-emp.mdx`) as a starting template.
2. Add the new slug to `sidebars.js` under the correct geography category.
3. Add the acquirer to `src/data/acquirers.js` (navbar dropdown) and `src/data/acquirerCaps.js` (capability matrix).
4. Add the acquirer to `data/acquirers.yaml` if it drives any generation scripts.
5. Set `last-reviewed` to today's date in the frontmatter.

---

## Adding a new functionality section

1. Add the section under the correct position in the section order (see above).
2. Add the capability key to the page's frontmatter `capabilities:` block.
3. If it's a cross-acquirer capability, add it to `CAPABILITY_LABELS` in `src/components/CapabilitySummary.jsx` and to `CAPS_BY_ID` in `src/data/acquirerCaps.js`.

---

## Style decisions

- **No comments in MDX unless the WHY is not obvious.** The structure itself is documentation.
- **One :::note per section, maximum.** If you have two separate notes, merge them or promote one to an implementation note.
- **Implementation notes are numbered prose, not bullet points.** Use `1.`, `2.`, `3.` — not `-`.
- **Parameter tables** use `| Name | Type | Required | Description |` as the header row, always.
- **Error tables** use `| Code | Meaning | Recovery |`.
- **Testing sections** describe how to trigger each scenario, not just that testing is possible.
- **Links**: use meaningful link text (`[remote sale](#remote-sale)`, not `[here](#remote-sale)`).
- **Dates** in frontmatter: ISO 8601 (`YYYY-MM-DD`).
- **Amounts in code examples**: always in minor units (cents or pence) unless the field explicitly takes major units. Exception: `POST /moto/sale` and `POST /moto/refund` both take `amount` in **major units** as a decimal string (e.g. `"10.00"` = $10.00) — unlike the standard `POST /transactions` path which uses minor units.
