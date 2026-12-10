const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPlugin, fakeItem } = require("./helpers/load");

/**
 * Builds a plugin whose Zotero stub can create items, and returns a migrate() runner.
 * `library` holds items a DOI search can find (for the "already in your library" case).
 */
function setup(prefs = {}, { annotations = 0, pdfOnDisk = false } = {}) {
  const { PU, Zotero } = loadPlugin({ prefs });
  const saved = [];
  const launched = [];
  const library = [];
  let nextId = 100;

  const makeItem = (type = "journalArticle", props = {}) => ({
    id: nextId++, key: "NEW" + nextId, libraryID: 1, itemType: type, itemTypeID: type,
    collections: [], tags: [], related: [], deleted: false, attachments: [], notes: [], doi: "",
    isRegularItem() { return type !== "note"; },
    getField(f) { return f === "DOI" ? this.doi : this.fields?.[f] ?? ""; },
    getCollections() { return this.collections; },
    setCollections(c) { this.collections = [...c]; },
    addTag(tag, type) { this.tags.push({ tag, type }); },
    hasTag(tag) { return this.tags.some((t) => t.tag === tag); },
    removeTag(tag) { this.tags = this.tags.filter((t) => t.tag !== tag); },
    setField(f, v) { (this.fields ||= {})[f] = v; },
    addRelatedItem(i) { this.related.push(i.key); },
    setNote(h) { this.note = h; },
    getNote() { return this.note; },
    getTags() { return []; },
    getNotes() { return this.notes; },
    getAttachments() { return this.attachments; },
    async saveTx() { saved.push(this); },
    ...props,
  });

  /** A PDF attachment stub; `fields` gives url/title. */
  const pdf = (fields = {}, onDisk = pdfOnDisk, key = "ATT") => ({
    id: key, key, parentID: "OLD",
    isFileAttachment: () => true, getAnnotations: () => new Array(annotations),
    attachmentContentType: "application/pdf", fileExists: async () => onDisk,
    getField: (f) => fields[f] ?? "", deleted: false, async saveTx() {},
  });
  const atts = { ATT: pdf() };
  const oldNote = { getNote: () => "<p>my note</p>", getTags: () => [{ tag: "n", type: 0 }] };
  Zotero.Items.get = (id) => (atts[id] || (id === "NOTE" ? oldNote : null));
  Zotero.Items.getByLibraryAndKeyAsync = async (lib, key) => ({ key });
  Zotero.Items.getAsync = async (ids) => ids.map((id) => library.find((i) => i.id === id));
  Zotero.Search = class {
    addCondition(field, op, value) { this.value = value; }
    async search() {
      return library.filter((i) => i.doi.toLowerCase().includes(this.value.toLowerCase())).map((i) => i.id);
    }
  };
  Zotero.Item = function (type) { return makeItem(type); };
  const pdfCalls = [];
  Zotero.Attachments = {
    addAvailableFile: async (item, opts) => { pdfCalls.push({ fn: "addAvailableFile", opts }); return null; },
    addFileFromURLs: async (item, urls) => { pdfCalls.push({ fn: "addFileFromURLs", urls }); return null; },
  };
  Zotero.launchURL = (u) => launched.push(u);

  const newItem = makeItem();
  let created = 0;
  PU.Migrate.createFromDOI = async () => { created++; return newItem; };
  /** Simulate Zotero attaching a file to the new item during a given call. */
  const attachOn = (fn, id, att) => {
    const orig = Zotero.Attachments[fn];
    Zotero.Attachments[fn] = async (...a) => { await orig(...a); atts[id] = att; newItem.attachments.push(id); };
  };

  const old = Object.assign(fakeItem({
    key: "OLD00001", tags: [{ tag: "?Urgent", type: 0 }], related: ["REL00001"],
    attachments: ["ATT"], notes: ["NOTE"],
  }), {
    getCollections: () => ["COLL0001"],
    addRelatedItem(i) { (this.rel ||= []).push(i.key); },
    async saveTx() {},
    deleted: false,
  });

  const run = (extra = {}) => PU.Migrate.migrate(old, { doi: "10.1103/x", url: "https://doi.org/10.1103/x", ...extra });
  return { PU, Zotero, run, old, newItem, saved, launched, pdfCalls, attachOn, pdf, atts, library, makeItem,
    created: () => created };
}

