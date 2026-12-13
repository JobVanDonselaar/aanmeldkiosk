# Aanmeldkiosk

**Een betrouwbare aanmeldzuil in de wachtkamer – die gewoon blijft werken.**

Aanmeldkiosk maakt van een gewone Android-tablet een robuuste aanmeldzuil. De app toont de
aanmeldpagina van je praktijk schermvullend, liggend of staand, en houdt hem de hele dag in de
lucht. Patiënten melden zich aan met hun QR-code of hun geboortedatum.

Hapert er onderweg iets, dan merkt de kiosk dat zelf op en zet het stilletjes weer recht.
Zo kunnen patiënten zich altijd aanmelden, en hoef jij er niet naar om te kijken.

- 🛡️ **Zorgeloos** – kleine haperingen worden vanzelf opgelost, je inlog blijft bewaard.
- 🔒 **Veilig vergrendeld** – patiënten zien alleen de aanmeldpagina; alleen een beheerder kan eruit.
- ✨ **Altijd fris** – staat de tablet even stil, dan begint hij vanzelf weer met een schoon scherm.
- 🚀 **Snel klaar** – app installeren, instel-QR-code scannen, klaar.

---

## Inhoud

- [In 5 minuten klaar](#in-5-minuten-klaar)
- [Dagelijks gebruik](#dagelijks-gebruik)
- [Beheer](#beheer)
- [Instellingen](#instellingen)
- [Kom je er niet uit?](#kom-je-er-niet-uit)
- [Veelgestelde vragen](#veelgestelde-vragen)
- [Inrichten voor jouw organisatie](#inrichten-voor-jouw-organisatie)
- [Voor IT: volledige vergrendeling, updates en techniek](#voor-it)

---

## In 5 minuten klaar

Je hebt nodig: een Android-tablet (Android 7 of nieuwer) met wifi, een lader, de
inloggegevens van het praktijkaccount (Microsoft-account + Authenticator-app) en een
**instel-QR-code**. Die maak je met de [QR-generator](#een-tablet-inrichten-met-een-qr-code);
de app heeft geen eigen adres en weet dus pas wat hij moet tonen na het scannen.

### 1. Download de app

Open op de tablet de pagina met de nieuwste versie:

**➜ [Nieuwste versie downloaden](https://github.com/JobVanDonselaar/aanmeldkiosk/releases/latest)**

Tik onder *Assets* op **`Aanmeldkiosk-…apk`**.

### 2. Installeer de app

1. Open het gedownloade bestand (melding bovenin, of *Mijn bestanden > Downloads*).
2. Vraagt Android om **installeren uit onbekende bronnen** toe te staan? Tik *Instellingen*,
   zet *Toestaan van deze bron* aan, ga terug en tik **Installeren**.
3. Klaar met installeren? Tik **Openen**.

> **Google Play Protect.** De app komt niet uit de Play Store, maar wordt door Play Protect
> gewoon toegelaten (versie **1.1.3** en hoger). Zie je toch een waarschuwing
> ("Onbekende app"), kies dan *Meer details > Toch installeren*.

### 3. Doorloop de installatiewizard

Bij de eerste start opent een wizard met twee wegen:

- **Een adres intikken.** Typ bovenaan het adres van de website en tik op *Volgende*. `https://` hoeft u niet te typen; de app vult het zelf aan.
  Je doorloopt dan een korte wizard met vijf vragen; de kiosk toont daarna die website
  zonder siteprofiel.
- **Een instel-QR-code scannen.** Tik op **Scan instel-QR-code**, controleer wat er verandert en
  bevestig. Alle instellingen komen dan uit de code (zie
  [Inrichten voor jouw organisatie](#inrichten-voor-jouw-organisatie)).

Elke stap legt kort uit wat hij doet en markeert de aanbevolen keuze met **Aanbevolen**. Met
*Vorige* en *Volgende* blader je door de stappen. Alles is later aan te passen in Instellingen.

<p align="center">
  <img src="docs/img/wizard-welkom.png" width="48%" alt="Welkomstscherm van de installatiewizard">
  <img src="docs/img/wizard-keuze.png" width="48%" alt="Wizardstap met aanbevolen keuze">
</p>

| Stap | Wat stel je in? | Standaard |
|---|---|---|
| **Welkom** | Het **adres** van de website, of **Scan instel-QR-code**. Ook uitleg over hoe je de kiosk later weer verlaat. **Onthoud dit!** | – |
| **Beheer-PIN** | Een PIN van 4 tot 12 cijfers voor het beheermenu. Verplicht. | Schrijf hem op een veilige plek op. |
| **Als startscherm instellen** | De kiosk start vanzelf na een herstart of stroomstoring en komt terug na Home. | Aan |
| **Scherm vastzetten** | Patiënten kunnen geen andere apps openen. | Aan |
| **Schermstand** | *Automatisch* (de tablet draait mee), *Liggend* of *Staand*. | Automatisch |
| **Camera** | De website mag de camera gebruiken (bijvoorbeeld voor QR-codes). | Uit |
| **Klaar om te starten** | Controleer je keuzes en tik op *Kiosk starten*. | – |

Het scherm blijft altijd aan zolang de kiosk draait; dat is geen keuze. Controleren op updates
staat aan. Komt de configuratie uit een instel-QR-code met het [siteprofiel](#siteprofiel), dan
komen daar de stappen *Updates*, *Weergave* en *Geslachtsvraag* bij.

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

**Tik 5 keer snel in de hoek linksonder** van het scherm en voer de beheer-PIN in.
Lukt tikken niet goed? **Houd de hoek linksonder 3 seconden ingedrukt.** Dat werkt ook terwijl
de pagina laadt, een foutmelding toont of vastzit.

<p align="center"><img src="docs/img/beheermenu.png" width="70%" alt="Beheermenu van de kiosk"></p>

| Onderdeel | Wat doet het? |
|---|---|
| **Pagina herladen** | Laadt de huidige pagina opnieuw. |
| **Site-beheer openen** *(alleen met siteprofiel)* | Opent het beheerscherm van de aanmeldpagina (licentie of locatie opnieuw instellen, uitloggen). |
| **Site-instellingen openen** *(alleen met siteprofiel)* | Opent de instellingen van de aanmeldpagina zelf: logo, accentkleur, tijdvak en bericht. **Let op:** wat je hier wijzigt, geldt voor **alle tablets van de praktijk**. |
| **Terug naar aanmeldscherm** *(alleen met siteprofiel)* | Laadt het startscherm van de aanmeldpagina opnieuw. Op een beheerpagina van de site staat bovenaan ook de knop **← Terug naar aanmeldscherm**, en de Terug-knop van Android werkt ook. Na 5 minuten zonder aanraking gaat de tablet vanzelf terug. |
| **Cache wissen en herladen** | Grondiger opnieuw laden. Inlog en locatiekeuze blijven bewaard. |
| **Sitegegevens wissen** | Wist de gegevens van de aanmeldpagina; de Microsoft-inlog blijft bewaard. |
| **Volledige reset** | Wist alles, ook de Microsoft-inlog. Daarna opnieuw inloggen met Authenticator. |
| **Herstel-logboek bekijken** | Laat zien wanneer de kiosk iets heeft hersteld. |
| **Info** | Gegevens van de tablet: versie van de app, Android, WebView, geheugen en aantal kernen, de schermgrootte (px en dp), de paginagrootte (CSS px en dpr), hoeveel procent *Passend maken* verkleint, en de stijl die nu actief is (met de reden). Ook het siteprofiel, de schermstand en de naam van de ingeladen instellingen. Verder *Siteversie: … (gewijzigd op …)*: een nieuwe versie van de aanmeldsite zet op zichzelf niets uit. Daaronder staat, met siteprofiel, het blok **Instellingen aanmeldpagina (alleen lezen)**: het tijdvak vóór en na de afspraak, de WID-controle, of aanmelden met QR-code aan staat, hoeveel seconden de patiëntgegevens in beeld blijven, wat het bericht toont en het welkomstbericht van deze locatie. Lukt het ophalen niet, dan zie je de waarden die de tablet als laatste heeft bewaard. Wijzigen doe je via **Site-instellingen openen**. Is de WebView te oud voor Premium, dan staat hier de knop **WebView bijwerken**. |
| **Originele site tonen (alle aanpassingen uit)** *(alleen met siteprofiel)* | Noodknop als de aanmeldpagina er ineens vreemd uitziet (zie [Kom je er niet uit?](#kom-je-er-niet-uit)). Staat hij aan, dan heet deze regel **Aanpassingen weer aan**. |
| **Even origineel bekijken** | Toont tijdelijk de originele site om te vergelijken. Bovenaan in het midden verschijnt het knopje *Origineel · Terug naar aangepast*; na 10 minuten zonder aanraking gaat de kiosk vanzelf terug. |
| **Site lijkt gewijzigd – overweeg originele weergave** | Verschijnt alleen als de kiosk merkt dat de aanmeldpagina anders in elkaar zit dan verwacht. Tik erop om de originele site even te bekijken, of kies *Melding wissen*. |
| **Site gewijzigd – aanpassingen tijdelijk uit** | Staat onder *Let op* als de kiosk zelf is overgeschakeld op de originele site, met de reden en het tijdstip (zie [Kom je er niet uit?](#kom-je-er-niet-uit)). |
| **Aanpassingen opnieuw proberen** | Zet de aanpassingen meteen weer aan. Werkt de site er nog steeds niet mee, dan gaan ze vanzelf weer uit. |
| **Zoek naar updates / Nu bijwerken** | Toont *Update beschikbaar* als er een nieuwe versie is. Tik op **Downloaden**; de update opent in de browser (zie [Hoe installeer ik een update?](#hoe-installeer-ik-een-update)). |
| **Instellingen** | Uiterlijk, teksten, geboortedatum, geslachtsvraag; technisch: herstel, updates. Zie [Instellingen](#instellingen). |
| **Installatiewizard opnieuw** | Doorloop de wizard nog een keer. |
| **Instellingen importeren (QR)** | Scan een instel-QR-code van de generator of van een andere tablet. |
| **Exporteer als QR** | Toont de instellingen van deze tablet als QR-code, om de volgende tablet hetzelfde in te richten. |
| **Instellingen importeren uit bestand** | Open een `.akcfg`-instellingenbestand (van de generator of een andere tablet) via de Android-bestandskiezer. |
| **Instellingen exporteren naar bestand** | Sla alle instellingen op als `.akcfg`-bestand, ook eigen CSS en teksten. |
| **Kiosk verlaten** | Terug naar het gewone Android-startscherm (zie [Kom je er niet uit?](#kom-je-er-niet-uit)). |

De onderdelen voor de aanmeldsite (*Site-beheer openen*, *Site-instellingen openen*, *Terug naar
aanmeldscherm*, de noodknoppen en het blok in Info) zie je alleen als het
[siteprofiel](#siteprofiel) aan staat. De kiosk bekijkt die site-instellingen alleen; hij slaat
zelf nooit iets op via de site.

### Het verborgen menu van de aanmeldpagina

De aanmeldpagina heeft ook een eigen beheerscherm. **Houd de rechterbovenhoek 5 seconden
ingedrukt.** Hiervoor is geen PIN nodig. Je ziet daar onder meer *Opnieuw instellen* en
*Uitloggen* (alleen gebruiken als je weet wat je doet).

De kiosk voegt hier de knop **Kiosk-instellingen** aan toe. Die vraagt de beheer-PIN van de
kiosk en opent dan het beheermenu hierboven.

<p align="center"><img src="docs/img/sitemenu.png" width="60%" alt="Verborgen menu van de aanmeldpagina met de knop Kiosk-instellingen"></p>

---

## Instellingen

Beheermenu > **Instellingen**. Vergeet niet onderaan op **Opslaan** te tikken.

De instellingen bestaan uit twee delen:

1. **Wat de kiosk aanpast aan de aanmeldpagina** – bovenaan, met de kaarten *Uiterlijk*,
   *Teksten*, *Geboortedatum*, *Geslachtsvraag* en *Noodknop*. Hier pas je de dingen aan die
   patiënten zien. Deze kaarten staan er alleen als het [siteprofiel](#siteprofiel) aan staat.
   Daaronder staat de kaart *Tablet*, die er altijd is.
2. **Technische instellingen** – een blok dat standaard dicht staat. Tik erop om het te openen.
   Meestal hoeft hier niets te veranderen.

<p align="center"><img src="docs/img/instellingen.png" width="70%" alt="Instellingen: uiterlijk, teksten, geslachtsvraag en het dichtgeklapte blok Technische instellingen"></p>

### Wat de kiosk aanpast aan de aanmeldpagina

**Logo en kleur van de praktijk volgen** (altijd aan). De tablet toont het logo en de
accentkleur die in de instellingen van de aanmeldsite zelf staan, ook op het eigen laad- en
storingsscherm van de kiosk. Het logo staat groot bovenin de welkomsttegel, boven de begroeting
en de knoppen. Logo
en kleur wijzig je in de site zelf: Beheermenu › **Site-instellingen openen**. Het logo en de kleur
zelf gaan niet mee in de instel-QR-code; alleen dit vinkje gaat mee. Bij de stijl *Origineel* zie je dit vinkje niet.
Het startscherm centreert logo en welkomst automatisch. Upload een groot, scherp logo (bij
voorkeur vierkant, minimaal 500 px) via de site-instellingen.

**Uiterlijk.** Met *Verbeterde weergave* aan krijgt de aanmeldpagina grotere knoppen
en een rustige lay-out. Kies bij **Stijl**:

- **Premium** (aanbevolen) – een luxe, rustige uitstraling.
- **Modern** – licht en vriendelijk.
- **Hoog contrast** – extra duidelijk, voor slechtziende patiënten.
- **Compact** – meer op één scherm, handig op kleine tablets.

Bij **Effecten bij Premium** staat standaard *Automatisch (aanbevolen)*: de kiosk kijkt dan zelf
wat de tablet aankan.

- Is de **Android System WebView** ouder dan versie 105, dan kiest de kiosk vanzelf **Modern**.
- Op een eenvoudigere tablet krijg je Premium **zonder effecten (licht)**: dezelfde stijl, maar
  zonder vervaging en animaties, zodat alles soepel blijft lopen. Dat gebeurt als de tablet:
  - weinig geheugen heeft (minder dan ongeveer 2 GB);
  - Android 10 of ouder heeft;
  - 4 of minder processorkernen heeft;
  - of als de kiosk merkt dat het scherm traag tekent.

Kies je zelf **Altijd met effecten** of **Zonder effecten (licht)**, dan gebruikt de kiosk altijd
jouw keuze. Welke stijl op dit moment actief is, zie je in het beheermenu onder **Info**.

**Scherm passend maken (niet scrollen)** staat standaard aan. Past een scherm van de
aanmeldpagina net niet op de tablet, bijvoorbeeld op een kleinere tablet, dan maakt de kiosk
het iets kleiner. Zo hoeft de patiënt niet te scrollen. Dit werkt bij elke stijl en doet niets
als alles al past.

**Teksten.** Pas de teksten aan die patiënten zien, zoals de welkomsttekst of
*"Meld u zich bij de balie"*. Met de schakelaar **Nederlands | English** bovenaan wissel je
tussen de Nederlandse en Engelse teksten. In elk veld zie je de oorspronkelijke tekst als
voorbeeld; laat je een veld leeg, dan blijft die staan. Een klein bolletje laat zien of de
andere taal ook is aangepast. Wisselt een patiënt met de vlaggetjes van taal, dan verschijnen
direct de juiste teksten. Onder *Overige teksten* kun je per taal losse regels als
`oud => nieuw` toevoegen.

Op het scherm *Aangemeld* staat onder de afspraakregel het welkomstbericht van de locatie. Dat komt uit de
instellingen van de aanmeldsite (per locatie), is niet aanpasbaar in de generator en wordt niet vertaald.
De naam, het e-mailadres en het telefoonnummer van de patiënt blijven eveneens ongewijzigd.

Onder de welkomsttekst staan nog twee keuzes voor het startscherm:

- **Naam van de administratie (achter de welkomsttekst)**
- **Locatieregel (onder de welkomsttekst)**

Bij allebei kies je uit:

- **Tonen zoals de website het geeft** (standaard) – er verandert niets.
- **Weglaten** – de patiënt ziet dit deel niet.
- **Eigen tekst** – vul je eigen naam of locatie in. Die tekst geldt voor Nederlands én Engels.
  Laat je het veld leeg, dan werkt het als *Weglaten*.

Onder elke keuze staat *Nu op de website: "…"*, zodat je ziet wat de aanmeldpagina daar nu
toont. Dat wordt ingevuld zodra het startscherm één keer is getoond.

Kwam je van versie 1.2.2 en had je een eigen welkomsttekst? Dan blijft de naam van de
administratie verborgen, net als eerst. In de QR-generator kies je dit door in het voorbeeld
op de naam of de locatie te klikken.

**Extra talen** (Duits, Frans en meer) stel je niet op de tablet zelf in, maar via een
instel-QR-code, een instellingenbestand of MDM (zie [Teksten en talen](#teksten-en-talen-in-de-generator)).

**Geboortedatum.** *Makkelijke geboortedatum-invoer (dd mm jj)* staat standaard aan (zie
[Aanmelden met geboortedatum](#dagelijks-gebruik)).

**Geslachtsvraag.** Kies welke keuzes patiënten zien. Je kunt bijvoorbeeld
*Non-binair* verbergen. Er blijft altijd minimaal één keuze over. Let op: kiest een patiënt
daardoor een ander geslacht dan in het dossier staat, dan wordt de afspraak mogelijk niet
gevonden en meldt hij zich bij de balie. Aanmelden met QR-code werkt altijd.

**Noodknop.** **Originele site tonen (alle aanpassingen uit)** zet in één keer alle
aanpassingen uit, zonder je instellingen te verliezen (zie
[Kom je er niet uit?](#kom-je-er-niet-uit)). Ziet de pagina er na een wijziging aan de
aanmeldsite vreemd uit? Kijk dan eerst met *Even origineel bekijken* in het beheermenu.

**Tablet.**
- *Beheer-PIN (4 tot 12 cijfers)* – de PIN voor het beheermenu.
- *Kioskmodus (scherm vastzetten)* – laat dit aan.
- *Camera automatisch toestaan (voor de QR-code)* – laat dit aan.
- *Schermstand* – *Automatisch* (standaard), *Liggend* of *Staand*. De wijziging werkt direct.
  Bij *Liggend* en *Staand* draait de tablet nog wel 180°, handig met een standaard waar de
  kabel boven of onder zit.

### Technische instellingen

Dit blok staat standaard dicht. De standaardwaarden zijn voor bijna elke praktijk goed.

- **Website** – het *Adres van de pagina*, de
  *Microsoft-account* (zie [Eenmalig inloggen](#4-eenmalig-inloggen-op-de-aanmeldpagina)), de
  regel *Siteprofiel: actief* met de knop **Uitzetten** (zie [Siteprofiel](#siteprofiel); die
  regel staat er alleen als het profiel aan staat), *Extra robuuste
    werking* (alleen met siteprofiel) en *Eigen CSS*. *Extra robuuste werking* staat standaard aan, ook als de originele
    site wordt getoond. Dit verandert niets aan het uiterlijk: het vangt bekende problemen van de
    aanmeldpagina op, zoals bij het wisselen van taal, zodat het aanmeldscherm blijft werken. Laat het aan.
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
  anders een paar keer per dag. Is er een update, dan verschijnt er een klein pijltje bovenin het
  scherm. De kiosk werkt zichzelf nooit bij: dat doe je in het beheermenu, na de PIN
  (*Zoek naar updates / Nu bijwerken*). Automatisch bijwerken komt pas terug met de Play Store.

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
**Originele site tonen (alle aanpassingen uit)** – in het beheermenu, bovenaan de instellingen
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

In het beheermenu staat dan onder **Let op** de melding *Site gewijzigd – aanpassingen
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
3. de app opnieuw openen: de wizard start weer. Scan de instel-QR-code opnieuw en kies een
   nieuwe PIN.

Na 5 foute PIN-pogingen wacht de kiosk eerst een minuut; elke volgende reeks duurt langer.

---

## Veelgestelde vragen

**Moet ik zelf iets onderhouden of opschonen?**
Nee. De kiosk houdt zichzelf fit en bewaart daarbij de inlog en de gekozen locatie.

**De site ziet er ineens raar uit.**
Dan is de aanmeldsite waarschijnlijk veranderd. Kies in het beheermenu
**Originele site tonen (alle aanpassingen uit)**. Alles wat de kiosk aan het uiterlijk
verandert gaat dan uit; vastzetten en automatisch herstel blijven werken. Met één tik zet je
het later weer aan – je instellingen blijven bewaard.

Vaak heeft de kiosk dit al zelf gedaan: dan zie je in het beheermenu onder **Let op**
*Site gewijzigd – aanpassingen tijdelijk uit*. Je hoeft dan niets te doen; de kiosk probeert de
aanpassingen opnieuw bij een herstart en 's nachts, of direct via **Aanpassingen opnieuw proberen**.

**Ik zie niet de Premium-stijl.**
Dan is een onderdeel van de tablet, **Android System WebView**, waarschijnlijk te oud. De
kiosk gebruikt dan vanzelf *Modern*, zodat alles goed blijft werken. Zo los je het op:

1. Beheermenu > **Info** > **WebView bijwerken**. De Play Store opent op de juiste pagina;
   de kiosk is 10 minuten ontgrendeld.
2. Tik **Bijwerken**.
3. Ga terug naar de kiosk (tik op het **Aanmeldkiosk**-icoon). Hij gebruikt nu Premium.

In het beheermenu onder **Info** zie je de WebView-versie en de stijl die nu actief is. Zie je
*Premium licht* (zonder effecten)? Dan is de tablet wat eenvoudiger (weinig geheugen, Android 10 of ouder, of
4 of minder kernen) en laat de kiosk de animaties weg – dat is zo bedoeld. Info laat ook zien
waarom de kiosk deze stijl koos.

**Moet ik vaak opnieuw inloggen met Authenticator?**
Normaal niet. Alleen na een *Volledige reset*, of als het beleid van je IT-afdeling de inlog na
een tijd laat verlopen.

**De QR-scanner doet niets.**
Controleer of *Camera automatisch toestaan (voor de QR-code)* aan staat (Instellingen > *Tablet*). Welke camera (voor of
achter) gebruikt wordt, bepaalt de aanmeldpagina zelf.

**De tablet vraagt "Scan de instel-QR-code".**
De kiosk heeft geen startadres. Dat gebeurt na een nieuwe installatie, na *Gegevens wissen* en
bij een tablet die je van een oudere versie hebt bijgewerkt zonder opgeslagen adres. Scan de
instel-QR-code; PIN, inlog en overige instellingen blijven bewaard. Zie ook
[Bijwerken naar 1.4.0](#bijwerken-naar-140).

**Hoe installeer ik een update?**
Beheermenu > *Zoek naar updates / Nu bijwerken* > **Downloaden**. De kiosk gaat 10 minuten uit de
kioskmodus en de download opent in de browser. Open het gedownloade bestand en kies **Bijwerken** en
daarna **Openen**. Instellingen, PIN en inlog blijven bewaard. Waarschuwt Play Protect, kies dan
*Meer details* > **Toch installeren**.

**Play Protect blokkeert de app (versie 1.3.5)?**
Versie 1.3.5 kon updates zelf installeren. Play Protect ziet dat bij een app van buiten de Play Store
als risico en kan de installatie blokkeren. Vanaf 1.3.6 is dit er weer uit en gaat bijwerken via de
browser. Is de tablet geblokkeerd: open in de browser
`https://github.com/JobVanDonselaar/aanmeldkiosk/releases/latest`, download `Aanmeldkiosk-…apk` (1.3.6
of nieuwer) en installeer die. Toont Play Protect toch een melding, kies *Meer details* >
**Toch installeren**. Is de app verwijderd, dan scan je na het installeren opnieuw de instel-QR en
log je opnieuw in.

**Kan het ook op een telefoon?**
Ja, de pagina past zich aan het scherm aan. Voor de wachtkamer raden we een tablet aan.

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

- Het profiel staat **standaard uit** en gaat aan via een instel-QR-code, een `.akcfg`-bestand
  of MDM. Je kiest het dus niet in de wizard of in Instellingen.
- Staat het aan, dan zie je in Instellingen onder *Technische instellingen › Website* de regel
  *Siteprofiel: actief* met de knop **Uitzetten**. Daarna is de kiosk een gewone kioskbrowser:
  vergrendeling, camera, automatisch herstel en eigen CSS blijven werken, de aanpassingen voor de
  aanmeldsite verdwijnen. Weer aanzetten kan alleen met een instel-QR-code of bestand.
- Kaarten, menu-items en wizardstappen voor de aanmeldsite verschijnen alleen met profiel aan.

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

**Snel starten zonder eigen vormgeving?** Gebruik de **[eenvoudige pagina](https://jobvandonselaar.github.io/aanmeldkiosk/qr/eenvoudig.html)**.
Daar staan alleen de download van de app (met uitleg), het adres van de aanmeldpagina, de
tabletinstellingen (*Scherm vastzetten*, *Camera toestaan*, *Updates melden*, *Passend maken*,
*Extra robuust*, schermstand) en de instel-QR-code. De tablet toont dan de aanmeldsite zoals hij
is (stijl *Origineel*); de PIN kies je op de tablet na het scannen. Logo, kleuren en teksten
pas je later aan met de volledige generator.

<p align="center"><img src="docs/img/qr-generator.png" width="85%" alt="De QR-generator: het tabletvoorbeeld groot in beeld, eronder een paneel met instellingen en het dock"></p>

**Zo ziet de generator eruit.** Het **tabletvoorbeeld** staat groot in het midden en verandert
meteen mee. Onderin staat een **dock** met vijf onderdelen: **Koppeling**, **Stijl**,
**Indeling**, **Teksten** en **Tablet**. Een klik opent het paneel van dat onderdeel boven het
dock; nog een klik (of **Esc**) sluit het. De tablet schuift mee omhoog, zodat je hem altijd
ziet. Beweeg over een **(i)** voor een korte uitleg.

- **QR-code** (rechts in het dock) – toont de actuele code in het klein met het aantal tekens.
  Een klik opent de lade met de instel-QR-code, **PNG**, **Afdrukken** en **Bestand**. Scan hem
  in de app met *Scan instel-QR-code*. Bij afdrukken komt alleen de instel-QR-code op papier.
- **App op een nieuwe tablet** (knop met titel en downloadicoon linksboven; staat bij het openen uitgeklapt en verdwijnt zodra je iets anders doet) – een QR-code naar de app, drie korte stappen
  en de downloadknop. Scan hem met de camera van de tablet, sta *onbekende apps* toe en tik op
  *Installeren*.
- **Inlezen** (knop rechtsboven, zie hieronder).
- **Help** (knop **?** rechtsboven) – korte uitleg: alleen de app installeren, of werken met een
  instel-QR-code, met privacy, opslaan en meerdere tablets.

Is de code te groot (meer dan 1400 tekens), dan scant hij lastig. De generator toont de
**tekenteller** en biedt dan **In twee codes splitsen**: een basiscode (adres, login, PIN,
kiosk, updates, schermstand) en een code met het siteprofiel (stijl, indeling, teksten, talen).
Scan de eerste code en tik daarna op **Nog een code scannen** voor de tweede; de volgorde maakt
niet uit en ze vullen elkaar aan. **Weer één code**
maakt het ongedaan. Is het nog te groot, gebruik dan [een bestand](#het-instellingenbestand-akcfg).

Klik op een QR-code om hem groot te tonen. De vergrote code wordt scherp opgebouwd uit hele
schermpixels per blokje, met een witte rand eromheen, zodat ook een volle code goed scant.
Sluiten kan met **Esc**, met een klik ernaast of met **×**.

**Tablet en stand.** Rechtsboven kies je de tablet (standaard **Galaxy Tab A11+**, plus
acht vergelijkbare Samsung-modellen; de CSS-maat volgt uit het scherm) en met de twee tabletjes
**liggend of staand**. Het voorbeeld toont dan die maat, bijvoorbeeld *800 × 1280* staand. Staat
*Schermstand* op Staand, dan begint het voorbeeld staand. De maten zijn afgeleid; de echte maat
van jouw tablet staat in Beheermenu › **Info**.

**Schermen kiezen.** Bovenaan staan tabs voor elk scherm, in de volgorde van de
aanmelding: **Startscherm**, **QR-code**, **Geboortedatum**, **Geslacht**, **Aangemeld**,
**Niet gevonden**, **Te laat**, **Niet compleet** en **Foutpagina**. Met de pijltjestoetsen ga
je naar het vorige of volgende scherm. Een scherm dat de patiënt niet te zien krijgt (zoals
*QR-code* zonder QR-knop), staat lichter. Tik je op een instelling, dan springt het voorbeeld
vanzelf naar het scherm waar die instelling over gaat.

**Direct onder het voorbeeld** staan de keuzes die bij het getoonde scherm horen, als vinkjes:

- *Startscherm*: **Knop "Ik heb een QR code" tonen** (alleen voor het voorbeeld; de knop zelf
  zet je aan in de instellingen van de aanmeldsite);
- *Aangemeld*: **Tijdstip afspraak**, **Behandelaar naam**, **Kamernaam** en **Contactgegevens
  patiënt** (standaard aan), onder het label *Zoals in de aanmeldsite*. Dit zijn de instellingen
  *Bericht* van de aanmeldsite zelf: zet ze gelijk aan wat daar staat, dan klopt het voorbeeld.
  Ze gaan niet mee in de QR-code (aanpassen doe je in de aanmeldsite, via de bladwijzer
  *★ Instellingen aanmeldsite*);
- *Geboortedatum*: **Makkelijke geboortedatum-invoer** (standaard aan) – de datum in één keer
  intikken, met controle op fouten;
- *Geslacht*: **Non-binair tonen** (standaard aan). Vrouw en Man staan altijd aan. Zet je het
  vinkje uit, dan verdwijnt de knop *Non-binair* van de tablet; in het voorbeeld staat dan
  *Non-binair verborgen – aanzetten*, waarmee je hem terugzet. Verbergt een oudere QR-code Vrouw of
  Man, dan verschijnt daarvoor ook een vinkje, zodat je dat kunt terugdraaien.

**In het voorbeeld** klik je op een tekst om hem direct aan te passen (zie
[Teksten en talen](#teksten-en-talen-in-de-generator)). Klik naast de tekst op de **kaart**,
het **logo** of een **knop** om die te selecteren en sleep aan het hoekje om hem groter of
kleiner te maken (zie *Indeling* hieronder). Knoppen die naar een ander scherm gaan, doen
niets; kies het scherm met de tabs. Met de NL/EN-vlag kies je de taal die je bewerkt;
**↺** rechtsboven brengt je terug naar het startscherm.

Het voorbeeld bootst de aanmeldsite na en is **een indicatie**: lettertypen, afstanden en
details kunnen afwijken. Het echte resultaat zie je met **Op de echte site bekijken ↗** onder
het voorbeeld.

De panelen in het dock:

- **Koppeling** (staat open bij de eerste keer):
  - **Naam tablet** (bijvoorbeeld *Wachtkamer 1*; alleen voor beheer, je ziet hem in
    Beheermenu > Info);
  - **Microsoft-account** (bijv. naam@organisatie.nl): de kiosk vult dat in op de inlogpagina
    (zie [Eenmalig inloggen](#4-eenmalig-inloggen-op-de-aanmeldpagina)); het wachtwoord nooit;
  - **Aanmeldscherm** – het adres dat de tablet opent. Staat het standaardadres erin, dan zie je
    **✓ Standaard aanmeldfunctie**; klik erop om een ander adres in te vullen voor een andere dienst;
  - **Beheer-PIN** (*4–12 cijfers*) – de PIN waarmee je het beheermenu op de tablet opent. Er
    is **geen standaard-PIN**. Laat je het veld leeg, dan staat er *geen PIN*: een nieuwe tablet
    vraagt dan tijdens het instellen zelf om een PIN en start de kiosk pas daarna. Een tablet die
    al is ingesteld, houdt zijn eigen PIN;
  - **Aanmeldscherm openen ↗** – opent het echte aanmeldscherm in een nieuw tabblad. Log in met
    het Microsoft-account van de praktijk en controleer of inloggen en het aanmeldscherm werken;
  - **★ Instellingen aanmeldsite** – een **bladwijzer** voor de instellingen van de
    aanmeldsite zelf (logo, kleur, welkomstbericht, tijdvak, QR-aanmelding). Sleep hem naar de
    bladwijzerbalk, open het aanmeldscherm en log in, en klik dan op de bladwijzer. Het
    adres `/Settings` direct openen werkt niet;
  - **Echt bekijken ↗** en de bladwijzer **★ Kioskweergave** – de **echte site precies zoals de
    tablet hem toont**, met de instellingen uit de generator. Zo hoef je niet eerst op de tablet
    te kijken. Zo werkt het:
    1. Sleep **★ Kioskweergave** eenmalig naar de bladwijzerbalk.
    2. Klik op **Echt bekijken ↗** (of onder het voorbeeld op *Op de echte site bekijken ↗*) en
       log in op het nieuwe tabblad.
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
    *Origineel*. Bij Premium kies je de **Variant**: *Auto* (standaard: de lichte variant op
    oudere, tragere tablets), *Volledig* of *Licht*;
  - **Logo** (**+**) – een voorbeeldlogo, alleen voor het voorbeeld. Het blijft in je browser (tot
    je op **×** of **Standaard** drukt) en gaat **niet** mee in de QR-code. Het echte logo en de accentkleur zet je in de instellingen
    van de aanmeldsite: op de tablet via Beheermenu › **Site-instellingen openen**, of met de
    bladwijzer;
  - **Achtergrond** – een rij rondjes: **A** (zoals de stijl), **praktijkkleur** (een zachte tint
    van de accentkleur uit de aanmeldsite), zeven rustige kleuren en een **kleurkiezer**;
  - **Patroon** – *Geen*, *Stippen*, *Raster*, *Strepen*, *Golven*, *Vormen* of *Zachte gloed*.
    De patronen zijn heel licht, zodat de tekst goed leesbaar blijft. Bij *Contrast* en
    *Origineel* blijft de achtergrond zoals hij is.
- **Indeling** – maak de **Kaart**, het **Logo** en de **Knoppen** groter of kleiner
  (60–160%) en kies de **Positie** van de kaart: *Boven*, *Midden* of *Onder*. Dit kan ook
  door in het voorbeeld te slepen. Met **Herstellen** zet je alles terug. De kiosk schaalt mee
  met elk scherm, liggend en staand. Bij de stijl *Origineel* is er geen indeling.
- **Teksten** – kies welke taal je in het voorbeeld bewerkt en voeg met **+** extra taalvlaggen
  toe. De teksten zelf pas je aan in het voorbeeld (zie
  [hieronder](#teksten-en-talen-in-de-generator)).
- **Tablet** – vijf tegels die je met één klik aan- of uitzet: **Scherm vastzetten**
  (standaard **uit** – zet het aan als de tablet klaar is voor de wachtkamer), **Camera
  toestaan** (standaard **aan**, nodig voor de QR-code van de patiënt), **Updates melden**,
  **Passend maken** en **Extra robuust** (alle drie aan). Daaronder de **Schermstand**:
  *Automatisch* (standaard), *Liggend* of *Staand*; het voorbeeld volgt.

**Inlezen** (knop met de pijl rechtsboven) – om een QR-code of bestand van een andere tablet aan
te passen: **Bestand**, **Webcam** of **Plakken** (AK1-tekst, JSON of setup-link). Je kunt een
QR-afbeelding of bestand ook **overal op de pagina laten vallen**, of plakken met Ctrl+V. Hier
staat ook **Standaard**: alles terug naar de standaardwaarden, ook het voorbeeldlogo (zie
[Instellingen later aanpassen](#instellingen-later-aanpassen)).

**De generator onthoudt je instellingen** in deze browser, tot je de browsergegevens wist. De
PIN staat daarin alleen versleuteld: na herladen zie je *PIN behouden*. Met
**Standaard** (bij *Inlezen*) begin je opnieuw; ook het voorbeeldlogo verdwijnt dan. De knop **↺**
rechtsboven zet alleen het voorbeeld terug naar het startscherm.

In de QR-code en het bestand komen **alle** instellingen, ook de standaardwaarden. Een tablet
die je ermee inricht, staat dus precies zoals op het scherm van de generator.
Bewaar de code als **PNG**, druk hem af of maak er een **PDF** van (*Afdrukken*). Scan
hem daarna op de tablet:

- bij de eerste start: **Scan instel-QR-code** op het welkomstscherm van de wizard;
- later: Beheermenu > **Instellingen importeren (QR)**.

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
stippellijn en een potloodje. Er opent een klein venster bij de tekst:

- Typ je eigen tekst; het voorbeeld verandert meteen mee. **Enter** of **Klaar** bewaart,
  **Esc** zet de oude tekst terug, **Standaardtekst** maakt het veld leeg.
- Leeg = de standaardtekst van die taal (die staat grijs in het veld).
- Ook knopteksten pas je zo aan, zoals *Aanmelden* (de enige knop als QR-aanmelding uit
  staat) en de geslachtskeuzes. Klik op de tekst zelf; klik je op de rand van de knop, dan
  selecteer je hem om de grootte te wijzigen. De geslachtskeuzes vertaalt de aanmeldsite niet:
  de Nederlandse tekst staat onder beide vlaggen.
- Je bewerkt de taal van de gekozen vlag: kies die met de taaltabs of met de vlag in het
  voorbeeld.
- Een eigen tekst is in het voorbeeld **gestippeld onderstreept**; onder de taaltabs staat
  hoeveel eigen teksten die taal heeft.
- Bij de **naam van de administratie** en de **locatie** op het startscherm kies je in het
  venster *Uit de aanmeldsite*, *Weglaten* of *Eigen tekst*. Een weggelaten regel staat in
  het voorbeeld doorgestreept, zodat je hem terug kunt zetten.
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

**Tablet kopiëren.** Staat één tablet goed? Kies daar Beheermenu > **Exporteer als QR** en
scan die code op de volgende tablet. Zo heeft die in één keer dezelfde instellingen.

### Het instellingenbestand (.akcfg)

Naast een QR-code kun je de instellingen ook als bestand bewaren: een `.akcfg`-bestand. Dat
is gewone, leesbare tekst (JSON). Een QR-code kan maar een beperkte hoeveelheid tekst bevatten,
maar in een bestand past alles, ook lange eigen teksten en eigen CSS.

- In de generator: **Bestand** in de QR-lade (klik op *QR-code* in het dock).
- Op de tablet, in het beheermenu: **Instellingen importeren uit bestand** en
  **Instellingen exporteren naar bestand**. De tablet opent dan de gewone Android-bestandskiezer,
  zodat je bijvoorbeeld een USB-stick, de map Downloads of een clouddrive kunt kiezen. Zolang
  die open is, staat de kioskvergrendeling even uit; daarna gaat hij vanzelf weer aan.

### Instellingen later aanpassen

De generator kan ook **bestaande instellingen inlezen**. Sleep een QR-afbeelding of bestand
ergens op de pagina, of plak een afbeelding met Ctrl+V. Of klik rechtsboven op **Inlezen** (de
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
   Beheermenu > **Instellingen importeren uit bestand**.

---

<a id="voor-it"></a>

## Voor IT: volledige vergrendeling, updates en techniek

- **Volledig vergrendelen (device owner).** Geen Android-meldingen, geen statusbalk, niemand
  kan de app verlaten zonder PIN. Hiervoor is een pc nodig en een tablet zonder accounts.
- **Centraal beheer** via een MDM (Android Enterprise) met beheerde configuratie.
- **Updates publiceren, zelf bouwen en ondertekenen.**

Alles staat in **[docs/technisch.md](docs/technisch.md)**.

---

<sub>Afbeeldingen in deze handleiding zijn voorbeelden; de schermen op jouw tablet kunnen er
iets anders uitzien.</sub>
