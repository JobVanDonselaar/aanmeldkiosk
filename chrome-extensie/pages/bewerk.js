"use strict";
/*
 * Bewerkmodus van de extensie (pages/bewerk.html?return=<adres>).
 *
 * Toont het aanmeldscherm als nabootsing (gen/editor: screens.js, config.js, mock.js, dezelfde kern als het voorbeeld
 * van de generator) met de thema-CSS uit gen/files.json en gen/site.css, in een iframe (srcdoc), zodat de CSS van de
 * site deze pagina niet raakt. Eerst de PIN (pin.js) als die is ingesteld; een pas uit beheer.html (sessionStorage,
 * alleen deze tab en deze extensie) slaat de PIN over.
 *
 * Bewerken: tik op een tekst (data-ed) om hem te typen in de taal van de gekozen vlag; tik op een knop of regel
 * (data-tog) om hem te tonen of te verbergen. Knoppen op de pagina navigeren niet; schermen wissel je met de balk
 * bovenaan of de pijltjes. Zijpaneel: Stijl, Indeling, Talen, Alle teksten, Beheer.
 *
 * Opslaan: wijzigingenlijst, dan { t:"action", a:"editSave", doc, summary, ret } naar sw.js (valideert met
 * lib/config.js, past toe, logboek, terug naar ret). Annuleren / 3 min zonder aanraking / Terug bij de PIN:
 * { a:"editClose" }. Er wordt pas iets opgeslagen bij Opslaan.
 */
