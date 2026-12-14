"use strict";
/*
 * Op login.microsoftonline.com, ná gen/loginfill.js (zelfde isolated world). EIGENAAR: S2.
 * Haalt alleen de gebruikersnaam op (nooit een wachtwoord) en start daarna het invullen.
 */
(function () {
  if (window.__akLoginUserCs) return;
  window.__akLoginUserCs = true;
  try {
    chrome.runtime.sendMessage({ t: "getLoginUser" }, r => {
      void chrome.runtime.lastError;
      if (!r || !r.ok || typeof r.user !== "string" || !r.user) return;
      window.__akLoginUser = r.user;
      if (typeof window.__akLoginFillRun === "function") {
        try { window.__akLoginFillRun(); } catch (_) { /* pagina verandert: volgende keer opnieuw */ }
      }
    });
  } catch (_) { /* extensie herladen */ }
})();
