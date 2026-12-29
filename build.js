// Run npm run build with Node 24. The result also works from file://.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const read = name => fs.readFileSync(path.join(__dirname,name),'utf8').replace(/\r\n/g,'\n');
const code = ['tax','fast','import','vault','fast-page','review-page','foreign-page','form16','india-docs','equity-docs','prefill','match','file-reader','statement-guide','folder','delivery','evidence-review','fast-clues','fast-broker','fast-itr','fast-exchange','fast-government','fast-compare','fast-review','fast-checks','reference-files','tax-connect','connect','documents','model','guide','app'].map(file=>read(file+'.js')).join('\n;\n');
new Function(code);
const readers=read('vendor/readers.js');
const libHash=createHash('sha256').update(readers).digest('base64');
const hash=createHash('sha256').update(code).digest('base64');
if (/<\/script/i.test(code+readers)) throw Error('Unexpected closing script tag');
fs.writeFileSync(path.join(__dirname,'ITRSnap.html'),`<!doctype html>
<html lang="en-IN">
<!-- ${read('LICENSE')} -->
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}' 'sha256-${libHash}'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>ITRSnap · Indian tax workspace</title>
<style>${read('style.css')+'\n'+read('guide.css')+'\n'+read('documents.css')+'\n'+read('fast.css')+'\n'+read('fast-review.css')}</style>
</head>
<body>
<aside id="nav"></aside>
<div class="workspace"><header id="tools"></header><main id="main"></main></div>
<dialog id="dialog" aria-labelledby="dialogHeading"></dialog>
<div id="toast" role="status"></div>
<noscript>Enable JavaScript in your browser to use this local workbook.</noscript>
<script>${readers}</script>\n<script>${code}</script>
</body></html>`);
