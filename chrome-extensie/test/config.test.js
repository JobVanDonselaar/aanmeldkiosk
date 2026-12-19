"use strict";
// Controle van lib/config.js, lib/log.js zonder Chrome: node chrome-extensie/test/config.test.js
const assert = require("assert");
const AK = require("../lib/config.js");
require("../lib/log.js");
(async () => {
  const { config, pin, log } = AK;
  // verse extensie: profiel is de aanmeldfunctie (niet "Gewone website"), ook in de export naar de generator
  assert.strictEqual((await config.load()).profile, "blazor-aanmelden");
  assert.strictEqual((await config.exportDoc()).profile, "blazor-aanmelden");
  // AK1 rondje
  const doc = { v: 1, url: "https://aanmeldfunctie.exquise.nl/aanmelden", profile: "aanmeldfunctie", style: "modern", home: true, orientation: "portrait", layout: { tile: 120 } };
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
  // het site-adres ligt vast: een "url" in een import wordt stil genegeerd
  { const r1 = config.validate({ v: 1, url: "https://andere.example/", camera: false }); assert(r1.ok && !("url" in r1.patch) && r1.patch.camera === false); }
  assert.strictEqual(config.SITE_URL, "https://aanmeldfunctie.exquise.nl/");
  assert(config.validate({ v: 1, loginUser: "a@b.nl" }).ignored.some(i => i.key === "loginUser"));
  assert(!config.validate({ v: 2 }).ok && !config.validate({}).ok);
  assert(!config.validate({ v: 1, layout: { tile: 10 } }).ok);
  // hideSite: lijst met bekende onderdelen, vaste volgorde; oude config zonder sleutel blijft geldig
  assert.deepStrictEqual(config.validate({ v: 1, hideSite: ["contact", "qr", "qr"] }).patch.hideSite, ["qr", "contact"]);
  assert(!config.validate({ v: 1, hideSite: ["qr", "foto"] }).ok && !config.validate({ v: 1, hideSite: "qr" }).ok);
  assert(config.validate({ v: 1, camera: true }).ok && !("hideSite" in config.validate({ v: 1, camera: true }).patch));
  assert(!config.validate({ v: 1, pin: "1234" }).ok);
  // PIN
  const h = await pin.hash("1234");
  assert(pin.isValidHash(h) && await pin.verify("1234", h) && !await pin.verify("1235", h));
  // Bekende hash uit de app-opzet (PBKDF2-HMAC-SHA256, 20000): zelfde berekening als node:crypto
  const salt = Buffer.from(h.split("$")[2], "base64");
  assert.strictEqual(require("crypto").pbkdf2Sync("1234", salt, 20000, 32, "sha256").toString("hex"), h.split("$")[3]);
  // import + lockout
  assert(await config.needsPin());
  r = await config.apply({ v: 1, pin: h, url: "https://andere.example/", nightly: "" }, "test");
  assert(r.ok && r.changes.includes("pin") && r.changes.includes("nightly"), JSON.stringify(r));
  assert(!await config.needsPin());
  const c = await config.load();
  assert.strictEqual(c.url, "https://aanmeldfunctie.exquise.nl/"); assert.strictEqual(c.escalationMin, 10);
  const t0 = 1_000_000;
  for (let i = 1; i <= 4; i++) assert.deepStrictEqual(await pin.check("0000", t0), { ok: false, wrong: true, attemptsLeft: 5 - i });
  let l = await pin.check("0000", t0); assert(l.locked && l.seconds === 60);
  assert((await pin.check("1234", t0 + 1000)).locked);
  assert((await pin.check("0000", t0 + 61000)).locked && true); // 6e fout: 120 s
  assert((await pin.check("1234", t0 + 61000 + 121000)).ok);
  // nieuwe PIN: precies 4 cijfers; bestaande (langere) PIN's blijven werken via de hash
  assert(pin.isValidPin("1234") && pin.isValidPin("0000") && !pin.isValidPin("123") && !pin.isValidPin("12345") && !pin.isValidPin("12a4") && !pin.isValidPin(1234));
  { const hl = await pin.hash("123456789012"); assert(await pin.verify("123456789012", hl) && !(await pin.verify("1234", hl))); }
  // export
  const ex = await config.exportDoc();
  assert(ex.v === 1 && ex.pin === h && !("url" in ex));
  // beleid (storage.managed): alle schemasleutels, met validatie per sleutel
  const mm = config.mapManagedDetail({ start_url: "https://andere.example/", admin_pin: h, config_name: "Balie", site_profile: "geen",
    config_url: "https://x.example/c", error_selector: ".fout", camera: false, nightly: "", idleRefreshMin: 5, style: "contrast", fit: false, bogus: 1 });
  assert(!("url" in mm.patch)); assert.strictEqual(mm.patch.pin, h); assert.strictEqual(mm.patch.name, "Balie");
  assert.strictEqual(mm.patch.configUrl, "https://x.example/c"); assert.strictEqual(mm.patch.errorSelector, ".fout");
  assert.strictEqual(mm.patch.camera, false); assert.strictEqual(mm.patch.nightly, ""); assert.strictEqual(mm.patch.idleRefreshMin, 5); assert.strictEqual(mm.patch.style, "contrast");
  assert(!("bogus" in mm.patch) && mm.rejected.length === 0);
  const bad = config.mapManagedDetail({ admin_pin: "1234", idleRefreshMin: 99999, style: "x", camera: false });
  assert.deepStrictEqual(Object.keys(bad.patch), ["camera"]); assert.strictEqual(bad.rejected.length, 3);
  // vinkje automatisch openen: standaard aan; uit alleen met PIN (zonder PIN-hash blijft het aan)
  assert.strictEqual(c.autoOpen, true);
  assert.strictEqual(config.autoOpenOn({ autoOpen: false, pin: "" }), true);
  assert.strictEqual(config.autoOpenOn({ autoOpen: false, pin: h }), false);
  assert.strictEqual(config.autoOpenOn({ autoOpen: true, pin: h }), true);
  assert(!config.validate({ v: 1, autoOpen: "nee" }).ok);
  r = await config.apply({ v: 1, autoOpen: false }, "test"); assert(r.ok && r.changes.includes("autoOpen"));
  assert.strictEqual((await config.load()).autoOpen, false); assert.strictEqual((await config.exportDoc()).autoOpen, false);
  await config.apply({ v: 1, autoOpen: true }, "test");
  // log
  for (let i = 0; i < 350; i++) await log.add("regel " + i);
  const lines = (await log.read()).split("\n");
  assert.strictEqual(lines.length, 300); assert(lines[0].endsWith("regel 349"));
    // oude opslag met profiel "geen" (van vóór deze versie, zonder profileSet) geldt als aanmeldfunctie; beleid wint; bewust gekozen "geen" blijft
  {
    let local = { v: 1, profile: "geen", name: "Oud" }, managed = {};
    global.chrome = { storage: { local: { get: async k => ({ [k]: local }), set: async o => { local = o.cfg; } }, managed: { get: async () => managed } } };
    assert.strictEqual((await config.load()).profile, "blazor-aanmelden");
    assert.strictEqual((await config.exportDoc()).profile, "blazor-aanmelden");
    managed = { site_profile: "geen" };
    assert.strictEqual((await config.load()).profile, "geen");
    managed = {};
    await config.apply({ v: 1, profile: "geen" }, "test"); // bewust gekozen: wijziging t.o.v. de standaard
    assert.strictEqual(local.profileSet, true);
    assert.strictEqual((await config.load()).profile, "geen");
    delete global.chrome;
  }
console.log("config.test.js: alles goed");
})().catch(e => { console.error(e); process.exit(1); });
