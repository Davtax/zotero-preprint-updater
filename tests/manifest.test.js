"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

test("manifest and package.json versions match (scripts/release.js and the CI rely on it)", () => {
    assert.strictEqual(manifest.version, pkg.version);
});

test("update_url points to the update.json of the latest GitHub release", () => {
    assert.strictEqual(
        manifest.applications.zotero.update_url,
        "https://github.com/Davtax/zotero-preprint-updater/releases/latest/download/update.json"
    );
});
