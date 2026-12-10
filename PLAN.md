# Plan — Preprint Updater for Zotero 7–10

## Phase 1 — MVP (scaffolded)
- [x] Plugin skeleton: manifest, bootstrap, prefs, build script
- [x] Menu entries: *Tools → Check Preprints for Published Versions* and item context menu
      *Check Selected for Published Version*
- [x] Candidate detection: itemType `preprint`; `journalArticle` without DOI; items with an arXiv ID
      in the URL, Extra or Archive ID; bioRxiv/medRxiv DOIs (`10.1101/…`)
- [x] Resolvers: Crossref `is-preprint-of` relation, bioRxiv/medRxiv pubs API, arXiv API `<arxiv:doi>`,
      Semantic Scholar `externalIds.DOI`, Crossref bibliographic title search (fuzzy)
- [x] Migration: new item from DOI via `Zotero.Translate.Search`; copy collections, tags, notes;
      link both items as related; tag the old item `_preprint-superseded`
- [x] Try "Find Available PDF"; otherwise open the DOI page in the browser
- [x] **Manual test in a real Zotero 7 instance** (not done yet; the code has never been run)

## Phase 2 — Smoother UX
- [x] One results dialog with all matches; per-row action (migrate / browser / skip / not the same
      paper), "set all", and a summary at the end
- [x] Remember items the user dismissed ("not the same paper") so they aren't suggested again
- [ ] Auto-check option in the settings pane
- [ ] Optional background check on startup / weekly, reported in a non-blocking notification
- [x] All UI text in Fluent (`locale/en-US`, `locale/de`, `locale/es-ES`), checked by `tests/l10n.test.js`
- [x] More languages (e.g. fr): copy `locale/en-US/preprint-updater.ftl` and translate

## Phase 3 — Robustness
- [ ] Group library support (check write permissions)
- [ ] Copy annotations from the old PDF? (Probably not possible across different PDFs.
      Do NOT add an automatic "Published version of…" note: the user doesn't want it.)
- [x] Published DOI already in the library: merge the preprint into it (no duplicate)
- [x] Accepted but not yet published (DOI registered, no PDF yet): update the reference, keep the
      preprint PDF, tag `_awaiting-published-PDF`; later checks fetch the published PDF
- [ ] Manual test of the accepted-article flow in Zotero (e.g. arXiv 2511.20255 → 10.1103/fwl3-s8f5)
- [x] Per-host throttling, 5-minute pause after HTTP 429, and don't cache failed lookups
- [x] Fast retrieval: OpenAlex (free singleton lookups), arXiv and Semantic Scholar batching,
      parallel hosts with per-host limiters, persistent cache with `recheckDays`
- [x] Optional API key/email prefs: `openalexApiKey`, `s2ApiKey`, `crossrefMailto`
- [x] Settings pane: copy toggles, old-item action, PDF/browser, recheck days, sources, keys, clear cache
- [x] Unit tests (94, offline) run by the build
- [x] Release on GitHub with `update.json` for auto-updates
- [x] CI (GitHub Actions): tests + build on Linux/macOS/Windows, release on `v*` tags
- [x] Cross-platform build tooling in Node (no PowerShell); MIT license
