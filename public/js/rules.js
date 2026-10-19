// A quick check of the invoice model against a subset of the EN 16931 business rules and the
// German XRechnung CIUS rules (BR-DE-xx), plus a few extra plausibility checks (ids starting with HINT-).
// This is not the official KoSIT validator: no XML Schema check, and far fewer rules.
// Every finding: { id, sev: 'error'|'warning'|'info', official, en: { msg, fix }, de: { msg, fix } }
(function (root) {
  'use strict';
  const ER = root.ER = root.ER || {};

  // ---------------------------------------------------------------- texts
  // key: [severity, en message, en fix, de message, de fix]. {placeholders} are filled from params.
  const T = {
    'BR-01': ['error', 'The file does not say which standard it follows: the specification identifier (BT-24) is missing.', 'Add the specification identifier, for XRechnung: urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0.',
      'Die Datei gibt nicht an, welchem Standard sie folgt: Die Spezifikationskennung (BT-24) fehlt.', 'Spezifikationskennung ergänzen, für XRechnung: urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0.'],
    'BR-02': ['error', 'The invoice number (BT-1) is missing.', 'Every invoice needs a unique invoice number.', 'Die Rechnungsnummer (BT-1) fehlt.', 'Jede Rechnung braucht eine eindeutige Rechnungsnummer.'],
    'BR-03': ['error', 'The invoice date (BT-2) is missing.', 'Add the date the invoice was issued.', 'Das Rechnungsdatum (BT-2) fehlt.', 'Ausstellungsdatum der Rechnung ergänzen.'],
    'BR-04': ['error', 'The invoice type code (BT-3) is missing, so it is unclear whether this is an invoice or a credit note.', 'Add a type code, usually 380 (invoice) or 381 (credit note).',
      'Der Rechnungsart-Code (BT-3) fehlt, daher ist unklar, ob es eine Rechnung oder eine Gutschrift ist.', 'Code ergänzen, meist 380 (Rechnung) oder 381 (Gutschrift).'],
    'BR-CL-01': ['error', 'The invoice type code "{code}" is not in the code list allowed by EN 16931.', 'Use a valid UNTDID 1001 code such as 380, 381 or 384.',
      'Der Rechnungsart-Code "{code}" ist in EN 16931 nicht zulässig.', 'Gültigen UNTDID-1001-Code verwenden, z. B. 380, 381 oder 384.'],
    'BR-05': ['error', 'The invoice currency (BT-5) is missing.', 'Add the ISO 4217 currency code, e.g. EUR.', 'Die Rechnungswährung (BT-5) fehlt.', 'ISO-4217-Währungscode ergänzen, z. B. EUR.'],
    'BR-CL-04': ['error', 'The currency code "{code}" is not a valid ISO 4217 code.', 'Use a three-letter currency code such as EUR.', 'Der Währungscode "{code}" ist kein gültiger ISO-4217-Code.', 'Dreistelligen Währungscode wie EUR verwenden.'],
    'BR-06': ['error', 'The seller name (BT-27) is missing.', 'Add the legal name of the seller.', 'Der Name des Verkäufers (BT-27) fehlt.', 'Vollständigen Namen des Verkäufers ergänzen.'],
    'BR-07': ['error', 'The buyer name (BT-44) is missing.', 'Add the legal name of the buyer.', 'Der Name des Käufers (BT-44) fehlt.', 'Vollständigen Namen des Käufers ergänzen.'],
    'BR-08': ['error', 'The seller postal address (BG-5) is missing.', 'Add the seller address.', 'Die Anschrift des Verkäufers (BG-5) fehlt.', 'Anschrift des Verkäufers ergänzen.'],
    'BR-09': ['error', 'The seller country code (BT-40) is missing.', 'Add the ISO country code, e.g. DE.', 'Der Ländercode des Verkäufers (BT-40) fehlt.', 'ISO-Ländercode ergänzen, z. B. DE.'],
    'BR-10': ['error', 'The buyer postal address (BG-8) is missing.', 'Add the buyer address.', 'Die Anschrift des Käufers (BG-8) fehlt.', 'Anschrift des Käufers ergänzen.'],
    'BR-11': ['error', 'The buyer country code (BT-55) is missing.', 'Add the ISO country code, e.g. DE.', 'Der Ländercode des Käufers (BT-55) fehlt.', 'ISO-Ländercode ergänzen, z. B. DE.'],
    'BR-CL-14': ['error', 'The country code "{code}" ({who}) is not a valid ISO 3166 code.', 'Use a two-letter country code such as DE, AT or FR.', 'Der Ländercode "{code}" ({who}) ist kein gültiger ISO-3166-Code.', 'Zweistelligen Ländercode wie DE, AT oder FR verwenden.'],
    'BR-12': ['error', 'The sum of all line amounts (BT-106) is missing.', 'Add the line total in the document totals.', 'Die Summe der Positionsbeträge (BT-106) fehlt.', 'Summe der Positionen in den Gesamtbeträgen ergänzen.'],
    'BR-13': ['error', 'The total without VAT (BT-109) is missing.', 'Add the net total.', 'Der Gesamtbetrag ohne Umsatzsteuer (BT-109) fehlt.', 'Nettogesamtbetrag ergänzen.'],
    'BR-14': ['error', 'The total with VAT (BT-112) is missing.', 'Add the gross total.', 'Der Gesamtbetrag mit Umsatzsteuer (BT-112) fehlt.', 'Bruttogesamtbetrag ergänzen.'],
    'BR-15': ['error', 'The amount due for payment (BT-115) is missing.', 'Add the amount the buyer has to pay.', 'Der fällige Zahlungsbetrag (BT-115) fehlt.', 'Zu zahlenden Betrag ergänzen.'],
    'BR-16': ['error', 'The invoice has no line items (BG-25).', 'Every invoice needs at least one line.', 'Die Rechnung enthält keine Positionen (BG-25).', 'Mindestens eine Rechnungsposition ergänzen.'],
    'BR-21': ['error', 'Line {lines}: the line number (BT-126) is missing.', 'Give every line an identifier.', 'Position {lines}: Die Positionsnummer (BT-126) fehlt.', 'Jeder Position eine Kennung geben.'],
    'BR-22': ['error', 'Line {lines}: the quantity (BT-129) is missing.', 'Add the invoiced quantity.', 'Position {lines}: Die Menge (BT-129) fehlt.', 'Berechnete Menge ergänzen.'],
    'BR-23': ['error', 'Line {lines}: the unit of measure (BT-130) is missing.', 'Add a unit code such as C62 (piece) or HUR (hour).', 'Position {lines}: Die Mengeneinheit (BT-130) fehlt.', 'Einheitencode ergänzen, z. B. C62 (Stück) oder HUR (Stunde).'],
    'BR-24': ['error', 'Line {lines}: the line amount (BT-131) is missing.', 'Add the net amount of the line.', 'Position {lines}: Der Positionsbetrag (BT-131) fehlt.', 'Nettobetrag der Position ergänzen.'],
    'BR-25': ['error', 'Line {lines}: the item name (BT-153) is missing.', 'Say what was sold or done.', 'Position {lines}: Die Artikel- oder Leistungsbezeichnung (BT-153) fehlt.', 'Angeben, was geliefert oder geleistet wurde.'],
    'BR-26': ['error', 'Line {lines}: the net unit price (BT-146) is missing.', 'Add the price per unit.', 'Position {lines}: Der Nettopreis (BT-146) fehlt.', 'Preis pro Einheit ergänzen.'],
    'BR-27': ['error', 'Line {lines}: the net unit price (BT-146) is negative.', 'Prices must not be negative. Use a negative quantity or a credit note instead.', 'Position {lines}: Der Nettopreis (BT-146) ist negativ.', 'Preise dürfen nicht negativ sein. Stattdessen negative Menge oder Gutschrift verwenden.'],
    'BR-28': ['error', 'Line {lines}: the gross unit price (BT-148) is negative.', 'Prices must not be negative.', 'Position {lines}: Der Bruttopreis (BT-148) ist negativ.', 'Preise dürfen nicht negativ sein.'],
    'BR-CO-04': ['error', 'Line {lines}: the VAT category (BT-151) is missing.', 'Give every line a VAT category code (S, Z, E, AE, K, G, O, L or M).', 'Position {lines}: Die Umsatzsteuerkategorie (BT-151) fehlt.', 'Jeder Position einen Kategorie-Code geben (S, Z, E, AE, K, G, O, L oder M).'],
    'BR-CL-18': ['error', 'The VAT category code "{code}" is unknown.', 'Use one of S, Z, E, AE, K, G, O, L, M.', 'Der Umsatzsteuer-Kategoriecode "{code}" ist unbekannt.', 'Einen der Codes S, Z, E, AE, K, G, O, L, M verwenden.'],
    'FMT-NUMBER': ['error', 'Not a valid number: {fields}.', 'Amounts need a dot as decimal separator and no thousands separator, e.g. 1234.50.', 'Keine gültige Zahl: {fields}.', 'Beträge brauchen einen Punkt als Dezimaltrennzeichen und kein Tausendertrennzeichen, z. B. 1234.50.'],
    'FMT-DATE': ['error', 'The {field} "{raw}" is not a valid date in the required format ({format}).', 'Write dates as {format}.', 'Das Datum {field} "{raw}" ist kein gültiges Datum im verlangten Format ({format}).', 'Datum im Format {format} angeben.'],
    'BR-CO-09': ['error', 'The VAT ID "{vat}" ({who}) does not start with a two-letter country prefix.', 'VAT IDs start with the country code, e.g. DE123456789.', 'Die USt-IdNr. "{vat}" ({who}) beginnt nicht mit einem zweistelligen Länderpräfix.', 'USt-IdNrn. beginnen mit dem Ländercode, z. B. DE123456789.'],
    'HINT-USTID-FORMAT': ['warning', 'The German VAT ID "{vat}" ({who}) does not have the form DE plus 9 digits.', 'Check the number: a German USt-IdNr. is DE followed by exactly 9 digits.', 'Die deutsche USt-IdNr. "{vat}" ({who}) hat nicht die Form DE plus 9 Ziffern.', 'Nummer prüfen: Eine deutsche USt-IdNr. besteht aus DE und genau 9 Ziffern.'],
    'HINT-USTID-CHECK': ['warning', 'The check digit of the German VAT ID "{vat}" ({who}) does not match, so it is probably mistyped.', 'Compare it with the official confirmation of the Bundeszentralamt für Steuern.', 'Die Prüfziffer der deutschen USt-IdNr. "{vat}" ({who}) passt nicht, sie ist wahrscheinlich vertippt.', 'Mit der Bestätigung des Bundeszentralamts für Steuern vergleichen.'],
    'BR-CO-26': ['error', 'The seller cannot be identified: no seller identifier (BT-29), legal registration (BT-30) or VAT ID (BT-31).', 'Add at least one of them, normally the VAT ID.', 'Der Verkäufer ist nicht identifizierbar: keine Kennung (BT-29), keine Registernummer (BT-30) und keine USt-IdNr. (BT-31).', 'Mindestens eines davon ergänzen, normalerweise die USt-IdNr.'],
    'BR-CO-25': ['error', 'An amount is due, but there is neither a due date (BT-9) nor payment terms (BT-20).', 'Add a due date or payment terms.', 'Es ist ein Betrag fällig, aber weder ein Fälligkeitsdatum (BT-9) noch Zahlungsbedingungen (BT-20) sind angegeben.', 'Fälligkeitsdatum oder Zahlungsbedingungen ergänzen.'],
    'BR-49': ['error', 'A payment method has no payment means code (BT-81).', 'Add the code, e.g. 58 for SEPA credit transfer.', 'Einer Zahlungsart fehlt der Code (BT-81).', 'Code ergänzen, z. B. 58 für SEPA-Überweisung.'],
    'BR-61': ['error', 'Payment by credit transfer is requested, but no account (BT-84) is given.', 'Add the IBAN the buyer should pay to.', 'Es wird Zahlung per Überweisung verlangt, aber kein Konto (BT-84) angegeben.', 'IBAN ergänzen, auf die der Käufer zahlen soll.'],
    'BR-DE-19': ['warning', 'The IBAN "{iban}" is not valid (the check digits do not match).', 'Check the account number for typos before paying.', 'Die IBAN "{iban}" ist ungültig (die Prüfziffern passen nicht).', 'Kontonummer vor der Zahlung auf Tippfehler prüfen.'],
    'BR-DE-20': ['warning', 'The debited account "{iban}" for the direct debit is not a valid IBAN.', 'Check the account number.', 'Das zu belastende Konto "{iban}" für die Lastschrift ist keine gültige IBAN.', 'Kontonummer prüfen.'],
    'HINT-IBAN': ['warning', 'The IBAN "{iban}" is not valid (the check digits do not match).', 'Check the account number for typos before paying.', 'Die IBAN "{iban}" ist ungültig (die Prüfziffern passen nicht).', 'Kontonummer vor der Zahlung auf Tippfehler prüfen.'],
    'HINT-BIC': ['warning', 'The BIC "{bic}" does not have a valid format (8 or 11 characters).', 'Check the BIC; for SEPA payments the IBAN alone is enough.', 'Die BIC "{bic}" hat kein gültiges Format (8 oder 11 Zeichen).', 'BIC prüfen; für SEPA-Zahlungen reicht die IBAN.'],
    'BR-CO-10': ['error', 'The line total (BT-106) is {doc}, but the lines add up to {calc}.', 'Recalculate the document totals from the lines.', 'Die Summe der Positionen (BT-106) ist {doc}, die Positionen ergeben aber {calc}.', 'Gesamtbeträge aus den Positionen neu berechnen.'],
    'BR-CO-11': ['error', 'The allowance total (BT-107) is {doc}, but the allowances add up to {calc}.', 'Make the total match the listed allowances.', 'Die Summe der Nachlässe (BT-107) ist {doc}, die Nachlässe ergeben aber {calc}.', 'Summe an die aufgeführten Nachlässe anpassen.'],
    'BR-CO-12': ['error', 'The charge total (BT-108) is {doc}, but the charges add up to {calc}.', 'Make the total match the listed charges.', 'Die Summe der Zuschläge (BT-108) ist {doc}, die Zuschläge ergeben aber {calc}.', 'Summe an die aufgeführten Zuschläge anpassen.'],
    'BR-CO-13': ['error', 'The net total (BT-109) is {doc}, but line total minus allowances plus charges is {calc}.', 'Recalculate the net total.', 'Der Nettobetrag (BT-109) ist {doc}, Positionssumme minus Nachlässe plus Zuschläge ergibt aber {calc}.', 'Nettobetrag neu berechnen.'],
    'BR-CO-14': ['error', 'The VAT total (BT-110) is {doc}, but the VAT breakdown adds up to {calc}.', 'Make the VAT total match the sum of the VAT breakdown.', 'Die Umsatzsteuer gesamt (BT-110) ist {doc}, die Aufschlüsselung ergibt aber {calc}.', 'Steuerbetrag an die Summe der Aufschlüsselung anpassen.'],
    'BR-CO-15': ['error', 'The gross total (BT-112) is {doc}, but net total plus VAT is {calc}.', 'Recalculate the gross total.', 'Der Bruttobetrag (BT-112) ist {doc}, Netto plus Umsatzsteuer ergibt aber {calc}.', 'Bruttobetrag neu berechnen.'],
    'BR-CO-16': ['error', 'The amount due (BT-115) is {doc}, but gross total minus prepaid plus rounding is {calc}.', 'Recalculate the amount due.', 'Der fällige Betrag (BT-115) ist {doc}, Brutto minus Anzahlungen plus Rundung ergibt aber {calc}.', 'Fälligen Betrag neu berechnen.'],
    'BR-CO-17': ['error', 'VAT {cat} {rate} %: the VAT amount is {doc}, but {base} × {rate} % = {calc}.', 'VAT per category is the taxable amount times the rate, rounded to 2 decimals.', 'Umsatzsteuer {cat} {rate} %: Der Steuerbetrag ist {doc}, {base} × {rate} % ergibt aber {calc}.', 'Steuer je Kategorie ist Bemessungsgrundlage mal Satz, auf 2 Stellen gerundet.'],
    'BR-CO-18': ['error', 'The invoice has no VAT breakdown (BG-23).', 'Add one VAT breakdown per VAT category and rate, also for 0 % and exempt invoices.', 'Die Rechnung hat keine Umsatzsteuer-Aufschlüsselung (BG-23).', 'Je Kategorie und Satz eine Aufschlüsselung ergänzen, auch bei 0 % oder steuerfreien Rechnungen.'],
    'HINT-LINE-CALC': ['warning', 'Line {line}: {qty} × {price} gives {calc}, but the line amount is {doc}.', 'Check quantity, price and discounts of this line.', 'Position {line}: {qty} × {price} ergibt {calc}, der Positionsbetrag ist aber {doc}.', 'Menge, Preis und Rabatte dieser Position prüfen.'],
    'PEPPOL-EN16931-R040': ['error', 'An allowance or charge of {doc} does not equal its base {base} × {pct} % = {calc}.', 'Recalculate the allowance or charge.', 'Ein Nachlass oder Zuschlag von {doc} entspricht nicht Basis {base} × {pct} % = {calc}.', 'Nachlass oder Zuschlag neu berechnen.'],
    'BR-45': ['error', 'VAT breakdown {cat}: the taxable amount (BT-116) is missing.', 'Add the taxable amount per category.', 'Aufschlüsselung {cat}: Die Bemessungsgrundlage (BT-116) fehlt.', 'Bemessungsgrundlage je Kategorie ergänzen.'],
    'BR-46': ['error', 'VAT breakdown {cat}: the VAT amount (BT-117) is missing.', 'Add the VAT amount per category (0.00 if no VAT).', 'Aufschlüsselung {cat}: Der Steuerbetrag (BT-117) fehlt.', 'Steuerbetrag je Kategorie ergänzen (0.00 ohne Steuer).'],
    'BR-47': ['error', 'A VAT breakdown has no VAT category code (BT-118).', 'Add the category code.', 'Eine Aufschlüsselung hat keinen Kategorie-Code (BT-118).', 'Kategorie-Code ergänzen.'],
    'BR-48': ['error', 'VAT breakdown {cat}: the VAT rate (BT-119) is missing.', 'Add the rate (0 for exempt or reverse charge).', 'Aufschlüsselung {cat}: Der Steuersatz (BT-119) fehlt.', 'Steuersatz ergänzen (0 bei Steuerbefreiung oder Reverse Charge).'],
    'CAT-01': ['error', 'Lines use VAT category {cat} ({catName}), but the VAT breakdown has no entry for it.', 'Add a VAT breakdown for category {cat}.', 'Positionen verwenden Kategorie {cat} ({catName}), die Aufschlüsselung enthält sie aber nicht.', 'Aufschlüsselung für Kategorie {cat} ergänzen.'],
    'CAT-02': ['error', 'Category {cat} ({catName}) requires the seller VAT ID (BT-31), tax number (BT-32) or tax representative VAT ID (BT-63).', 'Add the seller VAT ID or tax number.', 'Kategorie {cat} ({catName}) verlangt USt-IdNr. (BT-31), Steuernummer (BT-32) oder USt-IdNr. des Steuervertreters (BT-63).', 'USt-IdNr. oder Steuernummer des Verkäufers ergänzen.'],
    'CAT-02-VAT': ['error', 'Category {cat} ({catName}) requires the seller VAT ID (BT-31) or the tax representative VAT ID (BT-63); a tax number is not enough.', 'Add the seller VAT ID.', 'Kategorie {cat} ({catName}) verlangt die USt-IdNr. des Verkäufers (BT-31) oder des Steuervertreters (BT-63); eine Steuernummer reicht nicht.', 'USt-IdNr. des Verkäufers ergänzen.'],
    'CAT-02-BUYER': ['error', 'Category {cat} ({catName}) requires the buyer VAT ID (BT-48).', 'Add the VAT ID of the buyer. Without it, reverse charge or a tax-free EU supply does not apply.', 'Kategorie {cat} ({catName}) verlangt die USt-IdNr. des Käufers (BT-48).', 'USt-IdNr. des Käufers ergänzen. Ohne sie gelten Reverse Charge bzw. steuerfreie EU-Lieferung nicht.'],
    'CAT-02-O': ['error', 'Category O (not subject to VAT) must not carry VAT IDs, but the invoice has {which}.', 'Remove the VAT IDs or use the right category.', 'Kategorie O (nicht steuerbar) darf keine USt-IdNrn. enthalten, die Rechnung hat aber {which}.', 'USt-IdNrn. entfernen oder richtige Kategorie wählen.'],
    'CAT-05-POS': ['error', 'Line {lines}: category S (standard rate) needs a VAT rate above 0.', 'Use category Z, E or another code for 0 %, or enter the correct rate.', 'Position {lines}: Kategorie S (Regelsatz) braucht einen Steuersatz über 0.', 'Für 0 % Kategorie Z, E oder einen anderen Code verwenden oder richtigen Satz eintragen.'],
    'CAT-05-ZERO': ['error', 'Line {lines}: category {cat} ({catName}) must have a VAT rate of 0.', 'Set the rate to 0 or use category S.', 'Position {lines}: Kategorie {cat} ({catName}) muss den Steuersatz 0 haben.', 'Satz auf 0 setzen oder Kategorie S verwenden.'],
    'CAT-05-NONE': ['error', 'Line {lines}: category O (not subject to VAT) must not have a VAT rate.', 'Remove the rate from these lines.', 'Position {lines}: Kategorie O (nicht steuerbar) darf keinen Steuersatz haben.', 'Steuersatz aus diesen Positionen entfernen.'],
    'CAT-08': ['error', 'VAT breakdown {cat}{rateTxt}: the taxable amount is {doc}, but the matching lines, allowances and charges add up to {calc}.', 'Recalculate the taxable amount for this category.', 'Aufschlüsselung {cat}{rateTxt}: Die Bemessungsgrundlage ist {doc}, die zugehörigen Positionen, Nachlässe und Zuschläge ergeben aber {calc}.', 'Bemessungsgrundlage dieser Kategorie neu berechnen.'],
    'CAT-09': ['error', 'VAT breakdown {cat} ({catName}): the VAT amount must be 0, but it is {doc}.', 'No VAT is charged in this category, so the amount is 0.00.', 'Aufschlüsselung {cat} ({catName}): Der Steuerbetrag muss 0 sein, ist aber {doc}.', 'In dieser Kategorie wird keine Steuer berechnet, der Betrag ist 0.00.'],
    'CAT-10-NO': ['error', 'VAT breakdown {cat} ({catName}) must not contain an exemption reason.', 'Remove the exemption reason; it only belongs to exempt categories.', 'Aufschlüsselung {cat} ({catName}) darf keinen Befreiungsgrund enthalten.', 'Befreiungsgrund entfernen; er gehört nur zu steuerfreien Kategorien.'],
    'CAT-10-YES': ['error', 'VAT breakdown {cat} ({catName}) needs an exemption reason (BT-120 text or BT-121 code).', 'Add why no VAT is charged, {ex}.', 'Aufschlüsselung {cat} ({catName}) braucht einen Befreiungsgrund (BT-120 Text oder BT-121 Code).', 'Angeben, warum keine Steuer berechnet wird, {ex}.'],
    'BR-O-11': ['error', 'Category O (not subject to VAT) cannot be combined with other VAT categories in one invoice.', 'Split the invoice or correct the categories.', 'Kategorie O (nicht steuerbar) kann nicht mit anderen Kategorien in einer Rechnung kombiniert werden.', 'Rechnung aufteilen oder Kategorien korrigieren.'],
    'BR-IC-11': ['error', 'An intra-EU supply (K) needs the delivery date (BT-72) or the invoicing period (BG-14).', 'Add when the goods were delivered.', 'Eine innergemeinschaftliche Lieferung (K) braucht das Lieferdatum (BT-72) oder den Abrechnungszeitraum (BG-14).', 'Angeben, wann geliefert wurde.'],
    'BR-IC-12': ['error', 'An intra-EU supply (K) needs the deliver-to country (BT-80).', 'Add the delivery address country.', 'Eine innergemeinschaftliche Lieferung (K) braucht das Lieferland (BT-80).', 'Land der Lieferanschrift ergänzen.'],
    'HINT-DUE-BEFORE': ['warning', 'The due date ({due}) is before the invoice date ({date}).', 'Check the due date.', 'Das Fälligkeitsdatum ({due}) liegt vor dem Rechnungsdatum ({date}).', 'Fälligkeitsdatum prüfen.'],
    'HINT-FUTURE': ['warning', 'The invoice date ({date}) is in the future.', 'Check the invoice date.', 'Das Rechnungsdatum ({date}) liegt in der Zukunft.', 'Rechnungsdatum prüfen.'],
    // profiles
    'HINT-PROFILE-MIN': ['error', '{profile} is not an e-invoice under § 14 UStG: it does not carry all invoice details as structured data. Since 2025 it counts as an "other invoice" (BMF letter of 15 October 2024).', 'Ask the sender for ZUGFeRD EN 16931 (COMFORT), EXTENDED, XRECHNUNG or a plain XRechnung file.',
      '{profile} ist keine E-Rechnung nach § 14 UStG, weil nicht alle Rechnungsangaben strukturiert enthalten sind. Seit 2025 gilt sie als "sonstige Rechnung" (BMF-Schreiben vom 15. Oktober 2024).', 'Beim Absender ZUGFeRD EN 16931 (COMFORT), EXTENDED, XRECHNUNG oder eine XRechnung anfordern.'],
    'HINT-PROFILE-UNKNOWN': ['warning', 'Unknown specification identifier "{id}". The checks below assume plain EN 16931.', 'For XRechnung use urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0.', 'Unbekannte Spezifikationskennung "{id}". Die Prüfungen unten gehen von EN 16931 aus.', 'Für XRechnung urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0 verwenden.'],
    'HINT-XR-OLD': ['warning', 'This is XRechnung {v}. The current version is 3.0; some recipients, including public-sector portals, reject older versions.', 'Update the invoicing software to XRechnung 3.0.', 'Das ist XRechnung {v}. Aktuell ist Version 3.0; manche Empfänger, auch Portale der öffentlichen Hand, lehnen ältere Versionen ab.', 'Rechnungssoftware auf XRechnung 3.0 aktualisieren.'],
    'HINT-NOT-XR': ['info', 'This is {profile}, not XRechnung, so the German XRechnung rules (BR-DE) were not checked. Between businesses in Germany it is a valid e-invoice format; public-sector buyers usually require XRechnung.', 'Nothing to fix for B2B. For public-sector buyers, send XRechnung.',
      'Das ist {profile}, keine XRechnung, daher wurden die deutschen XRechnung-Regeln (BR-DE) nicht geprüft. Zwischen Unternehmen in Deutschland ist das ein gültiges E-Rechnungsformat; öffentliche Auftraggeber verlangen meist XRechnung.', 'Für B2B nichts zu tun. An öffentliche Auftraggeber XRechnung senden.'],
    // XRechnung (German CIUS)
    'BR-DE-1': ['error', 'Payment instructions (BG-16) are missing: the invoice does not say how to pay.', 'Add a payment method, e.g. code 58 (SEPA credit transfer) with IBAN.', 'Zahlungsanweisungen (BG-16) fehlen: Die Rechnung sagt nicht, wie bezahlt werden soll.', 'Zahlungsart ergänzen, z. B. Code 58 (SEPA-Überweisung) mit IBAN.'],
    'BR-DE-2': ['error', 'The seller contact (BG-6) is missing.', 'Add a contact person or department with phone and email.', 'Der Kontakt des Verkäufers (BG-6) fehlt.', 'Ansprechpartner oder Abteilung mit Telefon und E-Mail ergänzen.'],
    'BR-DE-3': ['error', 'The seller city (BT-37) is missing.', 'Add the city to the seller address.', 'Der Ort des Verkäufers (BT-37) fehlt.', 'Ort in der Anschrift des Verkäufers ergänzen.'],
    'BR-DE-4': ['error', 'The seller postcode (BT-38) is missing.', 'Add the postcode to the seller address.', 'Die Postleitzahl des Verkäufers (BT-38) fehlt.', 'Postleitzahl in der Anschrift des Verkäufers ergänzen.'],
    'BR-DE-5': ['error', 'The seller contact name (BT-41) is missing.', 'Add a person or department name.', 'Der Name des Ansprechpartners beim Verkäufer (BT-41) fehlt.', 'Person oder Abteilung ergänzen.'],
    'BR-DE-6': ['error', 'The seller contact phone number (BT-42) is missing.', 'Add a phone number for questions about the invoice.', 'Die Telefonnummer des Verkäufers (BT-42) fehlt.', 'Telefonnummer für Rückfragen zur Rechnung ergänzen.'],
    'BR-DE-7': ['error', 'The seller contact email (BT-43) is missing.', 'Add an email address for questions about the invoice.', 'Die E-Mail-Adresse des Verkäufers (BT-43) fehlt.', 'E-Mail-Adresse für Rückfragen zur Rechnung ergänzen.'],
    'BR-DE-8': ['error', 'The buyer city (BT-52) is missing.', 'Add the city to the buyer address.', 'Der Ort des Käufers (BT-52) fehlt.', 'Ort in der Anschrift des Käufers ergänzen.'],
    'BR-DE-9': ['error', 'The buyer postcode (BT-53) is missing.', 'Add the postcode to the buyer address.', 'Die Postleitzahl des Käufers (BT-53) fehlt.', 'Postleitzahl in der Anschrift des Käufers ergänzen.'],
    'BR-DE-10': ['error', 'A delivery address is given, but its city (BT-77) is missing.', 'Add the city or remove the incomplete address.', 'Eine Lieferanschrift ist angegeben, aber ohne Ort (BT-77).', 'Ort ergänzen oder unvollständige Anschrift entfernen.'],
    'BR-DE-11': ['error', 'A delivery address is given, but its postcode (BT-78) is missing.', 'Add the postcode or remove the incomplete address.', 'Eine Lieferanschrift ist angegeben, aber ohne Postleitzahl (BT-78).', 'Postleitzahl ergänzen oder unvollständige Anschrift entfernen.'],
    'BR-DE-14': ['error', 'VAT breakdown {cat}: the VAT rate (BT-119) is missing. XRechnung needs it in every breakdown, also 0 for exempt categories.', 'Add the rate.', 'Aufschlüsselung {cat}: Der Steuersatz (BT-119) fehlt. XRechnung verlangt ihn in jeder Aufschlüsselung, auch 0 bei steuerfreien Kategorien.', 'Steuersatz ergänzen.'],
    'BR-DE-15': ['error', 'The buyer reference (BT-10) is missing. Public-sector buyers put their Leitweg-ID here; without it the invoice cannot be routed.', 'Add the Leitweg-ID, or the reference the buyer gave you. If there is none, a placeholder such as the order number is common.',
      'Die Käuferreferenz (BT-10) fehlt. Öffentliche Auftraggeber erwarten hier ihre Leitweg-ID; ohne sie kann die Rechnung nicht zugestellt werden.', 'Leitweg-ID oder die vom Käufer genannte Referenz ergänzen. Gibt es keine, ist ein Platzhalter wie die Bestellnummer üblich.'],
    'BR-DE-16': ['error', 'The invoice uses a VAT category with tax, but has neither a seller VAT ID (BT-31), tax number (BT-32) nor tax representative (BG-11).', 'Add the seller VAT ID or tax number (§ 14 (4) UStG requires one of them).', 'Die Rechnung verwendet eine steuerrelevante Kategorie, enthält aber weder USt-IdNr. (BT-31), Steuernummer (BT-32) noch Steuervertreter (BG-11).', 'USt-IdNr. oder Steuernummer ergänzen (§ 14 Abs. 4 UStG verlangt eine davon).'],
    'BR-DE-17': ['warning', 'The type code {code} ({name}) is not one of the codes XRechnung expects (326, 380, 381, 384, 389, 875, 876, 877).', 'Check that the document type is right; some recipients only accept these codes.', 'Der Rechnungsart-Code {code} ({name}) gehört nicht zu den von XRechnung erwarteten Codes (326, 380, 381, 384, 389, 875, 876, 877).', 'Dokumentart prüfen; manche Empfänger akzeptieren nur diese Codes.'],
    'BR-DE-18': ['error', 'A cash discount (Skonto) line in the payment terms is not in the XRechnung format: "{line}".', 'Write it like #SKONTO#TAGE=14#PROZENT=2.00# on its own line, ending with a line break.', 'Eine Skonto-Zeile in den Zahlungsbedingungen hat nicht das XRechnung-Format: "{line}".', 'Als eigene Zeile wie #SKONTO#TAGE=14#PROZENT=2.00# schreiben, mit Zeilenumbruch am Ende.'],
    'BR-DE-21': ['warning', 'The specification identifier "{id}" does not exactly match the XRechnung 3.0 identifier.', 'Use urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0.', 'Die Spezifikationskennung "{id}" entspricht nicht genau der Kennung von XRechnung 3.0.', 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0 verwenden.'],
    'BR-DE-23-a': ['error', 'Payment by credit transfer (code {code}) is requested, but the account details (BG-17) are missing.', 'Add the IBAN and, if available, the account holder.', 'Zahlung per Überweisung (Code {code}) wird verlangt, aber die Kontoangaben (BG-17) fehlen.', 'IBAN und, wenn vorhanden, Kontoinhaber ergänzen.'],
    'BR-DE-23-b': ['error', 'Payment by credit transfer (code {code}) must not also contain card or direct debit details.', 'Remove the card or direct debit details, or use the matching code.', 'Zahlung per Überweisung (Code {code}) darf keine Karten- oder Lastschriftangaben enthalten.', 'Karten- oder Lastschriftangaben entfernen oder passenden Code verwenden.'],
    'BR-DE-24-a': ['error', 'Payment by card (code {code}) is given, but the card details (BG-18) are missing.', 'Add the last digits of the card.', 'Kartenzahlung (Code {code}) ist angegeben, aber die Kartenangaben (BG-18) fehlen.', 'Letzte Ziffern der Karte ergänzen.'],
    'BR-DE-25-a': ['error', 'Payment by direct debit (code 59) is given, but the mandate reference (BT-89) is missing.', 'Add the SEPA mandate reference.', 'Zahlung per Lastschrift (Code 59) ist angegeben, aber die Mandatsreferenz (BT-89) fehlt.', 'SEPA-Mandatsreferenz ergänzen.'],
    'BR-DE-30': ['error', 'Direct debit without the creditor identifier (BT-90).', 'Add the SEPA creditor ID (Gläubiger-ID).', 'Lastschrift ohne Gläubiger-Identifikationsnummer (BT-90).', 'SEPA-Gläubiger-ID ergänzen.'],
    'BR-DE-31': ['error', 'Direct debit without the debited account (BT-91).', 'Add the IBAN that will be debited.', 'Lastschrift ohne zu belastendes Konto (BT-91).', 'IBAN des zu belastenden Kontos ergänzen.'],
    'BR-DE-26': ['warning', 'This is a corrected invoice (384) but it does not refer to the invoice it corrects (BG-3).', 'Add the number and date of the original invoice.', 'Das ist eine korrigierte Rechnung (384), aber sie nennt nicht die ursprüngliche Rechnung (BG-3).', 'Nummer und Datum der ursprünglichen Rechnung ergänzen.'],
    'BR-DE-27': ['warning', 'The seller phone number "{phone}" has fewer than three digits.', 'Enter a complete phone number.', 'Die Telefonnummer des Verkäufers "{phone}" hat weniger als drei Ziffern.', 'Vollständige Telefonnummer eintragen.'],
    'BR-DE-28': ['warning', 'The seller email "{email}" does not look like a valid email address.', 'Check the email address.', 'Die E-Mail-Adresse des Verkäufers "{email}" sieht ungültig aus.', 'E-Mail-Adresse prüfen.'],
    'PEPPOL-EN16931-R020': ['error', 'The seller electronic address (BT-34) is missing. XRechnung 3.0 requires it, usually an email address with scheme EM.', 'Add the seller email as electronic address.', 'Die elektronische Adresse des Verkäufers (BT-34) fehlt. XRechnung 3.0 verlangt sie, meist eine E-Mail-Adresse mit Schema EM.', 'E-Mail-Adresse des Verkäufers als elektronische Adresse ergänzen.'],
    'PEPPOL-EN16931-R010': ['error', 'The buyer electronic address (BT-49) is missing. XRechnung 3.0 requires it: the Leitweg-ID (scheme 0204) or an email address (scheme EM).', 'Add the buyer electronic address.', 'Die elektronische Adresse des Käufers (BT-49) fehlt. XRechnung 3.0 verlangt sie: die Leitweg-ID (Schema 0204) oder eine E-Mail-Adresse (Schema EM).', 'Elektronische Adresse des Käufers ergänzen.'],
    'BR-DE-TMP-32': ['info', 'There is no delivery date (BT-72) and no service period (BG-14). § 14 (4) UStG requires the date of supply on an invoice (it may be the invoice date if stated so).', 'Add the delivery date or the service period.', 'Es gibt weder ein Lieferdatum (BT-72) noch einen Leistungszeitraum (BG-14). § 14 Abs. 4 UStG verlangt den Zeitpunkt der Leistung (ggf. mit Hinweis, dass er dem Rechnungsdatum entspricht).', 'Lieferdatum oder Leistungszeitraum ergänzen.'],
    'HINT-LEITWEG': ['warning', 'The buyer reference "{id}" looks like a Leitweg-ID, but its check digits do not match.', 'Check the Leitweg-ID against what the public-sector buyer gave you.', 'Die Käuferreferenz "{id}" sieht wie eine Leitweg-ID aus, aber die Prüfziffern passen nicht.', 'Leitweg-ID mit der Angabe des öffentlichen Auftraggebers abgleichen.'],
  };

  // category -> rule ids
  const CAT_ID = {
    S: 'S', Z: 'Z', E: 'E', AE: 'AE', K: 'IC', G: 'G', O: 'O', L: 'IG', M: 'IP',
  };
  const REASON_EX = {
    E: { en: 'e.g. "Small business under § 19 UStG" or the exempting paragraph', de: 'z. B. "Kleinunternehmer gemäß § 19 UStG" oder die Befreiungsvorschrift' },
    AE: { en: 'e.g. "Reverse charge" or code VATEX-EU-AE', de: 'z. B. "Steuerschuldnerschaft des Leistungsempfängers" oder Code VATEX-EU-AE' },
    K: { en: 'e.g. "Intra-community supply" or code VATEX-EU-IC', de: 'z. B. "Steuerfreie innergemeinschaftliche Lieferung" oder Code VATEX-EU-IC' },
    G: { en: 'e.g. "Export outside the EU" or code VATEX-EU-G', de: 'z. B. "Steuerfreie Ausfuhrlieferung" oder Code VATEX-EU-G' },
    O: { en: 'e.g. "Not subject to VAT" or code VATEX-EU-O', de: 'z. B. "Nicht steuerbar" oder Code VATEX-EU-O' },
  };
  const WHO = {
    seller: { en: 'seller', de: 'Verkäufer' }, buyer: { en: 'buyer', de: 'Käufer' },
    delivery: { en: 'delivery address', de: 'Lieferanschrift' }, taxrep: { en: 'tax representative', de: 'Steuervertreter' },
  };

  // ---------------------------------------------------------------- helpers
  const has = v => typeof v === 'string' ? v.trim() !== '' : v != null;
  const ok = v => typeof v === 'number' && Number.isFinite(v);
  const r2 = x => Math.sign(x) * Math.round(Math.abs(x) * 100 + 1e-7) / 100;
  const near = (a, b) => Math.abs(a - b) <= 0.01 + 1e-9;
  const f2 = n => (ok(n) ? r2(n).toFixed(2) : String(n));
  const fr = n => (ok(n) ? String(+n.toFixed(4)) : '?');
  // params may be plain values or { en, de } pairs
  const fill = (s, p, lang) => s.replace(/\{(\w+)\}/g, (m, k) => {
    if (!p || p[k] == null) return m;
    const v = p[k];
    return String(typeof v === 'object' ? v[lang] : v);
  });

  function mod97(str) {
    let r = 0;
    for (const ch of str) {
      const v = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
      for (const d of v) r = (r * 10 + (+d)) % 97;
    }
    return r;
  }
  function ibanValid(raw) {
    const s = String(raw || '').replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
    return mod97(s.slice(4) + s.slice(0, 4)) === 1;
  }
  // German USt-IdNr. check digit (ISO 7064 MOD 11,10), as used by the BZSt
  function ustIdCheck(nine) {
    let p = 10;
    for (let i = 0; i < 8; i++) { let s = (+nine[i] + p) % 10; if (s === 0) s = 10; p = (2 * s) % 11; }
    let c = 11 - p; if (c === 10) c = 0;
    return c === +nine[8];
  }
  // Leitweg-ID: coarse-fine-check, check digits ISO 7064 MOD 97-10 over coarse + fine
  function leitweg(id) {
    const m = /^(\d{2,12})(?:-([A-Za-z0-9]{1,30}))?-(\d{2})$/.exec(String(id || '').trim());
    if (!m) return null;
    const body = (m[1] + (m[2] || '')).toUpperCase();
    return 98 - mod97(body + '00') === +m[3];
  }
  function countryOk(code) {
    if (!/^[A-Z]{2}$/.test(code)) return false;
    if (code === 'XI' || code === 'EL') return true;
    try { return !!new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }).of(code); } catch (e) { return true; }
  }
  function currencyOk(code) {
    if (!/^[A-Z]{3}$/.test(code)) return false;
    try { if (Intl.supportedValuesOf) return Intl.supportedValuesOf('currency').includes(code); } catch (e) { /* fall through */ }
    return true;
  }

  // ---------------------------------------------------------------- validate
  function validate(m) {
    const C = ER.codes;
    const out = [];
    const seen = new Set();
    const add = (key, p, opt) => {
      const def = T[key];
      if (!def) throw new Error('no text for ' + key);
      const id = (opt && opt.id) || key;
      const sig = id + '|' + JSON.stringify(p || {});
      if (seen.has(sig)) return;
      seen.add(sig);
      out.push({ id, sev: (opt && opt.sev) || def[0], official: !/^(HINT|FMT)-/.test(id),
        en: { msg: fill(def[1], p, 'en'), fix: fill(def[2], p, 'en') }, de: { msg: fill(def[3], p, 'de'), fix: fill(def[4], p, 'de') } });
    };
    const catName = c => (C.VAT[c] ? { en: C.VAT[c].name[0], de: C.VAT[c].name[1] } : c);
    const addCat = (key, cat, p, id) => add(key, Object.assign({ cat, catName: catName(cat) }, p), { id });

    const prof = C.profile(m.specId);
    const S = m.seller || {}, B = m.buyer || {}, TR = m.taxRep || {};
    const tot = m.totals || {};
    const lines = m.lines || [];
    const vat = m.vat || [];

    // --- profile
    if (!has(m.specId)) add('BR-01');
    else if (prof.key === 'unknown') add('HINT-PROFILE-UNKNOWN', { id: m.specId });
    if (prof.key === 'minimum' || prof.key === 'basicwl') {
      add('HINT-PROFILE-MIN', { profile: prof.label });
      if (!has(m.number)) add('BR-02');
      if (!m.issueDate) add('BR-03');
      return finish(out, prof);
    }
    if (prof.xr && prof.version && !/^3(\.|$)/.test(prof.version)) add('HINT-XR-OLD', { v: prof.version });
    if (!prof.xr && has(m.specId) && prof.key !== 'unknown') add('HINT-NOT-XR', { profile: prof.label });

    // --- document level
    if (!has(m.number)) add('BR-02');
    const dateCheck = (d, field) => {
      if (d && !d.ok) add('FMT-DATE', { field, raw: d.raw + (d.format && d.format !== '102' && d.format !== 'iso' ? ` format=${d.format}` : ''), format: m.syntax === 'CII' ? 'YYYYMMDD, format="102"' : 'YYYY-MM-DD' });
    };
    if (!m.issueDate) add('BR-03'); else dateCheck(m.issueDate, 'BT-2');
    dateCheck(m.dueDate, 'BT-9');
    if (m.delivery) dateCheck(m.delivery.date, 'BT-72');
    if (m.period) { dateCheck(m.period.start, 'BT-73'); dateCheck(m.period.end, 'BT-74'); }
    if (!has(m.typeCode)) add('BR-04');
    else if (!C.TYPE_EN16931.has(m.typeCode)) add('BR-CL-01', { code: m.typeCode });
    if (!has(m.currency)) add('BR-05');
    else if (!currencyOk(m.currency)) add('BR-CL-04', { code: m.currency });

    // --- parties
    if (!has(S.name)) add('BR-06');
    if (!has(B.name)) add('BR-07');
    if (!S.address) add('BR-08'); else if (!has(S.address.country)) add('BR-09');
    if (!B.address) add('BR-10'); else if (!has(B.address.country)) add('BR-11');
    for (const [who, a] of [['seller', S.address], ['buyer', B.address], ['delivery', m.delivery && m.delivery.address]]) {
      if (a && has(a.country) && !countryOk(a.country)) add('BR-CL-14', { code: a.country, who: WHO[who] });
    }
    for (const [w, v] of [['seller', S.vatId], ['buyer', B.vatId], ['taxrep', TR.vatId]]) {
      const who = WHO[w];
      if (!has(v)) continue;
      const s = v.replace(/\s+/g, '');
      if (!/^[A-Z]{2}/.test(s)) { add('BR-CO-09', { vat: v, who }); continue; }
      if (s.startsWith('DE')) {
        if (!/^DE\d{9}$/.test(s)) add('HINT-USTID-FORMAT', { vat: v, who });
        else if (!ustIdCheck(s.slice(2))) add('HINT-USTID-CHECK', { vat: v, who });
      }
    }
    if (!(S.ids && S.ids.length) && !has(S.legalId) && !has(S.vatId)) add('BR-CO-26');

    // --- totals present
    if (tot.lineTotal == null) add('BR-12');
    if (tot.taxBasis == null) add('BR-13');
    if (tot.grandTotal == null) add('BR-14');
    if (tot.duePayable == null) add('BR-15');

    // --- numbers that are not numbers
    const bad = [];
    for (const [k, v] of Object.entries(tot)) if (typeof v === 'number' && Number.isNaN(v)) bad.push(k);
    lines.forEach(l => { for (const k of ['quantity', 'netPrice', 'grossPrice', 'baseQty', 'net', 'rate']) if (Number.isNaN(l[k])) bad.push(`line ${l.id || '?'} ${k}`); });
    vat.forEach(v => { for (const k of ['base', 'amount', 'rate']) if (Number.isNaN(v[k])) bad.push(`VAT ${v.category} ${k}`); });
    if (bad.length) add('FMT-NUMBER', { fields: bad.join(', ') });

    // --- lines
    if (!lines.length) add('BR-16');
    const lineRule = (key, pred) => {
      const hit = lines.filter(pred).map((l, i) => l.id || '#' + (lines.indexOf(l) + 1));
      if (hit.length) add(key, { lines: hit.join(', ') });
    };
    lineRule('BR-21', l => !has(l.id));
    lineRule('BR-22', l => l.quantity == null);
    lineRule('BR-23', l => !has(l.unitCode));
    lineRule('BR-24', l => l.net == null);
    lineRule('BR-25', l => !has(l.name));
    lineRule('BR-26', l => l.netPrice == null);
    lineRule('BR-27', l => ok(l.netPrice) && l.netPrice < 0);
    lineRule('BR-28', l => ok(l.grossPrice) && l.grossPrice < 0);
    lineRule('BR-CO-04', l => !has(l.category));
    for (const l of lines) {
      if (!ok(l.quantity) || !ok(l.netPrice) || !ok(l.net)) continue;
      const bq = ok(l.baseQty) && l.baseQty !== 0 ? l.baseQty : 1;
      let calc = l.quantity * l.netPrice / bq;
      for (const a of l.allowances || []) if (ok(a.amount)) calc += a.charge ? a.amount : -a.amount;
      calc = r2(calc);
      if (Math.abs(calc - l.net) > 0.02 + 1e-9) add('HINT-LINE-CALC', { line: l.id || '?', qty: fr(l.quantity), price: fr(l.netPrice) + (bq !== 1 ? ' / ' + fr(bq) : ''), calc: f2(calc), doc: f2(l.net) });
    }
    // allowance/charge = base * percent
    for (const a of [...(m.allowances || []), ...lines.flatMap(l => l.allowances || [])]) {
      if (ok(a.amount) && ok(a.base) && ok(a.percent)) {
        const calc = r2(a.base * a.percent / 100);
        if (!near(calc, a.amount)) add('PEPPOL-EN16931-R040', { doc: f2(a.amount), base: f2(a.base), pct: fr(a.percent), calc: f2(calc) });
      }
    }

    // --- sums
    const sumBy = (arr, f) => arr.reduce((s, x) => s + (ok(f(x)) ? f(x) : 0), 0);
    const docAllow = (m.allowances || []).filter(a => !a.charge), docCharge = (m.allowances || []).filter(a => a.charge);
    const lineSum = r2(sumBy(lines, l => l.net));
    if (ok(tot.lineTotal) && lines.length && lines.every(l => ok(l.net)) && !near(tot.lineTotal, lineSum)) add('BR-CO-10', { doc: f2(tot.lineTotal), calc: f2(lineSum) });
    const allowSum = r2(sumBy(docAllow, a => a.amount)), chargeSum = r2(sumBy(docCharge, a => a.amount));
    if ((docAllow.length || ok(tot.allowanceTotal)) && !near(ok(tot.allowanceTotal) ? tot.allowanceTotal : 0, allowSum)) add('BR-CO-11', { doc: f2(tot.allowanceTotal || 0), calc: f2(allowSum) });
    if ((docCharge.length || ok(tot.chargeTotal)) && !near(ok(tot.chargeTotal) ? tot.chargeTotal : 0, chargeSum)) add('BR-CO-12', { doc: f2(tot.chargeTotal || 0), calc: f2(chargeSum) });
    if (ok(tot.taxBasis) && ok(tot.lineTotal)) {
      const calc = r2(tot.lineTotal - (ok(tot.allowanceTotal) ? tot.allowanceTotal : 0) + (ok(tot.chargeTotal) ? tot.chargeTotal : 0));
      if (!near(tot.taxBasis, calc)) add('BR-CO-13', { doc: f2(tot.taxBasis), calc: f2(calc) });
    }
    if (ok(tot.taxTotal) && vat.length && vat.every(v => ok(v.amount))) {
      const calc = r2(sumBy(vat, v => v.amount));
      if (!near(tot.taxTotal, calc)) add('BR-CO-14', { doc: f2(tot.taxTotal), calc: f2(calc) });
    }
    if (ok(tot.grandTotal) && ok(tot.taxBasis)) {
      const calc = r2(tot.taxBasis + (ok(tot.taxTotal) ? tot.taxTotal : 0));
      if (!near(tot.grandTotal, calc)) add('BR-CO-15', { doc: f2(tot.grandTotal), calc: f2(calc) });
    }
    if (ok(tot.duePayable) && ok(tot.grandTotal)) {
      const calc = r2(tot.grandTotal - (ok(tot.prepaid) ? tot.prepaid : 0) + (ok(tot.rounding) ? tot.rounding : 0));
      if (!near(tot.duePayable, calc)) add('BR-CO-16', { doc: f2(tot.duePayable), calc: f2(calc) });
    }
    if (ok(tot.duePayable) && tot.duePayable > 0 && !(m.dueDate && has(m.dueDate.raw)) && !has(m.paymentTerms)) add('BR-CO-25');

    // --- VAT breakdown
    if (!vat.length) add('BR-CO-18');
    for (const v of vat) {
      const cat = v.category || '?';
      if (!has(v.category)) add('BR-47');
      else if (!C.VAT[v.category]) add('BR-CL-18', { code: v.category });
      if (v.base == null) add('BR-45', { cat });
      if (v.amount == null) add('BR-46', { cat });
      if (v.rate == null) {
        if (prof.xr) add('BR-DE-14', { cat });
        else if (v.category !== 'O') add('BR-48', { cat });
      }
      if (ok(v.base) && ok(v.amount) && ok(v.rate) && ['S', 'L', 'M'].includes(v.category)) {
        const calc = r2(v.base * v.rate / 100);
        if (!near(calc, v.amount)) add('BR-CO-17', { cat, rate: fr(v.rate), doc: f2(v.amount), base: f2(v.base), calc: f2(calc) });
      }
    }
    for (const l of lines) if (has(l.category) && !C.VAT[l.category]) add('BR-CL-18', { code: l.category });

    // --- VAT category rules (BR-S, BR-Z, BR-E, BR-AE, BR-IC, BR-G, BR-O, BR-IG, BR-IP)
    const used = new Set([...lines.map(l => l.category), ...(m.allowances || []).map(a => a.category)].filter(c => CAT_ID[c]));
    const inBreakdown = new Set(vat.map(v => v.category));
    const sellerVat = has(S.vatId) || has(TR.vatId);
    for (const c of used) {
      const rid = n => `BR-${CAT_ID[c]}-${n}`;
      if (!inBreakdown.has(c)) addCat('CAT-01', c, {}, rid('01'));
      if (['S', 'Z', 'E', 'L', 'M'].includes(c) && !sellerVat && !has(S.taxNo)) addCat('CAT-02', c, {}, rid('02'));
      if (['AE', 'K', 'G'].includes(c) && !sellerVat) addCat('CAT-02-VAT', c, {}, rid('02'));
      if (c === 'AE' && !has(B.vatId) && !has(B.legalId)) addCat('CAT-02-BUYER', c, {}, rid('02'));
      if (c === 'K' && !has(B.vatId)) addCat('CAT-02-BUYER', c, {}, rid('02'));
      if (c === 'O') {
        const which = [has(S.vatId) && ['seller VAT ID', 'USt-IdNr. des Verkäufers'], has(TR.vatId) && ['tax representative VAT ID', 'USt-IdNr. des Steuervertreters'], has(B.vatId) && ['buyer VAT ID', 'USt-IdNr. des Käufers']].filter(Boolean);
        if (which.length) addCat('CAT-02-O', c, { which: { en: which.map(x => x[0]).join(', '), de: which.map(x => x[1]).join(', ') } }, rid('02'));
      }
      const cl = lines.filter(l => l.category === c);
      const ids = f => cl.filter(f).map(l => l.id || '?').join(', ');
      if (c === 'S') { const x = ids(l => ok(l.rate) && l.rate <= 0); if (x) addCat('CAT-05-POS', c, { lines: x }, rid('05')); }
      if (['Z', 'E', 'AE', 'K', 'G'].includes(c)) { const x = ids(l => ok(l.rate) && l.rate !== 0); if (x) addCat('CAT-05-ZERO', c, { lines: x }, rid('05')); }
      if (c === 'O') { const x = ids(l => l.rate != null); if (x) addCat('CAT-05-NONE', c, { lines: x }, rid('05')); }
    }
    for (const v of vat) {
      const c = v.category;
      if (!CAT_ID[c]) continue;
      const rid = n => `BR-${CAT_ID[c]}-${n}`;
      // taxable amount per category (and per rate for S, L, M)
      const byRate = ['S', 'L', 'M'].includes(c);
      const match = x => x.category === c && (!byRate || (ok(x.rate) && ok(v.rate) && Math.abs(x.rate - v.rate) < 1e-9));
      if (ok(v.base) && lines.every(l => !match(l) || ok(l.net))) {
        const calc = r2(sumBy(lines.filter(match), l => l.net) + sumBy(docCharge.filter(match), a => a.amount) - sumBy(docAllow.filter(match), a => a.amount));
        if (!near(calc, v.base)) addCat('CAT-08', c, { rateTxt: byRate && ok(v.rate) ? ` ${fr(v.rate)} %` : '', doc: f2(v.base), calc: f2(calc) }, rid('08'));
      }
      if (['Z', 'E', 'AE', 'K', 'G', 'O'].includes(c) && ok(v.amount) && v.amount !== 0) addCat('CAT-09', c, { doc: f2(v.amount) }, rid('09'));
      const hasReason = has(v.reason) || has(v.reasonCode);
      if (['S', 'Z'].includes(c) && hasReason) addCat('CAT-10-NO', c, {}, rid('10'));
      if (['E', 'AE', 'K', 'G', 'O'].includes(c) && !hasReason) addCat('CAT-10-YES', c, { ex: REASON_EX[c] }, rid('10'));
    }
    if (inBreakdown.has('O') && [...inBreakdown].some(c => c !== 'O')) add('BR-O-11');
    if (used.has('K') || inBreakdown.has('K')) {
      const lineP = lines.length && lines.every(l => l.period && (l.period.start || l.period.end));
      if (!(m.delivery && m.delivery.date) && !(m.period && (m.period.start || m.period.end)) && !lineP) add('BR-IC-11');
      if (!(m.delivery && m.delivery.address && has(m.delivery.address.country))) add('BR-IC-12');
    }

    // --- payment
    for (const pm of m.paymentMeans) {
      if (!has(pm.code)) add('BR-49');
      if (C.PM_TRANSFER.has(pm.code) && !has(pm.iban)) add('BR-61');
      if (has(pm.iban) && (pm.code === '58' || /^[A-Z]{2}\d{2}/.test(pm.iban.replace(/\s+/g, '').toUpperCase()))) {
        if (!ibanValid(pm.iban)) add(prof.xr && pm.code === '58' ? 'BR-DE-19' : 'HINT-IBAN', { iban: pm.iban });
      }
      if (has(pm.bic) && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(pm.bic.replace(/\s+/g, '').toUpperCase())) add('HINT-BIC', { bic: pm.bic });
      if (prof.xr && pm.code === '59' && has(pm.debitedIban) && !ibanValid(pm.debitedIban)) add('BR-DE-20', { iban: pm.debitedIban });
    }

    // --- plausibility of dates
    const d0 = m.issueDate && m.issueDate.ok ? m.issueDate.iso : '';
    if (d0 && m.dueDate && m.dueDate.ok && m.dueDate.iso < d0) add('HINT-DUE-BEFORE', { due: m.dueDate.iso, date: d0 });
    if (d0) {
      const tomorrow = new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 10);
      if (d0 > tomorrow) add('HINT-FUTURE', { date: d0 });
    }

    // --- XRechnung (German CIUS) rules
    if (prof.xr) {
      if (has(m.specId) && !/^urn:cen\.eu:en16931:2017#compliant#urn:xeinkauf\.de:kosit:xrechnung_3\.0(#conformant#urn:xeinkauf\.de:kosit:extension:xrechnung_3\.0)?$/.test(m.specId)) add('BR-DE-21', { id: m.specId });
      if (!m.paymentMeans.length) add('BR-DE-1');
      if (!S.contact) add('BR-DE-2');
      else {
        if (!has(S.contact.name)) add('BR-DE-5');
        if (!has(S.contact.phone)) add('BR-DE-6');
        else if ((S.contact.phone.match(/\d/g) || []).length < 3) add('BR-DE-27', { phone: S.contact.phone });
        if (!has(S.contact.email)) add('BR-DE-7');
        else if (!/^[^@\s.][^@\s]*[^@\s.]@[^@\s.][^@\s]*\.[^@\s]*[^@\s.]$/.test(S.contact.email) || /\.\.|\.@|@\./.test(S.contact.email)) add('BR-DE-28', { email: S.contact.email });
      }
      if (S.address) { if (!has(S.address.city)) add('BR-DE-3'); if (!has(S.address.postcode)) add('BR-DE-4'); }
      if (B.address) { if (!has(B.address.city)) add('BR-DE-8'); if (!has(B.address.postcode)) add('BR-DE-9'); }
      const da = m.delivery && m.delivery.address;
      if (da) { if (!has(da.city)) add('BR-DE-10'); if (!has(da.postcode)) add('BR-DE-11'); }
      if (!has(m.buyerReference)) add('BR-DE-15');
      else if (leitweg(m.buyerReference) === false) add('HINT-LEITWEG', { id: m.buyerReference });
      const taxed = [...used, ...inBreakdown].some(c => ['S', 'Z', 'E', 'AE', 'K', 'G', 'L', 'M'].includes(c));
      if (taxed && !has(S.vatId) && !has(S.taxNo) && !m.taxRep) add('BR-DE-16');
      if (has(m.typeCode) && !C.TYPE_XR.has(m.typeCode)) add('BR-DE-17', { code: m.typeCode, name: C.TYPE[m.typeCode] ? C.TYPE[m.typeCode][0] : '?' });
      if (m.typeCode === '384' && !(m.preceding && m.preceding.some(p => has(p.id)))) add('BR-DE-26');
      const sk = /^#(SKONTO)#TAGE=([0-9]+#PROZENT=[0-9]+\.[0-9]{2})(#BASISBETRAG=-?[0-9]+\.[0-9]{2})?#$/;
      const terms = String(m.paymentTermsRaw != null ? m.paymentTermsRaw : m.paymentTerms || '');
      let skonto = false;
      for (const line of terms.split(/\r?\n/)) {
        const l = line.trim();
        if (!l.startsWith('#')) continue;
        skonto = true;
        if (!sk.test(l)) add('BR-DE-18', { line: l });
      }
      // the last #...# segment must be followed by a line break
      if (skonto && !/^\s*\n/.test(terms.split(/#.+#/).pop())) add('BR-DE-18', { line: (terms.match(/#.+#/g) || ['']).pop() + ' (no line break at the end)' });
      for (const pm of m.paymentMeans) {
        if (C.PM_TRANSFER.has(pm.code)) {
          if (!pm.hasTransfer) add('BR-DE-23-a', { code: pm.code });
          if (has(pm.card) || has(pm.debitedIban)) add('BR-DE-23-b', { code: pm.code });
        }
        if (C.PM_CARD.has(pm.code) && !has(pm.card)) add('BR-DE-24-a', { code: pm.code });
        if (C.PM_DEBIT.has(pm.code)) {
          if (!has(m.mandateId)) add('BR-DE-25-a');
          if (!has(m.creditorId)) add('BR-DE-30');
          if (!has(pm.debitedIban)) add('BR-DE-31');
        }
      }
      if (!has(S.endpoint && S.endpoint.id)) add('PEPPOL-EN16931-R020');
      if (!has(B.endpoint && B.endpoint.id)) add('PEPPOL-EN16931-R010');
      const linePeriods = lines.length && lines.every(l => l.period && (l.period.start || l.period.end));
      if (!(m.delivery && m.delivery.date) && !(m.period && (m.period.start || m.period.end)) && !linePeriods) add('BR-DE-TMP-32');
    }
    return finish(out, prof);
  }

  const RANK = { error: 0, warning: 1, info: 2 };
  function finish(out, prof) {
    out.sort((a, b) => RANK[a.sev] - RANK[b.sev]);
    const count = s => out.filter(f => f.sev === s).length;
    return { findings: out, profile: prof, errors: count('error'), warnings: count('warning'), infos: count('info') };
  }

  ER.rules = { validate, ibanValid, ustIdCheck, leitweg, mod97, TEXTS: T };
})(typeof globalThis !== 'undefined' ? globalThis : this);
