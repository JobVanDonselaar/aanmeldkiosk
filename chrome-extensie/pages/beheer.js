"use strict";
/*
 * Beheerpagina (PIN, eerste start, instellingen, importeren/exporteren, acties, logboek, info).
 * EIGENAAR: S2. Afspraken: ../lib/berichten.md (§2 pagina → service worker, §4 pendingImport, generator).
 * Alle tekst wordt met textContent gezet; nooit innerHTML met data.
 */
(function () {
  const GENERATOR_URL = "https://jobvandonselaar.github.io/aanmeldkiosk/qr/";
  const $ = id => document.getElementById(id);
  const q = (root, sel) => Array.from(root.querySelectorAll(sel));
  const params = new URLSearchParams(location.search);
  const hash = location.hash.replace(/^#/, "");
  const ret = (() => { const r = params.get("return") || ""; return AK.config.isValidUrl(r) ? r : ""; })();
  let toastTimer = 0;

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
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function show(id) { for (const v of ["v-pin", "v-setup", "v-main"]) $(v).hidden = v !== id; }
  function toast(text, bad) {
    const t = $("toast"); t.textContent = text; t.className = "toast" + (bad ? " bad" : ""); t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, bad ? 9000 : 5000);
    t.scrollIntoView({ block: "nearest" });
  }
  function confirmDlg(text) {
    return new Promise(res => {
      $("dlg-text").textContent = text; $("dlg").hidden = false;
      const done = v => { $("dlg").hidden = true; $("dlg-yes").onclick = $("dlg-no").onclick = null; res(v); };
      $("dlg-yes").onclick = () => done(true); $("dlg-no").onclick = () => done(false);
    });
  }
  const getPath = (o, p) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
  function setPath(o, p, v) { const ks = p.split("."); let c = o; ks.slice(0, -1).forEach(k => { c = c[k] = c[k] || {}; }); c[ks[ks.length - 1]] = v; }
  function shortVal(v) {
    if (v === undefined || v === null || v === "") return "(leeg)";
    if (typeof v === "boolean") return v ? "aan" : "uit";
    const s = typeof v === "string" ? v : JSON.stringify(v);
    return s.length > 60 ? s.slice(0, 57) + "…" : s;
  }

  // ------------------------------------------------------------ sluiten
  async function closeAdmin() {
    if (ret) { location.href = ret; return; }
    const r = await act("toStart");
    if (!r.ok) toast("Sluiten lukt niet: " + (r.error || "onbekende fout") + ". Sluit dit tabblad zelf.", true);
  }

  // ------------------------------------------------------------ bewerkmodus (pages/bewerk.html)
  // Pas tussen beheer en de bewerkmodus in dezelfde tab: sessionStorage van de extensie (niet zichtbaar voor de site),
  // hooguit 15 s geldig en eenmalig. Zo vraagt de overstap niet nog eens om de PIN.
  const PASS_KEY = "akPinPass";
  function takePass() {
    try {
      const p = Number(sessionStorage.getItem(PASS_KEY) || 0);
      sessionStorage.removeItem(PASS_KEY);
      return p > 0 && p <= Date.now() && Date.now() - p < 15000;
    } catch (_) { return false; }
  }
  function openEditor() {
    stopScan();
    try { sessionStorage.setItem(PASS_KEY, String(Date.now())); } catch (_) { /* */ }
    location.href = "bewerk.html" + (ret ? "?return=" + encodeURIComponent(ret) : "");
  }

  // ------------------------------------------------------------ PIN
  function showPin() {
    show("v-pin");
    AK.pinUi.mount($("v-pin"), { title: "Beheer", hint: "Voer de PIN in", onSuccess: enterAdmin, onCancel: closeAdmin, cancelText: "Terug naar de kiosk" });
  }

  // ------------------------------------------------------------ eerste start / nieuwe PIN
  let pendingDoc = null; // wachtend document (generator → sw → pendingImport)
  async function loadPending() {
    const st = rawStorage(); if (!st) return null;
    const r = (await st.get("pendingImport")).pendingImport;
    return r && r.doc ? r : null;
  }
  async function clearPending() { const st = rawStorage(); if (st) await st.remove("pendingImport"); }

  async function showSetup() {
    show("v-setup");
    const cur = await AK.config.load();
    const note = $("setup-import");
    note.hidden = !pendingDoc;
    if (pendingDoc) note.textContent = "Er staan instellingen klaar om te importeren. Kies eerst een PIN; daarna ziet u wat er verandert.";
    $("s-pin1").focus();
    $("s-ok").onclick = async () => {
      const p1 = $("s-pin1").value.trim(), p2 = $("s-pin2").value.trim(), msg = $("s-msg");
      msg.textContent = "";
      if (!AK.pin.isValidPin(p1)) return void (msg.textContent = "De PIN moet uit 4 tot 12 cijfers bestaan.");
      if (p1 !== p2) return void (msg.textContent = "De twee PIN-codes zijn niet gelijk.");
      const doc = { v: AK.config.VERSION, pin: await AK.pin.hash(p1) };
      const r = await AK.config.apply(doc, "eerste start");
      if (!r.ok) return void (msg.textContent = r.error || "Opslaan is niet gelukt.");
      await send({ t: "action", a: "applyConfig" });
      $("s-pin1").value = $("s-pin2").value = "";
      enterAdmin();
    };
  }

  // ------------------------------------------------------------ hoofdscherm
  async function enterAdmin() {
    show("v-main");
    try { await AK.log.add("Beheer geopend"); } catch (_) { /* logboek niet beschikbaar */ }
    await loadFields();
    await refreshState();
    pendingDoc = pendingDoc || await loadPending();
    if (pendingDoc || hash === "import") selectTab("import");
    else if (hash === "welkom") selectTab("start");
    else if (TABS.includes(hash)) selectTab(hash);
    if (pendingDoc) await previewImport(pendingDoc.doc, pendingDoc.source || "generator", true);
  }
  const TABS = ["menu", "start", "herstel", "import", "log", "info"];
  function selectTab(name) {
    q($("tabs"), "button[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === name));
    q(document, ".panel").forEach(p => { p.hidden = p.id !== "t-" + name; });
    if (name === "log") loadLog();
    if (name === "info") loadInfo();
  }

  async function refreshState() {
    const s = await send({ t: "getState" });
    $("ver").textContent = s && s.version ? "v" + s.version : "";
    $("upd").hidden = !(s && s.state && s.state.updateAvailable);
    return s;
  }

  // ------------------------------------------------------------ instellingen (bekijken/wijzigen)
  const fields = () => q(document, "[data-k]");
  async function loadFields() {
    const cfg = await AK.config.load();
    for (const f of fields()) {
      const v = getPath(cfg, f.dataset.k);
      if (f.type === "checkbox") f.checked = !!v; else f.value = v == null ? "" : String(v);
    }
  }
  async function saveFields() {
    const doc = { v: AK.config.VERSION };
    for (const f of fields()) {
      let v;
      if (f.type === "checkbox") v = f.checked;
      else if (f.type === "number") { if (f.value.trim() === "") continue; v = Number(f.value); }
      else v = f.value.trim();
      if (f.dataset.k === "url" || f.dataset.k === "configUrl") v = AK.config.normalizeUrl(v);
      setPath(doc, f.dataset.k, v);
    }
    const p1 = $("np1").value.trim(), p2 = $("np2").value.trim();
    if (p1 || p2) {
      if (!AK.pin.isValidPin(p1)) return toast("De nieuwe PIN moet uit 4 tot 12 cijfers bestaan.", true);
      if (p1 !== p2) return toast("De twee PIN-codes zijn niet gelijk.", true);
      doc.pin = await AK.pin.hash(p1);
    }
    const r = await AK.config.apply(doc, "beheer");
    if (!r.ok) return toast(r.error || "Opslaan is niet gelukt.", true);
    $("np1").value = $("np2").value = "";
    if (r.changes.length) await send({ t: "action", a: "applyConfig" });
    await loadFields();
    toast(r.changes.length ? "Opgeslagen: " + r.changes.length + " instelling" + (r.changes.length === 1 ? "" : "en") + " gewijzigd." : "Er was niets te wijzigen.");
  }

  // ------------------------------------------------------------ importeren
  function ignoredNote(ignored) {
    if (!ignored || !ignored.length) return null;
    const n = el("div", "note");
    n.appendChild(el("b", "", "Niet van toepassing op Windows (genegeerd):"));
    const ul = el("ul");
    for (const i of ignored) { const li = el("li"); li.appendChild(el("code", "", i.key)); li.appendChild(document.createTextNode(": " + i.reason)); ul.appendChild(li); }
    n.appendChild(ul);
    return n;
  }
  async function previewImport(doc, source, fromPending) {
    const box = $("imp-result"); box.hidden = false; box.textContent = "";
    const v = AK.config.validate(doc, source);
    if (!v.ok) {
      const n = el("div", "note bad", "Deze instellingen kunnen niet worden gebruikt: " + v.error); box.appendChild(n);
      if (fromPending) await clearPending();
      pendingDoc = null;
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

    // Nieuwe PIN nodig als er nergens een geldige hash is.
    const needPin = !AK.pin.isValidHash(cur.pin) && !AK.pin.isValidHash(v.patch.pin);
    let n1, n2;
    if (needPin) {
      box.appendChild(el("p", "note", "Er is nog geen PIN. Kies er een."));
      n1 = el("input"); n1.type = "password"; n1.inputMode = "numeric"; n1.maxLength = 12; n1.placeholder = "Nieuwe PIN";
      n2 = el("input"); n2.type = "password"; n2.inputMode = "numeric"; n2.maxLength = 12; n2.placeholder = "Herhaal de PIN";
      const l1 = el("label", "", "Nieuwe PIN"); l1.appendChild(n1); const l2 = el("label", "", "Herhaal de PIN"); l2.appendChild(n2);
      box.appendChild(l1); box.appendChild(l2);
    }
    const row = el("div", "row");
    const yes = el("button", "big primary", "Toepassen"); yes.type = "button";
    const no = el("button", "big", "Annuleren"); no.type = "button";
    row.appendChild(yes); row.appendChild(no); box.appendChild(row);
    no.onclick = async () => { box.hidden = true; box.textContent = ""; if (fromPending || pendingDoc) await clearPending(); pendingDoc = null; };
    yes.onclick = async () => {
      const d = Object.assign({}, doc);
      if (needPin) {
        const a = n1.value.trim(), b = n2.value.trim();
        if (!AK.pin.isValidPin(a)) return toast("De PIN moet uit 4 tot 12 cijfers bestaan.", true);
        if (a !== b) return toast("De twee PIN-codes zijn niet gelijk.", true);
        d.pin = await AK.pin.hash(a);
      }
      const r = await AK.config.apply(d, source);
      if (!r.ok) return toast(r.error || "Toepassen is niet gelukt.", true);
      await clearPending(); pendingDoc = null;
      if (r.changes.length) await send({ t: "action", a: "applyConfig" });
      await loadFields();
      box.textContent = "";
      box.appendChild(el("h3", "", r.changes.length ? "Toegepast: " + r.changes.length + " instelling" + (r.changes.length === 1 ? "" : "en") + " gewijzigd" : "Toegepast: er veranderde niets"));
      const ig2 = ignoredNote(r.ignored); if (ig2) box.appendChild(ig2);
      toast("Instellingen toegepast.");
    };
  }
  async function checkImportText() {
    const text = $("imp-text").value.trim();
    if (!text) return toast("Plak eerst de instellingen.", true);
    const doc = await AK.config.decode(text);
    if (!doc) { const box = $("imp-result"); box.hidden = false; box.textContent = ""; box.appendChild(el("div", "note bad", "Dit zijn geen kiosk-instellingen. Plak een AK1-tekst, setup-link of JSON.")); return; }
    await previewImport(doc, /^[a-z]+:\/\//i.test(text) ? "link" : "plakken", false);
  }

  // QR scannen met de camera (jsQR uit gen/, door bouw.ps1 gekopieerd)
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
      stopScan(); $("imp-text").value = code.data;
      await previewImport(doc, "qr", false);
    }, 300);
  }

  // exporteren en generator
  async function exportText() { return AK.config.encode(await AK.config.exportDoc()); }

  // ------------------------------------------------------------ logboek en info
  async function loadLog() { $("log-text").textContent = (await AK.log.read()) || "(het logboek is leeg)"; }
  async function loadInfo() {
    const s = await refreshState(), cfg = await AK.config.load(), dl = $("info"), st = (s && s.state) || {};
    dl.textContent = "";
    const rows = [
      ["Versie extensie", s && s.version || "onbekend"],
      ["Adres aanmeldfunctie", cfg.url],
      ["PIN ingesteld", AK.pin.isValidHash(cfg.pin) ? "ja" : "nee"],
      ["Kiosktab", s && s.kioskTabId != null ? String(s.kioskTabId) : "geen"],
      ["Herstelstap", st.recoveryStep != null ? String(st.recoveryStep) : "0"],
      ["Waarschuwing sitewijziging", st.siteWarning ? "ja: aanpassingen tijdelijk uit" : "nee"],
      ["Instellingen online voor het laatst opgehaald", st.configLastFetch ? new Date(st.configLastFetch).toLocaleString("nl-NL") : "nooit"],
      ["Update beschikbaar", st.updateAvailable ? "ja" : "nee"],
    ];
    for (const [k, v] of rows) { dl.appendChild(el("dt", "", k)); dl.appendChild(el("dd", "", v)); }
  }
  async function checkUpdate() {
    const m = $("upd-msg"); m.hidden = false; m.textContent = "Controleren…";
    const r = await act("checkUpdate");
    if (!r.ok) m.textContent = "Controleren lukt niet: " + (r.error || "onbekende fout");
    else if (r.disabled) m.textContent = "Updates komen automatisch binnen via de Chrome Web Store (nu versie " + (r.current || "?") + ").";
    else m.textContent = r.newer ? "Nieuwe versie " + r.latest + " beschikbaar (nu " + r.current + ")." + (r.url ? " " + r.url : "") : "U heeft de nieuwste versie (" + (r.current || "?") + ").";
  }

  // ------------------------------------------------------------ koppelen
  function wire() {
    q($("tabs"), "button[data-tab]").forEach(b => b.addEventListener("click", () => { stopScan(); selectTab(b.dataset.tab); }));
    $("b-edit").onclick = openEditor;
    $("close").onclick = closeAdmin;
    q(document, ".save").forEach(b => b.addEventListener("click", saveFields));
    q(document, "[data-act]").forEach(b => b.addEventListener("click", async () => {
      if (b.dataset.ask && !await confirmDlg(b.dataset.ask)) return;
      b.disabled = true;
      const extra = b.dataset.min ? { min: Number(b.dataset.min) } : undefined;
      const r = await act(b.dataset.act, extra);
      b.disabled = false;
      if (r.ok) toast("Gedaan: " + b.textContent.trim()); else toast(b.textContent.trim() + " lukt niet: " + (r.error || "onbekende fout"), true);
    }));
    $("b-gen").onclick = async () => {
      if (!await confirmDlg("De instellingen worden in de generator geopend. U verlaat dan deze pagina. Doorgaan?")) return;
      location.href = GENERATOR_URL + "#ak=" + await exportText();
    };
    $("imp-check").onclick = checkImportText;
    $("imp-paste").onclick = async () => {
      try { $("imp-text").value = await navigator.clipboard.readText(); await checkImportText(); }
      catch (_) { toast("Plakken lukt niet automatisch. Tik in het vak en kies Plakken.", true); }
    };
    $("imp-scan").onclick = startScan;
    $("scan-stop").onclick = stopScan;
    $("exp-make").onclick = async () => { const t = $("exp-text"); t.value = await exportText(); t.hidden = false; $("exp-copy").hidden = false; };
    $("exp-copy").onclick = async () => { try { await navigator.clipboard.writeText($("exp-text").value); toast("Gekopieerd."); } catch (_) { $("exp-text").select(); toast("Kopiëren lukt niet; de tekst is geselecteerd.", true); } };
    $("log-refresh").onclick = loadLog;
    $("log-clear").onclick = async () => { if (await confirmDlg("Het logboek wissen?")) { await AK.log.clear(); loadLog(); } };
    $("chk-upd").onclick = checkUpdate;
    window.addEventListener("pagehide", stopScan);
  }

  // ------------------------------------------------------------ start
  async function init() {
    wire();
    pendingDoc = await loadPending();
    if (await AK.config.needsPin()) {
      // Eerste start. Een wachtend document met PIN-hash mag zonder nieuwe PIN (contract §4).
      if (pendingDoc && AK.pin.isValidHash(pendingDoc.doc && pendingDoc.doc.pin)) return enterAdmin();
      return showSetup().then(() => {});
    }
    if (takePass()) return enterAdmin();   // net de PIN gegeven in de bewerkmodus
    showPin();
  }
  init().catch(e => { document.body.textContent = "Beheer kan niet starten: " + (e && e.message || e); });
})();
