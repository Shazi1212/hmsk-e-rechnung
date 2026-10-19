// A tiny namespace-aware XML parser for the Node tests only (the browser uses DOMParser).
// Produces the same tree shape as ER.xml.fromDOM: { ns, name, attrs, kids, text }.
// Handles elements, attributes, namespaces, comments, CDATA, processing instructions and the five
// predefined entities plus numeric references. Not a general-purpose parser.
'use strict';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = s => s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-z]+);/g, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  if (ENT[e] == null) throw new Error('unknown entity ' + m);
  return ENT[e];
});

function parse(src) {
  let i = 0;
  const stack = [];
  let root = null;
  const scopes = [{ xml: 'http://www.w3.org/XML/1998/namespace' }];
  const resolve = (prefix, scope) => {
    for (let k = scope.length - 1; k >= 0; k--) if (prefix in scope[k]) return scope[k][prefix];
    if (prefix === '') return '';
    throw new Error('unbound prefix ' + prefix);
  };
  while (i < src.length) {
    if (src[i] !== '<') {
      const j = src.indexOf('<', i);
      const text = src.slice(i, j < 0 ? src.length : j);
      if (stack.length) stack[stack.length - 1].text += unescape(text);
      else if (text.trim()) throw new Error('text outside root');
      i = j < 0 ? src.length : j;
      continue;
    }
    if (src.startsWith('<!--', i)) { const j = src.indexOf('-->', i); if (j < 0) throw new Error('unclosed comment'); i = j + 3; continue; }
    if (src.startsWith('<![CDATA[', i)) {
      const j = src.indexOf(']]>', i);
      if (j < 0) throw new Error('unclosed CDATA');
      if (stack.length) stack[stack.length - 1].text += src.slice(i + 9, j);
      i = j + 3; continue;
    }
    if (src.startsWith('<?', i)) { const j = src.indexOf('?>', i); if (j < 0) throw new Error('unclosed PI'); i = j + 2; continue; }
    if (src.startsWith('<!', i)) throw new Error('DTD not supported');
    if (src[i + 1] === '/') {
      const j = src.indexOf('>', i);
      const qn = src.slice(i + 2, j).trim();
      const el = stack.pop();
      scopes.pop();
      if (!el || el.qn !== qn) throw new Error('mismatched end tag ' + qn);
      delete el.qn;
      i = j + 1; continue;
    }
    // start tag
    const m = /^<([A-Za-z_][\w.\-]*(?::[A-Za-z_][\w.\-]*)?)/.exec(src.slice(i, i + 300));
    if (!m) throw new Error('bad tag at ' + i);
    let j = i + m[0].length;
    const raw = [];
    const attrRe = /\s*([A-Za-z_][\w.\-:]*)\s*=\s*("([^"]*)"|'([^']*)')/y;
    for (;;) {
      attrRe.lastIndex = j;
      const a = attrRe.exec(src);
      if (!a) break;
      raw.push([a[1], unescape(a[3] != null ? a[3] : a[4])]);
      j = attrRe.lastIndex;
    }
    while (/\s/.test(src[j])) j++;
    const selfClose = src[j] === '/';
    if (selfClose) j++;
    if (src[j] !== '>') throw new Error('bad tag end at ' + j);
    const scope = {};
    for (const [k, v] of raw) { if (k === 'xmlns') scope[''] = v; else if (k.startsWith('xmlns:')) scope[k.slice(6)] = v; }
    scopes.push(scope);
    const [pfx, local] = m[1].includes(':') ? m[1].split(':') : ['', m[1]];
    const attrs = {};
    for (const [k, v] of raw) if (k !== 'xmlns' && !k.startsWith('xmlns:')) attrs[k.includes(':') ? k.split(':')[1] : k] = v;
    const el = { ns: resolve(pfx, scopes), name: local, attrs, kids: [], text: '', qn: m[1] };
    if (stack.length) stack[stack.length - 1].kids.push(el);
    else if (root) throw new Error('two roots');
    else root = el;
    if (selfClose) { scopes.pop(); delete el.qn; } else stack.push(el);
    i = j + 1;
  }
  if (stack.length || !root) throw new Error('unexpected end of document');
  return root;
}

module.exports = { parse };
