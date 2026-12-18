// E2E eerste start (headless, verse profielmap): extensie installeren → "Stel een PIN in" → PIN → dit tabblad gaat naar de
// aanmeldsite (testpagina) en blijft de kiosktab → inloggen nabootsen met localStorage-tokens → generator opent vanzelf met #tok=.
// Vooraf: chrome-extensie\bouw.ps1 -ZonderZip en test\serve.ps1 (poort 8099). Draaien: node chrome-extensie/test/e2e-eerste-start.js
// Eigen poorten: CDP 9342, generator-stand-in 8098. Nooit de Chrome van de gebruiker (9338/9339/9341).
const { spawn } = require("child_process"), path = require("path"), http = require("http");
const EXT = path.join(__dirname, "..");
const CHROME = process.env.LOCALAPPDATA + "\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe";
const PROF = path.join(require("os").tmpdir(), "ak-e2e-eerste-" + (process.env.ROUTE || "x") + Date.now());
const PORT = Number(process.env.CDP_PORT) || 9342, SITE = "http://localhost:8099/site.html", GENP = 8098, GEN = "http://127.0.0.1:" + GENP + "/gen.html", ID = "pkjddnmbfigellnjbcgnklnebobolefg";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROUTE = process.env.ROUTE || "";   // pc | qr | qrpin; leeg = alle routes achter elkaar (elk met een verse profielmap)
if (!ROUTE) { let bad = 0; for (const r of ["pc", "qr", "qrpin"]) { console.log("\n=== route " + r + " ==="); const x = require("child_process").spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { ROUTE: r }), stdio: "inherit" }); if (x.status) bad++; } process.exit(bad ? 1 : 0); }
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

async function qrRoute(menuT) {
  const withPin = ROUTE === "qrpin";
  const doc = { v: 1, name: "Balie QR", style: "modern" };
  if (withPin) doc.pin = await sw("AK.pin.hash('4321')");
  await inPage(menuT, "document.getElementById('st-qr').click(); true");
  await sleep(800);
  check("QR-route: scanscherm opent (camera of melding)", await inPage(menuT, "!document.getElementById('s-apply').hidden && /QR-code scannen/.test(document.getElementById('apply-title').textContent)"));
  await inPage(menuT, `setTimeout(() => window.akFirstQr(${JSON.stringify(doc)}), 0); true`);
  if (!withPin) {
    await sleep(500);
    check("QR zonder PIN: direct daarna een PIN kiezen (geen menu)", await inPage(menuT, "!document.getElementById('s-pin').hidden && /bevat geen PIN/.test(document.getElementById('pin-lead').textContent) && document.getElementById('s-menu').hidden"));
    await inPage(menuT, "(()=>{document.getElementById('np1').value='4321'; document.getElementById('np2').value='4321'; document.getElementById('pin-save').click(); return true})()");
  }
  const siteT = await waitFor(async () => (await pages()).find(t => t.url.startsWith(SITE)), 15000);
  check("daarna gaat het tabblad naar de aanmeldsite", !!siteT, siteT && siteT.url);
  const cfg = await sw("AK.config.load()");
  check("config uit de QR is toegepast (naam, stijl) en PIN staat erin", cfg.name === "Balie QR" && cfg.style === "modern" && /^pbkdf2-sha256\$/.test(cfg.pin), cfg.name + "/" + cfg.style);
  check("dezelfde PIN werkt op deze verse extensie (4321), een andere niet", (await sw("AK.config.load().then(c => AK.pin.verify('4321', c.pin))")) === true && (await sw("AK.config.load().then(c => AK.pin.verify('1111', c.pin))")) === false);
  check("geen apart menu-tabblad (toepassen zonder extra menu)", (await pages()).filter(t => /pages\/menu\.html/.test(t.url)).length === 0);
  const banner = await waitFor(() => inPage(siteT, "(document.querySelector('[data-ak-setup]')||{}).textContent||''"), 8000);
  check("balkje: log in en kies licentie, administratie en de locatie waar deze tablet staat", /waar deze tablet staat/.test(banner || ""), banner);
  await inPage(siteT, `(()=>{localStorage.setItem('BearerToken', JSON.stringify('b'.repeat(20))); localStorage.setItem('WrappedToken', JSON.stringify('w'.repeat(20))); localStorage.setItem('Location', JSON.stringify({Id: 7, Naam: 'Kwadijk'})); return true})()`);
  await sleep(4500);
  check("ingelogd: de generator opent in deze route nooit vanzelf", !(await pages()).some(t => t.url.startsWith(GEN)));
  check("balkje weg en eerste start afgerond", !(await inPage(siteT, "!!document.querySelector('[data-ak-setup]')")) && (await sw("chrome.storage.local.get('state').then(x=>x.state&&x.state.setup)")) === "done");
  check("icoon groen (eigen instellingen actief)", (await waitFor(() => sw("self.akIconOn()"), 6000)) === true);
}

