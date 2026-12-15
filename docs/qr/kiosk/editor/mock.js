"use strict";
/*
 * editor/mock.js: de schermnabootsing van de aanmeldsite (opmaak van de site; de thema-CSS en het paginascript
 * komen er los bij) en de tekstregels die erbij horen.
 *
 *   screenHtml(config, o)    -> HTML van één scherm (de inhoud van #app)
 *       config = het configuratieobject (zie config.js), o = { screen, lang, cat, logo, preview }
 *       screen  start | qr | birthday | gender | done | notfound | toolate | wid | error
 *       lang    nl | en | een extra taalcode
 *       cat     de inhoud van lang/talen.json (of null): vertalingen en vlaggen van de extra talen
 *       logo    adres (data-url) van het logo op de kaart; standaard een plaatsvervanger
 *       preview { qr, contact, apT, apW, apR }: schakelaars die alleen de nabootsing raken (zie screens.js PARTS)
 *   textModel(config, lang, cat) -> { exact, welcome, patterns }: de tekstvervanging zoals PageEnhancer.kt die doet
 *   applyPatterns(tekst, patterns), compilePattern(nl, doel)
 *   langName / langLabel / langFlag / langDefault / nlOriginal (met cat als laatste parameter), esc, isExtra
 *
 * Bewerkbare teksten staan in <span data-ed="sleutel">, naamloze knoppen met data-sim="..."; verder geen toestand:
 * alles komt uit config en o. Gebruikt door de generator (docs/qr/index.html) en straks door
 * chrome-extensie/pages/bewerk.js. Werkt als gewoon script (window.akEditor.mock) en via require().
 */
