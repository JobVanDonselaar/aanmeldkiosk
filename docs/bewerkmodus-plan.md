# Plan: bewerkmodus op de tablet (Chrome-extensie)

Status: voorstel, nog niets gebouwd. Mockup: [`mockups/bewerkmodus.html`](../mockups/bewerkmodus.html)
(8 stappen, klikbaar; openen via een lokale server, bijvoorbeeld de configuratie *mockups* in `.claude/launch.json`).

## Doel

De beheerder past het aanmeldscherm aan **op de tablet zelf, op het scherm zelf**:

1. Het aanmeldscherm staat zoals het nu is ingesteld.
2. **Extensieknop** in de werkbalk (gewone Chrome) of **5× tikken linksonder** (kioskmodus) → **PIN** (als die is ingesteld).
3. Het scherm wordt bewerkbaar: tik op een tekst om hem te typen, tik op een knop of regel om hem te tonen of te verbergen.
   Bovenaan spring je **direct naar elk scherm** (Startscherm, QR-code, Geboortedatum, Geslacht, Aangemeld, Niet gevonden,
   Te laat, Niet compleet, Foutpagina); onderaan lopen pijltjes ze één voor één door. Rechts een paneel voor Stijl,
   Indeling, Talen, Alle teksten en Beheer.
4. **Opslaan** toont de wijzigingen en maakt ze de vaste weergave. Daarna staat de tablet weer in het aanmeldscherm, op slot.
   **Annuleren** zet alles terug.

## Kernkeuze: nabootsing van de schermen

Op de echte aanmeldsite kom je alleen bij Geboortedatum, Geslacht, Aangemeld of een foutscherm met een echte afspraak, en
op de echte site klikken we niet door (`AGENTS.md`). Daarom toont de bewerkmodus **alle schermen als nabootsing**: dezelfde
nabootsing als in het voorbeeld van de generator (de opmaak van de aanmeldsite + de echte thema-CSS + hetzelfde
paginascript). Wat je in de bewerkmodus ziet, is dus wat de generator nu ook toont, maar dan op ware grootte op de tablet.

- Knoppen op de nagebootste pagina navigeren niet in de bewerkmodus; ze zijn bewerkbaar. Wisselen gaat via de schermbalk.
- Verborgen onderdelen blijven in de bewerkmodus zichtbaar (grijs, label *Verborgen*), zodat je ze terug kunt zetten.
- Na *Opslaan* zie je het resultaat op de echte pagina.

## Opbouw

| Onderdeel | Waar | Wat |
|---|---|---|
| **Editor-kern (gedeeld)** | nieuw: `docs/qr/kiosk/editor/` | uit de generator gelicht: schermnabootsing (`screenHtml`, `TX`, `pvTextModel`, `applyPatterns`), de koppeling tussen de instellingen en de configuratie, de lijst bewerkbare onderdelen per scherm. De generator gebruikt hem daarna zelf; `bouw.ps1` kopieert hem naar `chrome-extensie/gen/`, zoals nu met `pagecfg.js`. Eén bron, dus de generator en de bewerkmodus blijven gelijk. |
| **Bewerkpagina** | nieuw: `chrome-extensie/pages/bewerk.html/.js/.css` | extensiepagina in de kiosktab (zoals nu `beheer.html?return=`): PIN-scherm (`pin.js`), schermbalk, nabootsing in een iframe (`srcdoc` + thema-CSS uit `gen/files.json` + `preview/site.css`), tiklaag met popover, zijpaneel, opslaan en annuleren. Een eigen pagina en geen laag over de echte site: geen botsing met de CSS of CSP van de site, en geen risico dat er op de echte site geklikt wordt. |
| **Openen** | `manifest.json`, `sw.js`, `content/kiosk.js` | `"action"` in het manifest + `chrome.action.onClicked` → bewerkpagina. Het tikgebaar (5× / vasthouden linksonder) en Ctrl+Shift+K openen voortaan ook de bewerkpagina (in `openMenu`: `BEHEER` → `BEWERK`). Geen nieuwe permissies nodig. |
| **Opslaan** | `sw.js` | dezelfde route als importeren (`applyConfigChange`): valideren met `lib/config.js`, opslaan, kiosktab herladen, terug naar `return=`. Vermelding in het logboek met de lijst wijzigingen. |
| **Beheer** | `pages/beheer.html` | blijft voor Acties, Herstel, Importeren/Exporteren, PIN, Logboek en Info; bereikbaar via de knop *Beheer* in de bewerkmodus. Het tabblad *Vormgeving* vervalt (zit nu in de bewerkmodus). |
| **Veiligheid** | `bewerk.js` | na 3 minuten zonder aanraking: melding met aftellen, daarna *Annuleren* en terug naar aanmelden, zodat een patiënt nooit in de bewerkmodus terechtkomt. |

## Stappen (volgorde)

1. **Editor-kern uit de generator lichten.** Het gedrag van de generator blijft gelijk. Controle: E2E van de generator
   (bewerken → QR → decoderen) op 1920×1080 en een screenshot vóór en na.
2. **Bewerkpagina in de extensie** met nabootsing, schermbalk, tiklaag, popovers en zijpaneel (Stijl, Indeling, Talen,
   Alle teksten). Heeft stap 1 nodig.
3. **Openen en PIN:** `action`-knop, het gebaar en de sneltoets naar de bewerkpagina, PIN vooraf. Kan naast stap 2.
4. **Opslaan, Annuleren en inactiviteit**, met wijzigingslijst en logboek. Heeft stap 2 nodig.
5. **Afronden:** `docs/chrome-extensie.md` bijwerken (sectie *Instellingen aanpassen*), screenshots, `version` in het
   manifest ophogen, zip bouwen, E2E-test (`sw/e2e-cdp.js`) uitbreiden met: openen → bewerken → opslaan → configuratie gewijzigd.

## Open vragen

1. **Startscherm:** ook als nabootsing (voorstel: ja, overal dezelfde weergave), of als enige scherm de echte pagina?
2. **Teksten per taal:** je bewerkt de taal van de gekozen vlag. Moeten eigen teksten in andere talen leeg blijven
   (dan geldt de ingebouwde vertaling), of wil je een melding *deze tekst heeft nog geen Engelse versie*?
3. **Inactiviteit:** is 3 minuten goed?
4. **Android-app:** later dezelfde bewerkmodus in de app (de editor-kern is daar al geschikt voor), of blijft de app
   met de generator en de QR-code werken?

De merkregel geldt: geen namen van de leverancier of het moederbedrijf in de bewerkmodus.
