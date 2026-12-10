# Changelog

What changed in each release, for users. The release notes on GitHub show only the section of
that release. Add new entries under **Unreleased**; `npm run release` turns it into the version's
section.

## [Unreleased]

## [0.2.0] - 2026-12-10

### Added
- Spanish translation.
- Officially supports Zotero 7 to 10.

### Changed
- Releases are now built and tested automatically on Linux, macOS and Windows, and every
  operating system builds the same file.
- Published under the MIT license.

## [0.1.0] - 2026-12-10

### Added
- First release.
- Finds preprints in your library that have since been published, using OpenAlex, arXiv,
  bioRxiv/medRxiv, Crossref and Semantic Scholar, with a title search as a last resort.
- One window lists every match, and you choose what to do with each one.
- Migrating creates the published item, or merges into it if it's already in your library. It
  copies your collections, tags, notes and related items, and moves the old preprint to the trash
  unless its PDF has annotations.
- Downloads only the published PDF, never the preprint copy. If the PDF can't be downloaded, it
  opens the article page in your browser.
- Accepted articles that aren't published yet: the reference is updated now, it keeps the preprint
  PDF and gets the tag `_awaiting-published-PDF`, and a later check fetches the published PDF.
- English and German interface.
- Automatic updates through Zotero.
