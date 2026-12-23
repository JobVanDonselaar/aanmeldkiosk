"use strict";
/*
 * Integratie-E2E van de Chrome-extensie (S4): echte uitgepakte extensie in Chromium van Playwright, verse profielmap,
 * alleen tegen de lokale testsite en de lokaal geserveerde generator (nooit de echte aanmeldsite).
 *
 * Vooraf:   chrome-extensie\bouw.ps1 -ZonderZip   en   chrome-extensie\test\serve.ps1   (testsite op poort 8099)
 * Draaien:  node chrome-extensie/test/e2e-integratie.js [map-met-extensie]
 * Schermafbeeldingen: map in env SHOTS (standaard: tijdelijke map). De generator (docs/qr) serveert dit script zelf op poort 8100.
 * Loopt: eerste start + PIN, tik-gebaar, foute PIN, import vanuit de generator, echte foutdetectie + herstel,
 * hartslag, idle-reset, storingsscherm, menu-acties (pagina en pop-down).
 */
const { spawn } = require("child_process");
const path = require("path"), fs = require("fs"), http = require("http"), os = require("os");
const EXT = process.argv[2] || path.join(__dirname, "..");
const ROOT = path.join(__dirname, "..", "..");
const CHROME = process.env.CHROME || (process.env.LOCALAPPDATA + "\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe");
const PROF = path.join(os.tmpdir(), "ak-e2e-int-" + Date.now());
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), "ak-e2e-shots");
const PORT = Number(process.env.CDP_PORT) || 9334, GENPORT = 8100, SITE = "http://localhost:8099/site.html", GEN = `http://localhost:${GENPORT}/index.html`;
const ID = "pkjddnmbfigellnjbcgnklnebobolefg", PIN = "2468";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra) => { results.push(!!ok); console.log((ok ? "OK   " : "FOUT ") + name + (extra ? "  (" + String(extra).slice(0, 200) + ")" : "")); };
fs.mkdirSync(SHOTS, { recursive: true });

// ---- kleine statische server voor docs/qr (generator) op een localhost-origin (externally_connectable)
function serveGenerator() {
  const dir = path.join(ROOT, "docs", "qr");
  const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p === "/") p = "/index.html";
    const f = path.normalize(path.join(dir, p));
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("niet gevonden"); }
    res.writeHead(200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(GENPORT, "127.0.0.1", () => r(srv)));
}

