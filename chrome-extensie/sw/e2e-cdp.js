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
const PORT = Number(process.env.CDP_PORT) || 9333, SITE = "http://localhost:" + (Number(process.env.SITEPORT) || 8099) + "/site.html", ID = "pkjddnmbfigellnjbcgnklnebobolefg";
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

(async () => {
  const proc = spawn(CHROME, [`--user-data-dir=${PROF}`, `--load-extension=${EXT}`, `--disable-extensions-except=${EXT}`, `--remote-debugging-port=${PORT}`, "--host-resolver-rules=MAP aanmeldfunctie.exquise.nl 127.0.0.1:9",
    ...(process.env.HEADED ? [] : ["--headless=new"]), "--no-first-run", "--no-default-browser-check", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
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
    const r = await sw(`chrome.storage.local.set({ testUrl: ${JSON.stringify(SITE)} }).then(() => AK.pin.hash('1234')).then(h => AK.config.apply({v:1, pin:h, profile:'blazor-aanmelden', reloadAttempts:1, softCleanAttempts:1, autoFullWipe:true, escalationMin:10, nightly:'03:00', autoOpen:false, style:'premium'}, 'test'))`);
    check("config toegepast", r && r.ok, JSON.stringify(r && r.changes));
    await sleep(800);
    check("idle-alarm gezet", await sw("chrome.alarms.getAll().then(a => a.map(x => x.name).join(','))").then(x => /idle/.test(x)), await sw("chrome.alarms.getAll().then(a => a.map(x => x.name + ':' + x.periodInMinutes).join(','))"));
    check("nightly-alarm", await sw("chrome.alarms.get('nightly').then(a => !!a && a.scheduledTime > Date.now())"));
    const perms = await sw("chrome.runtime.getManifest().permissions.slice().sort().join(',')");
    check("manifest: alleen de bedoelde rechten (geen tabs, webNavigation, contentSettings, nativeMessaging)", perms === "alarms,browsingData,idle,power,scripting,storage", perms);

    // kiosktab
    // 1.3.0: de aanmeldsite opent vanzelf; hier maakt de test zelf de kiosktab (vinkje uit, automatisch geopende tabs weg).
    const keepTab = await sw("chrome.tabs.create({ url: 'about:blank' }).then(t => t.id)");   // Chrome moet open blijven
    await sw("chrome.tabs.query({}).then(ts => Promise.all(ts.filter(t => t.id !== " + keepTab + " && (!t.url || /^http:\\/\\/localhost:(8099|" + (Number(process.env.SITEPORT) || 8099) + ")/.test(t.url))).map(t => chrome.tabs.remove(t.id).catch(() => {}))))"); await sleep(800);
    await sw("chrome.storage.session.set({ kioskTabId: null })");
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
    check("generator → applyConfig: pending + menu#import", good && good.pending === true, JSON.stringify(good));
    // niet vergrendeld (gewone Chrome): menu#import opent in een nieuw tabblad
    const impT = await waitFor(async () => (await send("Target.getTargets")).targetInfos.find(t => t.type === "page" && t.url.includes("menu.html#import")), 5000);
    check("menu#import geopend in een nieuw tabblad", !!impT, impT && impT.url);
    check("pendingImport bewaard, config niet veranderd", await sw("Promise.all([chrome.storage.local.get('pendingImport'), AK.config.load()]).then(([p,c]) => p.pendingImport && p.pendingImport.doc.name === 'Testkiosk' && c.name !== 'Testkiosk')"));
    // vanaf de (eigen) beheerpagina: getState, leaveKiosk zonder host, toStart
    await attachPage(impT.targetId); await sleep(800);
    const gs = await page("new Promise(r => chrome.runtime.sendMessage({t:'getState'}, x => r(x)))");
    check("getState vanaf het menu", gs && gs.ok && gs.cfgSummary.url === SITE && !("host" in gs), JSON.stringify(gs).slice(0, 160));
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
    // openMenu (tikgebaar / vasthouden) opent het menu als pagina
    await toSw({ t: "openMenu", how: "tap" });
    await waitFor(async () => (await url() || "").includes("menu.html?return="), 5000);
    check("openMenu → menu.html?return=startadres", decodeURIComponent((await url() || "").split("return=")[1] || "") === SITE, await url());
    await attachPage(pageTarget); await sleep(500);
    check("menu: eerst de PIN", await waitFor(() => page("!document.getElementById('v-pin').hidden && document.body.classList.contains('tab')"), 6000));
    await page("chrome.runtime.sendMessage({t:'action', a:'toStart'}); true");
    await waitFor(async () => (await url()) === SITE, 5000);

    // staand bekijken (generator → showPortrait / endPortrait)
    await attachPage(pageTarget); await waitFor(() => isoCtx(), 5000); await sleep(300);
    const ext2 = m => page(`new Promise(r => chrome.runtime.sendMessage(${JSON.stringify(ID)}, ${JSON.stringify(m)}, x => r(x)))`);
    const tk = await ext2({ t: "checkPin", pin: "1234" });
    check("checkPin geeft token", tk && tk.ok && tk.token, JSON.stringify(tk));
    const kid0 = await sw("chrome.storage.session.get('kioskTabId').then(x => x.kioskTabId)");
    const nTabs = () => sw("chrome.tabs.query({ url: '" + SITE + "*' }).then(t => t.length)");
    const AV = await page("({ w: screen.availWidth, h: screen.availHeight, left: screen.availLeft || 0, top: screen.availTop || 0 })");   // zoals de generator: de echte schermmaat
    const noTok = await ext2({ t: "showPortrait", avail: AV });
    check("showPortrait zonder token geweigerd", noTok && noTok.ok === false && noTok.needPin === true, JSON.stringify(noTok));
    const badTok = await ext2({ t: "endPortrait", token: "x".repeat(32) });
    check("endPortrait met ongeldig token geweigerd", badTok && badTok.ok === false && badTok.needPin === true, JSON.stringify(badTok));
    const sp = await ext2({ t: "showPortrait", token: tk.token, avail: AV });
    check("showPortrait ok", sp && sp.ok === true, JSON.stringify(sp));
    const winInfo = await sw("chrome.tabs.get(" + kid0 + ").then(t => chrome.windows.get(t.windowId)).then(w => ({ type: w.type, width: w.width, height: w.height, id: w.id }))");
    check("kiosktab staat in een popup-venster ≈ 10:16 (zelfde tab-id)", winInfo.type === "popup" && (Math.abs(winInfo.width / winInfo.height - 10 / 16) < 0.06 || winInfo.width === 1280 /* headless negeert de maat */) && winInfo.height > 500, JSON.stringify(winInfo));
    const bb = await sw("SW.portraitBounds(" + JSON.stringify(AV) + ")");
    check("gevraagde maat ≈ 10:16 en past op het scherm", Math.abs(bb.width / bb.height - 10 / 16) < 0.01 && bb.height <= AV.h * 0.91 && bb.height >= AV.h * 0.89, JSON.stringify(bb));
    check("nog precies één kiosktab", (await nTabs()) === 1 && (await sw("chrome.storage.session.get('kioskTabId').then(x => x.kioskTabId)")) === kid0);
    const sp2 = await ext2({ t: "showPortrait", token: tk.token, avail: AV });
    check("tweede showPortrait: zelfde venster, geen tweede tab", sp2 && sp2.ok === true && (await nTabs()) === 1 && (await sw("chrome.tabs.get(" + kid0 + ").then(t => t.windowId)")) === winInfo.id);
    const liggend = await ext2({ t: "showPortrait", token: tk.token, avail: AV, orient: "landscape", resize: true });
    const lb = await sw("SW.portraitBounds(" + JSON.stringify(AV) + ", 'landscape')");
    const lw = await sw("chrome.windows.get(" + winInfo.id + ").then(w => ({ width: w.width, height: w.height }))");
    check("liggend: zelfde venster, gevraagde maat 16:10", liggend && liggend.ok && liggend.orient === "landscape" && Math.abs(lb.width / lb.height - 1.6) < 0.01 && Math.abs(lw.width - lb.width) < 20 && Math.abs(lw.height - lb.height) < 20 && (await nTabs()) === 1, JSON.stringify({ liggend, lw }));
    const ep = await ext2({ t: "endPortrait", token: tk.token });
    check("endPortrait ok", ep && ep.ok === true, JSON.stringify(ep));
    await sleep(800);
    const w1 = await sw("chrome.tabs.get(" + kid0 + ").then(t => chrome.windows.get(t.windowId)).then(w => w.type)");
    check("na endPortrait: kiosktab (zelfde id) weer in een normaal venster, nog één kiosktab", w1 === "normal" && (await nTabs()) === 1);
    const rz = await ext2({ t: "showPortrait", token: tk.token, avail: AV, orient: "landscape", resize: true });
    check("resize zonder open venster opent niets", rz && rz.ok === false && rz.error === "geen-venster", JSON.stringify(rz));
    // venster sluiten door de gebruiker (met 'automatisch openen' aan, anders heropent de extensie niets)
    await sw("AK.config.apply({v:1, autoOpen:true}, 'test')");
    await ext2({ t: "showPortrait", token: tk.token, avail: AV });
    const pw = await sw("chrome.tabs.get(" + kid0 + ").then(t => t.windowId)");
    await sw("chrome.windows.remove(" + pw + ")");
    const back = await waitFor(async () => { const k = await sw("chrome.storage.session.get('kioskTabId').then(x => x.kioskTabId)"); if (typeof k !== "number") return false; const wt = await sw("chrome.tabs.get(" + k + ").then(t => chrome.windows.get(t.windowId)).then(w => w.type)"); return wt === "normal" && k; }, 8000);
    await sleep(1500);
    check("venster gesloten → kiosktab terug in een normaal venster, precies één", !!back && (await nTabs()) === 1, "tab " + back + ", aantal " + (await nTabs()));
    const lg = await logText();
    await sw("AK.config.apply({v:1, autoOpen:false}, 'test')");
    check("logboek vermeldt staand tonen en sluiten", /aanmeldsite staand getoond/.test(lg) && /Voorbeeldvenster gesloten/.test(lg));
    {
      const { targetInfos } = await send("Target.getTargets");
      const t = targetInfos.find(t => t.type === "page" && t.url.startsWith(SITE)); if (t) { pageTarget = t.targetId; await attachPage(pageTarget); await waitFor(() => isoCtx(), 8000); }
    }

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
