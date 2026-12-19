"use strict";
/*
 * editor/config.js: de omzetting tussen de formulierwaarden en het configuratieobject (het object dat in
 * AK1 wordt gecodeerd), zonder DOM, zodat een andere pagina dezelfde configuratie kan lezen en schrijven.
 *
 *   fromValues(values)       -> configuratieobject (sleutelvolgorde = die van de generator, dus dezelfde QR-code)
 *   toValues(config, opts)   -> { values, rest, total }: de ingelezen waarden (alleen wat geldig is) en de
 *                               onbekende sleutels (de "extra JSON")
 *   ownTexts(config)         -> eigen teksten per taal { nl, en, <code>: {...} }; nl en en bevatten ook "name" en "location"
 *   cleanTexts(obj)          -> alleen niet-lege tekstwaarden, getrimd
 *   withDefaults(values)     -> waarden aangevuld met DEFAULTS
 *
 * Waarden (values) heten zoals de velden van de generator: name, url, loginUser, profile, orientation, pin (een
 * al berekende hash of ""), style, premiumVariant, BOOLS (birthday, practiceBrand, ...), nightly, idleRefreshMin,
 * welcomeNameMode, welcomeLocationMode, LT (eigen teksten per taal), languages, hideGender, hideSite, layTile, layLogo,
 * layButtons, layValign, bgMode ("" | "brand" | "custom"), bgColor, bgPattern en extra (object of null).
 * Controles met een foutmelding (https, PIN, JSON) en de PIN-hash blijven bij de aanroeper.
 *
 * Gebruikt door de generator (docs/qr/index.html) en straks door chrome-extensie/pages/bewerk.js.
 * Werkt als gewoon script (window.akEditor.config) en via require().
 */
