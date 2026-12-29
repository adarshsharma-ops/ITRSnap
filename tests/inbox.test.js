'use strict';
// Everything, including the simulated Downloads root, lives under a fresh
// temporary directory. No browser, network, or user documents.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createInbox}=require('../portal/inbox.cjs');

async function setup(t,mode='direct',plan='all'){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'itrsnap-inbox-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const command=createInbox(root);
 const {code}=await command('inbox:start:'+mode+':'+plan);
 assert.match(code,/^[0-9a-f]{16}$/);
 const folder=path.join(root,'ITRSnap-'+code);
 const file=name=>path.join(folder,name);
 return {root,folder,file,code,command,
  write:(name,bytes=name)=>fs.writeFile(file(name),bytes),
  poll:()=>command('inbox:poll:'+code),
  ack:receipt=>command('inbox:ack:'+code+':'+receipt),
  stop:()=>command('inbox:stop:'+code)};
}
test('one private folder and one session, no caller-selected paths or URLs',async t=>{
 const x=await setup(t);
 if(process.platform!=='win32')assert.equal((await fs.stat(x.folder)).mode&0o777,0o700);
 assert.deepEqual(await x.command('inbox:start:custom:all'),{error:'active'});
 for(const command of [undefined,42,'inbox:start:direct:other','inbox:start:custom:all:..',
   'inbox:start:https://example.com:all','inbox:poll:'+x.code+'/../other',
   'inbox:ack:'+x.code+':../itr-2026.json','inbox:stop:'+x.code+'\n','inbox:close:extra']){
  assert.deepEqual(await x.command(command),{error:'unavailable'});
 }
 const wrong=x.code.replace(/^./,c=>c==='0'?'1':'0');
 for(const op of ['poll','stop'])assert.deepEqual(await x.command('inbox:'+op+':'+wrong),{error:'closed'});
 assert.deepEqual(await x.poll(),{});
 assert.deepEqual(await fs.readdir(x.root),['ITRSnap-'+x.code]);
 assert.deepEqual(await x.stop(),{ok:true});
 assert.deepEqual(await fs.readdir(x.root),[]);
 assert.deepEqual(await x.poll(),{error:'closed'});
 assert.deepEqual(await x.command('inbox:close'),{ok:true});
});
test('direct pickup waits for stability, retries a receipt, and leaves every download in place',async t=>{
 const x=await setup(t),name='itr-2026.json';
 await x.write(name,'');
 assert.deepEqual(await x.poll(),{});
 await x.write(name,'one');
 assert.deepEqual(await x.poll(),{});
 await x.write(name,'two parts');
 assert.deepEqual(await x.poll(),{});
 const first=await x.poll();
 assert.deepEqual(first.file,{name,report:'filed-2025',base64:Buffer.from('two parts').toString('base64')});
 assert.match(first.receipt,/^[a-f0-9]{32}$/);
 await x.write('itr-2026.pdf');
 await x.write('fai-2022.pdf');
 const wrong=first.receipt.replace(/^./,c=>c==='0'?'1':'0');
 assert.deepEqual(await x.ack(wrong),{error:'receipt'});
 assert.deepEqual(await x.poll(),first);
 assert.deepEqual(await x.ack(first.receipt),{ok:true});
 assert.deepEqual(await x.ack(first.receipt),{error:'receipt'});
 assert.deepEqual(await x.poll(),{});
 const second=await x.poll();
 assert.equal(second.file.report,'exchange-2022');
 assert.deepEqual(await x.ack(first.receipt),{error:'receipt'});
 assert.deepEqual(await x.ack(second.receipt),{ok:true});
 assert.deepEqual(await x.poll(),{});
 assert.deepEqual(await x.stop(),{ok:true});
 assert.deepEqual((await fs.readdir(x.folder)).sort(),['fai-2022.pdf','itr-2026.json','itr-2026.pdf']);
});
test('custom pickup maps the full plan, removes only acknowledged staging files, and cleans an empty folder',async t=>{
 const x=await setup(t,'custom');
 const expected=new Map();
 for(let ay=2022;ay<=2026;ay++)expected.set('itr-'+ay+(ay%2?'.json':'.pdf'),'filed-'+(ay-1));
 for(let fy=2022;fy<=2025;fy++)expected.set('fai-'+fy+'.pdf','exchange-'+fy);
 for(const name of expected.keys())await x.write(name);
 assert.deepEqual(await x.poll(),{});
 while(expected.size){
  const {file,receipt}=await x.poll();
  assert.ok(expected.has(file.name));
  assert.equal(file.report,expected.get(file.name));
  assert.equal(Buffer.from(file.base64,'base64').toString(),file.name);
  assert.equal(await fs.readFile(x.file(file.name),'utf8'),file.name);
  assert.deepEqual(await x.ack(receipt),{ok:true});
  expected.delete(file.name);
  assert.deepEqual((await fs.readdir(x.folder)).sort(),[...expected.keys()].sort());
 }
 assert.deepEqual(await x.poll(),{});
 assert.deepEqual(await x.command('inbox:close'),{ok:true});
 assert.deepEqual(await fs.readdir(x.root),[]);
});
test('reports plan ignores returns, unrelated files, hidden names, partials and other directories',async t=>{
 const x=await setup(t,'custom','reports');
 await fs.writeFile(path.join(x.root,'fai-2024.pdf'),'unrelated');
 await fs.mkdir(x.file('subfolder'));
 await x.write('subfolder/fai-2024.pdf');
 for(const name of ['itr-2025.json','itr-2026.pdf','fai-2021.pdf','fai-2026.pdf','fai-2022.json',
   'fai-2025.pdf.crdownload','fai-2025.pdf.part','.fai-2025.pdf','fai-2024 (1).pdf','FAI-2023.PDF']){
  await x.write(name);
 }
 assert.deepEqual(await x.poll(),{});
 assert.deepEqual(await x.poll(),{});
 await x.write('fai-2025.pdf');
 assert.deepEqual(await x.poll(),{});
 assert.equal((await x.poll()).file.report,'exchange-2025');
 assert.deepEqual(await x.command('inbox:close'),{ok:true});
 assert.equal(await fs.readFile(x.file('fai-2025.pdf'),'utf8'),'fai-2025.pdf');
 assert.equal(await fs.readFile(path.join(x.root,'fai-2024.pdf'),'utf8'),'unrelated');
});
test('allowlisted names must still refer to a regular, single-link file no larger than 20 MiB',async t=>{
 for(const kind of ['directory','hardlink','symlink','oversize']){
  if(kind==='symlink'&&process.platform==='win32')continue;
  const x=await setup(t,'custom'),file=x.file('itr-2022.pdf');
  const other=path.join(x.root,'other');
  await fs.writeFile(other,'test');
  if(kind==='directory')await fs.mkdir(file);
  if(kind==='hardlink')await fs.link(other,file);
  if(kind==='symlink')await fs.symlink(other,file);
  if(kind==='oversize'){await fs.writeFile(file,'');await fs.truncate(file,20*1024*1024+1)}
  assert.deepEqual(await x.poll(),{error:'unsafe'},kind);
  assert.deepEqual(await x.poll(),{error:'unsafe'},kind);
  await x.stop();
  assert.ok(await fs.lstat(file));
  assert.equal(await fs.readFile(other,'utf8'),'test');
 }
});
test('acknowledgment cannot remove a changed, replaced, or newly linked file',async t=>{
 for(const kind of ['edit','replace','link']){
  const x=await setup(t,'custom'),name='itr-2023.pdf';
  await x.write(name,'data');
  await x.poll();
  const {receipt}=await x.poll();
  if(kind==='edit')await x.write(name,'edit');
  if(kind==='replace'){
   await fs.rename(x.file(name),x.file('original'));
   await x.write(name,'data');
  }
  if(kind==='link')await fs.link(x.file(name),x.file('other'));
  assert.deepEqual(await x.ack(receipt),{error:'unsafe'},kind);
  assert.deepEqual(await x.poll(),{error:'unsafe'},kind);
  await x.stop();
  assert.equal(await fs.readFile(x.file(name),'utf8'),kind==='edit'?'edit':'data');
 }
});
test('replacing the session folder blocks read, removal and cleanup of the replacement',async t=>{
 const x=await setup(t,'custom'),name='fai-2025.pdf';
 await x.write(name);
 await x.poll();
 const {receipt}=await x.poll();
 const moved=path.join(x.root,'moved');
 await fs.rename(x.folder,moved);
 await fs.symlink(moved,x.folder,process.platform==='win32'?'junction':'dir');
 assert.deepEqual(await x.poll(),{error:'unsafe'});
 assert.deepEqual(await x.ack(receipt),{error:'unsafe'});
 assert.equal(await fs.readFile(path.join(moved,name),'utf8'),name);
 await fs.unlink(x.folder);
 await fs.mkdir(x.folder,{mode:0o700});
 assert.deepEqual(await x.poll(),{error:'unsafe'});
 await x.stop();
 assert.deepEqual(await fs.readdir(x.folder),[]);
});
test('the ten-minute deadline includes pending acknowledgments and never removes unacknowledged files',async t=>{
 let now=1000;
 t.mock.method(Date,'now',()=>now);
 const x=await setup(t,'custom'),name='fai-2024.pdf';
 await x.write(name);
 await x.poll();
 now+=599999;
 const {receipt}=await x.poll();
 now++;
 assert.deepEqual(await x.ack(receipt),{error:'expired'});
 assert.deepEqual(await x.poll(),{error:'closed'});
 assert.equal(await fs.readFile(x.file(name),'utf8'),name);
 const next=await x.command('inbox:start:direct:reports');
 assert.notEqual(next.code,x.code);
 assert.deepEqual(await x.poll(),{error:'closed'});
 now+=600000;
 assert.deepEqual(await x.command('inbox:poll:'+next.code),{error:'expired'});
 assert.deepEqual(await fs.readdir(x.root),['ITRSnap-'+x.code]);
});
test('overlapping starts and window close cannot leave a second inbox open',async t=>{
 const x=await setup(t);
 await x.stop();
 const [first,second,closed]=await Promise.all([
  x.command('inbox:start:direct:reports'),x.command('inbox:start:custom:all'),x.command('inbox:close')
 ]);
 assert.match(first.code,/^[0-9a-f]{16}$/);
 assert.deepEqual(second,{error:'active'});
 assert.deepEqual(closed,{ok:true});
 assert.deepEqual(await fs.readdir(x.root),[]);
});
