"use strict";
// Tests voor het pure rekenwerk van de service worker: node chrome-extensie/sw/sw.test.js
const assert = require("assert");
const path = require("path");
const fs = require("fs");
const SW = require("../sw.js");

let n = 0;
const pending = [];
const test = (name, fn) => { const r = fn(); if (r && r.then) pending.push(r.then(() => { n++; console.log("ok  " + name); })); else { n++; console.log("ok  " + name); } };
const MIN = 60000;
const cfg = { reloadAttempts: 1, softCleanAttempts: 2, autoFullWipe: true, escalationMin: 10 };

test("staand venster: 10:16, ~90% van de hoogte, gecentreerd", () => {
  const b = SW.portraitBounds({ w: 1920, h: 1040, left: 0, top: 0 });
  assert.strictEqual(b.height, 936); assert.strictEqual(b.width, 585);
  assert.ok(Math.abs(b.width / b.height - 10 / 16) < 0.002);
  assert.strictEqual(b.left, Math.round((1920 - 585) / 2)); assert.strictEqual(b.top, Math.round((1040 - 936) / 2));
  const l = SW.portraitBounds({ w: 1920, h: 1040, left: 0, top: 0 }, "landscape");
  assert.strictEqual(l.height, 936); assert.strictEqual(l.width, 1498); assert.strictEqual(l.left, 211);
  const ls = SW.portraitBounds({ w: 1080, h: 1880 }, "landscape");   // liggend op een staand scherm: breedte past
  assert.ok(ls.width <= 1080 && Math.abs(ls.width / ls.height - 16 / 10) < 0.01);
  const n = SW.portraitBounds({ w: 400, h: 2000 });   // smal scherm: breedte past
  assert.ok(n.width <= 400 && Math.abs(n.width / n.height - 10 / 16) < 0.01);
  const d = SW.portraitBounds(null); assert.ok(d.width > 0 && d.height > 0);
  const e = SW.portraitBounds({ w: "x", h: NaN }); assert.ok(e.width > 0 && e.height > 0);
});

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
  assert.strictEqual(SW.classify(ext + "pages/menu.html", o, ext), "ext");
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
  for (const k of ["admin_pin", "config_name", "site_profile", "config_url", "error_selector"]) assert.ok(s.properties[k], k);
  for (const [k, v] of Object.entries(s.properties)) {
    assert.ok(["string", "boolean", "integer", "number", "array", "object"].includes(v.type), k);
    if (/^[a-z]+[A-Z]/.test(k) || !k.includes("_")) assert.ok(k in AK.config.DEFAULTS, "onbekende sleutel " + k);
  }
});


test("icoon: groen alleen met paginascript en zonder originele weergave", () => {
  assert.strictEqual(SW.iconActive(true, false, false), true);
  assert.strictEqual(SW.iconActive(false, false, false), false);
  assert.strictEqual(SW.iconActive(true, true, false), false);
  assert.strictEqual(SW.iconActive(true, false, true), false);
  assert.ok(/geen PIN/.test(SW.iconReason(true, true, false, false)));
  assert.ok(/niet open/.test(SW.iconReason(false, false, false, false)));
  assert.ok(/originele/.test(SW.iconReason(false, true, true, false)));
  assert.ok(/originele/.test(SW.iconReason(false, true, false, true)));
  assert.ok(/eigen instellingen actief/.test(SW.iconReason(false, true, false, false)));
  for (const set of Object.values(SW.ICONS)) for (const f of Object.values(set)) assert.ok(fs.existsSync(path.join(__dirname, "..", f)), f);
});

test("vinkje automatisch openen: alleen-dat-gewijzigd herkennen", () => {
  assert.ok(SW.onlyAutoOpenChanged({ pin: "x" }, { pin: "x", autoOpen: false }));
  assert.ok(SW.onlyAutoOpenChanged({ autoOpen: false }, { autoOpen: true }));
  assert.ok(!SW.onlyAutoOpenChanged({ pin: "x" }, { pin: "y", autoOpen: false }));
  assert.ok(!SW.onlyAutoOpenChanged({ pin: "x" }, { pin: "x" }));
});

test("instellingenpagina openen: alleen navigeren, met foutcodes", () => {
  const mk = ls => { globalThis.localStorage = { getItem: k => (k in ls ? ls[k] : null) }; };
  const nav = []; globalThis.window = { Blazor: { navigateTo: p => nav.push(p) } };
  mk({}); assert.strictEqual(SW.openSettingsInPage().error, "niet-ingelogd");
  mk({ BearerToken: '"b"' }); assert.strictEqual(SW.openSettingsInPage().error, "geen-licentie");
  mk({ BearerToken: '"b"', WrappedToken: '"w"' }); assert.deepStrictEqual(SW.openSettingsInPage(), { ok: true }); assert.deepStrictEqual(nav, ["/Settings"]);
  globalThis.window = {}; assert.strictEqual(SW.openSettingsInPage().error, "geen-pagina");
  delete globalThis.localStorage; delete globalThis.window;
});

