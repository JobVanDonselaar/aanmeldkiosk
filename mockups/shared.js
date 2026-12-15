/* Gedeeld door de drie mockups: voorbeeld-tablet, live QR-code, flyovers en een kleine binding. */
(() => {
const DEF = {
  name: "", account: "", url: "", pin: "",
  style: "premium", variant: "auto", bg: "", bgColor: "#eef4f9", pattern: "none",
  tile: 100, logo: 100, buttons: 100, valign: "center",
  lang: "nl", langs: ["nl", "en"], welcome: "",
  lockTask: false, camera: true, autoUpdate: true, fit: true, robust: true, orientation: "auto",
  screen: "start", device: "landscape",
  pvQr: false, apT: true, apW: true, apR: true, birthday: true, g_v: true, g_x: true, g_m: true
};
const state = Object.assign({}, DEF);

const SCREENS = [
  ["start", "Startscherm"], ["qr", "QR-code"], ["birthday", "Geboortedatum"], ["gender", "Geslacht"], ["done", "Aangemeld"],
  ["notfound", "Niet gevonden"], ["toolate", "Te laat"], ["wid", "Niet compleet"], ["error", "Foutpagina"]
];
const T = {
  nl: { welcome: "Welkom bij praktijk", sub: "Hoofdlocatie", btn: "Aanmelden", qrBtn: "Ik heb een QR-code", qr: "Houd uw QR-code voor de camera",
    bd: "Wat is uw geboortedatum?", go: "Verder", g: "Wat is uw geslacht?", gv: "Vrouw", gx: "Non-binair", gm: "Man",
    done: "U bent aangemeld", doneSub: "Neem plaats in de wachtkamer", time: "Afspraak", who: "Behandelaar", room: "Kamer",
    nf: "We vinden uw afspraak niet", late: "U bent te laat voor uw afspraak", wid: "Uw gegevens zijn niet compleet", err: "Er ging iets mis",
    desk: "Meld u bij de balie" },
  en: { welcome: "Welcome to", sub: "Main location", btn: "Check in", qrBtn: "I have a QR code", qr: "Hold your QR code in front of the camera",
    bd: "What is your date of birth?", go: "Continue", g: "What is your gender?", gv: "Female", gx: "Non-binary", gm: "Male",
    done: "You are checked in", doneSub: "Please take a seat", time: "Appointment", who: "Practitioner", room: "Room",
    nf: "We can't find your appointment", late: "You are late for your appointment", wid: "Your details are incomplete", err: "Something went wrong",
    desk: "Please report to the desk" }
};
const FLAG = {
  nl: '<svg viewBox="0 0 9 6"><rect width="9" height="6" fill="#21468B"/><rect width="9" height="4" fill="#fff"/><rect width="9" height="2" fill="#AE1C28"/></svg>',
  en: '<svg viewBox="0 0 60 30"><clipPath id="u"><path d="M0 0v30h60V0z"/></clipPath><g clip-path="url(#u)"><path d="M0 0v30h60V0z" fill="#012169"/><path d="M0 0l60 30m0-30L0 30" stroke="#fff" stroke-width="6"/><path d="M0 0l60 30m0-30L0 30" stroke="#C8102E" stroke-width="4"/><path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/><path d="M30 0v30M0 15h60" stroke="#C8102E" stroke-width="6"/></g></svg>',
  de: '<svg viewBox="0 0 5 3"><rect width="5" height="3"/><rect width="5" height="2" y="1" fill="#D00"/><rect width="5" height="1" y="2" fill="#FFCE00"/></svg>',
  ar: '<svg viewBox="0 0 3 2"><rect width="3" height="2" fill="#007a3d"/><rect width="1" height="2" fill="#ce1126"/></svg>'
};

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ICON = {
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="8.5" cy="14.5" r=".6" fill="currentColor"/><circle cx="12" cy="14.5" r=".6" fill="currentColor"/><circle cx="15.5" cy="14.5" r=".6" fill="currentColor"/></svg>',
  qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="M9 9h2v2H9zM13 13h2v2h-2zM13 9h2M9 15h2"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.7L16.5 9.5"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.4v.1"/></svg>'
};

/* ---------- voorbeeld-tablet ---------- */
function screenHtml(s) {
  const t = T[s.lang] || T.nl;
  const flags = `<div class="pv-flags">${s.langs.map(l => `<button data-pvlang="${l}" class="${l === s.lang ? "on" : ""}">${FLAG[l] || ""}</button>`).join("")}</div>`;
  const back = s.screen === "start" ? "" : `<button class="pv-back" data-pvgo="start">‹</button>`;
  let body = "";
  switch (s.screen) {
    case "start":
      body = `<div class="pv-logo">Uw logo</div>
        <h1 class="pv-h1" contenteditable="plaintext-only" spellcheck="false" data-ed="welcome">${esc(s.welcome || t.welcome)}</h1>
        <h1 class="pv-h1 pv-name">Praktijk Voorbeeld</h1><p class="pv-sub">${t.sub}</p>
        <div class="pv-btns"><button class="pv-btn" data-pvgo="birthday">${ICON.cal}<span>${t.btn}</span></button>
        ${s.pvQr ? `<button class="pv-btn" data-pvgo="qr">${ICON.qr}<span>${t.qrBtn}</span></button>` : ""}</div>`; break;
    case "qr": body = `<div class="pv-cam">${ICON.qr}</div><p class="pv-q">${t.qr}</p>`; break;
    case "birthday":
      body = `<p class="pv-q">${t.bd}</p>` + (s.birthday
        ? `<div class="pv-date"><span>14</span><span>03</span><span>1978</span></div><div class="pv-keys">${[1,2,3,4,5,6,7,8,9,"",0,"⌫"].map(k => `<b>${k}</b>`).join("")}</div>`
        : `<div class="pv-date three"><span>dd</span><span>mm</span><span>jjjj</span></div>`) + `<button class="pv-btn pv-wide" data-pvgo="gender"><span>${t.go}</span></button>`; break;
    case "gender":
      body = `<p class="pv-q">${t.g}</p><div class="pv-btns">${[["g_v", t.gv], ["g_x", t.gx], ["g_m", t.gm]].filter(g => s[g[0]]).map(g => `<button class="pv-btn" data-pvgo="done"><span>${g[1]}</span></button>`).join("")}</div>`; break;
    case "done":
      body = `<div class="pv-ok">${ICON.check}</div><h1 class="pv-h1">${t.done}</h1><p class="pv-sub">${t.doneSub}</p>
        <dl class="pv-dl">${s.apT ? `<dt>${t.time}</dt><dd>10:30</dd>` : ""}${s.apW ? `<dt>${t.who}</dt><dd>Dr. Jansen</dd>` : ""}${s.apR ? `<dt>${t.room}</dt><dd>2</dd>` : ""}</dl>`; break;
    default: {
      const m = { notfound: t.nf, toolate: t.late, wid: t.wid, error: t.err }[s.screen];
      body = `<div class="pv-warn">${ICON.alert}</div><h1 class="pv-h1">${m}</h1><p class="pv-sub">${t.desk}</p>`;
    }
  }
  const bg = s.bg === "custom" ? s.bgColor : s.bg === "brand" ? "#e3eef7" : "";
  const dark = bg && lum(bg) < .35;
  return `<div class="pv pv-${s.style} pv-pat-${s.pattern} pv-v-${s.valign}${bg ? " pv-hasbg" : ""}${dark ? " pv-dark" : ""}"
    style="${bg ? `--pvbg:${bg};` : ""}--tile:${s.tile / 100};--lg:${s.logo / 100};--bt:${s.buttons / 100}">
    <div class="pv-top">${back}${flags}</div><div class="pv-main"><div class="pv-card">${body}</div></div></div>`;
}
function lum(hex) { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; }

function mountPreview(host) {
  host.classList.add("pv-host");
  host.innerHTML = `<div class="pv-frame"><div class="pv-screen"><div class="pv-scale"></div></div></div>`;
  const frame = host.querySelector(".pv-frame"), scr = host.querySelector(".pv-screen"), sc = host.querySelector(".pv-scale");
  const fit = () => {
    const land = state.device === "landscape", W = land ? 1280 : 800, H = land ? 800 : 1280;
    const bw = host.clientWidth - 40, bh = host.clientHeight - 40;
    const k = Math.min(bw / (W + 36), bh / (H + 36));
    frame.style.width = (W + 36) * k + "px"; frame.style.height = (H + 36) * k + "px"; frame.style.padding = 18 * k + "px"; frame.style.borderRadius = 46 * k + "px";
    scr.style.borderRadius = 26 * k + "px";
    sc.style.width = W + "px"; sc.style.height = H + "px"; sc.style.transform = `scale(${k})`;
  };
  new ResizeObserver(fit).observe(host);
  host._render = () => { sc.innerHTML = screenHtml(state); fit(); };
  sc.addEventListener("click", e => {
    const g = e.target.closest("[data-pvgo]"); if (g) { set({ screen: g.dataset.pvgo }); return; }
    const l = e.target.closest("[data-pvlang]"); if (l) set({ lang: l.dataset.pvlang });
  });
  sc.addEventListener("input", e => { const ed = e.target.closest("[data-ed]"); if (ed) { state.welcome = ed.textContent; changed(true); } });
  host._render();
}

/* ---------- QR ---------- */
function payload() {
  const o = { v: 3, url: "https://aanmeldfunctie/" }; for (const k in state) if (!["screen", "device", "pvQr", "lang", "url"].includes(k)) o[k] = state[k];
  if (state.pin) o.pin = "•enc•";
  return "AK1:" + btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, "");
}
function drawQR(cv, text, { fg = "#0f172a", bg = "#fff", dots = true, quiet = 2 } = {}) {
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(), N = n + quiet * 2, size = cv.width, m = size / N, x = cv.getContext("2d");
  x.fillStyle = bg; x.fillRect(0, 0, size, size); x.fillStyle = fg;
  const finder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!q.isDark(r, c) || (dots && finder(r, c))) continue;
    const px = (c + quiet) * m, py = (r + quiet) * m;
    if (dots) { x.beginPath(); x.roundRect(px + m * .08, py + m * .08, m * .84, m * .84, m * .3); x.fill(); } else x.fillRect(px, py, m + .5, m + .5);
  }
  if (dots) for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    const px = (c + quiet) * m, py = (r + quiet) * m;
    x.beginPath(); x.roundRect(px, py, 7 * m, 7 * m, 2 * m); x.fill();
    x.fillStyle = bg; x.beginPath(); x.roundRect(px + m, py + m, 5 * m, 5 * m, 1.4 * m); x.fill();
    x.fillStyle = fg; x.beginPath(); x.roundRect(px + 2 * m, py + 2 * m, 3 * m, 3 * m, m); x.fill();
  }
  return text.length;
}

