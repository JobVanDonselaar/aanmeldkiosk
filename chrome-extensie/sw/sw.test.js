"use strict";
// Tests voor het pure rekenwerk van de service worker: node chrome-extensie/sw/sw.test.js
const assert = require("assert");
const path = require("path");
const fs = require("fs");
const SW = require("../sw.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok  " + name); };
const MIN = 60000;
const cfg = { reloadAttempts: 1, softCleanAttempts: 2, autoFullWipe: true, escalationMin: 10 };

test("herstelladder: zelfde volgorde als de app", () => {
  let st = {}, t = 1e12; const seen = [];
  for (let i = 0; i < 6; i++) {
    const d = SW.decideRecovery(st, cfg, t);
    seen.push(d.fault ? "storing" : d.action);
    st = { recoveryStep: d.nextStep, lastReloadAt: t };
    t += MIN;
  }
  assert.deepStrictEqual(seen, ["reload", "softClean", "softClean", "siteReset", "storing", "storing"]);
});

test("herstelladder: na het escalatievenster opnieuw bij stap 1", () => {
  const d = SW.decideRecovery({ recoveryStep: 3, lastReloadAt: 0 }, cfg, 11 * MIN);
  assert.strictEqual(d.action, "reload"); assert.strictEqual(d.step, 0); assert.strictEqual(d.fault, false);
});

test("herstelladder: zonder autoFullWipe geen sitegegevens wissen", () => {
  const c = Object.assign({}, cfg, { autoFullWipe: false });
  const a = SW.decideRecovery({ recoveryStep: 3, lastReloadAt: 1 }, c, 2);
  assert.strictEqual(a.fault, true);
  const b = SW.decideRecovery({ recoveryStep: 2, lastReloadAt: 1 }, c, 2);
  assert.strictEqual(b.action, "softClean"); assert.strictEqual(b.fault, false);
});

test("herstelladder: 0 herlaadpogingen begint met cache wissen", () => {
  const d = SW.decideRecovery({}, Object.assign({}, cfg, { reloadAttempts: 0 }), 1);
  assert.strictEqual(d.action, "softClean");
});

test("laadpogingen: 5-10-20-40-60-60 s", () => {
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5].map(SW.loadRetryDelaySec), [5, 10, 20, 40, 60, 60]);
});

test("nachtonderhoud: volgend tijdstip", () => {
  const base = new Date(2026, 11, 14, 2, 0, 0).getTime();
  assert.strictEqual(SW.nextNightly(base, "03:00"), new Date(2026, 11, 14, 3, 0, 0).getTime());
  const later = new Date(2026, 11, 14, 3, 0, 0).getTime();
  assert.strictEqual(SW.nextNightly(later, "03:00"), new Date(2026, 11, 15, 3, 0, 0).getTime());
  assert.strictEqual(SW.nextNightly(base, ""), null);
  assert.strictEqual(SW.nextNightly(base, "25:00"), null);
});

test("nachtonderhoud: alleen binnen een uur en één keer per dag", () => {
  const at = h => new Date(2026, 11, 14, h, 10, 0).getTime();
  assert.strictEqual(SW.nightlyDue(at(3), "03:00", ""), true);
  assert.strictEqual(SW.nightlyDue(at(3), "03:00", "2026-12-14"), false);
  assert.strictEqual(SW.nightlyDue(at(5), "03:00", ""), false);
  assert.strictEqual(SW.nightlyDue(at(2), "03:00", ""), false);
  assert.strictEqual(SW.dateKey(at(3)), "2026-12-14");
});