test("copies collections, tags, related items and notes; links old <-> new", async () => {
  const s = setup();
  await s.run();
  assert.deepEqual(s.newItem.collections, ["COLL0001"]);
  assert.deepEqual(s.newItem.tags.map((t) => t.tag), ["?Urgent"]);
  assert.deepEqual(s.newItem.related, ["REL00001", "OLD00001"]);
  assert.deepEqual(s.old.rel, [s.newItem.key]);
  const note = s.saved.find((i) => i.itemType === "note");
  assert.equal(note.note, "<p>my note</p>");
  assert.equal(note.parentID, s.newItem.id);
  assert.equal(s.saved.filter((i) => i.itemType === "note").length, 1, "no extra plugin-generated note");
});

test("never adds tags of its own", async () => {
  const s = setup();
  await s.run();
  assert.ok(!s.newItem.tags.some((t) => t.tag.startsWith("_")));
});

test("copy toggles turn off each kind of copying", async () => {
  const s = setup({ copyCollections: false, copyTags: false, copyNotes: false, copyRelated: false });
  await s.run();
  assert.deepEqual(s.newItem.collections, []);
  assert.deepEqual(s.newItem.tags, []);
  assert.deepEqual(s.newItem.related, ["OLD00001"], "old <-> new link is always kept");
  assert.ok(!s.saved.some((i) => i.itemType === "note"));
});

test("old preprint: trashed if unannotated, kept if annotated, settings override", async () => {
  let s = setup({}, { annotations: 0 });
  assert.equal((await s.run()).trashed, true);
  assert.equal(s.old.deleted, true);

  s = setup({}, { annotations: 3 });
  assert.equal((await s.run()).trashed, false);

  s = setup({ oldItemAction: "always" }, { annotations: 3 });
  assert.equal((await s.run()).trashed, true);

  s = setup({ oldItemAction: "never" }, { annotations: 0 });
  assert.equal((await s.run()).trashed, false);
});

test("browser opens only when no PDF ended up on disk", async () => {
  let s = setup({}, { pdfOnDisk: false });
  s.newItem.attachments = [];
  await s.run();
  assert.deepEqual(s.launched, ["https://doi.org/10.1103/x"]);

  s = setup({}, { pdfOnDisk: true });
  s.newItem.attachments = ["ATT"];
  await s.run();
  assert.deepEqual(s.launched, []);

  s = setup({ openInBrowser: false });
  await s.run();
  assert.deepEqual(s.launched, []);
});

// ---------------------------------------------------------------- published PDF only

test("PDF: never asks Zotero for open-access repository copies (only DOI/publisher page)", async () => {
  const s = setup();
  await s.run();
  const call = s.pdfCalls.find((c) => c.fn === "addAvailableFile");
  assert.deepEqual([...call.opts.methods], ["doi", "url"]);
});

test("PDF: publisher PDF link from OpenAlex is tried first; no further lookup when it works", async () => {
  const s = setup();
  s.attachOn("addFileFromURLs", "PUB", s.pdf({ url: "https://scipost.org/10.21468/x/pdf", title: "Full Text PDF" }, true));
  const r = await s.run({ pdfUrl: "https://scipost.org/10.21468/x/pdf" });
  assert.equal(s.pdfCalls[0].fn, "addFileFromURLs");
  assert.equal(s.pdfCalls[0].urls[0].url, "https://scipost.org/10.21468/x/pdf");
  assert.ok(!s.pdfCalls.some((c) => c.fn === "addAvailableFile"));
  assert.equal(r.gotPDF, true);
  assert.deepEqual(s.launched, []);
});

test("PDF: an arXiv 'Submitted Version' that slips in is trashed and the browser opens", async () => {
  const s = setup();
  const arxiv = s.pdf({ url: "https://arxiv.org/pdf/2404.02712", title: "Submitted Version" }, true);
  s.attachOn("addAvailableFile", "ARX", arxiv);
  const r = await s.run();
  assert.equal(arxiv.deleted, true, "preprint copy moved to the trash");
  assert.equal(r.gotPDF, false);
  assert.deepEqual(s.launched, ["https://doi.org/10.1103/x"]);
});