test("generator-token: geldig tot het verloopt, oude worden opgeruimd", () => {
  const t0 = 1e12, tok = "a".repeat(32);
  assert.ok(SW.tokenValid({ [tok]: t0 + 1000 }, tok, t0));
  assert.ok(!SW.tokenValid({ [tok]: t0 - 1 }, tok, t0));
  assert.ok(!SW.tokenValid({ [tok]: t0 + 1000 }, "kort", t0));
  assert.ok(!SW.tokenValid({}, tok, t0) && !SW.tokenValid(null, undefined, t0));
  const many = {}; for (let i = 0; i < 8; i++) many["t" + i] = t0 + 1000 + i; many.oud = t0 - 5;
  const p = SW.pruneTokens(many, t0);
  assert.strictEqual(Object.keys(p).length, 5); assert.ok(!("oud" in p) && !("t0" in p) && "t7" in p);
});

test("siteinstellingen lezen: één GET-keten, geen POST, geen tokens in het resultaat", async () => {
  const BEARER = "geheim-bearer-token", WRAPPED = "geheim-wrapped-token";
  const ls = { BearerToken: JSON.stringify(BEARER), WrappedToken: JSON.stringify(WRAPPED), Location: JSON.stringify({ Id: 800000, Naam: "Kwadijk" }),
    Administration: JSON.stringify({ Naam: "Praktijk X" }), Licence: JSON.stringify({ Naam: "Licentie Y" }), Colors: JSON.stringify({ a: 1 }) };
  const calls = [];
  const run = async (mutate) => {
    calls.length = 0;
    const store = Object.assign({}, ls); if (mutate) mutate(store);
    globalThis.localStorage = { getItem: k => (k in store ? store[k] : null) };
    globalThis.fetch = async (url, opt) => {
      calls.push({ url: String(url), opt: opt || {} });
      const ok = body => ({ ok: true, status: 200, json: async () => body });
      if (/appsettings\.json$/.test(url)) return ok({ Api: "https://api.example.nl/" });
      if (/\/settings\/all$/.test(url)) return ok({ id: 1, logo: "iVBORw0KGgo=", color: "#4400FF", before: 120, after: 120, widCheck: true, useQrCode: false,
        showAppointmentTime: true, showDoctorName: true, showRoomName: false, showContactInfo: true, secondsOnScreen: 25,
        messages: [{ locationId: 1, message: "andere", locationName: "Elders" }, { locationId: 800000, message: "Welkom in Kwadijk", locationName: "Kwadijk" }] });
      return { ok: false, status: 404, json: async () => ({}) };
    };
    return SW.readSiteInPage();
  };
  let r = await run();
  assert.ok(r.ok, JSON.stringify(r));
  assert.strictEqual(r.settings.color, "#4400FF"); assert.strictEqual(r.settings.before, 120); assert.strictEqual(r.settings.secondsOnScreen, 25);
  assert.strictEqual(r.settings.showRoomName, false); assert.strictEqual(r.settings.widCheck, true);
  assert.deepStrictEqual(r.location, { id: 800000, name: "Kwadijk" });
  assert.deepStrictEqual(r.welcome, { locationName: "Kwadijk", message: "Welkom in Kwadijk" });
  assert.strictEqual(r.administration, "Praktijk X"); assert.strictEqual(r.licence, "Licentie Y");
  assert.strictEqual(calls.length, 2);
  for (const c of calls) assert.ok(!c.opt.method || c.opt.method === "GET", "alleen GET: " + c.url);
  assert.strictEqual(calls[1].opt.headers.Authorization, "Bearer " + BEARER); assert.strictEqual(calls[1].opt.headers.wrappedtoken, WRAPPED);
  assert.ok(!JSON.stringify(r).includes(BEARER) && !JSON.stringify(r).includes(WRAPPED), "tokens mogen niet in het resultaat");
  assert.strictEqual(r.user, "");   // nep-token zonder JWT-vorm: geen naam
  // JWT met preferred_username: alleen die ene naam komt terug, niet het token of andere claims
  const b64u = o => Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const JWT = "h." + b64u({ preferred_username: "jan.é@praktijk.nl", upn: "x@y.nl", oid: "geheime-claim-123", name: "Jan" }) + ".sig";
  globalThis.atob = globalThis.atob || (s => Buffer.from(s, "base64").toString("binary"));
  r = await run(st => { st.BearerToken = JSON.stringify(JWT); });
  assert.ok(r.ok && r.user === "jan.é@praktijk.nl", r.user);
  assert.ok(!JSON.stringify(r).includes("geheime-claim-123") && !JSON.stringify(r).includes(JWT) && !JSON.stringify(r).includes("Jan\""), "alleen de naam, geen andere claims");
  r = await run(st => { st.BearerToken = JSON.stringify("h." + b64u({ upn: "u@praktijk.nl", email: "e@praktijk.nl" }) + ".s"); }); assert.strictEqual(r.user, "u@praktijk.nl");
  r = await run(st => { st.BearerToken = JSON.stringify("h." + b64u({ preferred_username: "geen adres" }) + ".s"); }); assert.strictEqual(r.user, "");
  r = await run(st => { st.BearerToken = JSON.stringify("h." + b64u({ preferred_username: "a@b.nl" + "x".repeat(250) }) + ".s"); }); assert.strictEqual(r.user, "");
  r = await run(st => { delete st.BearerToken; });
  assert.ok(!r.ok && r.error === "niet-ingelogd" && calls.length === 0);
  r = await run(st => { delete st.WrappedToken; });
  assert.ok(!r.ok && r.error === "geen-licentie" && calls.length === 0 && r.location.name === "Kwadijk");
  delete globalThis.localStorage; delete globalThis.fetch;
});

Promise.all(pending).then(() => console.log(n + " tests geslaagd"), e => { console.error(e); process.exit(1); });
