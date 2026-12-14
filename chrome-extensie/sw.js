"use strict";
/*
 * Service worker (MV3, klassiek script). EIGENAAR: sessie S1. Afspraken: lib/berichten.md.
 *
 * Doet: kiosktab bewaken, herstelladder (gelijk aan de app: herladen → cache+sessie wissen →
 * sitegegevens wissen met bewaren/terugzetten → storingsscherm), laadfouten met nieuwe pogingen,
 * vastgelopen pagina (geen hartslag), idle-reset, nachtonderhoud, online instellingen, updatecontrole,
 * camera, scherm aan, zoom uit, paginascript injecteren, berichten (contentscript, pagina's,
 * generator), native host (kiosk verlaten, herstarten), logboek.
 *
 * Alle bestanden staan in dit ene script, omdat bouw.ps1 alleen vaste mappen in de zip zet.
 * Het pure rekenwerk (onderaan in SW) is ook in node te laden: zie sw/sw.test.js.
 */

// ====================================================================== puur rekenwerk (ook node)
const SW = (function () {
  const MIN = 60000;
  const LOAD_TIMEOUT_MS = 60000;            // app: LOAD_TIMEOUT_MS
  const MAX_LOAD_RETRIES = 6;               // app: MAX_LOAD_RETRIES
  const FAULT_RETRY_MS = 5 * MIN;           // app: FAULT_RETRY_MS
  const HEARTBEAT_LOST_MS = 30000;          // plan: geen hartslag > 30 s
  const SITE_ADMIN_IDLE_MS = 5 * MIN;       // app: SITE_ADMIN_IDLE_MS
  const FOREIGN_IDLE_MS = 5 * MIN;          // vreemde host in de kiosktab: terug na 5 min rust
  const ADMIN_PAGE_IDLE_MS = 15 * MIN;      // beheerpagina in de kiosktab: terug na 15 min zonder aanraking
  const AUTO_ORIGINAL_IDLE_MS = 30000;      // app: AUTO_ORIGINAL_IDLE_MS
  const CONFIG_APPLY_IDLE_MS = 60000;       // online instellingen toepassen na 60 s rust
  const RECOVERY_DELAY_MS = 1500;           // app: delayMs
  const POPUP_MAX_MS = 5 * MIN;             // inlogvenster (opener = kiosktab) hooguit 5 min
  const HOST = "nl.aanmeldkiosk.host";
  const LOGIN_HOSTS = ["login.microsoftonline.com", "login.live.com", "login.windows.net", "account.live.com", "login.microsoft.com"];

  const ACTIONS = { RELOAD: "reload", SOFT_CLEAN: "softClean", SITE_RESET: "siteReset", FULL_WIPE: "fullWipe" };
  const LABELS = {
    reload: "herladen",
    softClean: "cache + sessie wissen en herladen",
    siteReset: "sitegegevens wissen (Microsoft-login blijft)",
    fullWipe: "VOLLEDIGE reset (opnieuw inloggen nodig)",
  };

  /**
   * Herstelladder, gelijk aan MainActivity.onPageErrorDetected:
   * stap < reloadAttempts → herladen; < +softCleanAttempts → cache+sessie; dan (autoFullWipe) sitegegevens;
   * daarna storingsscherm. Een fout binnen escalationMin na de vorige poging gaat een stap verder.
   * Geeft { action, step (0-based), nextStep, fault:bool }.
   */
  function decideRecovery(st, cfg, now) {
    let step = st.recoveryStep || 0;
    if (now - (st.lastReloadAt || 0) > (cfg.escalationMin || 10) * MIN) step = 0;
    const reloads = Math.max(0, cfg.reloadAttempts | 0), softs = Math.max(0, cfg.softCleanAttempts | 0);
    const fullAt = reloads + softs, full = cfg.autoFullWipe !== false;
    let action;
    if (step < reloads) action = ACTIONS.RELOAD;
    else if (step < fullAt) action = ACTIONS.SOFT_CLEAN;
    else if (step === fullAt && full) action = ACTIONS.SITE_RESET;
    else action = ACTIONS.SOFT_CLEAN;
    const overflow = step - fullAt - (full ? 1 : 0);
    return { action, step, nextStep: step + 1, fault: overflow >= 0 };
  }

  /** Wachttijd voor de volgende laadpoging (s): 5-10-20-40-60-60 (app: 5 shl min(n,4), max 60). */
  function loadRetryDelaySec(attempt) { return Math.min(5 * Math.pow(2, Math.min(attempt, 4)), 60); }

  function parseHhmm(s) {
    const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(s || "").trim());
    return m ? { h: Number(m[1]), m: Number(m[2]) } : null;
  }
  /** Eerstvolgend tijdstip (epoch ms, lokale tijd) voor "HH:MM", strikt na now; null als leeg/ongeldig. */
  function nextNightly(now, hhmm) {
    const t = parseHhmm(hhmm); if (!t) return null;
    const d = new Date(now); d.setHours(t.h, t.m, 0, 0);
    if (d.getTime() <= now) { d.setDate(d.getDate() + 1); d.setHours(t.h, t.m, 0, 0); }
    return d.getTime();
  }
  const two = n => String(n).padStart(2, "0");
  function dateKey(now) { const d = new Date(now); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()); }
  /** Nachtonderhoud nu uitvoeren? Alleen binnen een uur na het tijdstip en hooguit één keer per dag (app: checkNightly). */
  function nightlyDue(now, hhmm, lastDate) {
    const t = parseHhmm(hhmm); if (!t) return false;
    const d = new Date(now); d.setHours(t.h, t.m, 0, 0);
    const diff = now - d.getTime();
    return diff >= 0 && diff <= 3600000 && lastDate !== dateKey(now);
  }

  function originOf(u) { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.origin : ""; } catch (_) { return ""; } }
  function hostOf(u) { try { return new URL(u).hostname.toLowerCase(); } catch (_) { return ""; } }
  /** Eigen beheerpagina's van de site (/Settings, /Maintenance): na 5 min rust terug naar start (app: isSiteAdminPage). */
  function isSiteAdminPage(url, siteOrigin) {
    if (!siteOrigin || originOf(url) !== siteOrigin) return false;
    let p = ""; try { p = new URL(url).pathname.toLowerCase().replace(/\/+$/, ""); } catch (_) { return false; }
    return p === "/settings" || p.startsWith("/settings/") || p.startsWith("/maintenance");
  }
  const isLoginHost = u => LOGIN_HOSTS.includes(hostOf(u));
  /**
   * Soort adres in de kiosktab: "site" | "login" | "ext" (eigen pagina) | "error" (Chrome-foutpagina) |
   * "blank" | "foreign" (andere http(s)-host) | "forbidden" (chrome://, file://, enz.).
   */
  function classify(url, siteOrigin, extBase) {
    const u = String(url || "");
    if (!u || u === "about:blank") return "blank";
    if (extBase && u.startsWith(extBase)) return "ext";
    if (u.startsWith("chrome-error://")) return "error";
    if (siteOrigin && originOf(u) === siteOrigin) return "site";
    if (isLoginHost(u)) return "login";
    if (/^https?:/i.test(u)) return "foreign";
    return "forbidden";
  }
  /** Sleutels uit localStorage die bij sitegegevens wissen NIET bewaard worden (app: snapshotJs). */
  function skipKeepKey(k) {
    return k === "BlazorCulture" || /^msal\.|login\.windows\.net|login\.microsoftonline|-(idtoken|accesstoken|refreshtoken)-/i.test(k);
  }
  /** Filtert een localStorage-kopie; null als hij te groot is (> 256 KB, zoals de app). */
  function filterKeep(obj) {
    const out = {}; let n = 0;
    for (const k of Object.keys(obj || {})) {
      if (skipKeepKey(k)) continue;
      const v = String(obj[k]); n += k.length + v.length;
      if (n > 262144) return null;
      out[k] = v;
    }
    return out;
  }
  /** Versies "1.2.10" vergelijken: >0 als a nieuwer is. */
  function compareVersions(a, b) {
    const pa = String(a || "").replace(/^[^\d]*/, "").split(/[.\-+]/).map(x => parseInt(x, 10) || 0);
    const pb = String(b || "").replace(/^[^\d]*/, "").split(/[.\-+]/).map(x => parseInt(x, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d > 0 ? 1 : -1; }
    return 0;
  }
  /** chrome-version.json: {version|versionName, url|zipUrl|storeUrl, notes?}. Geeft {version, url, notes} of null. */
  function parseUpdateInfo(j, sourceUrl) {
    if (!j || typeof j !== "object") return null;
    const version = String(j.version || j.versionName || "").trim();
    if (!/^\d+(\.\d+)*$/.test(version.replace(/^v/i, ""))) return null;
    let url = String(j.url || j.zipUrl || j.storeUrl || "").trim();
    try { if (url) url = new URL(url, sourceUrl).toString(); } catch (_) { url = ""; }
    if (url && !/^https:/.test(url)) url = "";
    return { version: version.replace(/^v/i, ""), url, notes: typeof j.notes === "string" ? j.notes.slice(0, 2000) : "" };
  }
  /** Content-setting-patroon voor de camera: "https://host:poort/*". */
  function cameraPattern(origin) { return origin ? origin + "/*" : ""; }
  /** Pas een externe afzender (generator) toe? Zelfde lijst als externally_connectable. */
  function isGeneratorOrigin(o) {
    return /^https:\/\/jobvandonselaar\.github\.io$/i.test(o) || /^https:\/\/qr\.vandonselaar\.nl$/i.test(o) ||
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(o);
  }

  return {
    MIN, LOAD_TIMEOUT_MS, MAX_LOAD_RETRIES, FAULT_RETRY_MS, HEARTBEAT_LOST_MS, SITE_ADMIN_IDLE_MS, FOREIGN_IDLE_MS,
    ADMIN_PAGE_IDLE_MS, AUTO_ORIGINAL_IDLE_MS, CONFIG_APPLY_IDLE_MS, RECOVERY_DELAY_MS, POPUP_MAX_MS, HOST, LOGIN_HOSTS,
    ACTIONS, LABELS, decideRecovery, loadRetryDelaySec, parseHhmm, nextNightly, nightlyDue, dateKey, originOf, hostOf,
    isSiteAdminPage, isLoginHost, classify, skipKeepKey, filterKeep, compareVersions, parseUpdateInfo, cameraPattern,
    isGeneratorOrigin,
  };
})();
if (typeof module === "object" && module && module.exports) module.exports = SW;

