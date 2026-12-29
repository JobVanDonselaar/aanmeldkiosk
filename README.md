# Aanmeldkiosk

**Een betrouwbare aanmeldzuil in de wachtkamer – die gewoon blijft werken.**

> **Testversie.** Vragen of hulp? Vraag bij de Helpdesk naar **Job van Donselaar**.
>
> Aanmeldkiosk wordt eerst getest bij praktijken waar deze problemen spelen. Werkt alles goed, dan volgt
> mogelijk later publicatie in de officiële store.

Aanmeldkiosk maakt van een gewone Android-tablet een robuuste aanmeldzuil. De app toont de
aanmeldpagina van je praktijk schermvullend, liggend of staand, en houdt hem de hele dag in de
lucht. Patiënten melden zich aan met hun QR-code of hun geboortedatum.

Hapert er onderweg iets, dan merkt de kiosk dat zelf op en zet het stilletjes weer recht.
Zo kunnen patiënten zich altijd aanmelden, en hoef jij er niet naar om te kijken.

- 🛡️ **Zorgeloos** – kleine haperingen worden vanzelf opgelost, je inlog blijft bewaard.
- 🔒 **Veilig vergrendeld** – patiënten zien alleen de aanmeldpagina; alleen een beheerder kan eruit.
- ✨ **Altijd fris** – staat de tablet even stil, dan begint hij vanzelf weer met een schoon scherm.
- 🚀 **Snel klaar** – app installeren, één keer inloggen, klaar. Eigen vormgeving kan later.

---

## Inhoud

