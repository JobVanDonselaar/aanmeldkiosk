"use strict";
/*
 * editor/screens.js: de vaste gegevens van de schermnabootsing en de bewerkmodus.
 *   - LIST       de negen schermen (start, qr, birthday, gender, done, notfound, toolate, wid, error)
 *   - PREV       waar de terugpijl per scherm naartoe gaat
 *   - TX         de tekstentabel [nl, en] van de aanmeldsite (zelfde als SiteTexts.kt)
 *   - TEXT_GROUPS, SCREEN_OF   welke teksten er per scherm zijn (voor "Alle teksten")
 *   - PARTS      per scherm de bewerkbare onderdelen: teksten en aan/uit-schakelaars, elk met de
 *                configuratiesleutel waarin het resultaat komt (zie editor/config.js)
 *   - overige    voorbeeldgegevens, vlaggen en hulplijsten voor mock.js
 * Gebruikt door de generator (docs/qr/index.html) en door de bewerkpagina van de Chrome-extensie
 * (chrome-extensie/pages/bewerk.js). Geen DOM, geen globale toestand: alleen gegevens.
 * Werkt als gewoon script (window.akEditor.screens) en via require().
 */
(function (root) {
  const E = root.akEditor = root.akEditor || {};

  const svgUrl = s => "data:image/svg+xml," + encodeURIComponent(s);

  /** De schermen in de volgorde van de schermbalk. */
  const LIST = [
    { id: "start", label: "Startscherm" },
    { id: "qr", label: "QR-code" },
    { id: "birthday", label: "Geboortedatum" },
    { id: "gender", label: "Geslacht" },
    { id: "done", label: "Aangemeld" },
    { id: "notfound", label: "Niet gevonden" },
    { id: "toolate", label: "Te laat" },
    { id: "wid", label: "Niet compleet" },
    { id: "error", label: "Foutpagina" },
  ];
  // Where the site's back arrow leads from each screen.
  const PREV = { qr: "start", birthday: "start", gender: "birthday", notfound: "start", toolate: "start", wid: "start", error: "start" };

  // Site texts [nl, en]; the English ones come from the site's own translation file (same as SiteTexts.kt).
  const TX = {
    welcome: ["Welkom bij praktijk", "Welcome to practice"],
    qr_button: ["Ik heb een QR code", "I have a QR code"],
    manual_button: ["Zonder QR code aanmelden", "Sign in without QR code"],
    checkin_button: ["Aanmelden", "Check in"],
    qr_instruction: ["Houd uw QR-code voor de camera om uzelf aan te melden.", "Hold your QR code in front of the camera to check-in"],
    qr_loading: ["Video stream aan het laden", "Video stream aan het laden"],
    birthday_title: ["Selecteer uw geboortedatum", "Select your date of birth"],
    continue_button: ["Ga verder", "Continue"],
    gender_title: ["Wat is uw geslacht?", "What is your gender"],
    // The site does not translate the gender labels: the Dutch text shows under both flags (NL_ONLY).
    female: ["vrouw", "vrouw"],
    nonbinary: ["non-binair", "non-binair"],
    male: ["man", "man"],
    checked_in_title: ["U bent aangemeld", "You are signed in"],
    check_contact: ["Controleer alstublieft uw contactgegevens", "Please check your contact details"],
    not_found_title: ["Afspraak niet gevonden", "Appointment not found"],
    too_late_title: ["U bent laat", "You are late"],
    wid_title: ["Uw inschrijving is nog niet compleet", "Your registration is not yet complete"],
    error_title: ["Er ging iets mis.", "Something went wrong"],
    go_to_desk: ["Meld u zich bij de balie", "Please report to the front desk"],
    next_patient: ["Volgende patiënt", "Next patient"],
    back_button: ["Terug", "Back"],
  };
  /** Gender labels stay Dutch on the English site too: they can't be set per language there. */
  const NL_ONLY = ["female", "nonbinary", "male"];

  // Which texts there are, per screen ("+" = only matters for extra languages: the site translates those itself).
  const TEXT_GROUPS = [
    ["Startscherm", "start", ["qr_button", "manual_button", "checkin_button"]],
    ["QR-code scannen", "qr", ["qr_instruction", "qr_loading"]],
    ["Geboortedatum", "birthday", ["birthday_title", "+day", "+month", "+year", "continue_button"]],
    ["Geslacht", "gender", ["gender_title", "female", "nonbinary", "male"]],
    ["Aangemeld", "done", ["checked_in_title", "check_contact", "+appt_time_with_room", "+appt_with_room", "+appt_time_room", "+appt_with_time", "+appt_room", "+appt_with", "+appt_time", "+family", "+checking_in"]],
    ["Meldingen", "toolate", ["not_found_title", "too_late_title", "wid_title", "error_title", "go_to_desk", "next_patient", "back_button"]],
  ];
  const SCREEN_OF = { not_found_title: "notfound", wid_title: "wid", error_title: "error", back_button: "error" };

  /**
   * Per scherm wat er te bewerken valt.
   *   texts    sleutels van TX (of van de extra teksten in talen.json) die op dit scherm staan; bewerkt als
   *            eigen tekst per taal: config.texts / config.textsEn / config.langTexts[code]
   *   own      eigen regels van het startscherm (naam administratie, locatie): config.welcomeNameText / welcomeLocationText
   *            (nl), anders in de teksten van die taal onder "name" / "location"
   *   toggles  aan/uit-onderdelen:
   *              key + off/on   configuratiesleutel met zijn waarde als het onderdeel verborgen / zichtbaar is
   *              key + value    sleutel is een lijst (hideGender): het onderdeel is verborgen als de waarde erin staat
   *              preview        schakelaar van het voorbeeld; de generator zet uit-gevinkte onderdelen in config.hideSite (qr, time, doctor, room, contact)
   *   fixed    tekst die uit de aanmeldsite zelf komt en hier niet te bewerken is
   */
  const PARTS = {
    start: {
      texts: ["welcome", "qr_button", "manual_button", "checkin_button"],
      own: ["name", "location"],
      toggles: [
        { id: "name", label: "Administratie", key: "welcomeNameMode", off: "hide", on: "show" },
        { id: "location", label: "Locatie", key: "welcomeLocationMode", off: "hide", on: "show" },
        { id: "qr", label: "QR-knop", preview: "qr",
          note: "Uit: de knop is verborgen op de tablet. Aan kan alleen als QR-aanmelden op de aanmeldsite aanstaat." },
      ],
    },
    qr: { texts: ["qr_instruction", "qr_loading"] },
    birthday: {
      texts: ["birthday_title", "day", "month", "year", "continue_button"],
      toggles: [{ id: "easyDate", label: "Makkelijke datuminvoer", key: "birthday", off: false, on: true }],
    },
    gender: {
      texts: ["gender_title", "female", "nonbinary", "male"],
      toggles: [
        { id: "nonbinary", label: "Non-binair", key: "hideGender", value: "nonbinair" },
        // Vrouw and Man are always on; only an imported code that hides them can still show these.
        { id: "female", label: "Vrouw", key: "hideGender", value: "vrouw", legacy: true },
        { id: "male", label: "Man", key: "hideGender", value: "man", legacy: true },
      ],
    },
    done: {
      texts: ["checked_in_title", "check_contact", "appt_time_with_room", "appt_with_room", "appt_time_room", "appt_with_time", "appt_room", "appt_with", "appt_time", "next_patient"],
      toggles: [
        // Like the check-in site's own settings (Bericht, per locatie); unchecked hides the part on the tablet (hideSite), switching it on is up to the site.
        { id: "apptTime", label: "Tijdstip", preview: "apT" },
        { id: "apptWho", label: "Behandelaar", preview: "apW" },
        { id: "apptRoom", label: "Kamer", preview: "apR" },
        { id: "contact", label: "Contactgegevens", preview: "contact" },
      ],
      fixed: ["message"],
    },
    notfound: { texts: ["not_found_title", "go_to_desk", "next_patient"] },
    toolate: { texts: ["too_late_title", "go_to_desk", "next_patient"] },
    wid: { texts: ["wid_title", "go_to_desk", "next_patient"] },
    error: { texts: ["error_title", "go_to_desk", "back_button"] },
  };
  const FIXED_MSG = "Deze tekst komt uit de instellingen van de aanmeldsite (per locatie). Wijzig hem met de bladwijzer Instellingen aanmeldscherm.";

  const NL_NAMES = { nl: "Nederlands", en: "Engels", de: "Duits", fr: "Frans", tr: "Turks", pl: "Pools", uk: "Oekraïens", ar: "Arabisch", es: "Spaans", bg: "Bulgaars", fa: "Perzisch (Farsi)", it: "Italiaans", pt: "Portugees" };
  const MAX_LANGS = 6;
  const LANG_CODE = /^[a-z]{2,3}$/;

  // Sample data of the mock-up.
  const SAMPLE = { name: "Praktijk Voorbeeld", loc: "Hoofdlocatie" };
  const APPT_KEYS = { "111": "appt_time_with_room", "011": "appt_with_room", "101": "appt_time_room", "110": "appt_with_time", "001": "appt_room", "010": "appt_with", "100": "appt_time" };
  const APPT_SAMPLE = ["07:45", "Jos van de Ven", "Kamer 1-A"];
  const APPT = ["Uw afspraak is om 10:30 in kamer 2", "Your appointment is at 10:30 in room 2"];

  // Which text a clicked label belongs to.
  const ED_LABEL_KEY = { vrouw: "female", nonbinair: "nonbinary", man: "male" };
  const ED_NL_KEY = { Dag: "day", Maand: "month", Jaar: "year" };
  const ED_NAV = ["qr", "birthday", "scan", "gender", "continue", "next", "back"];
  const ED_TITLES = { welcome: "Welkomsttekst", name: "Naam administratie", location: "Locatie" };
  const LABELS = { vrouw: "vrouw", nonbinair: "non-binair", man: "man" };

  const FLAG_NL = svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 6"><path fill="#ae1c28" d="M0 0h9v2H0z"/><path fill="#fff" d="M0 2h9v2H0z"/><path fill="#21468b" d="M0 4h9v2H0z"/></svg>');
  const FLAG_EN = svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 30"><path fill="#012169" d="M0 0h60v30H0z"/><path stroke="#fff" stroke-width="6" d="M0 0l60 30M60 0L0 30"/><path stroke="#c8102e" stroke-width="2" d="M0 0l60 30M60 0L0 30"/><path stroke="#fff" stroke-width="10" d="M30 0v30M0 15h60"/><path stroke="#c8102e" stroke-width="6" d="M30 0v30M0 15h60"/></svg>');
  // Stand-in for the practice logo: square, like most logos uploaded to the check-in site.
  const LOGO_DEFAULT = svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect x="3" y="3" width="194" height="194" rx="34" fill="#f1f5f9" stroke="#94a3b8" stroke-width="4" stroke-dasharray="12 9"/><circle cx="100" cy="80" r="34" fill="none" stroke="#64748b" stroke-width="8"/><path d="M78 80h44M100 58v44" stroke="#64748b" stroke-width="8" stroke-linecap="round"/><text x="100" y="160" font-family="Segoe UI,Arial,sans-serif" font-size="27" font-weight="700" fill="#64748b" text-anchor="middle">Uw logo</text></svg>');
  const BTN = "btn [--btn-bg:theme(colors.custom.500)] [--btn-border:theme(colors.custom.600/90%)]";
  const ICONS = {
    vrouw: '<circle cx="32" cy="24" r="14"/><path d="M32 38v20M24 50h16"/>',
    nonbinair: '<circle cx="32" cy="32" r="13"/><path d="M32 19V5M26 9l6-5 6 5M32 45v14M25 53h14"/>',
    man: '<circle cx="27" cy="37" r="14"/><path d="M37 27l17-17M42 9h12v12"/>',
  };
  const BACKSPACE = '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="w-8 h-8"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9.75 14.25 12m0 0 2.25 2.25M14.25 12l2.25-2.25M14.25 12 12 14.25m-2.58 4.92-6.374-6.375a1.125 1.125 0 0 1 0-1.59L9.42 4.83c.21-.211.497-.33.795-.33H19.5a2.25 2.25 0 0 1 2.25 2.25v10.5a2.25 2.25 0 0 1-2.25 2.25h-9.284c-.298 0-.585-.119-.795-.33Z"/></svg>';

  E.screens = {
    LIST, PREV, TX, NL_ONLY, TEXT_GROUPS, SCREEN_OF, PARTS, FIXED_MSG, NL_NAMES, MAX_LANGS, LANG_CODE, SAMPLE,
    APPT_KEYS, APPT_SAMPLE, APPT, ED_LABEL_KEY, ED_NL_KEY, ED_NAV, ED_TITLES, LABELS,
    FLAG_NL, FLAG_EN, LOGO_DEFAULT, BTN, ICONS, BACKSPACE, svgUrl,
  };
  if (typeof module === "object" && module && module.exports) module.exports = E.screens;
})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this);
