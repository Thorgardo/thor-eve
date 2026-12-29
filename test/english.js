'use strict';
// Zostawia w paczce tylko angielskie napisy Chromium, żeby język Windowsa nie miał wpływu na aplikację
const fs = require('fs'), path = require('path'), dir = path.join(process.argv[2], 'locales');
for (const f of fs.readdirSync(dir)) if (f !== 'en-US.pak') fs.unlinkSync(path.join(dir, f));
console.log('locales:', fs.readdirSync(dir).join(', '));