- [Welke installatie?](#welke-installatie)
- [Eerdere installatie verwijderen](#eerdere-installatie-verwijderen)
- [In 5 minuten klaar (Android)](#in-5-minuten-klaar)
- [Dagelijks gebruik](#dagelijks-gebruik)
- [Beheer](#beheer)
- [Instellingen](#instellingen)
- [Kom je er niet uit?](#kom-je-er-niet-uit)
- [Veelgestelde vragen](#veelgestelde-vragen)
- [Inrichten voor jouw organisatie](#inrichten-voor-jouw-organisatie)
- [Voor IT: volledige vergrendeling, updates en techniek](#voor-it)

---

## Welke installatie?

Alle uitleg hieronder gaat uit van de **Android-tablet met de app**, tenzij er duidelijk iets anders staat.
Korte uitleg voor praktijken: **[hl.vandonselaar.nl](https://hl.vandonselaar.nl)**.

1. **Android-app: de standaard.** Een gewone Android-tablet (Android 7 of nieuwer) wordt een echte aanmeldzuil:
   vastgezet scherm, start vanzelf na een herstart of stroomstoring, beheer alleen met een PIN, geen ontwikkelaarsopties.
   Zie [In 5 minuten klaar](#in-5-minuten-klaar).
2. **Windows-tablet (bijvoorbeeld een Surface).** Minder gangbaar voor een aanmeldzuil; kies dit alleen als de tablet er al is.
   Dit werkt met de Chrome-extensie in Chrome of Edge. Zie **[docs/chrome-extensie.md](docs/chrome-extensie.md)**.
3. **De generator** ([qr.vandonselaar.nl](https://qr.vandonselaar.nl/)): voor aanvullende instellingen, zoals eigen stijl, teksten en talen.
   **Later en optioneel:** begin met de standaard aanmeldsite zoals hij is (dat doet de app vanzelf). Pas een eigen layout toe
   als blijkt dat een aangepast aanmeldscherm voor je patiënten beter werkt.
   Bij Android scan je de instel-QR-code op de tablet; bij Windows kies je *Toepassen in deze browser*.
   Zie [Een tablet inrichten met een QR-code](#een-tablet-inrichten-met-een-qr-code).

---

## Eerdere installatie verwijderen

Stond de aanmeldfunctie al als app op de tablet (via *Toevoegen aan startscherm* of *Kiosk installeren*)? Haal die dan **eerst** weg.
Anders blijven er twee manieren om de aanmeldsite te openen en kan het oude icoon nog gestart worden. Menunamen verschillen per versie en per tablet.

**Android**

1. Was de app handmatig vastgemaakt? Veeg met twee vingers van onderaf omhoog en houd vast, tot het scherm weer vrij is.
2. Houd het icoon van de aanmeldfunctie op het startscherm ingedrukt en kies *Verwijderen* (of *App-info › Verwijderen*).
   Staat er alleen een snelkoppeling, kies dan *Snelkoppeling verwijderen*.
3. De eerder ingestelde optie *App vastmaken* (*Instellingen › Beveiliging en privacy › Meer beveiligingsinstellingen*) hoef je niet
   meer zelf te gebruiken: Aanmeldkiosk zet het scherm zelf vast. De instelling mag blijven staan.

**Windows-tablet, Microsoft Edge**

1. Typ `edge://apps` in de adresbalk.
2. Kies bij de aanmeldfunctie *Details* (of de drie puntjes) en dan *Verwijderen*, en bevestig.
   Icoon op bureaublad, startmenu en taakbalk verdwijnen mee.

**Windows-tablet, Google Chrome**

1. Typ `chrome://apps` in de adresbalk.
2. Klik met de rechtermuisknop (of houd lang ingedrukt) op de aanmeldfunctie, kies *Verwijderen uit Chrome* en bevestig.
   Staat de app er niet tussen, verwijder hem dan via *Instellingen › Apps › Geïnstalleerde apps* van Windows.

Installeer daarna Aanmeldkiosk: de app op Android, of de extensie op een Windows-tablet.

**Windows-tablet schermvullend starten (kioskstand).** Sluit de browser helemaal af en maak een snelkoppeling met als doel:

- Edge: `"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --kiosk https://aanmeldfunctie.exquise.nl/ --no-first-run`
- Chrome: `"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk https://aanmeldfunctie.exquise.nl/ --no-first-run`

Chrome alleen voor één gebruiker geïnstalleerd? Dan staat hij in `%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe`. Twijfel je over
het pad: klik met rechts op de bestaande snelkoppeling van de browser › *Eigenschappen* en neem het pad uit *Doel* over.
Meerdere Windows-gebruikers op de tablet: zet de snelkoppeling in `C:\Users\Public\Desktop` (bureaublad van iedereen) en, om hem bij het
aanmelden te starten, in `shell:common startup`. Elke gebruiker heeft een eigen browserprofiel: installeer de extensie en log in per gebruiker.
In de kioskstand werken F11 en Esc niet; het menu opent met 5 keer tikken linksonder en de PIN. Alt+F4 sluit de browser wel af: voorkomen is aan
de systeembeheerder (bewaker die de browser opnieuw start, of een kioskaccount).

Laat bij Edge `--edge-kiosk-type=fullscreen` weg: met die schakelaar blijkt de extensie niet te draaien (waarschijnlijk omdat Edge dan in InPrivate start).

---

## In 5 minuten klaar

Je hebt nodig: een Android-tablet (Android 7 of nieuwer) met wifi, een lader en de
inloggegevens van het praktijkaccount (Microsoft-account + Authenticator-app). De app toont
meteen de aanmeldsite; een **instel-QR-code** uit de [QR-generator](#een-tablet-inrichten-met-een-qr-code)
is alleen nodig voor eigen vormgeving en instellingen, en dus pas later, als blijkt dat een aangepast scherm beter werkt.

### 1. Download de app

Open op de tablet deze link; de download van de nieuwste versie start meteen:

**➜ [apk.vandonselaar.nl](https://apk.vandonselaar.nl)**

Dat korte adres wijst altijd naar de nieuwste versie
(`https://github.com/JobVanDonselaar/aanmeldkiosk/releases/latest/download/Aanmeldkiosk.apk`). Liever eerst de releasenotes lezen? Die staan op de
[pagina met de nieuwste versie](https://github.com/JobVanDonselaar/aanmeldkiosk/releases/latest).

### 2. Installeer de app

1. Open het gedownloade bestand (melding bovenin, of *Mijn bestanden > Downloads*).
2. Vraagt Android om **installeren uit onbekende bronnen** toe te staan? Tik *Instellingen*,
   zet *Toestaan van deze bron* aan, ga terug en tik **Installeren**.
3. Klaar met installeren? Tik **Openen**.

> **Google Play Protect.** De app komt niet uit de Play Store, maar wordt door Play Protect
> gewoon toegelaten (versie **1.1.3** en hoger). Zie je toch een waarschuwing
> ("Onbekende app"), kies dan *Meer details > Toch installeren*.

### 3. Eerste start: de aanmeldsite zoals hij is

De app opent meteen de aanmeldsite, zonder wizard en zonder vragen. Je ziet de site **zoals hij is**:
nog geen eigen stijl of teksten. Wel staat alles aan wat de site op de tablet laat blijven werken
(automatisch herstel, extra robuuste werking, scherm altijd aan, elke nacht schoon).

Zolang er geen PIN is, wordt het scherm **niet** vastgezet en vraagt de app niets over het
startscherm; zo kun je er altijd uit.

**Instellen** doe je via het beheermenu:

1. **Tik 5 keer snel in de hoek linksonder.** De eerste keer vraagt de app een **beheer-PIN**
   (4 tot 12 cijfers, twee keer). Schrijf hem op een veilige plek op.
2. Na *PIN opslaan* wordt het scherm vastgezet en opent het **beheermenu**. Kies daar:
   - **Instel-QR-code scannen**: alle instellingen uit een code van de
     [QR-generator](#een-tablet-inrichten-met-een-qr-code). De app toont eerst wat er verandert.
   - **Generator openen**: de generator in Chrome op deze tablet. De kiosk staat dan 15 minuten
     open. Tik in de generator op **Instellen op deze tablet**; de app toont wat er verandert en
     zet het scherm na *Importeren* weer vast.
   - **Kiosk als startscherm**: de kiosk start vanzelf na een herstart of stroomstoring en komt
     terug na Home. Kies in het scherm van Android **Aanmeldkiosk**.

Daarna vraagt het beheermenu altijd de PIN. Alles is later aan te passen (zie [Beheer](#beheer)).

### 4. Eenmalig inloggen op de aanmeldpagina

1. Log in met het **Microsoft-account** van de praktijk en bevestig in de **Authenticator-app**.
   Kies bij *Aangemeld blijven?* voor **Ja**.
2. Kies **Licentie naam**, **Administratie** en **Locatie** en tik op **Opstarten**.

> 💡 **Tip:** vul bij **Microsoft-account** (in de QR-generator, of in de app onder
> Technische instellingen › Website) de gebruikersnaam van het praktijkaccount in, bijvoorbeeld naam@organisatie.nl.
> De kiosk vult die dan op de inlogpagina zelf in, tikt op *Volgende* en zet de cursor in het
> wachtwoordveld. Het wachtwoord en de Authenticator-code vul je altijd zelf in; het
> wachtwoord wordt nooit ingevuld of bewaard. Pas je het account aan, dan werkt het nieuwe account
> meteen, zonder de app opnieuw te starten. Verschijnt het scherm *Kies een account*, tik dan zelf
> het juiste account aan.

Klaar! Laat de tablet aan de lader. Het scherm blijft aan zolang de kiosk draait.

---

## Dagelijks gebruik

Eigenlijk hoeft het team niets te doen. De kiosk laadt niet vanzelf terug naar het startscherm,
tenzij dat in de instellingen is aangezet (zie *Onderhoud* hieronder; standaard uit).
Wat patiënten zien:

**In meer talen.** Bovenaan staan vlaggetjes voor Nederlands en Engels (zonder onderschrift; de
gekozen taal heeft een gekleurde rand), met de terugknop in dezelfde stijl ernaast. Je kunt er extra talen
bij zetten: Duits, Frans, Turks, Pools, Oekraïens (UA) en Arabisch zijn ingebouwd, en een
eigen taal kan ook (tot 6 extra talen). Kiest een patiënt zo'n taal, dan vertaalt de kiosk alle
schermen: het startscherm, de QR-code, de geboortedatum, het geslacht, de uitslag, de regel met
de afspraak, *Terug* en *Volgende patiënt*. Na afloop, of na 2 minuten zonder aanraking, gaat de
tablet vanzelf terug naar Nederlands. Hoe je extra talen instelt, lees je bij
[Teksten en talen](#teksten-en-talen-in-de-generator).

**Aanmelden met QR-code.** De patiënt tikt *Ik heb een QR code* en houdt de code voor de
camera.

**Aanmelden met geboortedatum.** De patiënt tikt *Zonder QR code aanmelden* en typt zijn
geboortedatum. De kiosk maakt dat makkelijker:

- In het Nederlands staat er **dd mm jj**, in het Engels **dd mm yy**.
- Een jaar van twee cijfers mag: **85** wordt 1985, **12** wordt 2012. (Tot en met het huidige
  jaar wordt het 20xx, daarboven 19xx.) Vier cijfers mag ook.
- Onder de velden staat de datum voluit (bijv. *12 maart 1985*), zodat de patiënt direct ziet
  of het klopt. Een onmogelijke datum of een datum in de toekomst wordt niet verstuurd.

**Automatisch herstel.** Hapert de aanmeldpagina, dan laadt de kiosk hem opnieuw. Is er meer
nodig, dan ruimt hij stap voor stap op tot alles weer werkt – de inlog en de gekozen locatie
blijven daarbij bewaard. De patiënt ziet hooguit even *"Een moment geduld…"*.

**Elke nacht schoon.** Om 03:00 wist de kiosk de tijdelijke bestanden en laadt hij het
startscherm opnieuw. Zo begint elke dag schoon. Staat de tablet of de app op dat moment uit,
dan slaat hij dat over; na een herstart, of als de app na meer dan een half uur weer naar voren
komt, laadt hij de pagina toch vers.

**Past de site niet meer?** Verandert de aanmeldsite zo dat de kiosk zijn aanpassingen niet
meer goed kan toepassen, dan schakelt hij vanzelf over op de originele site. Patiënten kunnen
zich dan gewoon blijven aanmelden. Meer hierover bij [Kom je er niet uit?](#kom-je-er-niet-uit).

**Geen internet?** De kiosk meldt *"Geen verbinding"* en probeert het vanzelf opnieuw zodra
het netwerk terug is.

> Tijdens gebruik toont de kiosk **nooit** uitleg, tips of beheerknoppen. Patiënten zien
> alleen de aanmeldpagina.

---

## Beheer

Er zijn twee manieren om bij het beheer te komen.

### Het beheermenu van de kiosk

**Tik 5 keer snel in de hoek linksonder** van het scherm en voer de beheer-PIN in. Is er nog geen
PIN, dan kies je er eerst een; pas daarna wordt het scherm vastgezet.
Lukt tikken niet goed? **Houd de hoek linksonder 3 seconden ingedrukt.** Dat werkt ook terwijl
de pagina laadt, een foutmelding toont of vastzit.

Het menu toont alleen wat je vaak nodig hebt:

| Onderdeel | Wat doet het? |
|---|---|
| **Kiosk verlaten** | Naar het gewone Android-startscherm. Terug: tik op het app-icoon (zie [Kom je er niet uit?](#kom-je-er-niet-uit)). |
| **Instel-QR-code scannen** | Laadt instellingen van een instel-QR-code (eenvoudige pagina, generator of andere tablet). De camera volgt de stand van het scherm. |
| **Generator openen** | Opent de generator in Chrome op deze tablet; de kiosk staat 15 minuten open. Met *Instellen op deze tablet* neemt de app de instellingen over (eerst bevestigen) en zet hij het scherm weer vast. |
| **Kiosk als startscherm** *(zolang het nog niet zo is)* | Kiosk start vanzelf na een herstart en na de Home-knop. |
| **Menu van de aanmeldsite** *(alleen met siteprofiel)* | Opent het beheerscherm van de aanmeldsite: locatie, licentie of praktijk opnieuw kiezen, uitloggen. |
| **Zoeken naar update** / **Bijwerken naar …** | Zoekt een nieuwe versie, of installeert die als hij al gevonden is (zie [Hoe installeer ik een update?](#hoe-installeer-ik-een-update)). |
| **Meer opties** | Alle andere onderdelen, zie hieronder. |

Merkt de kiosk dat de aanmeldsite veranderd is, dan staat bovenaan ook **Let op**:
*Site lijkt gewijzigd* (tik om de originele site te bekijken, of *Melding wissen*) of
*Aanpassingen staan tijdelijk uit* met *Aanpassingen opnieuw proberen* (zie
[Kom je er niet uit?](#kom-je-er-niet-uit)).

**Meer opties**

| Onderdeel | Wat doet het? |
|---|---|
| **Pagina herladen** | Laadt de huidige pagina opnieuw. |
| **Cache wissen** | Grondiger opnieuw laden. Login en locatie blijven bewaard. |
| **Sitegegevens wissen** | Wist de gegevens van de aanmeldsite; de Microsoft-login blijft bewaard. |
| **Alles wissen** | Wist alles, ook de Microsoft-login. Daarna opnieuw inloggen met Authenticator. |
| **Logboek** | Laat zien wanneer de kiosk zelf iets heeft hersteld. |
| **Instellingen van de aanmeldsite** *(alleen met siteprofiel)* | Logo, accentkleur, tijdvak en bericht van de aanmeldsite. **Let op:** dit geldt voor **alle tablets van de praktijk**. |
| **Terug naar aanmeldscherm** | Alleen zichtbaar op een beheerpagina van de site. Gaat ook vanzelf na 5 minuten zonder aanraking, en met de Terug-knop van Android. |
| **Originele site tonen** *(alleen met siteprofiel)* | Noodknop: alle aanpassingen uit tot je **Aanpassingen weer aan** kiest. |
| **Even origineel bekijken** | Toont 10 minuten de originele site om te vergelijken, met bovenaan het knopje *Origineel · Terug naar aangepast*. |
| **Instellingen** | Tablet, passend maken, noodknop; technisch: herstel, updates. Vormgeving alleen via de instel-QR-code. Zie [Instellingen](#instellingen). |
| **Startadres wijzigen** | Een eigen adres intypen of scannen. Leeg = de aanmeldsite. |
| **QR-code van deze tablet tonen** | Om de volgende tablet hetzelfde in te stellen. |
| **Instellingen opslaan als bestand** / **laden uit bestand** | Een `.akcfg`-bestand (van de generator of een andere tablet), via de Android-bestandskiezer. |
| **Android-instellingen** | Opent de instellingen van Android; de kiosk staat 10 minuten uit. |
| **Kiosk als startscherm** / **Gewoon startscherm terugzetten** | Kiosk start vanzelf na een herstart en na de Home-knop, of juist niet meer. |
| **Info** | Gegevens van de tablet: versie van de app, Android, WebView, geheugen en aantal kernen, de schermgrootte (px en dp), de paginagrootte (CSS px en dpr), hoeveel procent *Passend maken* verkleint, en de stijl die nu actief is (met de reden). Ook het siteprofiel, de schermstand en de naam van de ingeladen instellingen. Verder *Siteversie: … (gewijzigd op …)*: een nieuwe versie van de aanmeldsite zet op zichzelf niets uit. Daaronder staat, met siteprofiel, het blok **Instellingen aanmeldpagina (alleen lezen)**: het tijdvak vóór en na de afspraak, de WID-controle, of aanmelden met QR-code aan staat, hoeveel seconden de patiëntgegevens in beeld blijven, wat het bericht toont en het welkomstbericht van deze locatie. Lukt het ophalen niet, dan zie je de waarden die de tablet als laatste heeft bewaard. Is de WebView te oud voor Premium, dan staat hier de knop **WebView bijwerken**. |

De onderdelen voor de aanmeldsite zie je alleen als het [siteprofiel](#siteprofiel) aan staat. De
kiosk bekijkt die site-instellingen alleen; hij slaat zelf nooit iets op via de site.

### Het verborgen menu van de aanmeldpagina

De aanmeldpagina heeft ook een eigen beheerscherm. **Houd de rechterbovenhoek 5 seconden
ingedrukt.** Hiervoor is geen PIN nodig. Je ziet daar onder meer *Opnieuw instellen* en
*Uitloggen* (alleen gebruiken als je weet wat je doet).

De kiosk voegt hier de knop **Kiosk-instellingen** aan toe. Die vraagt de beheer-PIN van de
kiosk en opent dan het beheermenu hierboven.

<p align="center"><img src="docs/img/sitemenu.png" width="60%" alt="Verborgen menu van de aanmeldpagina met de knop Kiosk-instellingen"></p>

---

## Instellingen

Beheermenu > Meer opties > **Instellingen**. Vergeet niet onderaan op **Opslaan** te tikken.

De instellingen bestaan uit twee delen:

1. **Wat de kiosk aanpast aan de aanmeldpagina** – bovenaan, met de kaarten *Vormgeving* en
   *Noodknop*. Deze kaarten staan er alleen als het [siteprofiel](#siteprofiel) aan staat.
   Daaronder staat de kaart *Tablet*, die er altijd is.
2. **Technische instellingen** – een blok dat standaard dicht staat. Tik erop om het te openen.
   Meestal hoeft hier niets te veranderen.

### Wat de kiosk aanpast aan de aanmeldpagina

**Vormgeving alleen via de instel-QR-code.** Sinds versie 1.5.0 stel je de vormgeving niet meer
in de app in, ook niet bij Instellingen. Het gaat om de stijl, logo en kleur,
teksten, extra talen, de geboortedatum-invoer en de geslachtsvraag. Je kiest dit in de
[QR-generator](#een-tablet-inrichten-met-een-qr-code) en scant de code op de tablet
(beheermenu > **Instel-QR-code scannen**). Zonder zo'n code toont de kiosk de aanmeldsite
**zoals hij is** en zorgt hij alleen dat die op de tablet blijft werken. De kaart *Vormgeving*
laat zien welke stijl actief is.

Tablets die al een stijl hadden, houden die na de update.

De stijlen in de generator:

- **Origineel** (standaard) – de site zoals hij is. Een andere stijl kies je bewust, als blijkt dat die beter werkt.
- **Premium** – een luxe, rustige uitstraling.
- **Modern** – licht en vriendelijk.
- **Hoog contrast** – extra duidelijk, voor slechtziende patiënten.
- **Compact** – meer op één scherm, handig op kleine tablets.

Bij Premium kiest de kiosk zelf wat de tablet aankan.

- Is de **Android System WebView** ouder dan versie 105, dan kiest de kiosk vanzelf **Modern**.
- Op een eenvoudigere tablet krijg je Premium **zonder effecten (licht)**: dezelfde stijl, maar
  zonder vervaging en animaties. Dat gebeurt bij minder dan ongeveer 2 GB geheugen, Android 10
  of ouder, 4 of minder processorkernen, of als de kiosk merkt dat het scherm traag tekent.

Welke stijl op dit moment actief is, zie je in het beheermenu onder **Info**.

**Logo en kleur van de praktijk** komen uit de instellingen van de aanmeldsite zelf
(Beheermenu › Meer opties › **Instellingen van de aanmeldsite**). Upload een groot, scherp logo (bij voorkeur vierkant,
minimaal 500 px).

**Scherm passend maken (niet scrollen)** staat standaard aan. Past een scherm van de
aanmeldpagina net niet op de tablet, bijvoorbeeld op een kleinere tablet, dan maakt de kiosk
het iets kleiner. Zo hoeft de patiënt niet te scrollen. Dit werkt bij elke stijl en doet niets
als alles al past.

Op het scherm *Aangemeld* staat onder de afspraakregel het welkomstbericht van de locatie. Dat komt uit de
instellingen van de aanmeldsite (per locatie), is niet aanpasbaar in de generator en wordt niet vertaald.

**Noodknop.** **Originele site tonen** zet in één keer alle
aanpassingen uit, zonder je instellingen te verliezen (zie
[Kom je er niet uit?](#kom-je-er-niet-uit)). Ziet de pagina er na een wijziging aan de
aanmeldsite vreemd uit? Kijk dan eerst met *Even origineel bekijken* in het beheermenu.

**Tablet.**
- *Beheer-PIN (4 tot 12 cijfers; de generator maakt er precies 4)* – de PIN voor het beheermenu.
- *Kioskmodus (scherm vastzetten)* – laat dit aan.
- *Camera automatisch toestaan (voor de QR-code)* – laat dit aan.
- *Schermstand* – *Automatisch* (standaard, de tablet draait mee), *Liggend* of *Staand*. De wijziging werkt direct.
  Bij *Liggend* en *Staand* draait de tablet nog wel 180°, handig met een standaard waar de
  kabel boven of onder zit.

### Technische instellingen

Dit blok staat standaard dicht. De standaardwaarden zijn voor bijna elke praktijk goed.

- **Website** – het *Adres van de pagina*, de
  *Microsoft-account* (zie [Eenmalig inloggen](#4-eenmalig-inloggen-op-de-aanmeldpagina)), de
  regel *Siteprofiel: actief* met de knop **Uitzetten** (zie [Siteprofiel](#siteprofiel); die
  regel staat er alleen als het profiel aan staat), *Extra robuuste
    werking* (alleen met siteprofiel). Eigen CSS gaat alleen nog via een instel-QR-code, instellingenbestand of MDM. *Extra robuuste werking* staat standaard aan, ook als de originele
    site wordt getoond. Dit verandert niets aan het uiterlijk: het vangt bekende problemen van de
    aanmeldpagina op, zoals bij het wisselen van taal of als het inloggen op *Authoriseren* blijft staan
    (na 60 seconden laadt de kiosk dan het startadres), zodat het aanmeldscherm blijft werken. Laat het aan.
- **Automatisch herstel bij foutmelding** – hoe vaak de kiosk eerst gewoon herlaadt, daarna
  tijdelijke bestanden wist en pas als laatste redmiddel alle sitegegevens wist.
- **Onderhoud**
  - *Elke nacht tijdelijke bestanden wissen en herladen*, standaard om 03:00. Daarna laadt het
    startscherm opnieuw. Staat de tablet dan uit, dan wordt het overgeslagen.
  - *Terug naar startpagina na zoveel minuten zonder aanraking (0 = uit)* – standaard **0 (uit)**.
    Alleen nodig om een probleem op te lossen, bijvoorbeeld als de pagina blijft hangen. Vul een
    aantal minuten in om de kiosk na zo'n stilstand terug naar het startscherm te laten gaan (ook
    vanaf een andere pagina) of het startscherm te laten verversen. Laat het op 0 voor gewoon gebruik.
    Tablets die nog op de oude standaard van 45 stonden, gaan bij de update naar 1.2.4 eenmalig
    naar 0.
- **Updates** – met *Controleren op updates* aan (standaard) zoekt de kiosk op rustige momenten
  naar een nieuwe versie: bij voorkeur 's nachts (tussen 01:00 en 05:00) als de tablet aanstaat,
  anders een paar keer per dag. Is er een update, dan verschijnt er bovenin het scherm een
  kleine melding **↑ Update beschikbaar**. Een medewerker tikt erop, voert de PIN in en kiest
  *Bijwerken*. De kiosk werkt zichzelf nooit bij. In het beheermenu kan het ook (*Zoeken naar update*
  of *Bijwerken naar …*). Automatisch bijwerken komt pas terug met de Play Store.

---
## Kom je er niet uit?

Probeer het in deze volgorde:

**1. Er staat een storingsscherm** (*"De pagina laadt even niet – Meld u alstublieft bij de
balie"*). Lukt het de kiosk niet om de aanmeldpagina te herstellen, dan stopt hij met
herladen en toont hij dit scherm. Een teller laat zien wanneer hij het vanzelf opnieuw probeert
(elke 5 minuten, en direct zodra het netwerk terug is).

<p align="center"><img src="docs/img/storing.png" width="60%" alt="Storingsscherm met Opnieuw proberen en Beheer"></p>

- Tik **Opnieuw proberen** (geen PIN nodig).
- Of tik **Beheer**, voer de PIN in en kies bijvoorbeeld *Cache wissen en herladen*.

**2. De aanmeldpagina ziet er ineens raar uit** (knoppen verschoven, teksten dubbel, iets werkt
niet meer). Waarschijnlijk is de aanmeldsite zelf veranderd. Kies
**Originele site tonen** – in het beheermenu, bovenaan de instellingen
of via **Beheer** op het storingsscherm. De kiosk toont de site dan precies zoals hij is: de
stijl, aangepaste teksten, de slimme geboortedatum-invoer, het verbergen van geslachtskeuzes
en de knop *Kiosk-instellingen* staan uit. Het vastzetten, het automatisch herstel en de
extra robuuste werking blijven gewoon werken. Je instellingen blijven bewaard: met één
tik op dezelfde plek (*Aanpassingen weer aan*) zet je alles weer aan. Wil je alleen even
vergelijken, kies dan **Even origineel bekijken**: na 10 minuten zonder aanraking, of met de
knopje *Origineel · Terug naar aangepast* bovenaan, ben je weer terug.

**De kiosk doet dit ook zelf.** Merkt de kiosk dat hij zijn aanpassingen niet meer kan
toepassen omdat de aanmeldsite is veranderd, dan schakelt hij vanzelf over op de originele
site. Het thema, de makkelijke geboortedatum-invoer en de eigen teksten staan dan tijdelijk uit.
Hij doet dat zorgvuldig:

- pas als **hetzelfde onderdeel bij twee bezoeken** ontbreekt, dus niet bij één toevallige hapering;
- en pas als de tablet **30 seconden niet is aangeraakt**, zodat een patiënt nooit midden in
  het aanmelden zit.

In het beheermenu staat dan onder **Let op** de melding *Aanpassingen staan
tijdelijk uit*, met de reden en het tijdstip. De kiosk probeert de aanpassingen vanzelf
opnieuw bij een herstart en tijdens het nachtelijk onderhoud. Wil je niet wachten, kies dan
Beheermenu > **Aanpassingen opnieuw proberen**. Werkt de site er nog steeds niet mee, dan gaan
ze vanzelf weer uit.

**3. Je wilt even naar de gewone tablet.** Beheermenu > **Kiosk verlaten**. Je komt direct op
het originele Android-startscherm. Tik daarna op het **Aanmeldkiosk**-icoon om de kiosk weer
te starten.

**4. Het scherm reageert niet op tikken.** Houd eerst de hoek linksonder 3 seconden ingedrukt.
Helpt dat niet, druk dan **5 keer snel (binnen 3 seconden) op de knop volume-omlaag**. Het
PIN-venster verschijnt en je komt in het beheermenu.

**5. Niets werkt.** Houd de aan/uit-knop ingedrukt (of aan/uit + volume-omlaag ongeveer 10
seconden) om de tablet te herstarten. De kiosk start daarna vanzelf.

**6. PIN kwijt?** De PIN is niet uit te lezen en er is geen reservecode. Neem contact op met
degene die de tablet heeft ingericht. Is de tablet niet volledig vergrendeld (zie [Voor IT](#voor-it)), dan kun je:

1. het vastzetten opheffen door **Terug** en **Recente apps** tegelijk ingedrukt te houden;
2. naar *Instellingen > Apps > Aanmeldkiosk > Opslag* gaan en **Gegevens wissen** kiezen;
3. de app opnieuw openen: hij toont weer de aanmeldsite zonder PIN. Tik 5 keer linksonder, kies
   een nieuwe PIN en scan de instel-QR-code opnieuw.

Na 5 foute PIN-pogingen wacht de kiosk eerst een minuut; elke volgende reeks duurt langer.

---

## Veelgestelde vragen

**Moet ik zelf iets onderhouden of opschonen?**
Nee. De kiosk houdt zichzelf fit en bewaart daarbij de inlog en de gekozen locatie.

**De site ziet er ineens raar uit.**
Dan is de aanmeldsite waarschijnlijk veranderd. Kies in het beheermenu
**Originele site tonen**. Alles wat de kiosk aan het uiterlijk
verandert gaat dan uit; vastzetten en automatisch herstel blijven werken. Met één tik zet je
het later weer aan – je instellingen blijven bewaard.

Vaak heeft de kiosk dit al zelf gedaan: dan zie je in het beheermenu onder **Let op**
*Aanpassingen staan tijdelijk uit*. Je hoeft dan niets te doen; de kiosk probeert de
aanpassingen opnieuw bij een herstart en 's nachts, of direct via **Aanpassingen opnieuw proberen**.

**Ik zie niet de Premium-stijl.**
Dan is een onderdeel van de tablet, **Android System WebView**, waarschijnlijk te oud. De
kiosk gebruikt dan vanzelf *Modern*, zodat alles goed blijft werken. Zo los je het op:

1. Beheermenu > Meer opties > **Info** > **WebView bijwerken**. De Play Store opent op de juiste pagina;
   de kiosk is 10 minuten ontgrendeld.
2. Tik **Bijwerken**.
3. Ga terug naar de kiosk (tik op het **Aanmeldkiosk**-icoon). Hij gebruikt nu Premium.

In het beheermenu onder **Info** zie je de WebView-versie en de stijl die nu actief is. Zie je
*Premium licht* (zonder effecten)? Dan is de tablet wat eenvoudiger (weinig geheugen, Android 10 of ouder, of
4 of minder kernen) en laat de kiosk de animaties weg – dat is zo bedoeld. Info laat ook zien
waarom de kiosk deze stijl koos.

**Moet ik vaak opnieuw inloggen met Authenticator?**
Normaal niet. Alleen na *Alles wissen*, of als het beleid van je IT-afdeling de inlog na
een tijd laat verlopen.

**De QR-scanner doet niets.**
Controleer of *Camera automatisch toestaan (voor de QR-code)* aan staat (Instellingen > *Tablet*). Welke camera (voor of
achter) gebruikt wordt, bepaalt de aanmeldpagina zelf.

**De tablet vraagt geen PIN bij 5 keer tikken linksonder, maar laat er een kiezen.**
Er is nog geen PIN: na een nieuwe installatie of *Gegevens wissen*. Kies een nieuwe PIN; tot dan
is het scherm niet vastgezet.

**Hoe installeer ik een update?**
Beheermenu > *Bijwerken naar …* (of *Zoeken naar update*) > **Downloaden**. De browser downloadt de
update: open het gedownloade bestand en kies **Bijwerken**. Vraagt Android om *Toestaan van deze
bron*, zet dat aan en ga terug. Instellingen, PIN en inlog blijven bewaard. Waarschuwt Play Protect,
kies dan *Meer details* > **Toch installeren**.

**Play Protect blokkeert de app (versie 1.3.5, of 1.3.1 tot en met 1.4.0)?**
Deze versies konden updates zelf installeren. Play Protect ziet dat bij een app van buiten de Play Store
als risico en kan de installatie blokkeren. Vanaf 1.3.6 is dit er weer uit en gaat bijwerken via de
browser, net als vanaf 1.4.1. Is de tablet geblokkeerd: open in de browser
`https://github.com/JobVanDonselaar/aanmeldkiosk/releases/latest`, download `Aanmeldkiosk-…apk` (1.4.1
of nieuwer) en installeer die. Blokkeert Play Protect ook die, zet dan tijdelijk *Play Store >
profielicoon > Play Protect > tandwiel > Apps scannen met Play Protect* uit, installeer en zet het
daarna weer aan. Toont Play Protect toch een melding, kies *Meer details* >
**Toch installeren**. Is de app verwijderd, dan scan je na het installeren opnieuw de instel-QR en
log je opnieuw in.

**Kan het ook op een telefoon?**
Ja, de pagina past zich aan het scherm aan. Voor de wachtkamer wordt een tablet aanbevolen.

**Zien patiënten meldingen van Android?**
Bij gewoon vastzetten toont Android zelf soms kort een melding. Wil je dat helemaal
voorkomen, laat de tablet dan volledig vergrendelen (zie hieronder).

---

## Inrichten voor jouw organisatie

Meerdere tablets, meerdere locaties, of een kiosk voor iets anders dan aanmelden? Met deze
hulpmiddelen richt je ze snel en allemaal hetzelfde in. Voor één tablet in de wachtkamer heb
je dit niet nodig.

### Eén app

Er is één app: **Aanmeldkiosk** (pakket `nl.aanmeldkiosk.app`, bestand `Aanmeldkiosk-…apk`) op de
[nieuwste versie](https://github.com/JobVanDonselaar/aanmeldkiosk/releases/latest). De app heeft
geen standaardadres en geen standaardprofiel: **installeren is de APK installeren en de
instel-QR-code scannen**. Met een andere QR-code toont dezelfde app elke andere website
schermvullend en vergrendeld, bijvoorbeeld een informatiescherm.

### Siteprofiel

Het siteprofiel (`blazor-aanmelden`) bevat alle aanpassingen voor de aanmeldsite: stijlen,
teksten, talen, slimme geboortedatum, geslachtsvraag, extra robuuste werking, de noodknop en de
knoppen in het beheermenu en het sitemenu.

- Het profiel staat **standaard aan** voor de aanmeldsite (de site die de app bij de eerste start toont),
  met de vormgeving uit tot een instel-QR-code die aanzet. Met een eigen startadres staat het standaard
  uit; dan gaat het aan via een instel-QR-code, een `.akcfg`-bestand of MDM.
- Staat het aan, dan zie je in Instellingen onder *Technische instellingen › Website* de regel
  *Siteprofiel: actief* met de knop **Uitzetten**. Daarna is de kiosk een gewone kioskbrowser:
  vergrendeling, camera, automatisch herstel en eigen CSS blijven werken, de aanpassingen voor de
  aanmeldsite verdwijnen. Weer aanzetten kan alleen met een instel-QR-code of bestand.
- Kaarten en menu-items voor de aanmeldsite verschijnen alleen met profiel aan.

### Bijwerken naar 1.4.0

Een tablet die al `nl.aanmeldkiosk.app` draait, werkt gewoon bij naar 1.4.0 (PIN, inlog en
overige instellingen blijven).

- Een tablet met PIN maar **zonder opgeslagen adres** vraagt na het bijwerken *Scan de
  instel-QR-code*. Scan de code uit de generator; de rest blijft staan.
- Een tablet waarop het adres met de hand was aangepast, moet **één keer opnieuw scannen** om
  het siteprofiel weer aan te zetten.
- Een oud profiel `aanmeldfunctie` wordt omgezet naar `blazor-aanmelden`; oude QR-codes en
  bestanden blijven werken.
- De dienst-PIN van de bouwer bestaat niet meer.
- Tablets met de aparte *Kioskbrowser* (`nl.aanmeldkiosk.kiosk`) kunnen niet bijwerken: Android
  werkt niet over pakketten heen bij. Installeer Aanmeldkiosk, verwijder Kioskbrowser en scan de
  instel-QR-code.

### Een tablet inrichten met een QR-code

Maak met de **[QR-generator](https://qr.vandonselaar.nl/)** een instel-QR-code.
Alles gebeurt in je eigen browser: er wordt niets verstuurd of opgeslagen.

**Eerst rondkijken?** Open de **[demo](https://qr.vandonselaar.nl/?demo)**: de generator met voorbeeldgegevens, zonder extensie
of licentie. De knoppen op de voorbeeldtablet werken zoals in de wachtkamer. Je eigen instellingen veranderen niet.

**Snel starten zonder eigen vormgeving?** Gebruik de **[eenvoudige pagina](https://jobvandonselaar.github.io/aanmeldkiosk/qr/eenvoudig.html)**.
Daar staan alleen:

- de download van de app (met uitleg);
- het adres van de aanmeldpagina;
- de *Beheer-PIN* (optioneel; de PIN gaat versleuteld mee);
- de instellingen van de Android-tablet (*Microsoft-account*, *Scherm vastzetten*, *Als startscherm*,
  *Updates melden*, *Meedraaien*). *Passend maken* en *Extra robuust* staan altijd aan; *Camera* volgt
  de aanmeldsite (aan als aanmelden met QR-code aan staat);
- de instel-QR-code.

De tablet toont dan de aanmeldsite zoals hij is (stijl *Origineel*). De app laat eerst zien wat er
verandert en vraagt om bevestiging. Logo, kleuren en teksten pas je later aan met de volledige generator.

<p align="center"><img src="docs/img/qr-generator.png" width="85%" alt="De QR-generator: zijbalk met de schermen links, het tabletvoorbeeld groot in beeld, eronder een lage balk met het paneel en de knoppen"></p>

**Zo ziet de generator eruit.** Links staat een **zijbalk** met de schermen (Startscherm, QR-code, Geboortedatum…),
de opties die bij het gekozen scherm horen, de snelkoppelingen naar de echte site, de stand, opnieuw beginnen, inlezen en help.
Het **tabletvoorbeeld** staat groot in het midden en verandert meteen mee. Onderin staat, in het midden, een lage balk
met drie onderdelen: **Algemeen**, **Stijl** en **Android-tablet**. Een klik opent
het paneel van dat onderdeel boven de balk; nog een klik (of **Esc**) sluit het. Het gekozen onderdeel is donker gevuld, met een pijltje naar het open paneel. Beweeg over een **(i)** voor een
korte uitleg.

- **QR-code** (midden in de balk onderin, naast de drie onderdelen) – toont de actuele code in het klein met het aantal tekens.
  Een klik opent de lade met de instel-QR-code, **PNG**, **Afdrukken** en **Bestand**. Scan hem
  in de app via het beheermenu (5 keer linksonder) › *Instel-QR-code scannen*. Bij afdrukken komt alleen de instel-QR-code op papier.
  Open je de generator op de Android-tablet zelf, dan staat in de lade **Instellen op deze tablet**:
  dat opent de app op dat apparaat met deze instellingen, zonder scannen. Dat werkt bij een nieuwe
  of nog niet ingestelde app. Is de app al ingesteld, tik dan op **Bestand** en open dat via
  Beheermenu › *Instellingen importeren uit bestand*. Voor een andere tablet scan je de QR-code.
- **App op een nieuwe tablet** (knop met titel en downloadicoon linksboven; staat bij het openen uitgeklapt en verdwijnt zodra je iets anders doet) – een QR-code naar de app, drie korte stappen
  en de downloadknop. Scan hem met de camera van de tablet, sta *onbekende apps* toe en tik op
  *Installeren*.
- **Inlezen** (pijl-omlaag-knop linksonder in de zijbalk, zie hieronder).
- **Help** (knop **?** linksonder) – korte uitleg: alleen de app installeren, of werken met een
  instel-QR-code, met privacy, opslaan en meerdere tablets. Open je de generator vanuit de extensie, dan
  staat de help meteen open. **Bekijk de uitleg** start een rondleiding van anderhalve minuut in hetzelfde scherm,
  met voorbeeldgegevens: extensie, alle schermen, de tegels onderin, opslaan en de knoppen linksonder. Je kunt
  pauzeren (spatie) en per hoofdstuk verder of terug (balk rechtsonder, of ← en →). Je eigen instellingen
  veranderen niet.

Is de code te groot (meer dan 1400 tekens), dan scant hij lastig. De generator toont de
**tekenteller** en biedt dan **In twee codes splitsen**: een basiscode (adres, login, PIN,
kiosk, updates, schermstand) en een code met het siteprofiel (stijl, indeling, teksten, talen).
Scan de eerste code en tik daarna op **Nog een code scannen** voor de tweede; de volgorde maakt
niet uit en ze vullen elkaar aan. **Weer één code**
maakt het ongedaan. Is het nog te groot, gebruik dan [een bestand](#het-instellingenbestand-akcfg).

Klik op een QR-code om hem groot te tonen. De vergrote code wordt scherp opgebouwd uit hele
schermpixels per blokje, met een witte rand eromheen, zodat ook een volle code goed scant.
Sluiten kan met **Esc**, met een klik ernaast of met **×**.

**Stand.** Het voorbeeld heeft één vaste maat (16:10, als de Galaxy Tab A11+). Met de twee tabletjes
kies je **liggend of staand**; het voorbeeld toont dan bijvoorbeeld *800 × 1280* staand. Die knoppen
gaan alleen over het voorbeeld. De tablet draait mee, tenzij je bij Android-tablet **Meedraaien**
uitzet: dan blijft het scherm in de stand van het voorbeeld. De maten zijn afgeleid; de echte maat
van jouw tablet staat in Beheermenu › Meer opties › **Info**.

Met de Chrome-extensie staat onder in de zijbalk, vóór het vraagteken, het oog-knopje **Voorbeeld**:
de echte aanmeldsite met jouw stijl in een los venster in de gekozen stand (liggend 16:10 of staand
10:16, op je scherm passend). Wissel je van stand, dan past het open venster zich aan (extensie 1.7.0 of
nieuwer; een oudere extensie toont altijd staand). Sluit het
venster of klik op *Voorbeeld sluiten*; de site staat dan weer in een gewoon venster.

**Schermen kiezen.** Bovenaan staan tabs voor elk scherm, in de volgorde van de
aanmelding: **Startscherm**, **QR-code**, **Geboortedatum**, **Geslacht**, **Aangemeld**,
**Niet gevonden**, **Te laat**, **Niet compleet** en **Foutpagina**. Met de pijltjestoetsen ga
je naar het vorige of volgende scherm. Een scherm dat de patiënt niet te zien krijgt (zoals
*QR-code* zonder QR-knop), staat lichter. Tik je op een instelling, dan springt het voorbeeld
vanzelf naar het scherm waar die instelling over gaat.

**Direct onder het voorbeeld** staan de keuzes die bij het getoonde scherm horen, als vinkjes:

- *Startscherm*: **QR** (de knop "Ik heb een QR code"). Zet je het vinkje uit, dan is de knop
  op de tablet verborgen;
- *Aangemeld*: **Tijdstip**, **Behandelaar**, **Kamer** en **Contactgegevens** (standaard aan),
  onder het label *Zoals in de aanmeldsite*. Vinkje uit = dat onderdeel is op de tablet
  verborgen (bij de afspraakzin valt dat stuk uit de zin; zonder QR-knop heet de andere knop
  *Aanmelden*); dit gaat mee in de QR-code.
  Aanzetten wat de aanmeldsite zelf niet toont kan niet: de aanmeldsite levert het niet.
  Met de extensie worden de instellingen van de aanmeldsite uitgelezen: staat iets daar uit,
  dan is het vinkje grijs en niet aan te zetten (tooltip: *Staat uit op de aanmeldsite; zet
  het daar aan.*). Zet je een vinkje uit terwijl het daar aan staat, dan kleurt het oranje
  (*Verborgen op de tablet. Op de aanmeldsite staat … aan.*). Zonder extensie zijn de vinkjes
  gewoon te bedienen. Aanpassen op de aanmeldsite zelf: met de extensie via **Wijzigen op de
  aanmeldsite** in de uitleeskaart, zonder extensie (na *Bladwijzers gebruiken*) via de bladwijzer
  *★ Instellingen aanmeldsite* in de zijbalk;
- *Geboortedatum*: **Makkelijke geboortedatum-invoer** (standaard aan) – de datum in één keer
  intikken, met controle op fouten;
- *Geslacht*: **Non-binair tonen** (standaard aan). Vrouw en Man staan altijd aan. Zet je het
  vinkje uit, dan verdwijnt de knop *Non-binair* van de tablet; je kunt het vinkje in de
  zijbalk later weer aanzetten. Verbergt een oudere QR-code Vrouw of
  Man, dan verschijnt daarvoor ook een vinkje, zodat je dat kunt terugdraaien.

**In het voorbeeld** klik je op een tekst om hem direct aan te passen (zie
[Teksten en talen](#teksten-en-talen-in-de-generator)). Klik naast de tekst op de **kaart**,
het **logo** of een **knop** om die te selecteren en sleep aan het hoekje om hem groter of
kleiner te maken (zie *Formaat* hieronder). Knoppen die naar een ander scherm gaan, doen
niets; kies het scherm met de tabs. Met de NL/EN-vlag kies je de taal die je bewerkt;
**↺** linksonder brengt je terug naar het startscherm.

Het voorbeeld bootst de aanmeldsite na en is **een indicatie**: lettertypen, afstanden en
details kunnen afwijken. Het echte resultaat zie je met **Kioskweergave** (zie hieronder).

De panelen in het dock zijn allemaal even hoog en passen zonder scrollen (ook op 1366 × 768). De tablet opent altijd
de standaard aanmeldfunctie; dat adres stel je niet in de generator in.

De panelen in het dock (*Algemeen*: naam en PIN | formaat | talen, in drie kolommen; *Stijl*: stijl,
variant, logo, achtergrond en patroon; *Android-tablet*: account en schakelaars):

- **Algemeen** (staat open bij de eerste keer), kolom *Naam en PIN*:
  - **Naam tablet** (bijvoorbeeld *Wachtkamer 1*; alleen voor beheer, je ziet hem in
    Beheermenu > Info);
  - **Beheer-PIN** (*precies 4 cijfers*) – de PIN waarmee je het beheermenu op de tablet opent. Er
    is **geen standaard-PIN**. Laat je het veld leeg, dan staat er *geen PIN*: een nieuwe tablet
    vraagt dan tijdens het instellen zelf om een PIN en start de kiosk pas daarna. Een tablet die
    al is ingesteld, houdt zijn eigen PIN;
  - Met de Chrome-extensie open je de instellingen van de aanmeldsite via **Wijzigen op de
    aanmeldsite** in de uitleeskaart linksboven; de bladwijzerkaartjes hieronder verschijnen dan
    niet. Zonder extensie toont de zijbalk alleen de kaart *Installeer de extensie*. Kan of mag je
    geen extensie installeren, klik dan op *Kan of mag je geen extensie installeren?* en kies
    **Bladwijzers gebruiken** (wordt onthouden; *Toch de extensie* zet het terug). Dan staan onderaan
    de zijbalk twee kaartjes, elk met twee stappen (je ziet dan minder: de instellingen van de
    aanmeldsite worden niet automatisch uitgelezen):
    - **Site-instellingen openen** – de instellingen van de aanmeldsite zelf (logo, kleur,
      welkomstbericht, tijdvak, QR-aanmelding):
      1. Sleep **★ Instellingen aanmeldsite** eenmalig naar de bladwijzerbalk.
      2. Klik op **↗ Aanmeldscherm** (opent het echte aanmeldscherm in een nieuw tabblad), log in met
         het Microsoft-account van de praktijk en klik daar op de bladwijzer. Het adres `/Settings`
         direct openen werkt niet.
    - **Echte site met jouw stijl** – de **echte site precies zoals de tablet hem toont**, met de
      instellingen uit de generator. Zo hoef je niet eerst op de tablet te kijken:
      1. Sleep **★ Kioskweergave** eenmalig naar de bladwijzerbalk.
      2. Klik op **↗ Echte site** en log in op het nieuwe tabblad.
      3. Klik daar op de bladwijzer.

    Het tabblad toont de site dan op de maat van de gekozen tablet (liggend of staand), met
    hetzelfde script en dezelfde stijl als de app. Wat je in de generator verandert, zie je daar
    na een seconde, op het scherm waar je was. Er gaat niets naar de tablet: dat blijft via de
    QR-code. Laat de generator open: de bladwijzer haalt de instellingen daar vandaan. Verschillen
    met de tablet: het lettertype van Windows, en de schermen van de app zelf (beheermenu,
    storingsmelding) zitten er niet in. Vraagt de site opnieuw om in te loggen, log dan in op dat
    tabblad en klik weer op de bladwijzer.

    > **Let op:** dit is een tweede aanmelding met het praktijkaccount. Probeer eerst één keer of
    > de tablet daarbij aangemeld blijft. Kom je op een scherm om een licentie te kiezen, sluit
    > het tabblad dan en kies niets.

  Deze knoppen werken in een nieuw tabblad: in de generator zelf inbedden kan niet, omdat de
  Microsoft-aanmelding niet binnen een andere pagina werkt.
- **Stijl** – wat patiënten zien, elke keuze met één klik:
  - **Stijl**: tegels voor *Premium* (standaard), *Modern*, *Compact*, *Contrast* en
    *Origineel*. De Premium-variant is altijd *Auto* (lichte variant op oudere, tragere tablets);
    een keuze is er niet meer;
  - **Logo** – het logo van de aanmeldsite wordt vanzelf gebruikt zodra de generator de
    site-instellingen heeft uitgelezen (met de extensie); dan is er geen logoveld. Zonder extensie
    of zonder site-logo staat er een klein veld (**+**) voor een voorbeeldlogo; dat blijft alleen
    in je browser en gaat **niet** mee in de QR-code. Het echte logo en de accentkleur zet je in de
    instellingen van de aanmeldsite;
  - **Achtergrond** – een rij rondjes: **A** (zoals de stijl), **praktijkkleur** (een zachte tint
    van de accentkleur uit de aanmeldsite), zeven rustige kleuren en een **kleurkiezer**;
  - **Patroon** – *Geen*, *Stippen*, *Raster*, *Strepen*, *Golven*, *Vormen* of *Zachte gloed*.
    De patronen zijn heel licht, zodat de tekst goed leesbaar blijft. Bij *Contrast* en
    *Origineel* blijft de achtergrond zoals hij is.
- **Algemeen**, kolom *Formaat* – maak de **Kaart**, het **Logo** en de **Knoppen** groter of kleiner
  (60–160%). Dit kan ook door in het voorbeeld te slepen. Met **Herstellen** zet je alles terug.
  De kaart staat altijd in het midden (een *Positie*-keuze bestaat niet meer; oude bestanden
  met een andere positie laden gewoon). De kiosk schaalt mee met elk scherm, liggend en staand.
  Bij de stijl *Origineel* is er geen indeling.
- **Algemeen**, kolom *Talen* – kies welke taal je in het voorbeeld bewerkt en voeg met **+** extra taalvlaggen
  toe. De teksten zelf pas je aan in het voorbeeld (zie
  [hieronder](#teksten-en-talen-in-de-generator)).
- **Android-tablet** – alleen voor de Android-app (de Chrome-extensie negeert dit):
  - **Microsoft-account** (bijv. naam@organisatie.nl): de kiosk vult dat in op de inlogpagina
    (zie [Eenmalig inloggen](#4-eenmalig-inloggen-op-de-aanmeldpagina)); het wachtwoord nooit.
    Na uitlezen van de aanmeldsite staat hier *van de aanmeldsite*;
  - **Scherm vastzetten** (standaard **aan**; zet het uit om te testen);
  - **Als startscherm** (standaard **aan**): de kiosk start vanzelf na een herstart en komt terug
    na de Home-knop. Android vraagt na het scannen één keer om Aanmeldkiosk als startscherm te
    kiezen. Uit = het gewone startscherm van Android komt terug;
  - **Updates melden** (standaard **aan**).

  *Passend maken* en *Extra robuust* staan altijd aan en *Camera toestaan* volgt de aanmeldsite
  (`camera` = aanmelden met QR-code; zonder uitgelezen site aan). De schakelaars zijn alleen
  zichtbaar met `?dev=1`. Oude bestanden of QR-codes met `false` laden gewoon, maar een nieuwe
  export zet `fit` en `cultureGuard` weer op aan.

  De **Schermstand** kies je met de knoppen *Liggend* en *Staand* links in de zijbalk, naast het voorbeeld: het voorbeeld én de tablet volgen.

**Inlezen** (knop met de pijl linksonder) – om een QR-code of bestand van een andere tablet aan
te passen: **Bestand**, **Webcam** of **Plakken** (AK1-tekst, JSON of setup-link). Je kunt een
QR-afbeelding of bestand ook **overal op de pagina laten vallen**, of plakken met Ctrl+V. Hier
staat ook **Standaard**: alles terug naar de standaardwaarden, ook het voorbeeldlogo (zie
[Instellingen later aanpassen](#instellingen-later-aanpassen)).

**De generator onthoudt je instellingen** in deze browser, tot je de browsergegevens wist. De
PIN staat daarin alleen versleuteld: na herladen zie je *PIN behouden*. Met
**Standaard** (bij *Inlezen*) begin je opnieuw; ook het voorbeeldlogo verdwijnt dan. De knop **↺**
linksonder zet alleen het voorbeeld terug naar het startscherm.

In de QR-code en het bestand komen **alle** instellingen, ook de standaardwaarden. Een tablet
die je ermee inricht, staat dus precies zoals op het scherm van de generator.
Bewaar de code als **PNG**, druk hem af of maak er een **PDF** van (*Afdrukken*). Scan
hem daarna op de tablet:

- tik 5 keer linksonder, voer de PIN in (de eerste keer kies je er een) en kies **Instel-QR-code scannen**;
- of open de generator op de tablet zelf (Beheermenu > **Generator openen**) en tik op **Instellen op deze tablet**.

De kiosk laat eerst zien wat er verandert en vraagt om bevestiging.

> ⚠️ **De PIN gaat mee:** de tablet krijgt de PIN die je hier invult. In de QR-code en het
> bestand staat hij versleuteld, dus niet leesbaar voor een gewone QR-lezer. Hang de QR-code
> toch niet zichtbaar op in de wachtkamer.

#### Teksten en talen in de generator

Bovenaan het blok **Talen** staan taaltabs: **NL** (standaard), **EN**, de extra
talen die je hebt toegevoegd, en **+**. Met **+** zet je een extra taalvlag op de tablet:
Duits, Frans, Turks, Pools, Oekraïens (UA) of Arabisch, of een eigen taalcode (bij *Andere
taal*). Je kunt tot 6 extra talen toevoegen.

**Teksten pas je aan in het voorbeeld.** Kies een scherm
met de tabs en klik op een tekst. Een tekst die je kunt aanpassen, krijgt bij aanwijzen een
stippellijn en een potloodje. Klik en typ meteen: de tekst staat zelf in het voorbeeld, met een
blauwe rand, en je past hem ter plekke aan (het veld groeit mee). De opties staan in een eigen
paneel **onder de tablet**, verbonden met de tekst door een stippellijn:

- Het voorbeeld verandert meteen mee. **Enter** of **Klaar** bewaart, **Esc** zet de oude tekst
  terug, **Standaardtekst terugzetten** herstelt de standaardtekst van die taal.
- Staat er nog geen eigen tekst, dan staat de standaardtekst als gewone tekst in het veld en
  typ je erin verder. Wis je alles, of typ je precies de standaardtekst, dan geldt de
  standaardtekst en wordt er niets eigens opgeslagen.
- Ook knopteksten pas je zo aan, zoals *Aanmelden* (de enige knop als QR-aanmelding uit
  staat) en de geslachtskeuzes. Klik op de tekst zelf; klik je op de rand van de knop, dan
  selecteer je hem om de grootte te wijzigen. De geslachtskeuzes vertaalt de aanmeldsite niet:
  de Nederlandse tekst staat onder beide vlaggen.
- Je bewerkt de taal van de gekozen vlag: kies die met de taaltabs, met de vlag in het
  voorbeeld of met de taalknoppen in het paneel.
- Een eigen tekst is in het voorbeeld **gestippeld onderstreept**; onder de taaltabs staat
  hoeveel eigen teksten die taal heeft.
- Bij de **naam van de administratie** en de **locatie** op het startscherm kies je in het
  paneel *Uit de aanmeldsite*, *Weglaten* of *Eigen tekst*. Een weggelaten regel verdwijnt uit
  het voorbeeld; met de vinkjes *Administratie* en *Locatie* in de zijbalk (op
  het startscherm) zet je hem terug.
- In sommige teksten staan *{0}*, *{1}* en *{2}*: die worden vervangen door de tijd, de
  behandelaar en de kamer. Bij een extra taal vind je bij de afspraakregel op *Aangemeld*
  ook **Andere varianten van deze regel**.

Zo werk je het makkelijkst: stel eerst alles in het **Nederlands** in en kies daarna een
andere taal om alleen aan te passen wat je anders wilt.

Bij een extra taal blijft de aanmeldsite zelf Nederlands; de kiosk vertaalt de teksten. Een
paar dingen om te weten:

- Bij **Arabisch** loopt alleen de tekst van rechts naar links; de opbouw van het scherm blijft
  gelijk.
- **Meldingen die de praktijk in de aanmeldsite zelf instelt**, worden niet vertaald.
- Extra talen stel je alleen in via een **QR-code, een bestand of MDM**, niet op de tablet zelf.

Het oude veld *Welkomsttekst (Engels)* bestaat niet meer; het staat nu onder de tab **EN**.
Oude QR-codes en bestanden worden nog gewoon goed ingelezen. Met veel talen en teksten kan de
QR-code te groot worden. De generator meldt dat dan: splits hem in twee codes, of kies
**Bestand** in de QR-lade: een bestand heeft geen groottebeperking.

**Tablet kopiëren.** Staat één tablet goed? Kies daar Beheermenu > Meer opties > **QR-code van deze tablet tonen** en
scan die code op de volgende tablet. Zo heeft die in één keer dezelfde instellingen.

### Het instellingenbestand (.akcfg)

Naast een QR-code kun je de instellingen ook als bestand bewaren: een `.akcfg`-bestand. Dat
is gewone, leesbare tekst (JSON). Een QR-code kan maar een beperkte hoeveelheid tekst bevatten,
maar in een bestand past alles, ook lange eigen teksten en eigen CSS.

- In de generator: **Bestand** in de QR-lade (klik op *QR-code* in het dock).
- Op de tablet, in het beheermenu: **Instellingen laden uit bestand** en
  **Instellingen exporteren naar bestand**. De tablet opent dan de gewone Android-bestandskiezer,
  zodat je bijvoorbeeld een USB-stick, de map Downloads of een clouddrive kunt kiezen. Zolang
  die open is, staat de kioskvergrendeling even uit; daarna gaat hij vanzelf weer aan.

### Instellingen later aanpassen

De generator kan ook **bestaande instellingen inlezen**. Sleep een QR-afbeelding of bestand
ergens op de pagina, of plak een afbeelding met Ctrl+V. Of klik linksonder op **Inlezen** (de
pijl) en kies **Bestand** (PNG, JPG, `.akcfg` of `.json`), houd de QR-code voor de **Webcam**,
of **Plakken** voor de tekst van een QR-code. Met **Standaard** begin je weer helemaal opnieuw.

Zit er al een PIN in de ingelezen instellingen, dan zie je *PIN behouden (ingesteld)*: die
gaat ongewijzigd mee. Wil je een andere PIN, vul dan gewoon een nieuwe in. Met het vinkje
*PIN niet meenemen* houdt de tablet zijn eigen PIN.

Zo pas je de instellingen vanaf een Windows-pc aan:

1. Kies in de generator **Bestand** in de QR-lade en bewaar het bestand op je pc.
2. Wil je later iets veranderen, open dan de generator en lees het bestand in met
   **Inlezen › Bestand** (of sleep het erop).
3. Pas aan wat je wilt.
4. Maak een nieuwe QR-code om te scannen, of sla het bestand opnieuw op en kies op de tablet
   Beheermenu > Meer opties > **Instellingen laden uit bestand**.

---

<a id="voor-it"></a>

## Voor IT: volledige vergrendeling, updates en techniek

- **Volledig vergrendelen (device owner).** Geen Android-meldingen, geen statusbalk, niemand
  kan de app verlaten zonder PIN. Hiervoor is een pc nodig en een tablet zonder accounts.
- **Centraal beheer** via een MDM (Android Enterprise) met beheerde configuratie.
- **Updates publiceren, zelf bouwen en ondertekenen.**
- **Windows-tablet?** (minder gangbaar dan Android) Voor Windows-tablets bestaat Aanmeldkiosk ook als Chrome-extensie
  (niet in S-modus). Zie **[docs/chrome-extensie.md](docs/chrome-extensie.md)**.

Alles staat in **[docs/technisch.md](docs/technisch.md)**.

---

<sub>Afbeeldingen in deze handleiding zijn voorbeelden; de schermen op jouw tablet kunnen er
iets anders uitzien.</sub>
