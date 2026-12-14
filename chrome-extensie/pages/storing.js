"use strict";
/*
 * Storingsscherm (EIGENAAR: S1), geopend door de service worker in de kiosktab:
 *   storing.html?reason=<tekst>&since=<epoch ms>&retry=<epoch ms>         storing: herstel lukte niet (zoals de app)
 *   storing.html?wait=1&reason=<tekst>&retry=<epoch ms>                    laadfout: wacht op de volgende poging
 * Berichten naar de sw: {t:'retry', source:'auto'|'knop'}, {t:'online'}, {t:'touch'} (zie sw.js).
 * Knop Beheer opent pages/beheer.html?return=<startadres> (PIN staat daar).
 */
(function () {
  const q = new URLSearchParams(location.search);
  const wait = q.get("wait") === "1";
  const reason = (q.get("reason") || "").slice(0, 200);
  const retryAt = Number(q.get("retry")) || 0;
  const $ = id => document.getElementById(id);
  const send = m => new Promise(res => { try { chrome.runtime.sendMessage(m, r => { void chrome.runtime.lastError; res(r); }); } catch (_) { res(null); } });

  if (wait) {
    document.body.classList.add("wait");
    $("title").textContent = "Geen verbinding met de webpagina";
    $("msg").textContent = "Een moment geduld, het scherm probeert het zo opnieuw.\nOne moment please.";
  }
  if (reason) $("detail").textContent = reason;

  let sent = false;
  function tick() {
    const left = retryAt - Date.now();
    if (!retryAt) { $("count").textContent = ""; return; }
    if (left <= 0) {
      $("count").textContent = wait ? "Bezig met opnieuw laden…" : "Bezig met opnieuw proberen…";
      if (!sent) { sent = true; send({ t: "retry", source: "auto" }).then(() => setTimeout(() => { sent = false; }, 30000)); }
      return;
    }
    const s = Math.ceil(left / 1000);
    $("count").textContent = wait
      ? "Nieuwe poging over " + s + (s === 1 ? " seconde" : " seconden") + "…"
      : "Automatisch opnieuw proberen over " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  tick();
  setInterval(tick, 1000);

  $("retry").addEventListener("click", () => {
    $("retry").disabled = true;
    $("count").textContent = "Bezig met opnieuw proberen…";
    send({ t: "retry", source: "knop" }).then(() => setTimeout(() => { $("retry").disabled = false; }, 5000));
  });
  $("admin").addEventListener("click", async () => {
    const r = await send({ t: "getState" });
    const back = (r && r.cfgSummary && r.cfgSummary.url) || "";
    location.href = "beheer.html" + (back ? "?return=" + encodeURIComponent(back) : "");
  });
  window.addEventListener("online", () => send({ t: "online" }));
  let lastTouch = 0;
  window.addEventListener("pointerdown", () => { if (Date.now() - lastTouch > 1000) { lastTouch = Date.now(); send({ t: "touch" }); } }, { passive: true });
})();
