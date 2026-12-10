# Preprint Updater: English (en-US)
# All message ids start with "ppu-". Keep this file and every other locale in sync
# (tests/l10n.test.js checks that).

## Menus

ppu-menu-check-library = Check Preprints for Published Versions…
ppu-menu-check-selected = Check Selected for Published Version
ppu-error = Preprint Updater error: { $message }

## Progress

ppu-progress-title = Preprint Updater
ppu-progress-start = { $count ->
    [one] Checking 1 item…
   *[other] Checking { $count } items…
}
ppu-stage-checking = Checking
ppu-stage-semantic-scholar = Semantic Scholar
ppu-stage-title-search = Title search
ppu-progress-stage = { $stage } · { $found } found · { $total } to check
ppu-progress-stage-cached = { $stage } · { $found } found · { $total } to check, { $cached } cached

## Messages

ppu-alert-no-candidates = No preprints or DOI-less journal articles found.
ppu-alert-none-found = { $count ->
    [one] Checked 1 item: no published version found.
   *[other] Checked { $count } items: no published versions found.
}
ppu-busy-note = { $count ->
    [one] 1 item could not be fully checked (service busy); it will be retried next time.
   *[other] { $count } items could not be fully checked (service busy); they will be retried next time.
}
ppu-waiting-note = { $count ->
    [one] 1 accepted article is still waiting to be published; it will be checked again next time.
   *[other] { $count } accepted articles are still waiting to be published; they will be checked again next time.
}

## Actions in the results window

ppu-action-migrate = Create and migrate
ppu-action-browser = Open in browser only
ppu-action-skip = Skip for now
ppu-action-dismiss = Not the same paper
ppu-action-complete = Get published PDF

## Summary after applying