test("PDF: a real publisher PDF is kept", async () => {
  const s = setup();
  const pub = s.pdf({ url: "https://journals.aps.org/prb/pdf/10.1103/x", title: "Full Text PDF" }, true);
  s.attachOn("addAvailableFile", "PUB", pub);
  const r = await s.run();
  assert.equal(pub.deleted, false);
  assert.equal(r.gotPDF, true);
  assert.deepEqual(s.launched, []);
});

test("isPreprintCopy: by URL host or by Zotero's version title", () => {
  const { PU } = loadPlugin();
  const att = (url, title) => ({ getField: (f) => (f === "url" ? url : title) });
  assert.ok(PU.Migrate.isPreprintCopy(att("https://arxiv.org/pdf/1", "Full Text PDF")));
  assert.ok(PU.Migrate.isPreprintCopy(att("https://repo.uni.edu/1.pdf", "Accepted Version")));
  assert.ok(!PU.Migrate.isPreprintCopy(att("https://journals.aps.org/x/pdf", "Full Text PDF")));
  assert.ok(!PU.Migrate.isPreprintCopy(att("", "Smith - 2025 - A preprint-free study.pdf")));
});

// ---------------------------------------------------------------- already in the library

test("published version already in the library: merged into it, no new item created", async () => {
  const s = setup();
  const existing = s.makeItem("journalArticle", { doi: "10.1103/X", collections: ["MINE0001"] });
  s.library.push(existing);
  const r = await s.run();
  assert.equal(s.created(), 0, "no duplicate created");
  assert.equal(r.merged, true);
  assert.equal(r.newItem, existing);
  assert.deepEqual(existing.collections, ["MINE0001", "COLL0001"], "own collections kept, preprint's added");
  assert.deepEqual(existing.tags.map((t) => t.tag), ["?Urgent"]);
  assert.ok(existing.related.includes("OLD00001"));
  assert.deepEqual(s.old.rel, [existing.key]);
});

test("merge: notes already on the existing item are not duplicated", async () => {
  const s = setup();
  const existing = s.makeItem("journalArticle", { doi: "10.1103/x", notes: ["EXNOTE"] });
  s.atts.EXNOTE = { getNote: () => "<p>my note</p>" };
  s.library.push(existing);
  await s.run();
  assert.ok(!s.saved.some((i) => i.itemType === "note"), "identical note not copied again");
});

test("merge: an existing PDF is kept and nothing is downloaded or opened", async () => {
  const s = setup({}, { pdfOnDisk: true });
  const existing = s.makeItem("journalArticle", { doi: "10.1103/x", attachments: ["ATT"] });
  s.library.push(existing);
  const r = await s.run();
  assert.equal(r.gotPDF, true);
  assert.deepEqual(s.pdfCalls, []);
  assert.deepEqual(s.launched, []);
});

test("merge: an existing item without PDF still gets the published PDF lookup", async () => {
  const s = setup();
  s.library.push(s.makeItem("journalArticle", { doi: "10.1103/x" }));
  await s.run();
  assert.ok(s.pdfCalls.some((c) => c.fn === "addAvailableFile"));
  assert.deepEqual(s.launched, ["https://doi.org/10.1103/x"]);
});

test("findExistingByDOI ignores trashed items, other DOIs, the preprint itself; prefers journal articles", async () => {
  const s = setup();
  const M = s.PU.Migrate;
  const trashed = s.makeItem("journalArticle", { doi: "10.1103/x", deleted: true });
  const similar = s.makeItem("journalArticle", { doi: "10.1103/x2" });
  const chapter = s.makeItem("bookSection", { doi: "10.1103/x" });
  const article = s.makeItem("journalArticle", { doi: "10.1103/x" });
  s.library.push(trashed, similar, chapter, article);
  assert.equal(await M.findExistingByDOI("10.1103/x", 1), article);
  assert.equal(await M.findExistingByDOI("10.1103/x", 1, article.id), chapter);
  assert.equal(await M.findExistingByDOI("10.9999/none", 1), null);
  assert.equal(await M.findExistingByDOI(null, 1), null);
});

