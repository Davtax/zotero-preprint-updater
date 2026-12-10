// What to copy to the published item
pref("extensions.preprint-updater.copyCollections", true);
pref("extensions.preprint-updater.copyTags", true);
pref("extensions.preprint-updater.copyNotes", true);
pref("extensions.preprint-updater.copyRelated", true);
// Old preprint after migration: "unannotated" (trash unless annotated) | "always" | "never"
pref("extensions.preprint-updater.oldItemAction", "unannotated");
// PDF
pref("extensions.preprint-updater.findPDF", true);
pref("extensions.preprint-updater.openInBrowser", true);
// What to check
pref("extensions.preprint-updater.checkJournalWithoutDOI", true);
pref("extensions.preprint-updater.recheckDays", 14);
// Sources
pref("extensions.preprint-updater.useOpenAlex", true);
pref("extensions.preprint-updater.useArxiv", true);
pref("extensions.preprint-updater.useBiorxiv", true);
pref("extensions.preprint-updater.useCrossref", true);
pref("extensions.preprint-updater.useSemanticScholar", true);
pref("extensions.preprint-updater.useTitleSearch", true);
// Optional: an email gives faster Crossref/OpenAlex access ("polite pool"). Empty = not sent.
pref("extensions.preprint-updater.crossrefMailto", "");
// Optional API keys for higher rate limits
pref("extensions.preprint-updater.openalexApiKey", "");
pref("extensions.preprint-updater.s2ApiKey", "");
