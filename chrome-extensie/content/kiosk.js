"use strict";
/*
 * Contentscript (isolated world, document_start, https + localhost). EIGENAAR: S2.
 * Afspraken: lib/berichten.md §1. Doet niets tot de service worker zegt dat dit de kiosktab is.
 * Onderdelen: foutmonitor, hartslag, aanrakingen (idle), tik-gebaar (hoek linksonder), cultuurguard, online-event.
 * Het paginascript (enhancer) wordt door de service worker geïnjecteerd, niet hier.
 */
(function () {
  if (window.__akKioskCs) return;
  window.__akKioskCs = true;

  const HEARTBEAT_MS = 10000, CHECK_MS = 5000, TOUCH_REST_MS = 1000;
  // Zonder inlogcode in het adres doet de site op deze pagina niets meer ("Authoriseren" blijft staan, F5 helpt niet).
  const AUTH_PATH = "/authentication/login-callback", AUTH_STUCK_MS = 60000;   // ruim boven de ~33 s die de site bij een trage server zelf nodig heeft
  const GESTURE_TAPS = 5, GESTURE_WINDOW_MS = 3000, GESTURE_HOLD_MS = 3000, ZONE_PX = 90;
  const BUILTIN = [
    { sel: "#blazor-error-ui", kind: "blazor" },
    { sel: "#components-reconnect-modal.components-reconnect-failed", kind: "conn" },
    { sel: "#components-reconnect-modal.components-reconnect-rejected", kind: "conn" },
  ];

  let cfg = { errorSelector: "", idleRefreshMin: 0, cultureGuard: true, hold: false };
  let active = false, started = false, touches = 0, lastTouchAt = 0, reported = false;
  let timers = [], observer = null, authSince = 0;

  function send(msg) {
    return new Promise(resolve => {
      try {
        chrome.runtime.sendMessage(msg, r => { void chrome.runtime.lastError; resolve(r || null); });
      } catch (_) { resolve(null); } // extensie bijgewerkt/herladen: contentscript is dan verweesd
    });
  }

  // ------------------------------------------------------------ cultuurguard
  // Na een tik op de Engelse vlag zet de site BlazorCulture=en-…; elke volgende laadbeurt crasht dan.
  function cultureGuard() {
    try {
      const c = localStorage.getItem("BlazorCulture");
      if (c && !/^nl/i.test(c)) { localStorage.removeItem("BlazorCulture"); }
    } catch (_) { /* geen toegang */ }
  }

  // ------------------------------------------------------------ foutmonitor
  function visible(el) {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === "none" || s.visibility === "hidden") return false;
    }
    return true;
  }
  function selectors() {
    const list = BUILTIN.slice();
    String(cfg.errorSelector || "").split("\n").map(s => s.trim()).filter(Boolean).forEach(s => list.push({ sel: s, kind: "selector" }));
    return list;
  }
  function findShown() {
    for (const { sel, kind } of selectors()) {
      let nodes; try { nodes = document.querySelectorAll(sel); } catch (_) { continue; }
      for (const n of nodes) if (visible(n)) return { el: n, kind };
    }
    return null;
  }
  function checkAuth() {
    if (!cfg.cultureGuard || location.pathname.replace(/\/+$/, "").toLowerCase() !== AUTH_PATH) { authSince = 0; return; }
    const now = Date.now();
    if (!authSince) authSince = now;
    else if (now - authSince >= AUTH_STUCK_MS) { authSince = now; send({ t: "authStuck" }); }
  }
  function check() {
    if (!active || cfg.hold) return;
    checkAuth();
    const hit = findShown();
    if (hit && !reported) {
      reported = true;
      send({ t: "error", kind: hit.kind, detail: String(hit.el.innerText || hit.el.textContent || "").trim().slice(0, 200) });
    } else if (!hit && reported) {
      reported = false;
      send({ t: "healthy" });
    }
  }

  // ------------------------------------------------------------ aanrakingen
  function onPointer() {
    const now = Date.now();
    touches++;
    if (now - lastTouchAt >= TOUCH_REST_MS) send({ t: "touch" });
    lastTouchAt = now;
  }

  // ------------------------------------------------------------ tik-gebaar (hoek linksonder, zoals de app)
  let tapCount = 0, firstTapAt = 0, holdTimer = 0;
  const inCorner = e => e.clientX < ZONE_PX && e.clientY > window.innerHeight - ZONE_PX;
  function openMenu(how) { tapCount = 0; clearTimeout(holdTimer); send({ t: "openMenu", how }); }
  function onDown(e) {
    if (!active) return;
    onPointer();
    clearTimeout(holdTimer);
    if (!inCorner(e)) return;
    holdTimer = setTimeout(() => openMenu("hold"), GESTURE_HOLD_MS);
    const now = Date.now();
    if (now - firstTapAt > GESTURE_WINDOW_MS) { firstTapAt = now; tapCount = 0; }
    if (++tapCount >= GESTURE_TAPS) openMenu("tap");
  }

  // ------------------------------------------------------------ start / stop
  function start() {
    if (started) return;
    started = true;
    cultureGuardRun();
    const run = () => {
      check();
      try { observer = new MutationObserver(check); observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["style", "class", "hidden"] }); } catch (_) { /* geen observer */ }
      timers.push(setInterval(check, CHECK_MS));
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true }); else run();
    timers.push(setInterval(() => {
      const n = touches; touches = 0;
      send({ t: "heartbeat", ts: Date.now(), touches: n });
    }, HEARTBEAT_MS));
  }
  function cultureGuardRun() { if (cfg.cultureGuard) cultureGuard(); }
  function stop() {
    started = false;
    timers.forEach(clearInterval); timers = [];
    if (observer) { observer.disconnect(); observer = null; }
    reported = false; authSince = 0;
  }
  function applyHold() {
    if (!active) return;
    if (cfg.hold) stop(); else start();
  }

  async function hello(attempt) {
    const r = await send({ t: "hello", url: location.href, top: window === window.top });
    if (!r) { if (attempt < 5) setTimeout(() => hello(attempt + 1), 2000 * (attempt + 1)); return; }
    if (!r.ok || !r.kiosk) return;
    active = true;
    cfg = Object.assign(cfg, r.cfg || {});
    applyHold();
    if (r.setup) setupWatch(r.setup);
  }

  // ------------------------------------------------------------ eerste start: uitleg tot er is ingelogd
  // Alleen op de aanmeldsite zelf (dit script draait niet op de inlogpagina van Microsoft). Leest niets door, geeft niets door:
  // alleen "zijn er tokens en een locatie?" gaat als ja/nee naar de service worker.
  function setupWatch(mode) {
    let bar = null, done = false;
    const get = k => { try { let v = JSON.parse(localStorage.getItem(k) || "null"); if (typeof v === "string" && /^[\[{]/.test(v)) v = JSON.parse(v); return v; } catch (_) { return null; } };
    const ready = () => { const b = get("BearerToken"), w = get("WrappedToken"), l = get("Location"); return typeof b === "string" && !!b && typeof w === "string" && !!w && !!l && typeof l === "object"; };
    const show = () => {
      if (bar && bar.isConnected) return;
      if (!document.body) return;
      bar = document.createElement("div");
      bar.setAttribute("data-ak-setup", "1");
      bar.style.cssText = "position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483647;max-width:min(92vw,640px);padding:10px 16px;border-radius:10px;background:#0f172a;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.35);pointer-events:none;text-align:center";
      bar.textContent = mode === "qr" ? "Aanmeldkiosk: log in en kies licentie, administratie en de locatie waar deze tablet staat."
        : "Aanmeldkiosk, eerste start: log in en kies licentie, administratie en de locatie waar de tablet staat. Daarna opent de instellingensite vanzelf.";
      document.body.appendChild(bar);
    };
    const tick = async () => {
      if (done) return;
      if (ready()) { done = true; clearInterval(t); if (bar) bar.remove(); await send({ t: "setupReady" }); return; }
      show();
    };
    const t = setInterval(tick, 1500); tick();
  }

  // ------------------------------------------------------------ berichten van de service worker
  try {
    chrome.runtime.onMessage.addListener((m, _s, reply) => {
      if (!m) return;
      if (m.t === "cfg" && m.cfg) { cfg = Object.assign(cfg, m.cfg); if (active) { cultureGuardRun(); applyHold(); } reply({ ok: true }); }
      else if (m.t === "hold") { cfg.hold = !!m.on; applyHold(); reply({ ok: true }); }
      else if (m.t === "reload") { reply({ ok: true }); location.reload(); }
    });
  } catch (_) { return; }

  window.addEventListener("pointerdown", onDown, true);
  // F11 zelf tegenhouden: de extensie vraagt eerst de PIN (of schakelt zelf als dat mag), zodat het scherm niet even uit volledig scherm gaat.
  window.addEventListener("keydown", e => {
    if (!active || e.key !== "F11" || e.repeat) return;
    e.preventDefault(); e.stopImmediatePropagation();
    send({ t: "f11" });
  }, true);
  window.addEventListener("pointerup", () => clearTimeout(holdTimer), true);
  window.addEventListener("pointercancel", () => clearTimeout(holdTimer), true);
  window.addEventListener("pointermove", e => { if (holdTimer && !inCorner(e)) clearTimeout(holdTimer); }, true);
  window.addEventListener("online", () => { if (active) send({ t: "online" }); });

  hello(0);
})();
