"use strict";
/*
 * Contentscript (isolated world, document_start, https + localhost).
 * EIGENAAR: sessie S2. Afspraken: lib/berichten.md (§1 contentscript ↔ service worker).
 *
 * TODO(S2), zie plan §2:
 *  - bij start { t:'hello' } naar de service worker; alleen doorgaan als de reactie { kiosk:true } is
 *  - foutmonitor (#blazor-error-ui, ‘verbinding mislukt’, errorSelector; elke 5 s + MutationObserver) → { t:'error' }
 *  - hartslag elke 10 s → { t:'heartbeat' }; aanrakingen tellen (idle) → { t:'touch' }
 *  - tik-gebaar (5× in hoek / 3 s vasthouden) → { t:'openMenu' }
 *  - cultuurguard (BlazorCulture uit localStorage)
 *  - online-event → { t:'online' }
 *  - injectie van gen/page.js in de MAIN-wereld loopt via de service worker (AK.page.inject)
 */
