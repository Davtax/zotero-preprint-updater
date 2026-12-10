/* global Zotero, PreprintUpdater */
PreprintUpdater.Migrate = {
  /**
   * Marks a published item whose article is only accepted (DOI registered, PDF not out yet).
   * It carries the preprint's PDF until the published PDF can be fetched; every check looks at
   * these items again. The user can remove the tag to stop that.
   */
  PENDING_TAG: "_awaiting-published-PDF",

  async createFromDOI(doi, libraryID) {
    const translate = new Zotero.Translate.Search();
    translate.setIdentifier({ DOI: doi });
    const translators = await translate.getTranslators();
    if (!translators.length) throw new Error("No translator found for DOI " + doi);
    translate.setTranslator(translators);
    const items = await translate.translate({ libraryID, saveAttachments: false });
    if (!items?.length) throw new Error("Could not retrieve metadata for DOI " + doi);
    return items[0];
  },

  /**
   * True only if the item has a (non-trashed) PDF attachment whose file really exists on disk.
   * `ignore(att)` leaves out some attachments (the preprint PDF of an accepted article).
   */
  async hasPDF(item, ignore = () => false) {
    for (const id of item.getAttachments()) {
      const att = Zotero.Items.get(id);
      if (att && !att.deleted && att.attachmentContentType === "application/pdf" && !ignore(att)
        && await att.fileExists()) return true;
    }
    return false;
  },

  /** Moves the old item's PDF attachments (with their annotations) to the new item. Returns them. */
  async movePDFs(oldItem, newItem) {
    const moved = [];
    for (const id of oldItem.getAttachments()) {
      const att = Zotero.Items.get(id);
      if (!att || att.deleted || att.attachmentContentType !== "application/pdf") continue;
      att.parentID = newItem.id;
      await att.saveTx();
      moved.push(att);
    }
    return moved;
  },

  /**
   * Fills the fields that are still empty (volume, pages, issue, …) from the DOI's current
   * metadata. Never overwrites a field that has a value. Returns the number of fields filled.
   */
  async fillMissingFields(item, doi) {
    const translate = new Zotero.Translate.Search();
    translate.setIdentifier({ DOI: doi });
    const translators = await translate.getTranslators();
    if (!translators.length) return 0;
    translate.setTranslator(translators);
    const [json] = await translate.translate({ libraryID: false, saveAttachments: false }) || [];
    if (!json) return 0;
    const skip = new Set(["itemType", "key", "version", "extra", "accessDate", "dateAdded", "dateModified"]);
    let n = 0;
    for (const [field, value] of Object.entries(json)) {
      if (skip.has(field) || typeof value !== "string" || !value) continue;
      try {
        if (item.getField(field)) continue;
        item.setField(field, value);
        n++;
      } catch (e) { /* not a field of this item type */ }
    }
    if (n) await item.saveTx();
    return n;
  },

  /** A PDF that is really the preprint (arXiv etc.), not the published article. */
  isPreprintCopy(att) {
    const url = att.getField?.("url") || "";
    const title = att.getField?.("title") || "";
    return PreprintUpdater.Detect.isPreprintURL(url) || /^((submitted|accepted) version|preprint( pdf)?)$/i.test(title.trim());
  },

  /**
   * Gets the PUBLISHED PDF only:
   *  1. the publisher's PDF link known from OpenAlex (open-access journals),
   *  2. Zotero's publisher-page lookup via the DOI (uses institutional access),
   * never open-access repositories (they usually hold the arXiv preprint).
   * Any preprint copy that still got attached by these steps is moved to the trash.
   * Returns true if a published PDF is on disk.
   */
  async attachPublishedPDF(item, match, ignore = () => false) {
    const A = Zotero.Attachments;
    const before = new Set(item.getAttachments());
    if (match.pdfUrl && A.addFileFromURLs) {
      try {
        await A.addFileFromURLs(item, [{ url: match.pdfUrl, pageURL: match.url, articleVersion: "publishedVersion" }]);
      } catch (e) { Zotero.logError(e); }
    }
    if (!(await this.hasPDF(item, ignore)) && A.addAvailableFile) {
      try { await A.addAvailableFile(item, { methods: ["doi", "url"] }); } catch (e) { Zotero.logError(e); }
    }
    for (const id of item.getAttachments()) {
      if (before.has(id)) continue;
      const att = Zotero.Items.get(id);
      if (att && this.isPreprintCopy(att)) {
        PreprintUpdater.log(`Removing preprint copy ${att.getField("url")} from published item ${item.key}`);
        att.deleted = true;
        await att.saveTx();
      }
    }
    return this.hasPDF(item, ignore);
  },

  attHasAnnotations(att) {
    return !!att?.isFileAttachment() && typeof att.getAnnotations === "function"
      && att.getAnnotations().length > 0;
  },

  /** True if any attachment of the item (except those in `skip`) has PDF/EPUB/snapshot annotations. */
  hasAnnotations(item, skip = new Set()) {
    return item.getAttachments().some((id) => !skip.has(id) && this.attHasAnnotations(Zotero.Items.get(id)));
  },

  /**
   * The published version may already be in the library (added by hand, or by the browser
   * connector). Returns that item (regular, not in the trash, same DOI), or null.
   * Prefers a journal article if there are several.
   */
  async findExistingByDOI(doi, libraryID, excludeID) {
    if (!doi) return null;
    const s = new Zotero.Search();
    s.libraryID = libraryID;
    s.addCondition("DOI", "contains", doi);
    const ids = await s.search();
    const items = (await Zotero.Items.getAsync(ids)).filter((it) => it && !it.deleted
      && it.isRegularItem() && it.id !== excludeID
      && PreprintUpdater.Detect.extractDOI(it) === doi.toLowerCase());
    items.sort((a, b) => (Zotero.ItemTypes.getName(b.itemTypeID) === "journalArticle")
      - (Zotero.ItemTypes.getName(a.itemTypeID) === "journalArticle"));
    return items[0] || null;
  },

  /**
   * Copies everything the user organized from oldItem to the published item. If the published
   * version is already in the library it is merged into that item instead of creating a duplicate.
   *
   * match.accepted (the article is accepted but not out yet): the preprint's PDF moves to the
   * published item, nothing is downloaded or opened, and the item gets PENDING_TAG so that
   * later checks fetch the published PDF (completePending).
   */
  async migrate(oldItem, match) {
    const existing = await this.findExistingByDOI(match.doi, oldItem.libraryID, oldItem.id);
    const newItem = existing || await this.createFromDOI(match.doi, oldItem.libraryID);

    const PU = PreprintUpdater;
    const on = (name) => PU.pref(name) !== false;
    const accepted = !!match.accepted;
    if (existing) PU.log(`Published version ${match.doi} already in library (${existing.key}): merging`);

    // Add the preprint's collections; never remove the existing item's own collections
    if (on("copyCollections")) {
      newItem.setCollections([...new Set([...newItem.getCollections(), ...oldItem.getCollections()])]);
    }
    if (on("copyTags")) for (const t of oldItem.getTags()) newItem.addTag(t.tag, t.type);
    if (accepted) newItem.addTag(this.PENDING_TAG, 0);

    // Related items: keep the old relations; always link old <-> new
    if (on("copyRelated")) {
      for (const key of oldItem.relatedItems) {
        const rel = await Zotero.Items.getByLibraryAndKeyAsync(oldItem.libraryID, key);
        if (rel) newItem.addRelatedItem(rel);
      }
    }
    newItem.addRelatedItem(oldItem);
    await newItem.saveTx();

    oldItem.addRelatedItem(newItem);
    await oldItem.saveTx();

    // Copy child notes (old notes are kept unchanged). When merging, skip notes the
    // existing item already has (same content), so running twice never duplicates notes.
    const haveNotes = new Set(newItem.getNotes().map((id) => Zotero.Items.get(id)?.getNote()));
    for (const noteID of on("copyNotes") ? oldItem.getNotes() : []) {
      const old = Zotero.Items.get(noteID);
      if (haveNotes.has(old.getNote())) continue;
      const n = new Zotero.Item("note");
      n.libraryID = newItem.libraryID;
      n.parentID = newItem.id;
      n.setNote(old.getNote());
      for (const t of old.getTags()) n.addTag(t.tag, t.type);
      await n.saveTx();
    }

    // What to do with the old preprint:
    //   "unannotated" (default): trash it unless its files have annotations (those can't move to a new PDF)
    //   "always": always trash it; "never": keep it (with its PDF)
    const action = PU.pref("oldItemAction") || "unannotated";

    // Accepted, not published yet: the preprint PDF goes with the published item for now
    // (annotations travel with it), unless the old item is to be kept as it is
    let moved = [];
    if (accepted && action !== "never" && !(await this.hasPDF(newItem))) {
      moved = await this.movePDFs(oldItem, newItem);
    }
    const movedIDs = new Set(moved.map((a) => a.id));

    const trashed = action === "always"
      || (action === "unannotated" && !this.hasAnnotations(oldItem, movedIDs));
    if (trashed) {
      oldItem.deleted = true;
      await oldItem.saveTx();
    }
    PU.log(`Preprint ${oldItem.key} ${trashed ? "moved to trash" : "kept"} (oldItemAction=${action})`);

    if (accepted) {
      await PU.Cache.load();
      PU.Cache.setPending(newItem, { doi: match.doi, atts: moved.map((a) => a.key) });
      PU.log(`${match.doi} is accepted, not published yet: ${moved.length} preprint PDF(s) moved, marked pending`);
      return { newItem, gotPDF: false, trashed, merged: !!existing, accepted: true, keptPDF: moved.length > 0 };
    }

    // Try to get the published PDF (unless the existing item already has one);
    // open the browser only if none was actually saved
    const hadPDF = existing ? await this.hasPDF(newItem) : false;
    const gotPDF = hadPDF || (PU.pref("findPDF") !== false
      ? await this.attachPublishedPDF(newItem, match)
      : await this.hasPDF(newItem));
    PreprintUpdater.log(`PDF downloaded for ${match.doi}: ${gotPDF}`);
    if (!gotPDF && PreprintUpdater.pref("openInBrowser") !== false) {
      try { Zotero.launchURL(match.url); } catch (e) { Zotero.logError(e); }
    }

    return { newItem, gotPDF, trashed, merged: !!existing };
  },

  // ---------------------------------------------------------------- accepted, waiting for the PDF

  /** Items marked PENDING_TAG: among `items` if given, otherwise in the whole user library. */
  async findPending(items) {
    const tag = this.PENDING_TAG;
    if (!items) {
      const s = new Zotero.Search();
      s.libraryID = Zotero.Libraries.userLibraryID;
      s.addCondition("tag", "is", tag);
      items = await Zotero.Items.getAsync(await s.search());
    }
    return items.filter((it) => it && !it.deleted && it.isRegularItem() && it.hasTag(tag));
  },

  /**
   * The accepted article is out now: fill the new metadata (volume, pages, …), fetch the
   * published PDF, and once it is on disk move the preprint PDF to the trash (unless it has
   * annotations) and remove the mark. Without a published PDF the mark stays, so the next
   * check finishes the job once the user has added the PDF by hand.
   */
  async completePending(item, match) {
    const PU = PreprintUpdater;
    await PU.Cache.load();
    const keys = new Set(PU.Cache.getPending(item)?.atts || []);
    const isPreprint = (att) => keys.has(att.key) || this.isPreprintCopy(att);

    try { await this.fillMissingFields(item, match.doi); } catch (e) { Zotero.logError(e); }

    let gotPDF = await this.hasPDF(item, isPreprint);
    if (!gotPDF && PU.pref("findPDF") !== false) gotPDF = await this.attachPublishedPDF(item, match, isPreprint);

    let opened = false;
    if (gotPDF) {
      for (const id of item.getAttachments()) {
        const att = Zotero.Items.get(id);
        if (!att || att.deleted || !isPreprint(att) || this.attHasAnnotations(att)) continue;
        att.deleted = true;
        await att.saveTx();
      }
      item.removeTag(this.PENDING_TAG);
      await item.saveTx();
      PU.Cache.removePending(item);
    } else if (PU.pref("openInBrowser") !== false) {
      try { Zotero.launchURL(match.url); opened = true; } catch (e) { Zotero.logError(e); }
    }
    PU.log(`Pending ${match.doi}: published PDF ${gotPDF ? "attached, mark removed" : "not available yet"}`);
    return { newItem: item, gotPDF, opened, completed: gotPDF };
  },
};
