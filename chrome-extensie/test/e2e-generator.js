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
const PORT = Number(process.env.CDP_PORT) || 9335, GENPORT = 8101, GEN = `http://localhost:${GENPORT}/index.html`;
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
    check("Windows-keuze: QR naar de Web Store, knop Extensie installeren, drie stappen; keuze onthouden", await ev("!document.getElementById('winHalf').hidden && document.getElementById('apkHalf').hidden && /chromewebstore\\.google\\.com\\/detail\\/aanmeldkiosk\\/jaifgeppkfmefpojffmgnkamobaebkbj/.test(document.getElementById('winMain').href) && document.getElementById('winMain').target==='_blank' && document.querySelectorAll('#winSteps li').length===3 && localStorage.getItem('akQrGenerator.apkTab')==='windows' && document.getElementById('extQr').width>0"));
    await shot("apk-windows.png");
    await ev("document.querySelector('#apkTabs [data-t=android]').click(); document.body.click(); true");
    check("QR-paneel gewone weergave: geen Extensie-id, Inhoud bekijken of aantal tekens", await ev("['extId','preview','cnt'].every(i => document.getElementById(i).offsetParent === null)"));
    await send("Page.navigate", { url: GEN + "?dev=1" }, S); await sleep(3000);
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
    check("zonder extensie: Android-paneel dicht", await ev("!document.getElementById('popApk').classList.contains('open')"));
    await shot("generator-zonder-extensie.png");

    // #ak= (Openen in generator vanuit de extensie)
    const ak1 = await AK.config.encode({ v: 1, name: "Uit extensie", url: URL_ });
    await send("Page.navigate", { url: GEN + "#ak=" + encodeURIComponent(ak1) }, S); await sleep(300);
    await send("Page.reload", {}, S); await sleep(3000);
    check("#ak= wordt ingelezen (naam in het formulier)", await waitFor(async () => (await ev("document.getElementById('name').value")) === "Uit extensie", 8000), await ev("document.getElementById('name').value"));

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
        if (msg.t==='ping') r={ok:true,version:'1.3.0',id,hasPin:true};
        else if (msg.t==='checkPin') { if (msg.pin==='1234') r={ok:true,token:TOK}; else { fails++; r={ok:false,wrong:true,attemptsLeft:5-fails}; } }
        else if (msg.t==='showSite') r={ok:true};
        else if (msg.t==='getPinHash') r = msg.token===TOK ? {ok:true,hash:'${PH}'} : {ok:false,needPin:true};
        else if (msg.t==='applyConfig') r = msg.token===TOK ? {ok:true,applied:true,changes:['name','style'],ignored:[{key:'orientation'}],canUndo:true} : {ok:true,pending:true};
        else if (msg.t==='undoConfig') r = msg.token===TOK ? {ok:true,undone:true} : {ok:false,needPin:true};
        else if (msg.t==='getSiteSettings' && window.__err) r={ok:false,error:window.__err};
        else if (msg.t==='getSiteSettings') r = msg.token===TOK ? {ok:true,location:{id:800000,name:'Kwadijk'},administration:'Praktijk X',licence:'Licentie Y',user:window.__user===undefined?'jan@praktijk.nl':window.__user,
          settings:{color:window.__color||'#4400FF',logo:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',before:120,after:120,widCheck:true,useQrCode:window.__qr!==false,showAppointmentTime:true,showDoctorName:true,showRoomName:true,showContactInfo:true,secondsOnScreen:25},
          welcome:{locationName:'Kwadijk',message:'Welkom in Kwadijk'}} : {ok:false,needPin:true,error:'PIN nodig'};
        else if (msg.t==='openSiteSettings') r = msg.token===TOK ? {ok:true} : {ok:false,needPin:true};
        else r={ok:false,error:'onbekend'};
        setTimeout(()=>cb(r),5); };
    })()`;
    await send("Page.addScriptToEvaluateOnNewDocument", { source: STUB }, S);
    await send("Page.navigate", { url: GEN }, S); await sleep(3500);
    // eerste start: #tok=<token> van de extensie → geen PIN-vraag, siteinstellingen meteen gelezen, token uit de url
    await ev("sessionStorage.clear(); true");
    await send("Page.navigate", { url: GEN + "#tok=" + "a".repeat(32) }, S); await sleep(300);
    await send("Page.reload", {}, S); await sleep(3500);
    check("#tok= (eerste start): geen PIN-scherm, siteinstellingen meteen uitgelezen, token uit de url", await ev("document.getElementById('pinGate').hidden && !/tok=/.test(location.href) && /Kwadijk/.test(document.getElementById('extDetail').textContent)"), await ev("location.href"));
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
    check("bladwijzerknop: via extensie, niet sleepbaar", await ev("document.getElementById('openSettings').classList.contains('viaExt') && !document.getElementById('openSettings').draggable"));
    await ev("document.getElementById('openSettings').click(); true"); await sleep(800);
    check("klik op Instellingen aanmeldsite → bericht openSiteSettings met token", await ev("window.__calls.includes('openSiteSettings')") && /geopend/.test(await ev("document.getElementById('bmHelp').textContent")), await ev("document.getElementById('bmHelp').textContent"));
    // eigen logo: niet overschrijven, wel aanbieden
    await ev("setUserLogo('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='); document.getElementById('siteRead').click(); true"); await sleep(800);
    check("eigen logo blijft; knop 'Logo van de aanmeldsite gebruiken' aangeboden", !(await ev("document.getElementById('logoUseSite').hidden")));
    await ev("document.getElementById('logoUseSite').click(); true"); await sleep(300);
    check("knop zet het logo van de site", await ev("userLogo.endsWith('KmMIQAAAABJRU5ErkJggg==')") && await ev("document.getElementById('logoUseSite').hidden"));
    // Microsoft-account: leeg veld wordt ingevuld met de gebruikersnaam van de site; eigen invoer wordt niet overschreven
    check("Microsoft-account leeg → ingevuld met de naam van de aanmeldsite, label 'van de aanmeldsite', geen knop", await ev("document.getElementById('loginUser').value==='jan@praktijk.nl' && !document.getElementById('userFollow').hidden && document.getElementById('userUse').hidden"), await ev("JSON.stringify([document.getElementById('userFollow').hidden,document.getElementById('userUse').hidden,siteUser])"));
    check("uitleeskaart toont 'Ingelogd als' de naam", await ev("/Ingelogd als jan@praktijk\\.nl/.test(document.getElementById('extDetail').textContent)"));
    check("naam zit in de QR (loginUser)", await (async () => { await sleep(1500); const d = await AK.config.decode(await ev("(current && current.text) || ''")); return d && d.loginUser === 'jan@praktijk.nl'; })());
    await ev("showPanel('koppeling'); document.getElementById('loginUser').scrollIntoView({block:'center'}); true"); await sleep(500);
    await shot("generator-microsoft-account-van-site.png");
    await ev("(()=>{const n=document.getElementById('loginUser'); n.value='eigen@praktijk.nl'; n.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('siteRead').click(); return true})()"); await sleep(900);
    check("eigen invoer niet overschreven; knop 'Gebruik jan@praktijk.nl'; label weg", await ev("document.getElementById('loginUser').value==='eigen@praktijk.nl' && document.getElementById('userFollow').hidden && !document.getElementById('userUse').hidden && document.getElementById('userUse').textContent==='Gebruik jan@praktijk.nl'"));
    await shot("generator-microsoft-account-eigen.png");
    await ev("document.getElementById('userUse').click(); true"); await sleep(300);
    check("knop zet de naam van de site; label terug, knop weg", await ev("document.getElementById('loginUser').value==='jan@praktijk.nl' && !document.getElementById('userFollow').hidden && document.getElementById('userUse').hidden"));
    await ev("(()=>{window.__user=''; const n=document.getElementById('loginUser'); n.value='eigen@praktijk.nl'; n.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('siteRead').click(); return true})()"); await sleep(900);
    check("site zonder naam: niets overschreven, geen knop", await ev("document.getElementById('loginUser').value==='eigen@praktijk.nl' && document.getElementById('userUse').hidden && document.getElementById('userFollow').hidden"));
    await ev("(()=>{window.__user='jan@praktijk.nl'; const n=document.getElementById('loginUser'); n.value=''; n.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('siteRead').click(); return true})()"); await sleep(900);
    await shot("generator-siteinstellingen.png");
    check("voorbeeld na uitlezen met QR aan: QR-tegel op het startscherm en tab QR-code niet grijs", await ev("(()=>{const d=document.getElementById('pv')||document; const f=document.querySelector('iframe'); const doc=f&&f.contentDocument||document; return !!doc.querySelector('[data-test-id=button-qr]') && !document.querySelector('.tabs button[data-tab=qr]').classList.contains('off')})()"));
    check("voorbeeld-kop toont administratie en gekozen locatie van de site", await ev("(()=>{const f=document.querySelector('iframe'); const t=(f&&f.contentDocument||document).body.innerText; return /Praktijk X/.test(t) && /Kwadijk/.test(t) && !/Praktijk Voorbeeld/.test(t)})()"));
    check("uitleeskaart: kop met locatie, citaat, chips, tags, twee knoppen; past in de breedte", await ev("(()=>{const e=document.getElementById('extDetail'); return !!e.querySelector('.sc-head b') && /Kwadijk/.test(e.querySelector('.sc-head b').textContent) && !!e.querySelector('.sc-quote') && e.querySelectorAll('.chip').length===5 && e.querySelectorAll('.tag').length===4 && e.scrollWidth<=e.clientWidth+1 && !!document.getElementById('siteRead') && !!document.getElementById('siteChange')})()"));
    // PIN van deze browser (hash) gaat mee in de QR; "Andere PIN" om een andere te kiezen
    await sleep(1200);
    const decPin = async () => { const t = await ev("(current && current.text) || ''"); const d = await AK.config.decode(t); return d && d.pin; };
    check("Beheer-PIN: 'Zelfde PIN als deze computer', veld verborgen, QR bevat de hash van de extensie", await ev("!document.getElementById('pinSame').hidden && !document.getElementById('pinSameTxt').hidden && document.getElementById('pin').hidden") && (await decPin()) === PH, String(await decPin()).slice(0, 30));
    await ev("showPanel('koppeling'); document.getElementById('pinSection').scrollIntoView({block:'center'}); true"); await sleep(600);
    await shot("beheer-pin-zelfde.png");
    await ev("document.getElementById('pinOther').click(); true"); await sleep(300);
    await ev("(()=>{const n=document.getElementById('pin'); n.value='5678'; n.dispatchEvent(new Event('input',{bubbles:true})); return true})()"); await sleep(1800);
    const p2 = await decPin();
    check("Andere PIN: eigen 4 cijfers in de QR (niet die van de extensie)", p2 && p2 !== PH && await AK.pin.verify('5678', p2));
    await ev("document.getElementById('pinOther').click(); true"); await sleep(1500);
    check("terug naar 'Zelfde PIN': hash van de extensie weer in de QR", (await decPin()) === PH && await ev("document.getElementById('pin').value===''"));
    check("voorbeeld gebruikt de accentkleur van de site (--brand-500 = #4400FF)", (await ev("getComputedStyle(document.getElementById('pv').contentDocument.documentElement).getPropertyValue('--brand-500').trim().toLowerCase()")) === "#4400ff");
    // Tekst typen waar hij staat: het invoerveld valt over de tekst in het voorbeeld, klein werkbalkje, Enter = klaar, Esc = terug
    await ev("setPvMode(true); true"); await sleep(500);
    await ev("document.getElementById('pv').contentDocument.querySelector('[data-ed=welcome]').click(); true"); await sleep(600);
    const geo = await ev(`(()=>{const f=document.getElementById('pv').getBoundingClientRect(), s=f.width/PV_W, e=document.getElementById('pv').contentDocument.querySelector('[data-ed=welcome]').getBoundingClientRect(), o=document.getElementById('edIn').getBoundingClientRect(), p=document.getElementById('edPop').getBoundingClientRect(); const cs=getComputedStyle(document.getElementById('edIn')), ec=document.getElementById('pv').contentWindow.getComputedStyle(document.getElementById('pv').contentDocument.querySelector('[data-ed=welcome]')); return {open: document.getElementById('edIn').classList.contains('open'), dx: Math.abs((o.left+o.width/2)-(f.left+(e.left+e.right)/2*s)), dy: Math.abs((o.top+o.height/2)-(f.top+(e.top+e.bottom)/2*s)), fs: parseFloat(cs.fontSize), efs: parseFloat(ec.fontSize)*s, popH: p.height, pop: p.width, ph: document.getElementById('edIn').placeholder}})()`);
    check("klik op een tekst: invoerveld valt over de tekst (zelfde plek en lettergrootte)", geo.open && geo.dx < 12 && geo.dy < 12 && Math.abs(geo.fs - geo.efs) < 1.5, JSON.stringify(geo));
    check("werkbalkje klein (geen groot venster) en lege tekst toont de standaardtekst als placeholder", geo.popH < 150 && /Welkom/.test(geo.ph), JSON.stringify(geo));
    await shot("tekst-inline.png");
    await ev("(()=>{const n=document.getElementById('edIn'); n.value='Welkom bij onze balie'; n.dispatchEvent(new Event('input',{bubbles:true})); return true})()"); await sleep(500);
    check("typen: tekst staat meteen in het voorbeeld (LT) ", await ev("LT.nl.welcome==='Welkom bij onze balie' && /Welkom bij onze balie/.test(document.getElementById('pv').contentDocument.body.innerText)"));
    await ev("document.getElementById('edIn').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); true"); await sleep(300);
    check("Enter = klaar (veld dicht, tekst blijft)", await ev("!document.getElementById('edIn').classList.contains('open') && LT.nl.welcome==='Welkom bij onze balie'"));
    await ev("document.getElementById('pv').contentDocument.querySelector('[data-ed=welcome]').click(); true"); await sleep(500);
    await ev("(()=>{const n=document.getElementById('edIn'); n.value='Tijdelijk'; n.dispatchEvent(new Event('input',{bubbles:true})); return true})()"); await sleep(300);
    await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); true"); await sleep(400);
    check("Esc = terug (vorige tekst hersteld)", await ev("LT.nl.welcome==='Welkom bij onze balie' && !document.getElementById('edIn').classList.contains('open')"));
    await ev("LT.nl.welcome=''; delete LT.nl.welcome; update(); setPvMode(false); true"); await sleep(400);
    // voorbeeld-opties volgen de aanmeldsite (QR aan op de site → vinkje QR aan, hint), met de hand wijzigen kan
    check("QR-vinkje volgt de site (aan) met hint 'volgt de aanmeldsite'", await ev("document.getElementById('pvQr').checked && /volgt de aanmeldsite/.test(document.getElementById('pvQr').closest('label').textContent)"));
    await ev("document.getElementById('pvQr').click(); true"); await sleep(200);
    check("met de hand uitzetten kan; hint weg", await ev("!document.getElementById('pvQr').checked && !document.getElementById('pvQr').closest('label').querySelector('.follow')"));
    check("uitgeklapt blok: knop 'Wijzigen op de aanmeldsite' en de regel over terugkomen", await ev("!!document.getElementById('siteChange') && /Na Opslaan op de aanmeldsite/.test(document.getElementById('extDetail').textContent) && /Patiëntgegevens in beeld/.test(document.getElementById('extDetail').textContent) && /Accentkleur/.test(document.getElementById('extDetail').textContent)"));
    await ev("document.getElementById('siteChange').click(); true"); await sleep(600);
    check("'Wijzigen op de aanmeldsite' stuurt openSiteSettings", await ev("window.__calls.filter(c=>c==='openSiteSettings').length>=2"));
    // direct toepassen met token: geen PIN-vraag/menu, bevestiging met wijzigingen en 'Ongedaan maken'
    await ev("document.getElementById('extApply').click(); true"); await sleep(1000);
    check("toepassen met token: bevestiging met wijzigingen en Ongedaan maken", await ev("!document.getElementById('extDone').hidden && /Gewijzigd: naam, stijl/.test(document.getElementById('extDone').textContent) && /orientation/.test(document.getElementById('extDone').textContent) && !document.getElementById('extUndo').hidden && /Toegepast in deze browser/.test(document.getElementById('extStatus').textContent)"), await ev("document.getElementById('extStatus').textContent"));
    await shot("generator-toegepast.png");
    await ev("document.getElementById('extUndo').click(); true"); await sleep(800);
    check("Ongedaan maken: stuurt undoConfig, bevestiging weg", await ev("window.__calls.includes('undoConfig') && document.getElementById('extDone').hidden && /Ongedaan gemaakt/.test(document.getElementById('extStatus').textContent)"));
    // automatisch herlezen bij terugkeren in het tabblad (hooguit eens per 5 s); wijziging wordt gemeld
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
