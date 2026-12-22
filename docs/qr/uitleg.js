"use strict";
/*
 * Uitlegfilm van de generator (knop "Bekijk de uitleg" in de help).
 *
 * De film speelt in het scherm dat al openstaat: index.html?film=1 ligt op ware grootte (1:1, geen zoom) over de pagina,
 * met demogegevens en eigen geheugen (zie AK_FILM in index.html). Verandert de generator, dan verandert de film dus mee.
 * Hieroverheen liggen de cursor, het licht op een onderdeel, een tekstballon met een klein bewegend plaatje en de balk
 * rechtsonder.
 *
 * BEATS is het script. Per beat:
 *   d     duur in seconden          ch    begin van een hoofdstuk (naam in de balk)
 *   cap   [kop, zin]                ic    plaatje in de ballon (zie ICONS)
 *   at    [onderdeel, kant]         plek van de ballon: right, left, top, of "gutter" (links boven het open paneel)
 *   cur   cursor gaat hierheen      click klik; st geldt dan vanaf de klik
 *   st    stand van de pagina       spot  licht op dit onderdeel (dim: de rest iets donkerder)
 *   type  tekst intypen in Naam     keys  cijfers intikken op de tablet
 *   v     getekende laag (vlieg, feest, scan, slot)
 * Een onderdeel in het tabletvoorbeeld begint met "pv:". cap, cur, spot en at gelden door tot een volgende beat ze wijzigt,
 * behalve spot en dim: die gelden alleen voor de beat zelf.
 * Alles volgt uit de tijd t, zodat pauzeren en spoelen altijd kloppen.
 */