// ---------------------------------------------------------------- accepted, not published yet

test("accepted: reference updated, preprint PDF moved over, item tagged; nothing downloaded or opened", async () => {
  const s = setup({}, { pdfOnDisk: true });
  const r = await s.run({ accepted: true });
  assert.equal(r.accepted, true);
  assert.equal(r.keptPDF, true);
  assert.equal(r.gotPDF, false, "the preprint PDF doesn't count as the published one");
  assert.equal(s.atts.ATT.parentID, s.newItem.id, "the arXiv PDF now belongs to the published item");
  assert.deepEqual(s.newItem.tags.map((t) => t.tag), ["?Urgent", "_awaiting-published-PDF"]);
  assert.deepEqual(s.pdfCalls, [], "no download attempt: the PDF isn't out");
  assert.deepEqual(s.launched, [], "no browser tab");
  assert.equal(r.trashed, true, "old preprint (now without its PDF) goes to the trash");
  assert.deepEqual([...s.PU.Cache.getPending(s.newItem).atts], ["ATT"]);
  // the usual copying still happens
  assert.deepEqual(s.newItem.collections, ["COLL0001"]);
  assert.ok(s.saved.some((i) => i.itemType === "note"));
});

test("accepted: annotations travel with the moved PDF, so the old item can go to the trash", async () => {
  const s = setup({}, { annotations: 2, pdfOnDisk: true });
  const r = await s.run({ accepted: true });
  assert.equal(s.atts.ATT.parentID, s.newItem.id);
  assert.equal(s.atts.ATT.getAnnotations().length, 2, "annotations untouched");
  assert.equal(r.trashed, true);
});

test("accepted with 'always keep the old preprint': its PDF stays where it is", async () => {
  const s = setup({ oldItemAction: "never" }, { pdfOnDisk: true });
  const r = await s.run({ accepted: true });
  assert.equal(s.atts.ATT.parentID, "OLD");
  assert.equal(r.trashed, false);
  assert.equal(r.keptPDF, false);
  assert.ok(s.newItem.hasTag("_awaiting-published-PDF"), "still marked for a later check");
});

test("accepted, merged into an existing item that already has a PDF: nothing is moved", async () => {
  const s = setup({}, { pdfOnDisk: true });
  s.atts.EXPDF = s.pdf({}, true, "EXPDF");
  const existing = s.makeItem("journalArticle", { doi: "10.1103/x", attachments: ["EXPDF"] });
  s.library.push(existing);
  await s.run({ accepted: true });
  assert.equal(s.atts.ATT.parentID, "OLD");
  assert.ok(existing.hasTag("_awaiting-published-PDF"));
});

/** A published item from an earlier "accepted" migration that carries the moved arXiv PDF. */
async function pendingSetup(prefs, opts) {
  const s = setup(prefs, opts);
  await s.PU.Cache.load();
  const arx = s.pdf({ url: "", title: "Full Text PDF" }, true, "ARX");
  s.atts.ARX = arx;
  s.newItem.attachments.push("ARX");
  s.newItem.addTag("_awaiting-published-PDF", 0);
  s.PU.Cache.setPending(s.newItem, { doi: "10.1103/x", atts: ["ARX"] });
  let filled = 0;
  s.PU.Migrate.fillMissingFields = async () => { filled++; return 2; };
  const complete = () => s.PU.Migrate.completePending(s.newItem, { doi: "10.1103/x", url: "https://doi.org/10.1103/x" });
  return { ...s, arx, complete, filled: () => filled };
}

test("completePending: published PDF arrives -> preprint PDF trashed, mark removed, metadata filled", async () => {
  const s = await pendingSetup();
  s.attachOn("addAvailableFile", "PUB", s.pdf({ url: "https://journals.aps.org/x/pdf" }, true, "PUB"));
  const r = await s.complete();
  assert.ok(s.pdfCalls.some((c) => c.fn === "addAvailableFile"),
    "the moved preprint PDF must not stop the download");
  assert.equal(r.gotPDF, true);
  assert.equal(r.completed, true);
  assert.equal(s.arx.deleted, true, "preprint PDF moved to the trash (recoverable)");
  assert.equal(s.atts.PUB.deleted, false);
  assert.ok(!s.newItem.hasTag("_awaiting-published-PDF"));
  assert.equal(s.PU.Cache.getPending(s.newItem), null);
  assert.equal(s.filled(), 1);
  assert.deepEqual(s.launched, []);
});

