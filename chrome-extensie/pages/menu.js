"use strict";
/*
 * Het menu van de extensie: pop-down onder de extensieknop (?popup=1) of pagina in de kiosktab (tik-gebaar,
 * Ctrl+Shift+K, generator). Eerst de PIN; daarna PIN aanpassen, instellingen toepassen (generator of QR),
 * acties, generator, info en logboek. Afspraken: ../lib/berichten.md. Alle tekst via textContent.
 */
(function () {
  const GENERATOR_URL = "https://jobvandonselaar.github.io/aanmeldkiosk/qr/";
  const IDLE_MS = 3 * 60 * 1000;          // pagina in de kiosktab: terug naar aanmelden na 3 min zonder aanraking
  const PASS_KEY = "menuPass", PASS_MS = 15000;
  const $ = id => document.getElementById(id);
  const q = (root, sel) => Array.from(root.querySelectorAll(sel));
  const params = new URLSearchParams(location.search);
  const hash = location.hash.replace(/^#/, "");
  const popup = params.get("popup") === "1";
  const ret = (() => { const r = params.get("return") || ""; return AK.config.isValidUrl(r) ? r : ""; })();
  document.body.classList.add(popup ? "popup" : "tab");
  let toastTimer = 0, pendingDoc = null, firstRun = false;

  // ------------------------------------------------------------ hulpfuncties
  const hasChrome = () => typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage;
  function send(msg) {
    return new Promise(resolve => {
      if (!hasChrome()) return resolve({ ok: false, error: "Geen verbinding met de extensie" });
      try { chrome.runtime.sendMessage(msg, r => { void chrome.runtime.lastError; resolve(r || { ok: false, error: "Geen antwoord van de extensie" }); }); }
      catch (e) { resolve({ ok: false, error: String(e && e.message || e) }); }
    });
  }
  const act = (a, extra) => send(Object.assign({ t: "action", a }, extra || {}));
  const rawStorage = () => (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) ? chrome.storage.local : null;
  const sessStorage = () => (typeof chrome !== "undefined" && chrome.storage && chrome.storage.session) ? chrome.storage.session : null;
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function toast(text, bad) {
    const t = $("toast"); t.textContent = text; t.className = "toast" + (bad ? " bad" : ""); t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, bad ? 9000 : 4000);
  }
  function confirmDlg(text) {
    return new Promise(res => {
      $("dlg-text").textContent = text; $("dlg").hidden = false;
      const done = v => { $("dlg").hidden = true; $("dlg-yes").onclick = $("dlg-no").onclick = null; res(v); };
      $("dlg-yes").onclick = () => done(true); $("dlg-no").onclick = () => done(false);
    });
  }
  function shortVal(v) {
    if (v === undefined || v === null || v === "") return "(leeg)";
    if (typeof v === "boolean") return v ? "aan" : "uit";
    const s = typeof v === "string" ? v : JSON.stringify(v);
    return s.length > 60 ? s.slice(0, 57) + "…" : s;
  }
  const SCREENS = ["start", "menu", "pin", "apply", "info"];
  function screen(name) {
    if (name !== "apply") stopScan();
    SCREENS.forEach(s => { $("s-" + s).hidden = s !== name; });
    if (name === "info") loadInfo();
    if (name === "apply") showPending();
  }

  // ------------------------------------------------------------ sluiten
  async function closeMenu() {
    if (popup) { window.close(); return; }
    const cfg = await AK.config.load(), o = AK.config.originOf(cfg.url);
    if (ret && o && AK.config.originOf(ret) === o) { location.href = ret; return; }
    const r = await act("toStart");
    if (!r.ok) toast("Sluiten lukt niet: " + (r.error || "onbekende fout") + ". Sluit dit tabblad zelf.", true);
  }

  // Overstap van de pop-down naar een tabblad (camera) zonder tweede PIN: hooguit 15 s geldig en eenmalig.
  async function givePass() { const s = sessStorage(); if (s) try { await s.set({ [PASS_KEY]: Date.now() }); } catch (_) { /* */ } }
  async function takePass() {
    const s = sessStorage(); if (!s) return false;
    try {
      const p = Number((await s.get(PASS_KEY))[PASS_KEY] || 0);
      await s.remove(PASS_KEY);
      return p > 0 && p <= Date.now() && Date.now() - p < PASS_MS;
    } catch (_) { return false; }
  }

  // ------------------------------------------------------------ PIN
  function showPin() {
    $("v-main").hidden = true; $("v-pin").hidden = false;
    AK.pinUi.mount($("v-pin"), {
      title: "Aanmeldkiosk", hint: "Voer de PIN in", onSuccess: enterMenu,
      onCancel: popup ? null : closeMenu, cancelText: "Terug naar de kiosk",
    });
  }

  // ------------------------------------------------------------ menu
  async function loadPending() {
    const st = rawStorage(); if (!st) return null;
    const r = (await st.get("pendingImport")).pendingImport;
    return r && r.doc ? r : null;
  }
  async function clearPending() { const st = rawStorage(); if (st) await st.remove("pendingImport"); pendingDoc = null; $("pend").hidden = true; }

  async function enterMenu() {
    $("v-pin").hidden = true; $("v-main").hidden = false;
    try { await AK.log.add("Menu geopend (" + (popup ? "extensieknop" : "pagina") + ")"); } catch (_) { /* logboek niet beschikbaar */ }
    pendingDoc = pendingDoc || await loadPending();
    $("pend").hidden = !pendingDoc;
    refreshState(); refreshAuto(); refreshSite();
    firstRun = await AK.config.needsPin() && !(pendingDoc && AK.pin.isValidHash(pendingDoc.doc && pendingDoc.doc.pin));
    $("first").hidden = !firstRun;
    if (firstRun) return params.get("scan") === "1" ? startFirstQr() : screen("start");
    if (pendingDoc || hash === "import") return screen("apply");
    if (params.get("scan") === "1") { screen("apply"); return startScan(); }
    if (TAB_HASH.includes(hash)) return screen(hash);
    screen("menu");
  }
  const TAB_HASH = ["info"];

  async function refreshState() {
    const s = await send({ t: "getState" });
    $("ver").textContent = s && s.version ? "v" + s.version : "";
    $("upd").hidden = !(s && s.state && s.state.updateAvailable);
    return s;
  }

  // ------------------------------------------------------------ automatisch openen en locatie
  async function refreshAuto() {
    const cfg = await AK.config.load(), has = AK.pin.isValidHash(cfg.pin), box = $("auto-open");
    box.checked = AK.config.autoOpenOn(cfg);
    box.disabled = !has;                 // zonder PIN kan het niet uit
    $("auto-note").hidden = has;
  }
  async function toggleAuto() {
    const box = $("auto-open"), want = box.checked;
    const r = await AK.config.apply({ v: AK.config.VERSION, autoOpen: want }, "menu");
    if (!r.ok) { toast(r.error || "Opslaan is niet gelukt.", true); return refreshAuto(); }
    await AK.log.add("Aanmeldsite automatisch openen: " + (want ? "aan" : "uit")).catch(() => {});
    toast(want ? "De aanmeldsite blijft nu open." : "De aanmeldsite wordt niet meer automatisch geopend.");
  }
  const SITE_ERR = {
    "geen-tab": "Open eerst de aanmeldsite (https://aanmeldfunctie.exquise.nl/) in deze browser.",
    "niet-ingelogd": "Log in op de aanmeldsite en kies licentie en locatie.",
    "geen-licentie": "Log in op de aanmeldsite en kies licentie en locatie.",
  };
  async function refreshSite() {
    const p = $("site-loc"), r = await send({ t: "siteInfo" });
    p.hidden = false;
    if (r && r.location && r.location.name) p.textContent = "Gekozen locatie op de aanmeldsite: " + r.location.name;
    else if (r && r.ok === false && r.error) p.textContent = SITE_ERR[r.error] || "Locatie van de aanmeldsite niet te lezen. Log in op de aanmeldsite en kies licentie en locatie.";
    else p.textContent = "Nog geen locatie gekozen. Kies die op de aanmeldsite.";
  }

  // ------------------------------------------------------------ eerste start: twee routes
  let firstMode = "", qrDoc = null;   // "pc" | "qr"
  function startFirstPc() { firstMode = "pc"; qrDoc = null; showPinForm(true); }
  function startFirstQr() {
    firstMode = "qr"; qrDoc = null;
    $("apply-title").textContent = "Instel-QR-code scannen";
    $("apply-lead").textContent = "Houd de QR-code voor de camera. Daarna log je in op de aanmeldsite.";
    screen("apply"); startScan();
  }
  /** Een gescande (of, in de test, ingespoten) instel-QR bij de eerste start: met PIN-hash direct toepassen, anders eerst een PIN kiezen. */
  async function onFirstQr(doc) {
    const v = AK.config.validate(doc, "qr");
    if (!v.ok) { $("scan-msg").textContent = "Deze QR-code kan niet worden gebruikt: " + v.error; $("scan").hidden = false; return false; }
    stopScan();
    if (v.patch.pin && AK.pin.isValidHash(v.patch.pin)) {
      const r = await AK.config.apply(doc, "qr");
      if (!r.ok) { $("scan-msg").textContent = r.error || "Toepassen is niet gelukt."; $("scan").hidden = false; return false; }
      firstRun = false; $("first").hidden = true;
      await send({ t: "firstStart", mode: "qr" });
      $("apply-title").textContent = "Instellingen toepassen"; $("apply-lead").textContent = "Maak de instellingen in de generator en kies daar Toepassen in deze browser. Of scan een QR-code die elders is gemaakt of geprint.";
      screen("menu"); toast("Toegepast. Log nu in op de aanmeldsite.");
      return true;
    }
    qrDoc = doc;
    showPinForm(true);
    return true;
  }
  window.akFirstQr = onFirstQr;   // testhaak: de E2E spuit een QR-document in in plaats van de camera te gebruiken

  // ------------------------------------------------------------ PIN aanpassen
  function showPinForm(first) {
    $("pin-title").textContent = first ? "Stel een PIN in" : "PIN aanpassen";
    $("pin-lead").textContent = first ? "Kies een PIN van 4 cijfers. Daarmee open je dit menu en pas je instellingen aan." : "Kies een nieuwe PIN van 4 cijfers.";
    { const b = $("s-pin").querySelector("[data-back]"); b.hidden = false; b.textContent = first ? "← Terug" : "← Menu"; }
    $("pin-steps").hidden = !first || !!qrDoc;
    if (first && qrDoc) $("pin-lead").textContent = "Deze QR-code bevat geen PIN. Kies een PIN van 4 cijfers voor deze tablet.";
    $("np1").value = $("np2").value = ""; $("pin-msg").textContent = "";
    screen("pin"); $("np1").focus();
  }
  async function savePin() {
    const p1 = $("np1").value.trim(), p2 = $("np2").value.trim(), msg = $("pin-msg");
    msg.textContent = "";
    if (!AK.pin.isValidPin(p1)) return void (msg.textContent = "De PIN moet uit precies 4 cijfers bestaan.");
    if (p1 !== p2) return void (msg.textContent = "De twee PIN-codes zijn niet gelijk.");
    const wasFirst = firstRun;
    const hash = await AK.pin.hash(p1);
    const r = qrDoc ? await AK.config.apply(Object.assign({}, qrDoc, { pin: hash }), "qr") : await AK.config.apply({ v: AK.config.VERSION, pin: hash }, "menu");
    if (!r.ok) return void (msg.textContent = r.error || "Opslaan is niet gelukt.");
    await AK.config.setPin4(true);
    // Eerste keer: na de PIN de instellingensite (generator) in een tabblad openen.
    $("np1").value = $("np2").value = "";
    firstRun = false; $("first").hidden = true;
    // Eerste keer: dit tabblad gaat nu naar de aanmeldsite (inloggen); de generator opent daarna vanzelf.
    const viaQr = !!qrDoc; qrDoc = null;
    if (wasFirst && !pendingDoc) await send({ t: "firstStart", mode: viaQr ? "qr" : "pc" });
    else await send({ t: "action", a: "applyConfig" });
    screen(pendingDoc ? "apply" : "menu");
    toast(wasFirst && !pendingDoc ? (viaQr ? "Toegepast. Log nu in op de aanmeldsite." : "PIN opgeslagen. Log nu in op de aanmeldsite.") : "PIN opgeslagen.");
    refreshAuto();
  }

  // ------------------------------------------------------------ instellingen toepassen
  function ignoredNote(ignored) {
    if (!ignored || !ignored.length) return null;
    const n = el("div", "note");
    n.appendChild(el("b", "", "Niet van toepassing op Windows (genegeerd):"));
    const ul = el("ul");
    for (const i of ignored) { const li = el("li"); li.appendChild(el("code", "", i.key)); li.appendChild(document.createTextNode(": " + i.reason)); ul.appendChild(li); }
    n.appendChild(ul);
    return n;
  }
  async function showPending() {
    pendingDoc = pendingDoc || await loadPending();
    if (pendingDoc) await previewImport(pendingDoc.doc, pendingDoc.source || "generator", true);
    else if (!$("imp-result").hidden && !$("imp-result").dataset.keep) { $("imp-result").hidden = true; }
  }
  async function previewImport(doc, source, fromPending) {
    const box = $("imp-result"); box.hidden = false; box.textContent = ""; delete box.dataset.keep;
    const v = AK.config.validate(doc, source);
    if (!v.ok) {
      box.appendChild(el("div", "note bad", "Deze instellingen kunnen niet worden gebruikt: " + v.error));
      if (fromPending) await clearPending();
      return;
    }
    const cur = await AK.config.load();
    const diffs = [];
    for (const k of Object.keys(v.patch)) {
      const next = (k === "layout" || k === "background") ? Object.assign({}, cur[k], v.patch[k]) : v.patch[k];
      if (JSON.stringify(cur[k]) !== JSON.stringify(next)) diffs.push([k, k === "pin" ? "(PIN)" : shortVal(cur[k]), k === "pin" ? "nieuwe PIN" : shortVal(next)]);
    }
    box.appendChild(el("h3", "", diffs.length ? "Dit verandert er" : "Er verandert niets"));
    if (diffs.length) {
      const ul = el("ul");
      for (const [k, a, b] of diffs) { const li = el("li"); li.appendChild(el("code", "", k)); li.appendChild(document.createTextNode(": " + a + " → " + b)); ul.appendChild(li); }
      box.appendChild(ul);
    }
    const ig = ignoredNote(v.ignored); if (ig) box.appendChild(ig);
    const row = el("div", "list two");
    const yes = el("button", "item primary", "Toepassen"); yes.type = "button";
    const no = el("button", "item", "Annuleren"); no.type = "button";
    row.appendChild(yes); row.appendChild(no); box.appendChild(row);
    no.onclick = async () => { box.hidden = true; box.textContent = ""; await clearPending(); };
    yes.onclick = async () => {
      const d = Object.assign({}, doc);
      // Nog geen PIN en het document brengt er geen mee: eerst een PIN kiezen.
      if (!AK.pin.isValidHash(cur.pin) && !AK.pin.isValidHash(d.pin)) { toast("Stel eerst een PIN in.", true); return showPinForm(true); }
      const r = await AK.config.apply(d, source);
      if (!r.ok) return toast(r.error || "Toepassen is niet gelukt.", true);
      await clearPending();
      if (r.changes.length) await send({ t: "action", a: "applyConfig" });
      box.textContent = ""; box.dataset.keep = "1";
      box.appendChild(el("h3", "", r.changes.length ? "Toegepast: " + r.changes.length + " instelling" + (r.changes.length === 1 ? "" : "en") + " gewijzigd" : "Toegepast: er veranderde niets"));
      const ig2 = ignoredNote(r.ignored); if (ig2) box.appendChild(ig2);
      toast("Instellingen toegepast.");
    };
  }

  // QR scannen met de camera (jsQR uit gen/, door bouw.ps1 gekopieerd). In de pop-down kan dat niet (de pop-down
  // sluit zodra de cameratoestemming verschijnt): daar opent de knop het menu als pagina.
  let scanStream = null, scanTimer = 0;
  function loadJsQR() {
    return new Promise((resolve, reject) => {
      if (typeof jsQR === "function") return resolve();
      const s = document.createElement("script"); s.src = "../gen/jsQR.js";
      s.onload = () => (typeof jsQR === "function" ? resolve() : reject(new Error("QR-lezer ontbreekt")));
      s.onerror = () => reject(new Error("QR-lezer ontbreekt (extensie opnieuw bouwen)"));
      document.head.appendChild(s);
    });
  }
  function stopScan() {
    clearInterval(scanTimer); scanTimer = 0;
    if (scanStream) scanStream.getTracks().forEach(t => t.stop());
    scanStream = null; $("scan").hidden = true; $("scan-video").srcObject = null;
  }
  async function startScan() {
    if (popup) {
      await givePass();
      chrome.tabs.create({ url: chrome.runtime.getURL("pages/menu.html?scan=1" + (ret ? "&return=" + encodeURIComponent(ret) : "")) });
      window.close(); return;
    }
    const msg = $("scan-msg");
    try {
      await loadJsQR();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("Geen camera beschikbaar");
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    } catch (e) {
      $("scan").hidden = false; $("scan-video").hidden = true;
      msg.textContent = "Camera starten lukt niet: " + (e && e.name === "NotAllowedError" ? "geen toestemming voor de camera" : (e && e.message) || e);
      return;
    }
    const video = $("scan-video"); video.hidden = false; video.srcObject = scanStream; await video.play().catch(() => {});
    $("scan").hidden = false; msg.textContent = "Houd de QR-code voor de camera…";
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
    scanTimer = setInterval(async () => {
      if (!video.videoWidth) return;
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
      if (!code || !code.data) return;
      const doc = await AK.config.decode(code.data);
      if (!doc) { msg.textContent = "Dit is geen kiosk-QR-code. Probeer opnieuw…"; return; }
      if (firstMode === "qr" && firstRun) { await onFirstQr(doc); return; }
      stopScan();
      await previewImport(doc, "qr", false);
    }, 300);
  }

  // ------------------------------------------------------------ generator
  async function openGenerator() {
    const url = GENERATOR_URL + "#ak=" + await AK.config.encode(await AK.config.exportDoc());
    if (popup) { chrome.tabs.create({ url }); window.close(); return; }
    if (!await confirmDlg("De instellingen worden in de generator geopend. U verlaat dan deze pagina. Doorgaan?")) return;
    location.href = url;
  }

  // ------------------------------------------------------------ info en logboek
  async function loadLog() { $("log-text").textContent = (await AK.log.read()) || "(het logboek is leeg)"; }
  async function loadInfo() {
    const s = await refreshState(), cfg = await AK.config.load(), dl = $("info"), st = (s && s.state) || {};
    dl.textContent = "";
    const rows = [
      ["Versie extensie", s && s.version || "onbekend"],
      ["Adres aanmeldfunctie", cfg.url],
      ["PIN ingesteld", AK.pin.isValidHash(cfg.pin) ? "ja" : "nee"],
      ["Herstelstap", st.recoveryStep != null ? String(st.recoveryStep) : "0"],
      ["Waarschuwing sitewijziging", st.siteWarning ? "ja: aanpassingen tijdelijk uit" : "nee"],
      ["Update beschikbaar", st.updateAvailable ? "ja" : "nee"],
    ];
    for (const [k, v] of rows) { dl.appendChild(el("dt", "", k)); dl.appendChild(el("dd", "", v)); }
    loadLog();
  }
  // Nu bijwerken: uitgepakt geladen (development) = herladen vanaf schijf; uit de Web Store = op een update controleren en die meteen laden.
  // chrome.management.getSelf() heeft geen extra recht nodig.
  let installType = "";
  async function initUpdNow() {
    const b = $("upd-now");
    try { installType = await new Promise(res => chrome.management.getSelf(i => res((i && i.installType) || ""))); } catch (_) { installType = ""; }
    b.textContent = installType === "development" ? "Herladen vanaf schijf" : "Nu bijwerken";
  }
  async function updateNow() {
    const m = $("upd-msg"); m.hidden = false;
    if (installType === "development") {
      m.textContent = "Herladen…"; await AK.log.add("Extensie herladen vanaf schijf (menu)").catch(() => {});
      setTimeout(() => chrome.runtime.reload(), 300); return;
    }
    m.textContent = "Controleren…";
    let ver = ""; try { ver = chrome.runtime.getManifest().version; } catch (_) { /* */ }
    chrome.runtime.requestUpdateCheck(async (status, details) => {
      if (status === "update_available") {
        m.textContent = "Nieuwe versie " + ((details && details.version) || "") + " gevonden. Bijwerken…";
        await AK.log.add("Update gevonden (" + ((details && details.version) || "?") + "), extensie herlaadt (menu)").catch(() => {});
        setTimeout(() => chrome.runtime.reload(), 500);
      } else if (status === "no_update") m.textContent = "Je hebt de nieuwste versie (" + ver + ").";
      else m.textContent = "Even later opnieuw proberen (Chrome controleert niet te vaak op updates).";
    });
  }
  async function checkUpdate() {
    const m = $("upd-msg"); m.hidden = false; m.textContent = "Controleren…";
    const r = await act("checkUpdate");
    if (!r.ok) m.textContent = "Controleren lukt niet: " + (r.error || "onbekende fout");
    else if (r.disabled) m.textContent = "Updates komen automatisch binnen via de Chrome Web Store (nu versie " + (r.current || "?") + ").";
    else m.textContent = r.newer ? "Nieuwe versie " + r.latest + " beschikbaar (nu " + r.current + ")." + (r.url ? " " + r.url : "") : "U heeft de nieuwste versie (" + (r.current || "?") + ").";
  }

  // ------------------------------------------------------------ inactiviteit (alleen als pagina in de kiosktab)
  function watchIdle() {
    if (popup) return;
    let last = 0, timer = 0;
    const reset = () => {
      clearTimeout(timer); timer = setTimeout(async () => { await AK.log.add("Menu gesloten na " + IDLE_MS / 60000 + " min zonder aanraking").catch(() => {}); closeMenu(); }, IDLE_MS);
      if (Date.now() - last > 5000) { last = Date.now(); send({ t: "touch" }); }
    };
    ["pointerdown", "keydown", "touchstart"].forEach(e => document.addEventListener(e, reset, { passive: true }));
    reset();
  }

  // ------------------------------------------------------------ koppelen
  function wire() {
    $("auto-open").onchange = toggleAuto;
    $("go-pin").onclick = () => showPinForm(false);
    $("go-apply").onclick = () => screen("apply");
    $("go-info").onclick = () => screen("info");
    $("pin-save").onclick = savePin;
    q(document, "[data-back]").forEach(b => b.addEventListener("click", () => screen(firstRun ? "start" : "menu")));
    $("close").onclick = closeMenu;
    q(document, "[data-act]").forEach(b => b.addEventListener("click", async () => {
      if (b.dataset.ask && !await confirmDlg(b.dataset.ask)) return;
      b.disabled = true;
      const r = await act(b.dataset.act, b.dataset.min ? { min: Number(b.dataset.min) } : undefined);
      b.disabled = false;
      if (r.ok) toast("Gedaan: " + b.textContent.trim()); else toast(b.textContent.trim() + " lukt niet: " + (r.error || "onbekende fout"), true);
    }));
    $("b-gen").onclick = openGenerator;
    $("imp-scan").onclick = startScan;
    $("np1").addEventListener("input", () => { $("np1").value = $("np1").value.replace(/\D/g, "").slice(0, 4); if ($("np1").value.length === 4) $("np2").focus(); });
    $("np2").addEventListener("input", () => { $("np2").value = $("np2").value.replace(/\D/g, "").slice(0, 4); });
    $("st-pc").onclick = startFirstPc; $("st-qr").onclick = startFirstQr;
    $("scan-stop").onclick = stopScan;
    $("log-refresh").onclick = loadLog;
    $("log-clear").onclick = async () => { if (await confirmDlg("Het logboek wissen?")) { await AK.log.clear(); loadLog(); } };
    $("chk-upd").onclick = checkUpdate;
    $("upd-now").onclick = updateNow; initUpdNow();
    window.addEventListener("pagehide", stopScan);
  }

  // ------------------------------------------------------------ start
  async function init() {
    wire(); watchIdle();
    pendingDoc = await loadPending();
    // Geen PIN: meteen het menu (met de opdracht een PIN in te stellen). Een wachtend document met PIN-hash mag zonder.
    if (await AK.config.needsPin()) return enterMenu();
    if (await takePass()) return enterMenu();   // net de PIN gegeven in de pop-down
    showPin();
  }
  init().catch(e => { document.body.textContent = "Menu kan niet starten: " + (e && e.message || e); });
})();
