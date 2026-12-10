"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const crypto = require("node:crypto");
const { listFiles, zip, crc32, buildXpi } = require("../scripts/build");
const { updateJson } = require("../scripts/update-json");
const { setVersion } = require("../scripts/release");

const root = path.join(__dirname, "..");

/** Minimal zip reader: returns { name: Buffer } from the central directory. */
function unzip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28);
    const elen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nlen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + csize);
    const data = method === 8 ? zlib.inflateRawSync(raw) : raw;
    assert.equal(crc32(data), crc, `CRC of ${name}`);
    out[name] = data;
    p += 46 + nlen + elen + clen;
  }
  return out;
}

test("crc32 matches the standard check value", () => {
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
});

test("zip round-trips names and contents (stored and deflated)", () => {
  const files = { "a.txt": Buffer.from("x".repeat(1000)), "dir/ü.json": Buffer.from("{}"), "empty": Buffer.alloc(0) };
  const got = unzip(zip(Object.entries(files).map(([name, data]) => ({ name, data }))));
  assert.deepEqual(Object.keys(got), Object.keys(files));
  for (const k of Object.keys(files)) assert.ok(got[k].equals(files[k]), k);
});

test("the xpi holds the plugin files with forward-slash paths, and nothing else", () => {
  const names = listFiles(root);
  assert.ok(names.includes("manifest.json"));
  assert.ok(names.includes("bootstrap.js"));
  assert.ok(names.includes("locale/en-US/preprint-updater.ftl"));
  assert.ok(names.some((n) => n.startsWith("src/")));
  assert.ok(names.every((n) => !n.includes("\\")));
  assert.ok(names.every((n) => !/^(tests|scripts|build|\.github)\//.test(n)));
});

test("buildXpi is reproducible and its content equals the sources", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ppu-build-"));
  try {
    const a = buildXpi(root, path.join(dir, "a.xpi"));
    const b = buildXpi(root, path.join(dir, "b.xpi"));
    assert.ok(a.equals(b));
    const got = unzip(a);
    assert.deepEqual(Object.keys(got), listFiles(root));
    assert.ok(got["manifest.json"].equals(fs.readFileSync(path.join(root, "manifest.json"))));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("update.json links the release asset and carries its SHA-256", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  const bytes = Buffer.from("fake xpi");
  const u = updateJson(manifest, bytes).addons[manifest.applications.zotero.id].updates[0];
  assert.equal(u.version, manifest.version);
  assert.equal(
    u.update_link,
    `https://github.com/Davtax/zotero-preprint-updater/releases/download/v${manifest.version}/preprint-updater.xpi`
  );
  assert.equal(u.update_hash, "sha256:" + crypto.createHash("sha256").update(bytes).digest("hex"));
  assert.deepEqual(u.applications.zotero, {
    strict_min_version: manifest.applications.zotero.strict_min_version,
    strict_max_version: manifest.applications.zotero.strict_max_version,
  });
});

test("setVersion changes only the top-level version", () => {
  const text = '{\n  "manifest_version": 2,\n  "version": "0.1.0",\n  "x": { "version": "9" }\n}';
  assert.equal(setVersion(text, "1.2.3"), text.replace('"0.1.0"', '"1.2.3"'));
});
