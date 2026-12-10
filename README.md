# Preprint Updater (Zotero 7)

Finds preprints in your library that have been published and creates the published item for you,
keeping your notes, tags, collections and related items. Then it tries to fetch the PDF; if it
can't, it opens the publisher page so you only need to drag the PDF onto the new item.

If the article is only **accepted** (the DOI exists but the article isn't out yet), the reference is
updated anyway and keeps the preprint PDF for now. It is tagged `_awaiting-published-PDF`, and a later
check fetches the published PDF and removes the tag.

**Use:** Tools → *Check Preprints for Published Versions…*, or right-click items →
*Check Selected for Published Version*.

**Install:** download `preprint-updater.xpi` from the
[latest release](https://github.com/Davtax/zotero-preprint-updater/releases/latest), then in Zotero go
to Tools → Plugins → gear → *Install Plugin From File…*. Zotero updates it automatically after that.

Works with Zotero 7 or later on Windows, macOS and Linux.

**Build:** `npm run build` (needs only Node.js, on any OS), then install `build/preprint-updater.xpi`
as above. **Release:** `npm run release -- <version>`; GitHub Actions builds and publishes it.

See [PLAN.md](PLAN.md) for the roadmap and [AGENTS.md](AGENTS.md) for developer/agent instructions.

Licensed under the [MIT License](LICENSE).
