"use strict";
/*
 * Uitlegfilm van de generator (knop "Bekijk de uitleg" in de help).
 *
 * De film speelt op de echte pagina: index.html?film=1 in een frame van 1600×900, met demogegevens en eigen geheugen
 * (zie AK_FILM in index.html). Verandert de generator, dan verandert de film dus mee. Hieroverheen liggen de camera
 * (zoom), de cursor, het licht op een onderdeel en de bijschriften.
 *
 * BEATS is het script. Per beat:
 *   d     duur in seconden          ch   begin van een hoofdstuk (naam in de balk)
 *   cap   [kop, zin]                cam  uitsnede [x, y, b, h] in pixels van het frame; null = alles
 *   cur   cursor gaat hierheen      click  klik; st geldt dan vanaf de klik
 *   st    stand van de pagina       spot  licht op dit onderdeel        v  getekende laag (titel, site, tablet, slot)
 * De tijden in BEATS zijn op normaal tempo; SPEED speelt alles sneller af.
 * Alles volgt uit de tijd t, zodat pauzeren en spoelen altijd kloppen.
 */
window.akUitleg = (() => {
  const W = 1600, H = 900, SIDE = [0, 0, 760, 428], CLICK = 1.15, SPEED = 1.3;
  const tabBtn = t => `.tabs button[data-tab="${t}"]`, dockBtn = p => `#dock [data-p="${p}"]`;
  const START = { ext: false, site: false, detail: false, pop: null, apk: "android", tab: "start", panel: null, name: "", style: "uit", bg: "", pattern: "none", room: true, lock: false, drawer: false };

  const BEATS = [
    { ch: "Begin", d: 4, v: "title", cap: ["", ""], cam: null },

    { ch: "Downloaden", d: 4, cap: ["Downloads staan linksboven", "Voor de Android-app en voor de extensie op Windows."], cam: SIDE, cur: "#bApk", click: 1, st: { pop: "popApk" } },
    { d: 5, cap: ["Android: installeer de app", "Scan de code met de tablet, of open de downloadknop op de tablet."], cam: [180, 0, 720, 405], spot: "#apkHalf .apkRow" },
    { d: 2.5, spot: "#apkMain", cur: "#apkMain" },
    { d: 3.5, cap: ["Windows: installeer de extensie", "Voor Chrome en Edge, via de Chrome Web Store."], cam: [130, 0, 880, 495], cur: '#apkTabs [data-t="windows"]', click: 1, st: { apk: "windows" } },
    { d: 3.5, spot: "#winMain", cur: "#winMain" },

    { ch: "Extensie", d: 4.5, cap: ["Blauw blok? Dan ontbreekt de extensie", "Installeer hem met deze knop. De pagina merkt het vanzelf."], cam: SIDE, st: { pop: null }, spot: "#extCard", cur: "#extInstall" },
    { d: 4.5, cap: ["Groen? Dan is de extensie geladen", "Deze pagina kan nu de aanmeldsite uitlezen."], st: { ext: true }, spot: "#extBar" },

    { ch: "Aanmeldsite", d: 5, cap: ["Log in op de aanmeldsite", "Kies je licentie en locatie, en kom terug naar deze pagina."], cam: null, v: "site" },
    { d: 5.5, cap: ["De instellingen komen vanzelf over", "Naam, logo, kleur en velden. De extensie leest alleen, en wijzigt niets."], v: "fly" },
    { d: 1.8, st: { site: true }, v: "land" },
    { d: 6, cap: ["Controleer wat is uitgelezen", "Klik op de groene balk. Iets veranderd op de site? Lees opnieuw uit."], cam: [0, 0, 1100, 619], cur: "#extBar", click: 1, st: { detail: true }, spot: "#extDetail" },

    { ch: "Schermen", d: 4.5, cap: ["Links staan alle schermen", "Klik er een aan en zie wat de patiënt ziet."], cam: null, st: { detail: false }, spot: "#pvTabs" },
    { d: 2.8, cur: tabBtn("birthday"), click: 1, st: { tab: "birthday" } },
    { d: 2.8, cur: tabBtn("gender"), click: 1, st: { tab: "gender" } },
    { d: 3, cap: ["Vinkjes bepalen wat zichtbaar is", "Haal er een weg en het voorbeeld verandert mee."], cur: tabBtn("done"), click: 1, st: { tab: "done" } },
    { d: 3.5, cam: [0, 60, 1240, 698], cur: "#pvApR", click: 1, st: { room: false } },
    { d: 4, cap: ["Ook de meldingen kun je bekijken", "Niet gevonden, te laat of niet compleet."], cam: null, cur: tabBtn("notfound"), click: 1, st: { tab: "notfound" } },

    { ch: "Instellen", d: 3.5, cap: ["Onderin stel je alles in", "Drie tegels, van links naar rechts."], st: { tab: "start" }, spot: "#dock", cur: dockBtn("algemeen") },
    { d: 3, cap: ["Algemeen", "Naam van de tablet, beheer-PIN, formaat en talen."], cam: [300, 169, 1300, 731], cur: dockBtn("algemeen"), click: 1, st: { panel: "algemeen" } },
    { d: 3, cur: "#name", click: 1, type: "Wachtkamer 1" },
    { d: 3, cap: ["Stijl", "Kies een vormgeving, een achtergrond en een patroon."], cur: dockBtn("stijl"), click: 1, st: { panel: "stijl" } },
    { d: 2.8, cur: '#styleTiles [data-style="premium"]', click: 1, st: { style: "premium" } },
    { d: 2.6, cur: '#bgSwatches [data-c="#eaf5ee"]', click: 1, st: { bg: "#eaf5ee" } },
    { d: 2.8, cur: '#patTiles [data-p="waves"]', click: 1, st: { pattern: "waves" } },
    { d: 3, cap: ["Android-tablet", "Account, scherm vastzetten en updates. Alleen voor de app."], cur: dockBtn("tablet"), click: 1, st: { panel: "tablet" } },
    { d: 3, cur: "#lockTask", click: 1, st: { lock: true } },

    { ch: "Opslaan", d: 4, cap: ["Als laatste: Opslaan", "Al je keuzes zitten nu in één QR-code."], cam: null, st: { panel: null }, cur: "#bQr", click: 1, st2: { drawer: true } },
    { d: 4.5, cap: ["Op deze computer", "Toepassen in deze browser. Meer is niet nodig."], cam: [700, 180, 900, 506], spot: "#extApply", cur: "#extApply" },
    { d: 11, cap: ["Op een Android-tablet", "Tik 5 keer linksonder, kies een PIN en scan de QR-code."], cam: null, spot: "#cfgHalf .qrTile", v: "tablet" },
    { d: 3, v: "end", cap: ["", ""] },
  ];
  // Uitwerken: begintijden, hoofdstukken, tijdlijn van standen en camera.
  let T = 0; const chs = [], states = [], ripples = [];
  let cap = null, cam = null, cur = null;
  for (const b of BEATS) {
    b.t = T; b.at = T + (b.click ? CLICK : 0);
    if (b.ch) chs.push({ name: b.ch, t: T });
    if (b.click) ripples.push(b.at);
    if (b.st) states.push({ t: b.st2 ? T : b.at, st: b.st });
    if (b.st2) states.push({ t: b.at, st: b.st2 });
    if (b.type) for (let i = 1; i <= b.type.length; i++) states.push({ t: b.at + .1 + i * .09, st: { name: b.type.slice(0, i) } });
    b.cap = cap = b.cap || cap;
    b.camFrom = cam; b.cam = cam = b.cam === undefined ? cam : b.cam;
    b.curFrom = cur; b.curTo = cur = b.cur || cur;
    T += b.d;
  }
  chs.forEach((c, i) => c.end = i + 1 < chs.length ? chs[i + 1].t : T);
  const SITE_BEAT = BEATS.find(b => b.v === "site"), FLY = BEATS.find(b => b.v === "fly"), LAND = BEATS.find(b => b.v === "land");

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
  const io = k => k < .5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2, out = k => 1 - (1 - k) ** 3;
  /** 0→1 vanaf a in d seconden */
  const ramp = (t, a, d, e = out) => e(clamp((t - a) / d));
  const calm = matchMedia("(prefers-reduced-motion:reduce)");
  const mmss = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  const PLAY = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>', PAUSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';

  let dlg, q, win, doc, S = 1, vw = 0, vh = 0, t = 0, last = 0, playing = false, raf = 0, curCap = null, applied = {}, chain = Promise.resolve(), wanted = "", rects = new Map(), qrDrawn = false;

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
      <div class="uf-view">
        <iframe title="Voorbeeld van de generator" inert tabindex="-1" aria-hidden="true"></iframe>
        <div class="uf-veil"></div><div class="uf-spot"></div>
        <div class="uf-site" aria-hidden="true"><div class="top"><i></i><i></i><i></i><b>Aanmeldsite</b></div>
          <div class="row"><span>Ingelogd</span><em></em><span class="ok">✓</span></div>
          <div class="row"><span>Licentie</span><em>Demo</em><span class="ok">✓</span></div>
          <div class="row"><span>Administratie</span><em>De Linde</em><span class="ok">✓</span></div>
          <div class="row"><span>Locatie</span><em>Centrum</em><span class="ok">✓</span></div></div>
        ${[["Naam", "#0f172a"], ["Logo", "#0f766e"], ["Kleur", "#0f766e"], ["Velden", "#2563eb"], ["Welkomstbericht", "#b45309"]].map(c => `<div class="uf-chip" style="--c:${c[1]}" aria-hidden="true"><i></i>${c[0]}</div>`).join("")}
        <div class="uf-tab" aria-hidden="true"><div class="scr">
          <div class="p home"><b>Welkom</b><small>De aanmeldsite, zoals hij is</small><span class="btn">Aanmelden</span><span class="tap"></span></div><span class="cnt"></span>
          <div class="p pin" style="background:#fff"><b>Kies een PIN</b><div class="dots"><i></i><i></i><i></i><i></i></div></div>
          <div class="p scan"><div class="vf"><canvas width="340" height="340"></canvas><i></i></div><small>Instel-QR-code scannen</small></div>
          <div class="p done"><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><b>De tablet is ingesteld</b><small>Wachtkamer 1</small></div>
        </div></div>
        <div class="uf-rip"></div>
        <svg class="uf-cur" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.5l15.2 9.2-6.7 1.5-3.6 6.1z" fill="#0f172a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>
        <div class="uf-card title"><h2>Van aanmeldsite naar tablet</h2><p>Zo stel je de aanmeldkiosk in, van download tot QR-code.</p></div>
        <div class="uf-card end"><h2>Klaar om te beginnen</h2><p>Deze uitleg vind je terug onder het vraagteken linksonder.</p><div class="acts"><button type="button" class="go">Aan de slag</button><button type="button" class="alt again">Opnieuw bekijken</button></div></div>
        <div class="uf-load">Uitleg laden…</div>
      </div>
      <div class="uf-cap" aria-live="polite"></div>
      <div class="uf-bar"><button type="button" class="uf-ic pp"></button><div class="uf-chs"></div><span class="uf-time"></span></div>
      <button type="button" class="uf-ic uf-x" aria-label="Uitleg sluiten" title="Sluiten (Esc)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
    q = s => dlg.querySelector(s);
    for (const c of chs) {
      const b = document.createElement("button"); b.type = "button"; b.className = "uf-ch"; b.style.flex = `${c.end - c.t} 1 0`;
      b.innerHTML = "<i><b></b></i><span></span>"; b.lastChild.textContent = c.name; b.setAttribute("aria-label", "Naar " + c.name); b.onclick = () => seek(c.t); c.el = b; q(".uf-chs").appendChild(b);
    }
    q(".pp").onclick = () => t >= T ? seek(0) : play(!playing);
    q(".again").onclick = () => seek(0);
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

  function layout() {
    const w = innerWidth, h = innerHeight, small = w < 760, capH = small ? 130 : clamp(h * .13, 92, 140), foot = 74, top = small ? 64 : 24, side = small ? 12 : 72;
    S = Math.min((w - 2 * side) / W, (h - top - capH - foot) / H); vw = W * S; vh = H * S;
    const y = top + Math.max(0, (h - top - capH - foot - vh) / 2);
    Object.assign(q(".uf-view").style, { width: vw + "px", height: vh + "px", left: (w - vw) / 2 + "px", top: y + "px", fontSize: 13 * S + "px" });
    q(".uf-cap").style.top = y + vh + clamp(h * .018, 10, 22) + "px";
    draw();
  }

  /** Plek van een onderdeel in het frame; is het (nog) niet zichtbaar, dan de laatst bekende plek. */
  function rect(sel) {
    const e = sel && doc && doc.querySelector(sel), r = e && e.getBoundingClientRect();
    if (r && r.width) rects.set(sel, { x: r.left, y: r.top, w: r.width, h: r.height });
    return rects.get(sel) || null;
  }
  const visible = sel => { const e = doc && doc.querySelector(sel); return !!e && e.getBoundingClientRect().width > 0 && e.checkVisibility({ visibilityProperty: true }); };
  const view = c => { if (!c) return { x: W / 2, y: H / 2, z: 1 }; const z = Math.min(W / c[2], H / c[3]); return { x: clamp(c[0] + c[2] / 2, W / 2 / z, W - W / 2 / z), y: clamp(c[1] + c[3] / 2, H / 2 / z, H - H / 2 / z), z }; };
  const aim = sel => { const r = rect(sel); return r ? { x: r.x + Math.min(r.w * .5, 150), y: r.y + r.h * .55 } : { x: W * .55, y: H * .6 }; };

  /** De pagina in de stand van tijdstip t zetten; alleen de verschillen, na elkaar. */
  function sync() {
    if (!win) return;
    const s = { ...START }; for (const c of states) if (c.t <= t) Object.assign(s, c.st);
    const key = JSON.stringify(s); if (key === wanted) return; wanted = key;
    const w = win;
    chain = chain.then(async () => {
      for (const k of Object.keys(START)) if (w === win && s[k] !== applied[k]) { applied[k] = s[k]; await w.AK_FILM.set[k](k === "site" ? (s.site ? demoSite() : null) : s[k]); }
    }).catch(e => console.error("Uitlegfilm:", e));
  }

  function draw() {
    if (!dlg) return;
    const b = BEATS.findLast(x => x.t <= t) || BEATS[0], u = t - b.t, still = calm.matches;
    // camera
    const A = view(b.camFrom), B = view(b.cam), k = still ? 1 : ramp(u, 0, 1.3, io), z = Math.exp(lerp(Math.log(A.z), Math.log(B.z), k));
    const kk = A.z === B.z ? k : (z - A.z) / (B.z - A.z), cx = clamp(lerp(A.x, B.x, kk), W / 2 / z, W - W / 2 / z), cy = clamp(lerp(A.y, B.y, kk), H / 2 / z, H - H / 2 / z);
    const m = S * z, ox = vw / 2 - cx * m, oy = vh / 2 - cy * m, X = x => ox + x * m, Y = y => oy + y * m;
    q("iframe").style.transform = `translate(${ox}px,${oy}px) scale(${m})`;
    // licht op een onderdeel
    const sp = q(".uf-spot"), sr = b.spot && visible(b.spot) && rect(b.spot), late = b.click ? CLICK + .35 : .9;
    sp.style.opacity = sr ? ramp(u, late, .4) * (1 - ramp(u, b.d - .35, .35)) : 0;
    if (sr) Object.assign(sp.style, { left: X(sr.x - 7) + "px", top: Y(sr.y - 7) + "px", width: (sr.w + 14) * m + "px", height: (sr.h + 14) * m + "px" });
    // cursor: licht gebogen baan, kleine druk bij een klik
    const c = q(".uf-cur"), from = aim(b.curFrom), to = aim(b.curTo), mv = b.cur ? (still ? 1 : ramp(u, .15, .85, io)) : 1, bow = Math.sin(mv * Math.PI) * Math.min(60, Math.hypot(to.x - from.x, to.y - from.y) * .12);
    const near = ripples.findLast(r => r <= t + .1), dt = near === undefined ? 9 : t - near, press = dt > -.1 && dt < .15 ? .84 : 1;
    c.style.transform = `translate(${X(lerp(from.x, to.x, mv))}px,${Y(lerp(from.y, to.y, mv) - bow)}px) scale(${press * clamp(S * 1.15, .55, 1.3)})`;
    c.style.opacity = b.curTo && !b.v ? 1 : 0;
    const rp = q(".uf-rip"), rk = clamp(dt / .55); rp.style.opacity = dt >= 0 && rk < 1 && !b.v ? 1 - rk : 0;
    if (rk < 1) { const p = aim(b.curTo); rp.style.left = X(p.x) + "px"; rp.style.top = Y(p.y) + "px"; rp.style.transform = `scale(${.3 + out(rk) * .9})`; }
    drawSite(X, Y); drawTablet(b, u);
    q(".uf-veil").style.opacity = b.v === "site" ? ramp(u, 0, .5) : b.v === "fly" ? 1 - .75 * ramp(u, 0, .8) : b.v === "land" ? .25 * (1 - ramp(u, 0, .5)) : 0;
    // titel en slot
    for (const n of ["title", "end"]) {
      const e = q(".uf-card." + n), on = b.v === n, o = !on ? 0 : n === "title" ? 1 - ramp(u, b.d - .7, .7) : ramp(u, 0, .6);
      e.style.opacity = o; e.style.visibility = o > .01 ? "visible" : "hidden";
      e.firstElementChild.style.transform = still ? "" : n === "title" ? `scale(${.96 + .04 * ramp(u, 0, 1.4)})` : `translateY(${(1 - ramp(u, 0, .7)) * 24}px)`;
    }
    // bijschrift
    if (curCap !== b.cap) {
      curCap = b.cap; const box = q(".uf-cap"); box.textContent = "";
      if (b.cap[0]) {
        const h = document.createElement("h3"), p = document.createElement("p");
        b.cap[0].split(" ").forEach((w, i, all) => { const s = document.createElement("span"); s.className = "w"; s.textContent = w + (i < all.length - 1 ? " " : ""); s.style.animationDelay = i * .045 + "s"; h.appendChild(s); if (i < all.length - 1) h.appendChild(document.createElement("wbr")); });
        p.textContent = b.cap[1]; box.append(h, p);
      }
    }
    for (const h of chs) { h.el.firstChild.firstChild.style.transform = `scaleX(${clamp((t - h.t) / (h.end - h.t))})`; const on = t >= h.t && t < h.end; if (on !== h.el.hasAttribute("aria-current")) on ? h.el.setAttribute("aria-current", "step") : h.el.removeAttribute("aria-current"); }
    q(".uf-time").textContent = mmss(t / SPEED) + " / " + mmss(T / SPEED);
  }

  /** De aanmeldsite schuift in; daarna vliegen de instellingen naar de groene balk. */
  function drawSite(X, Y) {
    const e = q(".uf-site"), on = t >= SITE_BEAT.t && t < LAND.t + LAND.d, u = t - SITE_BEAT.t, f = t - FLY.t;
    const inn = ramp(u, .3, .8), away = ramp(t, LAND.t, .7);
    e.style.opacity = on ? inn * (1 - away) : 0; e.style.transform = `translate(${(1 - inn + away) * 12}%,0)`;
    e.querySelectorAll(".ok").forEach((o, i) => o.style.transform = `scale(${ramp(u, 1.1 + i * .55, .35)})`);
    const goal = rect("#extBar") || { x: 20, y: 80, w: 240, h: 32 }, gx = X(goal.x + goal.w / 2), gy = Y(goal.y + goal.h / 2);
    dlg.querySelectorAll(".uf-chip").forEach((c, i) => {
      const a = .4 + i * .75, k = ramp(f, a, 1.25, io), show = f > a - .3 && f < a + 1.3 && t < LAND.t + .3;
      const x0 = vw * .66, y0 = vh * (.26 + i * .07), x = lerp(x0, gx, k), y = lerp(y0, gy, k) - Math.sin(k * Math.PI) * vh * .1;
      c.style.opacity = show ? ramp(f, a - .3, .3) * (1 - ramp(f, a + 1.05, .2)) : 0;
      c.style.fontSize = 17 * S + "px"; c.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${1 - .45 * k})`;
    });
  }

  /** 5 keer tikken, PIN, scannen, klaar. */
  function drawTablet(b, u) {
    const e = q(".uf-tab"), on = b.v === "tablet"; if (!on) { e.style.opacity = 0; qrDrawn = false; return; }
    const inn = ramp(u, .2, .8); e.style.opacity = inn * (1 - ramp(u, b.d - .3, .3)); e.style.transform = `translateY(${(1 - inn) * 14}%)`;
    const P = (n, a, z) => q(".uf-tab ." + n).style.opacity = ramp(u, a, .35) * (1 - ramp(u, z, .35));
    P("home", 0, 3.9); P("pin", 3.9, 5.9); P("scan", 5.9, 8.4); P("done", 8.4, 99);
    const n = Math.floor((u - 1.4) / .42), f = ((u - 1.4) % .42) / .42, tap = q(".uf-tab .tap"), live = u > 1.4 && n < 5;
    tap.style.opacity = live ? 1 - f : 0; tap.style.transform = `scale(${.5 + f * .6})`;
    const cnt = q(".uf-tab .cnt"); cnt.textContent = clamp(n + 1, 1, 5) + "×"; cnt.style.opacity = u > 1.4 && u < 3.9 ? 1 : 0;
    dlg.querySelectorAll(".uf-tab .dots i").forEach((d, i) => d.classList.toggle("f", u > 4.4 + i * .3));
    if (!qrDrawn && u > 1 && doc) { const g = q(".uf-tab canvas").getContext("2d"); g.clearRect(0, 0, 340, 340); g.drawImage(doc.getElementById("qr"), 0, 0, 340, 340); qrDrawn = true; }
    q(".uf-tab .vf i").style.transform = `translateY(${(.5 - .5 * Math.cos((u - 6) * 3)) * 14.6 * 13 * S}px)`;
    q(".uf-tab .ck").style.transform = `scale(${ramp(u, 8.5, .5)})`;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (playing) { t = Math.min(T, t + Math.min(.1, (now - last) / 1000) * SPEED); if (t >= T) play(false); }
    last = now; sync(); draw();
  }
  function play(on) { playing = on; const p = q(".pp"); p.innerHTML = on ? PAUSE : PLAY; p.setAttribute("aria-label", on ? "Pauze" : "Afspelen"); p.title = (on ? "Pauze" : "Afspelen") + " (spatie)"; }
  function seek(to) { t = clamp(to, 0, T); play(t < T); }

  function open() {
    if (!dlg) build();
    if (dlg.open) return;
    t = 0; curCap = null; applied = { ...START }; wanted = JSON.stringify(START); rects.clear(); win = doc = null; dlg.classList.remove("on");
    play(false); dlg.showModal(); dlg.focus(); layout(); addEventListener("resize", layout);
    const f = q("iframe");
    f.onload = () => {
      if (!f.contentWindow.AK_FILM || !f.contentWindow.AK_FILM.ready) { q(".uf-load").textContent = "De uitleg kan niet worden geladen."; return; }
      win = f.contentWindow; doc = f.contentDocument;
      // Vaste beginstand: een eerste bezoek opent zelf al een paneel.
      win.AK_FILM.set.panel(null); win.AK_FILM.set.pop(null); win.AK_FILM.set.ext(false);
      setTimeout(() => { if (!dlg.open || win !== f.contentWindow) return; dlg.classList.add("on"); last = performance.now(); play(true); raf = requestAnimationFrame(frame); }, 350);
    };
    f.src = "index.html?film=1";
  }
  function stop() { cancelAnimationFrame(raf); play(false); removeEventListener("resize", layout); win = doc = null; q("iframe").onload = null; q("iframe").src = "about:blank"; }

  return { open, seek, duration: T / SPEED, chapters: chs.map(c => ({ name: c.name, t: c.t })), get time() { return t; }, pause: () => play(false) };
})();