test("adressen indelen", () => {
  const o = "https://kiosk.example.nl", ext = "chrome-extension://abc/";
  assert.strictEqual(SW.classify(o + "/", o, ext), "site");
  assert.strictEqual(SW.classify("https://login.microsoftonline.com/x", o, ext), "login");
  assert.strictEqual(SW.classify(ext + "pages/beheer.html", o, ext), "ext");
  assert.strictEqual(SW.classify("https://elders.nl/", o, ext), "foreign");
  assert.strictEqual(SW.classify("chrome://settings", o, ext), "forbidden");
  assert.strictEqual(SW.classify("file:///c:/", o, ext), "forbidden");
  assert.strictEqual(SW.classify("chrome-error://chromewebdata/", o, ext), "error");
  assert.strictEqual(SW.classify("about:blank", o, ext), "blank");
  assert.strictEqual(SW.classify("http://localhost:8099/site.html", "http://localhost:8099", ext), "site");
});

test("site-beheerpagina's", () => {
  const o = "https://kiosk.example.nl";
  assert.ok(SW.isSiteAdminPage(o + "/Settings", o));
  assert.ok(SW.isSiteAdminPage(o + "/settings/", o));
  assert.ok(SW.isSiteAdminPage(o + "/Maintenance/Info", o));
  assert.ok(!SW.isSiteAdminPage(o + "/", o));
  assert.ok(!SW.isSiteAdminPage("https://elders.nl/Settings", o));
});

test("bewaren bij sitegegevens wissen: geen MSAL en geen BlazorCulture", () => {
  const keep = SW.filterKeep({
    LicenseKey: "x", AdministrationId: "42", LocationId: "7", BlazorCulture: "en-US",
    "msal.token.keys.abc": "y", "uid.utid-login.windows.net-accesstoken-abc": "z",
  });
  assert.deepStrictEqual(keep, { LicenseKey: "x", AdministrationId: "42", LocationId: "7" });
  assert.strictEqual(SW.filterKeep({ big: "a".repeat(300000) }), null);
});

test("versies vergelijken en update-info", () => {
  assert.strictEqual(SW.compareVersions("1.0.10", "1.0.9"), 1);
  assert.strictEqual(SW.compareVersions("1.0.0", "1.0"), 0);
  assert.strictEqual(SW.compareVersions("v1.2.0", "1.3.0"), -1);
  assert.deepStrictEqual(SW.parseUpdateInfo({ version: "1.0.1", url: "aanmeldkiosk-1.0.1.zip" }, "https://x.nl/rel/chrome-version.json"),
    { version: "1.0.1", url: "https://x.nl/rel/aanmeldkiosk-1.0.1.zip", notes: "" });
  assert.strictEqual(SW.parseUpdateInfo({ version: "abc" }, "https://x.nl/"), null);
  assert.strictEqual(SW.parseUpdateInfo({ version: "1.0.1", url: "http://x.nl/a.zip" }, "https://x.nl/").url, "");
});

test("generator-origins gelijk aan externally_connectable", () => {
  assert.ok(SW.isGeneratorOrigin("https://jobvandonselaar.github.io"));
  assert.ok(SW.isGeneratorOrigin("https://qr.vandonselaar.nl"));
  assert.ok(SW.isGeneratorOrigin("http://localhost:8000"));
  assert.ok(!SW.isGeneratorOrigin("https://evil.github.io"));
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8"));
  for (const p of m.externally_connectable.matches) assert.ok(SW.isGeneratorOrigin(p.replace(/\/\*$/, "")), p);
});

test("schema.json: geldig en dekt de aliassen van lib/config.js", () => {
  const s = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "schema.json"), "utf8"));
  const AK = require("../lib/config.js");
  for (const k of ["start_url", "admin_pin", "config_name", "login_user", "site_profile", "config_url", "error_selector"]) assert.ok(s.properties[k], k);
  for (const [k, v] of Object.entries(s.properties)) {
    assert.ok(["string", "boolean", "integer", "number", "array", "object"].includes(v.type), k);
    if (/^[a-z]+[A-Z]/.test(k) || !k.includes("_")) assert.ok(k in AK.config.DEFAULTS, "onbekende sleutel " + k);
  }
});

console.log(n + " tests geslaagd");
