# Aanmeldkiosk op een Windows-tablet (Chrome-extensie)

> **Testversie: nog niet ondersteund door de standaard helpdesk.** Vragen of hulp? Neem contact op met
> **Job van Donselaar**, niet met de helpdesk.
>
> Werkt alles goed, dan volgt mogelijk later publicatie in de officiële store.

> **Let op:** de standaard is de **Android-app** (zie de [README](../README.md#in-5-minuten-klaar)). Een Windows-tablet is minder
> gangbaar voor een aanmeldzuil; kies deze route alleen als de tablet er al is. De generator voor aanvullende
> instellingen werkt voor beide.

Voor oudere Windows 10-tablets (bijvoorbeeld een Surface) bestaat Aanmeldkiosk ook als
**Chrome-extensie**. Je ziet dezelfde aanmeldpagina schermvullend, met dezelfde aanpassingen,
hetzelfde zelfherstel en dezelfde PIN-beveiliging als in de app. Alle instellingen maak je in de
[generator](https://jobvandonselaar.github.io/aanmeldkiosk/qr/), net als bij Android. Op de tablet zelf staat
alleen een klein menu met PIN: instellingen toepassen, een paar acties en het logboek.

> **Status:** de extensie (id `jaifgeppkfmefpojffmgnkamobaebkbj`) staat in de Chrome Web Store als *niet vermeld*:
> versie 1.1.0 is gepubliceerd; 1.2.0 (klein menu, geen bewerkmodus meer) is ingediend ter beoordeling. 1.3.0 (aanmeldsite altijd open, groen icoon, generator achter de PIN, siteinstellingen uitlezen) is in ontwikkeling. 1.6.0: eerste start toont de originele aanmeldsite; na de eerste PIN opent de generator. Het Chrome-beleid installeert hem via de Web Store.
> Uitgepakt laden (zie [Installeren](#installeren)) is alleen bedoeld om te testen.

## Wat heb je nodig?

- Een Windows 10-tablet met **Home** of Pro, aangesloten op stroom en wifi.
- **Geen S-modus.** Een tablet in S-modus draait geen Chrome. Schakel eerst uit S-modus (gratis,
  eenmalig, via de Microsoft Store: zoek *Uit S-modus overschakelen*).
- **Google Chrome**, voor alle gebruikers geïnstalleerd.
- Een beheer-PIN (4 cijfers). Het adres van de aanmeldfunctie ligt vast (`https://aanmeldfunctie.exquise.nl/`); de extensie werkt nergens anders en heeft er geen instelling voor.
- Het pakket met de map `windows` (scripts) en, om automatisch aan te melden, het gratis
  programma *Autologon* van Microsoft Sysinternals.

Windows 10 krijgt sinds oktober 2025 geen gewone updates meer. Chrome blijft Windows 10 nog een
tijd ondersteunen; vervang de tablet op tijd als Chrome dat stopt.

## Hoe het werkt (kort)

| Laag | Doet |
|---|---|
| **Windows** (voorbeeldmodus en wizard via `windows\Aanmeldkiosk-Windows.cmd`, of met de hand) | twee lokale accounts, automatisch aanmelden, een bewaker die Chrome binnen ± 3 seconden herstart, sneltoetsen en Taakbeheer uit, scherm altijd aan |
| **Chrome-beleid** | installeert de extensie vanzelf, camera aan voor de aanmeldsite (alleen via dit beleid; de extensie zelf regelt de camera niet), geen incognito of gastprofiel, geen bestandskiezer |
| **Extensie** | past de pagina aan, herstelt storingen, klein menu met PIN (instellingen toepassen, acties, logboek) |

## Eenvoudig: Windows-tablet met Chrome of Edge

Zonder script of beheerdersrechten; dit vervangt de oude werkwijze waarbij de aanmeldsite als app werd geïnstalleerd
(*Apps › Kiosk installeren*). Dat is niet meer nodig: de extensie opent de aanmeldsite zelf en houdt hem open.
Was die app al geïnstalleerd, verwijder hem dan eerst: zie [Eerdere installatie verwijderen](../README.md#eerdere-installatie-verwijderen).

1. **Extensie installeren.** Open `ext.vandonselaar.nl` (stuurt door naar de Chrome Web Store). Chrome: *Toevoegen aan Chrome*.
   Edge: eerst *Extensies uit andere winkels toestaan*, dan *Toevoegen aan Chrome*.
2. **Inloggen.** De aanmeldsite opent vanzelf, zoals hij is. Log eenmalig in en kies licentie, administratie en locatie.
3. **PIN.** Tik 5 keer linksonder (of Ctrl+Shift+K) en kies een PIN.
4. **Schermvullend starten (kioskstand).** Sluit de browser af en start hem voortaan met een snelkoppeling:
   Edge `"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --kiosk https://aanmeldfunctie.exquise.nl/ --no-first-run`, Chrome `"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk https://aanmeldfunctie.exquise.nl/ --no-first-run`.
   Chrome per gebruiker geïnstalleerd: `%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe` (of neem het pad uit *Doel* van de bestaande
   snelkoppeling). Meerdere gebruikers: snelkoppeling in `C:\Users\Public\Desktop` en `shell:common startup`; de extensie per gebruiker installeren.
5. **Eigen vormgeving (later, optioneel).** Begin met de aanmeldsite zoals hij is; pas als blijkt dat een aangepast scherm beter werkt, kies je in hetzelfde menu: **Generator openen** (`qr.vandonselaar.nl`, zonder tweede PIN-vraag)
   en daar *Toepassen in deze browser*, of **QR-code scannen** voor een code die elders is gemaakt.

Helemaal afgeschermd (automatisch aanmelden, schermvullend starten, geen andere vensters) gaat met de route hieronder.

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
   Zonder script: een snelkoppeling met `msedge.exe --kiosk https://aanmeldfunctie.exquise.nl/ --no-first-run` of `chrome.exe --kiosk https://aanmeldfunctie.exquise.nl/ --no-first-run`. Edge zonder
   `--edge-kiosk-type=fullscreen` (daarmee draait de extensie niet, waarschijnlijk door InPrivate). F11/Esc werken dan niet; Alt+F4 sluit de browser wel af.
4. **Handmatig nog:** *Draaivergrendeling* aan, *Tabletmodus* uit, actieve uren voor Windows Update
   (bijvoorbeeld 6:00 tot 22:00) en het aanraaktoetsenbord. Start de tablet opnieuw op: hij meldt
   vanzelf aan als *Kiosk* en Chrome start schermvullend op het startadres.
5. **Eerste instelling.** Tik vijf keer in de hoek linksonder van de pagina of druk Ctrl+Shift+K. Is er nog geen PIN, dan kies je er een;
   daarna kom je in het menu. Kies **Generator openen**, maak daar de instellingen en kies **Toepassen in deze browser** (zie
   [Instellingen aanpassen](#instellingen-aanpassen)).

### De PIN: precies 4 cijfers

Een nieuwe PIN is altijd **precies 4 cijfers**. Het toetsenblok toont 4 rondjes en controleert vanzelf na het vierde cijfer, zonder OK; bij *PIN instellen* springt het veld na 4 cijfers door naar *Herhaal de PIN*. Een PIN die al bestaat (bijvoorbeeld uit een QR-code of bestand van de Android-app) blijft werken, ook als die langer is: dan houdt het toetsenblok de OK-knop en laat het tot 12 cijfers toe. De extensie onthoudt alleen voor een hier ingestelde PIN dat die 4 cijfers is.

Na 5 foute pogingen volgt een pauze van 1 minuut, daarna steeds het dubbele (2, 4, 8, 16 en 30 minuten, daarna blijft het 30 minuten). De pauze blijft staan als de browser opnieuw start en geldt ook voor de PIN-vraag in de generator. Een juiste PIN zet de teller terug. Een willekeurige 4-cijferige PIN raden kost zo gemiddeld maanden; fysieke toegang tot het browserprofiel (de extensie verwijderen) valt hier buiten.

### Streng of normaal

| | **Streng** (standaard) | **Normaal** |
|---|---|---|
| Bureaublad | geen: de bewaker is de shell van *Kiosk*, er is geen Verkenner | Verkenner blijft de shell |
| Taakbalk, Start, Actiecentrum, randvegen | niet aanwezig | zoveel mogelijk uit via beleid |
| Aanbevolen | ja | alleen als streng op dit toestel niet werkt |

De strenge stand is op Windows 10 Home de beste vergrendeling, maar werkt per toestel: test hem
op de eerste tablet voordat je meer tablets inricht.

## Eerste keer en dagelijks: aanmeldsite altijd open (sinds 1.3.0)

**Altijd open, ook in gewone Chrome of Edge.** Na het installeren en bij elke start van de browser opent de extensie de aanmeldsite
(`https://aanmeldfunctie.exquise.nl/`) in een tabblad. Sluit iemand dat tabblad, dan opent de extensie het vanzelf opnieuw. Andere tabbladen blijven
gewoon bruikbaar (alleen in de schermvullende kioskstand worden ze gesloten).

**Vinkje *Aanmeldsite automatisch openen*** staat in het menu (standaard aan). Zonder PIN kan het niet uit; met PIN (het menu zit achter de PIN) wel.
Zet het uit op een computer waar je alleen de instellingen maakt en waar niet aangemeld wordt. De generator kan dit ook meesturen.

**Het icoon van de extensie** is **blauw**, en wordt **groen** zodra de aangepaste instellingen actief zijn op de aanmeldsite. Het blijft blauw als de
aanmeldsite niet open is, bij de originele weergave of als de aanpassingen tijdelijk uit staan.

**De eerste keer (sinds 1.6.0): de aanmeldsite zoals hij is.** Na het installeren opent de extensie meteen de aanmeldsite, zonder
welkomtabblad. Je ziet de site **origineel**: geen stijl, geen eigen teksten. Wel werken het zelfherstel en de extra robuuste werking. Pas als er
instellingen uit de generator, een QR-code, een bestand of het Chrome-beleid zijn toegepast (ze bevatten altijd een stijl), gaat de vormgeving aan
en wordt het icoon groen.

**PIN instellen en het menu (sinds 1.6.1).** Tik vijf keer in de hoek linksonder (of Ctrl+Shift+K, of de extensieknop). Zonder PIN vraagt het menu meteen
een **PIN van 4 cijfers**. Na *PIN opslaan* kom je in het **menu**; de generator opent niet meer vanzelf. Bovenaan staan:

- **Generator openen**: met een toegangstoken (geen tweede PIN-vraag) en de huidige instellingen; in een nieuw tabblad terwijl de kiosktab terug
  naar de aanmeldsite gaat, of in de schermvullende stand in de kiosktab zelf. Log op de aanmeldsite in en kies licentie, administratie en locatie
  als dat nog niet is gedaan; de generator leest dan de instellingen en het logo uit. Kies **Toepassen in deze browser**.
- **QR-code scannen** (webcam) voor een instel-QR-code die elders is gemaakt of geprint.
- Vinkje **Altijd volledig scherm (aanmeldtablet)**: zet het venster van de kiosktab schermvullend (zoals F11), bij het starten van de browser en
  telkens als iemand het met F11 uitzet. Het contentscript houdt F11 op de aanmeldpagina eerst tegen en vraagt direct de PIN (bericht `f11`), zodat het venster schermvullend blijft. Lukt dat niet (focus buiten de pagina): de extensie zet het na 30 ms terug (`windows.onBoundsChanged`) en toont het PINmenu (`?f11=1`);
  na een goede PIN gaat het venster alsnog uit volledig scherm. Ook na een PIN in het menu is het 5 minuten vrij (`sessie fullUnlockUntil`, bericht `unlockFull`); daarna zet de minuuttik het weer aan. Schermvullend is ook de vergrendelde stand:
  andere tabbladen en vensters gaan dicht. Standaard uit; alleen lokaal opgeslagen (`storage.local.fullscreen`), niet in de generator of QR.

Vanaf dat moment kom je in deze browser **nooit meer zonder PIN** bij het menu of de generator; zelf de generator openen vraagt wel de PIN.

**Generator achter de PIN.** Staat de extensie in de browser en heeft hij een PIN, dan vraagt de generator eerst om die PIN. De extensie controleert de PIN zelf
(met een pauze na te veel foute pogingen); de PIN of de hash gaat nooit naar de generator. Zonder extensie of zonder PIN is de generator gewoon open.
Dit geldt per tabblad: sluit je het tabblad, dan vraagt de generator de PIN opnieuw.

### Testen vanaf de harde schijf in Chrome of Edge

1. Draai `chrome-extensie\bouw.ps1` (vult `gen\`).
2. Open `chrome://extensions` (Edge: `edge://extensions`), zet **Ontwikkelaarsmodus** aan en kies **Uitgepakt laden**; wijs de map `chrome-extensie` aan.
3. Na een wijziging: menu van de extensie > **Info en logboek** > **Herladen vanaf schijf** (de extensie leest de bestanden opnieuw en de aanmeldsite staat meteen weer open). Uit de Web Store heet dezelfde knop **Nu bijwerken** en haalt een nieuwe versie op als die er is.
4. Gebruik niet tegelijk de Store-versie en de uitgepakte versie in hetzelfde profiel: beide openen de aanmeldsite. De uitgepakte versie heeft een ander id; de generator probeert het Store-id en daarna het test-id.

### Generator: extensie, siteinstellingen en logo

- **Linksboven** staat de status van de extensie. Is die er niet, dan staat er een groot blok met een knop **Extensie installeren** (Web Store). Vernieuw de pagina daarna; het blok verdwijnt vanzelf. Is de extensie er wel, dan is het een klein groen regeltje **Extensie actief** dat je kunt uitklappen.
- **De installatie-QR voor de Android-app** zit achter het icoontje naast *Instel-QR-code* (*App installeren op Android*) en klapt niet meer vanzelf open.
- **Siteinstellingen** worden automatisch uitgelezen zodra de extensie er is (en na een goede PIN); uitklappen toont ze met logo, kleur en de gekozen locatie, met **Opnieuw uitlezen**.
- **Het logo van de aanmeldsite** vult het voorbeeldlogo, alleen voor het voorbeeld (niet in de QR). Heb je zelf een voorbeeldlogo gekozen, dan overschrijft de generator dat niet maar biedt **Logo van de aanmeldsite gebruiken** aan.
- **Met de extensie** verdwijnen de bladwijzerblokken onderaan de zijbalk (*Site-instellingen openen* en *Echte site met jouw stijl*); een bladwijzer is niet nodig. De instellingen van de aanmeldsite open je dan via **Wijzigen op de aanmeldsite** in de uitleeskaart; die opent de instellingenpagina direct in het tabblad van de aanmeldsite. Zonder extensie blijven beide blokken zoals voorheen, met de bladwijzer.
- **Onderdelen verbergen** (1.3.2): de vinkjes QR en *Zoals in de aanmeldsite* (Tijdstip, Behandelaar, Kamer, Contactgegevens) werken echt. Uitgevinkt gaat als `hideSite` (`qr`, `time`, `doctor`, `room`, `contact`) mee in de config/QR en verbergt het onderdeel op de tablet (extensie en Android-app, via `enhancer.js`). Wat de aanmeldsite zelf uit heeft staan, is in de generator grijs en niet aan te zetten; verborgen terwijl de site het toont geeft een oranje waarschuwing. Zonder uitgelezen instellingen blijven de vinkjes bedienbaar. Geen nieuwe permissies.
- **Echte site staand bekijken** (1.3.1): knop onder het voorbeeld, zichtbaar als de extensie actief is. De extensie verhuist het bestaande kiosktabblad naar een popupvenster in staande tabletverhouding 10:16 (±90% van de beschikbare schermhoogte, gecentreerd; de generator geeft `screen.avail*` mee). Het toont wat nu op de site is toegepast. Sluiten kan met *Staand sluiten* of door het venster te sluiten; de kiosktab komt dan terug in een gewoon venster (altijd één kiosktab). Geen nieuwe permissies of hosts.

### Site-instellingen bijwerken in de generator

Pas je iets aan in de instellingen van de aanmeldsite (logo, kleur, tijdvak, welkomstbericht), dan leest de generator dat vanzelf opnieuw uit zodra je terugkeert naar het generator-tabblad (hooguit eens per 5 seconden). Er staat dan "Bijgewerkt om hh:mm" en wat er gewijzigd is. Met *Opnieuw uitlezen* doe je het zelf. Lukt uitlezen niet, dan staat er waarom, met een knop: aanmeldsite niet open (*Aanmeldsite openen*), nog niet ingelogd of geen licentie gekozen (*Naar de aanmeldsite*).

Het icoon van de extensie is groen als de eigen instellingen actief zijn. Is het blauw, dan zegt de tekst bij het icoon (muis erboven) waarom: nog geen PIN, aanmeldsite niet open, of originele weergave.

Het siteprofiel van de extensie is standaard de aanmeldfunctie. Een oude opgeslagen waarde "Gewone website" van vóór deze versie telt ook als aanmeldfunctie, tenzij het Chrome-beleid iets anders zegt. De generator zet een binnenkomend profiel "Gewone website" op de aanmeldfunctie terug zolang het adres de aanmeldfunctie is.

### Toepassen in deze browser

Heb je de PIN in de generator al ingevoerd (of kwam je er via de eerste start), dan past **Toepassen in deze browser** de instellingen **direct** toe: geen tweede PIN-vraag en geen menu. De aanmeldsite laadt opnieuw met de eigen instellingen, komt naar voren en het icoon wordt groen. De generator toont wat er is gewijzigd, met de knoppen **Ongedaan maken** (zet de vorige instellingen terug, één stap) en **Naar de aanmeldsite**. Zonder PIN-controle in de generator (andere computer, gescande QR) blijft het oude pad: het menu vraagt om de PIN en toont wat er verandert.

Er is altijd precies één tabblad met de aanmeldsite: *Aanmeldsite openen* in de generator hergebruikt dat tabblad.

**Technische onderdelen.** Onder de QR-code in de generator staan alleen QR, afdrukken, bestand en *Toepassen in deze browser*. Het extensie-id, de inhoud van de code en het aantal tekens zie je alleen met `?dev=1` achter het adres van de generator (voor test en beheer).

### Beheer-PIN in de instel-QR en tekst typen in het voorbeeld

**Zelfde PIN voor een andere tablet.** Is de PIN in de generator gecontroleerd, dan vraagt de generator de PIN-hash op bij de extensie (alleen de hash, nooit de PIN zelf). Bij *Beheer-PIN* staat dan *Zelfde PIN als deze computer*; met *Andere PIN* vul je zelf 4 cijfers in. De tablet die de QR scant krijgt dezelfde PIN en vraagt er bij het scannen geen nieuwe.

**Tekst typen waar hij staat.** Klik in het voorbeeld (bewerkmodus) op een tekst en typ meteen in die tekst, met dezelfde opmaak en grootte; een standaardtekst staat als gewone tekst in het veld. Enter of klikken ernaast is klaar, Esc gaat terug. De opties (aanmeldsite / weglaten / eigen tekst, *Standaardtekst terugzetten*, andere talen) staan in een paneel onder de tablet. Is de tekst gelijk aan de standaard of leeg, dan wordt niets eigens opgeslagen. Namen van de praktijk en locatie die van de aanmeldsite komen, blijven zichtbaar.

**Accentkleur in het voorbeeld.** Na het uitlezen gebruikt het voorbeeld de accentkleur van de aanmeldsite (alleen voor het voorbeeld, niet in de config of QR), tenzij je de praktijkkleuren zelf hebt uitgezet.

### Extensie installeren via de generator

De knop rechtsboven naast *Instel-QR-code* (*App of extensie installeren op een tablet*) heeft twee keuzes: **Android-tablet** (de app) en **Windows-tablet (Chrome of Edge)**. De keuze wordt onthouden. Bij Windows staat er een QR-code naar de extensie in de Chrome Web Store, een knop *Extensie installeren* en drie stappen: scan de code of open de link, kies *Toevoegen aan Chrome* (in Edge eerst *Extensies uit andere winkels toestaan*), en kies op het eerste scherm *Instel-QR-code scannen*.

De extensie staat in de Web Store als *niet vermeld*: de directe link (`https://chromewebstore.google.com/detail/aanmeldkiosk/jaifgeppkfmefpojffmgnkamobaebkbj`) werkt, maar zoeken in de Store vindt hem niet. Geef daarom altijd de link of de QR-code door.

### Site-instellingen in de generator

In het uitgeklapte blok staat een kaart met het logo, de gekozen locatie en administratie, het welkomstbericht, chips voor de instellingen (aan of uit met een groen of grijs bolletje) en tags voor de patiëntgegevens in beeld, met dezelfde namen als op de aanmeldsite (Accentkleur, Aanmelden met QR-code, Patiëntgegevens in beeld, Welkomstbericht). De generator wijzigt niets op de site: **Wijzigen op de aanmeldsite** opent de instellingen daar; kom daarna terug naar de generator, die leest het opnieuw uit. In het voorbeeld toont de kop de naam van de administratie en de gekozen locatie van de site (alleen voorbeeld, niet in de QR-code). De voorbeeld-opties QR, Tijdstip, Behandelaar, Kamer en Contactgegevens volgen de aanmeldsite (hint "volgt de aanmeldsite"); met de hand wijzigen kan, alleen voor het voorbeeld.

### Instellingen van de aanmeldsite overnemen

De aanmeldsite heeft eigen instellingen (kleur, logo, tijdvak, wat na het aanmelden in beeld komt, welkomstbericht). Die lees je uit als beginpunt voor je eigen instellingen. De extensie doet dat zelf, **alleen lezen**.

1. Open de aanmeldsite in deze browser en **log zelf in**. Kies zelf **licentie, administratie en de locatie waar de tablet staat**. Die locatie bepaalt het
   welkomstbericht na het aanmelden. (Druk op de aanmeldsite nooit op *Uitloggen* of *Opnieuw instellen* om dit te testen.)
2. Open de generator (voer zo nodig de PIN in). De instellingen worden vanzelf uitgelezen; klap linksboven *Extensie actief* uit (of kies **Opnieuw uitlezen**). Je ziet kleur, tijdvak, wat in beeld komt,
   WID-controle, QR-code, de **gekozen locatie** met zijn welkomstbericht; het logo komt in het voorbeeld.
3. Het menu van de extensie toont bovenaan ook welke **locatie** gekozen is.

Lukt het niet, dan staat er *Log in op de aanmeldsite en kies licentie en locatie* (of: open eerst de aanmeldsite in deze browser). De instellingen van de aanmeldsite zelf wijzig je
alleen op de aanmeldsite.

## Instellingen aanpassen

Je maakt de instellingen in de generator, niet op de tablet. Op de tablet staat alleen het menu.

### Het menu openen

- **Extensieknop** in de werkbalk van Chrome (gewone Chrome): het menu klapt open onder de knop.
- **Kioskmodus** (schermvullend, geen werkbalk): tik vijf keer in de hoek linksonder of druk Ctrl+Shift+K. Het menu opent
  dan als pagina in de kiosktab, met grote knoppen. *Sluiten* of na 3 minuten zonder aanraking gaat de tablet terug naar het aanmeldscherm.

Eerst vraagt het menu de **PIN** (met een pauze na te veel foute pogingen). Is er nog geen PIN, dan opent het menu direct en vraagt om er een in te stellen.

![Menu onder de extensieknop](img/menu-extensie/menu-popup.png)

![Menu als pagina in de kiosktab](img/menu-extensie/menu-pagina-acties.png)

### Wat staat er in het menu?

| Onderdeel | Doet |
|---|---|
| **Aanmeldsite automatisch openen** (vinkje) | standaard aan; uit alleen met PIN. Eronder staat de gekozen locatie op de aanmeldsite |
| **PIN aanpassen** | nieuwe PIN van 4 cijfers |
| **Instellingen toepassen** | toont wat de generator heeft doorgestuurd (*Toepassen in deze browser*) en wat er verandert; jij bevestigt. Ook **QR-code scannen** met de camera, voor een QR die elders is gemaakt of geprint. Onder de extensieknop opent scannen een tabblad (de camera past niet in de uitklapper) |
| **Originele weergave (10 min)** | de aanmeldsite zonder aanpassingen, daarna vanzelf terug |
| **Cache wissen**, **Sitegegevens wissen** | licentie en locatie blijven bewaard |
| **Menu van de aanmeldsite** | opent het menu van de aanmeldsite zelf |
| **Pagina herladen**, **Chrome herstarten** | herstarten sluit alle Chrome-vensters; de bewaker start Chrome binnen enkele seconden opnieuw |
| **Openen in generator** | de huidige instellingen in de generator |
| **Info en logboek** | versie, op updates controleren, logboek lezen of wissen |

### Instellingen toepassen

- **Direct vanuit de generator.** Open de [generator](https://jobvandonselaar.github.io/aanmeldkiosk/qr/)
  **in Chrome op de tablet**, pas alles aan en kies bij de QR-code op **Toepassen in deze browser**. De
  extensie zet een **1** op de knop en opent het menu (in de kiosk meteen in de kiosktab). Na de PIN zie je wat er verandert en
  kies je *Toepassen*. Staat de extensie niet in die browser, dan meldt de generator dat. De generator probeert eerst het Web Store-id en daarna het test-id; onder *Extensie-id* kun je een ander id invullen.
- **QR-code scannen** in het menu, voor een code die elders is gemaakt.
- Instellingen die op Windows niet gelden (`home`, `lockTask`, `orientation`) worden genegeerd, met melding.
- Plakken, tekst exporteren of de instellingen op de tablet zelf wijzigen kan niet meer: gebruik de generator.

![Instellingen toepassen: wat verandert er](img/menu-extensie/menu-import-diff.png)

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

In het menu staat **Chrome herstarten**: de extensie sluit alle Chrome-vensters en de bewaker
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
- **Bestandskiezer uit:** instellingen komen via de generator of de QR-camera, niet uit een bestand.

## Problemen

| Symptoom | Wat te doen |
|---|---|
| Chrome start niet | Staat het startadres goed (`HKLM\SOFTWARE\Aanmeldkiosk\StartUrl`)? Kijk in `%LOCALAPPDATA%\Aanmeldkiosk\watchdog.log` van het account *Kiosk* |
| Extensie niet aanwezig in Chrome | Controleer `chrome://policy` en `chrome://extensions`; het beleid werkt alleen na een herstart van Chrome |
| Het menu sluit vanzelf | Als pagina in de kiosktab gaat het na 3 minuten zonder aanraking terug naar het aanmeldscherm. Opnieuw openen |
| Waar is de bewerkmodus (aanmeldscherm aanpassen op de tablet)? | Weg sinds 1.2.0. Pas de instellingen aan in de generator en kies *Toepassen in deze browser* of scan de QR in het menu |
| Er staat een **1** op de extensieknop | Er wachten instellingen van de generator. Open het menu, voer de PIN in en kies *Instellingen toepassen* |
| Plakken of tekst exporteren ontbreekt in het menu | Klopt: sinds 1.2.0 gaan instellingen alleen via de generator of QR |
| Er is geen knop *Kiosk verlaten* of *Tablet herstarten* | Klopt: sinds 1.0.2 gaat dat via Ctrl+Alt+Del > Afmelden (zie *Kiosk verlaten*) |
| De camera vraagt om toestemming | Draai het installatiescript opnieuw: het zet het beleid `VideoCaptureAllowedUrls` voor de aanmeldsite |
| De aanmeldsite is gesloten en komt meteen terug | Bedoeld: *Aanmeldsite automatisch openen* staat aan. Zet het vinkje uit in het menu (alleen met PIN) |
| De generator vraagt om een PIN | De extensie in deze browser heeft een PIN; voer die in |
| Het icoon blijft blauw | De aanpassingen zijn niet actief: aanmeldsite niet open, originele weergave aan, of *aanpassingen tijdelijk uit* (menu) |
| *Toepassen in deze browser* zegt "extensie niet gevonden" | De generator draait niet in dezelfde Chrome als de extensie, of het extensie-id wijkt af |
