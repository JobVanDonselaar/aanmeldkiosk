"use strict";
/*
 * Configuratie van de extensie: standaardwaarden, validatie, import (AK1 / JSON / setup-link) en export,
 * en de PIN (PBKDF2-hash + lockout). Hetzelfde schema en dezelfde regels als de app (KioskConfig.kt).
 *
 * Gewoon script zonder modules: laadt via importScripts (service worker), <script> (pagina's) of
 * require() (node, voor tests). Alles hangt onder de globale naam AK.
 *
 * Opslag (chrome.storage.local):
 *   cfg      het opgeslagen configuratieobject (alleen sleutels die de gebruiker/import heeft gezet)
 *   pinLock  { fails, until }   lockout van de PIN (until = epoch ms)
 * Beleid (chrome.storage.managed, schema.json) wint van lokaal: zie AK.config.load().
 */
(function (root) {
  const AK = root.AK = root.AK || {};
  const VERSION = 1;
  const PREFIX = "AK1:";
  const PIN_ITERATIONS = 20000;
  const MAX_DOC = 512 * 1024;
  const MAX_QR_CHARS = 2300;

  const THEME_STYLES = ["premium", "modern", "contrast", "compact"];
  const PREMIUM_VARIANTS = ["auto", "full", "lite"];
  const WELCOME_MODES = ["show", "hide", "custom"];
  const VALIGNS = ["top", "center", "bottom"];
  const BG_PATTERNS = ["none", "dots", "grid", "stripes", "waves", "shapes", "glow"];
  const GENDERS = ["vrouw", "nonbinair", "man"];
  const HIDE_SITE = ["qr", "time", "doctor", "room", "contact"];
  const SITE_KEYS = ["welcome", "qr_button", "manual_button", "checkin_button", "qr_instruction", "qr_loading", "birthday_title",
    "continue_button", "gender_title", "female", "nonbinary", "male", "checked_in_title", "check_contact", "not_found_title",
    "too_late_title", "wid_title", "error_title", "go_to_desk", "next_patient", "back_button"];
  const LANG_CODE = /^[a-z]{2,3}$/;
  // Standaard geen eigen updatecontrole: de Chrome Web Store werkt de extensie zelf bij. Alleen invullen voor een uitgepakte test-opstelling.
  const UPDATE_URL = "";

  /** Standaardwaarden (de app: KioskPrefs). Elke sleutel van het schema staat hier. */
  const DEFAULTS = Object.freeze({
    v: VERSION, name: "", profile: "blazor-aanmelden", pin: "",
    camera: true, autoUpdate: false, updateUrl: UPDATE_URL, nightly: "03:00",
    idleRefreshMin: 0, wakeReloadMin: 30, reloadAttempts: 1, softCleanAttempts: 2, autoFullWipe: true, escalationMin: 10,
    errorSelector: "", customCss: "", style: "premium", premiumVariant: "auto", fit: true, practiceBrand: true,
    birthday: true, cultureGuard: true, original: false, autoOpen: true,
    welcomeNameMode: "show", welcomeNameText: "", welcomeLocationMode: "show", welcomeLocationText: "",
    hideGender: [], hideSite: [], layout: { tile: 100, logo: 100, buttons: 100, valign: "center" }, background: { color: "", pattern: "none" },
    languages: [], texts: {}, textsEn: {}, replacements: "", replacementsEn: "", langTexts: {},
    configUrl: "", configRefreshMin: 60,
  });

  /** Sleutels uit een import die de extensie negeert (Android-eigen); de import meldt ze. */
  const IGNORED = Object.freeze({
    home: "Als startscherm instellen bestaat niet op Windows",
    lockTask: "Schermvergrendeling regelt Windows (kioskmodus van Chrome)",
    orientation: "De schermstand regelt Windows",
  });

  // ---------------------------------------------------------------- helpers
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const isObj = v => v && typeof v === "object" && !Array.isArray(v);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function b64uToBytes(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "=";
    const bin = atob(s), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesToB64(bytes, url) {
    let bin = ""; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const s = btoa(bin);
    return url ? s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : s;
  }
  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  async function pipe(bytes, stream) {
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  }

  /** http(s)-adres dat de app/extensie mag openen: https overal, http alleen op localhost (test). */
  function isValidUrl(u) {
    if (typeof u !== "string" || /\s/.test(u)) return false;
    try {
      const x = new URL(u);
      if (!x.hostname) return false;
      if (x.protocol === "https:") return true;
      return x.protocol === "http:" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(x.hostname);
    } catch (_) { return false; }
  }
  /**
   * Het adres van de aanmeldfunctie ligt vast: er is geen instelling voor. Een "url" in een import of beleid wordt genegeerd.
   * Alleen voor tests: TEST_OVERRIDE (bouw.ps1 zet dit in de store-zip op false) laat storage.local "testUrl" (alleen localhost) het adres vervangen.
   */
  const SITE_URL = "https://aanmeldfunctie.exquise.nl/";
  const TEST_OVERRIDE = true;
  const isLocalUrl = u => { try { const x = new URL(u); return x.protocol === "http:" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(x.hostname); } catch (_) { return false; } };
  async function siteUrl() {
    if (!TEST_OVERRIDE) return SITE_URL;
    const t = await store.get("testUrl");
    return typeof t === "string" && isLocalUrl(t) ? t : SITE_URL;
  }
  /** Adres van de generator. Alleen voor tests (TEST_OVERRIDE): storage.local "testGen" (alleen localhost). */
  const GENERATOR_URL = "https://jobvandonselaar.github.io/aanmeldkiosk/qr/";
  async function generatorUrl() {
    if (!TEST_OVERRIDE) return GENERATOR_URL;
    const t = await store.get("testGen");
    return typeof t === "string" && isLocalUrl(t) ? t : GENERATOR_URL;
  }
  function originOf(u) { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.origin : ""; } catch (_) { return ""; } }
  /** Een nieuwe PIN is precies 4 cijfers. Bestaande (langere) PIN's blijven werken: de controle gaat via de hash, niet via deze lengte. */
  const isValidPin = p => typeof p === "string" && /^[0-9]{4}$/.test(p);
  const isBgColor = s => s === "" || s === "brand" || /^#[0-9a-fA-F]{6}$/.test(s);
  function normalizeUrl(s) { const t = String(s || "").trim(); return !t || t.includes("://") ? t : "https://" + t; }

  // ---------------------------------------------------------------- encoding (AK1)
  /** Zet tekst om naar een configuratieobject (AK1-tekst, JSON of setup-link met c=); null als het geen config is. */
  async function decode(text) {
    try {
      let t = String(text || "").trim();
      const m = /^[a-z][a-z0-9+.-]*:\/\/setup\/?\?(.*)$/i.exec(t);
      if (m) {
        const scheme = t.slice(0, t.indexOf(":")).toLowerCase();
        if (scheme !== "aanmeldkiosk" && scheme !== "kioskbrowser") return null;
        const c = new URLSearchParams(m[1]).get("c");
        if (!c || !c.trim()) return null;
        t = c.trim();
      }
      if (t.slice(0, PREFIX.length).toUpperCase() === PREFIX) {
        const raw = await pipe(b64uToBytes(t.slice(PREFIX.length)), new DecompressionStream("deflate-raw"));
        if (raw.length > MAX_DOC) return null;
        const o = JSON.parse(new TextDecoder().decode(raw));
        return isObj(o) ? o : null;
      }
      if (t.startsWith("{")) { const o = JSON.parse(t); return isObj(o) ? o : null; }
    } catch (_) { /* geen config */ }
    return null;
  }
  async function encode(json) {
    const raw = new TextEncoder().encode(JSON.stringify(json));
    return PREFIX + bytesToB64(await pipe(raw, new CompressionStream("deflate-raw")), true);
  }
  function looksLikeConfig(text) {
    const t = String(text || "").trim();
    return /^AK1:/i.test(t) || t.startsWith("{") || /^(aanmeldkiosk|kioskbrowser):\/\/setup/i.test(t);
  }

  // ---------------------------------------------------------------- PIN hash
  function isValidPinHash(h) {
    if (typeof h !== "string") return false;
    const p = h.split("$");
    if (p.length !== 4 || p[0] !== "pbkdf2-sha256") return false;
    const it = Number(p[1]);
    if (!Number.isInteger(it) || it < 1000 || it > 1000000) return false;
    try { if (atob(p[2]).length < 8) return false; } catch (_) { return false; }
    return /^[0-9a-f]{64}$/.test(p[3]);
  }
  async function pbkdf2(pin, salt, iterations) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
  }
  /** "pbkdf2-sha256$<iteraties>$<zout base64>$<hash hex>" (zelfde formaat als de app). */
  async function hashPin(pin, iterations = PIN_ITERATIONS) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return "pbkdf2-sha256$" + iterations + "$" + bytesToB64(salt, false) + "$" + hex(await pbkdf2(pin, salt, iterations));
  }
  async function verifyPin(pin, h) {
    if (!pin || !isValidPinHash(h)) return false;
    const p = h.split("$"), salt = Uint8Array.from(atob(p[2]), c => c.charCodeAt(0));
    const actual = hex(await pbkdf2(pin, salt, Number(p[1])));
    let d = 0; for (let i = 0; i < actual.length; i++) d |= actual.charCodeAt(i) ^ p[3].charCodeAt(i);
    return d === 0;
  }

  // ---------------------------------------------------------------- opslag
  // chrome.storage.local, met een geheugenvervanger buiten Chrome (node-tests).
  const mem = {};
  const store = {
    async get(key) {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) return (await chrome.storage.local.get(key))[key];
      return clone(mem[key]);
    },
    async set(key, value) {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) return chrome.storage.local.set({ [key]: value });
      mem[key] = clone(value);
    },
    async managed() {
      try { if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.managed) return (await chrome.storage.managed.get(null)) || {}; } catch (_) { /* geen beleid */ }
      return {};
    },
  };

  /** Standaard + lokaal + beleid (beleid wint). Geeft altijd een volledig object met alle sleutels. */
  async function load() {
    const local = (await store.get("cfg")) || {}, managed = await store.managed();
    // De extensie werkt alleen op de aanmeldfunctie: een "geen" van vóór deze versie (zonder profileSet) telt als de standaard.
    const loc = local.profile === "geen" && !local.profileSet ? Object.assign({}, local, { profile: DEFAULTS.profile }) : local;
    const mm = mapManaged(managed), c = merge(merge(clone(DEFAULTS), loc), mm);
    c.url = await siteUrl();   // vast; een oude "url" in de opslag telt niet
    // Vormgeving pas na instellingen uit de generator, een QR-code, bestand of beleid (die hebben altijd een stijl).
    // Tot dan toont de extensie de aanmeldsite zoals hij is, met alleen het zelfherstel.
    c.lookSet = Object.prototype.hasOwnProperty.call(local, "style") || Object.prototype.hasOwnProperty.call(mm, "style");
    return c;
  }
  /** Alleen wat lokaal is opgeslagen (voor export en vergelijken). */
  async function loadLocal() { return (await store.get("cfg")) || {}; }
  /** Alleen voor 'ongedaan maken': de lokale config in één keer terugzetten. */
  async function saveLocal(o) { await store.set("cfg", o || {}); }
  function merge(base, patch) {
    for (const k of Object.keys(patch || {})) {
      if (isObj(base[k]) && isObj(patch[k]) && (k === "layout" || k === "background")) base[k] = Object.assign({}, base[k], patch[k]);
      else base[k] = clone(patch[k]);
    }
    return base;
  }
  /** Sleutelnamen van storage.managed (schema.json) naar de interne namen; wat gelijk is blijft gelijk. */
  const MANAGED_ALIAS = Object.freeze({ admin_pin: "pin", config_name: "name", site_profile: "profile", config_url: "configUrl", error_selector: "errorSelector" });
  /**
   * Beleid (storage.managed) omzetten naar een patch: elke sleutel apart door validate() (dus dezelfde regels als
   * een import); een ongeldige waarde wordt overgeslagen (de rest van het beleid blijft gelden). Onbekende sleutels
   * en een lege url/pin/profiel (= niet gezet) tellen niet mee. mapManaged geeft alleen de patch, mapManagedDetail ook { rejected:[{key,error}] }.
   */
  function mapManagedDetail(m) {
    const patch = {}, rejected = [];
    for (const k of Object.keys(m || {})) {
      const key = MANAGED_ALIAS[k] || k, val = m[k];
      if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key) || key === "v") continue;
      if (val === null || val === undefined || (val === "" && ["pin", "profile"].includes(key))) continue;
      const r = validate({ v: VERSION, [key]: val }, "beleid");
      if (r.ok && Object.prototype.hasOwnProperty.call(r.patch, key)) patch[key] = r.patch[key];
      else rejected.push({ key: k, error: r.error || "niet toegestaan" });
    }
    return { patch, rejected };
  }
  function mapManaged(m) { return mapManagedDetail(m).patch; }

  // ---------------------------------------------------------------- validatie
  /**
   * Controleert eerst het hele document en past pas dan toe (een foute import verandert niets).
   * Geeft { ok:true, patch, ignored:[{key,reason}] } of { ok:false, error }.
   * source: "qr" | "bestand" | "link" | "generator" | "online" | "beleid".
   */
  function validate(json, source) {
    if (!isObj(json)) return { ok: false, error: "Geen geldige kiosk-instellingen" };
    const v = Number.isInteger(json.v) ? json.v : 0;
    if (v < 1) return { ok: false, error: "Geen geldige kiosk-instellingen (versie ontbreekt)" };
    if (v > VERSION) return { ok: false, error: "Deze instellingen zijn voor een nieuwere versie. Werk de extensie eerst bij." };
    const patch = {}, ignored = [];
    const err = error => ({ ok: false, error });
    const has = k => Object.prototype.hasOwnProperty.call(json, k);
    const optStr = k => has(k) && json[k] !== null && typeof json[k] === "string" ? json[k].trim() : null;

    for (const k of Object.keys(IGNORED)) if (has(k)) ignored.push({ key: k, reason: IGNORED[k] });

    let s;
    if ((s = optStr("profile")) !== null) {
      const p = s.toLowerCase() === "aanmeldfunctie" ? "blazor-aanmelden" : s.toLowerCase();
      if (p !== "blazor-aanmelden" && p !== "geen") return err("Onbekend siteprofiel: " + s);
      patch.profile = p;
    }
    if (has("loginUser")) ignored.push({ key: "loginUser", reason: "De extensie vult geen gebruikersnaam in" });
    if ((s = optStr("pin")) !== null) { if (!isValidPinHash(s)) return err("Ongeldige PIN in de instellingen (alleen als hash toegestaan)"); patch.pin = s; }
    if ((s = optStr("updateUrl")) !== null) {
      if (s && !isValidUrl(s)) return err("Ongeldig update-adres");
      // Het adres van de app (…/version.json) hoort niet bij de extensie: negeren.
      if (/\/version\.json$/.test(s)) ignored.push({ key: "updateUrl", reason: "Dit is het update-adres van de app" }); else patch.updateUrl = s;
    }
    if ((s = optStr("configUrl")) !== null) { if (s && !isValidUrl(s)) return err("Ongeldig adres van het online instellingenbestand (alleen https)"); patch.configUrl = s; }
    if ((s = optStr("nightly")) !== null) {
      if (s && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(s)) return err("Ongeldig tijdstip voor nachtelijk onderhoud");
      patch.nightly = s;
    }
    if ((s = optStr("style")) !== null) { if (s !== "uit" && !THEME_STYLES.includes(s)) return err("Onbekende stijl: " + s); patch.style = s; }
    if ((s = optStr("premiumVariant")) !== null) { if (!PREMIUM_VARIANTS.includes(s)) return err("Onbekende Premium-variant: " + s); patch.premiumVariant = s; }

    // Startscherm: naam en locatie. De oude aan/uit-sleutel welcomeName telt alleen zonder welcomeNameMode.
    if (has("welcomeName") && typeof json.welcomeName !== "boolean") return err("welcomeName moet true of false zijn");
    const nameMode = optStr("welcomeNameMode") !== null ? optStr("welcomeNameMode") : (typeof json.welcomeName === "boolean" ? (json.welcomeName ? "show" : "hide") : null);
    for (const [key, mode] of [["welcomeNameMode", nameMode], ["welcomeLocationMode", optStr("welcomeLocationMode")]]) {
      if (mode === null) continue;
      if (!WELCOME_MODES.includes(mode)) return err(key + " moet show, hide of custom zijn");
      patch[key] = mode;
    }

    if (has("hideGender")) {
      if (!Array.isArray(json.hideGender)) return err("hideGender moet een lijst zijn");
      const set = [...new Set(json.hideGender.map(String))];
      if (!set.every(g => GENDERS.includes(g)) || set.length >= GENDERS.length) return err("Ongeldige geslachtskeuzes");
      patch.hideGender = set;
    }
    if (has("hideSite")) {
      if (!Array.isArray(json.hideSite)) return err("hideSite moet een lijst zijn");
      const set = [...new Set(json.hideSite.map(String))];
      if (!set.every(g => HIDE_SITE.includes(g))) return err("Ongeldige onderdelen in hideSite");
      patch.hideSite = HIDE_SITE.filter(g => set.includes(g));
    }
    if (has("layout")) {
      if (!isObj(json.layout)) return err("layout moet een object zijn");
      const o = json.layout, lay = {};
      for (const key of ["tile", "logo", "buttons"]) {
        if (!(key in o)) continue;
        if (typeof o[key] !== "number" || !Number.isFinite(o[key])) return err("layout." + key + " moet een getal zijn");
        const n = Math.trunc(o[key]);
        if (n < 60 || n > 160) return err("layout." + key + " moet tussen 60 en 160 liggen");
        lay[key] = n;
      }
      if ("valign" in o) { if (!VALIGNS.includes(o.valign)) return err("layout.valign moet top, center of bottom zijn"); lay.valign = o.valign; }
      patch.layout = lay;
    }
    if (has("background")) {
      if (!isObj(json.background)) return err("background moet een object zijn");
      const o = json.background, bg = {};
      if ("color" in o) { if (typeof o.color !== "string" || !isBgColor(o.color)) return err("background.color moet leeg, \"brand\" of #rrggbb zijn"); bg.color = o.color; }
      if ("pattern" in o) { if (!BG_PATTERNS.includes(o.pattern)) return err("Onbekend achtergrondpatroon"); bg.pattern = o.pattern; }
      patch.background = bg;
    }
    for (const k of ["camera", "autoUpdate", "fit", "practiceBrand", "birthday", "cultureGuard", "original", "autoFullWipe", "autoOpen"]) {
      if (!has(k)) continue;
      if (typeof json[k] !== "boolean") return err(k + " moet true of false zijn");
      patch[k] = json[k];
    }
    for (const [k, lo, hi] of [["idleRefreshMin", 0, 1440], ["wakeReloadMin", 0, 1440], ["reloadAttempts", 0, 10], ["softCleanAttempts", 0, 10], ["escalationMin", 1, 1440], ["configRefreshMin", 15, 10080]]) {
      if (!has(k)) continue;
      if (typeof json[k] !== "number" || !Number.isFinite(json[k])) return err(k + " moet een getal zijn");
      const n = Math.trunc(json[k]);
      if (n < lo || n > hi) return err(k + " moet tussen " + lo + " en " + hi + " liggen");
      patch[k] = n;
    }
    for (const k of ["name", "errorSelector", "customCss", "replacements", "replacementsEn", "welcomeNameText", "welcomeLocationText"]) {
      if (!has(k)) continue;
      if (typeof json[k] !== "string") return err(k + " moet tekst zijn");
      if (json[k].length > 100000) return err(k + " is te lang");
      patch[k] = json[k];
    }
    for (const k of ["texts", "textsEn"]) {
      if (!has(k)) continue;
      if (!isObj(json[k])) return err(k + " moet een object zijn");
      const keys = k === "textsEn" ? SITE_KEYS.concat(["name", "location"]) : SITE_KEYS, m = {};
      for (const key of Object.keys(json[k])) { const t = String(json[k][key] == null ? "" : json[k][key]).trim(); if (keys.includes(key) && t) m[key] = t; }
      patch[k] = m;
    }
    if (has("languages")) {
      if (!Array.isArray(json.languages)) return err("languages moet een lijst zijn");
      const raw = json.languages.map(x => String(x).trim().toLowerCase());
      const codes = [...new Set(raw.filter(c => LANG_CODE.test(c) && c !== "nl" && c !== "en"))].slice(0, 6);
      if (codes.length !== raw.length) return err("Ongeldige talenlijst (taalcodes zoals \"de\", geen nl/en, hoogstens 6)");
      patch.languages = codes;
    }
    if (has("langTexts")) {
      if (!isObj(json.langTexts)) return err("langTexts moet een object zijn");
      const m = {};
      for (const code of Object.keys(json.langTexts)) {
        if (!LANG_CODE.test(code) || !isObj(json.langTexts[code])) continue;
        const t = {};
        for (const [k, val] of Object.entries(json.langTexts[code])) { const s2 = typeof val === "string" ? val.trim() : ""; if (/^[a-z_]{1,32}$/.test(k) && s2) t[k] = s2; }
        if (Object.keys(t).length) m[code] = t;
      }
      patch.langTexts = m;
    }
    return { ok: true, patch, ignored };
  }

  /**
   * Past een document toe op de lokale opslag. Alleen sleutels die erin staan veranderen (zoals de app).
   * Geeft { ok, changes:[sleutels], ignored, error }. Zonder PIN-hash in het document en zonder bestaande PIN
   * moet de aanroeper (beheer, welkomstscherm) zelf om een nieuwe PIN vragen: zie needsPin().
   */
  async function apply(json, source) {
    const r = validate(json, source);
    if (!r.ok) return { ok: false, changes: [], ignored: [], error: r.error };
    const cur = await load(), local = await loadLocal(), changes = [];
    for (const k of Object.keys(r.patch)) {
      const next = isObj(cur[k]) && isObj(r.patch[k]) && (k === "layout" || k === "background") ? Object.assign({}, cur[k], r.patch[k]) : r.patch[k];
      if (!same(cur[k], next)) { changes.push(k); local[k] = next; }
    }
    // Eerste stijl (ook als die gelijk is aan de standaard): vanaf nu geldt de vormgeving (zie lookSet in load).
    if (Object.prototype.hasOwnProperty.call(r.patch, "style") && !Object.prototype.hasOwnProperty.call(local, "style")) {
      local.style = r.patch.style;
      if (!changes.includes("style")) changes.push("style");
    }
    if (changes.length) {
      local.v = VERSION;
      if (changes.includes("pin")) delete local.pin4;   // andere herkomst (QR, bestand, app): lengte onbekend, het toetsenblok houdt dan OK
      if (changes.includes("profile")) local.profileSet = true;
      await store.set("cfg", local);
      if (AK.log) await AK.log.add("Instellingen geïmporteerd (" + (source || "?") + "): " + changes.join(", ").slice(0, 300));
    }
    return { ok: true, changes, ignored: r.ignored };
  }
  /** De PIN is hier ingesteld en dus precies 4 cijfers: het toetsenblok controleert dan vanzelf na het vierde cijfer. */
  async function setPin4(on) { const l = await loadLocal(); if (on) l.pin4 = true; else delete l.pin4; await store.set("cfg", l); }
  async function needsPin() { return !isValidPinHash((await load()).pin); }
  /**
   * Moet de aanmeldsite automatisch open staan? Standaard ja. Uitzetten kan alleen met een PIN
   * (zonder PIN zou niemand de PIN-vraag nog kunnen afdwingen): zonder PIN-hash blijft het aan.
   */
  function autoOpenOn(c) { return !c || c.autoOpen !== false || !isValidPinHash(c.pin); }

  /** Huidige instellingen als document voor export (AK1 / .akcfg / QR). De PIN gaat alleen als hash mee. */
  async function exportDoc({ includeTexts = true } = {}) {
    const c = await load(), j = { v: VERSION };
    const keep = ["name", "profile", "pin", "camera", "updateUrl", "nightly", "idleRefreshMin", "wakeReloadMin", "reloadAttempts",
      "softCleanAttempts", "autoFullWipe", "escalationMin", "errorSelector", "customCss", "style", "premiumVariant", "fit", "practiceBrand", "birthday",
      "welcomeNameMode", "welcomeNameText", "welcomeLocationMode", "welcomeLocationText", "cultureGuard", "hideGender", "hideSite", "layout", "background", "languages"];
    for (const k of keep) {
      const empty = c[k] === "" || (Array.isArray(c[k]) && !c[k].length);
      if (!empty || ["profile", "nightly", "updateUrl", "style"].includes(k)) j[k] = clone(c[k]);
    }
    j.nightly = c.nightly || "";
    j.original = c.original;
    j.autoOpen = c.autoOpen !== false;
    if (c.configUrl) { j.configUrl = c.configUrl; j.configRefreshMin = c.configRefreshMin; }
    if (includeTexts) {
      for (const k of ["texts", "textsEn", "langTexts"]) if (Object.keys(c[k] || {}).length) j[k] = clone(c[k]);
      for (const k of ["replacements", "replacementsEn"]) if ((c[k] || "").trim()) j[k] = c[k];
    }
    return j;
  }

  // ---------------------------------------------------------------- PIN-controle met lockout
  const FREE_ATTEMPTS = 5, BASE_LOCK_MS = 60000, MAX_LOCK_MS = 30 * 60000;
  async function lockedSeconds(now = Date.now()) {
    const st = (await store.get("pinLock")) || { fails: 0, until: 0 };
    // Klok teruggezet: het slot duurt hooguit de maximale tijd.
    if (st.until - now > MAX_LOCK_MS) { st.until = now + MAX_LOCK_MS; await store.set("pinLock", st); }
    return st.until > now ? Math.ceil((st.until - now) / 1000) : 0;
  }
  /** Resultaat: { ok:true } | { ok:false, wrong:true, attemptsLeft } | { ok:false, locked:true, seconds }. */
  async function checkPin(entered, now = Date.now()) {
    const locked = await lockedSeconds(now);
    if (locked > 0) return { ok: false, locked: true, seconds: locked };
    const input = String(entered || "").trim(), pinHash = (await load()).pin;
    const ok = input.length > 0 && await verifyPin(input, pinHash);
    const st = (await store.get("pinLock")) || { fails: 0, until: 0 };
    if (ok) { await store.set("pinLock", { fails: 0, until: 0 }); return { ok: true }; }
    st.fails = (st.fails || 0) + 1;
    if (st.fails >= FREE_ATTEMPTS) {
      const ms = Math.min(BASE_LOCK_MS * Math.pow(2, Math.min(st.fails - FREE_ATTEMPTS, 5)), MAX_LOCK_MS);
      st.until = now + ms;
      await store.set("pinLock", st);
      return { ok: false, locked: true, seconds: Math.ceil(ms / 1000) };
    }
    await store.set("pinLock", st);
    return { ok: false, wrong: true, attemptsLeft: FREE_ATTEMPTS - st.fails };
  }
  function pinMessage(r) {
    if (r.ok) return "";
    if (r.locked) return "Te veel onjuiste pogingen. Probeer het over " + (r.seconds < 90 ? r.seconds + " seconden" : Math.ceil(r.seconds / 60) + " minuten") + " opnieuw.";
    return "Onjuiste PIN";
  }

  AK.config = {
    VERSION, PREFIX, MAX_QR_CHARS, DEFAULTS, IGNORED, THEME_STYLES, SITE_KEYS, UPDATE_URL,
    generatorUrl, saveLocal, setPin4, decode, encode, looksLikeConfig, validate, apply, load, autoOpenOn, mapManaged, mapManagedDetail, loadLocal, exportDoc, needsPin,
    isValidUrl, SITE_URL, siteUrl, originOf, normalizeUrl, isValidPin, store,
  };
  AK.pin = { PIN_ITERATIONS, hash: hashPin, verify: verifyPin, isValidHash: isValidPinHash, isValidPin, check: checkPin, lockedSeconds, message: pinMessage };
  if (typeof module === "object" && module && module.exports) module.exports = AK;
})(typeof globalThis !== "undefined" ? globalThis : self);
