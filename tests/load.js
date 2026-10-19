// Loads the browser scripts into Node (they attach to globalThis.ER) and plugs in the test XML parser.
'use strict';
const path = require('path');
const fs = require('fs');
const PUB = path.join(__dirname, '..', 'public');
for (const f of ['xml', 'codes', 'parse', 'pdf', 'rules']) require(path.join(PUB, 'js', f + '.js'));
const ER = globalThis.ER;
ER.xmlFallbackParse = require('./mini-xml.js').parse;
const sample = name => fs.readFileSync(path.join(PUB, 'samples', name));
module.exports = { ER, sample, PUB };
