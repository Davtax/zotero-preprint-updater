# Preprint Updater for Zotero

A Zotero plugin that finds preprints in your library that have since been published and replaces
them with the published article. Your notes, tags, collections and related items carry over.

Works with **Zotero 7, 8, 9 and 10** on Windows, macOS and Linux.

## What it does

1. **Finds candidates:** items of type *Preprint*, items with an arXiv ID or a bioRxiv/medRxiv DOI,
   and (optionally) journal articles that have no DOI.
2. **Looks up the published version** in OpenAlex, arXiv, bioRxiv/medRxiv, Crossref and Semantic
   Scholar. A title search on Crossref is the last resort; its results are marked as guesses.
3. **Shows every match in one window.** For each one you choose:
   - **Create and migrate**: create the published item and move everything over.
   - **Open in browser only**: just open the article page.
   - **Skip for now**: ask again next time.
   - **Not the same paper**: never suggest this match again.
4. **Migrates** the matches you confirm:
   - It creates the published item from its DOI. If that DOI is already in your library, it merges
     the preprint into the existing item instead, so you don't get a duplicate.
   - It copies collections, tags, child notes and related items, and links the old and new items as
     related.
   - It downloads the **published** PDF (never the arXiv copy). If it can't, it opens the publisher
     page so you only need to drag the PDF onto the new item.
   - It moves the old preprint to the trash, unless its PDF has annotations. In that case the
     preprint is kept and linked to the new item, because annotations can't move to a different PDF.

### Accepted but not yet published

Some publishers register the DOI weeks before the article appears. In that case the reference is
updated right away, the preprint PDF moves to the new item for now, and the item is tagged
`_awaiting-published-PDF`. A later check fetches the published PDF and removes the tag. To stop
tracking an item, remove the tag yourself.

## Install

1. Download `preprint-updater.xpi` from the
   [latest release](https://github.com/Davtax/zotero-preprint-updater/releases/latest).
2. In Zotero: **Tools → Plugins**, click the gear icon, then **Install Plugin From File…** and pick the file.

Zotero updates the plugin automatically after that.

## Use

- **Whole library:** Tools → *Check Preprints for Published Versions…*
  Results are remembered, so later checks are fast. Preprints with no published version yet are
  checked again after 14 days (you can change this).
- **Selected items:** right-click → *Check Selected for Published Version*. This always checks again.

Nothing in your library changes until you click **Apply**. Cancel leaves everything as it was.

## Settings

Zotero → Settings → **Preprint Updater**:

- What to copy (collections, tags, notes, related items)
- What happens to the old preprint: trash unless annotated (default), always trash, or always keep
- Download the PDF automatically and open the browser when that fails
- Whether to check journal articles without a DOI, and how often to recheck
- Which sources to use
- Optional contact email and API keys for faster lookups (OpenAlex, Semantic Scholar).
  They are empty by default; nothing is sent unless you fill them in.
- *Forget all previous checks* to start fresh

## Privacy

The plugin only sends identifiers (DOIs, arXiv IDs) and, for the title search, titles and author
names to public scholarly APIs. Your email and API keys are sent only if you enter them. Requests
use Zotero's proxy settings.

## Languages

English, German and Spanish. To add another one, copy `locale/en-US/preprint-updater.ftl` to
`locale/<lang>/`, translate it, and open a pull request.

## Development

Needs only [Node.js](https://nodejs.org/), on any OS, with no npm dependencies.

```sh
npm test               # offline unit tests
npm run build          # runs the tests, then writes build/preprint-updater.xpi
npm run release -- 0.2.0   # bump version, tag and push; GitHub Actions publishes the release
```

To load the source directly in Zotero, put a file named `preprint-updater@local` in your profile's
`extensions/` folder that contains the absolute path of this repository. Then start Zotero with
`-purgecaches -ZoteroDebugText -jsconsole`. Use a test profile, not your real library.

See [PLAN.md](PLAN.md) for the roadmap and [AGENTS.md](AGENTS.md) for detailed developer notes.

## License

[MIT](LICENSE)