(async () => {
  const srv = http.createServer((q, r) => { r.setHeader("content-type", "text/html"); r.end("<!doctype html><title>generator</title>generator-stand-in"); }).listen(GENP, "127.0.0.1");
  const proc = spawn(CHROME, [`--user-data-dir=${PROF}`, `--load-extension=${EXT}`, `--disable-extensions-except=${EXT}`, `--remote-debugging-port=${PORT}`,
    ...(process.env.HEADED ? [] : ["--headless=new"]), "--no-first-run", "--no-default-browser-check", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
  try {
    ws = new WebSocket(await connect()); await new Promise(r => ws.onopen = r);
    ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(p.method + ": " + m.error.message)) : p.res(m.result); } };
    SWS = await swSession();
    await sw(`chrome.storage.local.set({ testUrl: ${JSON.stringify(SITE)}, testGen: ${JSON.stringify(GEN)} })`);
    const menuT = await waitFor(async () => (await pages()).find(t => t.url.startsWith("chrome-extension://" + ID + "/pages/menu.html")), 15000);
    check("na installatie opent het tabblad 'Stel een PIN in'", !!menuT, menuT && menuT.url);
    await waitFor(() => inPage(menuT, "!!document.getElementById('st-pc') && document.getElementById('s-start') && !document.getElementById('s-start').hidden"), 10000);
    const t0 = await inPage(menuT, "document.body.innerText");
    check("eerste scherm: twee keuzes met uitleg in één zin, met 'je'", /Deze computer instellen/.test(t0) && /Instel-QR-code scannen/.test(t0) && /kioskhouder/.test(t0) && /je kiest een PIN/i.test(t0) && !/\bu\b/.test(t0), t0.slice(0, 300));
    if (ROUTE !== "pc") await qrRoute(menuT); else {
    await inPage(menuT, "document.getElementById('st-pc').click(); true");
    await waitFor(() => inPage(menuT, "!!document.getElementById('pin-steps') && !document.getElementById('pin-steps').hidden"), 10000);
    const txt = await inPage(menuT, "document.body.innerText");
    check("uitleg met stappen en 'je' (geen 'u')", /Stel een PIN in/.test(txt) && /PIN kiezen/.test(txt) && /Inloggen op de aanmeldsite/.test(txt) && /Instellingen aanpassen/.test(txt) && !/\bu\b/.test(txt), txt.slice(0, 200));
    const kid0 = await sw("chrome.storage.session.get('kioskTabId').then(x=>x.kioskTabId)");
    // PIN instellen in het menu
    await inPage(menuT, "(()=>{document.getElementById('np1').value='12345'; document.getElementById('np2').value='12345'; document.getElementById('pin-save').click(); return true})()");
    await sleep(400);
    check("PIN van 5 cijfers wordt geweigerd (precies 4)", await inPage(menuT, "/precies 4 cijfers/.test(document.getElementById('pin-msg').textContent) && document.getElementById('np1').maxLength === 4"));
    await inPage(menuT, "(()=>{document.getElementById('np1').value='4321'; document.getElementById('np2').value='4321'; document.getElementById('pin-save').click(); return true})()");
    const siteT = await waitFor(async () => (await pages()).find(t => t.url.startsWith(SITE)), 15000);
    check("na 'PIN opslaan' gaat het tabblad naar de aanmeldsite", !!siteT, siteT && siteT.url);
    const kid1 = await sw("chrome.storage.session.get('kioskTabId').then(x=>x.kioskTabId)");
    const siteId = await sw(`chrome.tabs.query({}).then(ts => (ts.find(t => (t.url||'').startsWith(${JSON.stringify(SITE)}))||{}).id)`);
    check("dat tabblad is de kiosktab", typeof kid1 === "number" && kid1 === siteId, "menutab " + kid0 + ", kiosktab " + kid1 + ", sitetab " + siteId);
    check("geen tweede (sitetab-)tabblad of generator geopend", (await pages()).filter(t => /localhost:8099|127\.0\.0\.1:8098/.test(t.url)).length === 1);
    const banner = await waitFor(() => inPage(siteT, "(document.querySelector('[data-ak-setup]')||{}).textContent||''"), 8000);
    check("uitleg-balkje op de site: log in en kies licentie, administratie en locatie", /licentie, administratie en de locatie/.test(banner || ""), banner);
    await sleep(2500);
    check("zolang er niet is ingelogd: generator blijft dicht", !(await pages()).some(t => t.url.startsWith(GEN)));
    // inloggen nabootsen: tokens + locatie in localStorage
    await inPage(siteT, `(()=>{localStorage.setItem('BearerToken', JSON.stringify('b'.repeat(20))); localStorage.setItem('WrappedToken', JSON.stringify('w'.repeat(20))); return true})()`);
    await sleep(3500);
    check("alleen tokens, nog geen locatie: generator blijft dicht", !(await pages()).some(t => t.url.startsWith(GEN)));
    await inPage(siteT, `(()=>{localStorage.setItem('Location', JSON.stringify({Id: 7, Naam: 'Kwadijk'})); return true})()`);
    const genT = await waitFor(async () => (await pages()).find(t => t.url.startsWith(GEN)), 10000);
    check("ingelogd + licentie + locatie: generator opent vanzelf", !!genT, genT && genT.url);
    const tok = genT && (/#tok=([0-9a-f]{32})$/.exec(genT.url) || [])[1];
    check("met toegangstoken in #tok= (geen tweede PIN-vraag)", !!tok);
    check("token is geldig in de extensie", !!tok && await sw(`chrome.storage.session.get('genTokens').then(x => !!(x.genTokens||{})['${tok}'])`));
    check("banner weg na inloggen", !(await inPage(siteT, "!!document.querySelector('[data-ak-setup]')")));
    await sleep(3500);
    check("eenmalig: geen tweede generator-tab", (await pages()).filter(t => t.url.startsWith(GEN)).length === 1);
    const st = await sw("chrome.storage.local.get('state').then(x=>x.state&&x.state.setup)");
    check("eerste start afgerond (state.setup = done)", st === "done", st);
    // Toepassen met token: direct, geen menu-tab/PIN, sitetab laadt opnieuw met eigen instellingen, icoon groen; ongedaan maken zet terug
    await waitFor(() => inPage(genT, "typeof chrome !== 'undefined' && !!chrome.runtime && !!chrome.runtime.sendMessage"), 8000);
    const extCall = m => inPage(genT, `new Promise(r => chrome.runtime.sendMessage('${ID}', ${JSON.stringify(m)}, x => r(x)))`);
    const sig0 = await inPage(siteT, "(window.__mark=1, JSON.stringify(window.__akCfg||null))");
    const ap = await extCall({ t: "applyConfig", config: { v: 1, style: "modern", name: "Test" }, token: tok });
    check("toepassen met token: direct toegepast (applied, wijzigingen, ongedaan maken mogelijk)", ap && ap.ok && ap.applied && ap.changes.includes("style") && ap.canUndo, JSON.stringify(ap));
    await sleep(3500);
    check("geen menu-tabblad geopend", !(await pages()).some(t => /\/pages\/menu\.html/.test(t.url)));
    check("sitetab laadt opnieuw met de nieuwe instellingen", await inPage(siteT, "window.__mark === undefined") && (await inPage(siteT, "JSON.stringify(window.__akCfg||null)")) !== sig0);
    check("icoon groen", (await waitFor(() => sw("self.akIconOn()"), 5000)) === true);
    check("sitetab is het actieve tabblad", await sw(`chrome.tabs.get(${siteId}).then(t => t.active)`));
    check("zonder token: oude pad (wacht op PIN in het menu)", (await extCall({ t: "applyConfig", config: { v: 1, name: "Zonder" } })).pending === true);
    await sw("chrome.storage.local.remove('pendingImport')");
    for (const t of (await pages()).filter(t => /\/pages\/menu\.html/.test(t.url))) await send("Target.closeTarget", { targetId: t.targetId });
    const un = await extCall({ t: "undoConfig", token: tok });
    check("ongedaan maken zet de vorige config terug", un && un.ok && (await sw("AK.config.load().then(c => c.style)")) === "premium", JSON.stringify(un));
    // "Aanmeldsite openen" in de generator: er blijft precies één sitetab
    const r1 = await sw("self.akShowSite()");
    await sleep(1500);
    const nSite = async () => (await pages()).filter(t => t.url.startsWith(SITE)).length;
    check("na eerste start + 'Aanmeldsite openen': precies één sitetab", r1 && r1.ok && (await nSite()) === 1, JSON.stringify(r1) + " n=" + (await nSite()));
    // sitetab dicht, kiosktab is nu het menu: 'Aanmeldsite openen' hergebruikt dat tabblad
    await sw(`chrome.tabs.update(${siteId}, { url: 'chrome-extension://' + chrome.runtime.id + '/pages/menu.html' })`); await sleep(1500);
    const r2 = await sw("self.akShowSite()"); await sleep(2500);
    check("kiosktab op het menu: wordt de sitetab, geen extra tab", r2 && r2.ok && (await nSite()) === 1 && (await pages()).filter(t => !t.url.startsWith(GEN) && !/about:blank|devtools/.test(t.url)).length <= 2, JSON.stringify(r2) + " n=" + (await nSite()));
    const log = await sw("AK.log.read()"); const lt = typeof log === "string" ? log : JSON.stringify(log);
    check("logboek: geen onwaar 'Aanmeldsite geopend (installatie)'", !/Aanmeldsite geopend \(installatie\)/.test(lt) && /Eerste start: aanmeldsite geopend/.test(lt) && /generator geopend/.test(lt));
    check("kiosktab nog steeds de sitetab", (await sw("chrome.storage.session.get('kioskTabId').then(x=>x.kioskTabId)")) === siteId);
    }
  } catch (e) { fails++; console.log("FOUT onverwacht: " + (e && e.stack || e)); }
  finally {
    try { await send("Browser.close"); } catch (_) { try { proc.kill(); } catch (__) { /* */ } }
    srv.close(); console.log(fails ? "\n" + fails + " fout" : "\nalles goed"); process.exit(fails ? 1 : 0);
  }
})();
