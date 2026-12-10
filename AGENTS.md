# AGENTS.md — Instructions for AI coding agents

## Project goal
**Preprint Updater** is a Zotero plugin (Zotero 7–10). It finds preprints in the user's library (and journal
articles with no DOI) that have since been published. For each match it offers to:
1. **First search the library for the published DOI** (`Migrate.findExistingByDOI`). If it's
   already there, merge the preprint into that item: add (never replace) collections, tags,
   notes (skip identical ones) and related items, and download a PDF only if it has none.
   Otherwise create a new item for the published version (metadata fetched from its DOI).
2. Copy over **everything the user has organized**: collections, tags, child notes, related items.
3. Link the old and new items as "related". Do **not** add any tags or notes of the plugin's own
   (single exception: the accepted-article tag in point 5); already-migrated items are recognized
   because they have a related item with a non-preprint DOI.
4. Attach only the **published** PDF, never a preprint copy (user request). Try in order: the
   publisher's PDF link from OpenAlex (`match.pdfUrl`, published version only), then
   `addAvailableFile(item, { methods: ["doi", "url"] })`. Never use the "oa" method: it usually
   returns the arXiv "Submitted Version". Any preprint copy that still appears (preprint host URL,
   or a "Submitted/Accepted Version" title) is moved to the trash. Open the publisher page (`https://doi.org/<doi>`) in the
   browser **only if no PDF file was actually saved** (checked on disk, not from the return value).
   Then the user only has to drag the PDF in.
5. **Accepted, not published yet** (user request). Some publishers (APS, …) register the DOI at
   acceptance, weeks before the article and PDF appear. `Lookup.publicationStatus(doi)` asks
   Crossref; `isAcceptedOnly` = no volume/page/article number, no "vor" link or license, and an
   accepted date or "am" license. Such a match is still migrated (the reference is updated from the
   DOI), but: the preprint's PDF attachments are **moved** to the published item (annotations come
   along), nothing is downloaded or opened, and the item gets the tag `_awaiting-published-PDF`
   (`Migrate.PENDING_TAG`). The moved attachment keys are remembered in the cache (`pending`;
   "forget previous checks" keeps them). Every check also looks at tagged items
   (`Migrate.findPending`, `UI.checkPending`); once published they show up in the dialog with
   "Get published PDF" (`Migrate.completePending`): fill empty fields only, fetch the PDF, and
   when one is on disk trash the preprint PDF (unless annotated) and remove the tag. Removing the
   tag by hand stops the tracking. With `oldItemAction = "never"` the PDF is not moved.

Main UX rule: **as few clicks as possible, and never lose user data**. Never delete or modify the
user's existing notes or attachments. After migration the old preprint is moved to the **trash**
(recoverable, never permanently erased) unless its attachments have annotations. Annotations
can't be transferred to a different PDF, so in that case the preprint is kept and linked as related.
`trashOld = true` always trashes it.

## Tech stack and constraints
- Zotero **bootstrapped plugin** (`manifest.json` + `bootstrap.js`). No legacy XUL overlays.
- Must support **Zotero 7 through 10** (`strict_max_version: "10.*"` in manifest). Use only
  stable public APIs (`Zotero.Items`, `Zotero.Translate.Search`, `Zotero.HTTP`, `Zotero.Prefs`,
  `Zotero.getMainWindows`). Guard optional or newer APIs with feature checks, e.g.
  `if (Zotero.Attachments.addAvailableFile)`. Test on each major version before release.
- Plain JavaScript (ES2020+), **no build step and no npm dependencies**. The code runs in Zotero's
  privileged chrome context with `Zotero`, `Services` and `ChromeUtils` as globals.
