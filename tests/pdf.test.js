'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ER, sample } = require('./load.js');
const { makePdf } = require('../tools/pdf-builder.js');

const xml = sample('xrechnung-cii.xml');
const u8 = b => new Uint8Array(b);

test('bundled ZUGFeRD sample: XML found in object-stream PDF', async () => {
  const r = await ER.pdf.extract(u8(sample('zugferd-mistakes.pdf')));
  assert.equal(r.name, 'xrechnung.xml');
  assert.equal(r.how, 'embedded');
  assert.equal(r.xml, sample('zugferd-mistakes.xml').toString('utf8').trim());
});

for (const opt of [{}, { compress: false }, { objStm: true }, { objStm: true, compress: false }]) {
  test('extract from PDF ' + JSON.stringify(opt), async () => {
    const r = await ER.pdf.extract(u8(makePdf(xml, opt)));
    assert.equal(r.name, 'factur-x.xml');
    assert.equal(r.xml, xml.toString('utf8').trim());
    const m = ER.parse.fromXMLString(r.xml);
    assert.equal(m.number, 'RE-2026-042');
  });
}

test('PDF without attachment gives pdf_no_xml', async () => {
  await assert.rejects(ER.pdf.extract(u8(makePdf(null))), e => e.code === 'pdf_no_xml');
});

test('not a PDF gives not_pdf', async () => {
  await assert.rejects(ER.pdf.extract(u8(Buffer.from('hello'))), e => e.code === 'not_pdf');
});

test('PDF with junk after the deflate stream still extracts', async () => {
  const pdf = makePdf(xml, {}).toString('latin1');
  // add stray bytes inside the embedded stream (some producers pad streams)
  const broken = pdf.replace(/(\/Type \/EmbeddedFile[^]*?stream\n[^]*?)(\nendstream)/, (m, a, b) => a + '\n\n' + b);
  const r = await ER.pdf.extract(u8(Buffer.from(broken, 'latin1')));
  assert.match(r.xml, /RE-2026-042/);
});
