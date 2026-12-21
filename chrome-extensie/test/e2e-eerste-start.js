// E2E eerste start (headless, verse profielmap): extensie installeren → de aanmeldsite opent zoals hij is (geen welkomtabblad,
// geen vormgeving) → menu (5x linksonder) vraagt een PIN → na 'PIN opslaan' het menu → Generator openen (met #tok=) → toepassen zet de
// vormgeving aan. De echte aanmeldsite wordt geblokkeerd (host-resolver-rules); getest wordt op de testsite.
// Vooraf: chrome-extensie\bouw.ps1 -ZonderZip en test\serve.ps1 (poort 8099). Draaien: node chrome-extensie/test/e2e-eerste-start.js
// Eigen poorten: CDP 9342, generator-stand-in 8098. Nooit de Chrome van de gebruiker (9338/9339/9341).
const { spawn } = require("child_process"), path = require("path"), http = require("http");
const EXT = path.join(__dirname, "..");
const CHROME = process.env.LOCALAPPDATA + "\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe";
const PROF = path.join(require("os").tmpdir(), "ak-e2e-eerste-" + ("x") + Date.now());
const PORT = Number(process.env.CDP_PORT) || 9342, SITE = "http://localhost:8099/site.html", GENP = 8098, GEN = "http://127.0.0.1:" + GENP + "/gen.html", ID = "pkjddnmbfigellnjbcgnklnebobolefg";
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra) => { if (!ok) fails++; console.log((ok ? "OK   " : "FOUT ") + name + (extra ? "  (" + extra + ")" : "")); };
let ws, seq = 0; const pending = new Map();
function send(method, params = {}, sessionId) { const id = ++seq; ws.send(JSON.stringify({ id, method, params, sessionId })); return new Promise((res, rej) => pending.set(id, { res, rej, method })); }
async function connect() { for (let i = 0; i < 50; i++) { try { return (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch (_) { await sleep(200); } } throw new Error("geen CDP"); }
async function evalIn(sid, expr) { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, sid); if (r.exceptionDetails) throw new Error("eval: " + JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; }
async function swSession() { for (let i = 0; i < 50; i++) { const { targetInfos } = await send("Target.getTargets"); const t = targetInfos.find(t => t.type === "service_worker" && t.url.startsWith("chrome-extension://" + ID)); if (t) { const { sessionId } = await send("Target.attachToTarget", { targetId: t.targetId, flatten: true }); await send("Runtime.enable", {}, sessionId); return sessionId; } await sleep(300); } throw new Error("geen service worker"); }
let SWS; const sw = async e => { try { return await evalIn(SWS, e); } catch (x) { if (/eval:/.test(x.message)) throw x; SWS = await swSession(); return evalIn(SWS, e); } };
const pages = async () => (await send("Target.getTargets")).targetInfos.filter(t => t.type === "page");
async function inPage(t, expr) { const { sessionId } = await send("Target.attachToTarget", { targetId: t.targetId, flatten: true }); await send("Runtime.enable", {}, sessionId); try { return await evalIn(sessionId, expr); } finally { try { await send("Target.detachFromTarget", { sessionId }); } catch (_) { /* */ } } }
async function waitFor(fn, ms) { const end = Date.now() + ms; let v; while (Date.now() < end) { try { v = await fn(); if (v) return v; } catch (_) { /* */ } await sleep(300); } return v; }

(async () => {
  const srv = http.createServer((q, r) => { r.setHeader("content-type", "text/html"); r.end("<!doctype html><title>generator</title>generator-stand-in"); }).listen(GENP, "127.0.0.1");
  const proc = spawn(CHROME, [`--user-data-dir=${PROF}`, `--load-extension=${EXT}`, `--disable-extensions-except=${EXT}`, `--remote-debugging-port=${PORT}`,
    "--host-resolver-rules=MAP aanmeldfunctie.exquise.nl 127.0.0.1:9",
    ...(process.env.HEADED ? [] : ["--headless=new"]), "--no-first-run", "--no-default-browser-check", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
  try {
    ws = new WebSocket(await connect()); await new Promise(r => ws.onopen = r);
    ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(p.method + ": " + m.error.message)) : p.res(m.result); } };
    SWS = await swSession();
    const kid0 = await waitFor(() => sw("chrome.storage.session.get('kioskTabId').then(x=>x.kioskTabId)"), 10000);
    await sleep(800);
    check("na installatie: een kiosktab, geen welkom- of PIN-tabblad", typeof kid0 === "number" && !(await pages()).some(t => /pages\/menu\.html/.test(t.url)));
    const kurl = await sw(`chrome.tabs.get(${kid0}).then(t => t.pendingUrl || t.url)`);
    const lg0 = String(await sw("AK.log.read()"));
    check("die kiosktab opent de aanmeldsite (hier geblokkeerd: storingsscherm mag)", /Aanmeldsite geopend \(installatie\)/.test(lg0) && (/aanmeldfunctie\.exquise\.nl/.test(kurl || "") || /storing\.html/.test(kurl || "")), kurl);
    await sw(`chrome.storage.local.set({ testUrl: ${JSON.stringify(SITE)}, testGen: ${JSON.stringify(GEN)} })`);
    await sw(`chrome.tabs.update(${kid0}, { url: ${JSON.stringify(SITE)} })`);
    const siteT = await waitFor(async () => (await pages()).find(t => t.url.startsWith(SITE)), 10000);
    await sleep(2500);
    check("zonder instellingen: originele site (geen paginascript, icoon blauw)", !(await inPage(siteT, "!!window.__akCfg")) && (await sw("self.akIconOn()")) === false);
    check("lookSet uit, nog geen PIN", (await sw("AK.config.load().then(c => !c.lookSet && !c.pin)")) === true);
    // 5x linksonder = openMenu in de kiosktab
    await sw(`self.akOpenMenu(${kid0}, ${JSON.stringify(SITE)}, "test")`);
    const menuT = await waitFor(async () => (await pages()).find(t => /pages\/menu\.html/.test(t.url)), 10000);
    await waitFor(() => inPage(menuT, "!document.getElementById('s-pin').hidden"), 8000);
    const txt = await inPage(menuT, "document.body.innerText");
    check("menu zonder PIN: meteen 'Stel een PIN in' met uitleg, geen keuzescherm", /Stel een PIN in/.test(txt) && /5 keer tikken/.test(txt) && !document_has(txt, "Deze computer instellen") && !/\bu\b/.test(txt), txt.slice(0, 240));
    const keysRes = await inPage(menuT, "(()=>{const k=[...document.querySelectorAll('#pin-keys button')]; const t=d=>k.find(b=>b.textContent===d).click(); ['1','2','3','4','5','6'].forEach(t); k.find(b=>b.getAttribute('aria-label')).click(); return [k.length, document.getElementById('np1').value, document.getElementById('np2').value, document.getElementById('np1').getAttribute('inputmode')].join('|')})()");
    check("eigen cijferblok voor de PIN: 4 cijfers in het eerste veld, daarna het tweede; geen schermtoetsenbord", keysRes === "11|1234|5|none", String(keysRes));
    await inPage(menuT, "(()=>{document.getElementById('np1').value='12345'; document.getElementById('np2').value='12345'; document.getElementById('pin-save').click(); return true})()");
    await sleep(400);
    check("PIN van 5 cijfers wordt geweigerd (precies 4)", await inPage(menuT, "/precies 4 cijfers/.test(document.getElementById('pin-msg').textContent)"));
    await inPage(menuT, "(()=>{document.getElementById('np1').value='4321'; document.getElementById('np2').value='4321'; document.getElementById('pin-save').click(); return true})()");
    await sleep(1500);
    check("na 'PIN opslaan' opent de generator niet vanzelf", !(await pages()).some(t => t.url.startsWith(GEN)));
    const menuTxt = await inPage(menuT, "document.getElementById('s-menu').hidden ? '' : document.body.innerText");
    check("na 'PIN opslaan' toont het menu: Generator openen, QR-code scannen, Altijd volledig scherm",
      /Generator openen/.test(menuTxt) && /QR-code scannen/.test(menuTxt) && /Altijd volledig scherm/.test(menuTxt), menuTxt.slice(0, 200));
    check("vinkje volledig scherm staat uit en kan aan", await inPage(menuT, "(()=>{const b=document.getElementById('full-on'); return !b.checked && !b.disabled})()"));
    await inPage(menuT, "(()=>{document.getElementById('b-gen').click(); return true})()");
    const genT = await waitFor(async () => (await pages()).find(t => t.url.startsWith(GEN)), 10000);
    check("'Generator openen' opent de generator", !!genT, genT && genT.url);
    const tok = genT && (/[#&]tok=([0-9a-f]{32})$/.exec(genT.url) || [])[1];
    check("met toegangstoken (geen tweede PIN-vraag) en de instellingen (#ak=)", !!tok && /#ak=AK1/.test(genT.url) && await sw(`chrome.storage.session.get('genTokens').then(x => !!(x.genTokens||{})['${tok}'])`));
    const site2 = await waitFor(async () => (await pages()).find(t => t.url.startsWith(SITE)), 8000);
    check("de kiosktab staat nog op de aanmeldsite", !!site2 && (await sw("chrome.storage.session.get('kioskTabId').then(x=>x.kioskTabId)")) === kid0);
    check("PIN 4321 werkt", (await sw("AK.config.load().then(c => AK.pin.verify('4321', c.pin))")) === true);
    check("na alleen een PIN nog steeds de originele site", (await sw("AK.config.load().then(c => c.lookSet)")) === false);
    await waitFor(() => inPage(genT, "typeof chrome !== 'undefined' && !!chrome.runtime && !!chrome.runtime.sendMessage"), 8000);
    const msg = JSON.stringify({ t: "applyConfig", config: { v: 1, style: "modern", name: "Test" }, token: tok });
    const ap = await inPage(genT, `new Promise(r => chrome.runtime.sendMessage('${ID}', ${msg}, x => r(x)))`);
    check("toepassen vanuit de generator met token", ap && ap.ok && ap.applied, JSON.stringify(ap));
    await sleep(3500);
    const site3 = (await pages()).find(t => t.url.startsWith(SITE));
    check("daarna vormgeving actief (paginascript, icoon groen)", !!site3 && await inPage(site3, "!!window.__akCfg") && (await waitFor(() => sw("self.akIconOn()"), 5000)) === true);
    // Altijd volledig scherm: via het menu (sw-bericht zoals het vinkje), dan het venster van de kiosktab schermvullend.
    const winState = () => sw(`chrome.storage.session.get('kioskTabId').then(x => chrome.tabs.get(x.kioskTabId)).then(t => chrome.windows.get(t.windowId)).then(w => w.state)`);
    const fs = await sw("self.akSetFullscreen(true)");
    check("Altijd volledig scherm aan: opgeslagen", fs && fs.ok && (await sw("chrome.storage.local.get('fullscreen').then(x=>x.fullscreen)")) === true);
    check("... en het venster is schermvullend", (await waitFor(async () => (await winState()) === "fullscreen" || null, 5000)) === true, await winState());
    await sw(`chrome.storage.session.get('kioskTabId').then(x => chrome.tabs.get(x.kioskTabId)).then(t => chrome.windows.update(t.windowId, { state: "normal" }))`);
    const site4 = (await pages()).find(t => t.url.startsWith(SITE));
    await inPage(site4, "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F11', bubbles: true })), true");
    check("F11 op de pagina: PIN-vraag, venster blijft schermvullend", (await waitFor(async () => (await sw(`chrome.storage.session.get('kioskTabId').then(x => chrome.tabs.get(x.kioskTabId)).then(t => t.url || t.pendingUrl)`)).includes("f11=1") || null, 5000)) === true && (await winState()) === "fullscreen", await winState());
    const setNormal = () => sw(`chrome.storage.session.get('kioskTabId').then(x => chrome.tabs.get(x.kioskTabId)).then(t => chrome.windows.update(t.windowId, { state: "normal" }))`);
    await setNormal();
    check("met F11 uit zonder PIN: meteen weer schermvullend", (await waitFor(async () => (await winState()) === "fullscreen" || null, 5000)) === true, await winState());
    check("... en de PIN-vraag staat in de kiosktab", (await waitFor(async () => (await sw(`chrome.storage.session.get('kioskTabId').then(x => chrome.tabs.get(x.kioskTabId)).then(t => t.url || t.pendingUrl)`)).includes("f11=1") || null, 5000)) === true);
    await sw(`chrome.runtime.sendMessage({ t: "unlockFull", leave: true })`).catch(() => {});
    await sw("self.akUnlock && self.akUnlock(true)");
    check("goede PIN via F11: uit volledig scherm", (await waitFor(async () => (await winState()) !== "fullscreen" || null, 5000)) === true, await winState());
    await sw(`chrome.runtime.sendMessage({ t: "unlockFull" })`).catch(() => {});
    await sw("chrome.storage.session.set({ fullUnlockUntil: Date.now() + 300000 })");
    await setNormal();
    await new Promise(r => setTimeout(r, 1500));
    check("na de PIN mag F11: blijft uit volledig scherm", (await winState()) !== "fullscreen", await winState());
    await sw("chrome.storage.session.set({ fullUnlockUntil: Date.now() - 1000 })");
    await sw("self.akTick()");
    check("vrijgave verlopen: weer schermvullend", (await waitFor(async () => (await winState()) === "fullscreen" || null, 5000)) === true, await winState());
    await sw("self.akSetFullscreen(false)");
    check("uit: niet meer schermvullend", (await waitFor(async () => (await winState()) !== "fullscreen" || null, 5000)) === true, await winState());
  } catch (e) { fails++; console.log("FOUT onverwacht: " + (e && e.stack || e)); }
  finally {
    try { await send("Browser.close"); } catch (_) { try { proc.kill(); } catch (__) { /* */ } }
    srv.close(); console.log(fails ? "\n" + fails + " fout" : "\nalles goed"); process.exit(fails ? 1 : 0);
  }
})();
function document_has(t, s) { return t.indexOf(s) >= 0; }
