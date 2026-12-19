"use strict";
/*
 * Controle van hideSite in de paginascript (enhancer.js): QR-knop, tijdstip/behandelaar/kamer en contactgegevens
 * worden verborgen op nagebouwde schermen van de aanmeldsite. Headless Chromium, geen extensie nodig.
 *
 * Draaien: node chrome-extensie/test/e2e-verbergen.js
 */
const { spawn } = require("child_process");
const path = require("path"), fs = require("fs"), http = require("http"), os = require("os");
const ROOT = path.join(__dirname, "..", "..");
const CHROME = process.env.CHROME || (process.env.LOCALAPPDATA + "\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe");
const PORT = 9351, SITE = 8102, PROF = path.join(os.tmpdir(), "ak-e2e-verberg-" + Date.now());
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, x) => { if (!ok) fails++; console.log((ok ? "OK   " : "FOUT ") + n + (x ? "  (" + String(x).slice(0, 200) + ")" : "")); };
const { buildPageScript } = require("../../docs/qr/kiosk/pagecfg.js");
const read = f => fs.readFileSync(path.join(ROOT, "docs", "qr", "kiosk", f), "utf8");
const parts = { enhancer: read("enhancer.js"), birthday: read("birthday.js"), base: "", brand: "", fit: "", theme: { premium: "", modern: "", contrast: "", compact: "" }, talen: JSON.parse(fs.readFileSync(path.join(ROOT, "docs", "qr", "lang", "talen.json"), "utf8")) };
const scriptFor = hideSite => buildPageScript({ url: `http://localhost:${SITE}/`, profile: "blazor-aanmelden", style: "uit", fit: false, birthday: false, hideSite, languages: hideSite.langs || [] }, parts);

const START = `<div id="app"><header></header><div><h2>Welkom bij praktijk Test</h2><p>Hoofdlocatie</p>
  <div class="grid"><a data-test-id="button-qr">Ik heb een QR code</a><a data-test-id="button-manual">Zonder QR code aanmelden</a></div></div></div>`;
const done = msg => `<div id="app"><header></header><div><h2>U bent aangemeld</h2>
  <ul id="contact-info"><li><p data-test-id="name-0">Mevr. J. Jansen</p><p data-test-id="email-0">j@x.nl</p><p data-test-id="phone-0">0612345678</p></li></ul>
  <div class="relative w-full"><div class="relative flex justify-center"><span data-test-id="contactinfo">Controleer alstublieft uw contactgegevens</span></div></div>
  <p data-test-id="detailed-message">${msg}</p><p data-test-id="message">Welkomstbericht</p></div></div>`;
const PAGES = { "/": START, "/check-in/checked-in": done("Uw afspraak is om 10:30 bij Jos in kamer 2"),
  "en": done("Your appointment is at 10:30 with Jos in room 2"), "geen": done("Uw afspraak is om 10:30") };

