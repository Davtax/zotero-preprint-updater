#!/usr/bin/env node
// Writes build/update.json for the built .xpi. Zotero reads it from manifest.json's update_url
// (the update.json of the latest GitHub release) to offer automatic updates.
// Usage: node scripts/update-json.js   (after node scripts/build.js)
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.join(__dirname, "..");
const REPO = "Davtax/zotero-preprint-updater";

/** Returns the update.json object for this manifest and .xpi bytes. */
function updateJson(manifest, xpiBytes, repo = REPO) {
  const z = manifest.applications.zotero;
  const tag = "v" + manifest.version;
  return {
    addons: {
      [z.id]: {
        updates: [
          {
            version: manifest.version,
            update_link: `https://github.com/${repo}/releases/download/${tag}/preprint-updater.xpi`,
            update_hash: "sha256:" + crypto.createHash("sha256").update(xpiBytes).digest("hex"),
            applications: {
              zotero: { strict_min_version: z.strict_min_version, strict_max_version: z.strict_max_version },
            },
          },
        ],
      },
    },
  };
}

if (require.main === module) {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
  const xpi = fs.readFileSync(path.join(ROOT, "build", "preprint-updater.xpi"));
  const out = path.join(ROOT, "build", "update.json");
  fs.writeFileSync(out, JSON.stringify(updateJson(manifest, xpi), null, 2) + "\n");
  console.log(`Wrote ${out}`);
}

module.exports = { updateJson, REPO };
