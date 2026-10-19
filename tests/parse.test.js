'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ER, sample } = require('./load.js');

const model = f => ER.parse.fromXMLString(sample(f).toString('utf8'));

test('CII sample maps to the common model', () => {
  const m = model('xrechnung-cii.xml');
  assert.equal(m.syntax, 'CII');
  assert.equal(m.number, 'RE-2026-042');
  assert.equal(m.typeCode, '380');
  assert.equal(m.issueDate.iso, '2026-10-14');
  assert.equal(m.dueDate.iso, '2026-11-13');
  assert.equal(m.buyerReference, '04011000-1234512345-06');
  assert.equal(m.seller.name, 'Muster GmbH');
  assert.equal(m.seller.vatId, 'DE123456788');
  assert.equal(m.seller.taxNo, '12/345/67890');
  assert.equal(m.seller.contact.phone, '+49 30 1234567');
  assert.equal(m.buyer.address.city, 'Musterstadt');
  assert.equal(m.buyer.endpoint.scheme, 'EM');
  assert.equal(m.lines.length, 3);
  assert.deepEqual(m.lines.map(l => l.unitCode), ['HUR', 'MON', 'H87']);
  assert.equal(m.lines[1].allowances[0].amount, 4.9);
  assert.equal(m.vat.length, 2);
  assert.equal(m.totals.grandTotal, 1402.24);
  assert.equal(m.paymentMeans[0].iban, 'DE02120300000000202051');
  assert.equal(m.period.start.iso, '2026-09-01');
});

test('UBL sample maps to the same model', () => {
  const m = model('xrechnung-ubl.xml');
  assert.equal(m.syntax, 'UBL');
  assert.equal(m.docKind, 'Invoice');
  assert.equal(m.number, 'JD-2026-17');
  assert.equal(m.seller.name, 'Jane Doe');
  assert.equal(m.seller.tradingName, 'Jane Doe Design');
  assert.equal(m.seller.vatId, 'DE987654328');
  assert.equal(m.seller.taxNo, '22/815/08150');
  assert.equal(m.buyer.name, 'Beispiel AG');
  assert.equal(m.vat[0].category, 'E');
  assert.match(m.vat[0].reason, /§ 19 UStG/);
  assert.equal(m.totals.duePayable, 1800);
  assert.equal(m.lines[0].unitCode, 'LS');
  assert.match(m.paymentTermsRaw, /#SKONTO#TAGE=7#PROZENT=2\.00#\n$/);
});

test('UBL credit note is recognised', () => {
  const x = sample('xrechnung-ubl.xml').toString('utf8')
    .replace(/Invoice-2"/, 'CreditNote-2"').replace(/<Invoice /, '<CreditNote ').replace('</Invoice>', '</CreditNote>')
    .replace('<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>', '<cbc:CreditNoteTypeCode>381</cbc:CreditNoteTypeCode>').replace(/<cbc:DueDate>[^<]*<\/cbc:DueDate>/, '')
    .replace(/InvoiceLine>/g, 'CreditNoteLine>').replace(/InvoicedQuantity/g, 'CreditedQuantity');
  const m = ER.parse.fromXMLString(x);
  assert.equal(m.docKind, 'CreditNote');
  assert.equal(m.typeCode, '381');
  assert.equal(m.lines.length, 2);
  assert.equal(m.lines[1].quantity, 6);
});

test('numbers: missing is null, garbage is NaN', () => {
  assert.equal(ER.parse.num(''), null);
  assert.equal(ER.parse.num(' 12.50 '), 12.5);
  assert.ok(Number.isNaN(ER.parse.num('1.234,50')));
});

test('unsupported and hostile XML gives coded errors', () => {
  const code = s => { try { ER.parse.fromXMLString(s); return 'ok'; } catch (e) { return e.code; } };
  assert.equal(code('<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><x>&a;</x>'), 'dtd');
  assert.equal(code('<foo/>'), 'unknown_root');
  assert.equal(code('<rsm:CrossIndustryDocument xmlns:rsm="urn:ferd:CrossIndustryDocument:invoice:1p0"/>'), 'zugferd1');
  assert.equal(code('<Invoice xmlns="urn:example"/>'), 'wrong_ns');
});

test('decodeText honours the XML declaration encoding', () => {
  const bytes = Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><a>K\xf6ln</a>', 'latin1');
  assert.match(ER.parse.decodeText(new Uint8Array(bytes)), /Köln/);
});
