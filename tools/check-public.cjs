// Run after staging and building. Inspect only the Git index and named HTML
// release. Never print the contents of a suspected private file or credential.
'use strict';
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:8*1024*1024});
const paths=git('ls-files','--stage','-z').split('\0').filter(Boolean);
if(!paths.length)throw Error('No staged or tracked files to check.');
const safe=/^(?:browser-helper\/(?:manifest\.json|controls\.js|route\.js|bridge\.js|worker\.js|panel\.(?:js|css|html))|LICENSE|(?:README|CONTRIBUTING|SECURITY|RESEARCH|PRIVACY|CODE_SIGNING)\.md|\.git(?:ignore|attributes)|ITRSnap\.cmd|(?:portal\/)?package(?:-lock)?\.json|[a-z0-9-]+\.(?:css|js)|portal\/[a-z0-9-]+\.cjs|tests\/[a-z0-9-]+(?:\.test\.js|\.cjs)|tools\/[\w-]+\.(?:cjs|swift|py)|tools\/windows\/(?:Build\.ps1|ITRSnap\.iss|Launcher\.cs)|vendor\/NOTICES\.txt|\.github\/(?:workflows\/(?:ci|desktop)\.yml|ISSUE_TEMPLATE\/bug_report\.yml|PULL_REQUEST_TEMPLATE\.md))$/;
const synthetic=/^(?:SYN[A-Z]{1,2}\d{4,5}[A-Z]|TESTX1234Q|OTHRX1234Q|ABCDE1234F|XYZB45678P)$/i;
function requireCheck(ok,description){
 if(!ok)throw Error('Public release check failed. '+description);
}
function inspect(text,name){
 requireCheck(!text.includes('\0')&&!text.includes('\ufffd'),'Non-text content in '+name);
 const rules=[
   ['user directory',/(?:\/(?:Users|home)\/[^/\s]+\/|[a-z]:[\\/]+Users[\\/]+[^\\/]+[\\/])/i],
   ['private key',/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/],
   ['token',/\b(?:gh[pousr]_[\w-]{20,}|github_pat_[\w-]{40,}|AKIA[A-Z0-9]{16}|sk-(?:proj-)?[A-Za-z0-9_-]{24,}|xox[baprs]-[\w-]{20,})/],
   ['embedded credentials',/https?:\/\/[^\s/:]+:[^\s/@]+@/i],
   ['email address',/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i],
   ['possible personal number',/\b[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}\b/]
 ];
 for(const [kind,pattern] of rules)requireCheck(!pattern.test(text),kind+' in '+name);
 for(const [id] of text.matchAll(/\b(?:[A-Z]{5}\d{4}|[A-Z]{4}\d{5})[A-Z]\b/ig)){
   requireCheck((name.startsWith('tests/')||name==='tools/check-public.cjs')&&synthetic.test(id),'Unrecognised taxpayer identifier in '+name);
 }
}
for(const item of paths){
 const m=/^100644 ([0-9a-f]+) 0\t(.+)$/.exec(item);
 requireCheck(m&&safe.test(m[2]),'Unexpected path, file type or mode in index.');
 const text=git('cat-file','blob',m[1]);
 requireCheck(text.length<=250000,'Unexpectedly large source in '+m[2]);
 inspect(text,m[2]);
}
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const html=read('ITRSnap.html');
const vendor=read('vendor/readers.js');
requireCheck(html.includes(read('LICENSE'))&&html.includes(read('vendor/NOTICES.txt')),'License text missing.');
const blocks=[...html.matchAll(/<script>([^]*?)<\/script>/g)].map(m=>m[1]);
requireCheck(blocks.length===2&&blocks[0]===vendor,'Unexpected scripts or different reader bundle.');
requireCheck(html.includes("connect-src 'none'")&&!/<script\s[^>]*src\s*=/i.test(html),'Unexpected network or external script settings.');
for(const block of blocks){
 const hash=createHash('sha256').update(block).digest('base64');
 requireCheck(html.includes("'sha256-"+hash+"'"),'Incorrect inline script hash.');
}
// The minified third-party reader has encoded font data. Check the
// first-party portion separately and compare the reader byte-for-byte above.
inspect(html.replace(vendor,''),'ITRSnap.html');
console.log('Checked '+paths.length+' indexed source files and the browser build. Manual review is still required.');
