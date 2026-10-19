// XML input: safety checks, parsing with the browser's DOMParser, and a small tree API.
// The rest of the app never touches the DOM of the invoice file: it works on plain objects
//   { ns, name, attrs: { localName: value }, kids: [...], text }
// so the same mapping code runs in the browser and in Node tests.
(function (root) {
  'use strict';
  const ER = root.ER = root.ER || {};

  const NS = {
    rsm: 'urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100',
    ram: 'urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100',
    udt: 'urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100',
    qdt: 'urn:un:unece:uncefact:data:standard:QualifiedDataType:100',
    cbc: 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2',
    cac: 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
    inv: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2',
    cn: 'urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2',
  };

  const MAX_CHARS = 30 * 1024 * 1024;
  const MAX_ELEMENTS = 400000;

  function fail(code, detail) {
    const e = new Error(code + (detail ? ': ' + detail : ''));
    e.code = code;
    e.detail = detail || '';
    return e;
  }

  // E-invoices never contain a DTD. Refusing DOCTYPE/ENTITY blocks entity-expansion tricks
  // (billion laughs) and external entity lookups before the parser sees the file.
  function guard(str) {
    if (typeof str !== 'string') throw fail('not_text');
    if (str.length > MAX_CHARS) throw fail('too_big');
    if (/<!DOCTYPE/i.test(str) || /<!ENTITY/i.test(str)) throw fail('dtd');
  }

  // DOM -> plain tree, iterative (no recursion limit on deep files), with an element cap.
  function fromDOM(rootEl) {
    let count = 0;
    const make = el => {
      if (++count > MAX_ELEMENTS) throw fail('too_big');
      const attrs = {};
      for (const a of Array.from(el.attributes || [])) {
        if (a.name === 'xmlns' || a.name.startsWith('xmlns:')) continue;
        attrs[a.localName] = a.value;
      }
      return { ns: el.namespaceURI || '', name: el.localName, attrs, kids: [], text: '' };
    };
    const top = make(rootEl);
    const stack = [[rootEl, top]];
    while (stack.length) {
      const [el, node] = stack.pop();
      for (const c of Array.from(el.childNodes)) {
        if (c.nodeType === 1) {
          const k = make(c);
          node.kids.push(k);
          stack.push([c, k]);
        } else if (c.nodeType === 3 || c.nodeType === 4) {
          node.text += c.nodeValue;
        }
      }
    }
    return top;
  }

  function parseXML(str) {
    if (str.charCodeAt(0) === 0xFEFF) str = str.slice(1);
    guard(str);
    if (typeof DOMParser !== 'undefined') {
      const doc = new DOMParser().parseFromString(str, 'application/xml');
      const pe = doc.getElementsByTagName('parsererror')[0];
      if (pe || !doc.documentElement || doc.documentElement.localName === 'parsererror') {
        let msg = (pe ? pe.textContent : '').replace(/\s+/g, ' ').trim();
        const m = /(error on line[\s\S]*?)(Below is a rendering|$)/i.exec(msg);
        if (m) msg = m[1].trim();
        msg = msg.slice(0, 240);
        throw fail('xml_syntax', msg);
      }
      return fromDOM(doc.documentElement);
    }
    if (typeof ER.xmlFallbackParse === 'function') return ER.xmlFallbackParse(str);
    throw fail('no_parser');
  }

  // ---- tree queries. Paths are 'prefix:name/prefix:name'; prefixes resolve through NS. ----
  const cache = {};
  function steps(path) {
    if (cache[path]) return cache[path];
    const out = path.split('/').map(s => {
      const i = s.indexOf(':');
      return { ns: NS[s.slice(0, i)], name: s.slice(i + 1) };
    });
    cache[path] = out;
    return out;
  }
  function qa(node, path) {
    if (!node) return [];
    let cur = [node];
    for (const st of steps(path)) {
      const next = [];
      for (const n of cur) for (const k of n.kids) if (k.name === st.name && k.ns === st.ns) next.push(k);
      if (!next.length) return [];
      cur = next;
    }
    return cur;
  }
  const q = (node, path) => qa(node, path)[0] || null;
  const tx = node => (node ? node.text.trim() : '');
  const t = (node, path) => tx(q(node, path));
  const at = (node, path, name) => { const n = path ? q(node, path) : node; return n && n.attrs[name] != null ? String(n.attrs[name]).trim() : ''; };

  ER.xml = { NS, parseXML, fromDOM, guard, fail, q, qa, t, tx, at };
})(typeof globalThis !== 'undefined' ? globalThis : this);
