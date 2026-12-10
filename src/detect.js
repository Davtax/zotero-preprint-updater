/* global Zotero, PreprintUpdater */
PreprintUpdater.Detect = {
  PREPRINT_DOI_PREFIXES: ["10.1101/", "10.48550/", "10.31234/", "10.31219/", "10.20944/", "10.21203/", "10.2139/ssrn"],

  extractArxivId(text) {
    if (!text) return null;
    const m = text.match(/arxiv[.:/\s]*(?:org\/(?:abs|pdf)\/)?(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})/i)
      || text.match(/10\.48550\/arXiv\.(\d{4}\.\d{4,5})/i);
    return m ? m[1] : null;
  },

  extractDOI(item) {
    let doi = "";
    try { doi = item.getField("DOI"); } catch (e) { /* type has no DOI field */ }
    if (!doi) {
      const m = (item.getField("extra") || "").match(/^DOI:\s*(10\.\S+)/im);
      if (m) doi = m[1];
    }
    return doi ? doi.trim().toLowerCase() : null;
  },

  PREPRINT_HOSTS: /(^|\.|\/\/)(arxiv\.org|biorxiv\.org|medrxiv\.org|osf\.io|psyarxiv\.com|ssrn\.com|papers\.ssrn\.com|researchsquare\.com|preprints\.org|chemrxiv\.org|engrxiv\.org|techrxiv\.org)(\/|$)/i,

  /** True if a URL points to a preprint server (used to reject preprint PDFs for published items). */
  isPreprintURL(url) {
    return !!url && this.PREPRINT_HOSTS.test(url);
  },

  isPreprintDOI(doi) {
    return !!doi && this.PREPRINT_DOI_PREFIXES.some((p) => doi.startsWith(p.toLowerCase()));
  },

  /** Returns info about the item, or null if it is not a candidate. */
  describe(item) {
    if (!item.isRegularItem()) return null;
    const type = Zotero.ItemTypes.getName(item.itemTypeID);
    const doi = this.extractDOI(item);
    let archiveID = "";
    try { archiveID = item.getField("archiveID"); } catch (e) { /* ignore */ }
    const arxiv = this.extractArxivId(
      [archiveID, item.getField("url"), item.getField("extra"), doi].join(" "));

    const isPreprint = type === "preprint" || this.isPreprintDOI(doi) || !!arxiv;
    const isNoDOIJournal = type === "journalArticle" && !doi
      && PreprintUpdater.pref("checkJournalWithoutDOI");
    if (!isPreprint && !isNoDOIJournal) return null;
    if (this.hasPublishedRelated(item)) return null;

    const creators = item.getCreators();
    return {
      item,
      type,
      doi,
      arxiv,
      title: item.getField("title"),
      firstAuthor: creators[0]?.lastName || creators[0]?.name || "",
      authors: creators.filter((c) => Zotero.CreatorTypes.getName(c.creatorTypeID) === "author")
        .map((c) => c.lastName || c.name || "").filter(Boolean),
      year: (item.getField("date") || "").match(/\d{4}/)?.[0] || "",
    };
  },

  /** Already migrated: a related item has a non-preprint DOI. */
  hasPublishedRelated(item) {
    return item.relatedItems.some((key) => {
      const rel = Zotero.Items.getByLibraryAndKey(item.libraryID, key);
      if (!rel || rel.deleted || !rel.isRegularItem()) return false;
      const doi = this.extractDOI(rel);
      return !!doi && !this.isPreprintDOI(doi) && Zotero.ItemTypes.getName(rel.itemTypeID) !== "preprint";
    });
  },

  async findCandidates(items) {
    if (!items) {
      const libraryID = Zotero.Libraries.userLibraryID;
      items = await Zotero.Items.getAll(libraryID, true, false);
    }
    return items.map((i) => this.describe(i)).filter(Boolean);
  },

  normalizeTitle(t) {
    return (t || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ").trim();
  },

  /** Dice coefficient on word bigrams, 0..1 */
  similarity(a, b) {
    a = this.normalizeTitle(a); b = this.normalizeTitle(b);
    if (!a || !b) return 0;
    if (a === b) return 1;
    const grams = (s) => { const w = s.split(" "), g = []; for (let i = 0; i < w.length - 1; i++) g.push(w[i] + " " + w[i + 1]); return g.length ? g : w; };
    const A = grams(a), B = grams(b);
    const counts = new Map();
    A.forEach((g) => counts.set(g, (counts.get(g) || 0) + 1));
    let hit = 0;
    B.forEach((g) => { const c = counts.get(g); if (c) { hit++; counts.set(g, c - 1); } });
    return (2 * hit) / (A.length + B.length);
  },
};
