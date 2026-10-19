// Builds small ZUGFeRD-style PDFs (one page of text + an embedded XML file) for the samples and tests.
// Not PDF/A-3 conformant: it only has to be a correct PDF that carries the XML the way real files do.
//   makePdf(xmlBuffer, { name, objStm, compress, lines })
//     objStm   true: dictionaries in a compressed object stream + cross-reference stream (PDF 1.5+ style),
//              with the embedded file's /Length as an indirect reference into that object stream
//     compress false: embedded file stored without /FlateDecode
//     xml      null: a PDF without any attachment
'use strict';
const zlib = require('zlib');

const pdfStr = s => '(' + String(s).replace(/[\\()]/g, c => '\\' + c) + ')';

function makePdf(xml, opt = {}) {
  const name = opt.name || 'factur-x.xml';
  const compress = opt.compress !== false;
  const lines = opt.lines || ['Invoice'];
  const content = ['BT', '/F1 11 Tf', '14 TL', '56 780 Td']
    .concat(lines.map((l, i) => (i === 0 ? '/F1 16 Tf ' : i === 1 ? '/F1 11 Tf ' : '') + pdfStr(l) + " '"))
    .concat(['ET']).join('\n');
  const contentZ = zlib.deflateSync(Buffer.from(content, 'latin1'));
  const fileData = xml ? (compress ? zlib.deflateSync(xml) : Buffer.from(xml)) : null;

  // dictionary objects (no streams)
  const dicts = {
    1: `<< /Type /Catalog /Pages 2 0 R${xml ? ` /Names << /EmbeddedFiles << /Names [${pdfStr(name)} 6 0 R] >> >> /AF [6 0 R]` : ''} >>`,
    2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    3: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    5: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  };
  if (xml) {
    dicts[6] = `<< /Type /Filespec /F ${pdfStr(name)} /UF ${pdfStr(name)} /AFRelationship /Alternative /Desc (Invoice data) /EF << /F 7 0 R /UF 7 0 R >> >>`;
    dicts[8] = String(fileData.length);
  }
  const streams = { 4: { dict: `<< /Length ${contentZ.length} /Filter /FlateDecode >>`, data: contentZ } };
  if (xml) {
    const len = opt.objStm ? '8 0 R' : String(fileData.length);
    streams[7] = { dict: `<< /Type /EmbeddedFile /Subtype /text#2Fxml /Length ${len}${compress ? ' /Filter /FlateDecode' : ''} /Params << /Size ${xml.length} >> >>`, data: fileData };
  }

  const parts = [];
  let size = 0;
  const push = b => { const buf = Buffer.isBuffer(b) ? b : Buffer.from(b, 'latin1'); parts.push(buf); size += buf.length; };
  const offsets = {};
  push('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n');
  const writeStream = (n, s) => { offsets[n] = size; push(`${n} 0 obj\n${s.dict}\nstream\n`); push(s.data); push('\nendstream\nendobj\n'); };

  if (!opt.objStm) {
    const nums = Object.keys(dicts).concat(Object.keys(streams)).map(Number).sort((a, b) => a - b);
    for (const n of nums) {
      if (streams[n]) writeStream(n, streams[n]);
      else { offsets[n] = size; push(`${n} 0 obj\n${dicts[n]}\nendobj\n`); }
    }
    const max = Math.max(...nums);
    const xrefAt = size;
    let x = `xref\n0 ${max + 1}\n0000000000 65535 f \n`;
    for (let n = 1; n <= max; n++) x += offsets[n] != null ? String(offsets[n]).padStart(10, '0') + ' 00000 n \n' : '0000000000 65535 f \n';
    push(x + `trailer\n<< /Size ${max + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);
    return Buffer.concat(parts);
  }

  // object stream variant
  for (const n of Object.keys(streams).map(Number)) writeStream(n, streams[n]);
  const inStm = Object.keys(dicts).map(Number).sort((a, b) => a - b);
  let header = '', body = '';
  for (const n of inStm) { header += `${n} ${body.length} `; body += dicts[n] + '\n'; }
  const stmRaw = Buffer.from(header + body, 'latin1');
  const first = Buffer.byteLength(header, 'latin1');
  const stmZ = zlib.deflateSync(stmRaw);
  const OS = 9, XR = 10;
  writeStream(OS, { dict: `<< /Type /ObjStm /N ${inStm.length} /First ${first} /Length ${stmZ.length} /Filter /FlateDecode >>`, data: stmZ });
  offsets[XR] = size;
  const rows = [];
  for (let n = 0; n <= XR; n++) {
    const row = Buffer.alloc(7);
    if (n === 0) { row[0] = 0; row.writeUInt32BE(0, 1); row.writeUInt16BE(65535, 5); }
    else if (offsets[n] != null) { row[0] = 1; row.writeUInt32BE(offsets[n], 1); row.writeUInt16BE(0, 5); }
    else if (inStm.includes(n)) { row[0] = 2; row.writeUInt32BE(OS, 1); row.writeUInt16BE(inStm.indexOf(n), 5); }
    else { row[0] = 0; row.writeUInt32BE(0, 1); row.writeUInt16BE(65535, 5); }
    rows.push(row);
  }
  const xdata = Buffer.concat(rows);
  push(`${XR} 0 obj\n<< /Type /XRef /Size ${XR + 1} /W [1 4 2] /Root 1 0 R /Length ${xdata.length} >>\nstream\n`);
  push(xdata);
  push(`\nendstream\nendobj\nstartxref\n${offsets[XR]}\n%%EOF\n`);
  return Buffer.concat(parts);
}

module.exports = { makePdf };
