// Maps a parsed XML tree (see xml.js) of an XRechnung / ZUGFeRD / Factur-X invoice to one common model,
// whatever the syntax: UN/CEFACT CII (D16B) or OASIS UBL 2.1 (Invoice and CreditNote).
// Field names follow the EN 16931 business terms (BT-xx) noted next to them.
(function (root) {
  'use strict';
  const ER = root.ER = root.ER || {};
  const X = () => ER.xml;

  // amounts and quantities: null = missing, NaN = present but not a number
  function num(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return null;
    return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
  }
  function isoOk(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }
  // CII dates: <udt:DateTimeString format="102">YYYYMMDD</udt:DateTimeString>
  function ciiDate(node) {
    if (!node) return null;
    const raw = X().tx(node), format = node.attrs.format || '';
    const m = /^(\d{4})(\d{2})(\d{2})$/.exec(raw);
    const iso = m ? `${m[1]}-${m[2]}-${m[3]}` : '';
    return { raw, format, iso, ok: format === '102' && isoOk(iso) };
  }
  function ublDate(node) {
    if (!node) return null;
    const raw = X().tx(node);
    return { raw, format: 'iso', iso: isoOk(raw) ? raw : '', ok: isoOk(raw) };
  }
  const noteSplit = s => { const m = /^#([A-Z]{3})#([\s\S]*)$/.exec(s); return m ? { subject: m[1], text: m[2].trim() } : { subject: '', text: s }; };

  // ---------------------------------------------------------------- CII
  function ciiAddress(a) {
    if (!a) return null;
    const { t } = X();
    return { line1: t(a, 'ram:LineOne'), line2: t(a, 'ram:LineTwo'), line3: t(a, 'ram:LineThree'), postcode: t(a, 'ram:PostcodeCode'),
      city: t(a, 'ram:CityName'), country: t(a, 'ram:CountryID'), subdivision: t(a, 'ram:CountrySubDivisionName') };
  }
  function ciiParty(p) {
    if (!p) return null;
    const { t, qa, q, tx, at } = X();
    const regs = qa(p, 'ram:SpecifiedTaxRegistration/ram:ID');
    const reg = scheme => tx(regs.find(r => (r.attrs.schemeID || '').toUpperCase() === scheme));
    const c = q(p, 'ram:DefinedTradeContact');
    return {
      name: t(p, 'ram:Name'),                                                  // BT-27 / BT-44
      tradingName: t(p, 'ram:SpecifiedLegalOrganization/ram:TradingBusinessName'), // BT-28 / BT-45
      ids: qa(p, 'ram:ID').map(tx).concat(qa(p, 'ram:GlobalID').map(n => tx(n) + (n.attrs.schemeID ? ` (${n.attrs.schemeID})` : ''))).filter(Boolean), // BT-29 / BT-46
      legalId: t(p, 'ram:SpecifiedLegalOrganization/ram:ID'),                  // BT-30 / BT-47
      info: t(p, 'ram:Description'),                                           // BT-33
      vatId: reg('VA'),                                                        // BT-31 / BT-48
      taxNo: reg('FC'),                                                        // BT-32
      endpoint: { id: t(p, 'ram:URIUniversalCommunication/ram:URIID'), scheme: at(p, 'ram:URIUniversalCommunication/ram:URIID', 'schemeID') }, // BT-34 / BT-49
      address: ciiAddress(q(p, 'ram:PostalTradeAddress')),                     // BG-5 / BG-8
      contact: c ? { name: t(c, 'ram:PersonName') || t(c, 'ram:DepartmentName'), phone: t(c, 'ram:TelephoneUniversalCommunication/ram:CompleteNumber'),
        email: t(c, 'ram:EmailURIUniversalCommunication/ram:URIID') } : null,  // BG-6 / BG-9
    };
  }
  function ciiAC(x) {
    const { t } = X();
    return { charge: t(x, 'ram:ChargeIndicator/udt:Indicator').toLowerCase() === 'true', amount: num(t(x, 'ram:ActualAmount')),
      base: num(t(x, 'ram:BasisAmount')), percent: num(t(x, 'ram:CalculationPercent')), reason: t(x, 'ram:Reason'), reasonCode: t(x, 'ram:ReasonCode'),
      category: t(x, 'ram:CategoryTradeTax/ram:CategoryCode'), rate: num(t(x, 'ram:CategoryTradeTax/ram:RateApplicablePercent')) };
  }
  function ciiPeriod(p) {
    if (!p) return null;
    const { q } = X();
    return { start: ciiDate(q(p, 'ram:StartDateTime/udt:DateTimeString')), end: ciiDate(q(p, 'ram:EndDateTime/udt:DateTimeString')) };
  }
  function cii(rootNode) {
    const { q, qa, t, tx, at } = X();
    const ctx = q(rootNode, 'rsm:ExchangedDocumentContext');
    const doc = q(rootNode, 'rsm:ExchangedDocument');
    const trx = q(rootNode, 'rsm:SupplyChainTradeTransaction');
    const ag = q(trx, 'ram:ApplicableHeaderTradeAgreement');
    const dl = q(trx, 'ram:ApplicableHeaderTradeDelivery');
    const st = q(trx, 'ram:ApplicableHeaderTradeSettlement');
    const sum = q(st, 'ram:SpecifiedTradeSettlementHeaderMonetarySummation');
    const m = base('CII', 'Invoice');
    m.specId = t(ctx, 'ram:GuidelineSpecifiedDocumentContextParameter/ram:ID');      // BT-24
    m.processId = t(ctx, 'ram:BusinessProcessSpecifiedDocumentContextParameter/ram:ID'); // BT-23
    m.number = t(doc, 'ram:ID');                                                       // BT-1
    m.typeCode = t(doc, 'ram:TypeCode');                                               // BT-3
    m.issueDate = ciiDate(q(doc, 'ram:IssueDateTime/udt:DateTimeString'));             // BT-2
    m.notes = qa(doc, 'ram:IncludedNote').map(n => ({ subject: t(n, 'ram:SubjectCode'), text: t(n, 'ram:Content') })).filter(n => n.text); // BG-1
    m.buyerReference = t(ag, 'ram:BuyerReference');                                    // BT-10
    m.seller = ciiParty(q(ag, 'ram:SellerTradeParty'));
    m.buyer = ciiParty(q(ag, 'ram:BuyerTradeParty'));
    m.taxRep = ciiParty(q(ag, 'ram:SellerTaxRepresentativeTradeParty'));               // BG-11
    m.orderRef = t(ag, 'ram:BuyerOrderReferencedDocument/ram:IssuerAssignedID');       // BT-13
    m.sellerOrderRef = t(ag, 'ram:SellerOrderReferencedDocument/ram:IssuerAssignedID'); // BT-14
    m.contractRef = t(ag, 'ram:ContractReferencedDocument/ram:IssuerAssignedID');      // BT-12
    m.projectRef = t(ag, 'ram:SpecifiedProcuringProject/ram:ID');                      // BT-11
    const ship = q(dl, 'ram:ShipToTradeParty');
    m.delivery = {
      date: ciiDate(q(dl, 'ram:ActualDeliverySupplyChainEvent/ram:OccurrenceDateTime/udt:DateTimeString')), // BT-72
      name: t(ship, 'ram:Name'), address: ciiAddress(q(ship, 'ram:PostalTradeAddress')),                     // BT-70, BG-15
    };
    m.currency = t(st, 'ram:InvoiceCurrencyCode');                                     // BT-5
    m.taxCurrency = t(st, 'ram:TaxCurrencyCode');                                      // BT-6
    m.paymentReference = t(st, 'ram:PaymentReference');                                // BT-83
    m.creditorId = t(st, 'ram:CreditorReferenceID');                                   // BT-90
    m.payee = ciiParty(q(st, 'ram:PayeeTradeParty'));                                  // BG-10
    m.period = ciiPeriod(q(st, 'ram:BillingSpecifiedPeriod'));                         // BG-14
    m.paymentMeans = qa(st, 'ram:SpecifiedTradeSettlementPaymentMeans').map(pm => ({ // BG-16
      code: t(pm, 'ram:TypeCode'), text: t(pm, 'ram:Information'),
      iban: t(pm, 'ram:PayeePartyCreditorFinancialAccount/ram:IBANID') || t(pm, 'ram:PayeePartyCreditorFinancialAccount/ram:ProprietaryID'),
      accountName: t(pm, 'ram:PayeePartyCreditorFinancialAccount/ram:AccountName'),
      bic: t(pm, 'ram:PayeeSpecifiedCreditorFinancialInstitution/ram:BICID'),
      hasTransfer: !!q(pm, 'ram:PayeePartyCreditorFinancialAccount'),
      card: t(pm, 'ram:ApplicableTradeSettlementFinancialCard/ram:ID'), cardHolder: t(pm, 'ram:ApplicableTradeSettlementFinancialCard/ram:CardholderName'),
      debitedIban: t(pm, 'ram:PayerPartyDebtorFinancialAccount/ram:IBANID'),
    }));
    const terms = qa(st, 'ram:SpecifiedTradePaymentTerms');
    m.paymentTerms = terms.map(x => t(x, 'ram:Description')).filter(Boolean).join('\n'); // BT-20
    m.paymentTermsRaw = terms.map(x => (q(x, 'ram:Description') || { text: '' }).text).join('\n');
    m.dueDate = ciiDate(terms.map(x => q(x, 'ram:DueDateDateTime/udt:DateTimeString')).find(Boolean)); // BT-9
    m.mandateId = terms.map(x => t(x, 'ram:DirectDebitMandateID')).find(Boolean) || '';  // BT-89
    m.vat = qa(st, 'ram:ApplicableTradeTax').map(x => ({                             // BG-23
      category: t(x, 'ram:CategoryCode'), rate: num(t(x, 'ram:RateApplicablePercent')), base: num(t(x, 'ram:BasisAmount')),
      amount: num(t(x, 'ram:CalculatedAmount')), reason: t(x, 'ram:ExemptionReason'), reasonCode: t(x, 'ram:ExemptionReasonCode'),
    }));
    m.allowances = qa(st, 'ram:SpecifiedTradeAllowanceCharge').map(ciiAC);           // BG-20 / BG-21
    const taxTotals = qa(sum, 'ram:TaxTotalAmount');
    const tMain = taxTotals.find(n => !n.attrs.currencyID || n.attrs.currencyID === m.currency) || null;
    const tAcc = taxTotals.find(n => n !== tMain) || null;
    m.totals = {
      lineTotal: num(t(sum, 'ram:LineTotalAmount')), chargeTotal: num(t(sum, 'ram:ChargeTotalAmount')),
      allowanceTotal: num(t(sum, 'ram:AllowanceTotalAmount')), taxBasis: num(t(sum, 'ram:TaxBasisTotalAmount')),
      taxTotal: num(tx(tMain)), taxTotalAccounting: num(tx(tAcc)), taxTotalAccountingCurrency: tAcc ? tAcc.attrs.currencyID || '' : '',
      rounding: num(t(sum, 'ram:RoundingAmount')), grandTotal: num(t(sum, 'ram:GrandTotalAmount')),
      prepaid: num(t(sum, 'ram:TotalPrepaidAmount')), duePayable: num(t(sum, 'ram:DuePayableAmount')),
    };
    m.preceding = qa(st, 'ram:InvoiceReferencedDocument').map(d => ({ id: t(d, 'ram:IssuerAssignedID'), date: ciiDate(q(d, 'ram:FormattedIssueDateTime/qdt:DateTimeString')) })); // BG-3
    m.lines = qa(trx, 'ram:IncludedSupplyChainTradeLineItem').map(li => {             // BG-25
      const ld = q(li, 'ram:AssociatedDocumentLineDocument');
      const pr = q(li, 'ram:SpecifiedTradeProduct');
      const la = q(li, 'ram:SpecifiedLineTradeAgreement');
      const ls = q(li, 'ram:SpecifiedLineTradeSettlement');
      const qty = q(li, 'ram:SpecifiedLineTradeDelivery/ram:BilledQuantity');
      const tax = q(ls, 'ram:ApplicableTradeTax');
      return {
        id: t(ld, 'ram:LineID'), note: t(ld, 'ram:IncludedNote/ram:Content'),
        name: t(pr, 'ram:Name'), description: t(pr, 'ram:Description'), sellerId: t(pr, 'ram:SellerAssignedID'), buyerId: t(pr, 'ram:BuyerAssignedID'),
        quantity: num(tx(qty)), unitCode: qty ? at(qty, '', 'unitCode') : '',
        netPrice: num(t(la, 'ram:NetPriceProductTradePrice/ram:ChargeAmount')), grossPrice: num(t(la, 'ram:GrossPriceProductTradePrice/ram:ChargeAmount')),
        baseQty: num(t(la, 'ram:NetPriceProductTradePrice/ram:BasisQuantity')),
        category: t(tax, 'ram:CategoryCode'), rate: num(t(tax, 'ram:RateApplicablePercent')),
        net: num(t(ls, 'ram:SpecifiedTradeSettlementLineMonetarySummation/ram:LineTotalAmount')),
        allowances: qa(ls, 'ram:SpecifiedTradeAllowanceCharge').map(ciiAC), period: ciiPeriod(q(ls, 'ram:BillingSpecifiedPeriod')),
      };
    });
    return m;
  }

  // ---------------------------------------------------------------- UBL
  function ublAddress(a) {
    if (!a) return null;
    const { t } = X();
    return { line1: t(a, 'cbc:StreetName'), line2: t(a, 'cbc:AdditionalStreetName'), line3: t(a, 'cac:AddressLine/cbc:Line'), postcode: t(a, 'cbc:PostalZone'),
      city: t(a, 'cbc:CityName'), country: t(a, 'cac:Country/cbc:IdentificationCode'), subdivision: t(a, 'cbc:CountrySubentity') };
  }
  function ublParty(p) {
    if (!p) return null;
    const { t, qa, q, tx, at } = X();
    const schemes = qa(p, 'cac:PartyTaxScheme');
    const vat = schemes.find(s => t(s, 'cac:TaxScheme/cbc:ID').toUpperCase() === 'VAT');
    const other = schemes.find(s => s !== vat);
    const c = q(p, 'cac:Contact');
    const legalName = t(p, 'cac:PartyLegalEntity/cbc:RegistrationName');
    const partyName = t(p, 'cac:PartyName/cbc:Name');
    return {
      name: legalName || partyName, tradingName: legalName && partyName !== legalName ? partyName : '',
      ids: qa(p, 'cac:PartyIdentification/cbc:ID').map(n => tx(n) + (n.attrs.schemeID ? ` (${n.attrs.schemeID})` : '')).filter(Boolean),
      legalId: t(p, 'cac:PartyLegalEntity/cbc:CompanyID'), info: t(p, 'cac:PartyLegalEntity/cbc:CompanyLegalForm'),
      vatId: t(vat, 'cbc:CompanyID'), taxNo: t(other, 'cbc:CompanyID'),
      endpoint: { id: t(p, 'cbc:EndpointID'), scheme: at(p, 'cbc:EndpointID', 'schemeID') },
      address: ublAddress(q(p, 'cac:PostalAddress')),
      contact: c ? { name: t(c, 'cbc:Name'), phone: t(c, 'cbc:Telephone'), email: t(c, 'cbc:ElectronicMail') } : null,
    };
  }
  function ublAC(x) {
    const { t } = X();
    return { charge: t(x, 'cbc:ChargeIndicator').toLowerCase() === 'true', amount: num(t(x, 'cbc:Amount')), base: num(t(x, 'cbc:BaseAmount')),
      percent: num(t(x, 'cbc:MultiplierFactorNumeric')), reason: t(x, 'cbc:AllowanceChargeReason'), reasonCode: t(x, 'cbc:AllowanceChargeReasonCode'),
      category: t(x, 'cac:TaxCategory/cbc:ID'), rate: num(t(x, 'cac:TaxCategory/cbc:Percent')) };
  }
  function ublPeriod(p) {
    if (!p) return null;
    const { q } = X();
    return { start: ublDate(q(p, 'cbc:StartDate')), end: ublDate(q(p, 'cbc:EndDate')) };
  }
  function ubl(r, isCN) {
    const { q, qa, t, tx, at } = X();
    const m = base('UBL', isCN ? 'CreditNote' : 'Invoice');
    m.specId = t(r, 'cbc:CustomizationID');
    m.processId = t(r, 'cbc:ProfileID');
    m.number = t(r, 'cbc:ID');
    m.issueDate = ublDate(q(r, 'cbc:IssueDate'));
    m.typeCode = t(r, isCN ? 'cbc:CreditNoteTypeCode' : 'cbc:InvoiceTypeCode');
    m.notes = qa(r, 'cbc:Note').map(n => noteSplit(tx(n))).filter(n => n.text);
    m.currency = t(r, 'cbc:DocumentCurrencyCode');
    m.taxCurrency = t(r, 'cbc:TaxCurrencyCode');
    m.buyerReference = t(r, 'cbc:BuyerReference');
    m.period = ublPeriod(q(r, 'cac:InvoicePeriod'));
    m.orderRef = t(r, 'cac:OrderReference/cbc:ID');
    m.sellerOrderRef = t(r, 'cac:OrderReference/cbc:SalesOrderID');
    m.contractRef = t(r, 'cac:ContractDocumentReference/cbc:ID');
    m.projectRef = t(r, 'cac:ProjectReference/cbc:ID');
    m.preceding = qa(r, 'cac:BillingReference/cac:InvoiceDocumentReference').map(d => ({ id: t(d, 'cbc:ID'), date: ublDate(q(d, 'cbc:IssueDate')) }));
    m.seller = ublParty(q(r, 'cac:AccountingSupplierParty/cac:Party'));
    m.buyer = ublParty(q(r, 'cac:AccountingCustomerParty/cac:Party'));
    m.payee = ublParty(q(r, 'cac:PayeeParty'));
    m.taxRep = ublParty(q(r, 'cac:TaxRepresentativeParty'));
    const del = q(r, 'cac:Delivery');
    m.delivery = { date: ublDate(q(del, 'cbc:ActualDeliveryDate')), name: t(del, 'cac:DeliveryParty/cac:PartyName/cbc:Name'),
      address: ublAddress(q(del, 'cac:DeliveryLocation/cac:Address')) };
    const pms = qa(r, 'cac:PaymentMeans');
    m.paymentMeans = pms.map(pm => ({
      code: t(pm, 'cbc:PaymentMeansCode'), text: at(pm, 'cbc:PaymentMeansCode', 'name'),
      iban: t(pm, 'cac:PayeeFinancialAccount/cbc:ID'), accountName: t(pm, 'cac:PayeeFinancialAccount/cbc:Name'),
      bic: t(pm, 'cac:PayeeFinancialAccount/cac:FinancialInstitutionBranch/cbc:ID'), hasTransfer: !!q(pm, 'cac:PayeeFinancialAccount'),
      card: t(pm, 'cac:CardAccount/cbc:PrimaryAccountNumberID'), cardHolder: t(pm, 'cac:CardAccount/cbc:HolderName'),
      debitedIban: t(pm, 'cac:PaymentMandate/cac:PayerFinancialAccount/cbc:ID'),
    }));
    m.paymentReference = pms.map(pm => t(pm, 'cbc:PaymentID')).find(Boolean) || '';
    m.mandateId = pms.map(pm => t(pm, 'cac:PaymentMandate/cbc:ID')).find(Boolean) || '';
    m.dueDate = ublDate(q(r, 'cbc:DueDate')) || ublDate(pms.map(pm => q(pm, 'cbc:PaymentDueDate')).find(Boolean));
    m.paymentTerms = qa(r, 'cac:PaymentTerms/cbc:Note').map(tx).filter(Boolean).join('\n');
    m.paymentTermsRaw = qa(r, 'cac:PaymentTerms/cbc:Note').map(n => n.text).join('\n');
    m.allowances = qa(r, 'cac:AllowanceCharge').map(ublAC);
    const tts = qa(r, 'cac:TaxTotal');
    const main = tts.find(tt => { const c = at(tt, 'cbc:TaxAmount', 'currencyID'); return !c || c === m.currency; }) || null;
    const acc = tts.find(tt => tt !== main) || null;
    m.vat = qa(main, 'cac:TaxSubtotal').map(s => ({
      category: t(s, 'cac:TaxCategory/cbc:ID'), rate: num(t(s, 'cac:TaxCategory/cbc:Percent')), base: num(t(s, 'cbc:TaxableAmount')),
      amount: num(t(s, 'cbc:TaxAmount')), reason: t(s, 'cac:TaxCategory/cbc:TaxExemptionReason'), reasonCode: t(s, 'cac:TaxCategory/cbc:TaxExemptionReasonCode'),
    }));
    const lm = q(r, 'cac:LegalMonetaryTotal');
    m.totals = {
      lineTotal: num(t(lm, 'cbc:LineExtensionAmount')), chargeTotal: num(t(lm, 'cbc:ChargeTotalAmount')), allowanceTotal: num(t(lm, 'cbc:AllowanceTotalAmount')),
      taxBasis: num(t(lm, 'cbc:TaxExclusiveAmount')), taxTotal: num(t(main, 'cbc:TaxAmount')),
      taxTotalAccounting: num(t(acc, 'cbc:TaxAmount')), taxTotalAccountingCurrency: acc ? at(acc, 'cbc:TaxAmount', 'currencyID') : '',
      rounding: num(t(lm, 'cbc:PayableRoundingAmount')), grandTotal: num(t(lm, 'cbc:TaxInclusiveAmount')),
      prepaid: num(t(lm, 'cbc:PrepaidAmount')), duePayable: num(t(lm, 'cbc:PayableAmount')),
    };
    m.lines = qa(r, isCN ? 'cac:CreditNoteLine' : 'cac:InvoiceLine').map(li => {
      const qty = q(li, isCN ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity');
      const item = q(li, 'cac:Item');
      return {
        id: t(li, 'cbc:ID'), note: t(li, 'cbc:Note'),
        name: t(item, 'cbc:Name'), description: t(item, 'cbc:Description'),
        sellerId: t(item, 'cac:SellersItemIdentification/cbc:ID'), buyerId: t(item, 'cac:BuyersItemIdentification/cbc:ID'),
        quantity: num(tx(qty)), unitCode: qty ? at(qty, '', 'unitCode') : '',
        netPrice: num(t(li, 'cac:Price/cbc:PriceAmount')), grossPrice: num(t(li, 'cac:Price/cac:AllowanceCharge/cbc:BaseAmount')),
        baseQty: num(t(li, 'cac:Price/cbc:BaseQuantity')),
        category: t(item, 'cac:ClassifiedTaxCategory/cbc:ID'), rate: num(t(item, 'cac:ClassifiedTaxCategory/cbc:Percent')),
        net: num(t(li, 'cbc:LineExtensionAmount')),
        allowances: qa(li, 'cac:AllowanceCharge').map(ublAC), period: ublPeriod(q(li, 'cac:InvoicePeriod')),
      };
    });
    return m;
  }

  function base(syntax, docKind) {
    return { syntax, docKind, specId: '', processId: '', number: '', typeCode: '', issueDate: null, dueDate: null, currency: '', taxCurrency: '',
      buyerReference: '', notes: [], seller: null, buyer: null, payee: null, taxRep: null, delivery: null, period: null,
      paymentMeans: [], paymentTerms: '', paymentTermsRaw: '', paymentReference: '', mandateId: '', creditorId: '', vat: [], allowances: [], totals: {}, lines: [], preceding: [] };
  }

  // tree -> model. Throws coded errors for files that are XML but not a supported invoice.
  function toModel(tree) {
    const { NS, fail } = X();
    if (tree.ns === NS.rsm && tree.name === 'CrossIndustryInvoice') return cii(tree);
    if (tree.ns === NS.inv && tree.name === 'Invoice') return ubl(tree, false);
    if (tree.ns === NS.cn && tree.name === 'CreditNote') return ubl(tree, true);
    if (tree.name === 'CrossIndustryDocument') throw fail('zugferd1');
    if (tree.name === 'CrossIndustryInvoice' || tree.name === 'Invoice' || tree.name === 'CreditNote') throw fail('wrong_ns', tree.ns || '(none)');
    throw fail('unknown_root', tree.name);
  }

  // bytes -> text, honouring a BOM or the encoding in the XML declaration
  function decodeText(bytes) {
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
    const m = /^\s*<\?xml[^>]*encoding\s*=\s*["']([A-Za-z0-9._-]+)["']/.exec(head);
    let enc = m ? m[1].toLowerCase() : 'utf-8';
    try { return new TextDecoder(enc).decode(bytes); } catch (e) { return new TextDecoder('utf-8').decode(bytes); }
  }

  function fromXMLString(str) { return toModel(ER.xml.parseXML(str)); }

  ER.parse = { toModel, fromXMLString, decodeText, num };
})(typeof globalThis !== 'undefined' ? globalThis : this);
