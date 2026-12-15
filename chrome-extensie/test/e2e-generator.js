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
const PORT = 9335, GENPORT = 8101, GEN = `http://localhost:${GENPORT}/index.html`;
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
let ws, seq = 0; const pending = new Map();
const send = (method, params = {}, sessionId) => { const id = ++seq; ws.send(JSON.stringify({ id, method, params, sessionId })); return new Promise((res, rej) => pending.set(id, { res, rej, method })); };
(async () => {
  const srv = await serve();
  const proc = spawn(CHROME, [`--user-data-dir=${PROF}`, `--remote-debugging-port=${PORT}`, "--no-first-run", "--no-default-browser-check", "--window-size=1920,1080", "about:blank"], { stdio: "ignore" });
  try {
    let wsUrl; for (let i = 0; i < 50 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch (_) { await sleep(200); } }
    ws = new WebSocket(wsUrl); await new Promise(r => ws.onopen = r);
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(p.method + ": " + m.error.message)) : p.res(m.result); } };
    const { targetId } = await send("Target.createTarget", { url: GEN });
    const { sessionId: S } = await send("Target.attachToTarget", { targetId, flatten: true });
    await send("Runtime.enable", {}, S); await send("Page.enable", {}, S);
    await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false }, S);
    const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, S); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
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

    // knop zonder extensie: duidelijke melding
    await ev("document.getElementById('extApply').click(); true");
    const msg = await waitFor(async () => { const t = await ev("document.getElementById('extStatus').textContent"); return t && !/Even verbinden/.test(t) ? t : false; }, 8000);
    check("‘Toepassen in deze browser’ zonder extensie: duidelijke melding", /extensie/i.test(msg || ""), msg);
    await shot("generator-zonder-extensie.png");

    // #ak= (Openen in generator vanuit de extensie)
    const ak1 = await AK.config.encode({ v: 1, name: "Uit extensie", url: URL_ });
    await send("Page.navigate", { url: GEN + "#ak=" + encodeURIComponent(ak1) }, S); await sleep(300);
    await send("Page.reload", {}, S); await sleep(3000);
    check("#ak= wordt ingelezen (naam in het formulier)", await waitFor(async () => (await ev("document.getElementById('name').value")) === "Uit extensie", 8000), await ev("document.getElementById('name').value"));
  } catch (e) { fails++; console.log("FOUT onverwacht: " + (e && e.stack || e)); }
  finally {
    try { await send("Browser.close"); } catch (_) { proc.kill(); }
    srv.close();
    console.log(fails ? "\n" + fails + " fout" : "\nalles goed"); process.exit(fails ? 1 : 0);
  }
})();
