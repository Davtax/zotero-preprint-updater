#!/usr/bin/env node
// Starts a release: sets the version, commits, tags v<version> and pushes. GitHub Actions
// (.github/workflows/ci.yml) then tests, builds and publishes the release with update.json.
// Usage: npm run release -- 0.2.0      (or without a version to release the current one)
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const fail = (msg) => { console.error(msg); process.exit(1); };

/** Replaces the top-level "version" value in a JSON text, keeping its formatting. */
function setVersion(text, version) {
  return text.replace(/("version"\s*:\s*")[^"]*(")/, `$1${version}$2`);
}

function main() {
  const version = process.argv[2];
  if (version && !/^\d+\.\d+\.\d+$/.test(version)) fail(`Not a version: ${version} (expected e.g. 0.2.0)`);
  if (git("status", "--porcelain")) fail("Uncommitted changes - commit them first.");
  if (git("rev-parse", "--abbrev-ref", "HEAD") !== "main") fail("Release from the main branch.");

  const files = ["manifest.json", "package.json"];
  if (version) {
    for (const f of files) {
      const p = path.join(ROOT, f);
      fs.writeFileSync(p, setVersion(fs.readFileSync(p, "utf8"), version));
    }
  }
  const [mv, pv] = files.map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8")).version);
  if (mv !== pv) fail(`manifest.json (${mv}) and package.json (${pv}) versions differ.`);
  const tag = "v" + mv;
  if (git("tag", "--list", tag)) fail(`Tag ${tag} already exists - pass a new version.`);

  if (version) {
    git("add", ...files);
    git("commit", "-m", `Release ${version}`);
  }
  git("tag", tag);
  git("push", "origin", "main", tag);
  console.log(`Pushed ${tag}. GitHub Actions now builds and publishes the release:`);
  console.log("https://github.com/Davtax/zotero-preprint-updater/actions");
}

if (require.main === module) main();

module.exports = { setVersion };
