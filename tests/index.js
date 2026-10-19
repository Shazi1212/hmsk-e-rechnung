// Entry point so that `node --test tests/` works on Node 22+ (a directory resolves to this file).
// `node --test tests/*.test.js` runs the same tests file by file.
'use strict';
require('./parse.test.js');
require('./rules.test.js');
require('./pdf.test.js');
