// UI: file input, drag and drop, samples, language switch, rendering of the readable invoice and the findings.
// File content is only ever written with textContent / attribute setters, never as HTML.
(function () {
  'use strict';
  const ER = window.ER;
  const CFG = Object.assign({ site: 'https://hmsk.life', topLinks: [] }, window.ER_CONFIG || {});
  const C = ER.codes;
  const $ = s => document.querySelector(s);

  const state = { lang: 'en', model: null, result: null, file: null, xml: '' };
  const T = (k, p) => ER.i18n.t(state.lang, k, p);
  const L = v => (v && typeof v === 'object' ? (v[state.lang] || v.en) : v);
  const locale = () => (state.lang === 'de' ? 'de-DE' : 'en-GB');

  // ---------------------------------------------------------------- tiny DOM helper
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false || k === '') continue;
      el.appendChild(typeof k === 'string' || typeof k === 'number' ? document.createTextNode(String(k)) : k);
    }
    return el;
  }

  // ---------------------------------------------------------------- storage (per-viewer convenience only)
  const store = {
    get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };

  // ---------------------------------------------------------------- formatting
  const ok = v => typeof v === 'number' && Number.isFinite(v);
  function money(n, digits) {
    if (n == null) return '';
    if (!ok(n)) return '?';
    const cur = /^[A-Z]{3}$/.test(state.model && state.model.currency || '') ? state.model.currency : '';
    const opt = { minimumFractionDigits: 2, maximumFractionDigits: digits || 2 };
    try {
      if (cur) return new Intl.NumberFormat(locale(), Object.assign({ style: 'currency', currency: cur }, opt)).format(n);
    } catch (e) { /* unknown currency */ }
    return new Intl.NumberFormat(locale(), opt).format(n) + (state.model && state.model.currency ? ' ' + state.model.currency : '');
  }
  const numFmt = (n, max) => (ok(n) ? new Intl.NumberFormat(locale(), { maximumFractionDigits: max == null ? 4 : max }).format(n) : n == null ? '' : '?');
  function date(d) {
    if (!d) return '';
    if (!d.ok) return d.raw;
    try { return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(d.iso + 'T12:00:00Z')); } catch (e) { return d.iso; }
  }
  const ibanFmt = s => String(s || '').replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();
  function country(code) {
    if (!code) return '';
    try { const n = new Intl.DisplayNames([locale()], { type: 'region', fallback: 'none' }).of(code); return n || code; } catch (e) { return code; }
  }
  const unitName = code => (C.UNIT[code] ? C.pick(C.UNIT[code], state.lang) : code);
  const catLabel = c => (C.VAT[c] ? `${c} · ${C.pick(C.VAT[c].name, state.lang)}` : c);
  const rateFmt = r => (ok(r) ? numFmt(r, 2) + ' %' : '');

  // ---------------------------------------------------------------- language
  function detectLang() {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'de' || q === 'en') return q;
    const saved = store.get('erechnung.lang');
    if (saved === 'de' || saved === 'en') return saved;
    return /^de\b/i.test(navigator.language || '') ? 'de' : 'en';
  }
  function setLang(lang, remember) {
    state.lang = lang;
    document.documentElement.lang = lang;
    document.title = T('docTitle');
    const md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', T('metaDesc'));
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = T(el.getAttribute('data-i18n'));
    for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang));
    $('#langGroup').setAttribute('aria-label', T('lang'));
    $('#homeLink').href = 'https://hmsk.life' + (lang === 'de' ? '/de/tools/e-rechnung/' : '/tools/e-rechnung/');
    $('#upsellLink').href = CFG.site + (lang === 'de' ? '/de/tools/invoice/' : '/tools/invoice/');
    if (!$('#notify').hidden) renderNotify();
    renderStrip();
    if (remember) {
      store.set('erechnung.lang', lang);
      const u = new URL(location.href);
      u.searchParams.set('lang', lang);
      try { history.replaceState(null, '', u); } catch (e) { /* file:// */ }
    }
    if (state.model) renderResult();
    if (state.error) showError(state.error.name, state.error.err);
  }
  // Second use: one email when the full KoSIT check arrives. Only the email address is sent; the invoice stays here.
  function renderNotify() {
    const lang = state.lang;
    HMSKMoment.render($('#notify'), {
      lang, action: CFG.site + '/email/subscribe.php', privacy: CFG.site + (lang === 'de' ? '/datenschutz/' : '/privacy/') + '#newsletter',
      source: '/apps/e-rechnung/', topic: 'e-rechnung-kosit', topicName: T('notifyTopic'), consent: 'topic',
      title: T('notify'), intro: T('notifyD'),
    });
  }
  function renderStrip() {
    const nav = $('#strip');
    nav.textContent = '';
    const links = CFG.topLinks || [];
    for (const l of links) nav.appendChild(h('a', { href: L(l.href), class: l.home ? 'home' : null, text: L(l.text) }));
    nav.hidden = !links.length;
  }

  // ---------------------------------------------------------------- loading
  async function readBytes(name, bytes, scroll) {
    state.error = null;
    showMsg(null);
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
    let xml, source = { kind: 'xml', attachment: '' };
    if (head.indexOf('%PDF-') >= 0) {
      const r = await ER.pdf.extract(bytes);
      xml = r.xml;
      source = { kind: 'pdf', attachment: r.name };
    } else {
      xml = ER.parse.decodeText(bytes);
      if (!/^\s*</.test(xml.replace(/^﻿/, ''))) throw ER.xml.fail('unknown_file');
    }
    const model = ER.parse.fromXMLString(xml);
    state.model = model;
    state.xml = xml;
    state.file = { name, source };
    state.result = ER.rules.validate(model);
    renderResult();
    const uses = (+store.get('erechnung.uses') || 0) + 1;
    store.set('erechnung.uses', String(uses));
    $('#upsell').hidden = false;
    $('#notify').hidden = uses < 2 || !window.HMSKMoment;
    if (!$('#notify').hidden) renderNotify();
    $('#pick').classList.add('is-compact');
    const res = $('#result');
    res.hidden = false;
    if (scroll !== false) res.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  async function handleFile(name, bytesPromise, scroll) {
    showMsg({ info: true, title: T('reading', { name }), text: '' });
    try {
      await readBytes(name, await bytesPromise, scroll);
    } catch (err) {
      state.error = { name, err };
      showError(name, err);
    }
  }
  function showError(name, err) {
    const code = err && err.code;
    const key = code && ER.i18n.STR.en['e_' + code] ? 'e_' + code : 'e_generic';
    showMsg({ title: T('err_title', { name }), text: T(key, { detail: (err && (err.detail || err.message)) || '' }) });
    $('#result').hidden = true;
    state.model = null;
  }
  function showMsg(m) {
    const box = $('#msg');
    box.textContent = '';
    box.hidden = !m;
    if (!m) return;
    box.className = 'msg' + (m.info ? ' is-info' : '');
    box.appendChild(h('h2', { text: m.title }));
    if (m.text) box.appendChild(h('p', { text: m.text }));
  }
  function fromBase64(b64) {
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  function loadSample(id, scroll) {
    const s = (ER.samples || []).find(x => x.id === id);
    if (s) handleFile(s.file, Promise.resolve(fromBase64(s.b64)), scroll);
  }
  const fileBytes = f => f.arrayBuffer().then(b => new Uint8Array(b));

  // ---------------------------------------------------------------- rendering: invoice
  function addressLines(a) {
    if (!a) return [];
    const cityLine = [a.postcode, a.city].filter(Boolean).join(' ');
    return [a.line1, a.line2, a.line3, cityLine, a.subdivision, a.country ? country(a.country) : ''].filter(Boolean);
  }
  function party(title, p) {
    if (!p) return null;
    const rows = [];
    const row = (k, v, mono) => { if (v) rows.push(h('dt', { text: k }), h('dd', { class: mono ? 'mono' : null, text: v })); };
    row(T('tradingName'), p.tradingName);
    row(T('vatId'), p.vatId, true);
    row(T('taxNo'), p.taxNo, true);
    row(T('legalId'), p.legalId);
    if (p.ids && p.ids.length) row(T('partyId'), p.ids.join(', '), true);
    if (p.endpoint && p.endpoint.id) {
      const sch = p.endpoint.scheme;
      row(T('eaddr'), p.endpoint.id + (sch ? ` (${C.EAS[sch] ? C.pick(C.EAS[sch], state.lang) : sch})` : ''));
    }
    if (p.contact) {
      row(T('contact'), p.contact.name);
      row(T('phone'), p.contact.phone);
      row(T('email'), p.contact.email);
    }
    return h('section', { class: 'party' },
      h('h3', { text: title }),
      h('p', { class: 'name', text: p.name || '?' }),
      addressLines(p.address).map(l => h('p', { text: l })),
      p.info ? h('p', { class: 'dim', text: p.info }) : null,
      rows.length ? h('dl', null, rows) : null);
  }
  function metaItem(k, v, mono) { return v ? h('div', null, h('dt', { text: k }), h('dd', { class: mono ? 'mono' : null, text: v })) : null; }
  function acLabel(a) {
    const kind = a.charge ? T('charge') : T('allowance');
    const why = a.reason || a.reasonCode;
    const pct = ok(a.percent) ? ` ${numFmt(a.percent, 2)} %` + (ok(a.base) ? ` × ${money(a.base)}` : '') : '';
    return kind + (why ? `: ${why}` : '') + pct;
  }
  function skontoText(line) {
    const m = /^#SKONTO#TAGE=(\d+)#PROZENT=([\d.]+)#(?:BASISBETRAG=(-?[\d.]+)#)?$/.exec(line.trim());
    if (!m) return line;
    return T('skonto', { p: numFmt(+m[2], 2), d: m[1] }) + (m[3] ? T('skontoBase', { b: money(+m[3]) }) : '');
  }

  function renderSheet() {
    const m = state.model;
    const tot = m.totals || {};
    const sheet = $('#sheet');
    sheet.textContent = '';
    const type = C.TYPE[m.typeCode] ? C.pick(C.TYPE[m.typeCode], state.lang) : (m.docKind === 'CreditNote' ? C.pick(C.TYPE['381'], state.lang) : '');
    const prof = state.result.profile;

    // head
    sheet.appendChild(h('div', { class: 'doc-head' },
      h('div', null,
        h('p', { class: 'doc-type', text: [type, m.typeCode ? `(${m.typeCode})` : ''].filter(Boolean).join(' ') }),
        h('h2', { text: `${T('invoiceNo')} ${m.number || '?'}` })),
      ok(tot.duePayable) || tot.duePayable != null ? h('div', { class: 'doc-due' },
        h('span', { class: 'lbl', text: T('t_duePayable') }), h('span', { class: 'val', text: money(tot.duePayable) })) : null));

    const lw = ER.rules.leitweg(m.buyerReference);
    sheet.appendChild(h('dl', { class: 'meta' },
      metaItem(T('issueDate'), date(m.issueDate)),
      metaItem(T('dueDate'), date(m.dueDate)),
      metaItem(T('deliveryDate'), m.delivery && date(m.delivery.date)),
      metaItem(T('period'), periodLabel(m.period)),
      metaItem(lw !== null ? T('leitweg') : T('buyerRef'), m.buyerReference, true),
      metaItem(T('orderRef'), m.orderRef, true),
      metaItem(T('sellerOrderRef'), m.sellerOrderRef, true),
      metaItem(T('contractRef'), m.contractRef, true),
      metaItem(T('projectRef'), m.projectRef, true),
      metaItem(T('preceding'), (m.preceding || []).map(p => p.id + (p.date ? ` (${date(p.date)})` : '')).join(', ')),
      metaItem(T('currency'), m.currency),
      metaItem(T('spec'), prof.label)));

    // parties
    const del = m.delivery && (m.delivery.name || m.delivery.address) ? { name: m.delivery.name, address: m.delivery.address } : null;
    sheet.appendChild(h('div', { class: 'parties' },
      party(T('seller'), m.seller), party(T('buyer'), m.buyer),
      del ? party(T('deliverTo'), del) : null,
      party(T('payee'), m.payee), party(T('taxRep'), m.taxRep)));

    // lines
    if (m.lines.length) {
      sheet.appendChild(h('h3', { text: T('lines') }));
      const rows = [];
      for (const l of m.lines) {
        const extra = [l.sellerId && `${T('itemNo')} ${l.sellerId}`, l.buyerId, l.period && periodLabel(l.period), l.note].filter(Boolean).join(' · ');
        const per = ok(l.baseQty) && l.baseQty !== 1 ? ' ' + T('per', { n: numFmt(l.baseQty) }) : '';
        rows.push(h('tr', null,
          h('td', { 'data-label': T('pos'), class: 'mono', text: l.id }),
          h('td', null, h('div', { class: 'item-name', text: l.name || '?' }), l.description ? h('div', { class: 'item-desc', text: l.description }) : null, extra ? h('div', { class: 'item-extra', text: extra }) : null),
          h('td', { 'data-label': T('qty'), class: 'num', text: `${numFmt(l.quantity)} ${unitName(l.unitCode)}`.trim() }),
          h('td', { 'data-label': T('price'), class: 'num', text: money(l.netPrice, 4) + per }),
          h('td', { 'data-label': T('vat'), class: 'num cat', text: [l.category, rateFmt(l.rate)].filter(Boolean).join(' ') }),
          h('td', { 'data-label': T('amount'), class: 'num', text: money(l.net) })));
        for (const a of l.allowances || []) {
          rows.push(h('tr', { class: 'sub' }, h('td'), h('td', { colspan: 4, text: acLabel(a) }), h('td', { class: 'num', text: (a.charge ? '+' : '−') + money(a.amount) })));
        }
      }
      sheet.appendChild(h('table', { class: 't stack' },
        h('thead', null, h('tr', null, h('th', { text: T('pos') }), h('th', { text: T('item') }), h('th', { class: 'num', text: T('qty') }),
          h('th', { class: 'num', text: T('price') }), h('th', { class: 'num', text: T('vat') }), h('th', { class: 'num', text: T('amount') }))),
        h('tbody', null, rows)));
    }

    // document-level allowances and charges
    if (m.allowances.length) {
      sheet.appendChild(h('h3', { text: T('docAC') }));
      sheet.appendChild(h('table', { class: 't' }, h('tbody', null, m.allowances.map(a => h('tr', null,
        h('td', { text: acLabel(a) }),
        h('td', { class: 'cat', text: [a.category, rateFmt(a.rate)].filter(Boolean).join(' ') }),
        h('td', { class: 'num', text: (a.charge ? '+' : '−') + money(a.amount) }))))));
    }

    // VAT breakdown
    if (m.vat.length) {
      sheet.appendChild(h('h3', { text: T('vatHead') }));
      sheet.appendChild(h('table', { class: 't stack' },
        h('thead', null, h('tr', null, h('th', { text: T('cat') }), h('th', { class: 'num', text: T('rate') }), h('th', { class: 'num', text: T('base') }), h('th', { class: 'num', text: T('vatAmt') }))),
        h('tbody', null, m.vat.map(v => {
          const reason = [v.reason, v.reasonCode && (C.VATEX[v.reasonCode] ? `${v.reasonCode} (${C.pick(C.VATEX[v.reasonCode], state.lang)})` : v.reasonCode)].filter(Boolean).join(' · ');
          return h('tr', null,
            h('td', null, h('div', { class: 'cat', text: catLabel(v.category) }),
              C.VAT[v.category] ? h('p', { class: 'cat-note', text: C.VAT[v.category][state.lang === 'de' ? 'de' : 'en'] }) : null,
              reason ? h('p', { class: 'cat-note', text: `${T('reason')}: ${reason}` }) : null),
            h('td', { 'data-label': T('rate'), class: 'num', text: rateFmt(v.rate) }),
            h('td', { 'data-label': T('base'), class: 'num', text: money(v.base) }),
            h('td', { 'data-label': T('vatAmt'), class: 'num', text: money(v.amount) }));
        }))));
    }

    // totals
    const trow = (k, v, cls) => (v == null ? null : h('div', { class: cls || null }, h('span', { text: T(k) }), h('span', { class: 'num', text: money(v) })));
    sheet.appendChild(h('div', { class: 'totals' },
      trow('t_lineTotal', tot.lineTotal),
      ok(tot.allowanceTotal) && tot.allowanceTotal !== 0 ? trow('t_allowanceTotal', -tot.allowanceTotal) : null,
      ok(tot.chargeTotal) && tot.chargeTotal !== 0 ? trow('t_chargeTotal', tot.chargeTotal) : null,
      trow('t_taxBasis', tot.taxBasis),
      trow('t_taxTotal', tot.taxTotal),
      ok(tot.taxTotalAccounting) ? h('div', null, h('span', { text: T('vatAccounting', { cur: tot.taxTotalAccountingCurrency }) }), h('span', { class: 'num', text: numFmt(tot.taxTotalAccounting, 2) + ' ' + tot.taxTotalAccountingCurrency })) : null,
      trow('t_grandTotal', tot.grandTotal, 'grand'),
      ok(tot.prepaid) && tot.prepaid !== 0 ? trow('t_prepaid', -tot.prepaid) : null,
      ok(tot.rounding) && tot.rounding !== 0 ? trow('t_rounding', tot.rounding) : null,
      trow('t_duePayable', tot.duePayable, 'grand due')));

    // payment
    const pay = [];
    for (const pm of m.paymentMeans) {
      const name = C.PAYMENT[pm.code] ? C.pick(C.PAYMENT[pm.code], state.lang) : pm.text || '';
      pay.push(metaItem(T('method'), [name, pm.code ? `(${pm.code})` : ''].filter(Boolean).join(' ')));
      if (pm.text && C.PAYMENT[pm.code]) pay.push(metaItem('', pm.text));
      pay.push(metaItem(T('iban'), pm.iban && ibanFmt(pm.iban), true));
      pay.push(metaItem(T('bic'), pm.bic, true));
      pay.push(metaItem(T('holder'), pm.accountName));
      pay.push(metaItem(T('card'), pm.card && `**** ${String(pm.card).slice(-4)}` + (pm.cardHolder ? `, ${pm.cardHolder}` : ''), true));
      pay.push(metaItem(T('debited'), pm.debitedIban && ibanFmt(pm.debitedIban), true));
    }
    pay.push(metaItem(T('reference'), m.paymentReference, true));
    pay.push(metaItem(T('mandate'), m.mandateId, true));
    pay.push(metaItem(T('creditor'), m.creditorId, true));
    const terms = String(m.paymentTerms || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(skontoText).join('\n');
    if (pay.some(Boolean) || terms) {
      sheet.appendChild(h('h3', { text: T('payment') }));
      if (pay.some(Boolean)) sheet.appendChild(h('dl', { class: 'kv' }, pay));
      if (terms) sheet.appendChild(h('p', { class: 'terms' }, h('span', { class: 'dim', text: T('terms') + ': ' }), terms));
    }

    // notes
    if (m.notes.length) {
      sheet.appendChild(h('h3', { text: T('notes') }));
      sheet.appendChild(h('div', { class: 'notes' }, m.notes.map(n => h('p', null,
        n.subject ? h('span', { class: 'subj', text: C.NOTE[n.subject] ? C.pick(C.NOTE[n.subject], state.lang) : n.subject }) : null, n.text))));
    }
    sheet.appendChild(h('p', { class: 'print-note', text: T('printNote', { file: state.file.name }) }));
  }
  function periodLabel(p) {
    if (!p || !(p.start || p.end)) return '';
    const a = date(p.start), b = date(p.end);
    return a && b ? `${a} ${state.lang === 'de' ? 'bis' : 'to'} ${b}` : a || b;
  }

  // ---------------------------------------------------------------- rendering: findings + bar
  function plural(key, n) { return T(n === 1 ? key + '1' : key, { n }); }
  function renderFindings() {
    const r = state.result;
    const box = $('#findings');
    box.textContent = '';
    box.appendChild(h('h2', { id: 'checkHead', text: T('check') }));
    if (!r.errors && !r.warnings) box.appendChild(h('p', { class: 'ok-line', text: T('none') }));
    box.appendChild(h('ul', null, r.findings.map(f => {
      const tx = f[state.lang] || f.en;
      return h('li', { class: 'f' },
        h('div', { class: 'f__head' },
          h('span', { class: `sev sev--${f.sev}`, text: T('s_' + f.sev) }),
          h('span', { class: 'f__id', text: f.id }),
          f.official ? null : h('span', { class: 'tag-extra', text: T('extra') })),
        h('p', { text: tx.msg }),
        tx.fix ? h('p', { class: 'f__fix' }, h('b', { text: T('fix') }), ' ', tx.fix) : null);
    })));
    if (r.errors) box.appendChild(h('p', { class: 'receiver', text: T('receiver') }));
    box.appendChild(h('p', { class: 'honest' }, T('honest1'), h('a', { href: 'https://github.com/itplr-kosit/validator', rel: 'noopener', text: T('honestLink') }), T('honest2')));
  }
  function renderBar() {
    const m = state.model, r = state.result, f = state.file;
    $('#fileName').textContent = f.name;
    const chips = $('#chips');
    chips.textContent = '';
    chips.appendChild(h('span', { class: r.profile.key === 'missing' || r.profile.key === 'unknown' || !r.profile.einvoice ? 'chip chip--err' : 'chip', text: r.profile.key === 'missing' ? '?' : r.profile.label }));
    chips.appendChild(h('span', { class: 'chip chip--line', text: m.syntax === 'CII' ? 'UN/CEFACT CII' : `UBL 2.1 ${m.docKind}` }));
    if (f.source.kind === 'pdf') chips.appendChild(h('span', { class: 'chip chip--line', text: T('fromPdf') + (f.source.attachment ? ', ' + T('attachment', { name: f.source.attachment }) : '') }));
    const v = $('#verdict');
    v.textContent = '';
    v.className = 'verdict ' + (r.errors ? 'bad' : 'ok');
    v.appendChild(document.createTextNode(r.errors ? plural('verdict_err', r.errors) : T('verdict_ok')));
    const more = [r.warnings ? plural('count_warn', r.warnings) : '', r.infos ? plural('count_info', r.infos) : ''].filter(Boolean).join(', ');
    if (more) v.appendChild(h('span', { class: 'dim', text: ' · ' + more }));
  }
  function renderResult() {
    renderBar();
    renderSheet();
    renderFindings();
    $('#xmlPre').textContent = state.xml;
  }

  // ---------------------------------------------------------------- events
  function init() {
    setLang(detectLang(), false);
    const input = $('#file');
    $('#chooseBtn').addEventListener('click', () => input.click());
    $('#anotherBtn').addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      if (f) handleFile(f.name, fileBytes(f));
      input.value = '';
    });
    for (const b of document.querySelectorAll('[data-sample]')) b.addEventListener('click', () => loadSample(b.getAttribute('data-sample')));
    for (const b of document.querySelectorAll('[data-lang]')) b.addEventListener('click', () => setLang(b.getAttribute('data-lang'), true));
    $('#printBtn').addEventListener('click', () => window.print());

    const drop = $('#drop');
    let depth = 0;
    const hasFiles = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    document.addEventListener('dragenter', e => { if (!hasFiles(e)) return; depth++; drop.classList.add('is-over'); });
    document.addEventListener('dragleave', e => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) drop.classList.remove('is-over'); });
    document.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
    document.addEventListener('drop', e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      drop.classList.remove('is-over');
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleFile(f.name, fileBytes(f));
    });

    const sample = new URLSearchParams(location.search).get('sample');
    if (sample) loadSample(sample, false); // linked sample: keep the page top in view
  }

  init();
})();
