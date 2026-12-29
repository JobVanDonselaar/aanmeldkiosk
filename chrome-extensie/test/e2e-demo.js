"use strict";
/*
 * Demomodus van de generator (?demo): Chromium zonder en met de echte uitgepakte extensie, op 1920×900 en op een
 * telefoon (390×844, echte tikken). Controleert ook dat de gewone generator (zonder ?demo) gelijk blijft.
 * De aanmeldsite is onbereikbaar gemaakt (host-resolver-rules); elk verzoek ernaartoe telt als fout.
 *
 * Vooraf:   chrome-extensie\bouw.ps1 -ZonderZip
 * Draaien:  node chrome-extensie/test/e2e-demo.js        (SHOTS=<map> voor de schermafbeeldingen)
 */
const { spawn } = require("child_process");
const path = require("path"), fs = require("fs"), http = require("http"), os = require("os");
const EXT = path.join(__dirname, ".."), DOCS = path.join(EXT, "..", "docs", "qr");
const CHROME = process.env.CHROME || (process.env.LOCALAPPDATA + "\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe");
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), "ak-e2e-shots");
const PORT = Number(process.env.CDP_PORT) || 9336, GENPORT = Number(process.env.GENPORT) || 8102, GEN = `http://localhost:${GENPORT}/index.html`;
const jsQR = require(path.join(DOCS, "jsQR.js")), AK = require("../lib/config.js");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, x) => { if (!ok) fails++; console.log((ok ? "OK   " : "FOUT ") + n + (x !== undefined ? "  (" + String(x).slice(0, 220) + ")" : "")); };
fs.mkdirSync(SHOTS, { recursive: true });

function serve() {
  const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json" };
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p === "/") p = "/index.html";
    const f = path.normalize(path.join(DOCS, p));
    if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(GENPORT, "127.0.0.1", () => r(srv)));
}