(function (root) {
  const E = root.akEditor = root.akEditor || {};
  const S = E.screens || (typeof require === "function" ? require("./screens.js") : {});
  const C = E.config || (typeof require === "function" ? require("./config.js") : {});
  const { TX, NL_ONLY, NL_NAMES, SAMPLE, APPT_KEYS, APPT_SAMPLE, APPT, ED_LABEL_KEY, ED_NL_KEY, LABELS, ICONS, BTN, BACKSPACE, FLAG_NL, FLAG_EN, FIXED_MSG, svgUrl } = S;
  const { cleanTexts, ownTexts } = C;

  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const isExtra = code => code !== "nl" && code !== "en";
  const catLang = (code, cat) => (cat && cat.languages && cat.languages[code]) || null;

  const nlOriginal = (key, cat) => TX[key] ? TX[key][0] : ((cat && cat.extra[key]) || [key])[0];
  function langName(code, cat) { return NL_NAMES[code] || (catLang(code, cat) || {}).name || code.toUpperCase(); }
  function langLabel(code, cat) { return code === "nl" || code === "en" ? code.toUpperCase() : (catLang(code, cat) || {}).label || code.toUpperCase(); }
  function langFlag(code, cat) {
    if (code === "nl") return FLAG_NL;
    if (code === "en") return FLAG_EN;
    const L = catLang(code, cat);
    if (L && L.flag) return svgUrl(L.flag);
    return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" rx="2" fill="#475467"/><text x="15" y="14" font-size="10" font-family="sans-serif" font-weight="bold" fill="#fff" text-anchor="middle">${code.toUpperCase()}</text></svg>`);
  }
  /** Standard text in a language: own text if given, else built-in translation, else English (like the app). */
  function langDefault(code, key, own, cat) {
    if (own && own.trim()) return own.trim();
    if (code === "nl" || code === "en") { const i = code === "en" ? 1 : 0; return TX[key] ? TX[key][i] : ((cat && cat.extra[key]) || [])[i] || ""; }
    const L = catLang(code, cat), bt = (L && L.texts) || {};
    return bt[key] || (TX[key] ? TX[key][1] : ((cat && cat.extra[key]) || [])[1] || "");
  }

  /** The appointment line the site shows for the chosen switches (Tijdstip, Behandelaar, Kamernaam); key "" = all three off (empty line). */
  function apptVariant(p) {
    return APPT_KEYS[(p.apT ? "1" : "0") + (p.apW ? "1" : "0") + (p.apR ? "1" : "0")] || "";
  }
  function apptText(key, L, cat) {
    const pair = (cat && cat.extra && cat.extra[key]) || (key === "appt_time_room" ? APPT : null);
    return pair ? pair[L].replace(/\{(\d)\}/g, (_, i) => APPT_SAMPLE[+i]) : "";
  }

  // Same rules as PageEnhancer.kt: own texts per language (matched on the original text of that
  // language), then the "oud => nieuw" replacement lists; both languages apply at the same time.
  // An extra language runs the site in Dutch and swaps every Dutch text for its translation.
  function textModel(config, lang, cat) {
    const LT = ownTexts(config), exact = {}, welcome = {}, patterns = [];
    if (isExtra(lang)) {
      const put = (nl, v) => { exact[nl] = v; exact[nl.endsWith(".") ? nl.slice(0, -1) : nl + "."] = v; };
      for (const [k, orig] of Object.entries(TX)) {
        const v = langDefault(lang, k, LT[lang] && LT[lang][k], cat);
        if (k === "welcome") { welcome[lang] = v; continue; }
        put(orig[0], v);
        for (const a of ((cat && cat.aliases) || {})[k] || []) put(a, v);
      }
      for (const [k, pair] of Object.entries((cat && cat.extra) || {})) {
        const v = langDefault(lang, k, LT[lang] && LT[lang][k], cat);
        if (pair[0].includes("{")) patterns.push(compilePattern(pair[0], v)); else put(pair[0], v);
      }
      patterns.sort((a, b) => b.len - a.len);
      return { exact, welcome, patterns };
    }
    for (const l of ["en", "nl"]) {
      const i = l === "en" ? 1 : 0, named = LT[l];
      for (const [k, orig] of Object.entries(TX)) {
        const v = named[k];
        if (typeof v !== "string" || !v.trim()) continue;
        if (k === "welcome") welcome[l] = v;
        else { exact[orig[i]] = v; exact[orig[i].endsWith(".") ? orig[i].slice(0, -1) : orig[i] + "."] = v; }
      }
      const list = config[l === "en" ? "replacementsEn" : "replacements"];
      if (typeof list === "string") for (const line of list.split(/\r?\n/)) {
        const j = line.indexOf("=>");
        if (j > 0 && line.slice(0, j).trim()) exact[line.slice(0, j).trim()] = line.slice(j + 2).trim();
      }
    }
    return { exact, welcome, patterns };
  }
  function compilePattern(nl, target) {
    const order = [];
    const src = nl.split(/(\{\d\})/).map(part => {
      const m = /^\{(\d)\}$/.exec(part);
      if (m) { order.push(m[1]); return "(.+?)"; }
      return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("");
    return { re: new RegExp("^" + src + "\\.?$"), order, target, len: nl.length };
  }
  function applyPatterns(s, pats) {
    for (const p of pats || []) {
      const m = p.re.exec(s);
      if (m) { let out = p.target; p.order.forEach((n, i) => { out = out.split("{" + n + "}").join(m[i + 1]); }); return out; }
    }
    return null;
  }

  function header(x, back) {
    const { lang, langs, cat, logo } = x;
    const flag = (l, img) => `<button data-sim="lang" data-lang="${l}" class="flex flex-col ${lang === l ? "font-bold" : "font-light opacity-50"}">` +
      `<img class="w-16" src="${img}" alt="${l}"><span class="uppercase">${l}</span></button>`;
    const many = langs.length + 2 > 5 ? ` style="gap:${langs.length + 2 > 6 ? "1rem" : "1.5rem"}"` : "";
    return `<div class="w-full"><header class="h-24 p-6 lg:px-8 flex justify-between"><div class="fixed"><div class="flex gap-8"${many}>` +
      flag("nl", FLAG_NL) + flag("en", FLAG_EN) +
      langs.map(c => flag(c, langFlag(c, cat)).replace(`<span class="uppercase">${c}</span>`, `<span class="uppercase">${esc(langLabel(c, cat))}</span>`)).join("") + `</div>` +
      (back ? `<button data-sim="back" onclick="return false"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.5"><circle cx="12" cy="12" r="9"/><path d="M13.5 8.5 10 12l3.5 3.5"/></svg></button>` : "") +
      `</div><div class="ml-auto"></div></header><div class="flex justify-center"><a><img class="h-12 sm:h-20" src="${logo}" alt="logo"></a></div></div>`;
  }
  const wrap = inner => `<div class="grid sm:content-center h-[calc(100vh-224px)] overflow-hidden"><div class="px-4 sm:px-6 lg:px-8 ">${inner}</div></div>`;
  const main = inner => wrap(`<div class="grid place-items-center h-full">${inner}</div>`);
  const h2 = s => `<h2 class="font-display text-5xl tracking-tight text-gray-500 font-normal">${s}</h2>`;

  /** Can this text be set per language? Site texts always; the extra ones only for extra languages (the app translates those). */
  function edOk(k, lang, cat) {
    return !!k && !(lang === "en" && NL_ONLY.includes(k)) && (!!TX[k] || k === "name" || k === "location" || (isExtra(lang) && !!(cat && cat.extra[k])));
  }

  function screenHtml(config, o) {
    const lang = o.lang || "nl", screen = o.screen || "start", cat = o.cat || null;
    const pv = o.preview || {};
    if (config.profile === "geen")
      return `<div style="display:grid;place-items:center;height:100vh;font-size:28px;color:#64748b;text-align:center;padding:40px">` +
        `Hier staat je eigen website, schermvullend.<br><small style="font-size:20px">(${esc(String(config.url || "").trim() || "geen adres")})</small></div>`;
    const LT = ownTexts(config);
    const x = { lang, langs: Array.isArray(config.languages) ? config.languages : [], cat, logo: o.logo || S.LOGO_DEFAULT };
    const M = textModel(config, lang, cat), L = lang === "en" ? 1 : 0;
    const T = s => esc(M.exact[s] ?? applyPatterns(s, M.patterns) ?? s);
    const ed = (k, html, cls = "") => {
      if (!edOk(k, lang, cat)) return html;
      const own = ((LT[lang] || {})[k] || "").trim();
      const c = [own ? "ak-own" : "", cls].filter(Boolean).join(" ");
      return `<span data-ed="${k}"${c ? ` class="${c}"` : ""}>${html}</span>`;
    };
    const t = k => ed(k, T(TX[k][L]));
    const nextBtn = (label, act = "next") => `<button data-sim="${act}" class="mt-6 !py-4 !text-xl text-center w-full max-w-md ${BTN}"><span>${label}</span></button>`;
    const desk = `<p class="text-3xl text-gray-600 font-light mt-4">${t("go_to_desk")}</p>`;
    switch (screen) {
      case "qr":
        return header(x, true) + wrap(`<div class="grid grid-cols-1 sm:grid-cols-2 h-full items-center">` +
          `<div class="flex flex-col min-h-full justify-center"><div id="loadingMessage">${t("qr_loading")}</div>` +
          `<button class="sim-cam" data-sim="scan"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.6"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="M8 8h3v3H8zM13 8h3v3h-3zM8 13h3v3H8zM14 14h2v2h-2z"/></svg>` +
          `<span>Voorbeeld: tik hier om een QR-code te scannen</span></button></div>` +
          `<div class="text-center"><h2 class="font-display text-xl sm:text-2xl tracking-tight text-gray-500 font-normal p-16" data-test-id="qr-text">${t("qr_instruction")}</h2></div></div>`);
      case "birthday": {
        const smart = !!config.birthday;
        const cls = "text-center py-2 text-4xl w-full font-bold block border-0 shadow-sm ring-1 ring-inset ring-gray-600";
        const cells = [["day", "Dag", "dd"], ["month", "Maand", "mm"], ["year", "Jaar", "yyyy"]];
        const lab = (l, id) => `<label${id ? ` for="${id}"` : ""} class="block font-bold leading-6 mb-1">${ed(ED_NL_KEY[l], T(l))}</label>`;
        const ak = smart ? `<div id="ak-bd"><div class="grid grid-cols-3 gap-x-6">` +
          cells.map(([, l]) => `<div>${lab(l)}<input readonly tabindex="-1" inputmode="none" class="${cls}"></div>`).join("") +
          `</div><p class="ak-bd-preview"></p></div>` : "";
        const row = `<div class="grid grid-cols-3 gap-x-6"${smart ? ' style="display:none"' : ""}>` +
          cells.map(([id, l, ph]) => `<div>${lab(l, id)}<input readonly id="${id}" name="${id}" placeholder="${ph}" inputmode="none" class="${cls}"></div>`).join("") + `</div>`;
        const key = k => `<button data-sim="key" data-k="${k}" class="!text-2xl !py-4 ${BTN}">${k}</button>`;
        const pad = [[1, 2, 3], [4, 5, 6], [7, 8, 9]].map(r => `<div class="grid grid-cols-3 gap-x-6">${r.map(key).join("")}</div>`).join("") +
          `<div class="grid grid-cols-3 gap-x-6"><div></div>${key(0)}<button data-sim="key" data-k="&lt;" aria-label="wissen" class="!text-2xl !py-4 flex items-center justify-center ${BTN}">${BACKSPACE}</button></div>`;
        return header(x, true) + main(h2(t("birthday_title")) +
          `<form class="flex justify-center max-w-md mt-8"><div class="grid gap-4">${ak}${row}<div class="grid gap-2">${pad}</div>` +
          `<button type="submit" data-sim="continue" class="!py-4 !text-base ${BTN}" disabled>${t("continue_button")}</button></div></form>`);
      }
      case "gender": {
        const hide = Array.isArray(config.hideGender) ? config.hideGender : [];
        const show = Object.keys(LABELS).filter(k => !hide.includes(k));
        const list = show.length ? show : Object.keys(LABELS);
        const ulStyle = list.length < 3 ? ` style="grid-template-columns:repeat(${list.length},minmax(0,1fr));max-width:${list.length * 16}rem;margin-left:auto;margin-right:auto"` : "";
        return header(x, true) + main(h2(t("gender_title")) +
          `<ul role="list" class="grid grid-cols-3 gap-12 max-w-3xl w-full mt-10"${ulStyle}>` +
          list.map(k => `<li data-ak-gender="${k}"><button data-sim="gender" class="flex flex-col items-center !py-6 w-full ${BTN}">` +
            `<svg viewBox="0 0 64 64" fill="none" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>` +
            `<p class="capitalize text-3xl">${ed(ED_LABEL_KEY[k], T(LABELS[k]))}</p></button></li>`).join("") + `</ul>`);
      }
      case "done": {
        const variant = apptVariant(pv);
        return header(x, false) + main(h2(t("checked_in_title")) +
          `<ul id="contact-info" class="my-4 text-center">` +
          `<li><p data-test-id="name-0" class="text-2xl font-semibold text-gray-600" style="font-size:1.5rem;line-height:2rem;font-weight:700!important">Mevr. J. Jansen</p>` +
          `<p data-test-id="email-0" class="text-2xl text-gray-600" style="font-size:1.5rem;line-height:2rem">${pv.contact ? "j.jansen@voorbeeld.nl" : ""}</p>` +
          `<p data-test-id="phone-0" class="text-2xl text-gray-600" style="font-size:1.5rem;line-height:2rem">${pv.contact ? "06 12345678" : ""}</p></li></ul>` +
          `<div class="relative w-full"><div class="absolute inset-0 flex items-center" aria-hidden="true"><div class="w-full border-t border-gray-300"></div></div>` +
          `<div class="relative flex justify-center"><span class="bg-gray-50 px-2 text-xl text-gray-500" data-test-id="contactinfo">${t("check_contact")}</span></div></div>` +
          `<p class="text-center text-xl text-gray-600 font-light mt-8" data-test-id="detailed-message">${variant ? ed(variant, T(apptText(variant, L, cat))) : ""}</p>` +
          `<p class="text-center text-xl text-gray-600 font-light mt-2 break-all" data-test-id="message" data-ak-fixed="1" title="${esc(FIXED_MSG)}" style="font-style:italic;opacity:.55">Welkomstbericht van de locatie</p>` + nextBtn(t("next_patient")));
      }
      case "notfound": return header(x, true) + main(h2(t("not_found_title")) + desk + nextBtn(t("next_patient")));
      case "toolate": return header(x, true) + main(h2(t("too_late_title")) + desk + nextBtn(t("next_patient")));
      case "wid": return header(x, true) + main(h2(t("wid_title")) + desk + nextBtn(t("next_patient")));
      case "error": return header(x, true) + main(h2(t("error_title")) + desk + nextBtn(t("back_button"), "back"));
    }
    const welcome = M.welcome[lang] || TX.welcome[L];
    const dirAttr = isExtra(lang) ? ' dir="auto"' : "";
    const nm = config.welcomeNameMode, lm = config.welcomeLocationMode;
    const own = k => ((LT[lang] || {})[k] || "").trim() || (LT.nl[k] || "").trim();
    const name = nm === "show" ? SAMPLE.name : nm === "custom" ? own("name") : "";
    const loc = lm === "show" ? SAMPLE.loc : lm === "custom" ? own("location") : "";
    const big = `!text-3xl w-96 h-[180px] ${BTN}`;
    const buttons = pv.qr
      ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-12 mt-10"><a data-sim="qr" data-test-id="button-qr" class="${big}">${t("qr_button")}</a>` +
        `<a data-sim="birthday" data-test-id="button-manual" class="${big}">${t("manual_button")}</a></div>`
      : `<div class="mt-10"><a data-sim="birthday" data-test-id="button-manual" class="${big}">${t("checkin_button")}</a></div>`;
    return header(x, false) + main(`<h2 class="font-display text-5xl tracking-tight text-gray-500 font-normal"${dirAttr}><span data-hl="welcome">${ed("welcome", esc(welcome))}</span>${name ? ` <span data-hl="name">${ed("name", esc(name))}</span>` : ""}</h2>` +
      `<p data-hl="loc" class="text-3xl text-gray-600 font-light mt-4"${loc ? "" : ' style="display:none"'}>${ed("location", esc(loc || SAMPLE.loc), loc ? "" : "ak-off")}</p>` + buttons);
  }

  E.mock = { screenHtml, textModel, compilePattern, applyPatterns, header, wrap, main, h2, edOk, apptVariant, apptText,
    esc, isExtra, catLang, nlOriginal, langName, langLabel, langFlag, langDefault, cleanTexts };
  if (typeof module === "object" && module && module.exports) module.exports = E.mock;
})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this);