ppu-summary-migrated = { $migrated ->
    [one] 1 item migrated
   *[other] { $migrated } items migrated
} ({ $pdfs ->
    [one] 1 PDF downloaded automatically
   *[other] { $pdfs } PDFs downloaded automatically
}).
ppu-summary-merged = { $count ->
    [one] 1 of them was already in your library and was merged (no duplicate created).
   *[other] { $count } of them were already in your library and were merged (no duplicates created).
}
ppu-summary-trashed = { $count ->
    [one] 1 old preprint moved to the trash.
   *[other] { $count } old preprints moved to the trash.
}
ppu-summary-opened = { $count ->
    [one] 1 article page opened in the browser: drag the PDF onto the new item.
   *[other] { $count } article pages opened in the browser: drag the PDFs onto the new items.
}
ppu-summary-dismissed = { $count ->
    [one] 1 match marked as not the same paper (won't be suggested again).
   *[other] { $count } matches marked as not the same paper (won't be suggested again).
}
ppu-summary-skipped = { $count ->
    [one] 1 skipped (will be suggested again next time).
   *[other] { $count } skipped (will be suggested again next time).
}
ppu-summary-failed = Failed:
ppu-summary-accepted = { $count ->
    [one] 1 article is accepted but not published yet: it keeps the preprint PDF for now and is tagged “{ $tag }”. Its published PDF will be fetched by a later check.
   *[other] { $count } articles are accepted but not published yet: they keep the preprint PDF for now and are tagged “{ $tag }”. Their published PDFs will be fetched by a later check.
}
ppu-summary-completed = { $count ->
    [one] 1 accepted article is now published: published PDF added, preprint PDF moved to the trash.
   *[other] { $count } accepted articles are now published: published PDFs added, preprint PDFs moved to the trash.
}
ppu-summary-nothing = Nothing to do.

## Results window

ppu-results-window =
    .title = Preprint Updater: published versions found
ppu-results-summary = { $checked ->
    [one] Checked 1 item.
   *[other] Checked { $checked } items.
} { $found ->
    [one] A published version was found for 1.
   *[other] Published versions were found for { $found }.
} Choose what to do with each one. Rows marked “title match” are guesses: check them first.
ppu-results-set-all =
    .value = Set all to:
ppu-results-col-preprint = Preprint in your library
ppu-results-col-published = Published version
ppu-results-col-source = Found by
ppu-results-col-action = What to do
ppu-results-to-migrate =
    .value = { $count } to migrate
ppu-results-apply =
    .label = Apply
ppu-results-apply-count =
    .label = Apply (migrate { $count })
ppu-results-cancel =
    .label = Cancel
ppu-results-journal-article = Journal article
ppu-results-found-title = Title: { $title }
ppu-badge-high = confirmed link
ppu-badge-medium = title match
ppu-results-col-status = Status
ppu-results-status-working = Migrating…
ppu-results-status-done-pdf = Done · PDF downloaded
ppu-results-status-done-browser = Done · get the PDF in the browser
ppu-results-status-done-no-pdf = Done · no PDF
ppu-results-status-merged-pdf = Merged with the existing item · PDF available
ppu-results-status-merged-browser = Merged with the existing item · get the PDF in the browser
ppu-results-status-merged-no-pdf = Merged with the existing item · no PDF
ppu-results-existing = Already in your library: will be merged
ppu-results-accepted = Accepted, not published yet: the reference is updated now, the preprint PDF is kept until the published PDF is out
ppu-results-pending-ready = Was waiting for publication: it is out now
ppu-results-status-accepted-pdf = Done · preprint PDF kept until publication
ppu-results-status-accepted-no-pdf = Done · waiting for the published PDF
ppu-results-status-failed = Failed: { $message }
ppu-results-status-browser = Opened in the browser
ppu-results-status-skipped = Skipped
ppu-results-status-dismissed = Won't be suggested again
ppu-results-working =
    .label = Working…
ppu-results-close =
    .label = Close

## Settings pane

ppu-prefs-title = Preprint Updater
ppu-prefs-found-heading = When a published version is found
ppu-prefs-copy-intro =
    .value = Copy from the preprint to the new item:
ppu-prefs-copy-collections =
    .label = Collections
ppu-prefs-copy-tags =
    .label = Tags
ppu-prefs-copy-notes =
    .label = Notes
ppu-prefs-copy-related =
    .label = Related items
ppu-prefs-old-intro =
    .value = Afterwards, the old preprint is:
ppu-prefs-old-unannotated =
    .label = Moved to the trash, unless its PDF has annotations (recommended)
ppu-prefs-old-always =
    .label = Always moved to the trash
ppu-prefs-old-never =
    .label = Always kept
ppu-prefs-pdf-heading = PDF
ppu-prefs-find-pdf =
    .label = Try to download the published PDF automatically
ppu-prefs-open-browser =
    .label = Open the article in the browser when the PDF must be downloaded manually
ppu-prefs-check-heading = What to check
ppu-prefs-check-no-doi =
    .label = Also check journal articles that have no DOI
ppu-prefs-recheck-before =
    .value = Recheck unpublished preprints after
ppu-prefs-recheck-after =
    .value = days
ppu-prefs-clear-cache =
    .label = Forget all previous checks
ppu-prefs-cache-status =
    .value = { $count ->
        [one] 1 item remembered
       *[other] { $count } items remembered
    }
ppu-prefs-sources-heading = Sources
ppu-prefs-use-openalex =
    .label = OpenAlex (fast, recommended)
ppu-prefs-use-arxiv =
    .label = arXiv
ppu-prefs-use-biorxiv =
    .label = bioRxiv / medRxiv
ppu-prefs-use-crossref =
    .label = Crossref (preprint → article links)
ppu-prefs-use-semantic-scholar =
    .label = Semantic Scholar (often busy without an API key)
ppu-prefs-use-title-search =
    .label = Title search on Crossref (slower; asks before using a guess)
ppu-prefs-access-heading = Optional: faster access
ppu-prefs-access-note = All optional and empty by default. Nothing is sent unless you fill it in.
ppu-prefs-mailto =
    .value = Contact email (Crossref / OpenAlex):
ppu-prefs-openalex-key =
    .value = OpenAlex API key:
ppu-prefs-s2-key =
    .value = Semantic Scholar API key:
ppu-prefs-free-keys = Free keys:
