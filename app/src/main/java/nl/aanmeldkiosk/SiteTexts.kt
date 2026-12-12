package nl.aanmeldkiosk

/**
 * Texts of the check-in site that can be changed in Instellingen ("Teksten op de website"), per
 * language. Matching is on the visible text of an element: the Dutch original gets the Dutch
 * replacement and the English original the English one, so switching the site's NL/EN flag
 * needs no detection. English originals come from the site's own translation file.
 */
object SiteTexts {
    class Entry(val key: String, val screen: String, val original: String, val en: String, val prefix: Boolean = false, val nlOnly: Boolean = false)

    val ENTRIES = listOf(
        Entry("welcome", "Startscherm", "Welkom bij praktijk", "Welcome to practice", prefix = true),
        Entry("qr_button", "Startscherm", "Ik heb een QR code", "I have a QR code"),
        Entry("manual_button", "Startscherm", "Zonder QR code aanmelden", "Sign in without QR code"),
        Entry("checkin_button", "Startscherm", "Aanmelden", "Check in"),
        Entry("qr_instruction", "QR-code scannen", "Houd uw QR-code voor de camera om uzelf aan te melden.", "Hold your QR code in front of the camera to check-in"),
        Entry("qr_loading", "QR-code scannen", "Video stream aan het laden", "Video stream aan het laden"),
        Entry("birthday_title", "Geboortedatum", "Selecteer uw geboortedatum", "Select your date of birth"),
        Entry("continue_button", "Geboortedatum", "Ga verder", "Continue"),
        Entry("gender_title", "Geslacht", "Wat is uw geslacht?", "What is your gender"),
        // The site does not translate the gender labels: the Dutch text shows under both flags.
        Entry("female", "Geslacht", "vrouw", "vrouw", nlOnly = true),
        Entry("nonbinary", "Geslacht", "non-binair", "non-binair", nlOnly = true),
        Entry("male", "Geslacht", "man", "man", nlOnly = true),
        Entry("checked_in_title", "Aangemeld", "U bent aangemeld", "You are signed in"),
        Entry("check_contact", "Aangemeld", "Controleer alstublieft uw contactgegevens", "Please check your contact details"),
        Entry("not_found_title", "Afspraak niet gevonden", "Afspraak niet gevonden", "Appointment not found"),
        Entry("too_late_title", "Te laat", "U bent laat", "You are late"),
        Entry("wid_title", "Inschrijving niet compleet", "Uw inschrijving is nog niet compleet", "Your registration is not yet complete"),
        Entry("error_title", "Foutpagina", "Er ging iets mis.", "Something went wrong"),
        Entry("go_to_desk", "Meerdere schermen", "Meld u zich bij de balie", "Please report to the front desk"),
        Entry("next_patient", "Meerdere schermen", "Volgende patiënt", "Next patient"),
        Entry("back_button", "Foutpagina", "Terug", "Back"),
    )

    fun original(e: Entry, lang: String) = if (lang == "en") e.en else e.original

    /** Parses "oud => nieuw" lines; lines without "=>" are ignored. */
    fun parseReplacements(text: String): Map<String, String> =
        text.lines().mapNotNull { line ->
            val i = line.indexOf("=>")
            if (i <= 0) null else {
                val from = line.substring(0, i).trim()
                val to = line.substring(i + 2).trim()
                if (from.isEmpty()) null else from to to
            }
        }.toMap()
}