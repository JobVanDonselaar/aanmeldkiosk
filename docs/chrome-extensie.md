# Aanmeldkiosk op een Windows-tablet (Chrome-extensie)

Voor oudere Windows 10-tablets (bijvoorbeeld een Surface) bestaat Aanmeldkiosk ook als
**Chrome-extensie**. Je ziet dezelfde aanmeldpagina schermvullend, met dezelfde aanpassingen,
hetzelfde zelfherstel en dezelfde PIN-beveiliging als in de app. Instellingen doe je in de browser
zelf: je past het aanmeldscherm aan op het scherm zelf (*bewerkmodus*), of met de generator.

> **Status:** de extensie (id `jaifgeppkfmefpojffmgnkamobaebkbj`) is ingediend in de Chrome Web Store als *niet vermeld* en wacht op
> beoordeling. Zodra hij is goedgekeurd, installeert het Chrome-beleid hem via de Web Store. Tot die tijd
> laad je hem uitgepakt (zie [Installeren](#installeren)); dat is alleen bedoeld om te testen.

## Wat heb je nodig?

- Een Windows 10-tablet met **Home** of Pro, aangesloten op stroom en wifi.
- **Geen S-modus.** Een tablet in S-modus draait geen Chrome. Schakel eerst uit S-modus (gratis,
  eenmalig, via de Microsoft Store: zoek *Uit S-modus overschakelen*).
- **Google Chrome**, voor alle gebruikers geïnstalleerd.
- Een beheer-PIN (4 tot 12 cijfers). Het adres van de aanmeldfunctie ligt vast (`https://aanmeldfunctie.exquise.nl/`); de extensie werkt nergens anders en heeft er geen instelling voor.
- Het pakket met de map `windows` (scripts) en, om automatisch aan te melden, het gratis
  programma *Autologon* van Microsoft Sysinternals.

Windows 10 krijgt sinds oktober 2025 geen gewone updates meer. Chrome blijft Windows 10 nog een
tijd ondersteunen; vervang de tablet op tijd als Chrome dat stopt.

## Hoe het werkt (kort)

| Laag | Doet |
|---|---|
| **Windows** (voorbeeldmodus en wizard via `windows\Aanmeldkiosk-Windows.cmd`, of met de hand) | twee lokale accounts, automatisch aanmelden, een bewaker die Chrome binnen ± 3 seconden herstart, sneltoetsen en Taakbeheer uit, scherm altijd aan |
| **Chrome-beleid** | installeert de extensie vanzelf, camera aan voor de aanmeldsite (alleen via dit beleid; de extensie zelf regelt de camera niet), geen incognito of gastprofiel, geen bestandskiezer |
| **Extensie** | past de pagina aan, bewerkmodus op het scherm, herstelt storingen, beheermenu met PIN, instellingen, logboek |

## Installeren

1. **Voorbeeldmodus starten.** Dubbelklik in de map `windows` op **`Aanmeldkiosk-Windows.cmd`**. Dat vraagt **geen** beheerdersrechten en
   start de **voorbeeldmodus**: een uitleg dat dit suggesties zijn voor wat een systeembeheerder op de tablet kan aanpassen, wat de extensie
   zelf al doet, en per onderdeel de handmatige stappen (waar je klikt, registerwaarden, commando's) met een knop *Kopieer*. Aan het eind
   sla je het overzicht op als `.md`/`.txt` (bijvoorbeeld op het bureaublad) om aan je systeembeheerder te geven. In deze modus staat bovenaan
   *Er wordt niets aangepast*; hij leest de installatielogica niet in en wijzigt niets op de pc. De inhoud komt uit
   [windows-handmatig.md](windows-handmatig.md). (PowerShell draait alleen voor dit ene proces met `-ExecutionPolicy Bypass`. Staat er een
   melding dat het bestand is geblokkeerd: rechtsklik op het zip-bestand > Eigenschappen > *Deblokkeren* en pak opnieuw uit.)

   **Automatisch laten toepassen (niet prominent, liever door een systeembeheerder):** kies in de voorbeeldmodus
   **Herstarten met beheerdersrechten...**. Je krijgt eerst een waarschuwing dat dit niet is getest op echte tablets en je moet
   bevestigen; pas daarna vraagt Windows om beheerdersrechten (UAC) en start de installatiewizard, met bovenaan dezelfde waarschuwing.
   Weiger je UAC, dan blijft de voorbeeldmodus open.
2. **Onderdelen kiezen.** De wizard toont een vinkje per onderdeel, met korte uitleg en wat je systeembeheerder het anders
   zelf kan regelen: accounts *Beheer* en *Kiosk*, automatisch aanmelden (met Autologon van Sysinternals; download het zelf), Chrome-beleid,
   bewaker (streng of normaal), beperkingen van het Kiosk-account en energie-instellingen. Alles staat standaard aan; de bewaker,
   de beperkingen en automatisch aanmelden hebben het Kiosk-account nodig (de wizard waarschuwt). Kies op de samenvatting
   eventueel **Alleen tonen (proefdraai)** om eerst te zien wat er zou gebeuren.
3. **Extensie.** Zodra de extensie is goedgekeurd in de Web Store, installeert het Chrome-beleid hem vanzelf (standaard het store-id). Tot die tijd
   (alleen testen, met de opdrachtregelvariant en `-MetTestId`): open in Chrome `chrome://extensions`, zet *Ontwikkelaarsmodus* aan, kies
   *Uitgepakte extensie laden* en wijs de map `chrome-extensie` aan. Het id is dan het test-id `pkjddnmbfigellnjbcgnklnebobolefg`. Doe dit in het
   profiel van *Kiosk* (meld je daarvoor eenmaal aan als *Kiosk*); een uitgepakte extensie is per profiel en geeft in Chrome een waarschuwing.

   **Zonder menu, voor automatisch uitrollen** (PowerShell als administrator in de map `windows`):

   ```powershell
   .\installeer-kiosk.ps1 -AutologonPath C:\Tools\Autologon.exe
   .\installeer-kiosk.ps1 -Onderdelen Accounts,ChromeBeleid -Stil -AdminPassword (Read-Host -AsSecureString)
   .\installeer-kiosk.ps1 -Lijst
   ```

   Zonder `-Onderdelen` worden alle onderdelen gedaan; `-Mode normaal` kiest de normale stand, `-Stil` stelt geen vragen,
   `-DryRun` wijzigt niets en toont alleen wat er zou gebeuren, `-Lijst` toont de onderdelen met uitleg.
   De installatie houdt in het register bij wat er is gezet (`HKLM\SOFTWARE\Aanmeldkiosk\Geinstalleerd`).

   **Mag je geen scripts draaien, of regelt je beheerder een deel zelf?** Alle onderdelen zijn met de hand of via
   Groepsbeleid/Intune in te stellen: zie **[windows-handmatig.md](windows-handmatig.md)**. Het minimum is het Chrome-beleid plus Chrome
   automatisch in `--kiosk` laten starten en herstarten.
4. **Handmatig nog:** *Draaivergrendeling* aan, *Tabletmodus* uit, actieve uren voor Windows Update
   (bijvoorbeeld 6:00 tot 22:00) en het aanraaktoetsenbord. Start de tablet opnieuw op: hij meldt
   vanzelf aan als *Kiosk* en Chrome start schermvullend op het startadres.
5. **Eerste instelling.** Tik vijf keer in de hoek linksonder van de pagina (zoals in de app) of druk Ctrl+Shift+K
   (met toetsenbord): de **bewerkmodus** opent. Is er nog geen PIN, dan opent hij direct; kies dan eerst een PIN in het
   beheermenu (*Beheer* > *Start en PIN*) of importeer een configuratie. Zie [Instellingen aanpassen](#instellingen-aanpassen).

### Streng of normaal

| | **Streng** (standaard) | **Normaal** |
|---|---|---|
| Bureaublad | geen: de bewaker is de shell van *Kiosk*, er is geen Verkenner | Verkenner blijft de shell |
| Taakbalk, Start, Actiecentrum, randvegen | niet aanwezig | zoveel mogelijk uit via beleid |
| Aanbevolen | ja | alleen als streng op dit toestel niet werkt |

De strenge stand is op Windows 10 Home de beste vergrendeling, maar werkt per toestel: test hem
op de eerste tablet voordat je meer tablets inricht.

## Instellingen aanpassen

### Bewerkmodus (hoofdroute)

Je past het aanmeldscherm aan op de tablet zelf, op het scherm zelf.

1. **Openen.** Tik vijf keer in de hoek linksonder, druk Ctrl+Shift+K, of kies de extensieknop in de werkbalk (gewone Chrome).
2. **PIN.** Voer de beheer-PIN in (is er geen PIN ingesteld, dan opent de bewerkmodus direct). Na 60 seconden zonder aanraking
   op het PIN-scherm gaat de tablet terug naar het aanmeldscherm.
3. **Scherm kiezen.** Bovenaan staan alle schermen: Startscherm, QR-code, Geboortedatum, Geslacht, Aangemeld, Niet gevonden,
   Te laat, Niet compleet en Foutpagina. Onderaan lopen pijltjes ze een voor een door. Het zijn nabootsingen: je ziet
   ze ook zonder echte afspraak, en knoppen op de pagina navigeren niet.
4. **Tikken om te bewerken.** Tik op een tekst om hem te typen. Tik op een knop of regel om hem te tonen of te verbergen
   (verborgen onderdelen blijven grijs zichtbaar, met het label *Verborgen*). Het paneel rechts heeft *Stijl*, *Indeling*,
   *Talen*, *Alle teksten* en *Beheer*.
5. **Opslaan.** Tik op **Opslaan**: je ziet de lijst met wijzigingen en bevestigt. Dit wordt meteen de vaste weergave; de
   tablet gaat terug naar het aanmeldscherm. **Annuleren** gooit alles weg (na bevestiging als er wijzigingen zijn).

![Tekst bewerken op het aanmeldscherm](img/bewerkmodus/bewerkmodus-1-bewerken-1280x800.png)

![Stijl kiezen](img/bewerkmodus/bewerkmodus-3-stijl-1280x800.png)

**Inactiviteit.** Na 3 minuten zonder aanraking verschijnt een aftelling van 30 seconden; tik op *Verder bewerken* om door
te gaan. Anders sluit de bewerkmodus zonder op te slaan.

**Beheermenu.** Alles wat geen vormgeving is (PIN, herladen, cache wissen, Chrome herstarten, importeren, logboek, info)
staat onder *Beheer* in de bewerkmodus. Niet-opgeslagen wijzigingen gaan verloren als je naar het beheermenu gaat (je krijgt eerst
een vraag). *Taalinstelling bewaken* en *Altijd originele weergave* staan in beheer onder *Herstel*.

### Tweede route: generator en importeren

- **Direct vanuit de generator.** Open de [generator](https://jobvandonselaar.github.io/aanmeldkiosk/qr/)
  **in Chrome op de tablet**, pas alles aan en kies bij de QR-code op **Toepassen in deze browser**. De
  extensie vraagt daarna op de kiosktab om de PIN en laat zien wat er verandert. Staat de
  extensie niet in die browser, dan meldt de generator dat. De generator probeert eerst het Web Store-id en daarna het test-id; onder *Extensie-id* kun je een ander id invullen.
- **Importeren in beheer:** plak de AK1-tekst of de setup-link, of scan de QR-code met de camera.
  Een bestand kiezen kan niet (de bestandskiezer staat uit).
- **Omgekeerd:** in beheer opent *Openen in generator* de huidige instellingen in de generator.
- Instellingen die op Windows niet gelden (`home`, `lockTask`, `orientation`) worden genegeerd, met melding.

## Dagelijks gebruik

Patiënten zien alleen de aanmeldpagina. Haperingen herstelt de extensie zelf (herladen, daarna
sitegegevens wissen, storingsscherm bij langdurige storing). Sluit iemand Chrome (bijvoorbeeld
met Alt+F4), dan start de bewaker hem binnen ± 3 seconden opnieuw.

### Kiosk verlaten (beheer)

Er is geen knop meer om de kiosk te verlaten: de extensie heeft daarvoor geen hulpscript meer.

1. Druk **Ctrl+Alt+Del** (met een toetsenbord; op een tablet: Windows-knop + aan/uit).
2. Kies **Afmelden** en meld je aan op het account **Beheer**. (**Gebruiker wisselen** werkt ook; de kiosk
   blijft dan op de achtergrond draaien.)
3. Klaar met werken? Start de tablet opnieuw op via Windows (Start of het aanmeldscherm, rechtsonder de aan/uit-knop).
   Dan meldt Windows *Kiosk* vanzelf weer aan en start de kiosk.

Na *Afmelden* blijft het aanmeldscherm staan tot iemand zich aanmeldt of de tablet opnieuw opstart.

In het beheermenu (bewerkmodus > *Beheer*) staat nog **Chrome herstarten**: de extensie sluit alle Chrome-vensters en de bewaker
start Chrome binnen enkele seconden opnieuw.

### Terug naar normaal gebruik als je er niet in komt

Houd tijdens het opstarten **Shift** ingedrukt op het aanmeldscherm en meld je aan als *Beheer*.

## Verwijderen

Meld je aan als *Beheer* en dubbelklik in de map `windows` op **`Verwijderen.cmd`**. De wizard stelt voor wat de installatie heeft gezet
(het register houdt dat bij) en ruimt alleen de gekozen onderdelen op; een oude installatie zonder administratie ruimt hij helemaal op.
Het Kiosk-account verwijderen is een apart vinkje (standaard uit). Zonder menu: `.\verwijder-kiosk.ps1 [-Onderdelen Bewaker,Beperkingen] [-AccountsVerwijderen] [-Stil] [-DryRun]`.
Daarna start je de tablet opnieuw op.

## Wat de vergrendeling niet kan

Windows 10 Home kent geen echte kiosk-functie. Er blijft dus een rest over:

- **Alt+F4, Ctrl+W:** sluiten van Chrome kan niet worden geblokkeerd; de bewaker start hem binnen ± 3 s weer.
- **Ctrl+Alt+Del** (op een tablet: Windows-knop + aan/uit): blijft werken; *Afmelden* en *Gebruiker wisselen* kunnen. Taakbeheer, vergrendelen en wachtwoord wijzigen zijn uit.
- **Aan/uit-knop:** gedrag ingesteld op *niets doen*, de tablet is wel uit te zetten door ingedrukt te houden.
- **Schermstand:** de instelling `orientation` werkt niet; gebruik de Windows-draaivergrendeling.
- **Bestandskiezer uit:** importeren gaat via plakken, QR-camera of de generator.

## Problemen

| Symptoom | Wat te doen |
|---|---|
| Chrome start niet | Staat het startadres goed (`HKLM\SOFTWARE\Aanmeldkiosk\StartUrl`)? Kijk in `%LOCALAPPDATA%\Aanmeldkiosk\watchdog.log` van het account *Kiosk* |
| Extensie niet aanwezig in Chrome | Controleer `chrome://policy` en `chrome://extensions`; het beleid werkt alleen na een herstart van Chrome |
| De bewerkmodus sluit vanzelf | Na 3 minuten zonder aanraking (met 30 s aftelling). Opnieuw openen en door; niet-opgeslagen wijzigingen zijn dan weg |
| Ctrl+Shift+K of de hoek opent geen beheermenu meer | Klopt: sinds 1.1.0 opent dat de bewerkmodus. Het beheermenu staat daarin onder *Beheer* |
| Er is geen knop *Kiosk verlaten* of *Tablet herstarten* | Klopt: sinds 1.0.2 gaat dat via Ctrl+Alt+Del > Afmelden (zie *Kiosk verlaten*) |
| De camera vraagt om toestemming | Draai het installatiescript opnieuw: het zet het beleid `VideoCaptureAllowedUrls` voor de aanmeldsite |
| *Toepassen in deze browser* zegt "extensie niet gevonden" | De generator draait niet in dezelfde Chrome als de extensie, of het extensie-id wijkt af |
