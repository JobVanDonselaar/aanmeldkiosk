"use strict";
/*
 * Live view: the real check-in site in a separate window, with exactly the page script and theme
 * the app injects (kiosk/enhancer.js, kiosk/birthday.js, kiosk/theme/*.css: the same files the
 * APK is built from). Flow:
 *  1. "Echt bekijken" opens the site in a popup at the tablet's CSS size; you sign in there.
 *  2. The bookmarklet "★ Kioskweergave" (clicked in that popup) says hello to this page (window.opener).
 *  3. This page answers with the loader (pageLoader below) and the page script built from the
 *     current settings; on every change it sends a new script.
 *  4. The loader covers the site with a same-origin frame of the same site (same sign-in) and
 *     injects the script into every document of that frame; a change reloads the frame.
 * Nothing leaves this browser: the messages go straight from this tab to the popup.
 *
 * buildPageScript mirrors PageEnhancer.build + Languages.pageData + DeviceCaps.look: keep them in step.
 */
(() => {
  const KIOSK = "kiosk/";
  const THEMES = ["premium", "modern", "contrast", "compact"];
  const SITE_KEYS = ["welcome", "qr_button", "manual_button", "checkin_button", "qr_instruction", "qr_loading", "birthday_title",
    "continue_button", "gender_title", "female", "nonbinary", "male", "checked_in_title", "check_contact", "not_found_title",
    "too_late_title", "wid_title", "error_title", "go_to_desk", "next_patient", "back_button"];
  const NL_ONLY = ["female", "nonbinary", "male"];
  const WELCOME = ["Welkom bij praktijk", "Welcome to practice"];
  const LANG_CODE = /^[a-z]{2,3}$/, TEXT_KEY = /^[a-z_]{1,32}$/;

  // ---------------------------------------------------------------- files (same origin as the generator)
  let files = null;
  function loadFiles() {
    if (files) return files;
    const get = (p, json) => fetch(KIOSK + p.replace(/^lang\//, "../lang/"), { cache: "no-cache" })
      .then(r => { if (!r.ok) throw new Error(p + ": " + r.status); return json ? r.json() : r.text(); });
    files = Promise.all([get("enhancer.js"), get("birthday.js"), get("theme/base.css"), get("theme/standard-brand.css"), get("theme/fit.css"),
      ...THEMES.map(t => get(`theme/${t}.css`)), get("lang/talen.json", true)])
      .then(([enhancer, birthday, base, brand, fit, ...rest]) => {
        const talen = rest.pop(), theme = {};
        THEMES.forEach((t, i) => { theme[t] = rest[i]; });
        return { enhancer, birthday, base, brand, fit, theme, talen };
      });
    files.catch(() => { files = null; });
    return files;
  }

  // ---------------------------------------------------------------- settings → page script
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

  /** The script the app would inject with settings [c] (a generator config), or "" when the app shows the site untouched. */
  function buildPageScript(c, f) {
    if (c.original === true) return "";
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
      smartBirthday: smart,
      fit: site && bool(c.fit, true),
      brand: themed && practice,
      lite: themed && style === "premium" && lite,
      measure: themed && style === "premium" && !lite && variant === "auto",
      deco,
    };
    const birthday = smart ? f.birthday : "function birthdayHook() {} function bdRelabel() {}";
    return f.enhancer.split("__CFG__").join(JSON.stringify(cfg).replace(/<\//g, "<\\/"))
      .split("/*__BIRTHDAY__*/").join(birthday);
  }

  // ---------------------------------------------------------------- runs inside the site (sent as text)
  // Must not use anything from this file: it is serialised with toString(). The site is covered by a
  // dark stage with a frame of exactly the tablet's CSS size (scaled down only to fit the window).
  function pageLoader(opener, gen) {
    if (window.__akLive) { window.__akLive.connect(opener, gen); return; }
    var code = null, url = location.href, guard = false, W = 1280, H = 800, stage, box, frame, cap, note, noteT = 0, gone = false;
    var FONT = "font:600 14px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;";
    function toast(msg, ms) {
      note.textContent = msg; note.style.opacity = "1";
      clearTimeout(noteT);
      if (ms) noteT = setTimeout(function () { note.style.opacity = "0"; }, ms);
    }
    function cultureGuard() {
      // Same as the app (MainActivity.cultureGuardJs): a stored English culture breaks the next start.
      if (!guard) return;
      try { var c = localStorage.getItem("BlazorCulture"); if (c && !/^nl/i.test(c)) localStorage.removeItem("BlazorCulture"); } catch (e) {}
    }
    function inject() {
      if (gone || !frame) return;
      var w = frame.contentWindow, d;
      try { d = w.document; if (!d || d.URL === "about:blank" || w.__akLiveDone) return; } catch (e) {
        gone = true;
        stage.remove();
        document.documentElement.style.overflow = "";
        alert("De site vraagt opnieuw om in te loggen. Dat kan niet in de kioskweergave: log hier in en klik daarna weer op de bladwijzer Kioskweergave.");
        return;
      }
      w.__akLiveDone = true;
      try { url = w.location.href; } catch (e) {}
      // Android draws no scrollbars beside the page; a desktop browser would take room for them.
      try {
        var s = d.createElement("style");
        s.textContent = "::-webkit-scrollbar{width:0!important;height:0!important}";
        (function add() { var h = d.head || d.documentElement; if (h) h.appendChild(s); else setTimeout(add, 10); })();
      } catch (e) {}
      if (code) try { w.eval(code); } catch (e) { toast("Het kioskscript gaf een fout: " + (e && e.message), 8000); }
    }
    function layout() {
      if (!box) return;
      var k = Math.min(1, (innerWidth - 40) / W, (innerHeight - 90) / H);
      box.style.width = W + "px"; box.style.height = H + "px";
      box.style.transform = "scale(" + k + ")";
      box.parentNode.style.width = Math.floor(W * k) + "px"; box.parentNode.style.height = Math.floor(H * k) + "px";
      cap.title = k < 1 ? "Verkleind tot " + Math.round(k * 100) + "% om in het venster te passen; de site ziet " + W + " × " + H + "." : "";
    }
    function build() {
      document.documentElement.style.overflow = "hidden";
      stage = document.createElement("div");
      stage.setAttribute("style", "position:fixed;inset:0;z-index:2147483646;background:#1e293b;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px");
      cap = document.createElement("div");
      cap.setAttribute("style", FONT + "color:#cbd5e1");
      var hold = document.createElement("div");
      hold.setAttribute("style", "position:relative;overflow:hidden;border-radius:6px;box-shadow:0 0 0 10px #0f172a,0 18px 50px rgba(0,0,0,.5)");
      box = document.createElement("div");
      box.setAttribute("style", "position:absolute;left:0;top:0;transform-origin:0 0");
      frame = document.createElement("iframe");
      frame.setAttribute("style", "width:100%;height:100%;border:0;display:block;background:#fff");
      frame.setAttribute("title", "Kioskweergave");
      note = document.createElement("div");
      note.setAttribute("style", FONT + "color:#fff;background:rgba(15,23,42,.9);padding:8px 14px;border-radius:10px;min-height:19px;transition:opacity .3s;opacity:0");
      box.appendChild(frame); hold.appendChild(box);
      stage.appendChild(cap); stage.appendChild(hold); stage.appendChild(note);
      document.body.appendChild(stage);
      layout();
      addEventListener("resize", layout);
      cultureGuard();
      frame.src = url;
      setInterval(inject, 15);
    }
    function reload() {
      if (!frame || gone) return;
      cultureGuard();
      try { frame.contentWindow.location.reload(); } catch (e) { frame.src = url; }
    }
    function onMessage(e) {
      if (e.source !== api.opener || e.origin !== api.gen || !e.data || e.data.ak !== "live") return;
      var first = code === null, changed = first || code !== String(e.data.code || "");
      code = String(e.data.code || "");
      guard = !!e.data.cultureGuard;
      W = Math.max(320, +e.data.w || 1280); H = Math.max(320, +e.data.h || 800);
      document.title = "Kioskweergave" + (e.data.label ? " · " + e.data.label : "");
      if (first) build();
      cap.textContent = "Kioskweergave · " + (e.data.device || "") + " · " + W + " × " + H + " CSS px · echte site, zelfde script als de app";
      layout();
      if (first) toast("Kioskweergave staat aan. Wijzigingen in de generator verschijnen hier meteen.", 5000);
      else if (changed) { reload(); toast("Bijgewerkt", 1200); }
    }
    var api = window.__akLive = {
      opener: opener, gen: gen,
      connect: function (o, g) { api.opener = o; api.gen = g; o.postMessage({ ak: "live-ready" }, g); toast("Opnieuw verbonden", 1500); },
    };
    window.addEventListener("message", onMessage);
    opener.postMessage({ ak: "live-ready" }, gen);
  }

  // ---------------------------------------------------------------- generator side
  let win = null, siteOrigin = "", lastSent = null, config = null, timer = 0, ready = false;
  const $ = id => document.getElementById(id);

  function bookmarklet() {
    const gen = JSON.stringify(location.origin);
    return "javascript:(function(){var G=" + gen + ",o=window.opener;" +
      "if(!o||o.closed){alert('Open de site met de knop Echt bekijken in de generator, log in en klik dan op deze bladwijzer.');return}" +
      "function h(e){if(e.source!==o||e.origin!==G||!e.data||e.data.ak!=='live-boot')return;removeEventListener('message',h);(0,eval)('('+e.data.loader+')')(o,G)}" +
      "addEventListener('message',h);o.postMessage({ak:'live-hello'},G)})()";
  }

  const WAIT = "Log in op het nieuwe tabblad en klik daar op de bladwijzer ★ Kioskweergave.";
  function status(msg, kind) {
    const s = $("liveStatus");
    if (!s) return;
    s.hidden = !msg;
    s.textContent = msg || "";
    s.dataset.kind = kind || "";
  }

  async function send(force) {
    if (!win || win.closed || !ready || !config) return;
    let code;
    try { code = buildPageScript(config, await loadFiles()); }
    catch (e) { status("Kon de kioskbestanden niet laden: " + e.message, "err"); return; }
    const site = config.profile === "blazor-aanmelden" || config.profile === "aanmeldfunctie";
    const dev = typeof PV_DEV === "object" && PV_DEV ? PV_DEV.name : "Tablet";
    const portrait = typeof pvOrient === "string" && pvOrient === "portrait";
    const msg = { ak: "live", code, cultureGuard: site && config.cultureGuard !== false, label: config.name || "",
      w: (typeof PV_W === "number" && PV_W) || 1280, h: (typeof PV_H === "number" && PV_H) || 800, device: dev + (portrait ? ", staand" : ", liggend") };
    const key = JSON.stringify(msg);
    if (!force && key === lastSent) return;
    lastSent = key;
    win.postMessage(msg, siteOrigin);
    status("Verbonden: wijzigingen verschijnen meteen in het venster van de site.", "ok");
  }

  window.addEventListener("message", e => {
    if (!win || e.source !== win || !e.data) return;
    if (e.origin !== siteOrigin) {
      if (e.data.ak === "live-hello") status("De bladwijzer werkt alleen op " + siteOrigin + " (het adres bij Aanmeldscherm).", "err");
      return;
    }
    if (e.data.ak === "live-hello") {
      ready = false;
      win.postMessage({ ak: "live-boot", loader: pageLoader.toString() }, siteOrigin);
    } else if (e.data.ak === "live-ready") {
      ready = true;
      lastSent = null;
      send(true);
    }
  });

  function open() {
    const url = config && config.url;
    const origin = originOf(url || "");
    if (!origin) { status("Vul eerst een geldig adres in bij Aanmeldscherm.", "err"); return; }
    if (win && !win.closed && siteOrigin === origin) { win.focus(); if (!ready) status(WAIT, ""); return; }
    siteOrigin = origin; ready = false; lastSent = null;
    // A normal tab, not a popup: a popup window has no bookmarks bar. The loader sizes the frame itself.
    win = window.open(url, "akLive");
    if (!win) { status("Het tabblad werd geblokkeerd. Sta pop-ups toe voor deze pagina en probeer opnieuw.", "err"); return; }
    status(WAIT, "");
    const watch = setInterval(() => { if (!win || win.closed) { clearInterval(watch); ready = false; status("", ""); } }, 1000);
  }

  /** Called by the generator after every change; also keeps the bookmarklet link current. */
  function update(c) {
    config = c || config;
    const bm = $("openLive");
    if (bm && !bm.getAttribute("href")) bm.setAttribute("href", bookmarklet());
    clearTimeout(timer);
    timer = setTimeout(() => send(false), 350);
  }

  window.akLive = { update, open, buildPageScript, loadFiles, bookmarklet };
})();