- HTTP goes only through `Zotero.HTTP.request` (it follows the user's proxy settings).
- Scripts are loaded with `Services.scriptloader.loadSubScript` into a shared `ctx` object. Every
  module attaches itself to `PreprintUpdater.*`.
- Preferences use the prefix `extensions.preprint-updater.` (defaults are in `prefs.js`).
- Never send the user's personal data to external services. The Crossref `mailto` is an
  optional preference that is empty by default.

## Layout
```
manifest.json            Plugin manifest (id: preprint-updater@local)
bootstrap.js             Lifecycle: startup/shutdown/onMainWindowLoad/Unload
prefs.js                 Default preferences
src/core.js              Namespace, logging, prefs helper, menu registration
src/detect.js            Which items are candidates + identifier extraction (arXiv id, DOI, bioRxiv)
src/cache.js             Persistent lookup cache (<Zotero data dir>/preprint-updater-cache.json)
src/lookup.js            Per-host rate limiter + providers + findAll() orchestration
                         -> Map<itemKey, {doi, url, source, confidence, journal}>
src/migrate.js           Create new item from DOI and copy collections/tags/notes/relations
src/ui.js                run(): check -> results dialog -> applyDecisions(); buildRows/summaryText
content/results.*        Results dialog (chrome://preprint-updater/content/results.xhtml,
                         registered in bootstrap.js). One row per match with an action:
                         migrate | browser | skip | dismiss. Gets data via window.arguments[0]
src/prefs-pane.js        Registers the settings pane; "forget previous checks" button
preferences.xhtml        Settings pane (Zotero Settings → Preprint Updater); binds to prefs.js
tests/                   Unit tests (node --test), see below
locale/<lang>/preprint-updater.ftl
                         Fluent strings for ALL user-visible text (en-US, de). Zotero registers
                         locale/ automatically. Message ids start with "ppu-"
scripts/build.js         Runs the tests, then zips the plugin into build/preprint-updater.xpi (any OS)
scripts/update-json.js   Writes build/update.json (version, download link, SHA-256) for a release
scripts/release.js       Sets the version, dates the changelog, commits, tags v<version> and pushes
scripts/release-notes.js Prints one version's CHANGELOG.md section (the GitHub release notes)
CHANGELOG.md             User-facing changes per version; new entries go under "Unreleased"
.github/workflows/ci.yml Tests + build on Linux/macOS/Windows; publishes the release on a v* tag
PLAN.md                  Roadmap and status. Update it when you finish a task.
```

## Conventions
- Resolvers are **pure-ish async functions** `(itemInfo) => Match | null`, tried in order of
  reliability. Each match has `confidence` set to `"high"` (an explicit relation or ID mapping)
  or `"medium"` (a fuzzy title match). Medium matches always need user confirmation.
- Accept a title match only if normalized title similarity ≥ 0.9 **and** the first author's
  last name matches.
- **Retrieval pipeline** (`Lookup.findAll`):
  1. Stage 1, in parallel across hosts: OpenAlex singleton by DOI (free and unlimited; it merges
     preprint and published versions), arXiv API batched 100 ids per request, bioRxiv pubs API,
     and the Crossref `is-preprint-of` relation (never for arXiv DOIs, which aren't in Crossref).
  2. Stage 2: Semantic Scholar `/paper/batch` (500 ids per request), only for items still open.
  3. Stage 3: Crossref title search (fuzzy, "medium" confidence), only for items still open.
  **Never use OpenAlex search**: it costs daily budget (only ~100 searches/day without a key).
- **Rate limits**: every HTTP call goes through `Lookup.request`, which uses one limiter per host
  (`hostConfig`). After a 429 the host is paused (Retry-After or a per-host default) and the
  remaining stages carry on with the other providers.
- `request` returns the XHR on 200, `null` on 404 (a valid "not found"), and `undefined` on a
  temporary failure. An item is cached as "not published" only if no source failed, or if a
  stage-1 source gave a definite answer. Found matches stay cached until the item is migrated.
  "Not published" answers expire after `recheckDays`.
- Tools menu = library check that uses the cache. Context menu on selected items = forced recheck.
- Test the lookup logic outside Zotero with a Node harness that stubs `Zotero.HTTP.request` with `fetch`.
- Use `Zotero.debug("[PreprintUpdater] …")` for logging (via `PU.log`).
- Use `saveTx()` for DB writes, or wrap multi-step writes in `Zotero.DB.executeTransaction`.

## Unit tests (mandatory)

- Run them with `npm test` (`node --test "tests/*.test.js"`). They use Node's built-in runner, with no dependencies
  and **no network access**. `npm run build` runs them and refuses to build if any fail.
- `tests/helpers/load.js` loads `src/*.js` into a VM with a stubbed `Zotero` global. HTTP is
  answered by `routes: [{ match: /regex/, method?, reply: { status, body, headers } }]`. Prefs
  are passed as `prefs: { name: value }` (without the `extensions.preprint-updater.` prefix).
- **Maintain the tests together with the code**:
  - New provider, pref or behaviour → add tests in the same change.
  - Bug fix → first add a test that reproduces the bug.
  - Changed behaviour (e.g. a user request changes a rule) → update the affected tests. Never
    delete a test just to make it pass.
- The tests encode the user's explicit requests. Keep these covered: no plugin-made tags or
  notes (except the accepted-article tag); copy collections/tags/notes/related; trash the old item
  only if unannotated; open the browser only when no PDF is on disk; no email or keys sent unless
  set; 429 pauses only that host; accepted articles keep the preprint PDF, are tagged and finished
  later.
- One file per module: `detect.test.js`, `cache.test.js`, `lookup.test.js`, `migrate.test.js`.
- In `ui.js`, the logic (`buildRows`, `applyDecisions`, `summaryText`) is tested in `ui.test.js`.
  Window code (`content/results.js`, `prefs-pane.js`, the `.xhtml` files) isn't unit-tested; check
  it by hand in Zotero. Insert metadata into the dialog only with `textContent`.
- Results-dialog rules (from the user): show all matches in one window and let the user choose per
  row. Confirmed links default to "migrate" and title guesses to "skip". "Skip" asks again next
  time; "Not the same paper" (dismiss) is remembered per item and DOI and never suggested again.
  Cancel changes nothing.
- After Apply the window stays open (user request): `io.process()` runs `applyDecisions` with an
  `onStatus(key, {state})` callback, and each row shows a status icon: spinner (working), tick
  (done), cross (failed), and others for browser/skipped/dismissed. Quick actions are reported
  first, then the migrations one by one. At the end the summary replaces the intro text and
  Apply becomes Close (always, via `finally`, even after an error).
- **Never touch the main Zotero window from inside the modal dialog's flow** (e.g.
  `ZoteroPane.selectItems`): the item tree can't refresh while the modal is open, so the promise
  never resolves and the dialog hangs (this happened). Do such things in `showDialog()` after
  `openDialog` returns. Never stop the user from closing the window. `scripts/lookup-harness.js` runs the lookup pipeline against the **live** APIs; use it only manually.

## How to test
1. Build: `npm run build` (Node only, works on Windows, macOS and Linux) → `build/preprint-updater.xpi`.
2. In Zotero (7–10): Tools → Plugins → gear → *Install Plugin From File…*.
3. For development, put a proxy file in the profile's `extensions/` folder: a file named
   `preprint-updater@local` whose content is the absolute path of this repo. Then start Zotero
   with `-purgecaches -ZoteroDebugText -jsconsole`.
4. Use a **test profile/library**, not the user's real one. Good test items:
   arXiv `1706.03762` (Attention Is All You Need → NeurIPS, no Crossref relation; tests the fallbacks),
   any bioRxiv preprint that has a `published_doi`.

## Releases (auto-update)
- Repo: https://github.com/Davtax/zotero-preprint-updater (public: Zotero must reach `update.json`
  without a login). `update_url` in `manifest.json` points to
  `releases/latest/download/update.json`, so every release must attach its own `update.json`.
