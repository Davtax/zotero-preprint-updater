/* global Zotero, PreprintUpdater */
PreprintUpdater.Prefs = {
  async register() {
    try {
      await Zotero.PreferencePanes.register({
        pluginID: PreprintUpdater.id,
        src: PreprintUpdater.rootURI + "preferences.xhtml",
        label: PreprintUpdater.str("ppu-prefs-title"),
        image: PreprintUpdater.rootURI + "icons/icon.svg",
      });
    } catch (e) {
      Zotero.logError(e);
    }
  },

  /** Called from the pane's onload. */
  async init(win) {
    const doc = win.document;
    const status = doc.getElementById("pu-cache-status");
    const show = async () => {
      await PreprintUpdater.Cache.load();
      doc.l10n.setAttributes(status, "ppu-prefs-cache-status", { count: PreprintUpdater.Cache.count() });
    };
    doc.getElementById("pu-clear-cache").addEventListener("command", async () => {
      await PreprintUpdater.Cache.clear();
      await show();
    });
    // Links in the settings window don't navigate on their own: open them in the system browser
    for (const a of doc.querySelectorAll("a.pu-link")) {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        Zotero.launchURL(a.getAttribute("href"));
      });
    }
    await show();
  },
};
