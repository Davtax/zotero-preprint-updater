/* global Zotero, PreprintUpdater */
PreprintUpdater.UI = {
  ACTION_IDS: ["migrate", "browser", "skip", "dismiss"],

  /** { action: localized label } for the results window. */
  actionLabels() {
    const out = {};
    for (const a of this.ACTION_IDS) out[a] = PreprintUpdater.str("ppu-action-" + a);
    return out;
  },

  /** Progress text from the lookup's { stage, found, total, cached }. */
  progressText({ stage, found, total, cached }) {
    const str = PreprintUpdater.str.bind(PreprintUpdater);
    const args = { stage: str("ppu-stage-" + stage), found, total, cached };
    return str(cached ? "ppu-progress-stage-cached" : "ppu-progress-stage", args);
  },

  async run(win, items) {
    const PU = PreprintUpdater;
    const str = PU.str.bind(PU);
    const candidates = await PU.Detect.findCandidates(items);
    const pending = await PU.Migrate.findPending(items);
    if (!candidates.length && !pending.length) {
      win.alert(str("ppu-alert-no-candidates"));
      return;
    }

    const pw = new Zotero.ProgressWindow({ closeOnClick: false });
    pw.changeHeadline(str("ppu-progress-title"));
    const line = new pw.ItemProgress("chrome://zotero/skin/spinner-16px.png",
      str("ppu-progress-start", { count: candidates.length + pending.length }));
    pw.show();
    // The popup may be closed by the user; updating a closed popup throws "dead object"
    const safe = (fn) => { try { fn(); } catch (e) { /* popup closed */ } };

    // Selected items are always rechecked; a library-wide check uses the cache
    const { results, incomplete } = await PU.Lookup.findAll(candidates, {
      force: !!items,
      onProgress: (p) => safe(() => line.setText(this.progressText(p))),
    });
    const found = candidates.filter((c) => results.has(c.item.key))
      .map((c) => ({ info: c, match: results.get(c.item.key) }));

    for (const f of found) {
      try {
        // Published version already in the library (it'll be merged)?
        f.existing = !!(await PU.Migrate.findExistingByDOI(f.match.doi, f.info.item.libraryID, f.info.item.id));
        // Only accepted so far (DOI registered, article not out)? Checked fresh every time.
        f.accepted = (await PU.Lookup.publicationStatus(f.match.doi)) === "accepted";
      } catch (e) { Zotero.logError(e); }
    }

    // Accepted articles from earlier runs: has the published version come out?
    const { ready, waiting } = await this.checkPending(pending);
    safe(() => pw.close());
    found.push(...ready);

    const notes = [];
    if (incomplete) notes.push(str("ppu-busy-note", { count: incomplete }));
    if (waiting) notes.push(str("ppu-waiting-note", { count: waiting }));
    const busyNote = notes.join("\n");
    if (!found.length) {
      win.alert(str("ppu-alert-none-found", { count: candidates.length + pending.length })
        + (busyNote ? "\n\n" + busyNote : ""));
      return;
    }

    // The dialog stays open while the choices are carried out, showing per-row progress
    this.showDialog(win, found, { checked: candidates.length + pending.length, busyNote });
  },

  /**
   * Checks items marked as "accepted, waiting for the published PDF". Returns the ones that are
   * published now (as dialog entries with pending: true) and how many are still waiting.
   */
  async checkPending(pending) {
    const PU = PreprintUpdater;
    const ready = [];
    let waiting = 0;
    for (const item of pending) {
      const doi = PU.Detect.extractDOI(item);
      let status;
      try { status = doi ? await PU.Lookup.publicationStatus(doi) : null; } catch (e) { Zotero.logError(e); }
      if (status !== "published") { waiting++; continue; }
      ready.push({
        pending: true,
        info: { item, title: item.getField("title") },
        match: PU.Lookup.match(doi, "Crossref", "high", { journal: item.getField("publicationTitle") }),
      });
    }
    return { ready, waiting };
  },

  /** Plain row data for the dialog. Sure matches default to "migrate", title guesses to "skip". */
  buildRows(found) {
    return found.map(({ info, match, existing, accepted, pending }) => ({
      key: info.item.key,
      existing: !!existing,
      accepted: !!accepted,
      pending: !!pending,
      title: info.title,
      foundTitle: match.foundTitle || "",
      journal: match.journal || "",
      doi: match.doi,
      url: match.url,
      source: match.source,
      confidence: match.confidence,
      action: match.confidence === "high" ? "migrate" : "skip",
    }));
  },

  /**
   * Opens the modal results window. On Apply, the window calls io.process(decisions, onStatus),
   * which carries out the choices while the window shows each row's status, and then the
   * summary. Cancel (before Apply) changes nothing; matches stay cached for next time.
   */
  showDialog(win, found, { checked, busyNote }) {
    const io = {
      rows: this.buildRows(found), checked, busyNote, actions: this.actionLabels(),
      // Rows of accepted articles that are out now: "migrate" means "get the published PDF"
      pendingActions: {
        migrate: PreprintUpdater.str("ppu-action-complete"),
        browser: PreprintUpdater.str("ppu-action-browser"),
        skip: PreprintUpdater.str("ppu-action-skip"),
      },
      launch: (url) => Zotero.launchURL(url),
      newIDs: [],
      process: async (decisions, onStatus) => {
        const summary = await this.applyDecisions(win, found, decisions, onStatus);
        io.newIDs = summary.newIDs;
        return this.summaryText(summary);
      },
    };
    win.openDialog("chrome://preprint-updater/content/results.xhtml", "preprint-updater-results",
      "chrome,dialog,modal,centerscreen,resizable", io);
    // Only now, with the modal window closed, can the main window select the new items.
    // (Doing it while the dialog is open never finishes: the item list can't refresh.)
    if (io.newIDs.length) {
      win.ZoteroPane.selectItems(io.newIDs).catch(() => { /* e.g. not in current view */ });
    }
    return io;
  },

  /**
   * Carries out the user's choices, one item at a time. Errors in one item don't stop the others.
   * onStatus(key, status) is called per row; status.state is one of:
   *   working | done | failed | browser | dismissed | skipped
   * ("done" also carries gotPDF / opened; "failed" carries message). Returns counts for the summary.
   */
  async applyDecisions(win, found, decisions, onStatus = () => {}) {
    const PU = PreprintUpdater;
    const s = { migrated: 0, merged: 0, pdfs: 0, trashed: 0, opened: 0, dismissed: 0, skipped: 0,
      accepted: 0, completed: 0, failed: [] };
    const report = (key, status) => { try { onStatus(key, status); } catch (e) { /* window closed */ } };

    // Quick actions first so the user sees them settle immediately, then the slow migrations
    const order = [...found].sort((a, b) =>
      (decisions[a.info.item.key] === "migrate") - (decisions[b.info.item.key] === "migrate"));

    const newIDs = [];
    for (const { info, match, accepted, pending } of order) {
      const key = info.item.key;
      const action = decisions[key] || "skip";
      if (action === "migrate" && pending) {
        // Accepted article from an earlier run, published now: get its PDF
        report(key, { state: "working" });
        try {
          const r = await PU.Migrate.completePending(info.item, match);
          if (r.completed) s.completed++;
          if (r.opened) s.opened++;
          newIDs.push(info.item.id);
          report(key, { state: "done", gotPDF: !!r.gotPDF, opened: !!r.opened });
        } catch (e) {
          Zotero.logError(e);
          s.failed.push(`${info.title}: ${e.message}`);
          report(key, { state: "failed", message: e.message });
        }
      } else if (action === "migrate") {
        report(key, { state: "working" });
        try {
          const r = await PU.Migrate.migrate(info.item, accepted ? { ...match, accepted: true } : match);
          s.migrated++;
          const opened = !r.gotPDF && !r.accepted && PU.pref("openInBrowser") !== false;
          if (r.gotPDF) s.pdfs++; else if (opened) s.opened++;
          if (r.trashed) s.trashed++;
          if (r.merged) s.merged++;
          if (r.accepted) s.accepted++;
          newIDs.push(r.newItem.id);
          PU.Cache.remove(info.item);
          report(key, { state: "done", gotPDF: !!r.gotPDF, opened, merged: !!r.merged,
            accepted: !!r.accepted, keptPDF: !!r.keptPDF });
        } catch (e) {
          Zotero.logError(e);
          s.failed.push(`${info.title}: ${e.message}`);
          report(key, { state: "failed", message: e.message });
        }
      } else if (action === "browser") {
        Zotero.launchURL(match.url);
        s.opened++;
        report(key, { state: "browser" });
      } else if (action === "dismiss") {
        PU.Cache.dismiss(info.item, match.doi);
        s.dismissed++;
        report(key, { state: "dismissed" });
      } else {
        s.skipped++;
        report(key, { state: "skipped" });
      }
    }
    try { await PU.Cache.save(); } catch (e) { Zotero.logError(e); }
    s.newIDs = newIDs; // selected by showDialog() once the window is closed
    return s;
  },

  summaryText(s) {
    const str = PreprintUpdater.str.bind(PreprintUpdater);
    const lines = [];
    if (s.migrated) lines.push(str("ppu-summary-migrated", { migrated: s.migrated, pdfs: s.pdfs }));
    if (s.merged) lines.push(str("ppu-summary-merged", { count: s.merged }));
    if (s.accepted) lines.push(str("ppu-summary-accepted", { count: s.accepted, tag: PreprintUpdater.Migrate.PENDING_TAG }));
    if (s.completed) lines.push(str("ppu-summary-completed", { count: s.completed }));
    if (s.trashed) lines.push(str("ppu-summary-trashed", { count: s.trashed }));
    if (s.opened) lines.push(str("ppu-summary-opened", { count: s.opened }));
    if (s.dismissed) lines.push(str("ppu-summary-dismissed", { count: s.dismissed }));
    if (s.skipped) lines.push(str("ppu-summary-skipped", { count: s.skipped }));
    if (s.failed.length) lines.push("\n" + str("ppu-summary-failed") + "\n" + s.failed.join("\n"));
    return lines.join("\n") || str("ppu-summary-nothing");
  },
};