// ====================================================================== service worker
if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id && typeof importScripts === "function") {
  try {
    importScripts("lib/config.js", "lib/log.js", "gen/pagecfg.js", "lib/page.js");
  } catch (e) {
    // Meestal: bouw.ps1 is nog niet uitgevoerd (gen/ ontbreekt).
    console.error("Aanmeldkiosk: kon de bibliotheek niet laden. Is chrome-extensie\\bouw.ps1 uitgevoerd?", e);
  }
  startServiceWorker();
}

function startServiceWorker() {
  const VERSION = chrome.runtime.getManifest().version;
  const EXT = chrome.runtime.getURL("");
  const PAGES = chrome.runtime.getURL("pages/");
  const STORING = chrome.runtime.getURL("pages/storing.html");
  const BEHEER = chrome.runtime.getURL("pages/beheer.html");
  const { MIN, ACTIONS } = SW;

  const log = m => { try { return self.AK && AK.log ? AK.log.add(m) : Promise.resolve(); } catch (_) { return Promise.resolve(); } };
  const now = () => Date.now();
  const loadCfg = async () => (self.AK && AK.config ? AK.config.load() : {});
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ------------------------------------------------------------------ opslag
  // state (storage.local, blijft na herstart) en vluchtig (storage.session). Schrijven gaat serieel.
  let chain = Promise.resolve();
  async function getState() { return (await chrome.storage.local.get("state")).state || {}; }
  function patchState(p) {
    chain = chain.then(async () => {
      const st = await getState();
      Object.assign(st, typeof p === "function" ? p(st) : p);
      await chrome.storage.local.set({ state: st });
      return st;
    }).catch(e => { console.error(e); });
    return chain;
  }
  async function sess(key) { try { return (await chrome.storage.session.get(key))[key]; } catch (_) { return undefined; } }
  async function setSess(obj) { try { await chrome.storage.session.set(obj); } catch (_) { /* oud Chrome */ } }

  // ------------------------------------------------------------------ kiosktab
  async function getKioskTabId() {
    const id = await sess("kioskTabId");
    if (typeof id === "number") { try { await chrome.tabs.get(id); return id; } catch (_) { /* weg */ } }
    return null;
  }
  async function setKioskTab(id) { await setSess({ kioskTabId: id }); }
  async function kioskTab() { const id = await getKioskTabId(); if (id == null) return null; try { return await chrome.tabs.get(id); } catch (_) { return null; } }

  /**
   * Vergrendeld = echte kioskopstelling: de native host bestaat, of het kioskvenster is schermvullend
   * (chrome --kiosk). Alleen dan sluit de sw andere tabs/vensters en stuurt hij een tab op eigen houtje
   * naar het startadres; op een gewone (test)pc blijft Chrome bruikbaar.
   */
  async function isLocked() {
    if (await hostAvailable()) return true;
    const tab = await kioskTab();
    if (!tab) { try { const w = await chrome.windows.getLastFocused(); return w && w.state === "fullscreen"; } catch (_) { return false; } }
    try { const w = await chrome.windows.get(tab.windowId); return w.state === "fullscreen"; } catch (_) { return false; }
  }

  /** Zoekt of maakt de kiosktab (bij opstarten). Op een testpc wordt alleen een bestaande sitetab overgenomen. */
  async function ensureKioskTab(reason) {
    const cfg = await loadCfg(), origin = SW.originOf(cfg.url);
    let tab = await kioskTab();
    const locked = await isLocked();
    if (!tab) {
      const tabs = await chrome.tabs.query({ windowType: "normal" });
      tab = tabs.find(t => origin && SW.originOf(t.url || t.pendingUrl) === origin) || null;
      if (!tab && locked) tab = tabs.find(t => t.active) || tabs[0] || null;
      if (!tab && locked) {
        const w = await chrome.windows.create({ url: cfg.url || BEHEER + "#welkom", state: "fullscreen" });
        tab = w.tabs && w.tabs[0];
        if (tab) await log("Kiosktab geopend (" + reason + ")");
      }
      if (!tab) return null;
      await setKioskTab(tab.id);
    }
    await prepareTab(tab.id);
    if (locked) {
      const kind = SW.classify(tab.pendingUrl || tab.url, origin, EXT);
      if (!cfg.url) {
        if (kind !== "ext") await chrome.tabs.update(tab.id, { url: BEHEER + "#welkom" });
      } else if (kind === "blank" || kind === "foreign" || kind === "forbidden") {
        await log("Kiosktab naar het startadres (" + reason + ")");
        await chrome.tabs.update(tab.id, { url: cfg.url });
      }
    }
    return tab.id;
  }
  async function prepareTab(tabId) {
    try { await chrome.tabs.setZoomSettings(tabId, { mode: "disabled", scope: "per-tab" }); } catch (_) { /* niet overal mogelijk */ }
  }
  async function loadStart(reason) {
    const cfg = await loadCfg(), id = await getKioskTabId();
    if (id == null) return;
    await setSess({ loadStartAt: now() });
    if (reason) console.log("Laden (" + reason + "): " + cfg.url);
    await chrome.tabs.update(id, { url: cfg.url || BEHEER + "#welkom" });
  }
  async function reloadKiosk() {
    const id = await getKioskTabId(); if (id == null) return;
    const tab = await kioskTab(), cfg = await loadCfg();
    // Op een Chrome-foutpagina helpt herladen niet altijd: dan het startadres opnieuw laden.
    if (!tab || SW.classify(tab.url, SW.originOf(cfg.url), EXT) !== "site") return loadStart("herladen");
    await setSess({ loadStartAt: now() });
    await chrome.tabs.reload(id, { bypassCache: false });
  }
  /** Beheer of pauze actief: niets automatisch doen in de kiosktab. */
  async function onAdminPage() { const t = await kioskTab(); return !!(t && (t.url || t.pendingUrl || "").startsWith(PAGES) && !(t.url || "").startsWith(STORING)); }
  async function onStoringPage() { const t = await kioskTab(); return !!(t && (t.url || t.pendingUrl || "").startsWith(STORING)); }
  async function held() {
    const st = await getState();
    if ((st.kioskLeftUntil || 0) > now()) return true;
    return onAdminPage();
  }

  // ------------------------------------------------------------------ native host
  let hostCache = null;
  async function hostAvailable() {
    if (hostCache !== null) return hostCache;
    const s = await sess("host");
    if (typeof s === "boolean") return (hostCache = s);
    const r = await callHost({ cmd: "ping" }, 3000);
    hostCache = !!(r && r.ok);
    await setSess({ host: hostCache, hostMode: (r && r.mode) || "" });
    return hostCache;
  }
  function callHost(msg, timeoutMs) {
    return new Promise(resolve => {
      let done = false;
      const fin = v => { if (!done) { done = true; resolve(v); } };
      if (timeoutMs) setTimeout(() => fin({ ok: false, error: "geen antwoord van de host" }), timeoutMs);
      try {
        chrome.runtime.sendNativeMessage(SW.HOST, msg, r => {
          if (chrome.runtime.lastError) return fin({ ok: false, error: "geen host", detail: chrome.runtime.lastError.message });
          fin(r && typeof r === "object" ? r : { ok: false, error: "ongeldig antwoord van de host" });
        });
      } catch (e) { fin({ ok: false, error: "geen host", detail: String(e && e.message || e) }); }
    });
  }

  // ------------------------------------------------------------------ herstel
  let recoveryPending = false;  // in geheugen; de sw kan herstarten, dan telt state.pendingUntil
  async function isPending() { return recoveryPending || ((await getState()).pendingUntil || 0) > now(); }
  async function setPending(on, ms) { recoveryPending = on; await patchState({ pendingUntil: on ? now() + (ms || 15000) : 0 }); }

  /** Foutmelding op de pagina (contentscript): volgende stap van de ladder. */
  async function onPageError(detail) {
    if (await isPending() || await held()) return;
    const st = await getState();
    if (st.fault) return;
    const cfg = await loadCfg(), t = now();
    const d = SW.decideRecovery(st, cfg, t);
    await patchState(s => ({ recoveryStep: d.nextStep, lastReloadAt: t, escalationSince: d.step === 0 ? t : (s.escalationSince || t) }));
    const quote = detail ? " – \"" + String(detail).slice(0, 80) + "\"" : "";
    if (d.fault) return showFault("foutmelding bleef terugkomen" + quote);
    await setPending(true, SW.RECOVERY_DELAY_MS + 20000);
    await log("Foutmelding op pagina (stap " + (d.step + 1) + "): " + SW.LABELS[d.action] + quote);
    await sleep(SW.RECOVERY_DELAY_MS);
    await performRecovery(d.action, "automatisch");
  }

  async function performRecovery(action, source) {
    await setPending(true, 30000);
    try {
      const cfg = await loadCfg(), origin = SW.originOf(cfg.url);
      await setSess({ loadRetry: 0 });
      if (action === ACTIONS.RELOAD) {
        await reloadKiosk();
      } else if (action === ACTIONS.SOFT_CLEAN) {
        await clearSession(origin);
        if (origin) await chrome.browsingData.remove({ origins: [origin] }, { cache: true, cacheStorage: true, serviceWorkers: true });
        await loadStart("cache gewist (" + source + ")");
      } else if (action === ACTIONS.SITE_RESET) {
        await siteReset(source);
      } else if (action === ACTIONS.FULL_WIPE) {
        await chrome.browsingData.remove({ since: 0 }, {
          cache: true, cacheStorage: true, cookies: true, fileSystems: true, indexedDB: true, localStorage: true,
          serviceWorkers: true, webSQL: true,
        });
        await chrome.storage.local.remove("siteKeep");
        await log("Volledige reset: alle websitegegevens gewist (" + source + ")");
        await loadStart("volledige reset (" + source + ")");
      }
    } catch (e) {
      await log("Herstel mislukt (" + SW.LABELS[action] + "): " + (e && e.message || e));
      try { await loadStart("na mislukt herstel"); } catch (_) { /* */ }
    } finally {
      await setPending(false);
    }
  }

  /** sessionStorage van de site wissen (staat in de tab zelf; browsingData kent het niet). */
  async function clearSession(origin) {
    const tab = await kioskTab();
    if (!tab || !origin || SW.originOf(tab.url) !== origin) return;
    try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => { try { sessionStorage.clear(); } catch (e) { /* */ } } }); } catch (_) { /* */ }
  }

  /**
   * Sitegegevens wissen voor alleen de site-origin (Microsoft-inlog blijft, die staat op een ander domein).
   * Eerst de eigen localStorage van de site bewaren (licentie, administratie, locatie; niet MSAL en niet
   * BlazorCulture) in storage.local siteKeep, daarna wissen, dan het startadres laden en vóór de site-scripts
   * de sleutels terugzetten. Niet terugzetten als de vorige keer terugzetten binnen het escalatievenster was
   * (dan zit de fout mogelijk in die gegevens). Zelfde regels als MainActivity.siteReset.
   */
  async function siteReset(source) {
    const cfg = await loadCfg(), origin = SW.originOf(cfg.url), t = now(), st = await getState();
    if (!origin) return performRecovery(ACTIONS.FULL_WIPE, source);
    const restore = t - (st.lastSiteRestoreAt || 0) > (cfg.escalationMin || 10) * MIN;
    let keep = null;
    if (restore) {
      const tab = await kioskTab();
      if (tab && SW.originOf(tab.url) === origin) {
        try {
          const [r] = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } } catch (e) { return null; } return o; },
          });
          keep = r && r.result ? SW.filterKeep(r.result) : null;
        } catch (_) { keep = null; }
      }
      // Pagina niet bereikbaar (laadfout): dan de vorige bewaarde kopie van deze origin, als die er is.
      if (!keep) { const prev = (await chrome.storage.local.get("siteKeep")).siteKeep; if (prev && prev.origin === origin && prev.data) keep = prev.data; }
    }
    if (keep && Object.keys(keep).length) await chrome.storage.local.set({ siteKeep: { origin, at: t, data: keep } });
    await chrome.browsingData.remove({ origins: [origin] }, {
      cache: true, cacheStorage: true, cookies: true, fileSystems: true, indexedDB: true, localStorage: true, serviceWorkers: true, webSQL: true,
    });
    if (keep && restore && Object.keys(keep).length) {
      await patchState({ lastSiteRestoreAt: t });
      await setSess({ restoreOnCommit: { origin, at: t } });
      await log("Sitegegevens gewist, Microsoft-login behouden, siteinstellingen teruggezet (" + source + "): " + Object.keys(keep).join(", ").slice(0, 200));
    } else {
      await log("Sitegegevens gewist, Microsoft-login behouden (" + source + ")" + (!restore ? " – siteinstellingen niet teruggezet (fout kwam terug)" : ""));
    }
    await loadStart("sitegegevens gewist (" + source + ")");
  }
  /** Bij de eerste commit op de site na siteReset: pagina stoppen, sleutels terugzetten, opnieuw laden. */
  async function restoreIfNeeded(tabId, url) {
    const r = await sess("restoreOnCommit");
    if (!r || SW.originOf(url) !== r.origin || now() - r.at > 2 * MIN) return false;
    await setSess({ restoreOnCommit: null });
    const keep = (await chrome.storage.local.get("siteKeep")).siteKeep;
    if (!keep || keep.origin !== r.origin) return false;
    try {
      await chrome.scripting.executeScript({
        target: { tabId }, injectImmediately: true,
        func: (data, to) => {
          try { window.stop(); } catch (e) { /* */ }
          try { for (const k of Object.keys(data)) localStorage.setItem(k, data[k]); } catch (e) { /* */ }
          location.replace(to);
        },
        args: [keep.data, url],
      });
      return true;
    } catch (e) { await log("Terugzetten siteinstellingen mislukt: " + (e && e.message || e)); return false; }
  }

  // ------------------------------------------------------------------ laadfouten en storingsscherm
  async function onLoadError(description) {
    if (await isPending() || await held()) return;
    const st = await getState();
    if (st.fault) return;
    const n = (await sess("loadRetry")) || 0;
    if (n >= SW.MAX_LOAD_RETRIES) return showFault("laadfout: " + description);
    const sec = SW.loadRetryDelaySec(n), at = now() + sec * 1000;
    await setSess({ loadRetry: n + 1, retryAt: at, loadStartAt: 0 });
    await log("Laadfout: " + description + " – nieuwe poging over " + sec + "s");
    const id = await getKioskTabId();
    if (id != null) {
      const q = new URLSearchParams({ wait: "1", reason: description, retry: String(at) });
      await chrome.tabs.update(id, { url: STORING + "?" + q });
    }
    scheduleRetry(at);
  }
  function scheduleRetry(at) {
    chrome.alarms.create("recover", { when: Math.max(at, now() + 1000) });
    setTimeout(() => retryLoad("automatische nieuwe poging").catch(() => {}), Math.max(0, at - now()));
  }
  async function retryLoad(reason) {
    const at = await sess("retryAt");
    if (!at || now() < at - 500) return;          // al gedaan of nog niet aan de beurt
    await setSess({ retryAt: 0 });
    chrome.alarms.clear("recover");
    if ((await getState()).fault || await held()) return;
    await loadStart(reason);
  }

  async function showFault(reason) {
    const t = now();
    await setSess({ retryAt: 0, loadStartAt: 0 });
    chrome.alarms.clear("recover");
    await patchState({ fault: { since: t, reason }, pendingUntil: 0 });
    recoveryPending = false;
    await log("Storingsscherm getoond (" + reason + ") – geen automatisch herladen meer, nieuwe poging over " + SW.FAULT_RETRY_MS / MIN + " min");
    chrome.alarms.create("reload-store", { when: t + SW.FAULT_RETRY_MS });
    await openStoring();
  }
  async function openStoring() {
    const st = await getState(), id = await getKioskTabId();
    if (!st.fault || id == null) return;
    const q = new URLSearchParams({ reason: st.fault.reason, since: String(st.fault.since), retry: String(st.fault.since + SW.FAULT_RETRY_MS) });
    await chrome.tabs.update(id, { url: STORING + "?" + q });
  }
  async function retryFromFault(source) {
    const st = await getState();
    if (!st.fault) return false;
    if (await onAdminPage()) {   // beheer open: later opnieuw
      chrome.alarms.create("reload-store", { when: now() + SW.FAULT_RETRY_MS });
      return false;
    }
    await patchState({ fault: null });
    chrome.alarms.clear("reload-store");
    await setSess({ loadRetry: 0 });
    await log("Opnieuw proberen vanaf storingsscherm (" + source + ")");
    await performRecovery(ACTIONS.SOFT_CLEAN, "storingsscherm, " + source);
    return true;
  }

  // ------------------------------------------------------------------ paginascript
  async function originalActive(cfg) {
    if (cfg.original) return true;
    const st = await getState();
    return (st.originalUntil || 0) > now() || (st.autoOriginalSince || 0) > 0;
  }
  async function injectPage(tabId) {
    const cfg = await loadCfg();
    if (await originalActive(cfg)) return;
    try {
      const pc = await AK.page.cfg(cfg);
      if (!pc) return;
      const target = { tabId, frameIds: [0] };
      await chrome.scripting.executeScript({ target, world: "MAIN", injectImmediately: true, func: c => { window.__akCfg = c; }, args: [pc] });
      await chrome.scripting.executeScript({ target, world: "MAIN", injectImmediately: true, files: [AK.page.FILE] });
    } catch (e) {
      const m = String(e && e.message || e);
      if (!/Frame with ID 0 was removed|No tab with id|The tab was closed|Cannot access/i.test(m)) await log("Paginascript niet geladen: " + m.slice(0, 160));
    }
  }

  // ------------------------------------------------------------------ navigatie
  async function isKiosk(tabId) { return tabId === await getKioskTabId(); }

  chrome.webNavigation.onBeforeNavigate.addListener(async d => {
    if (d.frameId !== 0 || !(await isKiosk(d.tabId))) return;
    await setSess({ loadStartAt: now() });
  });
  chrome.webNavigation.onCommitted.addListener(async d => {
    if (d.frameId !== 0 || !(await isKiosk(d.tabId))) return;
    const cfg = await loadCfg(), origin = SW.originOf(cfg.url), kind = SW.classify(d.url, origin, EXT);
    // hbAt = 0: de hartslagbewaking telt pas als het contentscript van deze pagina zich gemeld heeft (hello/heartbeat).
    await setSess({ hbAt: 0, committedAt: now(), committedKind: kind, foreignSince: kind === "foreign" ? now() : 0 });
    if (kind === "site") {
      if (await restoreIfNeeded(d.tabId, d.url)) return;
      await injectPage(d.tabId);
    } else if (kind === "ext" || kind === "login") {
      await setSess({ loadStartAt: 0 });
    } else if (kind === "forbidden" && await isLocked()) {
      await log("Adres niet toegestaan in de kiosk: " + String(d.url).split(/[?#]/)[0].slice(0, 80) + " – terug naar start");
      await loadStart("niet toegestaan adres");
    }
  });
  chrome.webNavigation.onCompleted.addListener(async d => {
    if (d.frameId !== 0 || !(await isKiosk(d.tabId))) return;
    await setSess({ loadStartAt: 0 });
    const cfg = await loadCfg();
    if (SW.classify(d.url, SW.originOf(cfg.url), EXT) !== "site") return;
    // HTTP-status van de pagina zelf (webRequest is niet nodig): 5xx telt als laadfout, zoals in de app.
    let status = 0;
    try {
      const [r] = await chrome.scripting.executeScript({ target: { tabId: d.tabId }, func: () => { try { const n = performance.getEntriesByType("navigation")[0]; return n && n.responseStatus || 0; } catch (e) { return 0; } } });
      status = r && r.result || 0;
    } catch (_) { /* */ }
    if (status >= 500) return onLoadError("HTTP " + status);
    await setSess({ loadRetry: 0 });
  });
  chrome.webNavigation.onErrorOccurred.addListener(async d => {
    if (d.frameId !== 0 || !(await isKiosk(d.tabId))) return;
    const e = String(d.error || "");
    if (/ERR_ABORTED/.test(e)) return;                         // andere navigatie onderbrak deze
    if (/ERR_BLOCKED_BY_(ADMINISTRATOR|CLIENT)/.test(e)) {
      await log("Adres geblokkeerd door beleid: " + String(d.url).split(/[?#]/)[0].slice(0, 80));
      if (await isLocked()) await loadStart("geblokkeerd adres");
      return;
    }
    const cfg = await loadCfg(), kind = SW.classify(d.url, SW.originOf(cfg.url), EXT);
    if (kind === "site" || kind === "login") await onLoadError(e.replace(/^net::/, ""));
  });

  // ------------------------------------------------------------------ tabs en vensters bewaken
  chrome.tabs.onCreated.addListener(async tab => {
    const kid = await getKioskTabId();
    if (kid == null || tab.id === kid || !(await isLocked())) return;
    const url = tab.pendingUrl || tab.url || "";
    if (tab.openerTabId === kid && (SW.isLoginHost(url) || !url || url === "about:blank")) {
      // Inlogvenster van de site (MSAL-popup): toestaan, maar hooguit 5 minuten.
      const popups = (await sess("popups")) || {};
      popups[tab.id] = now();
      await setSess({ popups });
      return;
    }
    if (url.startsWith(PAGES)) { try { await chrome.tabs.update(kid, { url, active: true }); } catch (_) { /* */ } }
    try { await chrome.tabs.remove(tab.id); } catch (_) { /* */ }
    await log("Extra tabblad/venster gesloten");
  });
  chrome.tabs.onRemoved.addListener(async tabId => {
    const kid = await getKioskTabId();
    const popups = (await sess("popups")) || {};
    if (popups[tabId]) { delete popups[tabId]; await setSess({ popups }); }
    if (tabId !== kid && kid != null) return;
    if (tabId === (await sess("kioskTabId"))) {
      await setSess({ kioskTabId: null });
      if (await hostAvailable()) {     // echte kiosk: meteen een nieuwe kiosktab (Chrome zelf sluiten = watchdog)
        const st = await getState();
        if ((st.kioskLeftUntil || 0) > now()) return;
        await log("Kiosktab gesloten – opnieuw geopend");
        setTimeout(() => ensureKioskTab("tab gesloten").catch(() => {}), 500);
      }
    }
  });
  chrome.tabs.onReplaced.addListener(async (added, removed) => {
    if (removed === await getKioskTabId()) await setKioskTab(added);
  });

  // ------------------------------------------------------------------ alarms
  async function scheduleAlarms() {
    const cfg = await loadCfg();
    if (!(await chrome.alarms.get("idle"))) chrome.alarms.create("idle", { periodInMinutes: 1 });
    const n = SW.nextNightly(now(), cfg.nightly);
    if (n) chrome.alarms.create("nightly", { when: n }); else chrome.alarms.clear("nightly");
    if (cfg.configUrl) {
      const per = Math.max(15, cfg.configRefreshMin || 60);
      const a = await chrome.alarms.get("config");
      if (!a || a.periodInMinutes !== per) chrome.alarms.create("config", { delayInMinutes: 1, periodInMinutes: per });
    } else chrome.alarms.clear("config");
    if (!(await chrome.alarms.get("update"))) chrome.alarms.create("update", { delayInMinutes: 15, periodInMinutes: 24 * 60 });
    const st = await getState();
    if (st.fault && !(await chrome.alarms.get("reload-store"))) chrome.alarms.create("reload-store", { when: Math.max(now() + 1000, st.fault.since + SW.FAULT_RETRY_MS) });
  }

  chrome.alarms.onAlarm.addListener(async a => {
    try {
      if (a.name === "idle") await tick();
      else if (a.name === "nightly") await nightly();
      else if (a.name === "config") await fetchConfig();
      else if (a.name === "update") await checkUpdate(false);
      else if (a.name === "recover") await retryLoad("automatische nieuwe poging");
      else if (a.name === "reload-store") await retryFromFault("automatisch");
    } catch (e) { console.error("alarm " + a.name, e); }
  });

  /** Elke minuut: vastgelopen pagina, laadtime-out, idle-reset, beheerpagina's, wake-reload, uitgestelde instellingen. */
  async function tick() {
    const t = now(), cfg = await loadCfg(), origin = SW.originOf(cfg.url);
    const last = (await sess("lastTickAt")) || 0;
    await setSess({ lastTickAt: t });
    const st = await getState();
    if ((st.kioskLeftUntil || 0) > t) return;
    const tab = await kioskTab();
    if (!tab) { if (await isLocked() || await hostAvailable()) await ensureKioskTab("geen kiosktab"); return; }
    const kind = SW.classify(tab.url, origin, EXT);
    const lastTouch = Math.max((await sess("lastTouchAt")) || 0, (await sess("committedAt")) || 0);
    const quiet = t - lastTouch;

    // Inlogvensters (popup) die blijven hangen sluiten.
    const popups = (await sess("popups")) || {};
    for (const [id, at] of Object.entries(popups)) if (t - at > SW.POPUP_MAX_MS) { try { await chrome.tabs.remove(Number(id)); } catch (_) { /* */ } }

    if (st.fault) { if (kind !== "ext") await openStoring(); return; }
    if (await isPending()) return;

    // Wake-reload: de tablet sliep (alarms liepen niet) langer dan wakeReloadMin.
    if (last && cfg.wakeReloadMin > 0 && t - last > cfg.wakeReloadMin * MIN && kind !== "ext") {
      await log("Herladen na " + cfg.wakeReloadMin + "+ min slaapstand");
      return loadStart("na slaapstand");
    }

    // Beheerpagina in de kiosktab te lang zonder aanraking: terug naar start.
    if (kind === "ext") {
      if ((tab.url || "").startsWith(STORING)) return;
      if (t - Math.max(lastTouch, (await sess("committedAt")) || 0) > SW.ADMIN_PAGE_IDLE_MS) {
        await log("Beheer " + SW.ADMIN_PAGE_IDLE_MS / MIN + " min zonder aanraking – terug naar aanmeldscherm");
        return loadStart("beheer verlaten");
      }
      return;
    }

    // Laadtime-out (60 s).
    const ls = (await sess("loadStartAt")) || 0;
    if (ls && tab.status === "loading" && t - ls > SW.LOAD_TIMEOUT_MS) {
      await log("Pagina laadt niet binnen " + SW.LOAD_TIMEOUT_MS / 1000 + "s");
      return onLoadError("Time-out bij laden");
    }

    // Vastgelopen pagina: geen hartslag van het contentscript (> 30 s) op de site.
    if (kind === "site" && tab.status === "complete") {
      const hb = (await sess("hbAt")) || 0;
      if (hb && t - hb > SW.HEARTBEAT_LOST_MS && t - ((await sess("committedAt")) || 0) > SW.HEARTBEAT_LOST_MS) {
        await setSess({ hbAt: 0 });
        await log("Geen hartslag van de pagina (" + Math.round((t - hb) / 1000) + " s) – herladen");
        return reloadKiosk();
      }
    }
    if (kind === "error") return onLoadError("foutpagina");

    // Tijdelijk originele weergave voorbij.
    if (st.originalUntil && st.originalUntil <= t) {
      await patchState({ originalUntil: 0 });
      await log("Originele weergave voorbij – aanpassingen weer aan");
      return loadStart("einde originele weergave");
    }
    // Vangnet sitewijziging: overschakelen pas na 30 s rust.
    if (st.siteWarningPending && quiet > SW.AUTO_ORIGINAL_IDLE_MS) {
      await patchState({ siteWarningPending: false, autoOriginalSince: t });
      await log("Site gewijzigd – aanpassingen tijdelijk uit: " + (st.siteWarning || ""));
      return loadStart("aanpassingen tijdelijk uit");
    }
    // Online instellingen gewijzigd: toepassen na 60 s rust.
    if (st.configPending && quiet > SW.CONFIG_APPLY_IDLE_MS) {
      await patchState({ configPending: false });
      await applyConfigChange("online instellingen gewijzigd");
      return;
    }
    // Site-beheerpagina's of vreemde host: terug naar start na 5 min rust.
    if (SW.isSiteAdminPage(tab.url, origin) && quiet > SW.SITE_ADMIN_IDLE_MS) {
      await log("Terug naar aanmeldscherm (" + SW.SITE_ADMIN_IDLE_MS / MIN + " min zonder aanraking op beheerpagina)");
      return loadStart("terug naar aanmeldscherm");
    }
    if ((kind === "foreign" || kind === "blank") && quiet > SW.FOREIGN_IDLE_MS && origin) {
      await log("Terug naar aanmeldscherm (" + SW.FOREIGN_IDLE_MS / MIN + " min zonder aanraking buiten de site)");
      return loadStart("terug naar aanmeldscherm");
    }
    // Idle-reset (standaard uit).
    if (cfg.idleRefreshMin > 0) {
      const ms = cfg.idleRefreshMin * MIN, lastIdle = (await sess("lastIdleRefreshAt")) || 0;
      if (quiet >= ms && t - lastIdle >= ms) {
        await setSess({ lastIdleRefreshAt: t });
        const atStart = String(tab.url || "").replace(/\/+$/, "") === String(cfg.url).replace(/\/+$/, "");
        await log(atStart ? "Startscherm ververst na " + cfg.idleRefreshMin + " min zonder aanraking" : "Terug naar startpagina na " + cfg.idleRefreshMin + " min zonder aanraking");
        return loadStart("idle-reset");
      }
    }
  }

  async function nightly() {
    const cfg = await loadCfg(), t = now(), st = await getState();
    try {
      if (!SW.nightlyDue(t, cfg.nightly, st.nightlyLastDate)) return;
      if (st.fault || await isPending() || await held()) return;
      await patchState({ nightlyLastDate: SW.dateKey(t) });
      await log("Nachtelijke onderhoudsreload: cache gewist (login blijft behouden)");
      const origin = SW.originOf(cfg.url);
      if (origin) await chrome.browsingData.remove({ origins: [origin] }, { cache: true, cacheStorage: true });
      if (st.autoOriginalSince) { await patchState({ autoOriginalSince: 0, siteWarning: "" }); await log("Aanpassingen opnieuw geprobeerd (nachtonderhoud)"); }
      await loadStart("nachtelijk onderhoud");
      checkUpdate(false).catch(() => {});
    } finally {
      const n = SW.nextNightly(now() + 1000, cfg.nightly);
      if (n) chrome.alarms.create("nightly", { when: n });
    }
  }

  // ------------------------------------------------------------------ online instellingen en updates
  async function sha256(text) {
    const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
    return Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
  }
  async function fetchConfig() {
    const cfg = await loadCfg();
    if (!cfg.configUrl) return;
    await patchState({ configLastFetch: now() });
    let body;
    try {
      const r = await fetch(cfg.configUrl, { cache: "no-store", credentials: "omit" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      body = (await r.text()).trim();
    } catch (e) { await log("Online instellingen ophalen mislukt: " + (e && e.message || e)); return; }
    if (body.length > 200000) { await log("Online instellingen genegeerd: bestand te groot"); return; }
    const hash = await sha256(body), st = await getState();
    if (hash === st.configLastHash) return;
    const json = await AK.config.decode(body);
    if (!json) { await log("Online instellingen genegeerd: geen geldig bestand"); return; }
    const v = AK.config.validate(json, "online");
    if (!v.ok) { await log("Online instellingen genegeerd: " + v.error); return; }
    await patchState({ configPending: true, configApplying: now() });   // storage.onChanged: niet meteen herladen
    const res = await AK.config.apply(json, "online");
    await patchState({ configLastHash: hash, configPending: !!(res.ok && res.changes.length), configApplying: 0 });
  }

  async function checkUpdate(manual) {
    const cfg = await loadCfg(), url = cfg.updateUrl;
    if (!url) return { ok: true, disabled: true, current: VERSION, latest: "", url: "", newer: false };   // store regelt updates
    try {
      const r = await fetch(url, { cache: "no-store", credentials: "omit" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const info = SW.parseUpdateInfo(await r.json(), r.url || url);
      if (!info) throw new Error("geen bruikbare update-informatie");
      const newer = SW.compareVersions(info.version, VERSION) > 0;
      const prev = (await getState()).updateAvailable;
      await patchState({ updateAvailable: newer ? { version: info.version, url: info.url, notes: info.notes, at: now() } : null, updateCheckedAt: now() });
      if (newer && (!prev || prev.version !== info.version)) await log("Update beschikbaar: " + info.version);
      return { ok: true, current: VERSION, latest: info.version, url: info.url, newer };
    } catch (e) {
      if (manual) await log("Updatecontrole mislukt: " + (e && e.message || e));
      return { ok: false, error: "Updatecontrole mislukt: " + (e && e.message || e) };
    }
  }

  // ------------------------------------------------------------------ instellingen toepassen
  async function applyCamera(cfg) {
    if (!chrome.contentSettings || !chrome.contentSettings.camera) return;
    try {
      await chrome.contentSettings.camera.clear({});
      const o = SW.originOf(cfg.url);
      if (o && cfg.camera) await chrome.contentSettings.camera.set({ primaryPattern: SW.cameraPattern(o), setting: "allow" });
    } catch (e) { await log("Camera-instelling mislukt: " + (e && e.message || e)); }
  }
  /** Na elke configwijziging: alarms, camera, contentscript bijwerken. */
  async function reconfigure() {
    const cfg = await loadCfg();
    await scheduleAlarms();
    await applyCamera(cfg);
    const id = await getKioskTabId();
    if (id != null) {
      try { await chrome.tabs.sendMessage(id, { t: "cfg", cfg: await helloCfg(cfg) }); } catch (_) { /* geen contentscript */ }
    }
    return cfg;
  }
  /** Nieuwe instellingen laten werken: startadres opnieuw laden (niet als beheer open is: die gaat zelf terug). */
  async function applyConfigChange(reason) {
    await reconfigure();
    if (await onAdminPage()) return;
    const st = await getState();
    if (st.fault) { await patchState({ fault: null }); chrome.alarms.clear("reload-store"); }
    await setSess({ loadRetry: 0 });
    await loadStart(reason);
  }
  let cfgTimer = null;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (!((area === "local" && changes.cfg) || area === "managed")) return;
    clearTimeout(cfgTimer);
    cfgTimer = setTimeout(async () => {
      const st = await getState();
      if (area === "managed") await log("Beheerde configuratie (beleid) gewijzigd");
      if (st.configPending || st.configApplying) { await reconfigure(); return; }   // online: na 60 s rust (tick)
      await applyConfigChange(area === "managed" ? "beleid gewijzigd" : "instellingen gewijzigd");
    }, 300);
  });

  async function helloCfg(cfg) {
    const st = await getState();
    return { errorSelector: cfg.errorSelector || "", idleRefreshMin: cfg.idleRefreshMin || 0, cultureGuard: cfg.cultureGuard !== false, hold: (st.kioskLeftUntil || 0) > now() };
  }

  // ------------------------------------------------------------------ berichten: contentscript + pagina's
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    handle(msg, sender).then(r => reply(r || { ok: true }), e => reply({ ok: false, error: String(e && e.message || e) }));
    return true;
  });

  const isOwnPage = s => s && s.id === chrome.runtime.id && typeof s.url === "string" && s.url.startsWith(PAGES);
  async function touched() { await setSess({ lastTouchAt: now() }); }

  async function handle(msg, sender) {
    if (!msg || typeof msg !== "object") return { ok: false, error: "geen bericht" };
    if (sender.id !== chrome.runtime.id) return { ok: false, error: "onbekende afzender" };
    const t = msg.t;
    if (t === "ping") return { ok: true, version: VERSION };
    if (t === "getState") return getStateReply();
    if (isOwnPage(sender)) return handlePage(msg, sender);
    return handleContent(msg, sender);
  }

  async function handleContent(msg, sender) {
    const tab = sender.tab, frame0 = sender.frameId === 0;
    if (!tab) return { ok: false, error: "geen tab" };
    const cfg = await loadCfg(), origin = SW.originOf(cfg.url);
    let kid = await getKioskTabId();
    if (msg.t === "hello") {
      const onSite = !!origin && SW.originOf(msg.url || sender.url) === origin;
      if (kid == null && onSite && frame0) {
        await setKioskTab(tab.id); kid = tab.id;
        await prepareTab(tab.id);
        await log("Kiosktab gevonden");
      }
      const kiosk = onSite && frame0 && tab.id === kid;
      if (kiosk) await setSess({ hbAt: now() });
      return { ok: true, kiosk, tabId: tab.id, cfg: await helloCfg(cfg) };
    }
    if (msg.t === "getLoginUser") {
      // Alleen op het inlogdomein en alleen de gebruikersnaam (nooit een wachtwoord).
      if (!SW.isLoginHost(sender.url)) return { ok: false, error: "niet toegestaan" };
      return { ok: true, user: cfg.loginUser || "" };
    }
    if (tab.id !== kid) return { ok: true, ignored: true };   // alleen de kiosktab telt
    switch (msg.t) {
      case "heartbeat":
        await setSess(Object.assign({ hbAt: now() }, msg.touches > 0 ? { lastTouchAt: now() } : {}));
        return { ok: true };
      case "touch": await touched(); return { ok: true };
      case "error":
        if (!frame0) return { ok: true };
        onPageError(String(msg.detail || msg.kind || "").slice(0, 200)).catch(e => console.error(e));
        return { ok: true };
      case "healthy": return { ok: true };
      case "online": {
        const st = await getState();
        if (st.fault) { retryFromFault("netwerk weer beschikbaar").catch(() => {}); return { ok: true }; }
        const last = (await sess("onlineReloadAt")) || 0;
        if (!(await isPending()) && now() - last > 10000) { await setSess({ onlineReloadAt: now() }); await log("Netwerk weer beschikbaar – herladen"); await reloadKiosk(); }
        return { ok: true };
      }
      case "openMenu":
        await touched();
        await log("Beheermenu geopend (" + (msg.how || "?") + ")");
        await chrome.tabs.update(tab.id, { url: BEHEER + "?return=" + encodeURIComponent(sender.url || cfg.url) });
        return { ok: true };
      case "siteWarning": {
        const st = await getState();
        if (msg.on) {
          if (!st.autoOriginalSince && !st.siteWarningPending) await patchState({ siteWarning: String(msg.reason || "").slice(0, 200), siteWarningPending: true });
        } else if (st.siteWarning || st.siteWarningPending) {
          await patchState({ siteWarning: "", siteWarningPending: false });
        }
        return { ok: true };
      }
      default: return { ok: false, error: "onbekend bericht: " + msg.t };
    }
  }

  async function handlePage(msg, sender) {
    if (msg.t === "touch") { await touched(); return { ok: true }; }
    if (msg.t === "online") {
      await touched();
      const st = await getState();
      if (st.fault) { await retryFromFault("netwerk weer beschikbaar"); return { ok: true }; }
      if (await sess("retryAt")) { await setSess({ retryAt: now() }); await retryLoad("netwerk weer beschikbaar"); }
      return { ok: true };
    }
    if (msg.t === "retry") {   // storingsscherm: knop of afgelopen aftelling
      const st = await getState();
      if (st.fault) {
        if (msg.source === "auto" && now() < st.fault.since + SW.FAULT_RETRY_MS - 2000) return { ok: true, wait: true };
        await retryFromFault(msg.source === "auto" ? "automatisch" : "knop");
        return { ok: true };
      }
      await retryLoad("automatische nieuwe poging");
      return { ok: true };
    }
    if (msg.t !== "action") return { ok: false, error: "onbekend bericht: " + msg.t };
    await touched();
    const st = await getState();
    // Beheeracties beginnen een nieuwe ladder; storingsscherm verdwijnt.
    if (st.fault && ["reload", "clearCache", "clearSite", "clearAll", "toStart", "applyConfig"].includes(msg.a)) {
      await patchState({ fault: null }); chrome.alarms.clear("reload-store");
    }
    switch (msg.a) {
      case "reload": await log("Pagina herladen (beheer)"); await loadStart("beheer"); return { ok: true };
      case "clearCache": await log("Cache wissen (beheer)"); await performRecovery(ACTIONS.SOFT_CLEAN, "beheer"); return { ok: true };
      case "clearSite": await patchState({ lastSiteRestoreAt: 0 }); await performRecovery(ACTIONS.SITE_RESET, "beheer"); return { ok: true };
      case "clearAll":
        await log("Volledige reset via beheermenu");
        await patchState({ recoveryStep: 0 });
        await performRecovery(ACTIONS.FULL_WIPE, "beheer");
        return { ok: true };
      case "toStart": await loadStart("beheer gesloten"); return { ok: true };
      case "original": {
        const min = Math.max(1, Math.min(60, Number(msg.min) || 10));
        await patchState({ originalUntil: now() + min * MIN });
        await log("Originele site bekijken (" + min + " min)");
        await loadStart("originele weergave");
        return { ok: true, until: now() + min * MIN };
      }
      case "adjustmentsOn":   // na ‘aanpassingen tijdelijk uit’ (vangnet) of originele weergave: weer aan
        await patchState({ originalUntil: 0, autoOriginalSince: 0, siteWarning: "", siteWarningPending: false });
        await log("Aanpassingen weer aan (beheer)");
        await loadStart("aanpassingen weer aan");
        return { ok: true };
      case "siteMenu": {
        const cfg = await loadCfg(), origin = SW.originOf(cfg.url), id = await getKioskTabId();
        if (!origin) return { ok: false, error: "geen startadres" };
        await log("Site-pagina geopend via beheermenu: /Maintenance/Info");
        await chrome.tabs.update(id != null ? id : sender.tab.id, { url: origin + "/Maintenance/Info" });
        return { ok: true };
      }
      case "leaveKiosk": {
        if (!(await hostAvailable())) return { ok: false, error: "geen host" };
        const until = now() + 10 * MIN;
        await patchState({ kioskLeftUntil: until });
        await log("Kiosk verlaten (10 min)");
        const r = await callHost({ cmd: "pause", min: 10 }, 10000);
        if (!r.ok) { await patchState({ kioskLeftUntil: 0 }); await log("Kiosk verlaten mislukt: " + (r.error || "?")); }
        return r.ok ? { ok: true, until } : { ok: false, error: r.error || "host weigert" };
      }
      case "restartChrome":
      case "restartTablet": {
        if (!(await hostAvailable())) return { ok: false, error: "geen host" };
        await log(msg.a === "restartChrome" ? "Chrome herstarten (beheer)" : "Tablet herstarten (beheer)");
        const r = await callHost({ cmd: msg.a }, 10000);
        return r.ok ? { ok: true } : { ok: false, error: r.error || "host weigert" };
      }
      case "applyConfig": await applyConfigChange("instellingen toegepast"); return { ok: true };
      case "checkUpdate": return checkUpdate(true);
      default: return { ok: false, error: "onbekende actie: " + msg.a };
    }
  }

  async function getStateReply() {
    const cfg = await loadCfg(), st = await getState();
    let managed = {};
    try { managed = (await chrome.storage.managed.get(null)) || {}; } catch (_) { /* */ }
    return {
      ok: true, state: st, host: await hostAvailable(), hostMode: (await sess("hostMode")) || "", version: VERSION,
      kioskTabId: await getKioskTabId(), locked: await isLocked(),
      cfgSummary: {
        name: cfg.name || "", url: cfg.url || "", profile: cfg.profile, hasPin: !!(self.AK && AK.pin && AK.pin.isValidHash(cfg.pin)),
        loginUser: cfg.loginUser || "", configUrl: cfg.configUrl || "", original: !!cfg.original, managedKeys: Object.keys(managed),
      },
    };
  }

  // ------------------------------------------------------------------ generator (externally_connectable)
  chrome.runtime.onMessageExternal.addListener((msg, sender, reply) => {
    external(msg, sender).then(reply, e => reply({ ok: false, error: String(e && e.message || e) }));
    return true;
  });
  async function external(msg, sender) {
    const origin = sender.origin || SW.originOf(sender.url);
    if (!SW.isGeneratorOrigin(origin)) return { ok: false, error: "niet toegestaan" };
    if (!msg || typeof msg !== "object") return { ok: false, error: "geen bericht" };
    if (msg.t === "ping") return { ok: true, version: VERSION, id: chrome.runtime.id };
    if (msg.t !== "applyConfig") return { ok: false, error: "onbekend bericht" };
    let doc = null;
    if (msg.config && typeof msg.config === "object") doc = msg.config;
    else if (typeof msg.text === "string" && msg.text.length < 600000) doc = await AK.config.decode(msg.text);
    if (!doc) return { ok: false, error: "Geen geldige kiosk-instellingen" };
    const v = AK.config.validate(doc, "generator");
    if (!v.ok) return { ok: false, error: v.error };
    await chrome.storage.local.set({ pendingImport: { doc, source: "generator", at: now() } });
    await log("Instellingen ontvangen van de generator (wacht op PIN)");
    // Vergrendeld: in de kiosktab (andere tabs zijn dicht). Anders (testpc, gewone Chrome): in een nieuw tabblad,
    // zodat de generator open blijft.
    const id = (await isLocked()) ? await getKioskTabId() : null;
    if (id != null) await chrome.tabs.update(id, { url: BEHEER + "#import", active: true });
    else await chrome.tabs.create({ url: BEHEER + "#import" });
    return { ok: true, pending: true };
  }

  // ------------------------------------------------------------------ sneltoets en systeem
  chrome.commands.onCommand.addListener(async cmd => {
    if (cmd !== "open-menu") return;
    const tab = await kioskTab();
    const id = tab ? tab.id : (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.id;
    if (id == null) return;
    await log("Beheermenu geopend (key)");
    const back = tab && !(tab.url || "").startsWith(EXT) ? tab.url : (await loadCfg()).url;
    await chrome.tabs.update(id, { url: BEHEER + "?return=" + encodeURIComponent(back || "") });
  });

  if (chrome.idle && chrome.idle.onStateChanged) {
    try { chrome.idle.setDetectionInterval(60); } catch (_) { /* */ }
    chrome.idle.onStateChanged.addListener(async state => {
      if (state === "locked") { await setSess({ lockedAt: now() }); return; }
      if (state !== "active") return;
      const at = (await sess("lockedAt")) || 0, cfg = await loadCfg();
      await setSess({ lockedAt: 0 });
      if (at && cfg.wakeReloadMin > 0 && now() - at > cfg.wakeReloadMin * MIN && !(await held())) {
        await log("Herladen na " + cfg.wakeReloadMin + "+ min vergrendeld scherm");
        await loadStart("scherm weer actief");
      }
    });
  }

  // ------------------------------------------------------------------ opstarten
  async function boot(reason) {
    try { chrome.power.requestKeepAwake("display"); } catch (_) { /* */ }
    const st = await getState();
    if (st.kioskLeftUntil && st.kioskLeftUntil <= now()) await patchState({ kioskLeftUntil: 0 });
    if (st.pendingUntil) await patchState({ pendingUntil: 0 });
    await reconfigure();
    await ensureKioskTab(reason);
    if (st.fault) await openStoring();
  }
  chrome.runtime.onInstalled.addListener(details => {
    log("Extensie " + ({ install: "geïnstalleerd", update: "bijgewerkt", chrome_update: "na Chrome-update" }[details.reason] || details.reason) + " (versie " + VERSION + ")");
    boot("installatie").catch(e => console.error(e));
  });
  chrome.runtime.onStartup.addListener(() => {
    setSess({ lastTickAt: now() });
    log("Chrome gestart (versie " + VERSION + ")");
    boot("Chrome gestart").catch(e => console.error(e));
  });
  // Elke keer dat de sw opstart (ook na inactiviteit): scherm aan en alarms controleren.
  try { chrome.power.requestKeepAwake("display"); } catch (_) { /* */ }
  scheduleAlarms().catch(() => {});
}
