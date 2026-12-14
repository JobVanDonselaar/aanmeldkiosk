"use strict";
/*
 * Paginascript voor de kiosksite: rekent de configuratie om naar de paginaconfig (kiosk/pagecfg.js,
 * hetzelfde bestand als de generator) en zegt wat er in de pagina geïnjecteerd moet worden.
 * Vereist dat gen/pagecfg.js (akPageCfg) en lib/config.js (AK.config) al geladen zijn.
 *
 *   await AK.page.cfg(config)    -> paginaconfig (object) of null (originele weergave / geen siteprofiel nodig)
 *   AK.page.FILE                 -> "gen/page.js": enhancer + birthday met __CFG__ = window.__akCfg
 *   await AK.page.inject(tabId)  -> zet window.__akCfg in de MAIN-wereld van de tab en laadt gen/page.js (alleen service worker)
 *
 * gen/files.json (door bouw.ps1 gemaakt) bevat { base, brand, fit, theme:{premium,modern,contrast,compact}, talen }.
 */
(function (root) {
  const AK = root.AK = root.AK || {};
  const FILE = "gen/page.js";
  let filesP = null;
  function files() {
    if (!filesP) {
      filesP = fetch(chrome.runtime.getURL("gen/files.json")).then(r => { if (!r.ok) throw new Error("gen/files.json: " + r.status); return r.json(); });
      filesP.catch(() => { filesP = null; });
    }
    return filesP;
  }
  async function cfg(config) {
    if (!root.akPageCfg) throw new Error("gen/pagecfg.js is niet geladen");
    const c = config || await AK.config.load();
    return root.akPageCfg.buildPageCfg(c, await files());
  }
  async function inject(tabId, frameId) {
    const config = await AK.config.load(), pc = await cfg(config);
    if (!pc) return false;
    const target = { tabId, frameIds: [frameId || 0] };
    await chrome.scripting.executeScript({ target, world: "MAIN", func: c => { window.__akCfg = c; }, args: [pc] });
    await chrome.scripting.executeScript({ target, world: "MAIN", files: [FILE] });
    return true;
  }
  AK.page = { FILE, cfg, inject };
  if (typeof module === "object" && module && module.exports) module.exports = AK;
})(typeof globalThis !== "undefined" ? globalThis : self);