window.akUitleg = (() => {
  const CLICK = 1;
  const tabBtn = t => `.tabs button[data-tab="${t}"]`, dockBtn = p => `#dock [data-p="${p}"]`, orient = o => `#pvOrient [data-o="${o}"]`;
  // Volgorde = volgorde van toepassen; pop als laatste, want wijzigingen kunnen een open venstertje sluiten.
  const START = { ext: false, site: false, detail: false, tab: "start", bd: "", panel: null, name: "", style: "uit", bg: "", pattern: "none", room: true, lock: false, drawer: false, orient: "landscape", pop: "popHelp" };

  /** hasExt: staat de extensie echt in deze browser, dan slaat de film het installeren over. */
  const script = hasExt => [
    { ch: "Begin", d: 3.4, cap: ["Zo werkt het", "In anderhalve minuut langs alle knoppen van dit scherm."], ic: "wave", at: ["#popHelp", "right"], cur: "#popHelp h3" },
    { d: 1.8, cur: "pv:#app", click: 1, st: { pop: null } },

    { ch: "Extensie", d: 4, ic: "plug", at: [hasExt ? "#extBar" : "#extCard", "right"],
      cap: hasExt ? ["Groen: de extensie is actief", "Deze pagina kan de aanmeldsite uitlezen."] : ["Eerst de extensie", "Installeer hem met de blauwe knop. Daarna wordt dit blok groen."],
      cur: hasExt ? "#extBar" : "#extInstall", click: hasExt ? 0 : 1, spot: hasExt ? "#extBar" : "#extCard", dim: 1 },
    { d: 4.5, cap: ["De aanmeldsite komt vanzelf over", "Log daar in en kies je locatie. Naam, logo en kleur verschijnen hier."], ic: "sync", at: ["#extBar", "right"], st: { ext: true }, spot: "#extBar", v: "vlieg" },
    { d: 5, cap: ["Klik op de groene balk", "Je ziet wat er is uitgelezen. De extensie leest alleen en wijzigt niets."], ic: "eye", at: ["#extDetail", "right"], cur: "#extBar", click: 1, st: { site: true, detail: true }, spot: "#extDetail" },

    { ch: "Schermen", d: 3.6, cap: ["Startscherm", "Vinkjes bepalen wat de patiënt ziet. Klik op een tekst om die te wijzigen."], ic: "tap", at: ["#pvOpts", "right"], cur: tabBtn("start"), click: 1, st: { detail: false }, spot: "#pvOpts" },
    { d: 4.6, cap: ["Geboortedatum", "De patiënt tikt de datum in één keer in."], ic: "calendar", at: [tabBtn("birthday"), "right"], cur: tabBtn("birthday"), click: 1, st: { tab: "birthday" }, keys: "12031985" },
    { d: 3, cap: ["Geslacht", "Non-binair tonen kun je aan- of uitzetten."], ic: "people", at: [tabBtn("gender"), "right"], cur: tabBtn("gender"), click: 1, st: { tab: "gender" } },
    { d: 3, cap: ["Aangemeld", "Tijdstip, behandelaar en kamer. Haal je een vinkje weg, dan verdwijnt het."], ic: "check", at: ["#pvOpts", "right"], cur: tabBtn("done"), click: 1, st: { tab: "done" }, v: "feest" },
    { d: 2.4, cur: "#pvApR", click: 1, st: { room: false } },
    { d: 2.5, cap: ["Niet gevonden", "Er is geen afspraak bij deze gegevens."], ic: "search", at: [tabBtn("notfound"), "right"], cur: tabBtn("notfound"), click: 1, st: { tab: "notfound" } },
    { d: 2.5, cap: ["Te laat", "De tijd om aan te melden is voorbij."], ic: "clock", at: [tabBtn("toolate"), "right"], cur: tabBtn("toolate"), click: 1, st: { tab: "toolate" } },
    { d: 2.5, cap: ["Niet compleet", "Er ontbreken nog gegevens van de patiënt."], ic: "form", at: [tabBtn("wid"), "right"], cur: tabBtn("wid"), click: 1, st: { tab: "wid" } },
    { d: 2.5, cap: ["Foutpagina", "Dit staat er als de aanmeldsite niet werkt."], ic: "alert", at: [tabBtn("error"), "right"], cur: tabBtn("error"), click: 1, st: { tab: "error" } },

    { ch: "Instellen", d: 2.6, cap: ["Algemeen", "Naam van de tablet, beheer-PIN, formaat en talen."], ic: "sliders", at: [dockBtn("algemeen"), "gutter"], cur: dockBtn("algemeen"), click: 1, st: { tab: "start", panel: "algemeen" } },
    { d: 2.6, cur: "#name", click: 1, type: "Wachtkamer 1" },
    { d: 2.6, cap: ["Stijl", "Vormgeving, achtergrond en patroon. De tablet verandert direct mee."], ic: "palette", at: [dockBtn("stijl"), "gutter"], cur: dockBtn("stijl"), click: 1, st: { panel: "stijl" } },
    { d: 2.3, cur: '#styleTiles [data-style="premium"]', click: 1, st: { style: "premium" } },
    { d: 2, cur: '#bgSwatches [data-c="#eaf5ee"]', click: 1, st: { bg: "#eaf5ee" } },
    { d: 2.4, cur: '#patTiles [data-p="waves"]', click: 1, st: { pattern: "waves" } },
    { d: 2.8, cap: ["Android-tablet", "Account, scherm vastzetten en updates. Alleen voor de app."], ic: "lock", at: [dockBtn("tablet"), "gutter"], cur: dockBtn("tablet"), click: 1, st: { panel: "tablet" } },
    { d: 2.4, cur: "#lockTask", click: 1, st: { lock: true } },

    { ch: "Opslaan", d: 6.2, cap: ["Opslaan", "Al je keuzes in één QR-code. Scan hem met de app, of kies Toepassen in deze browser."], ic: "qr", at: ["#cfgHalf", "left"], cur: "#bQr", click: 1, st0: { panel: null }, st: { drawer: true }, v: "scan" },
    { d: 3.4, cap: ["Nieuwe tablet?", "Hier installeer je de app voor Android of de extensie voor Windows."], ic: "download", at: ["#popApk", "right"], cur: "#bApk", click: 1, st0: { drawer: false }, st: { pop: "popApk" } },

    { ch: "Knoppen", d: 2.7, cap: ["Liggend of staand", "Bekijk het voorbeeld in beide standen."], ic: "rotate", at: ["#pvOrient", "top"], cur: orient("portrait"), click: 1, st0: { pop: null }, st: { orient: "portrait" } },
    { d: 1.9, cur: orient("landscape"), click: 1, st: { orient: "landscape" } },
    { d: 2.3, cap: ["Opnieuw beginnen", "Wist alles, na een bevestiging."], ic: "restart", at: ["#pvRestart", "top"], cur: "#pvRestart", spot: "#pvRestart" },
    { d: 2.9, cap: ["Inlezen", "Ga verder met een eerdere QR-code of een bestand."], ic: "import", at: ["#popImp", "right"], cur: "#bImp", click: 1, st: { pop: "popImp" } },
    { d: 2.6, cap: ["Voorbeeld", "De echte aanmeldsite met jouw stijl, in een los venster."], ic: "eye", at: ["#pvPortrait", "top"], cur: "#pvPortrait", spot: "#pvPortrait", st: { pop: null } },
    { d: 3, cap: ["Aan de slag", "Deze uitleg vind je terug onder het vraagteken."], ic: "check", at: ["#popHelp", "right"], cur: "#bHelp", click: 1, st: { pop: "popHelp" }, v: "slot" },
  ];

  const I = (s, x = "") => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" ${x}>${s}</svg>`;
  const ICONS = {
    wave: I('<rect x="8" y="10" width="32" height="24" rx="4"/><path d="M18 41h12"/><path class="a-pop" d="M20 17l10 5-10 5z" fill="currentColor"/>'),
    plug: I('<g class="a-slide"><path d="M6 24h9M15 16h6v16h-6zM21 20h4M21 28h4"/></g><path d="M42 24h-7M35 15h-3a4 4 0 0 0-4 4v10a4 4 0 0 0 4 4h3z"/>'),
    sync: I('<g class="a-spin"><path d="M38 24a14 14 0 0 1-25 8.600M10 24a14 14 0 0 1 25-8.600"/><path d="M35 8v8h-8M13 40v-8h8"/></g>'),
    eye: I('<g class="a-blink"><path d="M5 24s7-12 19-12 19 12 19 12-7 12-19 12S5 24 5 24z"/><circle class="a-look" cx="24" cy="24" r="5" fill="currentColor"/></g>'),
    tap: I('<rect x="6" y="9" width="36" height="26" rx="4"/><path d="M14 18h20"/><circle class="a-ring" cx="24" cy="27" r="5"/><circle cx="24" cy="27" r="2" fill="currentColor"/>'),
    calendar: I('<rect x="8" y="11" width="32" height="29" rx="4"/><path d="M8 20h32M17 7v7M31 7v7"/><g class="a-seq" stroke-width="5"><path d="M16 28h.01"/><path d="M24 28h.01"/><path d="M32 28h.01"/></g>'),
    people: I('<g class="a-hop"><circle cx="16" cy="16" r="6"/><path d="M6 38c0-7 4-11 10-11s10 4 10 11"/></g><g class="a-hop b"><circle cx="33" cy="18" r="5"/><path d="M32 28c6 0 10 3 10 10"/></g>'),
    check: I('<circle cx="24" cy="24" r="17"/><path class="a-draw" pathLength="1" d="M16 25l6 6 11-13"/>'),
    search: I('<g class="a-seek"><circle cx="21" cy="21" r="11"/><path d="M30 30l10 10"/></g>'),
    clock: I('<circle cx="24" cy="24" r="17"/><path class="a-hand" d="M24 24V12"/><path d="M24 24l7 4"/>'),
    form: I('<rect x="10" y="6" width="28" height="36" rx="4"/><g class="a-lines"><path pathLength="1" d="M17 16h14"/><path pathLength="1" d="M17 24h14"/></g><path class="a-pulse" d="M17 32h5"/>'),
    alert: I('<g class="a-shake"><path d="M24 7l18 32H6z"/><path d="M24 19v9M24 33.500h.01"/></g>'),
    sliders: I('<path d="M6 15h36M6 33h36"/><circle class="a-knob" cx="16" cy="15" r="5" fill="var(--uf-ink)"/><circle class="a-knob b" cx="32" cy="33" r="5" fill="var(--uf-ink)"/>'),
    palette: I('<path d="M24 6a18 18 0 1 0 0 36c3 0 4-2 4-4 0-3-2-3-2-6 0-2 2-4 4-4h5c4 0 7-3 7-7 0-9-8-15-18-15z"/><g class="a-hue" stroke-width="6"><path d="M15 23h.01" stroke="#f472b6"/><path d="M21 15h.01" stroke="#facc15"/><path d="M31 16h.01" stroke="#4ade80"/></g>'),
    lock: I('<rect x="10" y="21" width="28" height="20" rx="4"/><path class="a-lock" d="M16 21v-6a8 8 0 0 1 16 0v6"/><path d="M24 29v4"/>'),
    qr: I('<path d="M8 16V8h8M32 8h8v8M40 32v8h-8M16 40H8v-8"/><path d="M17 17h5v5h-5zM27 17h4M27 27h4v4M17 27v4h4"/><path class="a-scan" d="M8 24h32" stroke="#4ade80"/>'),
    download: I('<path class="a-drop" d="M24 7v20M15 19l9 9 9-9"/><path d="M8 32v8h32v-8"/>'),
    rotate: I('<rect class="a-turn" x="7" y="13" width="34" height="22" rx="4"/>'),
    restart: I('<g class="a-back"><path d="M10 24a14 14 0 1 0 5-10.700"/><path d="M10 8v9h9"/></g>'),
    import: I('<path d="M12 6h16l8 8v28H12z"/><path class="a-drop" d="M24 18v14M18 27l6 6 6-6"/>'),
  };
  const COLORS = ["#22c55e", "#60a5fa", "#facc15", "#f472b6", "#2dd4bf"];

  // Uitwerken: begintijden, hoofdstukken en de tijdlijn van standen.
  let BEATS, T, chs, states, ripples;
  function compile(hasExt) {
    BEATS = script(hasExt); T = 0; chs = []; states = []; ripples = [];
    let cap = null, cur = null, ic = null, at = null;
    for (const b of BEATS) {
      b.t = T; b.at0 = T + (b.click ? CLICK : 0);
      if (b.ch) chs.push({ name: b.ch, t: T });
      if (b.click) ripples.push(b.at0);
      if (b.st0) states.push({ t: T, st: b.st0 });
      if (b.st) states.push({ t: b.at0, st: b.st });
      if (b.v === "vlieg") states.push({ t: T + 2.6, st: { site: true } });
      if (b.type) for (let i = 1; i <= b.type.length; i++) states.push({ t: b.at0 + .1 + i * .11, st: { name: b.type.slice(0, i) } });
      if (b.keys) for (let i = 1; i <= b.keys.length; i++) states.push({ t: b.at0 + .5 + i * .3, st: { bd: b.keys.slice(0, i) } });
      b.cap = cap = b.cap || cap; b.ic = ic = b.ic || ic; b.at = at = b.at || at;
      b.curFrom = cur; b.curTo = cur = b.cur || cur;
      T += b.d;
    }
    chs.forEach((c, i) => c.end = i + 1 < chs.length ? chs[i + 1].t : T);
  }
  compile(false);

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
  const io = k => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, out = k => 1 - (1 - k) ** 3;
  /** 0→1 vanaf a in d seconden */
  const ramp = (t, a, d, e = out) => e(clamp((t - a) / d));
  const calm = matchMedia("(prefers-reduced-motion:reduce)");
  const mmss = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  const PLAY = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>', PAUSE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';

  let dlg, q, win, doc, t = 0, last = 0, playing = false, raf = 0, curBeat = null, applied = {}, chain = Promise.resolve(), wanted = "", rects = new Map(), qrDrawn = false, sz = { w: 0, h: 0 };

  /** Demo-antwoord van de aanmeldsite, met een getekend logo. */
  function demoSite() {
    const c = document.createElement("canvas"); c.width = c.height = 240;
    const g = c.getContext("2d"); g.fillStyle = "#0f766e"; g.beginPath(); g.roundRect(0, 0, 240, 240, 54); g.fill();
    g.strokeStyle = "#fff"; g.lineWidth = 20; g.lineCap = "round"; g.beginPath(); g.moveTo(120, 190); g.lineTo(120, 96); g.stroke();
    g.fillStyle = "#fff"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(120 + s * 38, 88, 44, 24, s * -.7, 0, 7); g.fill(); }
    return { ok: true, location: { id: 1, name: "Centrum" }, administration: "De Linde", licence: "Demo", user: "balie@voorbeeld.nl",
      settings: { color: "#0f766e", logo: c.toDataURL("image/png").split(",")[1], before: 120, after: 60, widCheck: false, useQrCode: true, showAppointmentTime: true, showDoctorName: true, showRoomName: true, showContactInfo: true, secondsOnScreen: 25 },
      welcome: { locationName: "Centrum", message: "Fijn dat u er bent" } };
  }

  function build() {
    dlg = document.createElement("dialog"); dlg.className = "uf"; dlg.tabIndex = -1; dlg.setAttribute("aria-label", "Uitleg van de generator");
    dlg.innerHTML = `
      <iframe title="Voorbeeld van de generator" inert tabindex="-1" aria-hidden="true"></iframe>
      <div class="uf-spot"></div>
      ${["Logo", "Naam", "Kleur", "Locatie"].map((n, i) => `<div class="uf-chip" aria-hidden="true"><i style="background:${COLORS[i]}"></i>${n}</div>`).join("")}
      ${COLORS.concat(COLORS, COLORS, COLORS).map(c => `<i class="uf-dot" style="background:${c}"></i>`).join("")}
      <div class="uf-phone" aria-hidden="true"><div><canvas width="200" height="200"></canvas><i></i><b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></b></div></div>
      <div class="uf-rip"></div>
      <div class="uf-say"><span class="uf-ico" aria-hidden="true"></span><div class="uf-txt" aria-live="polite"></div><div class="acts" hidden><button type="button" class="go">Aan de slag</button><button type="button" class="alt again">Opnieuw</button></div><i class="tip"></i></div>
      <svg class="uf-cur" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.500l15.200 9.200-6.700 1.500-3.600 6.100z" fill="#0f172a" stroke="#fff" stroke-width="1.600" stroke-linejoin="round"/></svg>
      <div class="uf-bar"><button type="button" class="uf-ic pp"></button><div class="uf-chs"></div><span class="uf-time"></span><button type="button" class="uf-ic uf-x" aria-label="Uitleg sluiten" title="Sluiten (Esc)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
    q = s => dlg.querySelector(s);
    q(".pp").onclick = () => t >= T ? seek(0) : play(!playing);
    q(".again").onclick = () => { dlg.focus(); seek(0); };
    q(".go").onclick = q(".uf-x").onclick = () => dlg.close();
    dlg.addEventListener("close", stop);
    dlg.addEventListener("keydown", e => {
      e.stopPropagation();   // de sneltoetsen van de pagina eronder blijven stil
      if (e.key === " " && e.target.tagName !== "BUTTON") { e.preventDefault(); q(".pp").click(); }
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault(); const i = chs.findLastIndex(c => c.t <= t + .01);
        seek(e.key === "ArrowRight" ? (chs[i + 1] || { t: T }).t : chs[t - chs[i].t > 2 ? i : Math.max(0, i - 1)].t);
      }
    });
    dlg.addEventListener("click", e => e.stopPropagation());
    document.body.appendChild(dlg);
  }
  function buildChapters() {
    q(".uf-chs").textContent = "";
    for (const c of chs) {
      const b = document.createElement("button"); b.type = "button"; b.className = "uf-ch"; b.style.flex = `${c.end - c.t} 1 0`; b.title = c.name;
      b.innerHTML = "<i><b></b></i>"; b.setAttribute("aria-label", "Naar " + c.name); b.onclick = () => seek(c.t); c.el = b; q(".uf-chs").appendChild(b);
    }
  }

  /** Het element bij een selector; "pv:" zoekt in het tabletvoorbeeld. */
  const find = sel => { if (!sel || !doc) return null; if (!sel.startsWith("pv:")) return doc.querySelector(sel); const p = doc.getElementById("pv").contentDocument; return p && p.querySelector(sel.slice(3)); };
  /** Plek van een onderdeel op het scherm; is het (nog) niet zichtbaar, dan de laatst bekende plek. */
  function rect(sel) {
    const e = find(sel); let r = e && e.getBoundingClientRect();
    if (r && r.width) {
      let o = { x: r.left, y: r.top, w: r.width, h: r.height };
      if (sel.startsWith("pv:")) { const f = doc.getElementById("pv").getBoundingClientRect(), k = f.width / doc.getElementById("pv").offsetWidth; o = { x: f.left + o.x * k, y: f.top + o.y * k, w: o.w * k, h: o.h * k }; }
      rects.set(sel, o);
    }
    return rects.get(sel) || null;
  }
  const visible = sel => { const e = find(sel); return !!e && e.getBoundingClientRect().width > 0 && e.checkVisibility({ visibilityProperty: true }); };
  const tablet = () => rect("#screen") || { x: sz.w * .3, y: 40, w: sz.w * .6, h: sz.h * .6 };
  const aim = sel => { const r = rect(sel); return r ? { x: r.x + Math.min(r.w * .5, 130), y: r.y + Math.min(r.h * .55, 400) } : { x: sz.w * .55, y: sz.h * .6 }; };

  /** De pagina in de stand van tijdstip t zetten; alleen de verschillen, na elkaar. */
  function sync() {
    if (!win) return;
    const s = { ...START, ext: hasExt }; for (const c of states) if (c.t <= t) Object.assign(s, c.st);
    const key = JSON.stringify(s); if (key === wanted) return; wanted = key;
    const w = win;
    chain = chain.then(async () => {
      for (const k of Object.keys(START)) if (w === win && s[k] !== applied[k]) {
        const was = applied[k]; applied[k] = s[k];
        await w.AK_FILM.set[k](k === "site" ? (s.site ? demoSite() : null) : s[k]);
        if (w === win && playing && !calm.matches) enliven(k, s[k], was);
      }
    }).catch(e => console.error("Uitlegfilm:", e));
  }
  /** Kleine beweging in het tabletvoorbeeld bij een wijziging. */
  function enliven(k, v, was) {
    const pv = doc.getElementById("pv").contentDocument, app = pv && pv.getElementById("app"); if (!app) return;
    if (k === "tab") {
      if (v === "notfound" || v === "error") app.animate([0, -14, 12, -8, 5, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 520, easing: "ease-out" });
      else app.animate([{ opacity: 0, transform: "translateY(26px)" }, { opacity: 1, transform: "none" }], { duration: 460, easing: "cubic-bezier(.2,.8,.2,1)" });
    } else if (k === "bd" && v.length > was.length) {
      const e = pv.querySelector(`[data-sim="key"][data-k="${v.at(-1)}"]`);
      if (e) e.animate([{ transform: "scale(.86)", backgroundColor: "#60a5fa" }, { transform: "none" }], { duration: 320, easing: "ease-out" });
    } else if (k === "site" || k === "style" || k === "pattern" || k === "bg") app.animate([{ transform: "scale(.985)", opacity: .55 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
    else if (k === "orient") doc.getElementById("frame").animate([{ transform: `rotate(${v === "portrait" ? -9 : 9}deg) scale(.92)`, opacity: .4 }, { transform: "none", opacity: 1 }], { duration: 560, easing: "cubic-bezier(.2,.8,.2,1)" });
  }

  function draw() {
    if (!dlg || !win) return;
    sz = { w: dlg.clientWidth, h: dlg.clientHeight };
    const b = BEATS.findLast(x => x.t <= t) || BEATS[0], u = t - b.t, still = calm.matches;
    if (b !== curBeat) enter(b);
    // licht op een onderdeel
    const sp = q(".uf-spot"), sr = b.spot && visible(b.spot) && rect(b.spot), breathe = still ? 0 : Math.sin(u * 4) * 2;
    sp.style.opacity = sr ? ramp(u, b.click && b.spot !== "#extCard" ? CLICK + .3 : .4, .4) * (1 - ramp(u, b.d - .3, .3)) : 0;
    sp.classList.toggle("dim", !!b.dim);
    if (sr) { const p = 5 + breathe; Object.assign(sp.style, { left: sr.x - p + "px", top: sr.y - p + "px", width: sr.w + 2 * p + "px", height: sr.h + 2 * p + "px" }); }
    // cursor: licht gebogen baan, kleine druk bij een klik
    const c = q(".uf-cur"), from = aim(b.curFrom || "pv:#app"), to = aim(b.curTo), mv = b.cur ? (still ? 1 : ramp(u, .1, .75, io)) : 1, bow = Math.sin(mv * Math.PI) * Math.min(70, Math.hypot(to.x - from.x, to.y - from.y) * .13);
    const near = ripples.findLast(r => r <= t + .1), dt = near === undefined ? 9 : t - near, press = dt > -.1 && dt < .15 ? .8 : 1;
    c.style.transform = `translate(${lerp(from.x, to.x, mv)}px,${lerp(from.y, to.y, mv) - bow}px) rotate(${-bow * .18}deg) scale(${press})`;
    c.style.opacity = ramp(t, .3, .5);
    const rp = q(".uf-rip"), rk = clamp(dt / .55); rp.style.opacity = dt >= 0 && rk < 1 ? 1 - rk : 0;
    if (rk < 1) { const p = aim(b.curTo); rp.style.left = p.x + "px"; rp.style.top = p.y + "px"; rp.style.transform = `scale(${.3 + out(rk) * .9})`; }
    fly(b, u); party(b, u); phone(b, u); place(b);
    for (const h of chs) { h.el.firstChild.firstChild.style.transform = `scaleX(${clamp((t - h.t) / (h.end - h.t))})`; const on = t >= h.t && (t < h.end || h.end === T); if (on !== h.el.hasAttribute("aria-current")) on ? h.el.setAttribute("aria-current", "step") : h.el.removeAttribute("aria-current"); }
    q(".uf-time").textContent = mmss(t) + " / " + mmss(T);
  }

  /** Nieuwe beat: ballon vullen en het onderdeel in beeld halen (smalle schermen scrollen). */
  function enter(b) {
    const old = curBeat; curBeat = b;
    const e = find(b.cur || b.spot);
    if (e && !(b.cur || "").startsWith("pv:")) { const r = e.getBoundingClientRect(); if (r.width && (r.top < 0 || r.bottom > sz.h || r.left < 0 || r.right > sz.w)) e.scrollIntoView({ block: "nearest", inline: "nearest" }); }
    q(".uf-say .acts").hidden = b.v !== "slot";
    if (old && old.cap === b.cap) return;
    const box = q(".uf-txt"), h = document.createElement("h3"), p = document.createElement("p"); h.textContent = b.cap[0]; p.textContent = b.cap[1]; box.replaceChildren(h, p);
    q(".uf-ico").innerHTML = ICONS[b.ic];
    if (!calm.matches) q(".uf-say").animate([{ scale: ".94" }, { scale: "1.015", offset: .6 }, { scale: "1" }], { duration: 380, easing: "ease-out" });
  }

  /** De ballon staat naast het onderdeel en schuift mee (overgang in de css). */
  function place(b) {
    const s = q(".uf-say"), tip = q(".uf-say .tip"), w = s.offsetWidth, h = s.offsetHeight, G = 18, M = 10; let [sel, side] = b.at;
    const r = rect(sel); if (!r) return;
    const bar = q(".uf-bar").getBoundingClientRect(), narrow = sz.w <= 900; let x, y;
    if (narrow) { x = (sz.w - w) / 2; y = r.y + r.h / 2 < sz.h / 2 ? sz.h - h - M : bar.bottom + M; side = "geen"; }
    else if (side === "gutter") { const a = doc.getElementById("aside").getBoundingClientRect(), p = doc.querySelector(".panel.open"); x = a.left + 12; y = (p ? p.getBoundingClientRect().top : r.y) - h - G; }
    else if (side === "top") { x = r.x + r.w / 2 - 34; y = r.y - h - G; }
    else if (side === "left") { x = r.x - w - G * 2; y = r.y + 40; }
    else { x = r.x + r.w + G; y = r.y + Math.min(r.h, 120) / 2 - h / 2; }
    x = clamp(x, M, sz.w - w - M); y = clamp(y, M, sz.h - h - M);
    s.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; s.style.opacity = 1;
    s.dataset.side = side;
    if (side === "right" || side === "left") tip.style.top = clamp(r.y + Math.min(r.h, 120) / 2 - y, 18, h - 18) + "px";
    else tip.style.top = "";
    tip.style.left = side === "top" ? clamp(r.x + r.w / 2 - x, 18, w - 18) + "px" : "";
  }

  /** Uitgelezen gegevens vliegen van de groene balk naar de tablet. */
  function fly(b, u) {
    const on = b.v === "vlieg", s = on && (rect("#extBar") || rect("#extCard") || { x: 0, y: 80, w: 240, h: 30 }), d = on && tablet(), goal = [[.5, .22], [.6, .42], [.35, .68], [.5, .5]];
    dlg.querySelectorAll(".uf-chip").forEach((c, i) => {
      if (!on) { c.style.opacity = 0; return; }
      const a = .9 + i * .32, k = ramp(u, a, 1.1, io), x = lerp(s.x + s.w / 2, d.x + d.w * goal[i][0], k), y = lerp(s.y + s.h / 2, d.y + d.h * goal[i][1], k) - Math.sin(k * Math.PI) * 60;
      c.style.opacity = ramp(u, a, .2) * (1 - ramp(u, a + 1.05, .25)); c.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${.7 + Math.sin(k * Math.PI) * .5})`;
    });
  }
  /** Aangemeld: een klein beetje feest. */
  function party(b, u) {
    const on = b.v === "feest" && !calm.matches, f = u - CLICK - .15, k = clamp(f / 1.5), d = on && tablet();
    dlg.querySelectorAll(".uf-dot").forEach((e, i, all) => {
      if (!on || f < 0 || k >= 1) { e.style.opacity = 0; return; }
      const a = i / all.length * Math.PI * 2 + i, R = d.h * (.18 + (i * 37 % 10) / 28);
      e.style.opacity = 1 - k ** 2; e.style.transform = `translate(${d.x + d.w / 2 + Math.cos(a) * R * 1.5 * out(k)}px,${d.y + d.h * .4 + Math.sin(a) * R * out(k) + 130 * k * k}px) rotate(${k * 400 + i * 40}deg)`;
    });
  }
  /** Een telefoon-formaat tablet scant de QR-code in de lade. */
  function phone(b, u) {
    const e = q(".uf-phone"), r = b.v === "scan" && rect("#qr"); if (!r) { e.style.opacity = 0; qrDrawn = false; return; }
    const inn = ramp(u, 2, .9), ok = ramp(u, 4.4, .4);
    e.style.opacity = visible("#qr") ? inn * (1 - ramp(u, b.d - .4, .35)) : 0;
    e.style.transform = `translate(${r.x - 96 - (1 - inn) * 160}px,${r.y + r.h - 130}px) rotate(${-8 + inn * 4}deg)`;
    if (!qrDrawn && u > 1.6) { const g = e.querySelector("canvas").getContext("2d"); g.clearRect(0, 0, 200, 200); g.drawImage(doc.getElementById("qr"), 0, 0, 200, 200); qrDrawn = true; }
    e.querySelector("i").style.transform = `translateY(${(.5 - .5 * Math.cos((u - 2.6) * 4)) * 96}px)`;
    e.querySelector("b").style.transform = `scale(${ok})`;
  }

  /** De balk staat rechts naast de knop Opslaan; past dat niet, dan bovenin. */
  function layout() {
    if (!win) return;
    const r = rect("#bQr"), room = r && innerWidth > 900 ? innerWidth - r.x - r.w - 28 : 0, bar = q(".uf-bar");
    bar.classList.toggle("top", room < 230); bar.style.width = room < 230 ? "" : Math.min(room, 460) + "px";
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (playing) { t = Math.min(T, t + Math.min(.1, (now - last) / 1000)); if (t >= T) play(false); }
    last = now; sync(); draw();
  }
  function play(on) { playing = on; dlg.classList.toggle("stil", !on && t < T); const p = q(".pp"); p.innerHTML = on ? PAUSE : PLAY; p.setAttribute("aria-label", on ? "Pauze" : "Afspelen"); p.title = (on ? "Pauze" : "Afspelen") + " (spatie)"; }
  function seek(to) { t = clamp(to, 0, T); play(t < T); }

  let hasExt = false, onReady = null;
  /** o.hasExt: extensie actief op deze pagina; o.ready: de film ligt over de pagina heen; o.fail: laden lukte niet. */
  function open(o = {}) {
    if (!dlg) build();
    if (dlg.open) return;
    hasExt = !!o.hasExt; onReady = o.ready; compile(hasExt); buildChapters();
    t = 0; curBeat = null; applied = { ...START, pop: null }; wanted = ""; rects.clear(); win = doc = null; dlg.classList.remove("on"); q(".uf-say").style.opacity = 0;
    play(false); dlg.showModal(); dlg.focus(); addEventListener("resize", layout);
    const f = q("iframe");
    f.onload = async () => {
      const w = f.contentWindow;
      if (!w.AK_FILM || !w.AK_FILM.ready) { dlg.close(); if (o.fail) o.fail(); return; }
      win = w; doc = f.contentDocument;
      // Vaste beginstand: een eerste bezoek opent zelf al een paneel.
      w.AK_FILM.set.panel(null); w.AK_FILM.set.pop(null); sync(); await chain;
      setTimeout(() => {
        if (!dlg.open || win !== w) return;
        layout(); draw(); dlg.classList.add("on"); last = performance.now(); play(true); raf = requestAnimationFrame(frame);
        setTimeout(() => { if (onReady) onReady(); }, 400);
      }, 350);
    };
    f.src = "index.html?film=1";
  }
  function stop() { cancelAnimationFrame(raf); play(false); removeEventListener("resize", layout); win = doc = null; dlg.classList.remove("on"); q("iframe").onload = null; q("iframe").src = "about:blank"; }

  return { open, seek, get duration() { return T; }, get chapters() { return chs.map(c => ({ name: c.name, t: c.t })); }, get time() { return t; }, pause: () => play(false) };
})();