/* ---------- flyovers ---------- */
const tip = document.createElement("div"); tip.className = "fly"; tip.setAttribute("role", "tooltip");
let tipT, tipEl;
function showTip(el) {
  clearTimeout(tipT);
  tipT = setTimeout(() => {
    tipEl = el; const h = el.dataset.tipTitle;
    tip.innerHTML = (h ? `<b>${esc(h)}</b>` : "") + `<span>${el.dataset.tip}</span>`;
    document.body.appendChild(tip); tip.className = "fly";
    const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    let below = r.top - th - 12 < 8, left = Math.max(10, Math.min(innerWidth - tw - 10, r.left + r.width / 2 - tw / 2));
    tip.style.left = left + "px"; tip.style.top = (below ? r.bottom + 10 : r.top - th - 10) + "px";
    tip.style.setProperty("--ax", (r.left + r.width / 2 - left) + "px");
    tip.classList.add(below ? "below" : "above"); requestAnimationFrame(() => tip.classList.add("fly-in"));
  }, el.matches(".i, .i *") ? 60 : 380);
}
function hideTip() { clearTimeout(tipT); tip.classList.remove("fly-in"); tipEl = null; }
document.addEventListener("mouseover", e => { const el = e.target.closest("[data-tip]"); if (el && el !== tipEl) showTip(el); else if (!el && tipEl) hideTip(); });
document.addEventListener("focusin", e => { const el = e.target.closest("[data-tip]"); if (el) showTip(el); });
document.addEventListener("focusout", hideTip);
document.addEventListener("mousedown", hideTip);

