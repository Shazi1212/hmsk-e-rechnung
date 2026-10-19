// Code lists used by EN 16931 / XRechnung, with plain names in English and German.
// Only the common codes have names; unknown codes are shown as they are.
(function (root) {
  'use strict';
  const ER = root.ER = root.ER || {};

  // UNTDID 1001 document type codes (BT-3)
  const TYPE = {
    '71': ['Request for payment', 'Zahlungsaufforderung'],
    '80': ['Debit note (goods or services)', 'Belastungsanzeige (Waren oder Leistungen)'],
    '81': ['Credit note (goods or services)', 'Gutschrift (Waren oder Leistungen)'],
    '82': ['Metered services invoice', 'Rechnung über Verbrauchsleistungen'],
    '83': ['Credit note (financial adjustments)', 'Gutschrift (finanzielle Anpassung)'],
    '84': ['Debit note (financial adjustments)', 'Belastungsanzeige (finanzielle Anpassung)'],
    '261': ['Self-billed credit note', 'Korrektur im Gutschriftverfahren'],
    '262': ['Consolidated credit note', 'Sammelgutschrift'],
    '295': ['Price variation invoice', 'Preisanpassungsrechnung'],
    '296': ['Credit note for price reduction', 'Gutschrift für Preisminderung'],
    '308': ['Delcredere credit note', 'Delkredere-Gutschrift'],
    '325': ['Proforma invoice', 'Proforma-Rechnung'],
    '326': ['Partial invoice', 'Teilrechnung'],
    '380': ['Commercial invoice', 'Rechnung'],
    '381': ['Credit note', 'Gutschrift (Rechnungskorrektur)'],
    '383': ['Debit note', 'Belastungsanzeige'],
    '384': ['Corrected invoice', 'Korrigierte Rechnung'],
    '385': ['Consolidated invoice', 'Sammelrechnung'],
    '386': ['Prepayment invoice', 'Vorauszahlungsrechnung'],
    '387': ['Hire invoice', 'Mietrechnung'],
    '388': ['Tax invoice', 'Steuerrechnung'],
    '389': ['Self-billed invoice', 'Gutschrift im Gutschriftverfahren'],
    '390': ['Delcredere invoice', 'Delkredere-Rechnung'],
    '393': ['Factored invoice', 'Factoring-Rechnung'],
    '394': ['Lease invoice', 'Leasingrechnung'],
    '395': ['Consignment invoice', 'Konsignationsrechnung'],
    '396': ['Factored credit note', 'Factoring-Gutschrift'],
    '575': ['Insurer\'s invoice', 'Versicherungsrechnung'],
    '623': ['Forwarder\'s invoice', 'Speditionsrechnung'],
    '751': ['Invoice information for accounting', 'Rechnungsinformation für Buchhaltungszwecke'],
    '780': ['Freight invoice', 'Frachtrechnung'],
    '875': ['Partial construction invoice', 'Abschlagsrechnung (Bauleistung)'],
    '876': ['Partial final construction invoice', 'Teilschlussrechnung (Bauleistung)'],
    '877': ['Final construction invoice', 'Schlussrechnung (Bauleistung)'],
    '935': ['Customs invoice', 'Zollrechnung'],
  };
  // codes allowed by EN 16931 (code list for BT-3)
  const TYPE_EN16931 = new Set('71 80 81 82 83 84 102 130 202 203 204 211 218 219 261 262 295 296 308 325 326 331 380 381 382 383 384 385 386 387 388 389 390 393 394 395 396 420 456 457 527 532 553 575 623 633 751 780 817 870 875 876 877 935'.split(' '));
  // codes XRechnung asks for (BR-DE-17)
  const TYPE_XR = new Set(['326', '380', '381', '384', '389', '875', '876', '877']);
  const CREDIT_TYPES = new Set(['81', '83', '261', '262', '296', '308', '381', '396', '532']);

  // UN/ECE Recommendation 20 (+21) unit codes (BT-130)
  const UNIT = {
    C62: ['piece', 'Stück'], H87: ['piece', 'Stück'], EA: ['each', 'Stück'], XPP: ['piece', 'Stück'], NAR: ['articles', 'Artikel'],
    NPR: ['pairs', 'Paar'], PR: ['pair', 'Paar'], SET: ['set', 'Satz'], XST: ['sheet', 'Blatt'], ZP: ['page', 'Seite'], D68: ['words', 'Wörter'],
    LS: ['lump sum', 'Pauschale'], E48: ['service unit', 'Leistungseinheit'], P1: ['percent', 'Prozent'], A9: ['rate', 'Satz'],
    SEC: ['second', 'Sekunde'], MIN: ['minute', 'Minute'], HUR: ['hour', 'Stunde'], DAY: ['day', 'Tag'], WEE: ['week', 'Woche'],
    MON: ['month', 'Monat'], QAN: ['quarter', 'Quartal'], ANN: ['year', 'Jahr'],
    MMT: ['millimetre', 'Millimeter'], CMT: ['centimetre', 'Zentimeter'], MTR: ['metre', 'Meter'], KMT: ['kilometre', 'Kilometer'],
    MTK: ['square metre', 'Quadratmeter'], MTQ: ['cubic metre', 'Kubikmeter'],
    MLT: ['millilitre', 'Milliliter'], LTR: ['litre', 'Liter'], HLT: ['hectolitre', 'Hektoliter'],
    GRM: ['gram', 'Gramm'], KGM: ['kilogram', 'Kilogramm'], TNE: ['tonne', 'Tonne'],
    KWH: ['kilowatt hour', 'Kilowattstunde'], MWH: ['megawatt hour', 'Megawattstunde'], KWT: ['kilowatt', 'Kilowatt'],
    XBX: ['box', 'Karton'], XPK: ['package', 'Packung'], XPA: ['packet', 'Päckchen'], XPX: ['pallet', 'Palette'], XRO: ['roll', 'Rolle'],
    XBO: ['bottle', 'Flasche'], XCT: ['carton', 'Karton'], XSA: ['sack', 'Sack'], XTU: ['tube', 'Tube'],
  };

  // UNCL 5305 VAT category codes (BT-118, BT-151) with a one-line explanation
  const VAT = {
    S: { name: ['Standard rate', 'Regelsteuersatz'],
      en: 'VAT is charged at the normal or a reduced rate (in Germany 19 % or 7 %).',
      de: 'Umsatzsteuer zum Regel- oder ermäßigten Satz (in Deutschland 19 % oder 7 %).' },
    Z: { name: ['Zero rated', 'Nullsatz'],
      en: 'Taxable, but at 0 %. Example in Germany: solar panels under § 12 (3) UStG.',
      de: 'Steuerpflichtig, aber mit 0 %. Beispiel: Photovoltaikanlagen nach § 12 Abs. 3 UStG.' },
    E: { name: ['Exempt from VAT', 'Steuerbefreit'],
      en: 'No VAT because the supply is exempt (e.g. § 4 UStG) or the seller is a small business under § 19 UStG. The invoice must say why.',
      de: 'Keine Umsatzsteuer, weil die Leistung steuerfrei ist (z. B. § 4 UStG) oder der Verkäufer Kleinunternehmer nach § 19 UStG ist. Der Grund muss auf der Rechnung stehen.' },
    AE: { name: ['Reverse charge', 'Steuerschuldnerschaft des Leistungsempfängers'],
      en: 'The buyer owes the VAT, not the seller (§ 13b UStG, or EU cross-border services). The invoice shows no VAT; the buyer reports it.',
      de: 'Der Käufer schuldet die Umsatzsteuer, nicht der Verkäufer (§ 13b UStG oder grenzüberschreitende Leistung in der EU). Die Rechnung weist keine Steuer aus; der Käufer meldet sie selbst.' },
    K: { name: ['Intra-EU supply of goods', 'Innergemeinschaftliche Lieferung'],
      en: 'Tax-free delivery of goods to a business in another EU country (§ 4 No. 1b, § 6a UStG). Both VAT IDs must be on the invoice.',
      de: 'Steuerfreie Lieferung an ein Unternehmen in einem anderen EU-Land (§ 4 Nr. 1b, § 6a UStG). Beide USt-IdNrn. müssen auf der Rechnung stehen.' },
    G: { name: ['Export outside the EU', 'Ausfuhrlieferung'],
      en: 'Tax-free export of goods to a country outside the EU (§ 4 No. 1a, § 6 UStG).',
      de: 'Steuerfreie Ausfuhr von Waren in ein Land außerhalb der EU (§ 4 Nr. 1a, § 6 UStG).' },
    O: { name: ['Not subject to VAT', 'Nicht steuerbar'],
      en: 'Outside the scope of VAT, e.g. a service whose place of supply is outside Germany and the EU. No VAT IDs belong in this case.',
      de: 'Nicht im Anwendungsbereich der Umsatzsteuer, z. B. eine Leistung mit Leistungsort außerhalb Deutschlands und der EU. In diesem Fall gehören keine USt-IdNrn. auf die Rechnung.' },
    L: { name: ['Canary Islands tax (IGIC)', 'Kanarische Steuer (IGIC)'],
      en: 'Canary Islands general indirect tax instead of VAT.',
      de: 'Allgemeine indirekte Steuer der Kanarischen Inseln statt Umsatzsteuer.' },
    M: { name: ['Ceuta and Melilla tax (IPSI)', 'Steuer in Ceuta und Melilla (IPSI)'],
      en: 'Tax on production, services and imports in Ceuta and Melilla instead of VAT.',
      de: 'Steuer auf Produktion, Dienstleistungen und Einfuhren in Ceuta und Melilla statt Umsatzsteuer.' },
    B: { name: ['Transferred VAT (Italy)', 'Übertragene USt (Italien)'],
      en: 'Italian split payment: the buyer pays the VAT to the tax office.',
      de: 'Italienisches Split-Payment: Der Käufer zahlt die Steuer an das Finanzamt.' },
  };

  // UNCL 4461 payment means (BT-81)
  const PAYMENT = {
    '1': ['Not defined', 'Nicht definiert'], '10': ['Cash', 'Bar'], '20': ['Cheque', 'Scheck'],
    '30': ['Credit transfer', 'Überweisung'], '31': ['Debit transfer', 'Lastschriftüberweisung'],
    '42': ['Payment to bank account', 'Zahlung auf Bankkonto'], '48': ['Bank card', 'Bankkarte'],
    '49': ['Direct debit', 'Lastschrift'], '54': ['Credit card', 'Kreditkarte'], '55': ['Debit card', 'Debitkarte'],
    '57': ['Standing agreement', 'Dauerauftrag'], '58': ['SEPA credit transfer', 'SEPA-Überweisung'],
    '59': ['SEPA direct debit', 'SEPA-Lastschrift'], '68': ['Online payment service', 'Online-Bezahldienst'],
    '97': ['Clearing between partners', 'Verrechnung zwischen Partnern'], 'ZZZ': ['Mutually defined', 'Gesondert vereinbart'],
  };
  const PM_TRANSFER = new Set(['30', '58']);
  const PM_CARD = new Set(['48', '54', '55']);
  const PM_DEBIT = new Set(['59']);

  // VAT exemption reason codes (BT-121)
  const VATEX = {
    'VATEX-EU-AE': ['Reverse charge', 'Steuerschuldnerschaft des Leistungsempfängers'],
    'VATEX-EU-IC': ['Intra-community supply', 'Innergemeinschaftliche Lieferung'],
    'VATEX-EU-G': ['Export outside the EU', 'Ausfuhr außerhalb der EU'],
    'VATEX-EU-O': ['Not subject to VAT', 'Nicht steuerbar'],
    'VATEX-EU-D': ['Margin scheme: travel agents', 'Differenzbesteuerung: Reisebüros'],
    'VATEX-EU-F': ['Margin scheme: second-hand goods', 'Differenzbesteuerung: Gebrauchtgegenstände'],
    'VATEX-EU-I': ['Margin scheme: works of art', 'Differenzbesteuerung: Kunstgegenstände'],
    'VATEX-EU-J': ['Margin scheme: antiques', 'Differenzbesteuerung: Antiquitäten'],
    'VATEX-EU-79-C': ['Exempt, Art. 79(c) VAT Directive', 'Befreit nach Art. 79 Buchst. c MwStSystRL'],
  };

  // UNTDID 4451 note subject codes (BT-21)
  const NOTE = {
    AAI: ['General information', 'Allgemeine Information'], AAB: ['Payment terms', 'Zahlungsbedingungen'],
    AAK: ['Price conditions', 'Preisbedingungen'], ABL: ['Legal information', 'Rechtliche Hinweise'],
    ACY: ['Introduction', 'Einleitung'], ADU: ['Note', 'Anmerkung'], PMT: ['Payment information', 'Zahlungsinformation'],
    PMD: ['Payment detail', 'Zahlungsdetail'], REG: ['Company registration', 'Registerangaben'],
    SUR: ['Supplier remarks', 'Anmerkungen des Lieferanten'], TXD: ['Tax declaration', 'Steuerliche Angaben'],
    CUS: ['Customs', 'Zoll'],
  };

  // Electronic address schemes (BT-34/BT-49), the most common ones
  const EAS = { EM: ['email', 'E-Mail'], '0204': ['Leitweg-ID', 'Leitweg-ID'], '9930': ['German VAT ID', 'deutsche USt-IdNr.'], '0088': ['GLN', 'GLN'], '0060': ['DUNS', 'DUNS'], '9958': ['German Leitweg-ID (old)', 'Leitweg-ID (alt)'] };

  // Specification identifier (BT-24) -> profile
  function profile(specId) {
    const s = String(specId || '').trim();
    const p = { id: s, key: 'unknown', label: s || '?', xr: false, einvoice: true, version: '' };
    if (!s) { p.key = 'missing'; return p; }
    let m;
    if ((m = s.match(/urn:xeinkauf\.de:kosit:xrechnung_(\d+(?:\.\d+)*)/))) {
      p.xr = true; p.version = m[1];
      p.key = /kosit:extension:xrechnung/.test(s) ? 'xr-ext' : 'xr';
      p.label = (p.key === 'xr-ext' ? 'XRechnung Extension ' : 'XRechnung ') + m[1];
      return p;
    }
    if (/factur-x\.eu:1p0:minimum/i.test(s)) return Object.assign(p, { key: 'minimum', label: 'ZUGFeRD / Factur-X MINIMUM', einvoice: false });
    if (/factur-x\.eu:1p0:basicwl/i.test(s)) return Object.assign(p, { key: 'basicwl', label: 'ZUGFeRD / Factur-X BASIC WL', einvoice: false });
    if (/factur-x\.eu:1p0:basic\b/i.test(s)) return Object.assign(p, { key: 'basic', label: 'ZUGFeRD / Factur-X BASIC' });
    if (/factur-x\.eu:1p0:extended/i.test(s)) return Object.assign(p, { key: 'extended', label: 'ZUGFeRD / Factur-X EXTENDED' });
    if (/peppol\.eu:2017:poacc:billing:3\.0/.test(s)) return Object.assign(p, { key: 'peppol', label: 'Peppol BIS Billing 3.0' });
    if (s === 'urn:cen.eu:en16931:2017') return Object.assign(p, { key: 'en16931', label: 'EN 16931 (ZUGFeRD / Factur-X EN 16931)' });
    if (/^urn:cen\.eu:en16931:2017/.test(s)) return Object.assign(p, { key: 'cius', label: s });
    return p;
  }

  const pick = (pair, lang) => (pair ? pair[lang === 'de' ? 1 : 0] : '');

  ER.codes = { TYPE, TYPE_EN16931, TYPE_XR, CREDIT_TYPES, UNIT, VAT, PAYMENT, PM_TRANSFER, PM_CARD, PM_DEBIT, VATEX, NOTE, EAS, profile, pick };
})(typeof globalThis !== 'undefined' ? globalThis : this);