async function run(withExt) {
  const L = withExt ? "met extensie" : "zonder extensie", tag = withExt ? "met-ext" : "zonder-ext";
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "ak-e2e-demo-"));
  const proc = spawn(CHROME, [`--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, ...(withExt ? [`--load-extension=${EXT}`, `--disable-extensions-except=${EXT}`] : []),
    "--host-resolver-rules=MAP aanmeldfunctie.exquise.nl 127.0.0.1:9", "--headless=new", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
  const closed = new Promise(r => proc.on("exit", r));
  let seq = 0, ws, S; const pending = new Map(), reqs = [], errors = [];
  const send = (method, params = {}, sessionId = S) => { const id = ++seq; ws.send(JSON.stringify({ id, method, params, sessionId })); return new Promise((res, rej) => { pending.set(id, { res, rej, method }); setTimeout(() => { if (pending.delete(id)) rej(new Error("time-out: " + method)); }, 15000).unref(); }); };
  try {
    let url; for (let i = 0; i < 50 && !url; i++) { try { url = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch (_) { await sleep(200); } }
    ws = new WebSocket(url); await new Promise(r => ws.onopen = r);
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); return m.error ? p.rej(new Error(p.method + ": " + m.error.message)) : p.res(m.result); }
      if (m.method === "Network.requestWillBeSent") reqs.push(m.params.request.url);
      if (m.method === "Runtime.exceptionThrown") errors.push(JSON.stringify(m.params.exceptionDetails).slice(0, 300));
    };
    if (withExt) await sleep(2500);
    const { targetId } = await send("Target.createTarget", { url: "about:blank" }, undefined);
    S = (await send("Target.attachToTarget", { targetId, flatten: true }, undefined)).sessionId;
    for (const d of ["Runtime", "Page", "Network"]) await send(d + ".enable");
    // Telt elk bericht aan de extensie, zonder iets te veranderen.
    await send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__msgs=[]; if (window.chrome && chrome.runtime && chrome.runtime.sendMessage) { const o = chrome.runtime.sendMessage.bind(chrome.runtime); chrome.runtime.sendMessage = (...a) => { window.__msgs.push(a[1] && a[1].t); return o(...a); }; }" });
    const ev = async x => { const r = await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
    const size = (w, h, mobile) => Promise.all([send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile }), send("Emulation.setTouchEmulationEnabled", { enabled: mobile })]);
    const go = async u => { await send("Page.navigate", { url: "about:blank" }); reqs.length = 0; await send("Page.navigate", { url: u }); await sleep(2500); };
    const shot = async n => { await send("Page.bringToFront"); const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, `demo-${n}-${tag}.png`), Buffer.from(r.data, "base64")); };
    const screen = () => ev("pvScreen"), shown = sel => ev(`(e => !!e && e.checkVisibility())(document.querySelector(${JSON.stringify(sel)}))`);
    /** Echte klik of tik op het midden van een onderdeel in het tabletvoorbeeld. */
    const tap = async (sel, mobile) => {
      await send("Page.bringToFront");   // de extensie opent zelf ook tabbladen; een achtergrondtab krijgt geen tikken
      const p = await ev(`(() => { const f = document.getElementById("pv"); f.scrollIntoView({ block: "center" }); const e = f.contentDocument.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth; return { x: r.left + (e.left + e.width / 2) * k, y: r.top + (e.top + e.height / 2) * k }; })()`);
      if (mobile) { await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p] }); await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); }
      else for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...p, button: "left", clickCount: 1 });
      await sleep(350);
    };

    // Bezoeker heeft al eigen instellingen: gewone generator, met een extensie die geen PIN heeft.
    const OWN = { "akQrGenerator.v1": JSON.stringify({ v: 1, name: "Mijn balie", style: "modern", _rot: 1 }), "akQrGenerator.pv": '{"orient":"portrait"}', "akQrGenerator.apkTab": "windows" };
    const store = () => ev("JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]))");
    await size(1920, 900, false);
    await go(GEN);
    if (withExt) for (let i = 0; i < 40 && !(await ev("extState.ok")); i++) await sleep(250);   // koude start van de service worker
    check(`${L}, gewoon: geen demotekst, extensieblok zichtbaar, kale standaard`, !(await shown("#demoNote")) && await shown("#extCard") && await ev("document.getElementById('style').value === 'uit' && !userLogo && openPanel === 'algemeen'"));
    check(`${L}, gewoon: extensie ${withExt ? "actief" : "niet gevonden, installatieblok en link staan er"}`, withExt ? await ev("extState.ok") : await shown("#extInstall") && await shown("#noExt"));
    check(`${L}, gewoon: klik op een knop opent nog de teksteditor`, (await tap('[data-ed="manual_button"]'), await screen()) === "start" && await ev("!!edState && edState.k === 'manual_button'"));
    await shot("gewoon-1920x900");
    await ev(`edClose(false); clearTimeout(stateTimer); stateDirty = false; localStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(OWN)})) localStorage.setItem(k, v); true`);
    const before = await store();

    for (const [w, h, mobile] of [[1920, 900, false], [390, 844, true]]) {
      const N = `${L}, demo ${w}×${h}`;
      errors.length = 0;
      await size(w, h, mobile);
      await go(GEN + "?demo");
      await shot(`start-${w}x${h}`);
      check(`${N}: installatieblok en link weg, demotekst zichtbaar`, !(await shown("#extCard")) && !(await shown("#extInstall")) && !(await shown("#noExt")) && await shown("#demoNote"));
      check(`${N}: verzorgde stijl en logo, niets van de bezoeker gelezen`, await ev("document.getElementById('style').value === 'premium' && !!userLogo && document.getElementById('name').value === '' && pvOrient === 'landscape'"));
      const app = await ev("document.getElementById('pv').contentDocument.getElementById('app').textContent");
      check(`${N}: Praktijk Voorbeeld, Hoofdlocatie`, /Praktijk Voorbeeld/.test(app) && /Hoofdlocatie/.test(app));
      check(`${N}: pagina past in de breedte`, await ev("document.documentElement.scrollWidth <= innerWidth"));

      const steps = [];
      await tap('[data-sim="birthday"]', mobile); steps.push(await screen());
      await tap('[data-sim="continue"]', mobile); check(`${N}: Ga verder doet niets zonder datum`, await screen() === "birthday" && !(await ev("!!edState")));
      await tap('[data-sim="continue"] span', mobile);
      for (const k of "12031985") await tap(`[data-sim="key"][data-k="${k}"]`, mobile);
      await shot(`geboortedatum-${w}x${h}`);
      await tap('[data-sim="continue"] span', mobile); steps.push(await screen());
      await tap('[data-sim="gender"] p span', mobile); steps.push(await screen());
      await shot(`aangemeld-${w}x${h}`);
      await tap('[data-sim="next"] span', mobile); steps.push(await screen());
      check(`${N}: Zonder QR → Geboortedatum → Geslacht → Aangemeld → Startscherm`, steps.join() === "birthday,gender,done,start" && !(await ev("!!edState")), steps);
      await tap('[data-sim="qr"] span', mobile); const q1 = await screen(); await tap('[data-sim="scan"]', mobile); const q2 = await screen();
      check(`${N}: Ik heb een QR code → scannen → Aangemeld`, q1 === "qr" && q2 === "done", [q1, q2]);
      const tabs = await ev("TAB_ORDER.map(t => { document.querySelector(`.tabs [data-tab=\"${t}\"]`).click(); return pvScreen === t; }).every(Boolean)");
      check(`${N}: schermknoppen werken`, tabs);
      await ev("document.querySelector('.tabs [data-tab=start]').click(); true");
      await tap('[data-ed="welcome"]', mobile);
      check(`${N}: overige teksten blijven te wijzigen`, await ev("!!edState && edState.k === 'welcome'"));
      await tap('[data-sim="birthday"] span', mobile);
      check(`${N}: knop met open teksteditor sluit die en gaat door`, await screen() === "birthday" && !(await ev("!!edState")));

      await ev("(() => { const n = document.getElementById('name'); n.value = 'Demotablet'; n.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#styleTiles [data-style=compact]').click(); return true; })()");
      await sleep(1200);
      const img = await ev("(() => { const c = document.getElementById('qr'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height); return { w: c.width, h: c.height, data: Array.from(d.data) }; })()");
      const code = jsQR(Uint8ClampedArray.from(img.data), img.w, img.h), cfg = code && await AK.config.decode(code.data);
      check(`${N}: bewerken → QR → decoderen`, cfg && cfg.name === "Demotablet" && cfg.style === "compact", cfg && cfg.name + "/" + cfg.style);
      await ev("document.getElementById('bQr').click(); document.getElementById('extApply').click(); dispatchEvent(new Event('focus')); true"); await sleep(600);
      check(`${N}: Toepassen geeft een duidelijke demomelding`, /demo/.test(await ev("document.getElementById('extStatus').textContent")));
      check(`${N}: geen bericht aan de extensie`, await ev("__msgs.length") === 0 && await ev("extState.ok") === false);
      check(`${N}: geen verzoek aan de aanmeldsite`, !reqs.some(u => /exquise/.test(u)), reqs.filter(u => !u.startsWith("http://localhost") && !/^(data|about|blob):/.test(u)).join(" "));
      check(`${N}: geen scriptfouten`, !errors.length, errors.join(" | "));
      await send("Page.navigate", { url: `http://localhost:${GENPORT}/lang/talen.json` }); await sleep(500);
      const after = await store();
      check(`${N}: opgeslagen instellingen van de bezoeker onaangeroerd`, after === before, after === before ? undefined : after);
    }
    await size(1920, 900, false);
    await go(GEN + "?demo");
    await ev("document.querySelector('#demoNote a').click(); true"); await sleep(2500);
    check(`${L}: link gaat naar de gewone generator met de eigen instellingen`, await ev("!AK_DEMO && location.search === '' && document.getElementById('name').value === 'Mijn balie' && document.getElementById('style').value === 'modern'"));
  } finally { try { await send("Browser.close", {}, undefined); } catch (_) { proc.kill(); } await closed; fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
}

(async () => {
  if (!fs.existsSync(path.join(EXT, "gen", "pagecfg.js"))) { console.log("FOUT: gen\\ ontbreekt. Draai eerst chrome-extensie\\bouw.ps1 -ZonderZip"); process.exit(2); }
  const srv = await serve();
  try { await run(false); await run(true); } catch (e) { fails++; console.log("FOUT " + e.stack); }
  srv.close(); srv.closeAllConnections();
  console.log(fails ? `${fails} fout(en)` : "Alles goed"); console.log("Schermafbeeldingen: " + SHOTS);
  process.exit(fails ? 1 : 0);
})();
