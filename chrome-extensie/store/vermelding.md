# Chrome Web Store: invulvelden (Aanmeldkiosk 1.0.0)

Alles hieronder is bedoeld om te kopiëren in het Developer Dashboard. De tekst volgt `manifest.json`;
wijzigt het manifest (permissies, hosts), pas dan de onderbouwing hier aan.

## Winkelvermelding

| Veld | Waarde |
|---|---|
| Naam | Aanmeldkiosk |
| Taal | Nederlands (nl) |
| Categorie | Tools |
| Korte beschrijving (≤ 132 tekens) | `Kioskmodus voor een aanmeldscherm op een tablet: pagina-aanpassingen, zelfherstel bij storingen en beheer met PIN.` (116 tekens) |
| Privacybeleid-URL | https://jobvandonselaar.github.io/aanmeldkiosk/privacy-extensie.html |
| Zichtbaarheid | **Niet vermeld** (Unlisted): alleen bereikbaar via de directe link; wordt geïnstalleerd via Chrome-beleid (`ExtensionInstallForcelist`) |
| Regio's | Alle regio's (of alleen Nederland; maakt voor een niet-vermelde extensie niet uit) |
| Prijs | Gratis |
| Homepage | https://github.com/JobVanDonselaar/aanmeldkiosk |
| Ondersteuning (support) | https://github.com/JobVanDonselaar/aanmeldkiosk/issues |
| Extensie-id | `jaifgeppkfmefpojffmgnkamobaebkbj` (toegekend door de Web Store; de zip heeft geen `key`. Het test-id `pkjddnmbfigellnjbcgnklnebobolefg` hoort alleen bij de uitgepakte versie) |

### Lange beschrijving

```
Aanmeldkiosk maakt van een Windows-tablet (bijvoorbeeld een Surface met Windows 10) een aanmeldzuil
voor een praktijk of wachtkamer. De aanmeldpagina vult het hele scherm en de tablet zorgt zelf dat dat zo blijft.

Wat doet de extensie?
• Past de aanmeldpagina aan: huisstijl, teksten, talen, een groter toetsenbord en een eenvoudiger geboortedatumveld.
• Herstelt zichzelf: bij een storing of vastgelopen pagina herlaadt de extensie, wist zo nodig de sitegegevens en toont een duidelijk storingsscherm als niets helpt.
• Houdt de zuil schoon: na een periode zonder gebruik gaat de pagina terug naar het beginscherm en 's nachts volgt onderhoud.
• Houdt het scherm aan en laat de camera alleen toe voor de ingestelde aanmeldpagina.
• Beheer met PIN: sneltoets Ctrl+Shift+K opent het beheermenu met acties, instellingen en een logboek.
• Instellingen importeren via een QR-code, tekst of link, of centraal laten beheren via Chrome-beleid.

Voor wie?
Voor beheerders van tablets die een vaste aanmeldpagina tonen. De extensie is bedoeld om samen met de
meegeleverde Windows-scripts en Chrome-beleid te worden geïnstalleerd; de handleiding staat op
https://github.com/JobVanDonselaar/aanmeldkiosk.

Privacy
De extensie verzamelt geen persoonsgegevens en stuurt niets naar de maker. Instellingen, PIN (alleen als hash)
en logboek blijven op de tablet. Geen analyse of advertenties.

Let op: de extensie is niet verbonden aan of goedgekeurd door de aanbieder van de aanmeldpagina.
```

## Tabblad Privacy

### Enig doel (single purpose)

```
Een Windows-tablet met Chrome als kiosk laten werken voor een vaste aanmeldpagina: de pagina aanpassen,
bij storingen automatisch herstellen en het beheer met een PIN beveiligen.
```

### Onderbouwing per permissie (letterlijk uit het manifest)

| Permissie | Onderbouwing (plakken in het veld) |
|---|---|
| `storage` | Bewaart de instellingen, de PIN-hash en het logboek lokaal op de tablet, en leest instellingen uit het beheerbeleid van Chrome (managed schema). |
| `alarms` | Plant periodieke taken: nachtonderhoud, terugkeren naar het beginscherm na inactiviteit, het periodiek ophalen van online instellingen en de updatecontrole. |
| `scripting` | Voert op de aanmeldpagina de aanpassingen uit (stijl, teksten, talen) en wist bij herstel de sessieopslag van die pagina. |
| `tabs` | Houdt de kiosktab in de gaten: herladen, terugbrengen naar het startadres en opnieuw aanmaken als de tab vastloopt of weggaat. |
| `webNavigation` | Herkent mislukte navigaties en Chrome-foutpagina's (bijvoorbeeld geen verbinding of een crash) zodat de herstelstappen automatisch starten. |
| `browsingData` | Wist bij een storing de cache en de sitegegevens van uitsluitend de aanmeldsite (en bij een beheeractie desgewenst alles), als stap in het zelfherstel. |
| `contentSettings` | Zet de camera toe voor alleen het adres van de aanmeldpagina, zodat er op de zuil geen toestemmingsvraag verschijnt. |
| `power` | Houdt het scherm aan zodat de zuil niet in slaapstand gaat. |
| `idle` | Herkent dat de tablet na een vergrendeling of slaapstand weer actief is, zodat de pagina vers wordt geladen. |
| `nativeMessaging` | Praat met een klein lokaal hulpscript van de beheerder op dezelfde tablet voor *Kiosk verlaten*, *Chrome herstarten* en *Tablet herstarten*. Alleen deze extensie mag dat script aanroepen. |

