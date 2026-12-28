// Rebuild with npm ci --ignore-scripts, then npm run bundle:readers.
// Both PDF.js halves run together. No remote workers or WebAssembly are needed.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
process.chdir(path.resolve(__dirname,'..'));
fs.mkdirSync('vendor',{recursive:true});
const notice = [
  'ITRSnap bundled libraries. Minified browser builds with the worker included locally.',
  'PDF.js © Mozilla Foundation. https://github.com/mozilla/pdf.js',
  fs.readFileSync('node_modules/pdfjs-dist/LICENSE','utf8'),
  'zip.js https://github.com/gildas-lormeau/zip.js',
  fs.readFileSync('node_modules/@zip.js/zip.js/LICENSE','utf8')
].join('\n');
fs.writeFileSync('vendor/NOTICES.txt',notice);
const bundle = esbuild.buildSync({
  format:'iife',platform:'browser',bundle:true,write:false,
  minify:true,legalComments:'inline',target:'es2022',charset:'ascii',
  banner:{js:'/*\n'+notice+'\n*/'},
  define:{'import.meta.url':'"file:///vendor/readers.js"'},
  stdin:{resolveDir:process.cwd(),contents:`
    import {getDocument} from 'pdfjs-dist/build/pdf.mjs';
    import {WorkerMessageHandler} from 'pdfjs-dist/build/pdf.worker.mjs';
    import {ZipReader, Uint8ArrayReader, configure} from './node_modules/@zip.js/zip.js/index-native.js';
    configure({useWebWorkers:false, useCompressionStream:true, maxWorkers:1});
    globalThis.pdfjsWorker={WorkerMessageHandler};
    globalThis.TaxOffline=Object.freeze({getDocument,ZipReader,Uint8ArrayReader});
  `}
}).outputFiles[0].text;
if (/<\/script/i.test(bundle))throw Error('Cannot inline reader');
new Function(bundle);
fs.writeFileSync('vendor/readers.js',bundle);
