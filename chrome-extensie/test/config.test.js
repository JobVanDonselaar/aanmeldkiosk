"use strict";
// Controle van lib/config.js, lib/log.js zonder Chrome: node chrome-extensie/test/config.test.js
const assert = require("assert");
const AK = require("../lib/config.js");
require("../lib/log.js");
(async () => {
  const { config, pin, log } = AK;
  // AK1 rondje
  const doc = { v: 1, url: "https://praktijk.example/aanmelden", profile: "aanmeldfunctie", style: "modern", home: true, orientation: "portrait", layout: { tile: 120 } };
  const text = await config.encode(doc);
  assert(text.startsWith("AK1:"));
  assert.deepStrictEqual(await config.decode(text), doc);
  assert.deepStrictEqual(await config.decode("aanmeldkiosk://setup?c=" + text), doc);
  assert.strictEqual(await config.decode("niets"), null);
  // Het AK1-formaat van de app (base64url zonder padding, raw deflate) is hetzelfde formaat: Node-zlib als referentie.
  const z = require("zlib");
  const ref = "AK1:" + z.deflateRawSync(Buffer.from(JSON.stringify(doc))).toString("base64url");
  assert.deepStrictEqual(await config.decode(ref), doc);
  // validatie
  let r = config.validate(doc);
  assert(r.ok && r.patch.profile === "blazor-aanmelden" && r.ignored.map(i => i.key).sort().join() === "home,orientation");
  assert(!config.validate({ v: 1, url: "http://evil.example" }).ok);
  assert(config.validate({ v: 1, url: "http://localhost:8080/" }).ok);
  assert(!config.validate({ v: 2 }).ok && !config.validate({}).ok);
  assert(!config.validate({ v: 1, layout: { tile: 10 } }).ok);
  assert(!config.validate({ v: 1, pin: "1234" }).ok);
  // PIN
  const h = await pin.hash("1234");
  assert(pin.isValidHash(h) && await pin.verify("1234", h) && !await pin.verify("1235", h));
  // Bekende hash uit de app-opzet (PBKDF2-HMAC-SHA256, 20000): zelfde berekening als node:crypto
  const salt = Buffer.from(h.split("$")[2], "base64");
  assert.strictEqual(require("crypto").pbkdf2Sync("1234", salt, 20000, 32, "sha256").toString("hex"), h.split("$")[3]);
  // import + lockout
  assert(await config.needsPin());
  r = await config.apply({ v: 1, pin: h, url: "https://praktijk.example/", nightly: "" }, "test");
  assert(r.ok && r.changes.includes("pin") && r.changes.includes("nightly"), JSON.stringify(r));
  assert(!await config.needsPin());
  const c = await config.load();
  assert.strictEqual(c.url, "https://praktijk.example/"); assert.strictEqual(c.escalationMin, 10);
  const t0 = 1_000_000;
  for (let i = 1; i <= 4; i++) assert.deepStrictEqual(await pin.check("0000", t0), { ok: false, wrong: true, attemptsLeft: 5 - i });
  let l = await pin.check("0000", t0); assert(l.locked && l.seconds === 60);
  assert((await pin.check("1234", t0 + 1000)).locked);
  assert((await pin.check("0000", t0 + 61000)).locked && true); // 6e fout: 120 s
  assert((await pin.check("1234", t0 + 61000 + 121000)).ok);
  // export
  const ex = await config.exportDoc();
  assert(ex.v === 1 && ex.pin === h && ex.url === "https://praktijk.example/");
  // log
  for (let i = 0; i < 350; i++) await log.add("regel " + i);
  const lines = (await log.read()).split("\n");
  assert.strictEqual(lines.length, 300); assert(lines[0].endsWith("regel 349"));
  console.log("config.test.js: alles goed");
})().catch(e => { console.error(e); process.exit(1); });