### Onderbouwing host-permissies

| Host | Onderbouwing |
|---|---|
| `https://*/*` | Het adres van de aanmeldpagina verschilt per praktijk en is vooraf niet bekend. De extensie moet op dat ene, door de beheerder ingestelde adres de pagina kunnen aanpassen en herstellen, de camera toestaan en sitegegevens wissen. Het inhoudsscript doet niets tot de service worker meldt dat dit de kiosktab is; in andere tabs blijft het inactief. Ook nodig om periodiek een door de praktijk opgegeven instellingenbestand op te halen. |

Bijbehorende contentscripts: `https://*/*` (kioskscript, blijft inactief tot de service worker de tab als kiosktab aanwijst) en
`https://login.microsoftonline.com/*` (optioneel vooraf invullen van de gebruikersnaam als de aanmeldpagina
via die inlogpagina loopt; er wordt geen wachtwoord ingevuld of gelezen).

`externally_connectable` (`jobvandonselaar.github.io`, `qr.vandonselaar.nl`): de instelpagina
(generator) kan instellingen naar de extensie sturen met de knop *Toepassen in deze browser*.

### Externe code

**Nee, ik gebruik geen externe code.** Alle JavaScript zit in het pakket. (De extensie haalt wel een
instellingenbestand op als gegevens, maar voert dat nooit als code uit.)

### Gegevensgebruik (Data usage)

Vink aan welke gegevens de extensie **verzamelt**; "verzamelen" is hier: verzenden naar een server of buiten het apparaat gebruiken.

| Categorie | Aanvinken? |
|---|---|
| Persoonlijk identificeerbare informatie | Nee |
| Gezondheidsinformatie | Nee |
| Financiële en betalingsinformatie | Nee |
| Verificatiegegevens | Nee (de PIN wordt alleen als hash lokaal bewaard) |
| Persoonlijke communicatie | Nee |
| Locatie | Nee |
| Webgeschiedenis | Nee |
| Gebruikersactiviteit | Nee |
| Website-inhoud | Nee (de pagina wordt lokaal aangepast, niet verzameld) |

Alle drie de verklaringen onderaan aanvinken:
- Ik verkoop of deel geen gebruikersgegevens aan derden, behalve de goedgekeurde gebruiksscenario's.
- Ik gebruik of draag gebruikersgegevens niet over voor doeleinden die niet bij het enige doel van het item horen.
- Ik gebruik of draag gebruikersgegevens niet over om kredietwaardigheid of leningen te bepalen.

## Afbeeldingen (in deze map)

| Bestand | Gebruik |
|---|---|
| `screenshot-1-beheer.png` (1280×800) | Screenshot: eerste start (PIN kiezen, startadres) |
| `screenshot-2-instellingen.png` (1280×800) | Screenshot: beheermenu met acties |
| `screenshot-3-aanmeldpagina.png` (1280×800) | Screenshot: testpagina in kioskweergave (nagebouwde pagina, geen echte site) |
| `promotegel-440x280.png` | Kleine promotietegel (verplicht) |

Het pictogram van 128×128 komt uit het pakket zelf (`icons/`, door de integratiesessie). De grote
promotietegel (1400×560) is optioneel en niet gemaakt.

## Stap voor stap uploaden

1. Bouw het zip-pakket (`chrome-extensie\bouw.ps1`; het zip staat daarna in `chrome-extensie\dist\chrome\`) en controleer dat `manifest.json` in de **wortel** van het zip staat.
2. Ga naar https://chrome.google.com/webstore/devconsole en log in met het ontwikkelaarsaccount (eenmalig 5 USD registratiekosten; zet tweestapsverificatie aan).
3. *Nieuw item* → zip uploaden. Het id wordt door de store toegekend (`jaifgeppkfmefpojffmgnkamobaebkbj`); de zip bevat geen `key`.
4. Tabblad **Store-vermelding**: vul naam, korte en lange beschrijving, categorie en taal in; upload de screenshots, de promotegel en het pictogram.
5. Tabblad **Privacy**: enig doel, permissie-onderbouwing, externe code *nee*, gegevensgebruik en de privacy-URL hierboven.
6. Tabblad **Distributie**: Zichtbaarheid **Niet vermeld**, prijs gratis, regio's naar keuze.
7. Optioneel: *Handmatig publiceren* aanzetten, zodat je na goedkeuring zelf op publiceren drukt.
8. *Indienen voor beoordeling*. Beoordeling duurt meestal enkele dagen; breed hostbereik (`https://*/*`) kan een extra controle geven, dus de onderbouwing hierboven moet kloppen.
9. Na goedkeuring: kopieer de directe link en het id. Het id staat al in het Chrome-beleid (`ExtensionInstallForcelist`) in de Windows-scripts; de update-URL is die van de Web Store.
10. Documentatie bijwerken: in `docs/chrome-extensie.md` de regel "staat nog niet in de Chrome Web Store" aanpassen.