test("completePending: an annotated preprint PDF is kept next to the published one", async () => {
  const s = await pendingSetup({}, { annotations: 1 });
  s.attachOn("addAvailableFile", "PUB", s.pdf({ url: "https://journals.aps.org/x/pdf" }, true, "PUB"));
  await s.complete();
  assert.equal(s.arx.deleted, false);
  assert.ok(!s.newItem.hasTag("_awaiting-published-PDF"));
});

test("completePending: no published PDF -> browser opens, mark and preprint PDF stay", async () => {
  const s = await pendingSetup();
  const r = await s.complete();
  assert.equal(r.completed, false);
  assert.equal(r.opened, true);
  assert.deepEqual(s.launched, ["https://doi.org/10.1103/x"]);
  assert.equal(s.arx.deleted, false);
  assert.ok(s.newItem.hasTag("_awaiting-published-PDF"));
});

test("completePending: a PDF the user added by hand counts; nothing is downloaded", async () => {
  const s = await pendingSetup();
  s.atts.MINE = s.pdf({ title: "Ahmed et al. - 2026.pdf" }, true, "MINE");
  s.newItem.attachments.push("MINE");
  const r = await s.complete();
  assert.equal(r.completed, true);
  assert.deepEqual(s.pdfCalls, []);
  assert.equal(s.arx.deleted, true);
});

test("completePending: without the cache entry, an arXiv-hosted copy is still recognized", async () => {
  const s = await pendingSetup();
  s.PU.Cache.removePending(s.newItem);
  const arx = s.pdf({ url: "http://arxiv.org/pdf/2511.20255v2" }, true, "ARX");
  s.atts.ARX = arx;
  s.attachOn("addAvailableFile", "PUB", s.pdf({ url: "https://journals.aps.org/x/pdf" }, true, "PUB"));
  await s.complete();
  assert.equal(arx.deleted, true);
});

test("fillMissingFields fills only empty fields and never overwrites", async () => {
  const s = setup();
  const item = s.makeItem("journalArticle");
  item.fields = { title: "My title", date: "2026-12-05" };
  item.setField = function (f, v) { if (f === "bogus") throw new Error("invalid field"); this.fields[f] = v; };
  s.Zotero.Translate = { Search: class {
    setIdentifier() {} async getTranslators() { return [{}]; } setTranslator() {}
    async translate(o) {
      assert.equal(o.libraryID, false, "metadata only, no new item is saved");
      return [{ itemType: "journalArticle", title: "Other title", date: "2026-12-20", volume: "8",
        pages: "043210", bogus: "x", extra: "junk", creators: [] }];
    }
  } };
  const n = await s.PU.Migrate.fillMissingFields(item, "10.1103/x");
  assert.equal(n, 2);
  assert.deepEqual(item.fields, { title: "My title", date: "2026-12-05", volume: "8", pages: "043210" });
});

test("findPending: tagged regular items only (selection or whole library)", async () => {
  const s = setup();
  const tagged = s.makeItem("journalArticle", { tags: [{ tag: "_awaiting-published-PDF" }] });
  const trashed = s.makeItem("journalArticle", { tags: [{ tag: "_awaiting-published-PDF" }], deleted: true });
  const plain = s.makeItem("journalArticle");
  assert.deepEqual(await s.PU.Migrate.findPending([tagged, trashed, plain]), [tagged]);

  s.Zotero.Libraries = { userLibraryID: 1 };
  let cond;
  s.Zotero.Search = class { addCondition(...c) { cond = c; } async search() { return [tagged.id, trashed.id]; } };
  s.library.push(tagged, trashed);
  assert.deepEqual(await s.PU.Migrate.findPending(null), [tagged]);
  assert.deepEqual(cond, ["tag", "is", "_awaiting-published-PDF"]);
});
