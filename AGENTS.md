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