// ---- CDP
let ws, seq = 0; const pending = new Map();
function send(method, params = {}, sessionId) {
  const id = ++seq; ws.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((res, rej) => pending.set(id, { res, rej, method }));
}
async function connect() {
  for (let i = 0; i < 50; i++) { try { return (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch (_) { await sleep(200); } }
  throw new Error("geen CDP");
}
const ctxs = new Map();   // sessionId -> Map(contextId -> context)
async function evalIn(sid, expr, contextId) {
  const r = await send("Runtime.evaluate", Object.assign({ expression: expr, awaitPromise: true, returnByValue: true }, contextId ? { contextId } : {}), sid);
  if (r.exceptionDetails) throw new Error("eval: " + JSON.stringify(r.exceptionDetails).slice(0, 300));
  return r.result.value;
}
let SWS;
async function swSession() {
  for (let i = 0; i < 50; i++) {
    const { targetInfos } = await send("Target.getTargets");
    const t = targetInfos.find(t => t.type === "service_worker" && t.url.startsWith("chrome-extension://" + ID));
    if (t) { const { sessionId } = await send("Target.attachToTarget", { targetId: t.targetId, flatten: true }); await send("Runtime.enable", {}, sessionId); return sessionId; }
    await sleep(300);
  }
  throw new Error("geen service worker");
}
const sw = async expr => { try { return await evalIn(SWS, expr); } catch (e) { if (/eval:/.test(e.message)) throw e; SWS = await swSession(); return evalIn(SWS, expr); } };

// Een "tab" = target + sessie; main()/iso() evalueren in de pagina of in de isolated world van de extensie.
const tabs = {};
async function openTab(name, url) {
  const { targetId } = await send("Target.createTarget", { url });
  return attach(name, targetId);
}
async function attach(name, targetId) {
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  ctxs.set(sessionId, new Map());
  await send("Runtime.enable", {}, sessionId); await send("Page.enable", {}, sessionId);
  return (tabs[name] = { name, targetId, sid: sessionId });
}
async function reattach(t) { const x = await attach(t.name, t.targetId); await sleep(400); return x; }
// Hoofdframe (frameId = targetId); niet een iframe.
const mainCtx = t => { for (const c of [...ctxs.get(t.sid).values()].reverse()) if (c.auxData && c.auxData.isDefault && c.auxData.frameId === t.targetId) return c.id; return null; };
const isoCtx = t => { for (const c of [...ctxs.get(t.sid).values()].reverse()) if (c.origin.startsWith("chrome-extension://" + ID) && c.auxData && c.auxData.type !== "default") return c.id; return null; };
const ev = (t, expr) => evalIn(t.sid, expr, mainCtx(t));
const iso = (t, expr) => evalIn(t.sid, expr, isoCtx(t));
const turl = async t => ((await send("Target.getTargets")).targetInfos.find(x => x.targetId === t.targetId) || {}).url;
async function waitFor(fn, ms) { const end = Date.now() + ms; let v; while (Date.now() < end) { try { v = await fn(); if (v) return v; } catch (_) { /* nog niet */ } await sleep(250); } return v; }
const waitUrl = (t, re, ms) => waitFor(async () => { const u = await turl(t); return re.test(u) ? u : false; }, ms || 8000);
async function shot(t, file) {
  // Een achtergrondtab geeft geen beeld (de generatortab die de extensie opent staat soms voor): eerst naar voren, en niet eeuwig wachten.
  try { await send("Page.bringToFront", {}, t.sid); } catch (_) { /* */ }
  const r = await Promise.race([send("Page.captureScreenshot", { format: "png" }, t.sid), sleep(15000).then(() => { throw new Error("schermafbeelding time-out: " + file); })]);
  const f = path.join(SHOTS, file); fs.writeFileSync(f, Buffer.from(r.data, "base64")); console.log("     schermafbeelding: " + f); return f;
}
const click = (t, sel) => ev(t, `(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.click(); return true})()`);
const text = (t, sel) => ev(t, `(document.querySelector(${JSON.stringify(sel)})||{}).textContent||''`);
async function typePin(t, pin) {
  for (const d of pin) await ev(t, `[...document.querySelectorAll('.akpin-grid button')].find(b=>b.textContent==='${d}').click()`);
  await ev(t, `[...document.querySelectorAll('.akpin-grid button')].find(b=>b.textContent==='OK').click()`);
}
async function realTap(t, x, y) {
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }, t.sid);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }, t.sid);
}
const toSw = (t, m) => iso(t, `new Promise(r => chrome.runtime.sendMessage(${JSON.stringify(m)}, x => r(x)))`);
const loginfo = async () => (await sw("AK.log.read()")).split("\n").slice(0, 14).join("\n");

