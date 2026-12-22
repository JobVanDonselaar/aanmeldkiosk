# Afspraken voor agents

Antwoord in het Nederlands, kort en zakelijk. De handleiding staat in `README.md` (praktijk) en
`docs/technisch.md` (IT). Houd die bij als er iets verandert.

## Projectregels

- **Merkregel:** de namen van de aanmeldsite-leverancier en het moederbedrijf komen niet voor in
  docs, releasenotes of de app. Uitzonderingen: de generator vult de URL van de
  aanmeldfunctie vooraf in, de app heeft die URL als technische standaard in de code
  (`KioskPrefs.DEFAULT_URL`), nergens zichtbaar in de app, en de uitleg (README, docs, infopagina,
  generator) noemt het adres in de `--kiosk`-snelkoppeling voor Edge en Chrome.
- **In-app installer:** sinds 1.4.1 standaard uit; updates gaan via de browser. Play Protect
  blokkeerde v1.3.5 (installer mét apparaatbeheerder) en ook variant A (installer zonder
  apparaatbeheerder, 1.5.3 t/m 1.4.0): waarschuwing op een telefoon, installeren onmogelijk op een
  tablet. Niet weer aanzetten; automatisch bijwerken pas met de Play Store. Er zijn nog geen
  productietablets.
- **Echte aanmeldsite:** nooit op *Uitloggen* of *Opnieuw instellen* drukken, `/Licence/Select` niet
  bezoeken, site-instellingen alleen lezen (een POST overschrijft het hele object).
- **Geen adb** op tablets van de praktijk.
- **Generator** (`docs/qr/index.html`): testen in Chrome op 1920×1080, met een E2E-controle
  (bewerken → QR → decoderen). Maak screenshots van wijzigingen aan de UI.
- **App-wijziging:** `versionCode` en `versionName` ophogen, bouwen, en altijd met
  dezelfde signing key.
- **Versienummers:** generator, extensie (`manifest.json`) en APK (`versionName`) delen de eerste twee
  cijfers (nu 1.7; 1.5 is overgeslagen omdat tags v1.5.x al bestaan). Die gaan samen omhoog als een wijziging meer dan één onderdeel raakt (bijv. een
  nieuwe config-sleutel): dan krijgen alle drie hetzelfde nieuwe nummer. Het laatste cijfer telt per
  onderdeel: een fix in alleen de app wordt 1.3.x voor de app, de extensie blijft staan (geen onnodige
  Store-beoordeling). De generator (`GEN_VERSION`) toont de hoogste versie van de reeks.
  `versionCode` loopt altijd op (de updatecontrole kijkt daarnaar).
- GitHub-account: `$env:GH_TOKEN=(gh auth token --user JobVanDonselaar)`.

## Regisseur

- **Werkwijze: lokaal**: sessies committen op hun eigen worktree-branch, de regisseur squash-merget
  naar `main` en pusht naar `origin` (JobVanDonselaar/aanmeldkiosk).
- **Hoofdbranch:** `main`, hoofd-checkout `C:\Code\AndroidTabletRefresh`.
- **Controles:** geen tests of CI. De app moet bouwen: `.\gradlew.bat assembleRelease`.
  Voor een generatorwijziging: de E2E-controle hierboven.
- **Release notes:** geen bestand; ze gaan mee met de GitHub-release (`-Notes`).
- **Na een merge:** raakt de merge `docs/`, controleer dan of Pages opnieuw gebouwd is:
  `gh api repos/JobVanDonselaar/aanmeldkiosk/pages/builds/latest`.
- **Publiceren:** `.\publiceer-update.ps1 -Notes "…"`. Dat maakt een GitHub-release met de
  APK en `version.json` (met sha256). Altijd eerst vragen.
- **Productie:** de echte aanmeldsite en de tablets van de praktijk alleen gebruiken zoals bij de
  projectregels staat.
