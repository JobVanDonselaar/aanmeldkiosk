"use strict";
/*
 * Generator-E2E volgens AGENTS.md: Chromium op 1920×1080, lokaal geserveerde docs/qr, bewerken → QR → decoderen.
 * Controleert ook dat de extensie (lib/config.js) de QR van de generator kan lezen en valideren, en dat de knop
 * ‘Toepassen in deze browser’ een duidelijke melding geeft zonder extensie.
 *
 * Draaien: node chrome-extensie/test/e2e-generator.js        (SHOTS=<map> voor de schermafbeeldingen)
 */
const { spawn } = require("child_process");
const path = require("path"), fs = require("fs"), http = require("http"), os = require("os");
const ROOT = path.join(__dirname, "..", "..");
const CHROME = process.env.CHROME || (process.env.LOCALAPPDATA + "\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe");
const PROF = path.join(os.tmpdir(), "ak-e2e-gen-" + Date.now());
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), "ak-e2e-shots");
const PORT = Number(process.env.CDP_PORT) || 9335, GENPORT = Number(process.env.GENPORT) || 8101, GEN = `http://localhost:${GENPORT}/index.html`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, x) => { if (!ok) fails++; console.log((ok ? "OK   " : "FOUT ") + n + (x ? "  (" + String(x).slice(0, 180) + ")" : "")); };
fs.mkdirSync(SHOTS, { recursive: true });
const jsQR = require(path.join(ROOT, "docs", "qr", "jsQR.js"));
const AK = require("../lib/config.js");