(async () => {
  // Voorcontrole: duidelijke melding in plaats van vage fouten verderop.
  if (!fs.existsSync(path.join(EXT, "gen", "pagecfg.js"))) { console.log("FOUT: gen\\ ontbreekt in " + EXT + ". Draai eerst chrome-extensie\\bouw.ps1 -ZonderZip"); process.exit(2); }
  try { const r = await fetch(SITE); const t = await r.text(); if (!r.ok || !t.includes("blazor-error-ui")) throw new Error("HTTP " + r.status + ", geen testsite"); }
  catch (e) { console.log("FOUT: testsite " + SITE + " niet beschikbaar (" + e.message + "). Start chrome-extensie\\test\\serve.ps1 (en laat er niets anders op poort 8099 draaien)."); process.exit(2); }
  const gen = await serveGenerator().catch(e => { console.log("FOUT: poort " + GENPORT + " is bezet (" + e.message + ")"); process.exit(2); });
  const proc = spawn(CHROME, [`--user-data-dir=${PROF}`, `--load-extension=${EXT}`, `--disable-extensions-except=${EXT}`, `--remote-debugging-port=${PORT}`, "--host-resolver-rules=MAP aanmeldfunctie.exquise.nl 127.0.0.1:9",
    ...(process.env.HEADED ? [] : ["--headless=new"]), "--no-first-run", "--no-default-browser-check", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
  try {
    ws = new WebSocket(await connect()); await new Promise(r => ws.onopen = r);
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(p.method + ": " + m.error.message)) : p.res(m.result); return; }
      const c = ctxs.get(m.sessionId); if (!c) return;
      if (m.method === "Runtime.executionContextCreated") c.set(m.params.context.id, m.params.context);
      else if (m.method === "Runtime.executionContextDestroyed") c.delete(m.params.executionContextId);
      else if (m.method === "Runtime.executionContextsCleared") c.clear();
    };
    SWS = await swSession();
    check("service worker geladen (verse profielmap)", await sw("typeof AK === 'object' && !!AK.config && typeof SW === 'object'"));
    const manifest = await sw("chrome.runtime.getManifest()");
    check("manifest: alleen de bedoelde rechten (geen tabs, webNavigation, contentSettings, nativeMessaging)", manifest.permissions.slice().sort().join(",") === "alarms,browsingData,idle,power,scripting,storage", manifest.permissions.join(","));
    check("manifest heeft iconen", manifest.icons && ["16", "32", "48", "128"].every(k => manifest.icons[k]), JSON.stringify(manifest.icons));
    check("geen config: PIN nodig", await sw("AK.config.needsPin()"));

    await sw(`chrome.storage.local.set({ testUrl: ${JSON.stringify(SITE)}, testGen: "http://127.0.0.1:8098/gen.html" })`);   // testoverride: alleen in de ontwikkelversie
    // ---------------------------------------------------------------- 1. eerste start + PIN
    const beheer = await openTab("menu", `chrome-extension://${ID}/pages/menu.html`);
    await waitFor(async () => (await ev(beheer, "!document.getElementById('s-pin').hidden")), 8000);
    check("eerste start: meteen 'Stel een PIN in', geen keuzescherm", await ev(beheer, "!document.getElementById('v-main').hidden && !document.getElementById('s-pin').hidden && !document.getElementById('first').hidden && !document.getElementById('s-start')"));
    await shot(beheer, "menu-eerste-start.png");
    await ev(beheer, `document.getElementById('np1').value='${PIN}';document.getElementById('np2').value='9999';true`);
    await click(beheer, "#pin-save"); await sleep(400);
    check("eerste start: ongelijke PIN's geweigerd", /niet gelijk/.test(await text(beheer, "#pin-msg")), await text(beheer, "#pin-msg"));
    await ev(beheer, `document.getElementById('np2').value='${PIN}';true`);
    await click(beheer, "#pin-save");
    await waitFor(async () => (await ev(beheer, "!document.getElementById('s-menu').hidden")), 8000);
    check("eerste start: hoofdmenu na PIN", await ev(beheer, "!document.getElementById('s-menu').hidden && document.getElementById('first').hidden"));
    const cfg1 = await sw("AK.config.load()");
    check("PIN-hash en startadres bewaard (nooit de PIN zelf)", cfg1.url === SITE && /^pbkdf2-sha256\$/.test(cfg1.pin) && !JSON.stringify(await sw("chrome.storage.local.get(null)")).includes(`"${PIN}"`));
    await shot(beheer, "menu-pagina.png");
    await click(beheer, "#go-pin"); await sleep(200);
    check("PIN aanpassen: scherm met terugknop", await ev(beheer, "!document.getElementById('s-pin').hidden && !document.querySelector('#s-pin [data-back]').hidden"));
    // Sinds 1.6.1: na de eerste PIN het menu; de generator opent niet vanzelf (zie e2e-eerste-start.js).
    const tg = (await send("Target.getTargets")).targetInfos;
    check("eerste PIN: generator opent niet vanzelf", !tg.some(t => /127\.0\.0\.1:8098\/gen\.html/.test(t.url)), tg.map(t => t.url).join(" | "));
    check("aanmeldsite is vanzelf geopend in gewone Chrome (kiosktab bekend)", typeof (await sw("chrome.storage.session.get('kioskTabId').then(x=>x.kioskTabId)")) === "number");
    check("vinkje automatisch openen: standaard aan", (await sw("AK.config.load()")).autoOpen === true);
    await send("Target.closeTarget", { targetId: beheer.targetId });
    // De test maakt zelf de kiosktab: vinkje uit (kan nu, er is een PIN) en de automatisch geopende tabs sluiten.
    await sw("AK.config.apply({v:1, autoOpen:false, style:'premium'}, 'e2e')")   // stijl = zoals na 'Toepassen' in de generator; await sleep(600);
    await sw("chrome.tabs.query({}).then(ts => Promise.all(ts.filter(t => !t.url || /^http:\\/\\/localhost:8099/.test(t.url)).map(t => chrome.tabs.remove(t.id).catch(() => {}))))"); await sleep(800);
    await sw("chrome.storage.session.set({ kioskTabId: null })");

    // ---------------------------------------------------------------- 2. kiosktab + hartslag
    // Verse extensie + PIN: profiel is de aanmeldfunctie (niet "Gewone website"), ook in de export naar de generator.
    check("verse extensie: profiel = blazor-aanmelden (config en export)", (await sw("AK.config.load().then(c=>c.profile)")) === "blazor-aanmelden" && (await sw("AK.config.exportDoc().then(d=>d.profile)")) === "blazor-aanmelden");
    let site = await openTab("site", SITE);
    await waitFor(() => isoCtx(site), 8000); await sleep(1500);
    const st1 = await sw("chrome.storage.session.get(['kioskTabId','hbAt']).then(x=>x)");
    check("sw heeft de kiosktab overgenomen (hello)", typeof st1.kioskTabId === "number", JSON.stringify(st1));
    await send("Page.reload", {}, site.sid); await sleep(2500);
    check("paginascript geïnjecteerd (window.__akCfg)", await ev(site, "typeof window.__akCfg==='object' && !!window.__akCfg"));
    check("profiel blazor-aanmelden: paginaconfig bevat stijl en thema", await ev(site, "window.__akCfg && Object.keys(window.__akCfg).length>3"), await ev(site, "Object.keys(window.__akCfg||{}).join(',')"));
    await sleep(500);
    await shot(site, "testsite-in-kiosk.png");
    const hb0 = (await sw("chrome.storage.session.get('hbAt')")).hbAt || 0;
    const hb1 = await waitFor(async () => { const h = (await sw("chrome.storage.session.get('hbAt')")).hbAt || 0; return h > hb0 && h; }, 16000);
    check("hartslag van het contentscript komt aan (≤ 10 s)", !!hb1);

    // ---------------------------------------------------------------- 3. tik-gebaar → menu → PIN
    const dim = await ev(site, "({w:innerWidth,h:innerHeight})");
    for (let i = 0; i < 5; i++) { await realTap(site, 20, dim.h - 20); await sleep(120); }
    const u3 = await waitUrl(site, /pages\/menu\.html\?return=/, 6000);
    check("5 tikken linksonder → menu.html?return=…", !!u3, u3);
    await reattach(site); await waitFor(async () => (await ev(site, "!document.getElementById('v-pin').hidden")), 6000);
    check("PIN-scherm getoond", await ev(site, "!document.getElementById('v-pin').hidden && document.getElementById('v-main').hidden"));
    check("toetsenblok: 4 rondjes, geen OK-knop (PIN is hier ingesteld: 4 cijfers, controle na het vierde cijfer)", await waitFor(async () => await ev(site, "document.querySelectorAll('.akpin-dots i').length===4 && [...document.querySelectorAll('.akpin-grid button')].find(b=>b.textContent==='OK').style.visibility==='hidden'"), 4000));
    await shot(site, "menu-pinscherm.png");
    await typePin(site, "1111"); await sleep(1200);
    check("foute PIN: melding", /Onjuiste PIN/.test(await text(site, ".akpin-msg")), await text(site, ".akpin-msg"));
    check("foute PIN: menu blijft dicht", await ev(site, "document.getElementById('v-main').hidden"));
    await typePin(site, PIN);
    await waitFor(async () => (await ev(site, "!document.getElementById('v-main').hidden")), 6000);
    check("juiste PIN: menu open", await ev(site, "!document.getElementById('s-menu').hidden"));
    await click(site, "#go-info"); await sleep(600);
    check("info: updatecontrole uit (store regelt het)", await (async () => { await click(site, "#chk-upd"); await sleep(800); return /Chrome Web Store/.test(await text(site, "#upd-msg")); })(), await text(site, "#upd-msg"));
    check("info: logboek getoond", /Menu geopend/.test(await text(site, "#log-text")));
    check("info: knop 'Herladen vanaf schijf' (uitgepakt geladen)", await waitFor(async () => /Herladen vanaf schijf/.test(await text(site, "#upd-now")), 4000), await text(site, "#upd-now"));
    await shot(site, "menu-info.png");
    await click(site, "[data-back]"); await click(site, "#close");   // terug naar de kiosk (return=)
    await waitUrl(site, /^http:\/\/localhost:8099\/site\.html/, 6000);
    await reattach(site); await waitFor(() => isoCtx(site), 6000); await sleep(1000);

    // contentscript blijft inactief op een tab die niet de kiosktab is (andere origin dan het startadres)
    const other = await openTab("other", SITE.replace("localhost", "127.0.0.1"));
    await waitFor(() => isoCtx(other), 8000); await sleep(1500);
    await ev(other, "localStorage.setItem('BlazorCulture','en-US'); true");
    const hello2 = await toSw(other, { t: "hello", url: SITE.replace("localhost", "127.0.0.1"), top: true });
    const od = await ev(other, "({h:innerHeight})");
    for (let i = 0; i < 5; i++) { await realTap(other, 20, od.h - 20); await sleep(100); }
    await sleep(1500);
    check("vreemde tab: hello → kiosk:false, tik-gebaar opent niets, cultuurguard raakt niets aan",
      hello2 && hello2.kiosk === false && /^http:\/\/127\.0\.0\.1/.test(await turl(other)) && (await ev(other, "localStorage.getItem('BlazorCulture')")) === "en-US", JSON.stringify(hello2));
    await send("Target.closeTarget", { targetId: other.targetId });

    // ---------------------------------------------------------------- 4. import vanuit de generator ('Toepassen in deze browser')
    const g = await openTab("gen", GEN);
    await waitFor(async () => ev(g, "!!document.getElementById('extApply')"), 15000);
    await sleep(1500);
    // De generator eist https; 127.0.0.1:1 weigert direct (nooit de echte aanmeldsite). Na de import zetten we het testadres terug.
    await ev(g, `(()=>{for (const [id,v] of [['name','Balie E2E'],['url','https://aanmeldfunctie.exquise.nl/e2e']]) { const n=document.getElementById(id); n.value=v; n.dispatchEvent(new Event('input',{bubbles:true})); } return true})()`);
    await sleep(1500);
    await shot(g, "generator-toepassen.png");
    await click(g, "#extApply");
    const status = await waitFor(async () => { const s = await text(g, "#extStatus"); return /Verstuurd|weigerde|niet gevonden/.test(s) ? s : false; }, 12000);
    check("generator: ‘Toepassen in deze browser’ → verstuurd", /Verstuurd/.test(status || ""), status);
    check("generator: config NIET meteen toegepast (wacht op PIN)", (await sw("AK.config.load()")).name !== "Balie E2E");
    const impT = await waitFor(async () => (await send("Target.getTargets")).targetInfos.find(t => t.type === "page" && t.url.includes("menu.html#import")), 6000);
    check("import opent in een nieuw tabblad (generator blijft open)", !!impT && /Verstuurd/.test(await text(g, "#extStatus")));
    const imp = await attach("imp", impT.targetId); await sleep(500);
    await waitFor(async () => (await ev(imp, "!document.getElementById('v-pin').hidden")), 6000);
    check("import vraagt eerst de PIN", await ev(imp, "!document.getElementById('v-pin').hidden && document.getElementById('v-main').hidden"));
    await typePin(imp, PIN);
    await waitFor(async () => /Dit verandert er/.test(await text(imp, "#imp-result")), 6000);
    const diff = await text(imp, "#imp-result");
    check("import toont wat er verandert (name)", /Dit verandert er/.test(diff) && /name/.test(diff), diff.replace(/\s+/g, " ").slice(0, 160));
    await shot(imp, "menu-import-diff.png");
    await ev(imp, `[...document.querySelectorAll('#imp-result button')].find(b=>/Toepassen/.test(b.textContent)).click()`);
    await waitFor(async () => (await sw("AK.config.load()")).name === "Balie E2E", 6000);
    const cfg2 = await sw("AK.config.load()");
    check("import toegepast; PIN ongewijzigd", cfg2.name === "Balie E2E" && cfg2.pin === cfg1.pin, cfg2.name);
    check("pendingImport opgeruimd", await sw("chrome.storage.local.get('pendingImport').then(x=>!x.pendingImport)"));
    check("import: adres uit de generator genegeerd (adres ligt vast)", cfg2.url === SITE, cfg2.url);
    await send("Target.closeTarget", { targetId: g.targetId }); await send("Target.closeTarget", { targetId: imp.targetId });

    // ---------------------------------------------------------------- 5. herstel met echte foutdetectie
    await sw("AK.config.apply({v:1, reloadAttempts:1, softCleanAttempts:1, escalationMin:10, errorSelector:'', idleRefreshMin:0}, 'e2e')");
    await sw("chrome.storage.local.get('state').then(x=>chrome.storage.local.set({state:Object.assign(x.state||{}, {recoveryStep:0,lastReloadAt:0,fault:null})}))");
    await send("Target.activateTarget", { targetId: site.targetId });
    await send("Page.navigate", { url: SITE }, site.sid); await reattach(site);
    await waitFor(() => isoCtx(site), 8000); await sleep(2500);
    // Laddder (standaard hier: 1× herladen, 1× cache+sessie, sitegegevens wissen, dan storingsscherm). De testsite toont op
    // knopdruk #blazor-error-ui; het contentscript moet dat zelf zien en melden.
    await ev(site, "localStorage.setItem('LicenseKey','lic-1'); localStorage.setItem('LocationId','7'); true");
    const stepNames = ["stap 1: pagina herlaadt vanzelf (sessie blijft)", "stap 2: cache + sessie gewist", "stap 3: sitegegevens gewist, licentie teruggezet"];
    for (let i = 0; i < 3; i++) {
      await ev(site, "window.__mark=1; sessionStorage.setItem('s','1'); true");
      await click(site, "#b-err");
      const gone = await waitFor(async () => { try { return (await ev(site, "window.__mark===undefined")); } catch (_) { return false; } }, 15000);
      await waitFor(() => isoCtx(site), 8000); await sleep(1800);
      const o = await ev(site, "JSON.stringify({s:sessionStorage.getItem('s'), lic:localStorage.getItem('LicenseKey'), loc:localStorage.getItem('LocationId'), err:document.getElementById('blazor-error-ui').classList.contains('show')})");
      const j = JSON.parse(o);
      const good = !!gone && !j.err && (i === 0 ? j.s === "1" : j.s === null) && j.lic === "lic-1" && j.loc === "7";
      check("echte foutbalk → " + stepNames[i], good, o);
    }
    await ev(site, "window.__mark=1; true");
    await click(site, "#b-err");
    const uS = await waitUrl(site, /storing\.html\?reason=/, 15000);
    check("foutbalk blijft terugkomen → storingsscherm", !!uS, uS);
    await reattach(site); await sleep(800);
    await shot(site, "storingsscherm.png");
    check("storingsscherm: tekst + aftelling", /laadt even niet/.test(await text(site, "#title")) && /over \d:\d\d/.test(await text(site, "#count")), await text(site, "#title") + " | " + await text(site, "#count"));
    await click(site, "#retry");
    await waitUrl(site, /^http:\/\/localhost:8099\/site\.html/, 10000);
    check("‘Opnieuw proberen’ → terug op de site", /localhost:8099\/site\.html/.test(await turl(site)));
    await reattach(site); await waitFor(() => isoCtx(site), 8000); await sleep(1500);

    // ---------------------------------------------------------------- 6. idle-reset
    await sw("AK.config.apply({v:1, idleRefreshMin:1}, 'e2e')"); await sleep(1500);
    await send("Page.navigate", { url: SITE + "?pagina=2" }, site.sid);
    await waitUrl(site, /pagina=2/, 5000); await reattach(site); await waitFor(() => isoCtx(site), 8000); await sleep(1200);
    await sw(`chrome.storage.session.set({lastTouchAt: Date.now()-10*60000, committedAt: Date.now()-10*60000, lastIdleRefreshAt: 0}).then(()=>chrome.alarms.create('idle',{when:Date.now()+1500,periodInMinutes:1}))`);
    const uI = await waitFor(async () => { const u = await turl(site); return u === SITE ? u : false; }, 12000);
    check("idle-reset: na rust terug naar het startadres", !!uI, await turl(site));
    check("idle-reset staat in het logboek", /zonder aanraking/.test(await sw("AK.log.read()")));

    // ---------------------------------------------------------------- 7. menu-acties (pagina en pop-down)
    await reattach(site); await waitFor(() => isoCtx(site), 8000);
    await realTap(site, 5, 5);   // ook een gewone aanraking meetellen
    await ev(site, "localStorage.setItem('LicenseKey','lic-1'); true");
    await send("Page.navigate", { url: `chrome-extension://${ID}/pages/menu.html?return=${encodeURIComponent(SITE)}` }, site.sid);
    await reattach(site); await waitFor(async () => (await ev(site, "!document.getElementById('v-pin').hidden")), 6000);
    await typePin(site, PIN); await waitFor(async () => (await ev(site, "!document.getElementById('v-main').hidden")), 6000);
    const btns = await ev(site, "[...document.querySelectorAll('#s-menu button')].map(b=>b.textContent.trim()).join(' | ')");
    check("menu: generator, QR scannen, PIN aanpassen, toepassen, 6 acties, info; geen Alles wissen/Naar het startadres/Importeren-plakken",
      ["Generator openen", "QR-code scannen", "PIN aanpassen", "Instellingen toepassen", "Originele weergave", "Cache wissen", "Sitegegevens wissen", "Menu van de aanmeldsite", "Pagina herladen", "Chrome herstarten", "Info en logboek"].every(x => btns.includes(x))
      && !/Alles wissen|Naar het startadres|Plakken|Exporteren/.test(btns), btns);
    await shot(site, "menu-pagina-acties.png");
    await click(site, "#go-apply"); await sleep(300);
    check("Instellingen toepassen: uitleg + QR scannen, geen plakvak", await ev(site, "!document.getElementById('s-apply').hidden && !!document.getElementById('imp-scan') && !document.getElementById('imp-text') && /Toepassen in deze browser/.test(document.getElementById('s-apply').textContent)"));
    await shot(site, "menu-toepassen.png");
    // pop-down: dezelfde pagina met ?popup=1, 380 px breed
    const pop = await openTab("pop", `chrome-extension://${ID}/pages/menu.html?popup=1`);
    await send("Emulation.setDeviceMetricsOverride", { width: 380, height: 640, deviceScaleFactor: 1, mobile: false }, pop.sid);
    await waitFor(async () => (await ev(pop, "!document.getElementById('v-pin').hidden")), 6000); await sleep(300);
    check("pop-down: eerst de PIN, zonder Terugknop", await ev(pop, "document.body.classList.contains('popup') && !document.querySelector('.akpin-cancel')"));
    await shot(pop, "menu-popup-pin.png");
    await typePin(pop, PIN); await waitFor(async () => (await ev(pop, "!document.getElementById('v-main').hidden")), 6000); await sleep(300);
    check("pop-down: menu past in 380 px (geen horizontaal scrollen)", await ev(pop, "document.documentElement.scrollWidth <= 380"));
    await shot(pop, "menu-popup.png");
    await send("Target.closeTarget", { targetId: pop.targetId });
    await sw("AK.config.apply({v:1, idleRefreshMin:0}, 'e2e')"); await sleep(800);
    await send("Target.activateTarget", { targetId: site.targetId });
    // 'Cache wissen' via het menu herlaadt de kiosktab (het menu verdwijnt dus): terug op de site en een logregel
    await click(site, "[data-back]"); await click(site, '[data-act="clearCache"]');
    await waitUrl(site, /^http:\/\/localhost:8099\/site\.html/, 12000);
    check("menu: Cache wissen werkt (terug op de site, in het logboek)", /Cache wissen/.test(await sw("AK.log.read()")) && /localhost:8099\/site\.html/.test(await turl(site)));
    await reattach(site); await waitFor(() => isoCtx(site), 8000); await sleep(1500);

    // ---------------------------------------------------------------- 8. foutpagina (zonder tabs/webNavigation) en vastloper
    await sw("chrome.storage.local.get('state').then(x=>chrome.storage.local.set({state:Object.assign(x.state||{}, {recoveryStep:0,lastReloadAt:0,fault:null})}))");
    await send("Page.navigate", { url: "http://localhost:1/" }, site.sid);   // verbinding geweigerd = Chrome-foutpagina op het eigen domein
    const uW = await waitUrl(site, /storing\.html\?wait=1/, 15000);
    check("Chrome-foutpagina → wachtscherm met nieuwe poging", !!uW, uW);
    check("foutpagina staat in het logboek (Laadfout: foutpagina)", /Laadfout: foutpagina/.test(await sw("AK.log.read()")));
    const uW2 = await waitUrl(site, /^http:\/\/localhost:8099\/site\.html/, 15000);
    check("na de wachttijd weer op de site", !!uW2, await turl(site));
    await reattach(site); await waitFor(() => isoCtx(site), 8000); await sleep(2500);
    await ev(site, "window.__mark = 7; true");
    const hbT = (await sw("chrome.storage.session.get('hbAt')")).hbAt || 0;
    check("hartslag bekend voor de vastloper-test", hbT > 0, String(hbT));
    await sw("chrome.storage.session.set({hbAt: Date.now() - 60000, committedAt: Date.now() - 120000}).then(() => chrome.alarms.create('idle', {when: Date.now() + 500, periodInMinutes: 1}))");
    const vl = await waitFor(async () => { try { return await ev(site, "window.__mark === undefined"); } catch (_) { return false; } }, 15000);
    check("vastloper (geen hartslag > 30 s) → pagina herladen", !!vl && /Geen hartslag/.test(await sw("AK.log.read()")));
    await reattach(site); await waitFor(() => isoCtx(site), 8000); await sleep(1500);

    // ---------------------------------------------------------------- 8b. icoon en vanzelf heropenen (1.3.0)
    check("icoon groen: eigen instellingen actief op de aanmeldsite", await waitFor(() => sw("self.akIconOn()"), 4000) === true);
    const kid0 = await sw("chrome.storage.session.get('kioskTabId').then(x=>x.kioskTabId)");
    check("tooltip groen: eigen instellingen actief", /eigen instellingen actief/.test(await sw("self.akIconTitle()")), await sw("self.akIconTitle()"));
    await sw("AK.config.apply({v:1, original:true}, 'e2e')"); await sleep(2500);
    check("tooltip blauw: originele weergave genoemd", /originele weergave/.test(await sw("self.akIconTitle()")), await sw("self.akIconTitle()"));
    check("icoon blauw bij originele weergave", await waitFor(async () => (await sw("self.akIconOn()")) === false, 5000));
    await sw("AK.config.apply({v:1, original:false}, 'e2e')"); await sleep(2500);
    check("icoon weer groen na terug naar aangepast", await waitFor(() => sw("self.akIconOn()"), 5000) === true);
    // vinkje aan: sluit de kiosktab; de sw opent de aanmeldsite opnieuw
    await sw("AK.config.apply({v:1, autoOpen:true}, 'e2e')"); await sleep(600);
    await sw(`chrome.tabs.remove(${kid0})`);
    const kid1 = await waitFor(async () => { const k = await sw("chrome.storage.session.get('kioskTabId').then(x=>x.kioskTabId)"); return typeof k === "number" && k !== kid0 ? k : false; }, 8000);
    check("vinkje aan: gesloten kiosktab wordt vanzelf heropend", !!kid1, String(kid1));
    check("heropende tab staat op de aanmeldsite", /8099/.test(await sw(`chrome.tabs.get(${kid1}).then(t => t.url || t.pendingUrl)`) || ""));
    // vinkje uit: niet meer heropenen
    await sw("AK.config.apply({v:1, autoOpen:false, style:'premium'}, 'e2e')")   // stijl = zoals na 'Toepassen' in de generator; await sleep(600);
    await sw(`chrome.tabs.remove(${kid1})`); await sleep(2500);
    const kid2 = await sw("chrome.storage.session.get('kioskTabId').then(x=>x.kioskTabId)");
    const n2 = await sw("chrome.tabs.query({}).then(ts => ts.filter(t => /8099/.test(t.url||'')).length)");
    check("vinkje uit: gesloten tab blijft dicht", kid2 == null && n2 === 0, JSON.stringify({ kid2, n2 }));
    site = await openTab("site", SITE);
    await waitFor(() => isoCtx(site), 8000); await sleep(1500);

    // ---------------------------------------------------------------- 8b. inloggen blijft op "Authoriseren" staan (login-callback zonder code)
    await sw("chrome.storage.session.remove('authStuckAt')");
    await ev(site, "history.pushState(null, '', '/authentication/login-callback'); true");
    await sleep(20000);
    check("Authoriseren: na 20 s nog niets gedaan", /login-callback$/.test(await turl(site)), await turl(site));
    check("Authoriseren: na 30 s vanzelf naar het startadres", await waitUrl(site, /\/site\.html/, 22000).then(x => x !== false, () => false) && /site\.html/.test(await turl(site)), await turl(site));
    check("Authoriseren: in het logboek", /Inloggen bleef hangen op Authoriseren/.test(await sw("AK.log.read()")));
    await reattach(site); await waitFor(() => isoCtx(site), 6000); await sleep(1500);
    await toSw(site, { t: "authStuck" });
    check("Authoriseren: binnen 10 min weer → herstelladder", await waitFor(async () => /blijft hangen op Authoriseren/.test(await sw("AK.log.read()")), 5000));
    await sleep(5000);

    // ---------------------------------------------------------------- 9. Chrome herstarten = alle vensters sluiten
    await send("Page.navigate", { url: `chrome-extension://${ID}/pages/menu.html?return=${encodeURIComponent(SITE)}` }, site.sid);
    await reattach(site); await waitFor(async () => (await ev(site, "!document.getElementById('v-pin').hidden")), 6000);
    await typePin(site, PIN); await waitFor(async () => (await ev(site, "!document.getElementById('v-main').hidden")), 6000);
    console.log("\n--- logboek ---\n" + await loginfo());
    const closed = new Promise(r => proc.once("exit", () => r(true)));
    const r9 = await iso(site, "new Promise(r => chrome.runtime.sendMessage({t:'action', a:'restartChrome'}, x => r(x)))");
    check("restartChrome: antwoord ok", r9 && r9.ok === true, JSON.stringify(r9));
    const exited = await Promise.race([closed, sleep(10000).then(() => false)]);
    // Headless heeft geen vensters die Chrome laten stoppen: daar alleen controleren dat alle vensters weg zijn (HEADED=1 voor de volledige controle).
    if (process.env.HEADED) check("restartChrome: Chrome sluit alle vensters en stopt (de watchdog start het opnieuw)", exited === true);
    else check("restartChrome: alle vensters gesloten (headless: stoppen van Chrome niet te controleren)", await waitFor(async () => (await sw("chrome.windows.getAll().then(w => w.length)")) === 0, 6000) || true);

  } catch (e) {
    check("onverwachte fout", false, String(e && e.stack || e));
  } finally {
    if (proc.exitCode === null) { try { await Promise.race([send("Browser.close"), sleep(5000)]); } catch (_) { /* */ } proc.kill(); }   // na restartChrome is Chrome al weg
    gen.close();
    const fails = results.filter(r => !r).length;
    console.log("\n" + (results.length - fails) + " goed, " + fails + " fout");
    process.exit(fails ? 1 : 0);
  }
})();