- To release: `npm run release -- 0.2.0` on a clean `main`. It sets the version in `manifest.json`
  and `package.json`, commits, tags `v0.2.0` and pushes. The CI workflow then tests and builds on
  Linux, macOS and Windows, checks that the tag matches the manifest, and creates the GitHub
  release with the `.xpi` and `update.json`. Don't create releases by hand.
- **Release notes = that version's section of `CHANGELOG.md`** (user request: a list of the
  changes, not just GitHub's "Full Changelog" link). With every user-visible change, add a line
  under `## [Unreleased]` (Added / Changed / Fixed), written for users. `npm run release -- x.y.z`
  renames it to `## [x.y.z] - <date>` and refuses to release if it is empty. CI passes the section
  to `gh release create --notes-file` (`scripts/release-notes.js`; it falls back to the commit
  subjects since the previous tag if the section is missing).
- The build is reproducible (sorted entries, fixed timestamps) and `.gitattributes` forces LF, so
  every OS produces the same `.xpi`.
- Build tooling is plain Node with no npm dependencies, so it runs on every OS. Don't add
  PowerShell- or shell-only build steps.
- Never change the plugin id (`preprint-updater@local`) or the repo name: installed copies would
  stop receiving updates.

## Localization (Fluent)

- Never hard-code user-visible text. Add a `ppu-…` message to **every** locale file
  (`locale/en-US`, `locale/de` and `locale/es-ES`) and use it:
  - in JS: `PreprintUpdater.str("ppu-id", { args })` (sync `Localization`, falls back to the id);
  - in markup: `data-l10n-id="ppu-id"`, with `.label` / `.value` / `.title` attributes for XUL;
  - for dynamic text in windows: `document.l10n.setAttributes(el, "ppu-id", args)`.
- Use Fluent plural selects (`{ $count -> [one] … *[other] … }`), never "item(s)".
- Ids built dynamically (`ppu-action-*`, `ppu-stage-*`) must be listed in `tests/l10n.test.js`.
- `tests/l10n.test.js` fails on missing, extra or unused messages, or ones that don't render.
  `tests/helpers/fluent.js` is a minimal Fluent reader; extend it if you use more Fluent syntax.
- Element ids use the `pu-` prefix; l10n ids use `ppu-`. Don't mix them up.

## Settings
Every user-facing pref lives in `prefs.js` (with its default) **and** in `preferences.xhtml`.
Code reads prefs as `PU.pref(name) !== false` for booleans that default to true, so a
missing pref behaves like the default.

## Definition of done for a task
- `npm test` passes, and tests were added or updated for the change.
- Works in Zotero 7–10 without errors in the Error Console.
- Never modifies or deletes existing notes or attachments.
- PLAN.md checkbox updated.
