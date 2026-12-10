/* global Zotero, Services, Components */
var PreprintUpdater;
var chromeHandle;

function install() {}
function uninstall() {}

async function startup({ id, version, rootURI }) {
  await Zotero.initializationPromise;
  // chrome://preprint-updater/content/ -> content/ (dialog windows need a chrome:// URL)
  const aomStartup = Components.classes["@mozilla.org/addons/addon-manager-startup;1"]
    .getService(Components.interfaces.amIAddonManagerStartup);
  chromeHandle = aomStartup.registerChrome(Services.io.newURI(rootURI + "manifest.json"),
    [["content", "preprint-updater", rootURI + "content/"]]);

  const ctx = { rootURI, Zotero, Services };
  for (const f of ["core", "detect", "cache", "lookup", "migrate", "ui", "prefs-pane"]) {
    Services.scriptloader.loadSubScript(rootURI + "src/" + f + ".js", ctx);
  }
  PreprintUpdater = ctx.PreprintUpdater;
  PreprintUpdater.init({ id, version, rootURI });
  for (const win of Zotero.getMainWindows()) PreprintUpdater.addToWindow(win);
}

function onMainWindowLoad({ window }) {
  PreprintUpdater?.addToWindow(window);
}

function onMainWindowUnload({ window }) {
  PreprintUpdater?.removeFromWindow(window);
}

function shutdown() {
  chromeHandle?.destruct();
  chromeHandle = undefined;
  if (!PreprintUpdater) return;
  for (const win of Zotero.getMainWindows()) PreprintUpdater.removeFromWindow(win);
  PreprintUpdater.shutdown();
  PreprintUpdater = undefined;
}
