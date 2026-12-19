"use strict";
/*
 * Gedeeld door de generator (live.js), de Chrome-extensie (bouwscript + service worker) en al wat een
 * generator-config moet omzetten naar de paginaconfig van kiosk/enhancer.js.
 * buildPageCfg spiegelt PageEnhancer.build + Languages.pageData + DeviceCaps.look: houd ze gelijk.
 *
 *   buildPageCfg(c, f)    -> het object dat in enhancer.js __CFG__ vervangt, of null als de site ongewijzigd blijft
 *   buildPageScript(c, f) -> enhancer.js (+ birthday.js) met dat object ingevuld, of "" (originele weergave)
 *   f = { enhancer, birthday, base, brand, fit, theme: {premium, modern, contrast, compact}, talen }
 *       (buildPageCfg heeft alleen base, brand, fit, theme en talen nodig)
 * Werkt als gewoon script (window.akPageCfg / self.akPageCfg), via importScripts en via require().
 */
(function (root) {
  const THEMES = ["premium", "modern", "contrast", "compact"];
  const SITE_KEYS = ["welcome", "qr_button", "manual_button", "checkin_button", "qr_instruction", "qr_loading", "birthday_title",
    "continue_button", "gender_title", "female", "nonbinary", "male", "checked_in_title", "check_contact", "not_found_title",
    "too_late_title", "wid_title", "error_title", "go_to_desk", "next_patient", "back_button"];
  /** Onderdelen van de aanmeldsite die op de tablet verborgen kunnen worden (config-sleutel hideSite). */
  const HIDE_SITE = ["qr", "time", "doctor", "room", "contact"];
  const NL_ONLY = ["female", "nonbinary", "male"];
  const WELCOME = ["Welkom bij praktijk", "Welcome to practice"];
  const LANG_CODE = /^[a-z]{2,3}$/, TEXT_KEY = /^[a-z_]{1,32}$/;

  const str = v => typeof v === "string" ? v : "";
  const bool = (v, d) => typeof v === "boolean" ? v : d;
  function originOf(u) { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.origin : ""; } catch (_) { return ""; } }
  function named(o, keys) {
    const out = {};
    if (o && typeof o === "object" && !Array.isArray(o)) for (const k of Object.keys(o)) {
      if (!keys.includes(k)) continue;
      const v = String(o[k] == null ? "" : o[k]).trim();
      if (v) out[k] = v;
    }
    return out;
  }
  function parseReplacements(text) {
    const out = {};
    for (const line of str(text).split(/\r?\n|\r/)) {
      const i = line.indexOf("=>");
      if (i <= 0) continue;
      const from = line.slice(0, i).trim();
      if (from) out[from] = line.slice(i + 2).trim();
    }
    return out;
  }
  function flagUri(svg, code) {
    const s = svg || '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" rx="2" fill="#475467"/>' +
      '<text x="15" y="14" font-size="10" font-family="sans-serif" font-weight="bold" fill="#fff" text-anchor="middle">' +
      code.toUpperCase() + "</text></svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);
  }
  function pageData(c, cat, nameText, locText) {
    const raw = Array.isArray(c.languages) ? c.languages : [];
    const codes = [...new Set(raw.map(x => String(x).trim().toLowerCase()).filter(x => LANG_CODE.test(x) && x !== "nl" && x !== "en"))].slice(0, 6);
    const own = {};
    if (c.langTexts && typeof c.langTexts === "object") for (const code of Object.keys(c.langTexts)) {
      if (!LANG_CODE.test(code) || !c.langTexts[code] || typeof c.langTexts[code] !== "object") continue;
      const m = {};
      for (const [k, v] of Object.entries(c.langTexts[code])) { const t = typeof v === "string" ? v.trim() : ""; if (TEXT_KEY.test(k) && t) m[k] = t; }
      if (Object.keys(m).length) own[code] = m;
    }
    const extra = cat.extra || {}, aliases = cat.aliases || {};
    return codes.map(code => {
      const b = (cat.languages || {})[code] || null, bt = (b && b.texts) || {}, mine = own[code] || {};
      const text = (key, fallback) => mine[key] != null ? mine[key] : (bt[key] || fallback);
      const exact = {}, patterns = [];
      const put = (nl, v) => { exact[nl] = v; exact[nl.endsWith(".") ? nl.slice(0, -1) : nl + "."] = v; };
      let welcome = "";
      for (const k of SITE_KEYS) {
        const v = text(k, ENGLISH[k]);
        if (k === "welcome") { welcome = v; continue; }
        put(ORIGINAL[k], v);
        for (const a of aliases[k] || []) put(a, v);
      }
      for (const key of Object.keys(extra)) {
        const pair = extra[key]; if (!Array.isArray(pair)) continue;
        const v = text(key, str(pair[1]));
        if (str(pair[0]).includes("{")) patterns.push([str(pair[0]), v]); else put(str(pair[0]), v);
      }
      return {
        code, label: (b && b.label) || code.toUpperCase(), name: (b && b.name) || code.toUpperCase(),
        dir: b && b.dir === "rtl" ? "rtl" : "ltr", flag: flagUri((b && b.flag) || "", code),
        exact, patterns, welcome,
        nameText: mine.name != null ? mine.name : nameText, locText: mine.location != null ? mine.location : locText,
        bd: (b && b.bd) || cat.bdEn || {},
      };
    });
  }
  // Originals per key (nl / en), same table as SiteTexts.kt.
  const ORIGINAL = {}, ENGLISH = {};
  [["welcome", WELCOME[0], WELCOME[1]], ["qr_button", "Ik heb een QR code", "I have a QR code"],
    ["manual_button", "Zonder QR code aanmelden", "Sign in without QR code"], ["checkin_button", "Aanmelden", "Check in"],
    ["qr_instruction", "Houd uw QR-code voor de camera om uzelf aan te melden.", "Hold your QR code in front of the camera to check-in"],
    ["qr_loading", "Video stream aan het laden", "Video stream aan het laden"],
    ["birthday_title", "Selecteer uw geboortedatum", "Select your date of birth"], ["continue_button", "Ga verder", "Continue"],
    ["gender_title", "Wat is uw geslacht?", "What is your gender"], ["female", "vrouw", "vrouw"], ["nonbinary", "non-binair", "non-binair"],
    ["male", "man", "man"], ["checked_in_title", "U bent aangemeld", "You are signed in"],
    ["check_contact", "Controleer alstublieft uw contactgegevens", "Please check your contact details"],
    ["not_found_title", "Afspraak niet gevonden", "Appointment not found"], ["too_late_title", "U bent laat", "You are late"],
    ["wid_title", "Uw inschrijving is nog niet compleet", "Your registration is not yet complete"],
    ["error_title", "Er ging iets mis.", "Something went wrong"], ["go_to_desk", "Meld u zich bij de balie", "Please report to the front desk"],
    ["next_patient", "Volgende patiënt", "Next patient"], ["back_button", "Terug", "Back"]].forEach(([k, nl, en]) => { ORIGINAL[k] = nl; ENGLISH[k] = en; });

  /** De paginaconfig die de app injecteert bij instellingen [c] (generator-config), of null bij de originele weergave. */
  function buildPageCfg(c, f) {
    if (c.original === true) return null;
    const profile = str(c.profile);
    const site = profile === "blazor-aanmelden" || profile === "aanmeldfunctie";
    const enhanced = str(c.style) !== "uit";
    const style = THEMES.includes(c.style) ? c.style : "premium";
    const variant = ["auto", "full", "lite"].includes(c.premiumVariant) ? c.premiumVariant : "auto";
    // DeviceCaps.look: in "auto" a capable tablet gets full Premium; this browser counts as one.
    const lite = style === "premium" && variant === "lite";
    const practice = bool(c.practiceBrand, true), themed = site && enhanced;
    let css = "";
    if (themed) css += f.base + "\n" + f.theme[style] + "\n";
    else if (site && bool(c.fit, true)) css += f.fit + "\n";
    if (themed && !practice) css += f.brand + "\n";
    if (str(c.customCss).trim()) css += str(c.customCss) + "\n";

    const texts = named(c.texts, SITE_KEYS), textsEn = named(c.textsEn, SITE_KEYS.concat(["name", "location"]));
    const exact = {}, prefix = {}, welcomeTexts = {};
    for (const [lang, own, list] of [["en", textsEn, c.replacementsEn], ["nl", texts, c.replacements]]) {
      for (const k of SITE_KEYS) {
        const v = own[k];
        if (v == null || (NL_ONLY.includes(k) && lang === "en")) continue;
        const orig = lang === "en" ? ENGLISH[k] : ORIGINAL[k];
        if (k === "welcome") welcomeTexts[orig] = v;
        else { exact[orig] = v; exact[orig.endsWith(".") ? orig.slice(0, -1) : orig + "."] = v; }
      }
      Object.assign(exact, parseReplacements(list));
    }
    const nameText = str(c.welcomeNameText), locText = str(c.welcomeLocationText);
    const modes = ["show", "hide", "custom"];
    const nameMode = modes.includes(c.welcomeNameMode) ? c.welcomeNameMode : (c.welcomeName === false ? "hide" : "show");
    const locMode = modes.includes(c.welcomeLocationMode) ? c.welcomeLocationMode : "show";

    const deco = { cls: [], vars: {} };
    if (themed) {
      const lay = c.layout && typeof c.layout === "object" ? c.layout : {};
      const n = (v) => Number.isFinite(+v) && +v >= 60 && +v <= 160 ? Math.round(+v) : 100;
      const sizes = [["--ak-tile-s", n(lay.tile)], ["--ak-logo-s", n(lay.logo)], ["--ak-btn-s", n(lay.buttons)]];
      if (sizes.some(s => s[1] !== 100)) { deco.cls.push("ak-lay"); for (const [k, v] of sizes) deco.vars[k] = (v / 100).toFixed(2); }
      const va = ["top", "center", "bottom"].includes(lay.valign) ? lay.valign : "center";
      if (va !== "center") deco.cls.push("ak-va-" + va);
      if (style !== "contrast") {
        const bg = c.background && typeof c.background === "object" ? c.background : {};
        const color = str(bg.color), pattern = str(bg.pattern) || "none";
        if (color === "brand") deco.cls.push("ak-bgc", "ak-bgc-brand");
        else if (/^#[0-9a-f]{6}$/i.test(color)) { deco.cls.push("ak-bgc"); deco.vars["--ak-bg"] = color; }
        if (pattern !== "none" && /^[a-z]+$/.test(pattern)) deco.cls.push("ak-bgp", "ak-bgp-" + pattern);
      }
    }
    const hide = Array.isArray(c.hideGender) ? c.hideGender.filter(x => ["vrouw", "nonbinair", "man"].includes(x)) : [];
    const hideSite = Array.isArray(c.hideSite) ? HIDE_SITE.filter(x => c.hideSite.includes(x)) : [];
    const smart = site && bool(c.birthday, true);
    const cfg = {
      origin: originOf(str(c.url)), site, css,
      exact: site ? exact : {}, prefix: site ? prefix : {},
      welcome: site ? {
        keys: WELCOME, text: welcomeTexts, name: nameMode, nameText, nameTextEn: textsEn.name != null ? textsEn.name : nameText,
        loc: locMode, locText, locTextEn: textsEn.location != null ? textsEn.location : locText,
      } : null,
      langs: site ? pageData(c, f.talen || {}, nameText, locText) : [],
      hideGender: site ? hide : [],
      hideSite: site ? hideSite : [],
      smartBirthday: smart,
      fit: site && bool(c.fit, true),
      brand: themed && practice,
      lite: themed && style === "premium" && lite,
      measure: themed && style === "premium" && !lite && variant === "auto",
      deco,
    };
    return cfg;
  }

  /** The script the app would inject with settings [c], or "" when the app shows the site untouched. */
  function buildPageScript(c, f) {
    const cfg = buildPageCfg(c, f);
    if (cfg === null) return "";
    const birthday = cfg.smartBirthday ? f.birthday : "function birthdayHook() {} function bdRelabel() {}";
    return f.enhancer.split("__CFG__").join(JSON.stringify(cfg).replace(/<\//g, "<\\/"))
      .split("/*__BIRTHDAY__*/").join(birthday);
  }

  const api = { buildPageCfg, buildPageScript, SITE_KEYS, THEMES, HIDE_SITE };
  root.akPageCfg = api;
  if (typeof module === "object" && module && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this);