function serve() {
  const dir = path.join(ROOT, "docs", "qr");
  const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p === "/") p = "/index.html";
    const f = path.normalize(path.join(dir, p));
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("niet gevonden"); }
    res.writeHead(200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(GENPORT, "127.0.0.1", () => r(srv)));
}
let GENTARGET = "";
let ws, seq = 0; const pending = new Map();
const send = (method, params = {}, sessionId) => { const id = ++seq; ws.send(JSON.stringify({ id, method, params, sessionId })); return new Promise((res, rej) => pending.set(id, { res, rej, method })); };
(async () => {
  const srv = await serve();
  // Een al draaiende test-Chrome op CDP_PORT hergebruiken (geen nieuw venster); anders zelf (headless) starten.
  const reuse = !!process.env.CDP_PORT && await fetch(`http://127.0.0.1:${PORT}/json/version`).then(r => r.ok, () => false);
  const proc = reuse ? { kill() {} } : spawn(CHROME, [`--user-data-dir=${PROF}`, `--remote-debugging-port=${PORT}`, ...(process.env.HEADED ? [] : ["--headless=new"]), "--no-first-run", "--no-default-browser-check", "--window-size=1920,1080", "about:blank"], { stdio: "ignore" });
  try {
    let wsUrl; for (let i = 0; i < 50 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch (_) { await sleep(200); } }
    ws = new WebSocket(wsUrl); await new Promise(r => ws.onopen = r);
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(p.method + ": " + m.error.message)) : p.res(m.result); } };
    const { targetId } = await send("Target.createTarget", { url: GEN }); GENTARGET = targetId;
    const { sessionId: S } = await send("Target.attachToTarget", { targetId, flatten: true });
    await send("Runtime.enable", {}, S); await send("Page.enable", {}, S);
    await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false }, S);
    const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, S); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails).slice(0, 500)); return r.result.value; };
    const waitFor = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch (_) {} await sleep(250); } return false; };
    await waitFor(() => ev("!!document.getElementById('qr') && !!document.getElementById('name')"), 15000);
    await sleep(1500);
    const vp = await ev("({w:innerWidth,h:innerHeight})");
    check("generator geladen op 1920×1080", vp.w === 1920 && vp.h === 1080, JSON.stringify(vp));
    const shot = async f => { const r = await send("Page.captureScreenshot", { format: "png" }, S); const p = path.join(SHOTS, f); fs.writeFileSync(p, Buffer.from(r.data, "base64")); console.log("     schermafbeelding: " + p); };

    // Geen enkel dockpaneel scrolt, op meerdere maten; alle panelen even hoog.
    const panelScrollChecks = async label => {
      for (const [w, h] of [[1920, 1080], [1536, 864], [1500, 650], [1366, 768], [1280, 720]]) {
        await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }, S); await sleep(600);
        const hs = [], bad = [];
        for (const pn of ["algemeen", "stijl", "tablet"]) {
          await ev(`showPanel('${pn}'); true`); await sleep(400);
          // Algemeen ook in de ongunstigste standen: "PIN behouden" of "Zelfde PIN" zichtbaar (nooit allebei tegelijk).
          for (const ps of pn === "algemeen" ? ["", "kept", "same"] : [""]) {
            if (ps) { await ev(`document.getElementById('pinKept').style.display='${ps === "kept" ? "block" : "none"}'; document.getElementById('pinSame').hidden=${ps !== "same"}; document.getElementById('pinSameTxt').hidden=false; true`); await sleep(200); }
            const m = await ev(`(()=>{const p=document.querySelector('.panel[data-panel=${pn}]'); return {sh:p.scrollHeight,ch:p.clientHeight,sw:p.scrollWidth,cw:p.clientWidth,h:Math.round(p.getBoundingClientRect().height)}})()`);
            if (m.sh > m.ch || m.sw > m.cw) bad.push(pn + (ps ? "/" + ps : "") + " " + JSON.stringify(m));
            if (!ps) hs.push(m.h);
          }
          if (pn === "algemeen") await ev("document.getElementById('pinKept').style.display='none'; document.getElementById('pinSame').hidden=true; true");
          if (pn === "algemeen" && w === 1366 && label === "zonder extensie") await shot("paneel-algemeen-zonder-extensie-1366x768.png");
          if (w === 1920 && label === "zonder extensie") await shot(`paneel-${pn}-zonder-extensie-1920x1080.png`);
        }
        check(`${label}: geen dockpaneel scrolt op ${w}×${h}, alle even hoog`, !bad.length && new Set(hs).size === 1, bad.join(" | ") || hs.join(","));
      }
      await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false }, S); await sleep(600);
    };
    // bewerken
    const NAME = "E2E Balie 1", URL_ = "https://aanmeldfunctie.exquise.nl/aanmelden";
    await ev(`(()=>{for (const [id,v] of [['name','${NAME}'],['url','${URL_}'],['nightly','04:15']]) { const n=document.getElementById(id); if(!n) continue; n.value=v; n.dispatchEvent(new Event('input',{bubbles:true})); n.dispatchEvent(new Event('change',{bubbles:true})); } return true})()`);
    await sleep(1800);
    await shot("generator-1920x1080.png");

    // QR → decoderen (canvas#qr → jsQR → tekst → config)
    const img = await ev(`(()=>{const c=document.getElementById('qr'); const d=c.getContext('2d').getImageData(0,0,c.width,c.height); return {w:c.width,h:c.height,data:Array.from(d.data)}})()`);
    const code = jsQR(Uint8ClampedArray.from(img.data), img.w, img.h);
    check("QR gelezen met jsQR", !!code, code && code.data.slice(0, 40));
    const text = code ? code.data : "";
    check("QR-inhoud is een AK1-tekst", /^AK1:/.test(text));
    const doc = await AK.config.decode(text);
    check("QR → config: naam en startadres kloppen", doc && doc.name === NAME && doc.url === URL_, doc && JSON.stringify({ name: doc.name, url: doc.url, nightly: doc.nightly }));
    const same = await ev("(typeof current==='object' && current.text) || ''");
    check("QR-tekst is gelijk aan de tekst in de generator (current.text)", same === text);
    const v = doc ? AK.config.validate(doc, "qr") : { ok: false };
    check("extensie valideert de QR-config (validate ok)", v.ok, v.error || JSON.stringify(v.ignored));
    check("extensie leest de onbewerkte PIN niet: pin ontbreekt of is een hash", !doc || doc.pin === undefined || /^pbkdf2-sha256\$/.test(doc.pin));

    await ev("document.getElementById('bQr').click(); true"); await sleep(800);
    await shot(process.env.SHOT_QR || "qr-paneel.png");
    await ev("document.getElementById('bClose').click(); document.getElementById('bApk').click(); true"); await sleep(500);
    check("paneel App/extensie: Android is de standaard", await ev("!document.getElementById('apkHalf').hidden && document.getElementById('winHalf').hidden"));
    await shot("apk-android.png");
    await ev("document.querySelector('#apkTabs [data-t=windows]').click(); true"); await sleep(300);
    check("Windows-keuze: QR naar de Web Store, knop Extensie installeren, vier stappen (laatste: kiosk-snelkoppeling); keuze onthouden", await ev("!document.getElementById('winHalf').hidden && document.getElementById('apkHalf').hidden && /chromewebstore\\.google\\.com\\/detail\\/aanmeldkiosk\\/jaifgeppkfmefpojffmgnkamobaebkbj/.test(document.getElementById('winMain').href) && document.getElementById('winMain').target==='_blank' && document.querySelectorAll('#winSteps li').length===4 && localStorage.getItem('akQrGenerator.apkTab')==='windows' && document.getElementById('extQr').width>0"));
    await shot("apk-windows.png");
    await ev("document.querySelector('#apkTabs [data-t=android]').click(); document.body.click(); true");
    check("QR-paneel gewone weergave: geen Extensie-id, Inhoud bekijken of aantal tekens", await ev("['extId','preview','cnt'].every(i => document.getElementById(i).offsetParent === null)"));
    await ev("showPanel('tablet'); true"); await sleep(400);
    check("dock heeft precies: Algemeen, Stijl, Android-tablet", await ev("[...document.querySelectorAll('#dock [data-p]')].map(b=>b.textContent.trim()).join('|')==='Algemeen|Stijl|Android-tablet'"));
    check("Algemeen: naam en PIN naast elkaar, formaat (schuifjes of uitleg) en talen ernaast", await ev("(()=>{const r=i=>document.getElementById(i).getBoundingClientRect(); const n=r('name'),p=r('pin'),k=document.querySelector('.panel[data-panel=algemeen] .colB').getBoundingClientRect(),t=document.getElementById('langTabs').getBoundingClientRect(); return Math.abs(p.top-n.top)<2 && p.left>n.right-1 && k.left>p.right && t.left>k.right})()"));
    check("Positie is weg (geen layValign-keuze, geen Boven/Midden/Onder)", await ev("!document.querySelector('input[name=layValign]') && !/Boven|Onder/.test(document.querySelector('.panel[data-panel=algemeen]').textContent)"));
    check("dock-tab heet 'Android-tablet'", await ev("[...document.querySelectorAll('#dock [data-p]')].some(b => b.dataset.p==='tablet' && b.textContent.trim()==='Android-tablet') && ![...document.querySelectorAll('#dock [data-p]')].some(b => b.textContent.trim()==='Tablet')"));
    check("Microsoft-account staat op Android-tablet, niet in Algemeen", await ev("document.getElementById('loginUser').closest('[data-panel]').dataset.panel==='tablet' && !document.querySelector('[data-panel=algemeen] #loginUser')"));
    check("Android-tablet: Scherm vastzetten, Als startscherm, Updates melden zichtbaar", await ev("['lockTask','home','autoUpdate'].every(i => { const e=document.getElementById(i); return e && e.closest('label').offsetParent!==null })"));
    check("zonder ?dev=1: fit, cultureGuard en camera niet zichtbaar", await ev("['fit','cultureGuard','camera'].every(i => document.getElementById(i).closest('label').offsetParent===null)"));
    check("modellenmenu bestaat niet meer; liggend/staand werkt", await ev("!document.getElementById('pvDevice')") && await ev("(()=>{const w0=document.getElementById('pv').offsetWidth; document.querySelector('#pvOrient [data-o=portrait]').click(); const p=document.getElementById('pv').offsetWidth<document.getElementById('pv').offsetHeight; document.querySelector('#pvOrient [data-o=landscape]').click(); return p && document.getElementById('pv').offsetWidth===w0})()"));
    check("nieuwe export: fit en cultureGuard true", await (async () => { await sleep(1200); const d = await AK.config.decode(await ev("(current && current.text) || ''")); return d && d.fit === true && d.cultureGuard === true; })());
    await send("Page.navigate", { url: GEN + "?dev=1" }, S); await sleep(3000);
    await ev("showPanel('tablet'); true"); await sleep(400);
    check("?dev=1: fit, cultureGuard en camera wel zichtbaar", await ev("['fit','cultureGuard','camera'].every(i => document.getElementById(i).closest('label').offsetParent!==null)"));
    await ev("document.getElementById('bQr').click(); true"); await sleep(600);
    check("?dev=1: ontwikkelaarsstand toont ze wel", await ev("['extId','preview','cnt'].every(i => document.getElementById(i).offsetParent !== null || document.getElementById(i).closest('details'))") && await ev("document.body.classList.contains('dev') && getComputedStyle(document.querySelector('#extBox .devOnly')).display !== 'none'"));
    await send("Page.navigate", { url: GEN }, S); await sleep(3000);
    await ev("document.getElementById('bQr').click(); true"); await sleep(600);
    await ev("document.getElementById('bClose').click(); true"); await sleep(300);
    check("Beheer-PIN: veld beperkt tot 4 cijfers; 5 cijfers geeft een melding", await ev("document.getElementById('pin').maxLength===4") && await (async () => { await ev("(()=>{const n=document.getElementById('pin'); n.value='12345'; n.dispatchEvent(new Event('input',{bubbles:true})); return true})()"); await sleep(1500); const t = await ev("document.getElementById('status').textContent"); await ev("(()=>{const n=document.getElementById('pin'); n.value=''; n.dispatchEvent(new Event('input',{bubbles:true})); return true})()"); await sleep(800); return /precies 4 cijfers/.test(t); })());
    // knop zonder extensie: duidelijke melding
    await ev("document.getElementById('extApply').click(); true");
    const msg = await waitFor(async () => { const t = await ev("document.getElementById('extStatus').textContent"); return t && !/Even verbinden/.test(t) ? t : false; }, 8000);
    check("‘Toepassen in deze browser’ zonder extensie: duidelijke melding", /extensie/i.test(msg || ""), msg);
    check("zonder extensie: groot installatieblok met Store-link", await ev("document.getElementById('extCard').dataset.state==='missing' && getComputedStyle(document.querySelector('#extCard .extBig')).display!=='none' && /chromewebstore/.test(document.getElementById('extInstall').href)"));
    check("zonder extensie: bladwijzerknop zoals voorheen (sleepbaar)", await ev("!document.getElementById('openSettings').classList.contains('viaExt') && document.getElementById('openSettings').draggable"));
    check("zonder extensie: standaard geen bladwijzerblokken, wel linkje 'Kan of mag je geen extensie installeren?'", await ev("document.getElementById('secSite').offsetParent===null && document.getElementById('secLive').offsetParent===null && document.getElementById('noExt').offsetParent!==null && document.getElementById('noExtInfo').hidden"));
    await shot("generator-zonder-extensie.png");
    await ev("document.getElementById('noExt').click(); true"); await sleep(300);
    check("linkje opent uitleg met knop 'Bladwijzers gebruiken'", await ev("!document.getElementById('noExtInfo').hidden && document.getElementById('useBm').offsetParent!==null && /twee bladwijzers/.test(document.getElementById('noExtInfo').textContent)"));
    await shot("generator-zonder-extensie-uitleg.png");
    await ev("document.getElementById('useBm').click(); true"); await sleep(400);
    check("Bladwijzers gebruiken: beide blokken zichtbaar, installatieblok weg", await ev("document.getElementById('openSettings').offsetParent!==null && document.getElementById('openLive').offsetParent!==null && getComputedStyle(document.querySelector('#extCard .extBig')).display==='none' && document.getElementById('bmBack').offsetParent!==null"));
    await shot("generator-bladwijzers-gekozen.png");
    await send("Page.navigate", { url: GEN }, S); await sleep(3000);
    check("keuze onthouden na herladen", await ev("document.getElementById('openSettings').offsetParent!==null && document.getElementById('openLive').offsetParent!==null"));
    await ev("document.getElementById('backExt').click(); true"); await sleep(400);
    check("Toch de extensie: blokken weer weg, installatieblok terug", await ev("document.getElementById('secSite').offsetParent===null && document.getElementById('secLive').offsetParent===null && getComputedStyle(document.querySelector('#extCard .extBig')).display!=='none'"));
    check("zonder extensie: Android-paneel dicht", await ev("!document.getElementById('popApk').classList.contains('open')"));
    check("zonder extensie: logoveld staat in Stijl (compact, zonder uitleg)", await ev("(()=>{const f=document.getElementById('logoF'); return !f.hidden && f.offsetParent!==null && !f.querySelector('.info')})()"));
    check("geen Variant in de UI; premiumVariant staat op auto", await ev("!document.getElementById('variantBox') && !/Variant/.test(document.querySelector('.panel[data-panel=stijl]').textContent) && document.getElementById('premiumVariant').value==='auto'"));

    // #ak= (Openen in generator vanuit de extensie)
    const ak1 = await AK.config.encode({ v: 1, name: "Uit extensie", url: URL_ });
    await send("Page.navigate", { url: GEN + "#ak=" + encodeURIComponent(ak1) }, S); await sleep(300);
    await send("Page.reload", {}, S); await sleep(3000);
    check("#ak= wordt ingelezen (naam in het formulier)", await waitFor(async () => (await ev("document.getElementById('name').value")) === "Uit extensie", 8000), await ev("document.getElementById('name').value"));

    // config met hideSite laadt: die vinkjes staan uit (zonder ingelezen site bedienbaar), de rest aan
    const akHide = await AK.config.encode({ v: 1, name: "Verberg", url: URL_, hideSite: ["contact", "room"] });
    await send("Page.navigate", { url: GEN + "#ak=" + encodeURIComponent(akHide) }, S); await sleep(300);
    await send("Page.reload", {}, S); await sleep(3000);
    check("config met hideSite laadt: Kamer en Contactgegevens uit, overige aan", await waitFor(async () => (await ev("document.getElementById('name').value")) === "Verberg" && await ev("(()=>{const c=i=>document.getElementById(i).checked; return !c('pvApR') && !c('pvContact') && c('pvQr') && c('pvApT') && c('pvApW')})()"), 8000));
    check("export: hideSite = room, contact", await (async () => { await sleep(1500); const d = await AK.config.decode(await ev("(current && current.text) || ''")); return d && JSON.stringify(d.hideSite) === JSON.stringify(["room", "contact"]); })());
    // Oude config met layout.valign "top" laadt zonder fout; nieuwe export zet center, de schuifjes blijven
    const akTop = await AK.config.encode({ v: 1, name: "Oud", url: URL_, layout: { tile: 120, logo: 100, buttons: 100, valign: "top" }, premiumVariant: "lite", fit: false, cultureGuard: false, camera: false });
    await send("Page.navigate", { url: GEN + "#ak=" + encodeURIComponent(akTop) }, S); await sleep(300);
    await send("Page.reload", {}, S); await sleep(3000);
    check("oude config (valign top, fit/cultureGuard/camera false) laadt; schuif Kaart 120", await waitFor(async () => (await ev("document.getElementById('name').value")) === "Oud" && (await ev("document.getElementById('layTile').value")) === "120", 8000));
    check("export van oude config: valign center, fit en cultureGuard true", await (async () => { await sleep(1500); const d = await AK.config.decode(await ev("(current && current.text) || ''")); return d && d.layout && d.layout.valign === "center" && d.premiumVariant === "auto" && d.layout.tile === 120 && d.fit === true && d.cultureGuard === true; })());
    check("oude config zonder hideSite: export heeft een lege lijst, niets verborgen", await (async () => { const d = await AK.config.decode(await ev("(current && current.text) || ''")); return d && Array.isArray(d.hideSite) && d.hideSite.length === 0 && await ev("['pvQr','pvApT','pvApW','pvApR','pvContact'].every(i=>document.getElementById(i).checked)"); })());

    // Doc van een verse (oude) extensie: profile "geen" op de aanmeldfunctie → generator toont de aanmeldfunctie, niet "Gewone website"
    const akGeen = await AK.config.encode({ v: 1, name: "Vers", url: "https://aanmeldfunctie.exquise.nl/", profile: "geen", pin: "" });
    await send("Page.navigate", { url: GEN + "#ak=" + encodeURIComponent(akGeen) }, S); await sleep(300);
    await send("Page.reload", {}, S); await sleep(3000);
    check("#ak= met profile geen op de aanmeldfunctie → profiel aanmeldfunctie", await waitFor(async () => (await ev("document.getElementById('profile').value")) === "blazor-aanmelden", 8000), await ev("document.getElementById('profile').value"));
    check("voorbeeld toont geen 'Gewone website'", !/Gewone website/.test(await ev("document.body.innerText")));
    // al vastgezette stand (localStorage) herstelt zich bij laden
    await ev("(()=>{const k='akQrGenerator.v1'; const o=JSON.parse(localStorage.getItem(k)||'{}'); o.profile='geen'; o.url='https://aanmeldfunctie.exquise.nl/'; localStorage.setItem(k, JSON.stringify(o)); return true})()");
    await send("Page.navigate", { url: GEN }, S); await sleep(300);
    await send("Page.reload", {}, S); await sleep(3000);
    check("bewaarde stand met geen herstelt zich", await ev("document.getElementById('profile').value") === "blazor-aanmelden", await ev("document.getElementById('profile').value"));
    // extensie met PIN (gestubd: chrome.runtime.sendMessage antwoordt als de extensie): PIN-scherm vóór gebruik, daarna siteinstellingen
    const PH = await AK.pin.hash('4321');
    const STUB = `(()=>{ const TOK='a'.repeat(32); let fails=0; window.__calls=[];
      window.chrome = window.chrome || {}; chrome.runtime = chrome.runtime || {};
      chrome.runtime.sendMessage = (id, msg, cb) => { window.__calls.push(msg.t); let r;
        if (msg.t==='ping') r={ok:true,version:'1.3.2',id,hasPin:true};
        else if (msg.t==='checkPin') { if (msg.pin==='1234') r={ok:true,token:TOK}; else { fails++; r={ok:false,wrong:true,attemptsLeft:5-fails}; } }
        else if (msg.t==='showSite') r={ok:true};
        else if (msg.t==='showPortrait') { window.__avail = msg.avail; (window.__orients = window.__orients || []).push(msg.orient + (msg.resize ? ':resize' : '')); r = msg.token===TOK ? {ok:true,orient:msg.orient,width:540,height:864} : {ok:false,needPin:true}; }
        else if (msg.t==='endPortrait') r = msg.token===TOK ? {ok:true} : {ok:false,needPin:true};
        else if (msg.t==='getPinHash') r = msg.token===TOK ? {ok:true,hash:'${PH}'} : {ok:false,needPin:true};
        else if (msg.t==='applyConfig') r = msg.token===TOK ? {ok:true,applied:true,changes:['name','style'],ignored:[{key:'orientation'}],canUndo:true} : {ok:true,pending:true};
        else if (msg.t==='undoConfig') r = msg.token===TOK ? {ok:true,undone:true} : {ok:false,needPin:true};
        else if (msg.t==='getSiteSettings' && window.__err) r={ok:false,error:window.__err};
        else if (msg.t==='getSiteSettings') r = msg.token===TOK ? {ok:true,location:{id:800000,name:'Kwadijk'},administration:'Praktijk X',licence:'Licentie Y',user:window.__user===undefined?'jan@praktijk.nl':window.__user,
          settings:{color:window.__color||'#4400FF',logo:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',before:120,after:120,widCheck:true,useQrCode:window.__qr!==false,showAppointmentTime:true,showDoctorName:true,showRoomName:window.__room!==false,showContactInfo:true,secondsOnScreen:25},
          welcome:{locationName:'Kwadijk',message:'Welkom in Kwadijk'}} : {ok:false,needPin:true,error:'PIN nodig'};
        else if (msg.t==='openSiteSettings') r = msg.token===TOK ? {ok:true} : {ok:false,needPin:true};
        else r={ok:false,error:'onbekend'};
        setTimeout(()=>cb(r),5); };
    })()`;
    // Pagina geladen zonder extensie; daarna verschijnt de extensie + tabblad weer zichtbaar → schakelt om zonder vernieuwen
    await send("Page.navigate", { url: GEN }, S); await sleep(2500);
    check("vooraf: installatieblok zichtbaar", await ev("document.getElementById('extCard').dataset.state==='missing'"));
    check("zonder extensie: knop 'Voorbeeld' verborgen", await ev("document.getElementById('pvPortrait').hidden && document.getElementById('pvPortrait').offsetWidth===0"));
    check("help: geen Koppeling, Indeling of Teksten; wel Algemeen, Stijl, Android-tablet", await ev("(()=>{const t=document.getElementById('popHelp').textContent; return !/Koppeling|Indeling|Teksten/.test(t) && /Algemeen/.test(t) && /Stijl/.test(t) && /Android-tablet/.test(t) && document.querySelectorAll('#popHelp li').length<=12})()"));
    await ev("document.getElementById('bHelp').click(); true"); await sleep(500);
    await shot("generator-help-1920x1080.png");
    await ev("document.getElementById('bHelp').click(); true"); await sleep(300);
    await panelScrollChecks("zonder extensie");
    await ev(STUB); await ev("document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); true");
    check("extensie na laden geïnstalleerd + visibilitychange → 'Extensie actief' zonder vernieuwen", await waitFor(() => ev("document.getElementById('extCard').dataset.state==='ok' && /Extensie actief/.test(document.getElementById('extBarTxt').textContent)"), 8000));
    check("met extensie: oog-knop 'Voorbeeld' zichtbaar, even groot als de andere knoppen, direct vóór het vraagteken", await ev("(()=>{const b=document.getElementById('pvPortrait'), h=document.getElementById('bHelp'), r=document.getElementById('pvRestart'), a=b.getBoundingClientRect(), c=r.getBoundingClientRect(); return !b.hidden && b.offsetWidth>0 && b.nextElementSibling===h && Math.abs(h.getBoundingClientRect().top-a.top)<1 && Math.abs(a.width-c.width)<1 && Math.abs(a.height-c.height)<1 && b.getAttribute('aria-label')==='Voorbeeld' && !!b.querySelector('svg circle')})()"), await ev("JSON.stringify(document.getElementById('pvPortrait').getBoundingClientRect())"));
    await panelScrollChecks("met extensie");
    check("installatieblok bevat geen 'pagina vernieuwen'", !/vernieuwen/.test(await ev("document.querySelector('#extCard .extBig').textContent")));
    await send("Page.addScriptToEvaluateOnNewDocument", { source: STUB }, S);
    await send("Page.navigate", { url: GEN }, S); await sleep(3500);
    // eerste start: #tok=<token> van de extensie → geen PIN-vraag, siteinstellingen meteen gelezen, token uit de url
    await ev("sessionStorage.clear(); true");
    await send("Page.navigate", { url: GEN + "#tok=" + "a".repeat(32) }, S); await sleep(300);
    await send("Page.reload", {}, S); await sleep(3500);
    check("#tok= (eerste start): geen PIN-scherm, siteinstellingen meteen uitgelezen, token uit de url", await ev("document.getElementById('pinGate').hidden && !/tok=/.test(location.href) && /Kwadijk/.test(document.getElementById('extDetail').textContent)"), await ev("location.href"));
    // geopend vanuit de extensie → help open, met de uitlegfilm; de film laat de bewaarde instellingen met rust
    check("geopend vanuit de extensie (#tok=): help staat open met knop 'Bekijk de uitleg'", await waitFor(() => ev("document.getElementById('popHelp').classList.contains('open') && document.getElementById('bFilm').offsetWidth>0"), 5000));
    await sleep(1500);   // uitlezen en bewaren van de pagina zelf eerst laten uitlopen
    const opslag = await ev("JSON.stringify(Object.entries(localStorage).sort())");
    await ev("document.getElementById('bFilm').click(); true");
    check("uitlegfilm laadt en speelt", await waitFor(() => ev("!!document.querySelector('.uf.on') && akUitleg.time>0.2"), 10000));
    check("uitlegfilm ligt op ware grootte over de pagina (geen zoom)", await ev("(()=>{const f=document.querySelector('.uf iframe'), r=f.getBoundingClientRect(); return r.left===0 && r.top===0 && r.width===innerWidth && r.height===innerHeight && f.contentWindow.innerWidth===innerWidth})()"));
    check("uitlegfilm duurt 1 tot 2 minuten", await ev("akUitleg.duration>=60 && akUitleg.duration<=120"), await ev("akUitleg.duration"));
    await ev("akUitleg.seek(akUitleg.duration); true"); await sleep(1200);
    const film = await ev("(()=>{const d=document.querySelector('.uf iframe').contentDocument, g=id=>d.getElementById(id); return {help:g('popHelp').classList.contains('open'), dicht:!g('drawer').classList.contains('open'), naam:g('name').value, stijl:g('style').value, ext:g('extCard').dataset.state, site:g('extDetail').textContent.includes('De Linde')}})()");
    check("film: spoelen naar het eind geeft de volledige eindstand", film.help && film.dicht && film.naam === "Wachtkamer 1" && film.stijl === "premium" && film.ext === "ok" && film.site, JSON.stringify(film));
    await shot("generator-uitlegfilm-eind.png");
    await ev("document.querySelector('.uf-x').click(); true"); await sleep(300);
    check("film gesloten, eigen instellingen ongewijzigd", await ev("!document.querySelector('.uf').open") && (await ev("JSON.stringify(Object.entries(localStorage).sort())")) === opslag);
    await ev("sessionStorage.clear(); true");
    await send("Page.navigate", { url: GEN }, S); await sleep(300);
    await send("Page.reload", {}, S); await sleep(3500);
    check("extensie met PIN: PIN-scherm staat open", await waitFor(() => ev("!document.getElementById('pinGate').hidden"), 8000));
    await shot("generator-pin-scherm.png");
    const tryPin = async p => { await ev(`(()=>{const i=document.getElementById('pinGateIn'); i.value='${p}'; document.getElementById('pinGateOk').click(); return true})()`); await sleep(1000); };
    await tryPin("0000");
    check("onjuiste PIN: melding en scherm blijft", /Onjuiste PIN/.test(await ev("document.getElementById('pinGateMsg').textContent")) && !(await ev("document.getElementById('pinGate').hidden")));
    check("zonder PIN geen siteinstellingen", (await ev("new Promise(r=>chrome.runtime.sendMessage('x'.repeat(32),{t:'getSiteSettings',token:''},r))")).needPin === true);
    await tryPin("1234");
    check("juiste PIN: scherm weg", await ev("document.getElementById('pinGate').hidden"));
    // met extensie: groen regeltje, siteinstellingen automatisch uitgelezen na de PIN, logo ingevuld, bladwijzerknop wordt "via extensie"
    await sleep(800);
    check("extensie actief: blok ingeklapt tot groen regeltje", await ev("document.getElementById('extCard').dataset.state==='ok' && getComputedStyle(document.getElementById('extBar')).display!=='none' && document.getElementById('extDetail').hidden"));
    check("Android-paneel klapt niet vanzelf open", await ev("!document.getElementById('popApk').classList.contains('open')"));
    await shot("generator-met-extensie.png");
    await ev("document.getElementById('extBar').click(); true"); await sleep(300);
    const info = await ev("document.getElementById('extDetail').textContent");
    check("siteinstellingen automatisch uitgelezen (locatie, tijdvak, welkomstbericht)", /Kwadijk/.test(info) && /120 min/.test(info) && /Welkom in Kwadijk/.test(info) && /Uitgelezen \d\d:\d\d/.test(info), info);
    check("logo van de site meteen in het voorbeeld (geen eigen logo)", await ev("userLogo && userLogo.startsWith('data:image/png;base64,')"));
    check("met site-logo: geen logoveld in Stijl", await ev("document.getElementById('logoF').offsetParent===null"));
    check("bladwijzerknop: via extensie, niet sleepbaar", await ev("document.getElementById('openSettings').classList.contains('viaExt') && !document.getElementById('openSettings').draggable"));
    check("extensie actief: blokken 'Site-instellingen openen' en 'Echte site met jouw stijl' verborgen", await ev("document.getElementById('secSite').hidden && document.getElementById('secLive').hidden && document.getElementById('secSite').offsetParent === null && document.getElementById('secLive').offsetParent === null"));
    check("extensie actief: uitleeskaart 'Wijzigen op de aanmeldsite' blijft de weg", await ev("!!document.getElementById('siteChange') && document.getElementById('siteChange').offsetParent !== null"));
    await ev("document.getElementById('openSettings').click(); true"); await sleep(800);
    check("klik op Instellingen aanmeldsite → bericht openSiteSettings met token", await ev("window.__calls.includes('openSiteSettings')") && /geopend/.test(await ev("document.getElementById('bmHelp').textContent")), await ev("document.getElementById('bmHelp').textContent"));
    // eigen logo wordt vervangen door het logo van de site (geen keuzeveld)
    await ev("setUserLogo('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='); document.getElementById('siteRead').click(); true"); await sleep(1000);
    check("site-logo gebruikt na uitlezen, logoveld blijft weg", await ev("userLogo.endsWith('KmMIQAAAABJRU5ErkJggg==') && document.getElementById('logoF').offsetParent===null"));
    // Microsoft-account: leeg veld wordt ingevuld met de gebruikersnaam van de site; eigen invoer wordt niet overschreven
    check("Microsoft-account leeg → ingevuld met de naam van de aanmeldsite, label 'van de aanmeldsite', geen knop", await ev("document.getElementById('loginUser').value==='jan@praktijk.nl' && !document.getElementById('userFollow').hidden && document.getElementById('userUse').hidden"), await ev("JSON.stringify([document.getElementById('userFollow').hidden,document.getElementById('userUse').hidden,siteUser])"));
    check("uitleeskaart toont 'Ingelogd als' de naam", await ev("/Ingelogd als jan@praktijk\\.nl/.test(document.getElementById('extDetail').textContent)"));
    check("naam zit in de QR (loginUser)", await (async () => { await sleep(1500); const d = await AK.config.decode(await ev("(current && current.text) || ''")); return d && d.loginUser === 'jan@praktijk.nl'; })());
    await ev("showPanel('tablet'); document.getElementById('loginUser').scrollIntoView({block:'center'}); true"); await sleep(500);
    await shot("generator-microsoft-account-van-site.png");
    for (const [w, h] of [[1366, 768], [1920, 1080]]) {
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }, S); await sleep(700);
      const hs = [];
      for (const pn of ["algemeen", "stijl", "tablet"]) {
        await ev(`if(!document.querySelector('.panel[data-panel=${pn}].open')) showPanel('${pn}'); true`); await sleep(500);
        const m = await ev(`(()=>{const p=document.querySelector('.panel[data-panel=${pn}]'); const b=document.querySelector('#dock [data-p=${pn}]'); const o=[...document.querySelectorAll('#dock [data-p]')].filter(x=>x!==b).map(x=>getComputedStyle(x).backgroundColor); return {sh:p.scrollHeight,ch:p.clientHeight,h:Math.round(p.getBoundingClientRect().height),act:getComputedStyle(b).backgroundColor,others:o,exp:b.getAttribute('aria-expanded')}})()`);
        check(`paneel ${pn} zonder scroll op ${w}×${h}`, m.sh <= m.ch, JSON.stringify(m));
        check(`actieve tab ${pn} heeft andere achtergrond dan de rest (${w}×${h})`, m.exp === "true" && m.others.every(c => c !== m.act));
        hs.push(m.h);
        if (w === 1920 || pn === "algemeen" || pn === "stijl" || pn === "tablet") await shot(`paneel-${pn}-${w}x${h}.png`);
      }
      check(`alle panelen even hoog op ${w}×${h}`, new Set(hs).size === 1, hs.join(","));
    }
    for (const [w, h] of [[1366, 768], [1920, 1080]]) {
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }, S); await sleep(700);
      await ev("if(!document.querySelector('.panel[data-panel=tablet].open')) showPanel('tablet'); true"); await sleep(500);
      check(`Android-paneel zonder verticale scroll op ${w}×${h}`, await ev("(()=>{const p=document.querySelector('.panel[data-panel=tablet]'); return p.scrollHeight<=p.clientHeight})()"));
      check(`Android-paneel past in beeld op ${w}×${h}`, await ev("(()=>{const r=document.querySelector('.panel[data-panel=tablet]').getBoundingClientRect(); return r.top>=0 && r.right<=innerWidth && r.left>=0})()"));
      if (w === 1366) await shot("generator-android-tablet-1366x768.png");
    }
    check("camera-regel op het Android-paneel volgt de site", await ev("/^Camera: aan · volgt QR-aanmelden op de aanmeldsite$/.test(document.getElementById('camNote').textContent)"));
    await shot("generator-android-tablet.png");
    await ev("showPanel('algemeen'); true"); await sleep(500);
    await shot("generator-algemeen.png");
    await ev("showPanel('tablet'); true"); await sleep(300);
    await ev("(()=>{const n=document.getElementById('loginUser'); n.value='eigen@praktijk.nl'; n.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('siteRead').click(); return true})()"); await sleep(900);
    check("eigen invoer niet overschreven; knop 'Gebruik jan@praktijk.nl'; label weg", await ev("document.getElementById('loginUser').value==='eigen@praktijk.nl' && document.getElementById('userFollow').hidden && !document.getElementById('userUse').hidden && document.getElementById('userUse').textContent==='Gebruik jan@praktijk.nl'"));
    await shot("generator-microsoft-account-eigen.png");
    await ev("document.getElementById('userUse').click(); true"); await sleep(300);
    check("knop zet de naam van de site; label terug, knop weg", await ev("document.getElementById('loginUser').value==='jan@praktijk.nl' && !document.getElementById('userFollow').hidden && document.getElementById('userUse').hidden"));
    await ev("(()=>{window.__user=''; const n=document.getElementById('loginUser'); n.value='eigen@praktijk.nl'; n.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('siteRead').click(); return true})()"); await sleep(900);
    check("site zonder naam: niets overschreven, geen knop", await ev("document.getElementById('loginUser').value==='eigen@praktijk.nl' && document.getElementById('userUse').hidden && document.getElementById('userFollow').hidden"));
    await ev("(()=>{window.__user='jan@praktijk.nl'; const n=document.getElementById('loginUser'); n.value=''; n.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('siteRead').click(); return true})()"); await sleep(900);
    // camera volgt de aanmeldsite (useQrCode)
    const camCfg = async () => { await sleep(1500); const d = await AK.config.decode(await ev("(current && current.text) || ''")); return d && d.camera; };
    check("site met QR-aanmelden aan → camera true", await camCfg() === true);
    await ev("(()=>{window.__qr=false; document.getElementById('siteRead').click(); return true})()"); await sleep(1200);
    check("site met QR-aanmelden uit → camera false", await camCfg() === false);
    check("camera-regel: uit · volgt QR-aanmelden", await ev("document.getElementById('camNote').textContent==='Camera: uit · volgt QR-aanmelden op de aanmeldsite'"));
    await ev("(()=>{window.__qr=true; document.getElementById('siteRead').click(); return true})()"); await sleep(1200);
    check("site met QR-aanmelden weer aan → camera true", await camCfg() === true);
    await shot("generator-siteinstellingen.png");
    check("voorbeeld na uitlezen met QR aan: QR-tegel op het startscherm en tab QR-code niet grijs", await ev("(()=>{const d=document.getElementById('pv')||document; const f=document.querySelector('iframe'); const doc=f&&f.contentDocument||document; return !!doc.querySelector('[data-test-id=button-qr]') && !document.querySelector('.tabs button[data-tab=qr]').classList.contains('off')})()"));
    check("voorbeeld-kop toont administratie en gekozen locatie van de site", await ev("(()=>{const f=document.querySelector('iframe'); const t=(f&&f.contentDocument||document).body.innerText; return /Praktijk X/.test(t) && /Kwadijk/.test(t) && !/Praktijk Voorbeeld/.test(t)})()"));
    check("uitleeskaart: kop met locatie, citaat, 5 instellingen, 4 patiëntgegevens, twee knoppen; past in de breedte", await ev("(()=>{const e=document.getElementById('extDetail'); return !!e.querySelector('.sc-head b') && /Kwadijk/.test(e.querySelector('.sc-head b').textContent) && !!e.querySelector('.sc-quote') && e.querySelectorAll('.sc-rows:not(.sc-pts) .sc-row').length===5 && e.querySelectorAll('.sc-pts .sc-row').length===4 && e.scrollWidth<=e.clientWidth+1 && !!document.getElementById('siteRead') && !!document.getElementById('siteChange')})()"));
    {
      const before = await ev("document.querySelector('[data-tab=start]').getBoundingClientRect().top");
      await ev("if(document.getElementById('extDetail').hidden) document.getElementById('extBar').click(); true"); await sleep(400);
      check("extensieblok klapt rechts naast de zijbalk uit; zijbalk eronder blijft staan", await ev(`(()=>{const d=document.getElementById('extDetail').getBoundingClientRect(), b=document.getElementById('bar').getBoundingClientRect(); return d.left>=b.right && d.width>300 && Math.abs(document.querySelector('[data-tab=start]').getBoundingClientRect().top-${before})<1})()`));
      await shot("generator-extensie-uitgeklapt.png");
      await ev("document.querySelector('.dock').click(); true"); await sleep(300);
      check("klik buiten het extensieblok klapt het in", await ev("document.getElementById('extDetail').hidden"));
      { const gv = await ev("document.getElementById('genVer').textContent"), mv = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8")).version;
        const num = v => String(v).split(".").map(Number), [g, m] = [num(gv), num(mv)];
        check("help toont versie " + gv + " (zelfde reeks als de extensie " + mv + ", hoogstens gelijk)", g[0] === m[0] && g[1] === m[1] && g[2] >= m[2], gv + " / " + mv); }
      check("kop linksboven: 'Tablet installeren' met pijltje", await ev("/Tablet installeren/.test(document.getElementById('bApk').textContent) && !!document.querySelector('#bApk .brandGo')"));
    }
    // PIN van deze browser (hash) gaat mee in de QR; "Andere PIN" om een andere te kiezen
    await sleep(1200);
    const decPin = async () => { const t = await ev("(current && current.text) || ''"); const d = await AK.config.decode(t); return d && d.pin; };
    check("Beheer-PIN: 'Zelfde PIN als deze computer', veld verborgen, QR bevat de hash van de extensie", await ev("!document.getElementById('pinSame').hidden && !document.getElementById('pinSameTxt').hidden && document.getElementById('pin').hidden") && (await decPin()) === PH, String(await decPin()).slice(0, 30));
    await ev("showPanel('algemeen'); document.getElementById('pinSection').scrollIntoView({block:'center'}); true"); await sleep(600);
    await shot("beheer-pin-zelfde.png");
    await ev("document.getElementById('pinOther').click(); true"); await sleep(300);
    await ev("(()=>{const n=document.getElementById('pin'); n.value='5678'; n.dispatchEvent(new Event('input',{bubbles:true})); return true})()"); await sleep(1800);
    const p2 = await decPin();
    check("Andere PIN: eigen 4 cijfers in de QR (niet die van de extensie)", p2 && p2 !== PH && await AK.pin.verify('5678', p2));
    await ev("document.getElementById('pinOther').click(); true"); await sleep(1500);
    check("terug naar 'Zelfde PIN': hash van de extensie weer in de QR", (await decPin()) === PH && await ev("document.getElementById('pin').value===''"));
    check("voorbeeld gebruikt de accentkleur van de site (--brand-500 = #4400FF)", (await ev("getComputedStyle(document.getElementById('pv').contentDocument.documentElement).getPropertyValue('--brand-500').trim().toLowerCase()")) === "#4400ff");
    // Tekst typen waar hij staat: klik = meteen typen in de echte tekst; opties in een eigen paneel onder de tablet
    const PVD = "document.getElementById('pv').contentDocument";
    const type = async txt => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", modifiers: 2, commands: ["selectAll"] }, S); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", modifiers: 2 }, S); await send("Input.insertText", { text: txt }, S); await sleep(500); };
    await ev("setPvMode(true); true"); await sleep(500);
    const BOX = "(()=>{const r=document.getElementById('frame').getBoundingClientRect(); return [r.left,r.top,r.width,r.height]})()";
    const RECT = sel => `(()=>{const r=document.querySelector('${sel}').getBoundingClientRect(); return [r.left,r.top,r.width,r.height]})()`;
    await ev("if(!document.querySelector('.panel.open')) showPanel('algemeen'); true"); await sleep(500);
    const tab0 = await ev(BOX), tile = await ev(RECT(".panel.open")), tileSh = await ev("document.querySelector('.panel.open').dataset.panel");
    await ev(`${PVD}.querySelector('[data-ed=welcome]').click(); true`); await sleep(700);
    const tab1 = await ev(BOX), pop = await ev(RECT("#edPop")), near = (x, y, t) => x.every((v, i) => Math.abs(v - y[i]) <= t);
    check("tablet blijft even groot tijdens het bewerken (bounding box gelijk)", near(tab0, tab1, 1), JSON.stringify([tab0, tab1]));
    check("paneel heeft dezelfde rechthoek als het onderste vak (±2px)", near(pop, tile, 2), JSON.stringify([tileSh, pop, tile]));
    check("onderste vak is tijdens het bewerken niet zichtbaar", await ev("getComputedStyle(document.querySelector('.panel.open')).visibility==='hidden'"));
    const geo = await ev(`(()=>{const f=document.getElementById('pv').getBoundingClientRect(), s=f.width/PV_W, e=${PVD}.querySelector('[data-ed=welcome]').getBoundingClientRect(), i=document.getElementById('edIn'), o=i.getBoundingClientRect(), p=document.getElementById('edPop').getBoundingClientRect(), fr=document.getElementById('frame').getBoundingClientRect(), cs=getComputedStyle(i); return {open: i.classList.contains('open'), dy: Math.abs((o.top+o.height/2)-(f.top+(e.top+e.bottom)/2*s)), fs: parseFloat(cs.fontSize), efs: parseFloat(${PVD}.defaultView.getComputedStyle(${PVD}.querySelector('[data-ed=welcome]')).fontSize)*s, below: p.top >= fr.bottom - 4, inside: o.left>=f.left && o.right<=f.right, popW: p.width, val: i.value}})()`);
    check("klik op een tekst: veld valt over de tekst (zelfde lettergrootte), binnen het voorbeeld", geo.open && geo.dy < 14 && Math.abs(geo.fs - geo.efs) < 1.5 && geo.inside, JSON.stringify(geo));
    check("opties staan in een eigen paneel onder de tablet (niet over het scherm)", geo.below && geo.popW > 500, JSON.stringify(geo));
    check("standaardtekst staat als echte tekst in het veld (niet leeg), cursor aan het eind", /Welkom/.test(geo.val) && await ev("document.getElementById('edIn').selectionStart===document.getElementById('edIn').value.length && document.activeElement===document.getElementById('edIn')"), geo.val);
    check("veld: effen leesbare kleur, geen spellingcontrole", await ev("(()=>{const c=getComputedStyle(document.getElementById('edIn')); const m=/rgba?\\(([^)]+)\\)/.exec(c.color); const a=m[1].split(',').length>3?+m[1].split(',')[3]:1; const f=/rgba?\\(([^)]+)\\)/.exec(c.webkitTextFillColor); const fa=f[1].split(',').length>3?+f[1].split(',')[3]:1; return a>.9 && fa>.9 && document.getElementById('edIn').spellcheck===false})()"));
    await shot("tekst-inline.png");
    await type("Welkom bij onze praktijk, fijn dat u er bent en vandaag even op bezoek komt");
    check("typen: tekst staat meteen in het voorbeeld en het veld groeit mee binnen het voorbeeld", await ev(`LT.nl.welcome.startsWith('Welkom bij onze praktijk') && /fijn dat u er bent/.test(${PVD}.body.innerText) && (()=>{const o=document.getElementById('edIn').getBoundingClientRect(), f=document.getElementById('pv').getBoundingClientRect(); return o.right<=f.right && o.left>=f.left})()`));
    await ev("document.getElementById('edIn').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); true"); await sleep(300);
    check("Enter = klaar (veld dicht, tekst blijft)", await ev("!document.getElementById('edIn').classList.contains('open') && /fijn dat u er bent/.test(LT.nl.welcome) && !document.getElementById('edPop').classList.contains('open')"));
    await ev(`${PVD}.querySelector('[data-ed=welcome]').click(); true`); await sleep(500);
    await type("Tijdelijk");
    await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); true"); await sleep(400);
    check("Esc = terug (vorige tekst hersteld)", await ev("/fijn dat u er bent/.test(LT.nl.welcome) && !document.getElementById('edIn').classList.contains('open')"));
    await ev("delete LT.nl.welcome; update(); true"); await sleep(400);
    // scherm Niet compleet: 'Meld u zich bij de balie' → 'Meld u zich bij een medewerker'
    await ev("pvGo('wid'); true"); await sleep(900);
    await ev(`${PVD}.querySelector('[data-ed=go_to_desk]').click(); true`); await sleep(700);
    const wid = await ev(`(()=>{const i=document.getElementById('edIn'), c=getComputedStyle(i), m=/rgba?\\(([^)]+)\\)/.exec(c.color), a=m[1].split(',').length>3?+m[1].split(',')[3]:1; return {val:i.value, a, sc:i.spellcheck, title:document.getElementById('edTitle').textContent, langs:document.querySelectorAll('#edLangs button').length, reset:document.getElementById('edReset').textContent, resetOff:document.getElementById('edReset').disabled, link:document.getElementById('edLink').classList.contains('on')}})()`);
    check("Niet compleet: veld bevat 'Meld u zich bij de balie', kleur niet doorzichtig, spellingcontrole uit", /Meld u zich bij de balie/.test(wid.val) && wid.a > .9 && wid.sc === false, JSON.stringify(wid));
    check("paneel: titel 'Tekst bewerken: …· Nederlands', taalkeuze, knop Standaardtekst terugzetten, lijn naar het voorbeeld", /^Tekst bewerken: .+ · Nederlands$/.test(wid.title) && wid.langs >= 2 && wid.reset === "Standaardtekst terugzetten" && wid.resetOff && wid.link, JSON.stringify(wid));
    await shot("tekst-niet-compleet-typen.png");
    await type("Meld u zich bij een medewerker");
    await shot("tekst-niet-compleet-getypt.png");
    check("getypt: veld bevat de nieuwe tekst; Standaardtekst terugzetten is actief", await ev("document.getElementById('edIn').value==='Meld u zich bij een medewerker' && !document.getElementById('edReset').disabled"));
    await ev("document.getElementById('edIn').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); true"); await sleep(1800);
    check("Enter: voorbeeld toont de nieuwe tekst", await ev(`LT.nl.go_to_desk==='Meld u zich bij een medewerker' && /Meld u zich bij een medewerker/.test(${PVD}.body.innerText) && !/bij de balie/.test(${PVD}.body.innerText)`));
    const qtxt = await ev("(current && current.text) || ''"), qd = await AK.config.decode(qtxt);
    check("de QR bevat de nieuwe tekst", !!qd && /Meld u zich bij een medewerker/.test(JSON.stringify(qd)), qd && JSON.stringify(qd).slice(0, 150));
    // gelijk aan de standaardtekst (of leeg) = niets opslaan
    await ev(`${PVD}.querySelector('[data-ed=go_to_desk]').click(); true`); await sleep(600);
    await type("Meld u zich bij de balie");
    await ev("document.getElementById('edIn').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); true"); await sleep(1500);
    const qd2 = await AK.config.decode(await ev("(current && current.text) || ''"));
    check("tekst gelijk aan de standaard: geen eigen tekst opgeslagen (LT en QR)", await ev("!('go_to_desk' in LT.nl)") && !/go_to_desk|bij een medewerker/.test(JSON.stringify(qd2)), qd2 && JSON.stringify(qd2).slice(0, 150));
    await ev(`${PVD}.querySelector('[data-ed=go_to_desk]').click(); true`); await sleep(600);
    await type("Iets anders");
    await ev("document.getElementById('edReset').click(); true"); await sleep(400);
    check("Standaardtekst terugzetten: veld bevat de standaardtekst weer, niets opgeslagen", await ev("document.getElementById('edIn').value==='Meld u zich bij de balie' && !LT.nl.go_to_desk"));
    await ev("document.getElementById('edOk').click(); true"); await sleep(400);
    check("Klaar sluit het paneel", await ev("!document.getElementById('edPop').classList.contains('open') && !document.getElementById('edIn').classList.contains('open')"));
    await ev(`if(!document.querySelector('.panel.open')) showPanel('${tileSh}'); true`); await sleep(500);
    check("na Klaar is het onderste vak weer zichtbaar en de tablet nog even groot", await ev("getComputedStyle(document.querySelector('.panel.open')).visibility==='visible'") && near(tab0, await ev(BOX), 1));
    // alles wat je typt wordt bewaard: Enter, Klaar, klik ernaast, ander scherm, ander taal-tab; alleen Esc zet terug
    await ev("pvGo('birthday'); true"); await sleep(700);
    const H2 = `${PVD}.querySelector('h2 [data-ed], [data-ed]')`;
    const hk = await ev(`${H2}.dataset.ed`);
    const clickAt = async (x, y) => { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }, S); await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }, S); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }, S); };
    const centre = async q => { const r = await ev(`(()=>{const f=document.getElementById('pv').getBoundingClientRect(), s=f.width/PV_W, e=${q}.getBoundingClientRect(); return [f.left+(e.left+e.width/2)*s, f.top+(e.top+e.height/2)*s]})()`); return r; };
    const qrHas = async t => { await sleep(1700); const d = await AK.config.decode(await ev("(current && current.text) || ''")); return !!d && JSON.stringify(d).includes(t); };
    const ways = [
      ["Enter", async () => { await ev("document.getElementById('edIn').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); true"); }],
      ["Klaar", async () => { await ev("document.getElementById('edOk').click(); true"); }],
      ["klik ernaast", async () => { await clickAt(1000, 20); }],
      ["ander scherm", async () => { await ev("pvGo('gender'); true"); await sleep(500); await ev("pvGo('birthday'); true"); }],
      ["ander taal-tab", async () => { await ev("selectTab('en'); true"); await sleep(300); await ev("selectTab('nl'); true"); }],
    ];
    let wi = 0;
    for (const [naam, sluit] of ways) {
      wi++; const txt = "Bewaard via " + naam.replace(/\W/g, "") + wi;
      const [cx, cy] = await centre(H2);
      await clickAt(cx, cy); await sleep(500);
      const opened = await ev("document.getElementById('edIn').classList.contains('open') && document.activeElement===document.getElementById('edIn')");
      check(`korte klik (mousePressed/Released) op de kop opent het veld met focus (${naam})`, opened);
      await type(txt);
      await sluit(); await sleep(500);
      const inPv = await ev(`${PVD}.querySelector('[data-ed="${hk}"]').textContent.includes(${JSON.stringify(txt)})`);
      check(`${naam}: typen wordt bewaard in het voorbeeld`, inPv && await ev(`LT.nl[${JSON.stringify(hk)}]===${JSON.stringify(txt)}`), await ev(`${PVD}.querySelector('[data-ed="${hk}"]').textContent`));
      check(`${naam}: ... en in de QR`, await qrHas(txt));
      check(`${naam}: veld is dicht`, await ev("!document.getElementById('edIn').classList.contains('open') && !document.getElementById('edPop').classList.contains('open')"));
    }
    await ev(`delete LT.nl[${JSON.stringify(hk)}]; update(); true`); await sleep(500);
    // selectiekader van het logo volgt het logo van het huidige scherm
    await ev("pvGo('start'); true"); await sleep(700);
    await ev("document.getElementById('style').value='premium'; document.getElementById('style').dispatchEvent(new Event('change',{bubbles:true})); true"); await sleep(900);   // het kader hoort bij een aangepaste stijl
    await ev("document.getElementById('layLogo').value=140; document.getElementById('layLogo').dispatchEvent(new Event('input',{bubbles:true})); true"); await sleep(900);
    await ev("lselSet('logo'); true"); await sleep(400);
    const frameInfo = async () => ev(`(()=>{const d=${PVD}, b=d.getElementById('ak-lsel'), r=b.getBoundingClientRect(), on=b.classList.contains('on'); const app=d.getElementById('app'); const imgs=[...app.querySelectorAll('img')].map(i=>{const q=i.getBoundingClientRect(); return [q.left,q.top,q.width,q.height]}); const lb=logoBox(d); return {on, lsel, box:[r.left,r.top,r.width,r.height], lb: lb&&[lb.left,lb.top,lb.right-lb.left,lb.bottom-lb.top], imgs, h:innerHeight, pvH:PV_H}})()`);
    const fi0 = await frameInfo();
    check("start: kader 'Logo 140%' valt om het logo (±4px)", fi0.on && fi0.lb && fi0.box.every((v, i) => Math.abs(v - fi0.lb[i]) <= 4) && fi0.box[2] > 150, JSON.stringify(fi0));
    // wisselen via pvFollow (focus op een instelling van een ander scherm): het kader mag niet op de oude plek blijven staan
    await ev("pvScreen='birthday'; renderPreview(); true"); await sleep(700);
    const fi1 = await frameInfo();
    check("Geboortedatum met logo geselecteerd: geen kader op de plek van het startscherm; of een kader dat om het logo van dat scherm valt (±4px)", !fi1.on || (fi1.lb && fi1.box.every((v, i) => Math.abs(v - fi1.lb[i]) <= 4)), JSON.stringify(fi1));
    await ev("pvGo('start'); true"); await sleep(700);
    await ev("lselSet('tile'); true"); await sleep(400);
    await ev("pvGo('gender'); true"); await sleep(700);
    const fi2 = await ev(`(()=>{const b=${PVD}.getElementById('ak-lsel'), r=b.getBoundingClientRect(), c=cardEl(${PVD}), q=c&&c.getBoundingClientRect(); return {on:b.classList.contains('on'), r:[r.left,r.top,r.width,r.height], c:q&&[q.left,q.top,q.width,q.height]}})()`);
    check("kaart-kader volgt de kaart van het huidige scherm (±4px)", !fi2.on || (fi2.c && fi2.r.every((v, i) => Math.abs(v - fi2.c[i]) <= 4)), JSON.stringify(fi2));
    await ev("lselSet(null); pvGo('start'); true"); await sleep(400);
    // leesbaarheid van het invoerveld: tekst en achtergrond hebben voldoende contrast (≥ 4,5), ook op de gekleurde QR-tegel
    const contrast = async sel => { await ev(`${PVD}.querySelector(${JSON.stringify(sel)}).click(); true`); await sleep(600); return ev(`(()=>{const c=getComputedStyle(document.getElementById('edIn')); const p=v=>/rgba?\\(([^)]+)\\)/.exec(v)[1].split(',').map(Number).slice(0,3); const L=a=>{const f=v=>{v/=255; return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)}; return .2126*f(a[0])+.7152*f(a[1])+.0722*f(a[2])}; const x=L(p(c.webkitTextFillColor)), y=L(p(c.backgroundColor)); return {ratio:(Math.max(x,y)+.05)/(Math.min(x,y)+.05), ink:c.webkitTextFillColor, bg:c.backgroundColor, a:+(/rgba\\(.*,\\s*([\\d.]+)\\)/.exec(c.backgroundColor)||[0,1])[1]}})()`); };
    await ev("pvGo('start'); true"); await sleep(600);
    const cq = await contrast('[data-test-id="button-qr"] [data-ed]');
    check("invoerveld op de paarse QR-tegel: contrast tekst/achtergrond ≥ 4,5, achtergrond niet wit-op-wit", cq.ratio >= 4.5, JSON.stringify(cq));
    await shot("tekst-op-qr-tegel.png");
    await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); true"); await sleep(300);
    const cw = await contrast('[data-ed=welcome]');
    check("invoerveld op een witte kaart: contrast ≥ 4,5", cw.ratio >= 4.5, JSON.stringify(cw));
    await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); true"); await sleep(300);
    // naamvelden met keuze uit de aanmeldsite / weglaten / eigen tekst
    await ev("pvGo('start'); true"); await sleep(700);
    await ev(`${PVD}.querySelector('[data-ed=name]').click(); true`); await sleep(600);
    check("naam: paneel toont de keuze Uit de aanmeldsite / Weglaten / Eigen tekst", await ev("!document.getElementById('edMode').hidden && document.getElementById('edMode').options.length===3"));
    await shot("tekst-optiepaneel.png");
    await ev("document.getElementById('edOk').click(); setPvMode(false); true"); await sleep(400);
    // voorbeeld-opties volgen de aanmeldsite (QR aan op de site → vinkje QR aan, hint), met de hand wijzigen kan
    check("QR-vinkje volgt de site (aan); 'volgt de aanmeldsite' alleen in de tooltip, geen i-tje of zichtbare tekst", await ev("(()=>{const l=document.getElementById('pvQr').closest('label'); return document.getElementById('pvQr').checked && /Volgt nu de aanmeldsite/.test(l.title) && !/volgt/i.test(l.textContent) && !l.querySelector('.info')})()"));
    await ev("document.getElementById('pvQr').click(); true"); await sleep(200);
    check("met de hand uitzetten kan; oranje waarschuwing met nieuwe tooltip (verborgen op de tablet)", await ev("!document.getElementById('pvQr').checked && !/Volgt nu/.test(document.getElementById('pvQr').closest('label').title) && document.getElementById('pvQr').closest('label').classList.contains('differs') && document.getElementById('pvQr').closest('label').title==='Verborgen op de tablet. Op de aanmeldsite staat QR-aanmelden aan.' && !/Alleen het voorbeeld/.test(document.getElementById('pvQr').closest('label').title)"));
    check("QR uit: hideSite = qr zit in de gedecodeerde QR", await (async () => { await sleep(1500); const d = await AK.config.decode(await ev("(current && current.text) || ''")); return d && JSON.stringify(d.hideSite) === '["qr"]'; })());
    await shot("qr-vinkje-wijkt-af.png");
    await ev("document.getElementById('pvQr').click(); true"); await sleep(200);
    check("terugzetten: waarschuwing weg", await ev("!document.getElementById('pvQr').closest('label').classList.contains('differs')"));
    check("QR weer aan: hideSite leeg", await (async () => { await sleep(1500); const d = await AK.config.decode(await ev("(current && current.text) || ''")); return d && Array.isArray(d.hideSite) && d.hideSite.length === 0; })());
    check("QR-chip: tooltip zegt niet meer dat het alleen het voorbeeld is", await ev("(()=>{const l=document.getElementById('pvQr').closest('label'); return !/Alleen voor het voorbeeld/.test(l.dataset.tip) && /verborgen op de tablet/i.test(l.dataset.tip)})()"));
    check("kopje 'Zoals in de aanmeldsite' zonder i-tje, uitleg in de tooltip", await ev("(()=>{const l=document.getElementById('doneLbl'); return !l.querySelector('.info') && /gaat mee in de QR-code/.test(l.title) && !/niet mee/.test(l.title)})()"));
    check("Aangemeld-vinkjes volgen de site (alle vier aan, geen waarschuwing)", await ev("['pvApT','pvApW','pvApR','pvContact'].every(id=>{const c=document.getElementById(id); return c.checked && !c.closest('label').classList.contains('differs')})"));
    await ev("document.querySelector('[data-tab=done]').click(); document.getElementById('pvApR').click(); true"); await sleep(300);
    check("Kamer uitzetten: oranje waarschuwing 'Op de aanmeldsite staat de kamer aan'", await ev("(()=>{const l=document.getElementById('pvApR').closest('label'); return l.classList.contains('differs') && /Verborgen op de tablet\\. Op de aanmeldsite staat de kamer aan\\./.test(l.title)})()"));
    check("Kamer uit: hideSite = room in de gedecodeerde QR", await (async () => { await sleep(1500); const d = await AK.config.decode(await ev("(current && current.text) || ''")); return d && JSON.stringify(d.hideSite) === '["room"]'; })());
    await shot("aangemeld-vinkje-wijkt-af.png");
    await ev("document.getElementById('pvApR').click(); true"); await sleep(300);
    // Staat de kamer op de aanmeldsite uit: vinkje grijs (disabled) en niet aan te zetten; niet in hideSite
    await ev("(()=>{window.__room=false; document.getElementById('siteRead').click(); return true})()"); await sleep(1500);
    check("site zonder kamer: vinkje Kamer uit en disabled, tooltip 'Staat uit op de aanmeldsite; zet het daar aan.', niet oranje", await ev("(()=>{const i=document.getElementById('pvApR'), l=i.closest('label'); return i.disabled && !i.checked && l.title==='Staat uit op de aanmeldsite; zet het daar aan.' && !l.classList.contains('differs')})()"));
    await ev("document.getElementById('pvApR').click(); true"); await sleep(200);
    check("grijs vinkje is niet aan te zetten", await ev("!document.getElementById('pvApR').checked"));
    check("grijs vinkje telt niet mee in hideSite", await (async () => { await sleep(1500); const d = await AK.config.decode(await ev("(current && current.text) || ''")); return d && Array.isArray(d.hideSite) && !d.hideSite.includes("room"); })());
    await shot("aangemeld-vinkje-grijs.png");
    await ev("(()=>{window.__room=true; document.getElementById('siteRead').click(); return true})()"); await sleep(1500);
    check("site met kamer weer aan: vinkje weer bedienbaar en aan", await ev("(()=>{const i=document.getElementById('pvApR'); return !i.disabled && i.checked})()"));
    await ev("document.querySelector('[data-tab=start]').click(); true"); await sleep(300);
    await ev("document.getElementById('pvQr').click(); true"); await sleep(200);
    check("uitgeklapt blok: knop 'Wijzigen op de aanmeldsite' en de regel over terugkomen", await ev("!!document.getElementById('siteChange') && /Na Opslaan: kom hier terug/.test(document.getElementById('extDetail').textContent) && /Patiëntgegevens in beeld/.test(document.getElementById('extDetail').textContent) && /Accentkleur/.test(document.getElementById('extDetail').textContent)"));
    await ev("document.getElementById('siteChange').click(); true"); await sleep(600);
    check("'Wijzigen op de aanmeldsite' stuurt openSiteSettings", await ev("window.__calls.filter(c=>c==='openSiteSettings').length>=2"));
    // direct toepassen met token: geen PIN-vraag/menu, bevestiging met wijzigingen en 'Ongedaan maken'
    await ev("document.getElementById('extApply').click(); true"); await sleep(1000);
    check("toepassen met token: bevestiging met wijzigingen en Ongedaan maken", await ev("!document.getElementById('extDone').hidden && /Gewijzigd: naam, stijl/.test(document.getElementById('extDone').textContent) && /orientation/.test(document.getElementById('extDone').textContent) && !document.getElementById('extUndo').hidden && /Toegepast in deze browser/.test(document.getElementById('extStatus').textContent)"), await ev("document.getElementById('extStatus').textContent"));
    await shot("generator-toegepast.png");
    await ev("document.getElementById('extUndo').click(); true"); await sleep(800);
    check("Ongedaan maken: stuurt undoConfig, bevestiging weg", await ev("window.__calls.includes('undoConfig') && document.getElementById('extDone').hidden && /Ongedaan gemaakt/.test(document.getElementById('extStatus').textContent)"));
    // automatisch herlezen bij terugkeren in het tabblad (hooguit eens per 5 s); wijziging wordt gemeld
    // knop staand: eerst tonen (met schermmaat), daarna sluiten
    await ev("if(!document.getElementById('extDetail').hidden) document.getElementById('extBar').click(); true"); await sleep(300);
    await shot("generator-zijbalk-voorbeeld-1920x1080.png");
    await ev("document.getElementById('pvPortrait').click(); true"); await sleep(500);
    check("knop stuurt showPortrait met token en schermmaat", await ev("window.__calls.includes('showPortrait') && !!window.__avail && window.__avail.h > 0 && window.__avail.w > 0"), await ev("JSON.stringify(window.__avail)"));
    check("na tonen staat er 'Voorbeeld sluiten' en de knop is actief", await ev("document.getElementById('pvPortrait').getAttribute('aria-pressed')==='true' && /Voorbeeld sluiten/.test(document.getElementById('pvPortraitTxt').textContent)"));
    await ev("window.__orients=[]; document.querySelector('#pvOrient [data-o=portrait]').click(); true"); await sleep(400);
    await ev("document.querySelector('#pvOrient [data-o=landscape]').click(); true"); await sleep(400);
    check("open voorbeeldvenster volgt staand/liggend", await ev("window.__orients.join()==='portrait:resize,landscape:resize'"), await ev("window.__orients.join()"));
    await ev("document.getElementById('pvPortrait').click(); true"); await sleep(500);
    check("tweede klik stuurt endPortrait", await ev("window.__calls.includes('endPortrait') && document.getElementById('pvPortraitTxt').textContent==='Voorbeeld'"));
    await ev("document.getElementById('siteRead').click(); true"); await sleep(800);   // verse uitlezing: het 5-secondenvenster begint nu
    const calls0 = await ev("window.__calls.filter(c=>c==='getSiteSettings').length");
    await ev("window.__color='#112233'; document.dispatchEvent(new Event('visibilitychange')); true"); await sleep(600);
    check("binnen 5 s geen tweede uitleesverzoek", (await ev("window.__calls.filter(c=>c==='getSiteSettings').length")) === calls0);
    await sleep(5000);
    await ev("document.dispatchEvent(new Event('visibilitychange')); true"); await sleep(800);
    const st1 = await ev("document.getElementById('extStat').textContent");
    check("terug in het tabblad: opnieuw uitgelezen, 'Bijgewerkt om' met wat er wijzigde", /Bijgewerkt \d\d:\d\d/.test(st1) && /gewijzigd: .*kleur/.test(st1), st1);
    for (const [err, knop] of [["inlogpagina", "Naar de aanmeldsite"], ["geen-tab", "Aanmeldsite openen"], ["geen-licentie", "Naar de aanmeldsite"]]) {
      await ev(`window.__err='${err}'; document.getElementById('siteRead').click(); true`); await sleep(700);
      check("melding " + err + ": duidelijke tekst en knop '" + knop + "'", await ev(`(()=>{const g=document.getElementById('siteGo'); return !g.hidden && g.textContent==='${knop}' && document.getElementById('extStat').className==='err'})()`), await ev("document.getElementById('extStat').textContent"));
    }
    await shot("generator-melding-geen-licentie.png");
    await ev("document.getElementById('siteGo').click(); true"); await sleep(500);
    check("knop stuurt showSite", await ev("window.__calls.includes('showSite')"));
  } catch (e) { fails++; console.log("FOUT onverwacht: " + (e && e.stack || e)); }
  finally {
    if (reuse) { try { await send("Target.closeTarget", { targetId: GENTARGET }); } catch (_) { /* */ } } else try { await send("Browser.close"); } catch (_) { proc.kill(); }
    srv.close();
    console.log(fails ? "\n" + fails + " fout" : "\nalles goed"); process.exit(fails ? 1 : 0);
  }
})();
