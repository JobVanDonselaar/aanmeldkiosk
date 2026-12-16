"use strict";
/*
 * Live view: the real check-in site in a separate window, with exactly the page script and theme
 * the app injects (kiosk/enhancer.js, kiosk/birthday.js, kiosk/theme/*.css: the same files the
 * APK is built from). Flow:
 *  1. "Echte site" opens the site in a popup at the tablet's CSS size; you sign in there.
 *  2. The bookmarklet "★ Kioskweergave" (clicked in that popup) says hello to this page (window.opener).
 *  3. This page answers with the loader (pageLoader below) and the page script built from the
 *     current settings; on every change it sends a new script.
 *  4. The loader covers the site with a same-origin frame of the same site (same sign-in) and
 *     injects the script into every document of that frame; a change reloads the frame.
 * Nothing leaves this browser: the messages go straight from this tab to the popup.
 *
 * buildPageScript (kiosk/pagecfg.js) mirrors PageEnhancer.build + Languages.pageData + DeviceCaps.look: keep them in step.
 */
(() => {
  const KIOSK = "kiosk/";
  const { THEMES, buildPageScript } = window.akPageCfg;  // kiosk/pagecfg.js (shared with the Chrome extension)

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

  // ---------------------------------------------------------------- settings → page script (kiosk/pagecfg.js)
  function originOf(u) { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.origin : ""; } catch (_) { return ""; } }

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
      "if(!o||o.closed){alert('Open de site met de knop Echte site in de generator, log in en klik dan op deze bladwijzer.');return}" +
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
      if (e.data.ak === "live-hello") status("De bladwijzer werkt alleen op " + siteOrigin + " (het adres van de aanmeldfunctie).", "err");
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
    if (!origin) { status("Het adres van de aanmeldfunctie is geen geldig https-adres.", "err"); return; }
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
