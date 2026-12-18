"use strict";
/*
 * PIN-scherm met toetsenblok. EIGENAAR: S2. Gebruikt door beheer.html en kan door storing.html worden hergebruikt.
 * Vereist ../lib/config.js (AK.pin.check met lockout). Voegt zelf zijn stijl toe (geen aparte css nodig).
 *
 *   AK.pinUi.mount(element, { title, hint, onSuccess, onCancel, cancelText })
 *     - tekent het toetsenblok in `element`; roept onSuccess() na een juiste PIN
 *     - geeft { destroy() } terug
 */
(function (root) {
  const AK = root.AK = root.AK || {};
  const CSS = `
  .akpin{max-width:420px;margin:0 auto;text-align:center;font-family:system-ui,"Segoe UI",sans-serif}
  .akpin h2{margin:0 0 4px;font-size:28px}
  .akpin .akpin-hint{margin:0 0 16px;color:#475467;min-height:1.4em}
  .akpin .akpin-dots{display:flex;justify-content:center;gap:14px;height:28px;margin:8px 0 12px}
  .akpin .akpin-dots i{width:20px;height:20px;border-radius:50%;border:2px solid #667085;background:transparent}
  .akpin .akpin-dots i.on{background:#175cd3;border-color:#175cd3}
  .akpin .akpin-msg{min-height:1.6em;margin:0 0 10px;color:#b42318;font-weight:600}
  .akpin .akpin-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
  .akpin button{font:inherit;font-size:28px;min-height:72px;border-radius:14px;border:1px solid #98a2b3;background:#fff;color:#1d2939;cursor:pointer;touch-action:manipulation}
  .akpin button:active{background:#e0eaff}
  .akpin button:disabled{opacity:.45}
  .akpin .akpin-ok{background:#175cd3;color:#fff;border-color:#175cd3;font-size:24px}
  .akpin .akpin-aux{font-size:22px}
  .akpin .akpin-cancel{margin-top:16px;width:100%;font-size:22px;min-height:60px;background:transparent}
  `;
  function addStyle() {
    if (document.getElementById("akpin-style")) return;
    const s = document.createElement("style"); s.id = "akpin-style"; s.textContent = CSS; document.head.appendChild(s);
  }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function mount(host, opts) {
    opts = opts || {}; addStyle();
    host.textContent = "";
    const box = el("div", "akpin");
    box.appendChild(el("h2", "", opts.title || "Voer de PIN in"));
    const hint = el("p", "akpin-hint", opts.hint || ""); box.appendChild(hint);
    const dots = el("div", "akpin-dots"); for (let i = 0; i < 8; i++) dots.appendChild(el("i")); box.appendChild(dots);
    const msg = el("p", "akpin-msg"); msg.setAttribute("role", "alert"); box.appendChild(msg);
    const grid = el("div", "akpin-grid"); box.appendChild(grid);
    let value = "", busy = false, timer = 0, dead = false;
    let MAX = 12, autoSubmit = false;

    function draw() { dots.querySelectorAll("i").forEach((d, i) => d.classList.toggle("on", i < value.length)); dots.style.visibility = "visible"; }
    const keys = [];
    function add(label, fn, cls) { const b = el("button", cls || "", label); b.type = "button"; b.addEventListener("click", fn); grid.appendChild(b); keys.push(b); return b; }
    function digit(d) { if (busy || value.length >= MAX) return; value += d; msg.textContent = ""; draw(); if (autoSubmit && value.length === MAX) submit(); }
    function back() { if (busy) return; value = value.slice(0, -1); draw(); }
    function enable(on) { keys.forEach(b => { b.disabled = !on; }); }

    async function submit() {
      if (busy || !value) return;
      busy = true; enable(false);
      let r;
      try { r = await AK.pin.check(value); } catch (e) { r = { ok: false, error: true }; }
      value = ""; draw();
      if (dead) return;
      if (r.ok) { busy = false; opts.onSuccess && opts.onSuccess(); return; }
      msg.textContent = r.error ? "Controleren is niet gelukt" : AK.pin.message(r) + (r.wrong && r.attemptsLeft <= 2 ? " (nog " + r.attemptsLeft + " poging" + (r.attemptsLeft === 1 ? "" : "en") + " vrij)" : "");
      busy = false;
      if (r.locked) countdown(r.seconds); else enable(true);
    }
    function countdown(sec) {
      enable(false); busy = true;
      const end = Date.now() + sec * 1000;
      clearInterval(timer);
      timer = setInterval(() => {
        const left = Math.ceil((end - Date.now()) / 1000);
        if (left <= 0) { clearInterval(timer); busy = false; msg.textContent = ""; enable(true); return; }
        msg.textContent = AK.pin.message({ locked: true, seconds: left });
      }, 500);
    }

    for (const d of ["1", "2", "3", "4", "5", "6", "7", "8", "9"]) add(d, () => digit(d));
    add("⌫", back, "akpin-aux").setAttribute("aria-label", "Wis laatste cijfer");
    add("0", () => digit("0"));
    const okBtn = add("OK", submit, "akpin-ok");
    if (opts.onCancel) { const c = el("button", "akpin-cancel", opts.cancelText || "Annuleren"); c.type = "button"; c.addEventListener("click", () => opts.onCancel()); box.appendChild(c); }
    host.appendChild(box); draw();
    // PIN hier ingesteld (precies 4 cijfers): 4 rondjes, vanzelf controleren na het vierde cijfer, geen OK. Andere herkomst (QR, bestand, app): lengte onbekend, dan OK en tot 12 cijfers.
    try {
      AK.config.load().then(c => {
        if (dead || !c || !c.pin4) return;
        MAX = 4; autoSubmit = true;
        [...dots.querySelectorAll("i")].slice(4).forEach(d => d.remove());
        okBtn.style.visibility = "hidden"; okBtn.disabled = true; keys.splice(keys.indexOf(okBtn), 1);
        draw();
      }).catch(() => {});
    } catch (_) { /* zonder config: standaard */ }

    function onKey(e) {
      if (dead || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) { digit(e.key); e.preventDefault(); }
      else if (e.key === "Backspace") { back(); e.preventDefault(); }
      else if (e.key === "Enter") { submit(); e.preventDefault(); }
    }
    document.addEventListener("keydown", onKey);
    AK.pin.lockedSeconds().then(s => { if (s > 0 && !dead) { msg.textContent = AK.pin.message({ locked: true, seconds: s }); countdown(s); } }).catch(() => {});
    return { destroy() { dead = true; clearInterval(timer); document.removeEventListener("keydown", onKey); host.textContent = ""; } };
  }
  AK.pinUi = { mount };
})(typeof globalThis !== "undefined" ? globalThis : self);
