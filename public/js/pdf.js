// Finds the XML invoice inside a ZUGFeRD / Factur-X (or XRechnung-in-PDF) file, in the browser.
// No PDF library: indirect objects are indexed by scanning, object streams (/Type /ObjStm) are unpacked,
// stream data is decoded (FlateDecode via DecompressionStream, ASCIIHexDecode, or none).
// Order of preference: /EmbeddedFile streams, then any other stream, then raw uncompressed XML in the file.
(function (root) {
  'use strict';
  const ER = root.ER = root.ER || {};

  const MAX_STREAMS = 400;
  const MAX_INFLATED = 60 * 1024 * 1024;
  const INVOICE_RE = /CrossIndustryInvoice|urn:oasis:names:specification:ubl:schema:xsd:(Invoice|CreditNote)-2/;

  const latin1 = u8 => {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return s;
  };
  const isWS = c => c === 0x20 || c === 0x0A || c === 0x0D || c === 0x09 || c === 0x0C || c === 0x00;

  // end index (exclusive) of the dictionary starting at s[i] === '<<'
  function dictEnd(s, i) {
    let depth = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === '(') { // literal string with escapes and balanced parens
        let d = 1; i++;
        while (i < s.length && d) { if (s[i] === '\\') i++; else if (s[i] === '(') d++; else if (s[i] === ')') d--; i++; }
        continue;
      }
      if (c === '%') { while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++; continue; }
      if (c === '<' && s[i + 1] === '<') { depth++; i += 2; continue; }
      if (c === '>' && s[i + 1] === '>') { depth--; i += 2; if (!depth) return i; continue; }
      if (c === '<') { const j = s.indexOf('>', i); i = j < 0 ? s.length : j + 1; continue; } // hex string
      i++;
    }
    return -1;
  }

  // Index all "n g obj" objects: { num, dict, streamStart, streamEnd }
  function indexObjects(s) {
    const objs = new Map();
    const re = /(\d+)\s+(\d+)\s+obj\b/g;
    let m;
    while ((m = re.exec(s))) {
      let i = re.lastIndex;
      while (i < s.length && isWS(s.charCodeAt(i))) i++;
      const o = { num: +m[1], dict: '', body: '', streamStart: -1, streamEnd: -1, lengthRaw: '' };
      if (s.startsWith('<<', i)) {
        const e = dictEnd(s, i);
        if (e < 0) continue;
        o.dict = s.slice(i, e);
        i = e;
        let j = i;
        while (j < s.length && isWS(s.charCodeAt(j))) j++;
        if (s.startsWith('stream', j)) {
          j += 6;
          if (s[j] === '\r' && s[j + 1] === '\n') j += 2; else if (s[j] === '\n' || s[j] === '\r') j += 1;
          o.streamStart = j;
          const end = s.indexOf('endstream', j);
          o.streamEnd = end < 0 ? s.length : end; // refined later with /Length
          re.lastIndex = Math.max(re.lastIndex, o.streamEnd);
        }
      } else {
        const e = s.indexOf('endobj', i);
        o.body = s.slice(i, e < 0 ? Math.min(s.length, i + 200) : e).trim();
      }
      objs.set(o.num, o); // later definitions (incremental updates) win
    }
    return objs;
  }

  const filtersOf = dict => {
    const m = /\/Filter\s*(\[[^\]]*\]|\/[A-Za-z0-9]+)/.exec(dict);
    return m ? (m[1].match(/\/[A-Za-z0-9]+/g) || []).map(f => f.slice(1)) : [];
  };

  async function inflate(u8) {
    const ds = new DecompressionStream('deflate');
    const w = ds.writable.getWriter();
    w.write(u8).catch(() => {});
    w.close().catch(() => {});
    const r = ds.readable.getReader();
    const chunks = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await r.read();
        if (done) break;
        chunks.push(value);
        total += value.length;
        if (total > MAX_INFLATED) throw new Error('too big');
      }
    } catch (e) {
      if (!chunks.length) throw e; // trailing junk after a complete stream: keep what we have
    }
    const out = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }

  function asciiHex(u8) {
    const s = latin1(u8).replace(/[^0-9A-Fa-f>]/g, '');
    const h = s.split('>')[0];
    const out = new Uint8Array(Math.ceil(h.length / 2));
    for (let i = 0; i < out.length; i++) out[i] = parseInt((h[2 * i] || '0') + (h[2 * i + 1] || '0'), 16);
    return out;
  }

  async function decode(bytes, dict) {
    let data = bytes;
    for (const f of filtersOf(dict)) {
      if (f === 'FlateDecode' || f === 'Fl') data = await inflate(data);
      else if (f === 'ASCIIHexDecode' || f === 'AHx') data = asciiHex(data);
      else throw new Error('unsupported filter ' + f);
    }
    return data;
  }

  // Unpack object streams so /Length references and file specs stored inside them resolve.
  async function unpackObjStreams(bytes, objs) {
    for (const o of Array.from(objs.values())) {
      if (o.streamStart < 0 || !/\/Type\s*\/ObjStm\b/.test(o.dict)) continue;
      let data;
      try { data = latin1(await decode(bytes.subarray(o.streamStart, o.streamEnd), o.dict)); } catch (e) { continue; }
      const n = +((/\/N\s+(\d+)/.exec(o.dict) || [])[1] || 0);
      const first = +((/\/First\s+(\d+)/.exec(o.dict) || [])[1] || 0);
      const head = data.slice(0, first).trim().split(/\s+/).map(Number);
      for (let k = 0; k < n && 2 * k + 1 < head.length; k++) {
        const num = head[2 * k], start = first + head[2 * k + 1];
        const end = 2 * k + 3 < head.length ? first + head[2 * k + 3] : data.length;
        const text = data.slice(start, end).trim();
        if (objs.has(num) && objs.get(num).streamStart >= 0) continue;
        objs.set(num, { num, dict: text.startsWith('<<') ? text : '', body: text.startsWith('<<') ? '' : text, streamStart: -1, streamEnd: -1, inObjStm: true });
      }
    }
  }

  // Use /Length (direct or indirect) to cut the stream exactly; fall back to "endstream" minus EOL.
  function settleLength(s, o, objs) {
    let len = NaN;
    const m = /\/Length\s+(\d+)(\s+(\d+)\s+R)?/.exec(o.dict);
    if (m) {
      if (m[2]) { const ref = objs.get(+m[1]); if (ref && /^\d+$/.test(ref.body)) len = +ref.body; }
      else len = +m[1];
    }
    if (Number.isFinite(len) && o.streamStart + len <= s.length && /^\s*endstream/.test(s.slice(o.streamStart + len, o.streamStart + len + 32))) {
      o.streamEnd = o.streamStart + len;
      return;
    }
    let e = o.streamEnd;
    if (s[e - 1] === '\n') e--;
    if (s[e - 1] === '\r') e--;
    o.streamEnd = e;
  }

  // PDF string to JS string (literal "(...)" or hex "<...>", UTF-16BE with BOM or PDFDocEncoding ~ latin1)
  function pdfString(tok) {
    if (!tok) return '';
    let bytes = '';
    if (tok[0] === '(') {
      const inner = tok.slice(1, -1);
      bytes = inner.replace(/\\([nrtbf()\\]|[0-7]{1,3}|\r?\n)/g, (x, c) => {
        if (/^[0-7]/.test(c)) return String.fromCharCode(parseInt(c, 8));
        return { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' }[c] || '';
      });
    } else if (tok[0] === '<') {
      const h = tok.slice(1, -1).replace(/\s+/g, '');
      for (let i = 0; i < h.length; i += 2) bytes += String.fromCharCode(parseInt(h.substr(i, 2).padEnd(2, '0'), 16));
    }
    if (bytes.charCodeAt(0) === 0xFE && bytes.charCodeAt(1) === 0xFF) {
      let out = '';
      for (let i = 2; i + 1 < bytes.length; i += 2) out += String.fromCharCode((bytes.charCodeAt(i) << 8) | bytes.charCodeAt(i + 1));
      return out;
    }
    return bytes;
  }
  const strTok = (dict, key) => {
    const m = new RegExp('/' + key + '\\s*(\\((?:\\\\.|[^\\\\)])*\\)|<[0-9A-Fa-f\\s]*>)').exec(dict);
    return m ? m[1] : '';
  };

  // map: embedded-file stream object number -> file name, from /Filespec dictionaries
  function fileNames(objs) {
    const names = new Map();
    for (const o of objs.values()) {
      const d = o.dict;
      if (!d || !/\/EF\s*<</.test(d)) continue;
      const ef = /\/EF\s*<<[^>]*?\/(?:UF|F)\s+(\d+)\s+\d+\s+R/.exec(d);
      if (!ef) continue;
      const name = pdfString(strTok(d, 'UF')) || pdfString(strTok(d, 'F'));
      if (name) names.set(+ef[1], name);
    }
    return names;
  }

  const utf8 = u8 => {
    let txt = new TextDecoder('utf-8').decode(u8);
    if (txt.charCodeAt(0) === 0xFEFF) txt = txt.slice(1);
    return txt;
  };

  const PREFERRED = /^(factur-x|zugferd-invoice|zugferd_invoice|xrechnung|ZUGFeRD-invoice)\.xml$/i;

  // returns { xml, name, how } or throws a coded error
  async function extract(bytes) {
    const fail = ER.xml.fail;
    const s = latin1(bytes);
    if (s.slice(0, 1024).indexOf('%PDF-') < 0) throw fail('not_pdf');
    const objs = indexObjects(s);
    await unpackObjStreams(bytes, objs);
    for (const o of objs.values()) if (o.streamStart >= 0) settleLength(s, o, objs);
    const names = fileNames(objs);

    const streams = Array.from(objs.values()).filter(o => o.streamStart >= 0 && !/\/Type\s*\/(ObjStm|XRef)\b/.test(o.dict));
    const embedded = streams.filter(o => /\/Type\s*\/EmbeddedFile\b/.test(o.dict) || names.has(o.num));
    const others = streams.filter(o => !embedded.includes(o)).slice(0, MAX_STREAMS);
    const found = [];
    for (const [group, how] of [[embedded, 'embedded'], [others, 'stream']]) {
      for (const o of group) {
        let txt;
        try { txt = utf8(await decode(bytes.subarray(o.streamStart, o.streamEnd), o.dict)); } catch (e) { continue; }
        if (INVOICE_RE.test(txt.slice(0, 4000))) found.push({ xml: txt.trim(), name: names.get(o.num) || '', how });
      }
      if (found.length) break;
    }
    if (found.length) return found.find(f => PREFERRED.test(f.name)) || found[0];

    // last resort: XML stored uncompressed somewhere in the file
    const m = /<(?:[A-Za-z0-9_]+:)?CrossIndustryInvoice[\s>]/.exec(s);
    if (m) {
      const tag = /<([A-Za-z0-9_]+:)?CrossIndustryInvoice/.exec(m[0]);
      const close = `</${tag[1] || ''}CrossIndustryInvoice>`;
      const end = s.indexOf(close, m.index);
      if (end > 0) {
        let start = s.lastIndexOf('<?xml', m.index);
        if (start < 0 || m.index - start > 200) start = m.index;
        return { xml: utf8(bytes.subarray(start, end + close.length)), name: '', how: 'raw' };
      }
    }
    if (/\/Encrypt\s/.test(s)) throw fail('pdf_encrypted');
    throw fail('pdf_no_xml');
  }

  ER.pdf = { extract, inflate, indexObjects, pdfString };
})(typeof globalThis !== 'undefined' ? globalThis : this);
