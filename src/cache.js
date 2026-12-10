/* global Zotero, PreprintUpdater */
/**
 * Persistent lookup cache, stored as JSON in the Zotero data directory.
 * - Found matches are kept until the item is migrated.
 * - "Not published" answers expire after `recheckDays`, so items get rechecked over time.
 * - Temporary failures (rate limits) are never cached.
 */
PreprintUpdater.Cache = {
  data: null,
  dirty: false,

  get path() {
    const sep = Zotero.isWin ? "\\" : "/";
    return Zotero.DataDirectory.dir + sep + "preprint-updater-cache.json";
  },

  async load() {
    if (this.data) return;
    try {
      const text = await Zotero.File.getContentsAsync(this.path);
      const parsed = JSON.parse(text);
      this.data = parsed?.v === 1 ? parsed : { v: 1, items: {} };
    } catch (e) {
      this.data = { v: 1, items: {} };
    }
    this.data.dismissed ||= {};
    this.data.pending ||= {};
  },

  id(item) { return item.libraryID + "/" + item.key; },

  /** match object, null (checked recently, not published), or undefined (needs a check) */
  get(item, maxAgeDays) {
    const e = this.data.items[this.id(item)];
    if (!e) return undefined;
    if (e.r) return e.r;
    return Date.now() - e.t < maxAgeDays * 864e5 ? null : undefined;
  },

  set(item, result) {
    this.data.items[this.id(item)] = { t: Date.now(), r: result || null };
    this.dirty = true;
  },

  remove(item) {
    delete this.data?.items[this.id(item)];
    this.dirty = true;
  },

  /** "Not the same paper": never suggest this DOI for this item again. */
  dismiss(item, doi) {
    const id = this.id(item);
    const list = (this.data.dismissed[id] ||= []);
    if (!list.includes(doi)) list.push(doi);
    this.set(item, null);
  },

  isDismissed(item, doi) {
    return !!this.data?.dismissed?.[this.id(item)]?.includes(doi);
  },

  /**
   * Accepted articles waiting for the published PDF: which attachments of the published item
   * are the moved preprint PDFs (to remove once the published PDF is there).
   * The item's tag is what marks it as pending; this only remembers the attachment keys.
   */
  setPending(item, data) {
    this.data.pending[this.id(item)] = data;
    this.dirty = true;
  },

  getPending(item) { return this.data?.pending?.[this.id(item)] || null; },

  removePending(item) {
    if (this.data?.pending) delete this.data.pending[this.id(item)];
    this.dirty = true;
  },

  count() { return this.data ? Object.keys(this.data.items).length : 0; },

  /** Forgets previous checks. Pending accepted articles are kept: they aren't a "check". */
  async clear() {
    this.data = { v: 1, items: {}, dismissed: {}, pending: this.data?.pending || {} };
    this.dirty = true;
    await this.save();
  },

  async save() {
    if (!this.dirty || !this.data) return;
    try {
      await Zotero.File.putContentsAsync(this.path, JSON.stringify(this.data));
      this.dirty = false;
    } catch (e) {
      Zotero.logError(e);
    }
  },
};