let ws, seq = 0; const pending = new Map();
const send = (method, params = {}, sessionId) => { const id = ++seq; ws.send(JSON.stringify({ id, method, params, sessionId })); return new Promise((res, rej) => pending.set(id, { res, rej, method })); };
(async () => {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    const body = PAGES[u.searchParams.get("p")] || PAGES[u.pathname] || PAGES["/check-in/checked-in"];
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(`<!DOCTYPE html><html><body>${body}</body></html>`);
  });
  await new Promise(r => srv.listen(SITE, "127.0.0.1", r));
  const proc = spawn(CHROME, [`--user-data-dir=${PROF}`, `--remote-debugging-port=${PORT}`, "--headless=new", "--no-first-run", "--window-size=1920,1080", "about:blank"], { stdio: "ignore" });
  try {
    let wsUrl; for (let i = 0; i < 50 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch (_) { await sleep(200); } }
    ws = new WebSocket(wsUrl); await new Promise(r => ws.onopen = r);
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(p.method + ": " + m.error.message)) : p.res(m.result); } };
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId: S } = await send("Target.attachToTarget", { targetId, flatten: true });
    await send("Runtime.enable", {}, S); await send("Page.enable", {}, S);
    const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, S); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
    const open = async (p, hide) => {
      await send("Page.navigate", { url: `http://localhost:${SITE}${p}` }, S); await sleep(500);
      // KioskBridge bestaat alleen in de app; de extensie levert zelf een stub.
      await ev("window.KioskBridge = new Proxy({}, { get: () => () => {} }); true");
      await ev(scriptFor(hide)); await sleep(500);
    };
    const shown = sel => ev(`(()=>{const e=document.querySelector('${sel}'); return !!e && getComputedStyle(e).display!=='none' && e.offsetParent!==null})()`);
    const text = sel => ev(`(document.querySelector('${sel}')||{}).textContent`);
    const DM = '[data-test-id="detailed-message"]';

    await open("/", []);
    check("zonder hideSite: QR-knop zichtbaar", await shown('[data-test-id="button-qr"]'));
    await open("/", ["qr"]);
    check("hideSite qr: QR-knop verborgen, handmatig aanmelden blijft", !(await shown('[data-test-id="button-qr"]')) && await shown('[data-test-id="button-manual"]'));
    check("hideSite qr: de andere knop heet 'Aanmelden'", (await text('[data-test-id="button-manual"]')) === "Aanmelden", await text('[data-test-id="button-manual"]'));
    await ev("document.getElementById('app').appendChild(document.createElement('i')); true"); await sleep(600);
    check("knoptekst blijft stabiel na een wijziging op de pagina", (await text('[data-test-id="button-manual"]')) === "Aanmelden", await text('[data-test-id="button-manual"]'));
    await open("/", []);
    check("zonder hideSite: knop houdt 'Zonder QR code aanmelden'", (await text('[data-test-id="button-manual"]')) === "Zonder QR code aanmelden");

    await open("/check-in/checked-in", []);
    check("zonder hideSite: alles zichtbaar en zin ongewijzigd", await shown('[data-test-id="email-0"]') && await shown('[data-test-id="contactinfo"]') && (await text(DM)) === "Uw afspraak is om 10:30 bij Jos in kamer 2");
    await open("/check-in/checked-in", ["contact"]);
    check("hideSite contact: e-mail, telefoon en 'Controleer…' verborgen; naam en zin blijven",
      !(await shown('[data-test-id="email-0"]')) && !(await shown('[data-test-id="phone-0"]')) && !(await shown('[data-test-id="contactinfo"]')) && await shown('[data-test-id="name-0"]') && (await text(DM)).includes("kamer 2"));
    await open("/check-in/checked-in", ["room"]);
    check("hideSite room: 'Uw afspraak is om 10:30 bij Jos'… (zonder kamer)", (await text(DM)) === "Uw afspraak met Jos is om 10:30", await text(DM));
    await open("/check-in/checked-in", ["time"]);
    check("hideSite time: 'Uw afspraak bij Jos is in kamer 2'", (await text(DM)) === "Uw afspraak bij Jos is in kamer 2", await text(DM));
    await open("/check-in/checked-in", ["doctor"]);
    check("hideSite doctor: 'Uw afspraak is om 10:30 in kamer 2'", (await text(DM)) === "Uw afspraak is om 10:30 in kamer 2", await text(DM));
    await open("/check-in/checked-in", ["time", "doctor", "room"]);
    check("alle drie verborgen: zin leeg", (await text(DM)) === "", await text(DM));
    await open("/check-in/checked-in", ["time", "doctor"]);
    check("tijd en behandelaar verborgen: alleen kamer", (await text(DM)) === "Uw afspraak is in kamer 2", await text(DM));
    await open("/check-in/checked-in?p=geen", ["room"]);
    check("verbergen wat er niet staat: zin blijft zoals de site hem geeft", (await text(DM)) === "Uw afspraak is om 10:30", await text(DM));
    await open("/check-in/checked-in?p=en", ["room"]);
    check("Engelse zin: kamer verborgen", (await text(DM)) === "Your appointment with Jos is at 10:30", await text(DM));
    await open("/check-in/checked-in", ["room"]);
    await sleep(800);
    check("blijft stabiel (geen lus): zin nog steeds zonder kamer", (await text(DM)) === "Uw afspraak met Jos is om 10:30", await text(DM));
  } catch (e) { fails++; console.log("FOUT " + e.stack); }
  finally { try { ws && ws.close(); } catch (_) {} proc.kill(); srv.close(); }
  console.log(fails ? `\n${fails} controle(s) mislukt` : "\nalles goed");
  process.exit(fails ? 1 : 0);
})();
