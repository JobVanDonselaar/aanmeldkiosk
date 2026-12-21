# Chrome Web Store: invulvelden (Aanmeldkiosk 1.3.0)

Alles hieronder is bedoeld om te kopiëren in het Developer Dashboard. De tekst volgt `manifest.json`;
wijzigt het manifest (permissies, hosts), pas dan de onderbouwing hier aan.

## Winkelvermelding

| Veld | Waarde |
|---|---|
| Naam | Aanmeldkiosk |
| Taal | Nederlands (nl) |
| Categorie | Tools |
| Korte beschrijving (≤ 132 tekens) | zie blok hieronder (120 tekens) |
| Privacybeleid-URL | https://jobvandonselaar.github.io/aanmeldkiosk/privacy-extensie.html |
| Zichtbaarheid | **Niet vermeld** (Unlisted): alleen bereikbaar via de directe link; wordt geïnstalleerd via Chrome-beleid (`ExtensionInstallForcelist`) |
| Regio's | Alle regio's (of alleen Nederland; maakt voor een niet-vermelde extensie niet uit) |
| Prijs | Gratis |
| Homepage | https://github.com/JobVanDonselaar/aanmeldkiosk |
| Website-URL van de vermelding (dashboard) | https://jobvandonselaar.github.io/aanmeldkiosk/qr/ (dezelfde URL staat als laatste regel in de beschrijving) |
| Ondersteuning (support) | https://github.com/JobVanDonselaar/aanmeldkiosk/issues |
| Extensie-id | `jaifgeppkfmefpojffmgnkamobaebkbj` (toegekend door de Web Store; de zip heeft geen `key`. Het test-id `pkjddnmbfigellnjbcgnklnebobolefg` hoort alleen bij de uitgepakte versie) |

### Korte beschrijving (samenvatting, 120 tekens)

```
Zet een Windows-tablet om in een aanmeldzuil: één klik instellen vanuit de generator, zelfherstel en beheer met een PIN.
```

### Lange beschrijving (1061 tekens, platte tekst)

```
Aanmeldkiosk maakt van een Windows-tablet een aanmeldzuil voor een praktijk of wachtkamer. Na het installeren opent de aanmeldpagina meteen, zoals hij is. Hij blijft altijd open en herstelt zichzelf bij storingen.

Zo stel je hem in:
1. Installeer de extensie: de aanmeldpagina opent vanzelf.
2. Tik 5 keer in de hoek linksonder (of Ctrl+Shift+K) en kies een PIN van 4 cijfers.
3. Zet in het menu "Altijd volledig scherm" aan op de aanmeldtablet.
4. Optioneel: open de generator voor eigen stijl, teksten en talen, of scan een instel-QR-code.

• Herlaadt bij storingen, ruimt 's nachts op en houdt het scherm aan
• Altijd volledig scherm, ook na een herstart
• Instellen in één keer vanuit de online generator, met "Toepassen in deze browser" en Ongedaan maken
• Neemt instellingen en logo van de aanmeldsite over in het voorbeeld
• Groen icoon als eigen instellingen actief zijn

Voor wie: beheerders van tablets met een vaste aanmeldpagina.

Geen gegevens verzameld; niet verbonden aan de aanbieder van de aanmeldpagina.

Generator: https://qr.vandonselaar.nl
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
| `browsingData` | Wist bij een storing de cache en de sitegegevens van uitsluitend de aanmeldsite (en bij een beheeractie desgewenst alles), als stap in het zelfherstel. |
| `power` | Houdt het scherm aan zodat de zuil niet in slaapstand gaat. |
| `idle` | Herkent dat de tablet na een vergrendeling of slaapstand weer actief is, zodat de pagina vers wordt geladen. |

### Onderbouwing host-permissies

| Host | Onderbouwing |
|---|---|
| `https://aanmeldfunctie.exquise.nl/*` | Het vaste domein van de aanmeldfunctie, de enige site waarop de extensie werkt. De extensie moet op dat domein de pagina kunnen aanpassen en herstellen, de kiosktab kunnen herladen of naar het startadres sturen, een Chrome-foutpagina op dat domein herkennen en sitegegevens wissen. Het inhoudsscript doet niets tot de service worker meldt dat dit de kiosktab is; in andere tabs blijft het inactief. Het adres is vast in de code en niet instelbaar. |

Bijbehorend contentscript: `https://aanmeldfunctie.exquise.nl/*` (kioskscript, blijft inactief tot de service worker de tab als kiosktab aanwijst). Er is geen contentscript op inlogpagina's; de extensie vult nooit een gebruikersnaam of wachtwoord in.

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

Alle screenshots zijn 1280×800, 24-bit PNG zonder alfakanaal, met nepgegevens ("De Linde", "Wachtkamer").

| Bestand | Toont |
|---|---|
| `screenshot-1-generator.png` | Generator met de uitleeskaart "Extensie actief" (instellingen en logo van de aanmeldsite) en het paneel Algemeen open |
| `screenshot-3-staand.png` | Generator in staande stand, met de knop "Echte site staand bekijken" linksonder |
| `screenshot-4-aangemeld-voorbeeld.png` | Voorbeeld van het scherm "U bent aangemeld" in de accentkleur, met het paneel Stijl open |
| `screenshot-5-android-tablet.png` | Paneel Android-tablet: Microsoft-account, scherm vastzetten, als startscherm, updates melden |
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
8. *Indienen voor beoordeling*. Beoordeling duurt meestal enkele dagen; het hostbereik is beperkt tot één vast domein, dus een extra controle op breed hostbereik is niet te verwachten.
9. Na goedkeuring: kopieer de directe link en het id. Het id staat al in het Chrome-beleid (`ExtensionInstallForcelist`) in de Windows-scripts; de update-URL is die van de Web Store.
10. Documentatie bijwerken: in `docs/chrome-extensie.md` de regel "staat nog niet in de Chrome Web Store" aanpassen.