(function () {
  const E = window.akEditor || {}, S = E.screens, C = E.config, M = E.mock;
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const ret = (() => { const r = params.get("return") || ""; return AK.config.isValidUrl(r) ? r : ""; })();
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const clone = v => JSON.parse(JSON.stringify(v));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /** De sleutels die de bewerkmodus beheert; de rest van de configuratie blijft zoals hij is. */
  const KEYS = ["style", "premiumVariant", "practiceBrand", "fit", "birthday", "welcomeNameMode", "welcomeNameText",
    "welcomeLocationMode", "welcomeLocationText", "hideGender", "layout", "background", "languages", "texts", "textsEn", "langTexts"];
  const TOP = 64, DOCK = 84, SHEET_W = 420;
  let IDLE_MS = 3 * 60000, IDLE_COUNT_S = 30;   // 3 minuten zonder aanraking, dan 30 s aftellen
  const PIN_IDLE_MS = 60000;
  const PASS_KEY = "akPinPass";

  let FILES = null, CAT = null, SITE_CSS = "", BASE = null, O = null, W = null;
  let editing = false, screen = "start", lang = "nl", sheet = "", pop = null, hintTimer = 0;
  const pv = { qr: false, contact: true, apT: true, apW: true, apR: true };   // alleen voor de nabootsing

  // ------------------------------------------------------------ verbinding met de service worker
  function send(msg) {
    return new Promise(resolve => {
      try { chrome.runtime.sendMessage(msg, r => { void chrome.runtime.lastError; resolve(r || { ok: false, error: "Geen antwoord van de extensie" }); }); }
      catch (e) { resolve({ ok: false, error: String(e && e.message || e) }); }
    });
  }
  let touchSent = 0;
  function touched() {
    lastTouch = Date.now();
    if (Date.now() - touchSent > 20000) { touchSent = Date.now(); send({ t: "touch" }); }
  }

  // ------------------------------------------------------------ configuratie (werkkopie W, origineel O)
  function pick(cfg) { const o = {}; for (const k of KEYS) o[k] = clone(cfg[k] === undefined ? AK.config.DEFAULTS[k] : cfg[k]); return o; }
  const plain = v => !!v && typeof v === "object" && !Array.isArray(v);
  function trimTexts(o) { const r = {}; for (const [k, v] of Object.entries(plain(o) ? o : {})) if (typeof v === "string" && v.trim()) r[k] = v.trim(); return r; }
  /** Vergelijkbare vorm: teksten getrimd, lege weg. */
  function norm(x) {
    const n = clone(x);
    n.texts = trimTexts(n.texts); n.textsEn = trimTexts(n.textsEn);
    const lt = {};
    for (const [c, o] of Object.entries(plain(n.langTexts) ? n.langTexts : {})) { const t = trimTexts(o); if (Object.keys(t).length) lt[c] = t; }
    n.langTexts = lt;
    n.welcomeNameText = String(n.welcomeNameText || "").trim();
    n.welcomeLocationText = String(n.welcomeLocationText || "").trim();
    n.hideGender = (n.hideGender || []).slice().sort();
    return n;
  }
  /** Eigen tekst per taal; nl name/location staan in welcomeNameText / welcomeLocationText. */
  function getText(code, k) { return ((C.ownTexts(W)[code] || {})[k]) || ""; }
  function setText(code, k, v) {
    v = String(v);
    if (code === "nl" && (k === "name" || k === "location")) { W[k === "name" ? "welcomeNameText" : "welcomeLocationText"] = v.trim() ? v : ""; return; }
    let o;
    if (code === "nl") o = W.texts = Object.assign({}, W.texts);
    else if (code === "en") o = W.textsEn = Object.assign({}, W.textsEn);
    else { W.langTexts = Object.assign({}, W.langTexts); o = W.langTexts[code] = Object.assign({}, W.langTexts[code]); }
    if (v.trim()) o[k] = v; else delete o[k];
    if (code !== "nl" && code !== "en" && !Object.keys(o).length) delete W.langTexts[code];
  }
  const modeKey = k => k === "name" ? "welcomeNameMode" : k === "location" ? "welcomeLocationMode" : "";

  // ------------------------------------------------------------ namen voor de wijzigingenlijst
  const STYLE_NAMES = { premium: "Premium", modern: "Modern", contrast: "Hoog contrast", compact: "Compact", uit: "Uit (originele pagina)" };
  const VARIANT_NAMES = { auto: "Automatisch", full: "Volledig", lite: "Licht" };
  const PATTERNS = [["none", "Geen"], ["dots", "Stippen"], ["grid", "Raster"], ["stripes", "Strepen"], ["waves", "Golven"], ["shapes", "Vormen"], ["glow", "Gloed"]];
  const VALIGN = [["top", "Boven"], ["center", "Midden"], ["bottom", "Onder"]];
  const MODE_NAMES = { show: "uit de aanmeldsite", hide: "verborgen", custom: "eigen tekst" };
  const GENDER_NAMES = { vrouw: "Vrouw", nonbinair: "Non-binair", man: "Man" };
  const KEY_NAMES = {
    style: "Stijl", premiumVariant: "Premium-variant", practiceBrand: "Huisstijl van de praktijk", fit: "Passend maken",
    birthday: "Makkelijke datuminvoer", welcomeNameMode: "Administratie", welcomeLocationMode: "Locatie",
    hideGender: "Knoppen geslacht", layout: "Indeling", background: "Achtergrond", languages: "Talen",
  };
  const onOff = b => b ? "aan" : "uit";
  function describe(k, v) {
    switch (k) {
      case "style": return STYLE_NAMES[v] || v;
      case "premiumVariant": return VARIANT_NAMES[v] || v;
      case "welcomeNameMode": case "welcomeLocationMode": return MODE_NAMES[v] || v;
      case "hideGender": return v.length ? "verborgen: " + v.map(g => GENDER_NAMES[g] || g).join(", ") : "alle knoppen zichtbaar";
      case "layout": return `kaart ${v.tile}%, logo ${v.logo}%, knoppen ${v.buttons}%, ${(VALIGN.find(x => x[0] === v.valign) || [, v.valign])[1].toLowerCase()}`;
      case "background": {
        const c = v.color === "" ? "zoals de stijl" : v.color === "brand" ? "praktijkkleur" : v.color;
        return c + ", patroon " + ((PATTERNS.find(x => x[0] === v.pattern) || [, v.pattern])[1]).toLowerCase();
      }
      case "languages": return "NL, EN" + (v.length ? ", " + v.map(c => M.langLabel(c, CAT)).join(", ") : "");
      default: return typeof v === "boolean" ? onOff(v) : String(v);
    }
  }
  function textTitle(k) {
    return S.ED_TITLES[k] || M.nlOriginal(k, CAT).replace(/\{0\}/g, "‹tijd›").replace(/\{1\}/g, "‹behandelaar›").replace(/\{2\}/g, "‹kamer›");
  }
  const short = s => (s.length > 60 ? s.slice(0, 57) + "…" : s);
  /** Alle wijzigingen als [label, waarde]; teksten per taal apart. */
  function diffs() {
    const a = norm(O), b = norm(W), out = [];
    for (const k of Object.keys(KEY_NAMES)) if (!same(a[k], b[k])) out.push([KEY_NAMES[k], describe(k, b[k])]);
    const LA = C.ownTexts(a), LB = C.ownTexts(b);
    for (const code of new Set([...Object.keys(LA), ...Object.keys(LB)])) {
      const x = LA[code] || {}, y = LB[code] || {};
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
        if ((x[k] || "") === (y[k] || "")) continue;
        out.push(["Tekst " + M.langLabel(code, CAT) + " · " + textTitle(k), y[k] ? "“" + short(y[k]) + "”" : "standaardtekst"]);
      }
    }
    return out;
  }
  /** Het document voor opslaan: alleen de gewijzigde sleutels. */
  function saveDoc() {
    const a = norm(O), b = norm(W), doc = { v: AK.config.VERSION };
    for (const k of KEYS) if (!same(a[k], b[k])) doc[k] = b[k];
    return doc;
  }
  function countChanges() {
    const n = diffs().length;
    $("nChg").textContent = String(n);
    $("nChg").classList.toggle("nul", !n);
    return n;
  }

  // ------------------------------------------------------------ de nabootsing (iframe)
  const ED_CSS = `
html.ak-edit [data-ed]{cursor:text;position:relative;border-radius:8px;outline:2px dashed rgba(124,58,237,.55);outline-offset:5px}
html.ak-edit [data-tog]{cursor:pointer;position:relative;border-radius:14px;outline:2px dashed rgba(124,58,237,.35);outline-offset:9px}
html.ak-edit .ak-own{text-decoration:underline dotted rgba(124,58,237,.85);text-decoration-thickness:2px;text-underline-offset:6px}
html.ak-edit .ak-sel{outline:3px solid #7c3aed!important;background-color:rgba(124,58,237,.08)}
html.ak-edit .ak-hidden>*{opacity:.3;filter:grayscale(1)}
html.ak-edit .ak-hidden::after{content:"Verborgen";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-6deg);padding:5px 14px;border-radius:8px;background:#334155;color:#fff;font:600 18px/1.3 "Segoe UI",system-ui,sans-serif;letter-spacing:.02em;white-space:nowrap;z-index:6;pointer-events:none;text-transform:none}
html.ak-edit [data-sim]{cursor:default}
html.ak-edit [data-sim=lang]{cursor:pointer}
.ak-nobrand #app img[alt=logo]{display:none}
.ak-ghost{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:20rem;height:180px;border:3px dashed rgba(124,58,237,.55);border-radius:18px;background:rgba(255,255,255,.55);color:#7c3aed;font:600 22px/1.3 "Segoe UI",system-ui,sans-serif;margin-left:3rem}
.ak-ghost b{font-size:44px;line-height:1}
`;
  const frame = $("pv");
  function frameDoc() { const d = frame.contentDocument; return d && d.getElementById("app") ? d : null; }
  function setupFrame() {
    return new Promise(resolve => {
      frame.addEventListener("load", () => {
        const d = frame.contentDocument;
        d.getElementById("site").textContent = SITE_CSS;
        d.getElementById("ed").textContent = ED_CSS;
        d.addEventListener("click", onFrameClick, true);
        d.addEventListener("pointerdown", onFramePointer, true);
        d.addEventListener("submit", e => e.preventDefault(), true);
        d.addEventListener("keydown", e => { touched(); if (e.key === "Escape") closePop(); });
        resolve();
      }, { once: true });
      frame.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><style id="site"></style><style id="t1"></style><style id="t2"></style><style id="ed"></style></head><body><div id="app"></div></body></html>';
    });
  }
  /** Wat de nabootsing toont: de werkkopie; in de bewerkmodus ook wat verborgen is (dat wordt grijs gemarkeerd). */
  function displayConfig() {
    const c = Object.assign({}, BASE, W, { profile: "blazor-aanmelden" });
    if (editing) {
      if (c.welcomeNameMode === "hide") c.welcomeNameMode = "show";
      if (c.welcomeLocationMode === "hide") c.welcomeLocationMode = "show";
      c.hideGender = [];
    }
    return c;
  }
  function setCss(d, id, text) { const s = d.getElementById(id); if (s.textContent !== text) s.textContent = text; }
  /** Zelfde klassen en variabelen als het paginascript (zoals pvDeco in de generator). */
  function deco(d, themed) {
    const h = d.documentElement;
    for (const c of [...h.classList]) if (/^ak-(lay|va-|bgc|bgp|card-logo)/.test(c)) h.classList.remove(c);
    for (const v of ["--ak-tile-s", "--ak-logo-s", "--ak-btn-s", "--ak-bg", "--ak-logo"]) h.style.removeProperty(v);
    if (!themed) return;
    if (W.practiceBrand) { h.classList.add("ak-card-logo"); h.style.setProperty("--ak-logo", `url("${S.LOGO_DEFAULT}")`); }
    const L = W.layout || {}, sizes = [["--ak-tile-s", L.tile], ["--ak-logo-s", L.logo], ["--ak-btn-s", L.buttons]];
    if (sizes.some(([, n]) => (n || 100) !== 100)) { h.classList.add("ak-lay"); for (const [k, n] of sizes) h.style.setProperty(k, ((n || 100) / 100).toFixed(2)); }
    if (L.valign && L.valign !== "center") h.classList.add("ak-va-" + L.valign);
    if (W.style !== "contrast") {
      const bg = W.background || {};
      if (bg.color === "brand") h.classList.add("ak-bgc", "ak-bgc-brand");
      else if (bg.color) { h.classList.add("ak-bgc"); h.style.setProperty("--ak-bg", bg.color); }
      if (bg.pattern && bg.pattern !== "none") h.classList.add("ak-bgp", "ak-bgp-" + bg.pattern);
    }
  }
  /** Passend maken: #app verkleinen tot alles in de schermhoogte past (zoals de app en de generator). */
  function fitZoom(d) {
    const app = d.getElementById("app");
    app.style.zoom = "";
    if (!W.fit) return;
    const H = d.defaultView.innerHeight;
    for (let i = 0; i < 4; i++) {
      let bottom = 0;
      for (const e of app.querySelectorAll("*")) { const r = e.getBoundingClientRect(); if (r.height && r.bottom > bottom) bottom = r.bottom; }
      const z = parseFloat(app.style.zoom || "1");
      if (bottom <= H - 8) return;
      const nz = Math.max(.5, Math.floor(z * (H - 8) / bottom * 100) / 100);
      if (nz >= z) return;
      app.style.zoom = String(nz);
    }
  }
  function bdPlaceholders(d) {
    const ak = d.getElementById("ak-bd"); if (!ak) return;
    const L = CAT && CAT.languages && CAT.languages[lang];
    const ph = lang === "nl" ? ["dd", "mm", "jj"] : (L && L.bd && L.bd.ph) || (CAT && CAT.bdEn && CAT.bdEn.ph) || ["dd", "mm", "yy"];
    ak.querySelectorAll("input").forEach((c, i) => { c.placeholder = ph[i] || ""; });
  }
  /** Bewerkbare onderdelen markeren (data-tog) en verborgen onderdelen grijs maken. */
  function markParts(d) {
    const app = d.getElementById("app");
    const tog = (el, id, hidden) => { if (!el) return; el.dataset.tog = id; el.classList.toggle("ak-hidden", !!hidden); };
    if (screen === "start") {
      tog(app.querySelector("[data-hl=name]"), "name", W.welcomeNameMode === "hide");
      const loc = app.querySelector("[data-hl=loc]");
      if (loc) { loc.style.display = ""; const off = loc.querySelector(".ak-off"); if (off) off.classList.remove("ak-off"); }
      tog(loc, "location", W.welcomeLocationMode === "hide");
      const qr = app.querySelector("[data-test-id=button-qr]");
      if (qr) tog(qr, "qr", false);
      else {
        const manual = app.querySelector("[data-test-id=button-manual]");
        if (manual) {
          const g = d.createElement("button"); g.type = "button"; g.className = "ak-ghost"; g.dataset.tog = "qr";
          g.innerHTML = "<b>+</b><span>QR-knop (voorbeeld)</span>";
          manual.insertAdjacentElement("afterend", g);
        }
      }
    }
    if (screen === "gender") for (const li of app.querySelectorAll("[data-ak-gender]")) tog(li, li.dataset.akGender, (W.hideGender || []).includes(li.dataset.akGender));
    if (screen === "birthday") tog(app.querySelector("#ak-bd") || app.querySelector("#day") && app.querySelector("#day").closest(".grid"), "easyDate", false);
  }
  function renderFrame() {
    const d = frameDoc(); if (!d) return;
    const on = W.style !== "uit", fitOnly = !on && W.fit;
    setCss(d, "t1", on ? FILES.base : fitOnly ? FILES.fit : "");
    setCss(d, "t2", on ? (FILES.theme[W.style] || "") : "");
    const h = d.documentElement;
    h.classList.toggle("ak-lite", on && W.style === "premium" && W.premiumVariant === "lite");
    h.classList.toggle("ak-edit", editing);
    h.classList.toggle("ak-nobrand", on && !W.practiceBrand);
    deco(d, on);
    d.getElementById("app").innerHTML = M.screenHtml(displayConfig(), { screen, lang, cat: CAT, logo: S.LOGO_DEFAULT, preview: pv });
    if (screen === "birthday") bdPlaceholders(d);
    if (editing) markParts(d);
    fitZoom(d);
    if (pop) markSel();
  }
  /** De iframe heeft de maat van het echte scherm en wordt verkleind tussen de balken (en naast het zijpaneel). */
  function layout() {
    const vw = innerWidth, vh = innerHeight;
    frame.style.width = vw + "px"; frame.style.height = vh + "px";
    let k = 1, x = 0, y = 0;
    if (editing) {
      const right = sheet ? SHEET_W : 0, pad = 16, aw = vw - right - 2 * pad, ah = vh - TOP - DOCK - 2 * pad;
      k = Math.min(aw / vw, ah / vh);
      x = pad + (aw - vw * k) / 2; y = TOP + pad + (ah - vh * k) / 2;
    }
    frame.style.transform = `translate(${x}px,${y}px) scale(${k})`;
    if (pop) placePop();
  }

  // ------------------------------------------------------------ bewerken in de nabootsing
  function hint(msg, warn) {
    const h = $("hint");
    h.textContent = msg || defaultHint();
    h.parentNode.classList.toggle("warn", !!warn);
    clearTimeout(hintTimer);
    if (msg) hintTimer = setTimeout(() => hint(""), 5000);
  }
  function defaultHint() {
    return BASE && BASE.profile === "geen"
      ? "Let op: het siteprofiel staat op Geen; de aanpassingen werken pas met het profiel Aanmeldfunctie (Beheer › Start)."
      : "Tik op een tekst om hem te typen, of op een knop of regel om hem te tonen of te verbergen.";
  }
  function langUi() {
    const n = $("langNow"); n.textContent = "";
    const img = document.createElement("img"); img.src = M.langFlag(lang, CAT); img.alt = "";
    n.appendChild(img); n.appendChild(document.createTextNode("Teksten in het " + M.langName(lang, CAT)));
  }
  function onFramePointer(e) {
    touched();
    // Een uitgeschakelde knop (Ga verder) krijgt geen klik: de tekst dan bij pointerdown openen.
    const ed = editing && e.target.closest && e.target.closest("[data-ed]");
    if (ed && ed.closest("button:disabled")) { e.preventDefault(); openPop({ text: ed.dataset.ed }); }
  }
  function onFrameClick(e) {
    const t = e.target.nodeType === 1 ? e.target : e.target.parentElement;
    if (!t) return;
    const sim = t.closest("[data-sim]");
    if (sim && sim.dataset.sim === "lang") {   // vlag: taal van het voorbeeld en van de teksten
      e.preventDefault(); e.stopImmediatePropagation();
      if (sim.dataset.lang !== lang) { lang = sim.dataset.lang; closePop(); renderFrame(); langUi(); if (sheet === "teksten") renderSheet(); }
      return;
    }
    if (!editing) { e.preventDefault(); return; }
    e.preventDefault(); e.stopImmediatePropagation();
    if (t.closest("[data-ak-fixed]")) { closePop(); hint(S.FIXED_MSG, true); return; }
    const ed = t.closest("[data-ed]"), tg = t.closest("[data-tog]");
    if (ed) { openPop({ text: ed.dataset.ed, tog: tg && tg.dataset.tog }); return; }
    if (tg) { openPop({ tog: tg.dataset.tog }); return; }
    if (pop) { closePop(); return; }
    if (sim && S.ED_NAV.includes(sim.dataset.sim)) hint("Knoppen gaan hier niet naar een ander scherm: kies het scherm bovenaan of met de pijltjes.", true);
  }

  // ------------------------------------------------------------ popover
  /** Aan/uit-onderdelen: titel, uitleg, en of het nu zichtbaar is. */
  const TOGS = {
    name: { title: "Administratie", note: "De naam van de praktijk onder de welkomsttekst." },
    location: { title: "Locatie", note: "De naam van de locatie, uit de aanmeldsite." },
    nonbinair: { title: "Knop Non-binair", note: "Een verborgen knop ziet de patiënt niet." },
    vrouw: { title: "Knop Vrouw", note: "Blijft altijd zichtbaar: de aanmeldsite vraagt dit." },
    man: { title: "Knop Man", note: "Blijft altijd zichtbaar: de aanmeldsite vraagt dit." },
    qr: { title: "Knop QR-code", note: "Alleen voor het voorbeeld: de knop verschijnt als QR-aanmelding in de instellingen van de aanmeldsite aanstaat." },
    easyDate: { title: "Makkelijke datuminvoer", note: "Eén invoer voor dag, maand en jaar, met controle op de datum." },
  };
  function togState(id) {
    if (id === "qr") return pv.qr;
    if (id === "easyDate") return !!W.birthday;
    if (GENDER_NAMES[id]) return !(W.hideGender || []).includes(id);
    return null;
  }
  function setTog(id, on) {
    if (id === "qr") pv.qr = on;
    else if (id === "easyDate") W.birthday = on;
    else if (GENDER_NAMES[id]) {
      const set = new Set(W.hideGender || []);
      if (on) set.delete(id); else set.add(id);
      if (set.size >= 3) return;
      W.hideGender = Object.keys(GENDER_NAMES).filter(g => set.has(g));
    }
    changed();
  }
  function openPop(o) {
    if (pop && pop.text === o.text && pop.tog === o.tog && pop.lang === lang) return;
    pop = { text: o.text || "", tog: o.tog || "", lang };
    const box = $("pop"); box.textContent = "";
    const k = pop.text, mk = modeKey(k || pop.tog);
    const h4 = document.createElement("h4");
    if (k) { const img = document.createElement("img"); img.src = M.langFlag(lang, CAT); img.alt = ""; h4.appendChild(img); }
    h4.appendChild(document.createTextNode(k ? textTitle(k) : TOGS[pop.tog] ? TOGS[pop.tog].title : pop.tog));
    box.appendChild(h4);
    const p = document.createElement("p"); box.appendChild(p);
    if (mk) {   // Administratie / Locatie: tonen, weglaten of eigen tekst
      p.textContent = (TOGS[k || pop.tog] || {}).note || "";
      const seg = document.createElement("div"); seg.className = "seg";
      for (const [v, l] of [["show", "Tonen"], ["hide", "Weglaten"], ["custom", "Eigen tekst"]]) {
        const b = document.createElement("button"); b.type = "button"; b.dataset.mode = v; b.textContent = l;
        b.setAttribute("aria-pressed", String(W[mk] === v)); seg.appendChild(b);
      }
      box.appendChild(seg);
      pop.key = k || pop.tog; pop.text = pop.key;
    } else if (k) {
      p.textContent = "Typ de tekst; leeg = standaardtekst. Geldt voor het " + M.langName(lang, CAT) + ".";
    } else {
      p.textContent = (TOGS[pop.tog] || {}).note || "";
    }
    if (pop.text) {
      const ta = document.createElement("textarea"); ta.id = "popTx"; ta.maxLength = 300; ta.rows = 2; ta.dir = M.isExtra(lang) ? "auto" : "";
      ta.value = getText(lang, pop.text);
      ta.placeholder = defaultText(pop.text);
      box.appendChild(ta);
    }
    const st = pop.tog && !mk ? togState(pop.tog) : null;
    if (st !== null) {
      const row = document.createElement("div"); row.className = "row";
      const l = document.createElement("span"); l.textContent = "Tonen aan de patiënt";
      const sw = document.createElement("button"); sw.type = "button"; sw.className = "sw"; sw.id = "popSw"; sw.setAttribute("aria-pressed", String(st));
      sw.setAttribute("aria-label", "Tonen aan de patiënt");
      if ((pop.tog === "vrouw" || pop.tog === "man") && st) sw.disabled = true;
      row.appendChild(l); row.appendChild(sw); box.appendChild(row);
    }
    const acts = document.createElement("div"); acts.className = "acts";
    if (pop.text) { const r = document.createElement("button"); r.type = "button"; r.dataset.reset = "1"; r.textContent = "Standaardtekst"; acts.appendChild(r); }
    const ok = document.createElement("button"); ok.type = "button"; ok.className = "p"; ok.dataset.close = "1"; ok.textContent = "Klaar"; acts.appendChild(ok);
    box.appendChild(acts);
    box.hidden = false;
    syncPop();
    markSel();
    const ta = $("popTx");
    if (ta && !ta.hidden) { ta.focus(); ta.select(); }
  }
  function defaultText(k) {
    if (k === "name" || k === "location") {
      const nl = lang !== "nl" ? getText("nl", k).trim() : "";
      return nl || (k === "name" ? "Bijv. Huisartsenpraktijk De Linde" : "Bijv. Locatie Centrum");
    }
    return M.langDefault(lang, k, "", CAT);
  }
  function syncPop() {
    if (!pop) return;
    const mk = modeKey(pop.text), ta = $("popTx");
    if (mk && ta) {
      const custom = W[mk] === "custom";
      ta.hidden = !custom;
      const r = $("pop").querySelector("[data-reset]"); if (r) r.hidden = !custom;
      $("pop").querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-pressed", String(W[mk] === b.dataset.mode)));
    }
  }
  function markSel() {
    const d = frameDoc(); if (!d) return;
    d.querySelectorAll(".ak-sel").forEach(x => x.classList.remove("ak-sel"));
    const el = selEl(d);
    if (el) el.classList.add("ak-sel");
    placePop();
  }
  function selEl(d) {
    if (!pop) return null;
    if (pop.tog && !modeKey(pop.text)) { const t = d.querySelector(`[data-tog="${pop.tog}"]`); if (t && !pop.text) return t; }
    if (modeKey(pop.text)) return d.querySelector(`[data-tog="${pop.text}"]`) || d.querySelector(`[data-ed="${pop.text}"]`);
    return d.querySelector(`[data-ed="${pop.text}"]`) || (pop.tog && d.querySelector(`[data-tog="${pop.tog}"]`));
  }
  function placePop() {
    const box = $("pop"), d = frameDoc();
    if (!pop || box.hidden || !d) return;
    const el = selEl(d);
    const fr = frame.getBoundingClientRect(), k = fr.width / innerWidth;
    const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2 - 100, right: innerWidth / 2 + 100, top: innerHeight / 2, bottom: innerHeight / 2 };
    const x0 = fr.left + r.left * k, x1 = fr.left + r.right * k, y0 = fr.top + r.top * k, y1 = fr.top + r.bottom * k;
    const pw = box.offsetWidth, ph = box.offsetHeight, gap = 16, maxR = innerWidth - (sheet ? SHEET_W : 0) - 12;
    const left = Math.max(12, Math.min(maxR - pw, (x0 + x1) / 2 - pw / 2));
    let top = y1 + gap, up = false;
    if (top + ph > innerHeight - DOCK - 8) { top = Math.max(TOP + 8, y0 - gap - ph); up = true; }
    box.style.left = left + "px"; box.style.top = top + "px";
    box.classList.toggle("up", up);
    box.style.setProperty("--ax", Math.max(16, Math.min(pw - 30, (x0 + x1) / 2 - left - 7)) + "px");
  }
  function closePop() {
    if (!pop) return;
    pop = null; $("pop").hidden = true;
    const d = frameDoc(); if (d) d.querySelectorAll(".ak-sel").forEach(x => x.classList.remove("ak-sel"));
  }
  $("pop").addEventListener("input", e => {
    if (e.target.id !== "popTx" || !pop) return;
    setText(lang, pop.text, e.target.value);
    changed(true);
  });
  $("pop").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); closePop(); } if (e.key === "Escape") closePop(); });
  $("pop").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b || !pop) return;
    if (b.dataset.close) return closePop();
    if (b.dataset.reset) { setText(lang, pop.text, ""); $("popTx").value = ""; changed(true); $("popTx").focus(); return; }
    if (b.id === "popSw") { const on = b.getAttribute("aria-pressed") !== "true"; setTog(pop.tog, on); b.setAttribute("aria-pressed", String(togState(pop.tog))); return; }
    if (b.dataset.mode) {
      W[modeKey(pop.text)] = b.dataset.mode; syncPop(); changed(true);
      if (b.dataset.mode === "custom") { const ta = $("popTx"); ta.focus(); }
    }
  });

  // ------------------------------------------------------------ zijpaneel
  const STYLES = [["premium", "linear-gradient(135deg,#eaf2fa,#eef7f1)"], ["modern", "linear-gradient(#f3f5f8 60%,#0b6fae 60%)"],
    ["contrast", "linear-gradient(#000 60%,#ffd400 60%)"], ["compact", "linear-gradient(135deg,#eaf2fa,#f3f7fb)"], ["uit", "#fff"]];
  const segHtml = (k, list, cur) => `<div class="seg" data-seg="${k}">` + list.map(([v, l]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${cur === v}">${esc(l)}</button>`).join("") + "</div>";
  const swRow = (k, label, on, note) => `<div class="row"><span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ""}</span><button type="button" class="sw" data-sw="${k}" aria-pressed="${!!on}" aria-label="${esc(label)}"></button></div>`;
  const langChips = () => `<div class="chips">` + ["nl", "en", ...(W.languages || [])].map(c =>
    `<button type="button" data-lang="${c}" aria-pressed="${c === lang}"><img src="${M.langFlag(c, CAT)}" alt="">${esc(M.langLabel(c, CAT))}</button>`).join("") + "</div>";
  function renderSheet() {
    const sh = $("sheet");
    let h = "";
    if (sheet === "stijl") {
      const bg = W.background || {}, mode = bg.color === "" || bg.color == null ? "" : bg.color === "brand" ? "brand" : "custom";
      h = `<h2>Stijl</h2><p class="sub">Geldt voor alle schermen.</p><div class="cards" data-cards="style">` +
        STYLES.map(([k, g]) => `<button type="button" data-v="${k}" aria-pressed="${W.style === k}"><i style="background:${g}"></i>${esc(STYLE_NAMES[k])}</button>`).join("") + "</div>";
      if (W.style === "premium") h += `<h3>Premium-variant</h3>` + segHtml("premiumVariant", Object.entries(VARIANT_NAMES), W.premiumVariant);
      if (W.style !== "uit") {
        h += swRow("practiceBrand", "Huisstijl van de praktijk", W.practiceBrand, "Logo en kleur van de praktijk op de kaart");
        if (W.style !== "contrast") {
          h += `<h3>Achtergrond</h3>` + segHtml("bgMode", [["", "Zoals de stijl"], ["brand", "Praktijkkleur"], ["custom", "Eigen kleur"]], mode);
          if (mode === "custom") h += `<div class="row"><span>Kleur</span><input type="color" id="bgColor" value="${esc(/^#[0-9a-f]{6}$/i.test(bg.color) ? bg.color : "#ffffff")}"></div>`;
          h += `<h3>Patroon</h3>` + segHtml("bgPattern", PATTERNS, bg.pattern || "none");
        } else h += `<p class="note">Bij Hoog contrast blijft de achtergrond zwart.</p>`;
      }
    } else if (sheet === "indeling") {
      const L = W.layout || {};
      h = `<h2>Indeling</h2><p class="sub">Grootte en plaats van de kaart, het logo en de knoppen.</p>` +
        [["tile", "Kaart"], ["logo", "Logo"], ["buttons", "Knoppen"]].map(([k, l]) =>
          `<div class="sl"><label for="sl-${k}">${l}</label><input type="range" id="sl-${k}" min="60" max="160" step="5" data-lay="${k}" value="${L[k] || 100}"><output>${L[k] || 100}%</output></div>`).join("") +
        `<h3>Uitlijning</h3>` + segHtml("valign", VALIGN, L.valign || "center") +
        `<h3>Schermen</h3>` + swRow("birthday", "Makkelijke datuminvoer", W.birthday, "Eén invoer voor de geboortedatum") +
        swRow("fit", "Passend maken", W.fit, "Alles past op het scherm, zonder scrollen") +
        (W.style === "uit" ? `<p class="note">Kaart, logo en uitlijning werken alleen met een stijl.</p>` : "");
    } else if (sheet === "talen") {
      const max = (CAT && CAT.max) || S.MAX_LANGS, langs = W.languages || [];
      h = `<h2>Talen</h2><p class="sub">Vlaggen op het aanmeldscherm. Teksten bewerk je per taal: tik op de vlag op het scherm.</p>` +
        `<div class="row"><span class="l"><img src="${S.FLAG_NL}" alt="">Nederlands</span><small>altijd</small></div>` +
        `<div class="row"><span class="l"><img src="${S.FLAG_EN}" alt="">Engels</span><small>altijd</small></div>` +
        Object.keys((CAT && CAT.languages) || {}).map(c => {
          const on = langs.includes(c);
          return `<div class="row"><span class="l"><img src="${M.langFlag(c, CAT)}" alt="">${esc(M.langName(c, CAT))}</span>` +
            `<button type="button" class="sw" data-lang-sw="${c}" aria-pressed="${on}" aria-label="${esc(M.langName(c, CAT))}"${!on && langs.length >= max ? " disabled" : ""}></button></div>`;
        }).join("");
    } else if (sheet === "teksten") {
      h = `<h2>Alle teksten</h2><p class="sub">Elke tekst van elk scherm, in de gekozen taal. Leeg = standaardtekst.</p>` + langChips() + `<div class="txl">`;
      for (const [title, scr, keys] of S.TEXT_GROUPS) {
        const list = (scr === "start" ? ["welcome"] : []).concat(keys)
          .filter(k => !k.startsWith("+") || M.isExtra(lang)).map(k => k.replace(/^\+/, ""))
          .filter(k => M.edOk(k, lang, CAT));
        if (!list.length) continue;
        h += `<h3>${esc(title)}</h3>` + list.map(k => {
          const v = getText(lang, k);
          return `<label for="tx-${k}">${esc(textTitle(k))}</label><input id="tx-${k}" type="text" maxlength="300" data-tx="${k}" data-scr="${S.SCREEN_OF[k] || scr}"` +
            ` placeholder="${esc(defaultText(k))}" value="${esc(v)}"${v.trim() ? ' class="own"' : ""}${M.isExtra(lang) ? ' dir="auto"' : ""}>`;
        }).join("");
      }
      h += "</div>";
    } else if (sheet === "beheer") {
      h = `<h2>Beheer</h2><p class="sub">Alles wat geen vormgeving is staat in het beheermenu. Niet opgeslagen wijzigingen gaan dan verloren.</p>` +
        [["menu", "Beheermenu", "Herladen, cache en sitegegevens wissen, Chrome herstarten"],
          ["start", "Start en PIN", "Naam, siteprofiel, online instellingen, PIN wijzigen"],
          ["herstel", "Herstel", "Wat de kiosk doet bij een storing"],
          ["import", "Importeren en exporteren", "AK1-tekst, setup-link of QR-code scannen"],
          ["log", "Logboek", "Wat de kiosk heeft gedaan"],
          ["info", "Info", "Versie en updates"]].map(([k, l, s]) => `<button type="button" class="big" data-beheer="${k}">${esc(l)}<small>${esc(s)}</small></button>`).join("");
    }
    sh.innerHTML = h;
    document.body.classList.toggle("sheet", !!sheet);
    document.querySelectorAll("#edock [data-sheet]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.sheet === sheet)));
  }
  function setSheet(name) {
    sheet = sheet === name ? "" : name;
    closePop(); renderSheet(); layout();
  }
  $("sheet").addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b) return;
    const seg = b.closest("[data-seg]"), cards = b.closest("[data-cards]");
    if (cards) { W.style = b.dataset.v; changed(); renderSheet(); return; }
    if (seg) {
      const k = seg.dataset.seg, v = b.dataset.v;
      if (k === "premiumVariant") W.premiumVariant = v;
      else if (k === "valign") W.layout = Object.assign({}, W.layout, { valign: v });
      else if (k === "bgPattern") W.background = Object.assign({}, W.background, { pattern: v });
      else if (k === "bgMode") {
        const cur = (W.background || {}).color || "";
        W.background = Object.assign({}, W.background, { color: v === "custom" ? (/^#[0-9a-f]{6}$/i.test(cur) ? cur : "#eef2f7") : v });
      }
      changed(); renderSheet(); return;
    }
    if (b.dataset.sw) { W[b.dataset.sw] = b.getAttribute("aria-pressed") !== "true"; changed(); renderSheet(); return; }
    if (b.dataset.langSw) {
      const c = b.dataset.langSw, langs = (W.languages || []).slice(), i = langs.indexOf(c);
      if (i >= 0) langs.splice(i, 1); else langs.push(c);
      W.languages = langs;
      if (!["nl", "en", ...langs].includes(lang)) { lang = "nl"; langUi(); }
      changed(); renderSheet(); return;
    }
    if (b.dataset.lang) { lang = b.dataset.lang; closePop(); langUi(); renderFrame(); renderSheet(); return; }
    if (b.dataset.beheer) return toBeheer(b.dataset.beheer);
  });
  $("sheet").addEventListener("input", e => {
    const t = e.target;
    if (t.dataset.lay) { W.layout = Object.assign({}, W.layout, { [t.dataset.lay]: Number(t.value) }); t.nextElementSibling.textContent = t.value + "%"; changed(); }
    else if (t.id === "bgColor") { W.background = Object.assign({}, W.background, { color: t.value.toLowerCase() }); changed(); }
    else if (t.dataset.tx) { setText(lang, t.dataset.tx, t.value); t.classList.toggle("own", !!t.value.trim()); changed(); }
  });
  $("sheet").addEventListener("focusin", e => {   // een tekst kiezen toont het scherm waar hij staat
    const s = e.target.dataset && e.target.dataset.scr;
    if (s && s !== screen) { screen = s; closePop(); renderScreens(); renderFrame(); }
  });

  // ------------------------------------------------------------ schermbalk en pijltjes
  function renderScreens() {
    const nav = $("scrs");
    if (!nav.firstChild) S.LIST.forEach(({ id, label }) => {
      if (id === "notfound") { const s = document.createElement("span"); s.className = "sep"; nav.appendChild(s); }
      const b = document.createElement("button"); b.type = "button"; b.dataset.go = id; b.textContent = label; nav.appendChild(b);
    });
    nav.querySelectorAll("[data-go]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.go === screen)));
    const cur = nav.querySelector("[aria-pressed=true]"); if (cur) cur.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function go(id) { if (id === screen) return; screen = id; closePop(); renderScreens(); renderFrame(); }
  function step(d) { const i = S.LIST.findIndex(s => s.id === screen); go(S.LIST[(i + d + S.LIST.length) % S.LIST.length].id); }
  $("scrs").addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b) go(b.dataset.go); });
  $("pPrev").onclick = () => step(-1);
  $("pNext").onclick = () => step(1);
  $("edock").addEventListener("click", e => { const b = e.target.closest("[data-sheet]"); if (b) setSheet(b.dataset.sheet); });

  function changed(keepPop) {
    renderFrame();
    countChanges();
    if (!keepPop && pop) markSel();
  }

  // ------------------------------------------------------------ dialoog
  function dialog({ title, text, list, yes, no, warn }) {
    return new Promise(res => {
      $("dlgTitle").textContent = title; $("dlgText").textContent = text || ""; $("dlgText").hidden = !text;
      const ul = $("dlgList"); ul.textContent = ""; ul.hidden = !list;
      for (const [a, b] of list || []) { const li = document.createElement("li"); const s = document.createElement("span"); s.textContent = a; const v = document.createElement("b"); v.textContent = b; li.appendChild(s); li.appendChild(v); ul.appendChild(li); }
      $("dlgYes").textContent = yes; $("dlgNo").textContent = no;
      $("dlgYes").classList.toggle("warn", !!warn);
      $("dlg").hidden = false;
      const done = v => { $("dlg").hidden = true; $("dlgYes").onclick = $("dlgNo").onclick = null; res(v); };
      $("dlgYes").onclick = () => done(true); $("dlgNo").onclick = () => done(false);
    });
  }

  // ------------------------------------------------------------ opslaan, annuleren, sluiten
  let leaving = false;
  async function close(why) {
    if (leaving) return;
    leaving = true;
    stopIdle();
    const r = await send({ t: "action", a: "editClose", why, ret, idleMin: IDLE_MS / 60000 });
    if (!r.ok) { leaving = false; hint("Terug naar het aanmeldscherm lukt niet: " + (r.error || "onbekende fout"), true); }
  }
  async function save() {
    closePop();
    const list = diffs();
    if (!list.length) {
      if (await dialog({ title: "Niets gewijzigd", text: "Er is niets om op te slaan.", yes: "Terug naar aanmelden", no: "Verder bewerken" })) close("cancel");
      return;
    }
    const ok = await dialog({ title: "Wijzigingen opslaan?", text: "Dit wordt meteen de vaste weergave van het aanmeldscherm.", list,
      yes: "Opslaan en terug naar aanmelden", no: "Verder bewerken" });
    if (!ok) return;
    leaving = true; stopIdle();
    const r = await send({ t: "action", a: "editSave", doc: saveDoc(), summary: list.map(([a, b]) => a + ": " + b), ret });
    if (!r.ok) { leaving = false; startIdle(); hint("Opslaan is niet gelukt: " + (r.error || "onbekende fout"), true); }
  }
  async function cancel() {
    closePop();
    const n = diffs().length;
    if (n && !(await dialog({ title: "Wijzigingen weggooien?", text: n + (n === 1 ? " wijziging gaat" : " wijzigingen gaan") + " verloren. Het aanmeldscherm blijft zoals het was.",
      yes: "Weggooien", no: "Verder bewerken", warn: true }))) return;
    close("cancel");
  }
  async function toBeheer(tab) {
    const n = diffs().length;
    if (n && !(await dialog({ title: "Naar het beheermenu?", text: n + (n === 1 ? " wijziging is" : " wijzigingen zijn") + " nog niet opgeslagen en " + (n === 1 ? "gaat" : "gaan") + " verloren.",
      yes: "Naar beheer", no: "Verder bewerken", warn: true }))) return;
    leaving = true; stopIdle();
    try { sessionStorage.setItem(PASS_KEY, String(Date.now())); } catch (_) { /* */ }
    location.href = "beheer.html" + (ret ? "?return=" + encodeURIComponent(ret) : "") + "#" + tab;
  }
  $("save").onclick = save;
  $("cancel").onclick = cancel;

  // ------------------------------------------------------------ inactiviteit
  let lastTouch = Date.now(), idleTimer = 0, countdownEnd = 0;
  function startIdle() {
    clearInterval(idleTimer);
    lastTouch = Date.now(); countdownEnd = 0;
    idleTimer = setInterval(idleTick, 500);
  }
  function stopIdle() { clearInterval(idleTimer); idleTimer = 0; $("idle").hidden = true; }
  function idleTick() {
    if (leaving) return;
    const t = Date.now();
    if (!editing) { if (t - lastTouch > PIN_IDLE_MS) close("pin"); return; }   // PIN-scherm: na 60 s terug
    if (!countdownEnd) {
      if (t - lastTouch < IDLE_MS) return;
      countdownEnd = t + IDLE_COUNT_S * 1000;
      closePop();
      $("idleMin").textContent = IDLE_MS >= 60000 ? Math.round(IDLE_MS / 60000) + " minuten" : Math.round(IDLE_MS / 1000) + " seconden";
      $("idle").hidden = false;
    }
    const left = Math.max(0, Math.ceil((countdownEnd - t) / 1000));
    $("idleSec").textContent = String(left);
    if (left <= 0) close("idle");
  }
  $("idleStay").onclick = () => { countdownEnd = 0; $("idle").hidden = true; touched(); };
  for (const ev of ["pointerdown", "keydown", "input", "wheel"]) document.addEventListener(ev, () => { if (!countdownEnd) touched(); }, true);
  // Alleen voor de E2E-test: kortere tijden (sw/e2e-cdp.js).
  window.__akEditTest = { setIdle(ms, sec) { IDLE_MS = ms; IDLE_COUNT_S = sec; lastTouch = Date.now(); } };

  // ------------------------------------------------------------ PIN en start
  function takePass() {
    try {
      const p = Number(sessionStorage.getItem(PASS_KEY) || 0);
      sessionStorage.removeItem(PASS_KEY);
      return p > 0 && p <= Date.now() && Date.now() - p < 15000;
    } catch (_) { return false; }
  }
  function showPin() {
    document.body.classList.add("pin");
    $("v-pin").hidden = false;
    AK.pinUi.mount($("pinBox"), { title: "Bewerkmodus", hint: "Voer de PIN in om het aanmeldscherm te bewerken.", onSuccess: enterEdit, onCancel: () => close("pin"), cancelText: "Terug naar aanmelden" });
    startIdle();
  }
  function enterEdit() {
    $("v-pin").hidden = true; $("pinBox").textContent = "";
    document.body.classList.remove("pin");
    editing = true;
    renderScreens(); renderSheet(); langUi(); hint("");
    layout(); renderFrame(); countChanges();
    startIdle();
  }
  async function init() {
    if (!S || !C || !M) throw new Error("De editor ontbreekt (gen/editor). Voer chrome-extensie\\bouw.ps1 uit.");
    const [files, css, cfg] = await Promise.all([
      fetch("../gen/files.json").then(r => r.json()), fetch("../gen/site.css").then(r => r.text()), AK.config.load(),
    ]);
    FILES = files; CAT = files.talen || null; SITE_CSS = css;
    BASE = cfg; O = pick(cfg); W = clone(O);
    await setupFrame();
    layout(); renderFrame();
    addEventListener("resize", () => { layout(); renderFrame(); });
    document.body.classList.remove("loading");
    if (AK.pin.isValidHash(cfg.pin) && !takePass()) showPin();
    else enterEdit();
  }
  init().catch(e => { const f = $("fatal"); f.hidden = false; f.textContent = "De bewerkmodus kan niet starten: " + (e && e.message || e); document.body.classList.remove("loading"); });
})();