(function (root) {
  const E = root.akEditor = root.akEditor || {};
  const S = E.screens || (typeof require === "function" ? require("./screens.js") : {});
  const NL_ONLY = S.NL_ONLY, MAX_LANGS = S.MAX_LANGS, LANG_CODE = S.LANG_CODE;

  /** Values the app uses when nothing is set; the form always starts from these and writes them all out. */
  const DEFAULTS = {
    url: "https://aanmeldfunctie.exquise.nl/", profile: "blazor-aanmelden", orientation: "auto",
    style: "premium", premiumVariant: "auto", practiceBrand: true, birthday: true,
    welcomeNameMode: "show", welcomeLocationMode: "show",
    lockTask: true, home: true, camera: true,
    autoUpdate: true, nightly: "03:00", fit: true, cultureGuard: true,
  };
  /** The on/off switches that go into the configuration as they are, in the order they are written out. */
  const BOOLS = ["birthday", "practiceBrand", "lockTask", "home", "camera", "autoUpdate", "fit", "cultureGuard"];
  /** The allowed values of the choice fields. */
  const CHOICES = {
    profile: ["blazor-aanmelden", "geen"],
    orientation: ["auto", "landscape", "portrait"],
    style: ["premium", "modern", "compact", "contrast", "uit"],
    premiumVariant: ["auto", "full", "lite"],
    welcomeNameMode: ["show", "hide", "custom"],
    welcomeLocationMode: ["show", "hide", "custom"],
    bgPattern: ["none", "dots", "grid", "stripes", "waves", "shapes", "glow"],
  };
  const GENDERS = ["vrouw", "nonbinair", "man"];
  const HIDE_SITE = ["qr", "time", "doctor", "room", "contact"];

  function cleanTexts(o) {
    const out = {};
    for (const [k, v] of Object.entries(o || {})) if (typeof v === "string" && v.trim()) out[k] = v.trim();
    return out;
  }
  const plain = v => !!v && typeof v === "object" && !Array.isArray(v);

  /** values -> configuration. No checks: the caller validates (and hashes the PIN) first. */
  function fromValues(v) {
    const c = { v: 1 };
    if (v.name) c.name = v.name;
    c.url = v.url;
    if (v.loginUser) c.loginUser = v.loginUser;
    c.profile = v.profile;
    c.orientation = v.orientation;
    if (v.pin) c.pin = v.pin;
    c.style = v.style;
    c.premiumVariant = v.premiumVariant;
    for (const id of BOOLS) c[id] = !!v[id];
    c.nightly = v.nightly;
    c.idleRefreshMin = v.idleRefreshMin;
    c.welcomeNameMode = v.welcomeNameMode;
    c.welcomeLocationMode = v.welcomeLocationMode;
    // Apps up to v1.2.2 only know the on/off switch for the name.
    c.welcomeName = c.welcomeNameMode !== "hide";
    const LT = v.LT || { nl: {}, en: {} };
    const nl = cleanTexts(LT.nl);
    if (nl.name) c.welcomeNameText = nl.name;
    if (nl.location) c.welcomeLocationText = nl.location;
    delete nl.name; delete nl.location;
    // Always written out, so emptied fields also go back to the standard text on the tablet.
    c.texts = nl;
    c.textsEn = cleanTexts(LT.en);
    for (const k of NL_ONLY) delete c.textsEn[k];
    const langs = v.languages || [];
    c.languages = langs.slice();
    const lt = {};
    for (const code of Object.keys(LT)) if (code !== "nl" && code !== "en") { const m = cleanTexts(LT[code]); if (Object.keys(m).length) lt[code] = m; }
    if (Object.keys(lt).length || langs.length) c.langTexts = lt;
    c.hideGender = (v.hideGender || []).slice();
    // Always written out, so a new code also makes hidden parts visible again on a tablet.
    c.hideSite = HIDE_SITE.filter(k => (v.hideSite || []).includes(k));
    // Always written out, so "Indeling herstellen" and "Zoals de stijl" also reset a tablet.
    c.layout = { tile: +v.layTile, logo: +v.layLogo, buttons: +v.layButtons, valign: v.layValign };
    c.background = { color: v.bgMode === "custom" ? String(v.bgColor).toLowerCase() : v.bgMode, pattern: v.bgPattern };
    if (v.extra) Object.assign(c, v.extra, { v: 1 });
    return c;
  }

  /**
   * configuration -> values: imported values win; keys that are missing or invalid are left out of `values`
   * (the caller starts from the defaults) and the unknown ones end up in `rest`.
   * opts.has(id, value): is this a valid choice for that field (default: CHOICES).
   */
  function toValues(c, opts) {
    const has = (opts && opts.has) || ((id, x) => (CHOICES[id] || []).includes(x));
    const rest = { ...c };
    delete rest.v;
    const take = (k, ok) => { if (k in rest && ok(rest[k])) { const x = rest[k]; delete rest[k]; return x; } return undefined; };
    const isStr = x => typeof x === "string";
    const https = x => isStr(x) && /^https:\/\/[^\s/]+/i.test(x);
    const out = { LT: { nl: {}, en: {} }, languages: [] };

    let x;
    if ((x = take("name", x => isStr(x) && x.length <= 60)) !== undefined) out.name = x;
    if ((x = take("url", https)) !== undefined) out.url = x;
    if ((x = take("loginUser", x => isStr(x) && x.length <= 256 && !/\s/.test(x.trim()))) !== undefined) out.loginUser = x.trim();
    if (rest.profile === "aanmeldfunctie") rest.profile = "blazor-aanmelden"; // old id
    if ("profile" in rest && has("profile", String(rest.profile))) { out.profile = String(rest.profile); delete rest.profile; }
    if ("orientation" in rest && has("orientation", String(rest.orientation))) { out.orientation = String(rest.orientation); delete rest.orientation; }
    if ((x = take("pin", x => isStr(x) && /^pbkdf2-sha256\$\d+\$[A-Za-z0-9+/=]+\$[0-9a-f]{64}$/i.test(x))) !== undefined) out.pin = x;
    for (const id of BOOLS) if ((x = take(id, x => typeof x === "boolean")) !== undefined) out[id] = x;
    if ((x = take("nightly", x => isStr(x) && (x === "" || /^([01]?\d|2[0-3]):[0-5]\d$/.test(x)))) !== undefined) {
      if (x.length === 4) x = "0" + x;
      out.nightly = x;
    }
    if ((x = take("idleRefreshMin", x => Number.isInteger(x) && x >= 0 && x <= 1440)) !== undefined) out.idleRefreshMin = x;
    for (const id of ["style", "premiumVariant", "welcomeNameMode", "welcomeLocationMode"])
      if (id in rest && has(id, String(rest[id]))) { out[id] = String(rest[id]); delete rest[id]; }
    // Legacy name switch: only a fallback for the mode; it is regenerated from the mode.
    if (typeof rest.welcomeName === "boolean") {
      if (!("welcomeNameMode" in c)) out.welcomeNameMode = rest.welcomeName ? "show" : "hide";
      delete rest.welcomeName;
    }
    const plainObj = x => plain(x) && Object.values(x).every(isStr);
    if ((x = take("texts", plainObj)) !== undefined) out.LT.nl = { ...x };
    if ((x = take("textsEn", plainObj)) !== undefined) out.LT.en = { ...x };
    if ((x = take("welcomeNameText", x => isStr(x) && x.length <= 200)) !== undefined) out.LT.nl.name = x;
    if ((x = take("welcomeLocationText", x => isStr(x) && x.length <= 200)) !== undefined) out.LT.nl.location = x;
    if ((x = take("languages", x => Array.isArray(x) && x.every(l => isStr(l) && LANG_CODE.test(l) && l !== "nl" && l !== "en") && new Set(x).size === x.length && x.length <= MAX_LANGS)) !== undefined)
      out.languages = x.slice();
    if ((x = take("langTexts", x => plain(x) && Object.entries(x).every(([k, o]) => LANG_CODE.test(k) && k !== "nl" && k !== "en" && plainObj(o)))) !== undefined)
      for (const [k, o] of Object.entries(x)) out.LT[k] = { ...o };
    if ((x = take("hideGender", x => Array.isArray(x) && x.length < 3 && x.every(g => GENDERS.includes(g)))) !== undefined) out.hideGender = x.slice();
    if ((x = take("hideSite", x => Array.isArray(x) && x.every(g => HIDE_SITE.includes(g)))) !== undefined) out.hideSite = HIDE_SITE.filter(k => x.includes(k));
    const lay = rest.layout;
    if (plain(lay)) {
      const pct = n => Number.isInteger(n) && n >= 60 && n <= 160;
      for (const [k, id] of [["tile", "layTile"], ["logo", "layLogo"], ["buttons", "layButtons"]]) if (pct(lay[k])) out[id] = lay[k];
      if (["top", "center", "bottom"].includes(lay.valign)) out.layValign = lay.valign;
      delete rest.layout;
    }
    const bg = rest.background;
    if (plain(bg)) {
      if (bg.color === "" || bg.color === "brand") out.bgMode = bg.color;
      else if (isStr(bg.color) && /^#[0-9a-f]{6}$/i.test(bg.color)) { out.bgMode = "custom"; out.bgColor = bg.color.toLowerCase(); }
      if (isStr(bg.pattern) && has("bgPattern", bg.pattern)) out.bgPattern = bg.pattern;
      delete rest.background;
    }
    return { values: out, rest, total: Object.keys(c).filter(k => k !== "v").length };
  }

  /** Own texts per language, rebuilt from a configuration (nl/en also get "name" and "location"). */
  function ownTexts(c) {
    c = c || {};
    const LT = { nl: plain(c.texts) ? { ...c.texts } : {}, en: plain(c.textsEn) ? { ...c.textsEn } : {} };
    if (typeof c.welcomeNameText === "string") LT.nl.name = c.welcomeNameText;
    if (typeof c.welcomeLocationText === "string") LT.nl.location = c.welcomeLocationText;
    if (plain(c.langTexts)) for (const [code, o] of Object.entries(c.langTexts)) if (plain(o)) LT[code] = { ...o };
    return LT;
  }

  /** values with the defaults filled in for everything that is missing. */
  function withDefaults(values) {
    return Object.assign({ layTile: 100, layLogo: 100, layButtons: 100, layValign: "center", bgMode: "", bgColor: "#ffffff", bgPattern: "none",
      hideGender: [], hideSite: [], LT: { nl: {}, en: {} }, languages: [], idleRefreshMin: 0, name: "", loginUser: "", pin: "", extra: null }, DEFAULTS, values);
  }

  E.config = { DEFAULTS, BOOLS, CHOICES, fromValues, toValues, ownTexts, cleanTexts, withDefaults };
  if (typeof module === "object" && module && module.exports) module.exports = E.config;
})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this);