/* ---------- binding ---------- */
const subs = [];
function parse(v) { return v === "true" ? true : v === "false" ? false : /^-?\d+$/.test(v) ? +v : v; }
function sync(root = document) {
  root.querySelectorAll("[data-k]").forEach(el => {
    const k = el.dataset.k, v = state[k];
    if (el.dataset.v !== undefined) el.setAttribute("aria-pressed", String(parse(el.dataset.v) === v));
    else if (el.matches("[data-toggle]")) el.setAttribute("aria-pressed", String(!!v));
    else if (el.type === "checkbox") el.checked = !!v;
    else if (el !== document.activeElement) el.value = v;
  });
  root.querySelectorAll("[data-out]").forEach(el => { el.textContent = state[el.dataset.out] + "%"; });
  root.querySelectorAll("[data-show]").forEach(el => {
    const [k, vals] = el.dataset.show.split("="); el.hidden = !vals.split("|").includes(String(state[k]));
  });
}
function changed(fromPreview) {
  sync(); document.querySelectorAll(".pv-host").forEach(h => { if (!fromPreview) h._render(); });
  subs.forEach(f => f(state));
}
function set(o) { Object.assign(state, o); changed(); }
document.addEventListener("click", e => {
  const el = e.target.closest("[data-k]"); if (!el || el.matches("input,select,textarea")) return;
  if (el.dataset.v !== undefined) set({ [el.dataset.k]: parse(el.dataset.v) });
  else if (el.matches("[data-toggle]")) set({ [el.dataset.k]: !state[el.dataset.k] });
});
document.addEventListener("input", e => {
  const el = e.target.closest("input[data-k],select[data-k],textarea[data-k]"); if (!el) return;
  set({ [el.dataset.k]: el.type === "checkbox" ? el.checked : el.type === "range" ? +el.value : el.value });
});
document.addEventListener("keydown", e => {
  if (e.target.matches("input,textarea,[contenteditable]")) return;
  const i = SCREENS.findIndex(s => s[0] === state.screen);
  if (e.key === "ArrowRight") set({ screen: SCREENS[(i + 1) % SCREENS.length][0] });
  if (e.key === "ArrowLeft") set({ screen: SCREENS[(i + SCREENS.length - 1) % SCREENS.length][0] });
});

window.AK = { state, DEF, SCREENS, FLAG, ICON, screenHtml, set, sync, mountPreview, drawQR, payload, onChange: f => subs.push(f), esc };
})();
