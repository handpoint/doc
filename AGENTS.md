# Handpoint developer docs: agent guide

This file is for AI coding agents that work in this repository. People start with [CONTRIBUTING.md](CONTRIBUTING.md).

## The repository

- A Docusaurus 3 site with Markdown and MDX pages. The repository is public.
- Pull requests target `internal-preview`. Make your branch from `origin/internal-preview`.
- Read [CONTRIBUTING.md](CONTRIBUTING.md) before you edit. It gives the page structure, the components, the callouts and the "Writing guidelines".

## Commands

| Command | What it does |
|---|---|
| `yarn generate` | Writes the generated files. See "Generated files" in CONTRIBUTING.md. |
| `yarn test` | Runs the jest tests of the scripts in `scripts/`. |
| `yarn docusaurus clear && yarn build` | Builds the site. A broken link or anchor does not stop the build, so read the warnings. |

## Rules for agents

1. Read each sentence before you change a word in it. A word can have a different meaning in a different sentence. Do not use a script to replace a word in many files, unless you read each use.
2. Choose the term from `data/glossary.yaml` by its meaning in the sentence. Read its definition first.
3. Do not change the text that "Text that never changes" in CONTRIBUTING.md lists. That text is code, identifiers, link targets, JSX attributes, quoted messages, standard labels and release notes.
4. Do not edit a generated file. Edit its source, then run `yarn generate`.
5. When you change a page, also update its skill file in `static/.well-known/skills/`. The README section "Agent skills system" gives the pairs.
6. Before you commit, read each sentence that you changed against the "Writing guidelines" in CONTRIBUTING.md. If you keep text that does not follow a guideline, say why in the pull request.
7. Do not add a list of words to avoid. The glossary gives the term to use.
8. Do not merge `docs/reference/acquirer-capabilities-matrix.mdx` or `docs/reference/full-matrix.mdx` to `main`. They are internal pages.

## Data model

The acquirer pages are generated. Four sources feed `scripts/generate-acquirer-pages.js`:

| Source | What it holds |
|---|---|
| `data/capabilities.yaml` | The capabilities: heading, panel label, partials and flavor descriptions |
| `data/acquirers.yaml` | The support of each acquirer for each integration path: `public`, `coming-soon` or `not-supported`. An absent path is hidden. |
| `data/processors.yaml` | The known issues of each processor. The generator puts them in the partials at the `{/* ACQUIRER_NOTE_INJECTION_POINT */}` marker. |
| `src/partials/functions/` | The text, code, parameters, errors and tests of each capability, shared by all acquirers |

- To add a capability, run `node scripts/new-capability.js <key> "<Heading>" "<Panel label>"`. Then fill in `data/capabilities.yaml`, add the capability to each acquirer in `data/acquirers.yaml`, and write the partial.
- To add a flavor, write `src/partials/functions/<capability>/<flavor>.mdx`, add it under `flavors:` of the capability in `data/capabilities.yaml`, and nest it under the capability in `data/acquirers.yaml`.
- Set `min-sdk` only when the SDK version is in production.
- After a change, run `yarn generate`, then `node scripts/validate.js`. The validator stops with exit code 1 when the YAML files and the partials do not agree.

## Facts that agents get wrong

- **Two hosts.** Send transactions and poll with `transactionResultId` on `cloud.handpoint.com`. Query the status with `transactionReference` (`/transactions/{ref}/status`) on `transactions.handpoint.com`.
- **Callback header.** The terminal sends the `token` in the `AUTH-TOKEN` header (HTTP/2 makes it `auth-token`). It is not `Authorization`.
- **Callback certificate.** PAX terminals run Android 5.1 to 12. The certificate of the `callbackUrl` must come from a widely recognized CA, for example DigiCert, GlobalSign or Sectigo. With another certificate, the result is never delivered and there is no error.
- **iOS credentials.** The iOS `Credential` class has `acquirer`, `mid` and `tid` only. It has no `externalId`.
- **Paysafe and TNS.** Paysafe sends Interac transactions through TNS. Do not write this in public pages, skill files or examples. Call the acquirer Paysafe.
- **Tip adjustment and partial refund on TSYS.** Set the tip to 0, make the refund, then set the tip again. `data/processors.yaml` holds this note, so do not write acquirer names in the partial.
