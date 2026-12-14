"use strict";
/*
 * Service worker (MV3, klassiek script).
 * EIGENAAR: sessie S1. Afspraken: lib/berichten.md. Deze stub laadt alleen de gedeelde bibliotheek.
 *
 * TODO(S1), zie plan §2 en lib/berichten.md:
 *  - berichten van contentscripts en pagina's afhandelen (hello, heartbeat, error, openMenu, action, …)
 *  - herstelladder (herladen → cache+sessie → sitegegevens wissen, escalatie, storingsscherm pages/storing.html)
 *  - alarms: nacht (alarm "nightly"), idle-vangnet, online config (alarm "config"), updatecontrole (alarm "update")
 *  - camera (contentSettings), keepAwake, tab/venster bewaken, startadres openen, zoom blokkeren
 *  - storage.managed lezen (AK.config.load() doet dat al), chrome.commands "open-menu"
 *  - onMessageExternal: generator → { t:'applyConfig' } (zie berichten.md §4)
 *  - native host aanroepen (zie berichten.md §5)
 *  - pagescript injecteren: AK.page.inject(tabId) bij tabs.onUpdated / webNavigation.onCommitted
 */
try {
  importScripts("lib/config.js", "lib/log.js", "gen/pagecfg.js", "lib/page.js");
} catch (e) {
  // Meestal: bouw.ps1 is nog niet uitgevoerd (gen/ ontbreekt).
  console.error("Aanmeldkiosk: kon de bibliotheek niet laden. Is chrome-extensie\\bouw.ps1 uitgevoerd?", e);
}

chrome.runtime.onInstalled.addListener(details => {
  if (self.AK && AK.log) AK.log.add("Extensie " + details.reason + " (versie " + chrome.runtime.getManifest().version + ")");
});

// TODO(S1): vervangen door de echte berichtafhandeling.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && msg.t === "ping") { reply({ ok: true, version: chrome.runtime.getManifest().version }); return false; }
  return false;
});
