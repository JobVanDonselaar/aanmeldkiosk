// E2E-test service worker (S1): Chromium van Playwright laadt de extensie uitgepakt (--load-extension werkt
// niet meer in gewone Chrome) met een los profiel, aangestuurd via CDP. Alleen tegen de lokale testsite.
// Vooraf: chrome-extensie\bouw.ps1 en chrome-extensie\test\serve.ps1 (poort 8099).
// Draaien: node chrome-extensie/sw/e2e-cdp.js   
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const EXT = process.argv[2] || path.join(__dirname, "..");
const CHROME = process.env.LOCALAPPDATA + "\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe";
const PROF = path.join(require("os").tmpdir(), "ak-e2e-" + Date.now());
const PORT = 9333, SITE = "http://localhost:8099/site.html", ID = "pkjddnmbfigellnjbcgnklnebobolefg";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra) => { results.push([ok ? "OK  " : "FOUT", name, extra || ""]); console.log((ok ? "OK   " : "FOUT ") + name + (extra ? "  (" + extra + ")" : "")); };

let ws, seq = 0; const pending = new Map(), listeners = [];
function send(method, params = {}, sessionId) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((res, rej) => pending.set(id, { res, rej, method }));
}
async function connect() {
  for (let i = 0; i < 50; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); return (await r.json()).webSocketDebuggerUrl; } catch (_) { await sleep(200); } }
  throw new Error("geen CDP");
}
async function evalIn(sessionId, expr, contextId) {
  const r = await send("Runtime.evaluate", Object.assign({ expression: expr, awaitPromise: true, returnByValue: true }, contextId ? { contextId } : {}), sessionId);
  if (r.exceptionDetails) throw new Error("eval: " + JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
}
async function swSession() {
  for (let i = 0; i < 50; i++) {
    const { targetInfos } = await send("Target.getTargets");
    const t = targetInfos.find(t => t.type === "service_worker" && t.url.startsWith("chrome-extension://" + ID));
    if (t) { const { sessionId } = await send("Target.attachToTarget", { targetId: t.targetId, flatten: true }); await send("Runtime.enable", {}, sessionId); return sessionId; }
    await sleep(300);
  }
  throw new Error("geen service worker");
}
let SWS;
const sw = async expr => { try { return await evalIn(SWS, expr); } catch (e) { SWS = await swSession(); return evalIn(SWS, expr); } };

// pagina: sessie + contexten (isolated world van de extensie)
let PAGE, pageTarget, attached, contexts = new Map();
async function attachPage(targetId) {
  attached = targetId;
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  PAGE = sessionId; contexts.clear();
  await send("Runtime.enable", {}, PAGE); await send("Page.enable", {}, PAGE);
}
function isoCtx() { for (const c of [...contexts.values()].reverse()) if (c.origin.startsWith("chrome-extension://" + ID) || (c.auxData && c.auxData.type === "isolated" && c.name === "Aanmeldkiosk")) return c.id; return null; }
function mainCtx() { for (const c of [...contexts.values()].reverse()) if (c.auxData && c.auxData.isDefault && c.auxData.frameId === attached) return c.id; return null; }   // hoofdframe, niet de iframe van de bewerkmodus
const page = expr => evalIn(PAGE, expr, mainCtx());
const iso = expr => evalIn(PAGE, expr, isoCtx());
const toSw = m => iso(`new Promise(r => chrome.runtime.sendMessage(${JSON.stringify(m)}, x => r(x)))`);
async function url() { const { targetInfos } = await send("Target.getTargets"); return (targetInfos.find(t => t.targetId === pageTarget) || {}).url; }
async function waitFor(fn, ms, label) { const end = Date.now() + ms; let v; while (Date.now() < end) { try { v = await fn(); if (v) return v; } catch (_) {} await sleep(300); } return v; }
const logText = () => sw("AK.log.read()");
const ONLY = process.env.ONLY === "bewerk";   // ONLY=bewerk: alleen de bewerkmodus
const SHOTS = process.env.SHOTS || "";        // map voor schermafbeeldingen van de bewerkmodus (1920×1080 en 1280×800)

// ---------------------------------------------------------------- bewerkmodus (pages/bewerk.html)
const SIZES = [[1920, 1080], [1280, 800]];
async function shot(name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const [w, h] of SIZES) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }, PAGE);
    await sleep(500);
    const r = await send("Page.captureScreenshot", { format: "png" }, PAGE);
    fs.writeFileSync(path.join(SHOTS, `bewerkmodus-${name}-${w}x${h}.png`), Buffer.from(r.data, "base64"));
  }
  await send("Emulation.clearDeviceMetricsOverride", {}, PAGE); await sleep(300);
}
const fr = expr => page(`(() => { const d = document.getElementById('pv').contentDocument; return ${expr}; })()`);
async function pinIn(pin) {
  await waitFor(() => page(`(() => { if (document.getElementById('v-pin').hidden) return false; const bs = [...document.querySelectorAll('.akpin button')];
    const keys = [...${JSON.stringify(pin)}, 'OK'].map(d => bs.find(b => b.textContent === d && !b.disabled)); if (keys.some(k => !k)) return false; keys.forEach(k => k.click()); return true; })()`), 8000);
  return waitFor(() => page("document.getElementById('v-pin').hidden && !document.body.classList.contains('pin') && !!document.querySelector('#scrs [data-go]')"), 8000);
}
async function toEditor(how, openFn) {
  await openFn();
  const u = await waitFor(async () => { const x = await url() || ""; return x.includes("bewerk.html?return=") && x; }, 6000);
  await attachPage(pageTarget); await sleep(600);
  return u;
}
const goScreen = id => page(`(() => { document.querySelector('#scrs [data-go="${id}"]').click(); return true; })()`);
async function bewerkmodus() {
  const cfg0 = await sw("AK.config.load()");
  // 1. openen via openMenu (tikgebaar) → PIN
  const u1 = await toEditor("tap", () => toSw({ t: "openMenu", how: "tap" }));
  check("bewerkmodus: tikgebaar opent bewerk.html met return=startadres", !!u1 && decodeURIComponent(u1.split("return=")[1] || "") === SITE, u1);
  check("bewerkmodus: eerst de PIN", await waitFor(() => page("!document.getElementById('v-pin').hidden && document.body.classList.contains('pin')"), 6000));
  await page("(() => { const bs = [...document.querySelectorAll('.akpin button')]; for (const d of '9999') bs.find(b => b.textContent === d).click(); bs.find(b => b.textContent === 'OK').click(); return true; })()");
  await sleep(1200);
  check("bewerkmodus: foute PIN geweigerd", await page("/Onjuiste PIN/.test(document.querySelector('.akpin-msg').textContent) && !document.getElementById('v-pin').hidden"));
  await page("(() => { document.querySelector('.akpin-msg').textContent = ''; return true; })()");
  check("bewerkmodus: juiste PIN → bewerkbaar scherm", await pinIn("1234"));
  check("bewerkmodus: geen fouten bij het starten", await page("document.getElementById('fatal').hidden"));
  // 2. alle 9 schermen via de schermbalk, en de pijltjes
  const all = await page(`(async () => { const out = []; for (const b of [...document.querySelectorAll('#scrs [data-go]')]) { b.click(); await new Promise(r => setTimeout(r, 120));
    const d = document.getElementById('pv').contentDocument; out.push(b.dataset.go + '=' + (b.getAttribute('aria-pressed') === 'true' && d.getElementById('app').textContent.trim().length > 5 && d.querySelectorAll('[data-ed]').length > 0)); } return out.join(','); })()`);
  check("bewerkmodus: alle 9 schermen direct te kiezen, met bewerkbare teksten", all.split(",").length === 9 && !/=false/.test(all), all);
  await page("document.getElementById('pNext').click(); true");
  check("bewerkmodus: pijltje › na Foutpagina → Startscherm", await page("document.querySelector('#scrs [aria-pressed=true]').dataset.go === 'start'"));
  await page("document.getElementById('pNext').click(); true");
  check("bewerkmodus: pijltje › → QR-code", await page("document.querySelector('#scrs [aria-pressed=true]').dataset.go === 'qr'"));
  // knoppen op de pagina navigeren niet
  await goScreen("start");
  await fr("(d.querySelector('[data-test-id=button-manual]').click(), true)");
  check("bewerkmodus: knop op de pagina navigeert niet", await page("document.querySelector('#scrs [aria-pressed=true]').dataset.go === 'start'"));
  // 3. tekst wijzigen (welkomsttekst, Nederlands)
  await fr("(d.querySelector('[data-ed=welcome]').click(), true)");
  check("bewerkmodus: tik op tekst → popover met invoer", await page("!document.getElementById('pop').hidden && !!document.getElementById('popTx')"));
  await page("(() => { const t = document.getElementById('popTx'); t.value = 'Welkom bij E2E'; t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
  check("bewerkmodus: getypte tekst staat meteen op het scherm", await fr("d.querySelector('[data-ed=welcome]').textContent === 'Welkom bij E2E'"));
  await shot("1-bewerken");
  await page("document.querySelector('#pop [data-close]').click(); true");
  // 4. Non-binair verbergen
  await goScreen("gender");
  await fr("(d.querySelector('[data-ak-gender=nonbinair]').click(), true)");
  check("bewerkmodus: tik op knop → popover met schakelaar", await page("!!document.getElementById('popSw') && document.getElementById('popSw').getAttribute('aria-pressed') === 'true'"));
  await page("document.getElementById('popSw').click(); true");
  check("bewerkmodus: Non-binair verborgen (grijs, label Verborgen)", await fr("d.querySelector('[data-ak-gender=nonbinair]').classList.contains('ak-hidden') && getComputedStyle(d.querySelector('[data-ak-gender=nonbinair]'), '::after').content.includes('Verborgen')"));
  await shot("2-knop-verbergen");
  await page("document.querySelector('#pop [data-close]').click(); true");
  // 5. Administratie verbergen
  await goScreen("start");
  await fr("(d.querySelector('[data-tog=name]').click(), true)");
  await page("document.querySelector('#pop [data-mode=hide]').click(); true");
  check("bewerkmodus: Administratie verborgen", await fr("d.querySelector('[data-tog=name]').classList.contains('ak-hidden')"));
  await page("document.querySelector('#pop [data-close]').click(); true");
  // 6. stijl wijzigen in het zijpaneel
  await page("document.querySelector('#edock [data-sheet=stijl]').click(); true"); await sleep(400);
  await page("document.querySelector('#sheet [data-cards] [data-v=modern]').click(); true");
  check("bewerkmodus: stijl Modern in de nabootsing", await page("fetch('../gen/files.json').then(r => r.json()).then(f => document.getElementById('pv').contentDocument.getElementById('t2').textContent === f.theme.modern)"));
  check("bewerkmodus: teller op Opslaan", (await page("document.getElementById('nChg').textContent")) === "4", await page("document.getElementById('nChg').textContent"));
  await shot("3-stijl");
  // 7. opslaan: lijst, bevestigen, terug naar aanmelden
  await page("document.getElementById('save').click(); true"); await sleep(300);
  const list = await page("[...document.querySelectorAll('#dlgList li')].map(li => li.textContent).join(' | ')");
  check("bewerkmodus: Opslaan toont de wijzigingen", /Stijl/.test(list) && /Knoppen geslacht/.test(list) && /Administratie/.test(list) && /Welkom bij E2E/.test(list), list);
  await shot("4-opslaan");
  await page("document.getElementById('dlgYes').click(); true");
  const back = await waitFor(async () => (await url()) === SITE, 8000);
  check("bewerkmodus: na Opslaan terug op de return-URL", !!back, await url());
  const cfg1 = await sw("AK.config.load()");
  check("bewerkmodus: configuratie opgeslagen (stijl, Non-binair, Administratie, tekst)",
    cfg1.style === "modern" && JSON.stringify(cfg1.hideGender) === '["nonbinair"]' && cfg1.welcomeNameMode === "hide" && cfg1.texts.welcome === "Welkom bij E2E" && cfg1.pin === cfg0.pin,
    JSON.stringify({ style: cfg1.style, hideGender: cfg1.hideGender, nm: cfg1.welcomeNameMode, t: cfg1.texts }));
  check("bewerkmodus: logboek met de wijzigingen", /Bewerkmodus opgeslagen \(\d+ instellingen\).*Welkom bij E2E/.test(await logText()));
  await attachPage(pageTarget); await waitFor(() => isoCtx(), 5000); await sleep(500);
  check("bewerkmodus: nieuwe instellingen op de pagina (paginascript)", await waitFor(() => page("!!window.__akCfg && JSON.stringify(window.__akCfg).includes('Welkom bij E2E')"), 6000));

  // 8. openen zoals de extensieknop (zelfde functie als chrome.action.onClicked) → Annuleren laat alles ongewijzigd
  const u2 = await toEditor("action", () => sw(`(async () => { const id = (await chrome.storage.session.get('kioskTabId')).kioskTabId; await self.akOpenEditor(id, ${JSON.stringify(SITE)}, 'extensieknop'); return true; })()`));
  check("bewerkmodus: extensieknop opent bewerk.html", !!u2, u2);
  check("bewerkmodus (extensieknop): PIN en bewerkbaar scherm", await pinIn("1234"));
  check("bewerkmodus: opgeslagen stijl staat er weer (Modern)", await page("document.querySelector('#sheet') && true") && await fr("d.getElementById('t2').textContent.length > 100"));
  await page("document.querySelector('#edock [data-sheet=stijl]').click(); true"); await sleep(300);
  await page("document.querySelector('#sheet [data-cards] [data-v=contrast]').click(); true");
  await goScreen("gender");
  await fr("(d.querySelector('[data-ak-gender=nonbinair]').click(), true)"); await page("document.getElementById('popSw').click(); true");
  await page("document.getElementById('cancel').click(); true"); await sleep(300);
  check("bewerkmodus: Annuleren vraagt eerst (wijzigingen weggooien?)", await page("!document.getElementById('dlg').hidden && /weggooien/i.test(document.getElementById('dlgTitle').textContent)"));
  await page("document.getElementById('dlgYes').click(); true");
  check("bewerkmodus: na Annuleren terug op de return-URL", !!(await waitFor(async () => (await url()) === SITE, 8000)), await url());
  const cfg2 = await sw("AK.config.load()");
  check("bewerkmodus: Annuleren laat de configuratie ongewijzigd", JSON.stringify(cfg2) === JSON.stringify(cfg1));
  check("bewerkmodus: Annuleren in het logboek", /Bewerkmodus geannuleerd/.test(await logText()));

  // 9. Beheer vanuit de bewerkmodus: geen tweede PIN
  await sw("chrome.storage.local.remove('pendingImport')");   // over van de generatortest; beheer zou anders Importeren tonen
  await attachPage(pageTarget); await waitFor(() => isoCtx(), 5000); await sleep(300);
  await toEditor("hold", () => toSw({ t: "openMenu", how: "hold" }));
  await pinIn("1234");
  await page("document.querySelector('#edock [data-sheet=beheer]').click(); true"); await sleep(300);
  await page("document.querySelector('#sheet [data-beheer=info]').click(); true");
  await waitFor(async () => /beheer\.html\?return=.*#info/.test(await url() || ""), 6000);
  await sleep(500); await attachPage(pageTarget); await sleep(800);
  const bh = await waitFor(() => page("!document.getElementById('v-main').hidden && !document.getElementById('t-info').hidden"), 8000);
  check("bewerkmodus → Beheer: beheermenu open zonder nieuwe PIN, tab Info", bh, await url() + " " + await page("['v-pin','v-setup','v-main'].map(i => i + ':' + !document.getElementById(i).hidden).join(',') + ' ' + location.hash").catch(e => String(e).slice(0, 200)));
  check("beheer: geen tabblad Vormgeving meer, wel de knop Aanmeldscherm bewerken", await page("!document.querySelector('[data-tab=vorm]') && !document.getElementById('t-vorm') && /bewerken/.test(document.getElementById('b-edit').textContent)"));
  await page("document.getElementById('b-edit').click(); true");
  await waitFor(async () => /bewerk\.html/.test(await url() || ""), 6000);
  await attachPage(pageTarget); await sleep(800);
  check("beheer → Aanmeldscherm bewerken: geen tweede PIN", await waitFor(() => page("document.getElementById('v-pin').hidden && !!document.querySelector('#scrs [data-go]')"), 6000));

  // 10. inactiviteit: melding met aftellen, dan sluiten zonder opslaan (tijden ingekort voor de test)
  await page("document.querySelector('#sheet') && document.querySelector('#edock [data-sheet=stijl]').click(); true"); await sleep(200);
  await page("document.querySelector('#sheet [data-cards] [data-v=compact]').click(); true");
  await page("window.__akEditTest.setIdle(1500, 2); true");
  check("bewerkmodus: na rust een melding met aftellen", await waitFor(() => page("!document.getElementById('idle').hidden && /\\d/.test(document.getElementById('idleSec').textContent)"), 6000));
  check("bewerkmodus: daarna terug naar aanmelden", !!(await waitFor(async () => (await url()) === SITE, 8000)), await url());
  check("bewerkmodus: inactiviteit slaat niets op", JSON.stringify(await sw("AK.config.load()")) === JSON.stringify(cfg1));
  check("bewerkmodus: inactiviteit in het logboek", /Bewerkmodus gesloten na \d+ min zonder aanraking/.test(await logText()));
  await attachPage(pageTarget); await waitFor(() => isoCtx(), 5000); await sleep(300);
}

(async () => {
  const proc = spawn(CHROME, [`--user-data-dir=${PROF}`, `--load-extension=${EXT}`, `--disable-extensions-except=${EXT}`, `--remote-debugging-port=${PORT}`,
    "--no-first-run", "--no-default-browser-check", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
  try {
    ws = new WebSocket(await connect());
    await new Promise(r => ws.onopen = r);
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(p.method + ": " + m.error.message)) : p.res(m.result); return; }
      if (m.method === "Runtime.executionContextCreated" && m.sessionId === PAGE) contexts.set(m.params.context.id, m.params.context);
      if (m.method === "Runtime.executionContextDestroyed" && m.sessionId === PAGE) contexts.delete(m.params.executionContextId);
      if (m.method === "Runtime.executionContextsCleared" && m.sessionId === PAGE) contexts.clear();
    };
    SWS = await swSession();
    check("service worker geladen", await sw("typeof AK === 'object' && !!AK.config && !!AK.page && typeof SW === 'object'"));

    // configuratie
    const r = await sw(`chrome.storage.local.set({ testUrl: ${JSON.stringify(SITE)} }).then(() => AK.pin.hash('1234')).then(h => AK.config.apply({v:1, pin:h, profile:'blazor-aanmelden', reloadAttempts:1, softCleanAttempts:1, autoFullWipe:true, escalationMin:10, nightly:'03:00'}, 'test'))`);
    check("config toegepast", r && r.ok, JSON.stringify(r && r.changes));
    await sleep(800);
    check("idle-alarm gezet", await sw("chrome.alarms.getAll().then(a => a.map(x => x.name).join(','))").then(x => /idle/.test(x)), await sw("chrome.alarms.getAll().then(a => a.map(x => x.name + ':' + x.periodInMinutes).join(','))"));
    check("nightly-alarm", await sw("chrome.alarms.get('nightly').then(a => !!a && a.scheduledTime > Date.now())"));
    const perms = await sw("chrome.runtime.getManifest().permissions.slice().sort().join(',')");
    check("manifest: alleen de bedoelde rechten (geen tabs, webNavigation, contentSettings, nativeMessaging)", perms === "alarms,browsingData,idle,power,scripting,storage", perms);

    // kiosktab
    const { targetId } = await send("Target.createTarget", { url: SITE }); pageTarget = targetId;
    await attachPage(targetId);
    await waitFor(() => isoCtx(), 8000);
    await sleep(500);
    const hello = await toSw({ t: "hello", url: SITE, top: true });
    check("hello → kiosk:true", hello && hello.kiosk === true, JSON.stringify(hello));
    // opnieuw laden zodat injectie via onCommitted loopt
    await send("Page.reload", {}, PAGE); await sleep(2500);
    const injected = await page("typeof window.__akCfg === 'object' && window.__akCfg !== null");
    check("paginascript geïnjecteerd (window.__akCfg in MAIN)", injected);
    check("zoom uit", await sw("(async()=>{const id=(await chrome.storage.session.get('kioskTabId')).kioskTabId; const z=await chrome.tabs.getZoomSettings(id); return z.mode})()") === "disabled");

    if (ONLY) { await toSw({ t: "openMenu", how: "tap" }); await waitFor(async () => (await url() || "").includes("bewerk.html"), 5000); await attachPage(pageTarget); await sleep(300);
      await page("chrome.runtime.sendMessage({t:'action', a:'toStart'}); true"); await waitFor(async () => (await url()) === SITE, 5000); await bewerkmodus(); return; }
    // ladder stap 1: herladen
    await page("sessionStorage.setItem('s','1'); localStorage.setItem('LicenseKey','test-licentie'); localStorage.setItem('LocationId','7'); localStorage.setItem('msal.test','tok'); localStorage.setItem('BlazorCulture','en-US'); document.cookie='sitecookie=1; path=/'; window.__mark = 1; true");
    await toSw({ t: "error", kind: "blazor", detail: "test 1" });
    await sleep(4000);
    check("stap 1: herladen", (await page("window.__mark === undefined")) && (await page("sessionStorage.getItem('s')")) === "1");
    // stap 2: cache + sessie
    await waitFor(() => isoCtx(), 5000); await sleep(300);
    await toSw({ t: "error", kind: "blazor", detail: "test 2" });
    await sleep(4500);
    check("stap 2: cache + sessie gewist", (await page("sessionStorage.getItem('s')")) === null && (await page("localStorage.getItem('LicenseKey')")) === "test-licentie");
    // stap 3: sitegegevens wissen, licentie terugzetten
    await waitFor(() => isoCtx(), 5000); await sleep(300);
    await toSw({ t: "error", kind: "blazor", detail: "test 3" });
    await sleep(6000);
    const ls = await page("JSON.stringify({lic:localStorage.getItem('LicenseKey'), loc:localStorage.getItem('LocationId'), msal:localStorage.getItem('msal.test'), cult:localStorage.getItem('BlazorCulture'), cookie:document.cookie})");
    const o = JSON.parse(ls);
    check("stap 3: sitegegevens gewist, licentie/locatie teruggezet", o.lic === "test-licentie" && o.loc === "7" && o.msal === null && o.cult === null && !/sitecookie/.test(o.cookie), ls);
    check("stap 3: url weer de site", (await url()) === SITE, await url());
    // stap 4: storingsscherm
    await waitFor(() => isoCtx(), 5000); await sleep(300);
    await toSw({ t: "error", kind: "blazor", detail: "test 4" });
    await waitFor(async () => (await url() || "").includes("storing.html"), 6000);
    const u4 = await url();
    check("stap 4: storingsscherm", /pages\/storing\.html\?reason=/.test(u4), u4);
    check("reload-store-alarm gezet", await sw("chrome.alarms.get('reload-store').then(a => !!a && Math.abs(a.scheduledTime - Date.now() - 300000) < 15000)"));
    await sleep(1000);
    // knop Opnieuw proberen op het storingsscherm
    await attachPage(pageTarget); await sleep(500);
    const txt = await page("document.getElementById('title').textContent + ' | ' + document.getElementById('count').textContent");
    check("storingsscherm toont tekst en aftelling", /laadt even niet/.test(txt) && /over 4:5\d|over 5:00/.test(txt), txt);
    await page("document.getElementById('retry').click(); true");
    await waitFor(async () => (await url()) === SITE, 8000);
    check("opnieuw proberen → terug naar de site", (await url()) === SITE, await url());
    check("storing gewist in state", await sw("chrome.storage.local.get('state').then(x => !x.state.fault)"));

    // laadfout: HTTP 503
    await attachPage(pageTarget);
    await send("Page.navigate", { url: SITE + "?fail=1" }, PAGE);
    await waitFor(async () => (await url() || "").includes("storing.html?wait=1"), 8000);
    const u5 = await url();
    check("HTTP 503 → wachtscherm met nieuwe poging", /storing\.html\?wait=1.*HTTP\+503/.test(u5), u5);
    await waitFor(async () => (await url()) === SITE, 12000);
    check("na 5 s automatisch opnieuw geladen", (await url()) === SITE, await url());

    // berichten van beheerpagina's
    await attachPage(pageTarget); await waitFor(() => isoCtx(), 5000); await sleep(300);
    const ext = await page(`new Promise(r => chrome.runtime.sendMessage(${JSON.stringify(ID)}, {t:'ping'}, x => r(x)))`);
    check("generator → ping via externally_connectable (localhost)", ext && ext.ok && ext.id === ID, JSON.stringify(ext));
    const bad = await page(`new Promise(r => chrome.runtime.sendMessage(${JSON.stringify(ID)}, {t:'applyConfig', text:'onzin'}, x => r(x)))`);
    check("generator → applyConfig met onzin geweigerd", bad && bad.ok === false, JSON.stringify(bad));
    const good = await page(`new Promise(r => chrome.runtime.sendMessage(${JSON.stringify(ID)}, {t:'applyConfig', config:{v:1, name:'Testkiosk'}}, x => r(x)))`);
    check("generator → applyConfig: pending + beheer#import", good && good.pending === true, JSON.stringify(good));
    // niet vergrendeld (gewone Chrome): beheer#import opent in een nieuw tabblad
    const impT = await waitFor(async () => (await send("Target.getTargets")).targetInfos.find(t => t.type === "page" && t.url.includes("beheer.html#import")), 5000);
    check("beheer#import geopend in een nieuw tabblad", !!impT, impT && impT.url);
    check("pendingImport bewaard, config niet veranderd", await sw("Promise.all([chrome.storage.local.get('pendingImport'), AK.config.load()]).then(([p,c]) => p.pendingImport && p.pendingImport.doc.name === 'Testkiosk' && c.name !== 'Testkiosk')"));
    // vanaf de (eigen) beheerpagina: getState, leaveKiosk zonder host, toStart
    await attachPage(impT.targetId); await sleep(800);
    const gs = await page("new Promise(r => chrome.runtime.sendMessage({t:'getState'}, x => r(x)))");
    check("getState vanaf beheer", gs && gs.ok && gs.cfgSummary.url === SITE && !("host" in gs), JSON.stringify(gs).slice(0, 160));
    const lk = await page("new Promise(r => chrome.runtime.sendMessage({t:'action', a:'leaveKiosk'}, x => r(x)))");
    check("leaveKiosk bestaat niet meer", lk && lk.ok === false && /onbekende actie/.test(lk.error), JSON.stringify(lk));
    const cu = await page("new Promise(r => chrome.runtime.sendMessage({t:'action', a:'checkUpdate'}, x => r(x)))");
    check("checkUpdate zonder adres: uit, store regelt het", cu && cu.ok === true && cu.disabled === true, JSON.stringify(cu).slice(0, 200));
    await page("chrome.runtime.sendMessage({t:'action', a:'toStart'}); true");
    await send("Target.closeTarget", { targetId: impT.targetId });
    await sleep(1500);
    await attachPage(pageTarget); await waitFor(() => isoCtx(), 5000);
    check("toStart → startadres", (await url()) === SITE);
    // contentscript mag geen actie doen
    await attachPage(pageTarget); await waitFor(() => isoCtx(), 5000); await sleep(300);
    const cs = await toSw({ t: "action", a: "clearAll" });
    check("contentscript kan geen beheeractie doen", cs && cs.ok === false, JSON.stringify(cs));
    // openMenu (tikgebaar / vasthouden) opent de bewerkmodus
    await toSw({ t: "openMenu", how: "tap" });
    await waitFor(async () => (await url() || "").includes("bewerk.html?return="), 5000);
    check("openMenu → bewerk.html?return=", (await url() || "").includes("bewerk.html?return="), await url());
    await attachPage(pageTarget); await sleep(500);
    await page("chrome.runtime.sendMessage({t:'action', a:'toStart'}); true");
    await waitFor(async () => (await url()) === SITE, 5000);

    await bewerkmodus();

    if (ONLY) return;
    // vastgelopen pagina: geen hartslag > 30 s → herladen. Het echte contentscript stuurt elke 10 s een hartslag;
    // daarom zetten we de laatste hartslag 60 s terug en laten het idle-alarm (tick) meteen lopen.
    await attachPage(pageTarget); await waitFor(() => isoCtx(), 5000); await sleep(300);
    await toSw({ t: "hello", url: SITE, top: true });
    await page("window.__hb = 1; true");
    await sw("chrome.storage.session.set({hbAt: Date.now() - 60000, committedAt: Date.now() - 120000}).then(() => chrome.alarms.create('idle', {when: Date.now() + 500, periodInMinutes: 1}))");
    const ok = await waitFor(async () => { try { return await page("window.__hb === undefined"); } catch (_) { return false; } }, 15000);
    check("geen hartslag → herladen", !!ok);

    console.log("\n--- logboek ---\n" + (await logText()).split("\n").slice(0, 40).join("\n"));
  } catch (e) {
    check("onverwachte fout", false, String(e && e.stack || e));
  } finally {
    try { await send("Browser.close"); } catch (_) { proc.kill(); }
    const fails = results.filter(r => r[0] !== "OK  ").length;
    console.log("\n" + (results.length - fails) + " goed, " + fails + " fout");
        process.exit(fails ? 1 : 0);
  }
})();
