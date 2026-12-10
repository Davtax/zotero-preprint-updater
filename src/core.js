/* global Zotero */
var PreprintUpdater = {
  id: null,
  rootURI: null,
  cache: new Map(),
  PREF: "extensions.preprint-updater.",
  MENU_IDS: ["pu-tools-check", "pu-item-check"],

  init({ id, rootURI }) {
    this.id = id;
    this.rootURI = rootURI;
    Zotero.PreprintUpdater = this; // reachable from the settings pane
    this.Prefs.register();
    this.log("started");
  },

  shutdown() {
    delete Zotero.PreprintUpdater;
  },

  log(msg) { Zotero.debug("[PreprintUpdater] " + msg); },

  /**
   * Localized string from locale/<lang>/preprint-updater.ftl (Fluent). Zotero registers the
   * plugin's locale/ folder automatically. Falls back to the message id if lookup fails.
   */
  l10n: null,
  str(id, args) {
    try {
      if (!this.l10n) {
        const win = Zotero.getMainWindow();
        this.l10n = new win.Localization(["preprint-updater.ftl"], true);
      }
      const s = this.l10n.formatValueSync(id, args);
      if (s) return s;
    } catch (e) {
      Zotero.logError(e);
    }
    return id;
  },
  pref(name) { return Zotero.Prefs.get(this.PREF + name, true); },
  sleep(ms) { return Zotero.Promise.delay(ms); },

  addToWindow(win) {
    const doc = win.document;
    const mk = (id, label, handler) => {
      const m = doc.createXULElement("menuitem");
      m.id = id;
      m.setAttribute("label", label);
      m.addEventListener("command", () => handler().catch((e) => {
        Zotero.logError(e);
        win.alert(this.str("ppu-error", { message: e.message }));
      }));
      return m;
    };
    doc.getElementById("menu_ToolsPopup")?.appendChild(
      mk("pu-tools-check", this.str("ppu-menu-check-library"),
        () => this.UI.run(win, null)));
    doc.getElementById("zotero-itemmenu")?.appendChild(
      mk("pu-item-check", this.str("ppu-menu-check-selected"),
        () => this.UI.run(win, win.ZoteroPane.getSelectedItems())));
  },

  removeFromWindow(win) {
    for (const id of this.MENU_IDS) win.document.getElementById(id)?.remove();
  },
};
