#!/usr/bin/env node
// Builds build/preprint-updater.xpi (a zip file) on any OS, with no dependencies.
// Usage: node scripts/build.js [--skip-tests]
// The unit tests must pass first. The output is reproducible: entries are sorted and carry a
// fixed timestamp, so the same sources always give the same file (and the same SHA-256).
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const INCLUDE = ["manifest.json", "bootstrap.js", "prefs.js", "preferences.xhtml", "src", "content", "icons", "locale"];
const XPI = path.join(ROOT, "build", "preprint-updater.xpi");

/** Lists the files to package as zip paths (forward slashes, relative to root), sorted. */
function listFiles(root = ROOT) {
  const out = [];
  const walk = (rel) => {
    const abs = path.join(root, rel);
    if (fs.statSync(abs).isDirectory()) {
      for (const name of fs.readdirSync(abs)) walk(rel + "/" + name);
    } else {
      out.push(rel);
    }
  };
  for (const entry of INCLUDE) walk(entry);
  return out.sort();
}

let crcTable;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const DOS_TIME = 0; // 00:00:00
const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01

/** Builds a zip archive from [{ name, data: Buffer }] (deflate, UTF-8 names). */
function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const stored = deflated.length >= data.length;
    const body = stored ? data : deflated;
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(stored ? 0 : 8, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42); // other fields stay 0
    centrals.push(central, nameBuf);

    offset += 30 + nameBuf.length + body.length;
  }
  const cdir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cdir, end]);
}

/** Packages the plugin from root into outFile and returns the zip bytes. */
function buildXpi(root = ROOT, outFile = XPI) {
  const entries = listFiles(root).map((name) => ({ name, data: fs.readFileSync(path.join(root, name)) }));
  const bytes = zip(entries);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, bytes);
  return bytes;
}

if (require.main === module) {
  if (!process.argv.includes("--skip-tests")) {
    const r = spawnSync(process.execPath, ["--test", "tests/*.test.js"], { cwd: ROOT, stdio: "inherit" });
    if (r.status !== 0) {
      console.error("Unit tests failed - not building.");
      process.exit(1);
    }
  }
  const bytes = buildXpi();
  console.log(`Built ${XPI} (${bytes.length} bytes)`);
}

module.exports = { listFiles, zip, crc32, buildXpi, XPI };
