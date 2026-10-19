'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ER, sample } = require('./load.js');

const check = xml => ER.rules.validate(ER.parse.fromXMLString(xml));
const ids = r => r.findings.map(f => f.id).sort();
const cii = () => sample('xrechnung-cii.xml').toString('utf8');

test('valid CII and UBL samples have no findings', () => {
  assert.deepEqual(ids(check(cii())), []);
  assert.deepEqual(ids(check(sample('xrechnung-ubl.xml').toString('utf8'))), []);
});

test('mistakes sample: the same errors the official schematron reports, plus extra checks', () => {
  const r = check(sample('zugferd-mistakes.xml').toString('utf8'));
  assert.equal(r.errors, 5);
  assert.deepEqual(r.findings.filter(f => f.sev === 'error').map(f => f.id).sort(),
    ['BR-CO-10', 'BR-CO-15', 'BR-DE-15', 'BR-DE-6', 'PEPPOL-EN16931-R010']);
  assert.deepEqual(r.findings.filter(f => f.sev === 'warning').map(f => f.id).sort(), ['BR-DE-19', 'HINT-DUE-BEFORE', 'HINT-USTID-FORMAT']);
  for (const f of r.findings) {
    for (const l of ['en', 'de']) { assert.ok(f[l].msg && f[l].fix, f.id); assert.doesNotMatch(f[l].msg + f[l].fix, /\{\w+\}/, f.id); }
  }
});

test('sum rules with 0.01 tolerance', () => {
  assert.deepEqual(ids(check(cii().replace('<ram:GrandTotalAmount>1402.24', '<ram:GrandTotalAmount>1402.25'))), [], 'one cent off is tolerated');
  assert.deepEqual(ids(check(cii().replace('<ram:GrandTotalAmount>1402.24', '<ram:GrandTotalAmount>1402.26'))), ['BR-CO-15', 'BR-CO-16']);
  assert.ok(ids(check(cii().replace('<ram:TaxTotalAmount currencyID="EUR">215.84', '<ram:TaxTotalAmount currencyID="EUR">215.00'))).includes('BR-CO-14'));
  assert.ok(ids(check(cii().replace('<ram:CalculatedAmount>5.59', '<ram:CalculatedAmount>5.69'))).includes('BR-CO-17'));
  assert.ok(ids(check(cii().replace('<ram:LineTotalAmount>79.80', '<ram:LineTotalAmount>79.90'))).includes('HINT-LINE-CALC'));
});

test('XRechnung rules BR-DE', () => {
  assert.ok(ids(check(cii().replace(/<ram:BuyerReference>[^<]*<\/ram:BuyerReference>/, ''))).includes('BR-DE-15'));
  assert.ok(ids(check(cii().replace(/<ram:DefinedTradeContact><ram:PersonName>Max[\s\S]*?<\/ram:DefinedTradeContact>/, ''))).includes('BR-DE-2'));
  assert.ok(ids(check(cii().replace(/<ram:SpecifiedTradeSettlementPaymentMeans>[\s\S]*?<\/ram:SpecifiedTradeSettlementPaymentMeans>/, ''))).includes('BR-DE-1'));
  assert.ok(ids(check(cii().replace('xrechnung_3.0', 'xrechnung_2.3'))).includes('HINT-XR-OLD'));
  assert.ok(ids(check(cii().replace('<ram:TypeCode>380', '<ram:TypeCode>386'))).includes('BR-DE-17'));
  assert.ok(ids(check(cii().replace('Zahlbar ohne Abzug bis 13.11.2026.', '#SKONTO#TAGE=14#PROZENT=2#\n'))).includes('BR-DE-18'));
  assert.ok(ids(check(cii().replace('04011000-1234512345-06', '04011000-1234512345-07'))).includes('HINT-LEITWEG'));
});

test('EN 16931 profile skips BR-DE rules and says so', () => {
  const r = check(cii().replace('urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0', 'urn:cen.eu:en16931:2017')
    .replace(/<ram:BuyerReference>[^<]*<\/ram:BuyerReference>/, ''));
  assert.deepEqual(ids(r), ['HINT-NOT-XR']);
});

test('MINIMUM profile is flagged as not an e-invoice', () => {
  const r = check(cii().replace('urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0', 'urn:factur-x.eu:1p0:minimum'));
  assert.deepEqual(ids(r), ['HINT-PROFILE-MIN']);
});

test('VAT category rules: reverse charge and intra-EU supply', () => {
  const ae = cii().replace(/<ram:CategoryCode>S<\/ram:CategoryCode><ram:RateApplicablePercent>(19|7)</g, '<ram:CategoryCode>AE</ram:CategoryCode><ram:RateApplicablePercent>0<');
  const got = ids(check(ae));
  for (const id of ['BR-AE-02', 'BR-AE-08', 'BR-AE-09', 'BR-AE-10']) assert.ok(got.includes(id), id);
  const k = ae.replace(/>AE</g, '>K<').replace(/<ram:BillingSpecifiedPeriod>[\s\S]*?<\/ram:BillingSpecifiedPeriod>/, '');
  const gk = ids(check(k));
  for (const id of ['BR-IC-02', 'BR-IC-10', 'BR-IC-11', 'BR-IC-12']) assert.ok(gk.includes(id), id);
  const s0 = cii().replace('<ram:RateApplicablePercent>19</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>1062.50', '<ram:RateApplicablePercent>0</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>1062.50');
  assert.ok(ids(check(s0)).includes('BR-S-05'));
});

test('check digit helpers', () => {
  assert.equal(ER.rules.ibanValid('DE02 1203 0000 0000 2020 51'), true);
  assert.equal(ER.rules.ibanValid('DE02120300000000202052'), false);
  assert.equal(ER.rules.ustIdCheck('123456788'), true);
  assert.equal(ER.rules.ustIdCheck('123456789'), false);
  assert.equal(ER.rules.leitweg('04011000-1234512345-06'), true);
  assert.equal(ER.rules.leitweg('04011000-1234512345-07'), false);
  assert.equal(ER.rules.leitweg('K-1001'), null);
});

test('every rule text exists in both languages', () => {
  for (const [id, d] of Object.entries(ER.rules.TEXTS)) {
    assert.equal(d.length, 5, id);
    assert.ok(['error', 'warning', 'info'].includes(d[0]), id);
    assert.doesNotMatch(d.slice(1).join(' '), /[–—]/, 'no en/em dashes in ' + id);
  }
});
