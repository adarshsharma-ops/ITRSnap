'use strict';
// Synthetic handles only. No real directory picker, file reads or timers.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const code=require('node:fs').readFileSync(require.resolve('../folder.js'),'utf8');
function mock(){
 const items=[],read=[],imported=[],host={},inputs=[];
 const entry=(name='file.pdf',size=10)=>({kind:'file',name,size,async getFile(){
  read.push(this.name);return {name:this.name,size:this.size,lastModified:123}
 }});
 let tick=null,expire=null,click;
 const ctx={
  window:{addEventListener(){},async showDirectoryPicker(options){
    assert.equal(options.mode,'read');return {async *values(){yield* items}}
  }},
  document:{querySelectorAll:()=>inputs,addEventListener(k,f){if(k==='click')click=f}},
  TaxMatch:{hash:async x=>Buffer.from(x).toString('hex')},
  page:'documents',modal:{open:false},intake:{session:1,rejected:[],portal:{}},
  d:{inbox:{files:[]}},el:id=>id==='taxFolderControls'?host:null,esc:String,
  setInterval(fn,ms){assert.equal(ms,2000);return tick=fn},
  clearInterval(){tick=null},setTimeout(fn,ms){assert.equal(ms,600000);return expire=fn},
  clearTimeout(){expire=null},
  async ingest([f]){imported.push(f.name)}
 };
 vm.runInNewContext(code+'\nsetupFolder()',ctx);
 return {ctx,read,items,imported,entry,inputs,host,tick:()=>tick?.(),expire:()=>expire?.(),watching:()=>!!tick,
   action:folderWatch=>click({target:{closest:()=>({dataset:{folderWatch}})}})};
}
test('hidden without picker support, opt in only, rejects nonempty folders without reading metadata',async()=>{
 const x=mock();assert.equal(x.watching(),false);x.items.push(x.entry());await x.action('start');
 assert.equal(x.watching(),false);assert.match(x.host.innerHTML,/empty folder/);assert.deepEqual(x.read,[]);
 delete x.ctx.window.showDirectoryPicker;assert.equal(x.ctx.folderPanel(),'');
});
test('changed or partial downloads wait, distinct names remain separate, imported files never repeat',async()=>{
 const x=mock();await x.action('start');
 const a=x.entry('a.csv');x.items.push(a,x.entry('b.csv'),x.entry('p.zip.crdownload'),{kind:'directory',name:'folder.pdf'});
 await x.tick();assert.deepEqual(x.imported,[]);a.size++;
 await x.tick();assert.deepEqual(x.imported,['b.csv']);
 await x.tick();await x.tick();assert.deepEqual(x.imported,['b.csv','a.csv']);
 // Recheck metadata on each scan to detect replacements. Only two files reached ingest.
  assert.deepEqual(x.read,['a.csv','b.csv','a.csv','b.csv','a.csv','b.csv','a.csv','b.csv']);assert.doesNotMatch(x.ctx.folderPanel(),/a\.csv/);
 await x.action('stop');assert.equal(x.watching(),false);assert.match(x.host.innerHTML,/stopped/);
});
test('explicit folder check detects a complete replacement and skips unchanged downloads',async()=>{
 const x=mock();await x.action('start');await x.action('check');
 assert.match(x.ctx.folderPanel(),/No new files found/);
 const file=x.entry('itr.json');x.items.push(file);
 await x.action('check');assert.match(x.ctx.folderPanel(),/New file found/);
 await x.tick();assert.deepEqual(x.imported,['itr.json']);
 await x.action('check');assert.deepEqual(x.imported,['itr.json']);
 file.size++;await x.action('check');assert.deepEqual(x.imported,['itr.json']);
 await x.tick();await x.tick();
 assert.deepEqual(x.imported,['itr.json','itr.json']);
 await x.action('stop');await x.action('check');
 assert.equal(x.watching(),false);assert.equal(x.imported.length,2);
});
test('entry and portal guards prevent access while busy or during changes',async()=>{
 for(const guard of [x=>x.ctx.intake.busy=true,x=>x.ctx.intake.connecting=true,x=>x.ctx.modal.open=true,
   x=>x.inputs.push({value:'in progress'}),x=>x.ctx.intake.portal.active=true,x=>x.ctx.intake.session++,x=>x.ctx.page='guide']){
  const x=mock();await x.action('start');x.items.push(x.entry());guard(x);
  await x.tick();await x.tick();assert.deepEqual(x.read,[]);assert.deepEqual(x.imported,[]);
 }
});
test('timeouts, rejected statements, large files and capacity stop further reads',async()=>{
 for(const mode of ['expire','reject','size','limit']){
  const x=mock();await x.action('start');x.items.push(x.entry('file.txt',mode==='size'?21*1024*1024:12));
  if(mode==='expire')x.expire();
  if(mode==='limit')x.ctx.d.inbox.files.length=32;
  if(mode==='reject')x.ctx.ingest=async()=>x.ctx.intake.rejected.push({});
  await x.tick();await x.tick();await x.tick();assert.equal(x.watching(),false,mode);assert.deepEqual(x.imported,[]);
  assert.equal(x.ctx.intake.rejected.length,mode==='reject'?1:0);
 }
});
test('no folder collection if browser handoff is blocked or a late download arrives',async()=>{
 for(const reason of ['pending','arriving','late','failed']){
   const x=mock(),p=x.ctx.intake.portal;
   Object.assign(x.ctx,{helper:()=>true,evidenceOnly:()=>false});
   Object.assign(p,{active:true,denied:true});x.ctx.intake.source='tax';
   if(['pending','arriving'].includes(reason))p[reason]=1;
   let opens=0;
   x.ctx.openTaxBrowser=async()=>{opens++;if(reason==='late')p.pending=1;return reason!=='failed'};
   await x.action('signin');
   assert.equal(opens,['late','failed'].includes(reason)?1:0);
   assert.equal(x.watching(),false);assert.deepEqual(x.read,[]);
 }
});
test('older returns use the reference capacity and pause on locked reference documents',async()=>{
 for(const mode of ['full','locked','error']){
   const x=mock();
   Object.assign(x.ctx,{evidenceOnly:()=>true,remainingDownloads:()=>['filed']});
   Object.assign(x.ctx.intake,{source:'tax',evidence:[]});
   x.ctx.ingest=async()=>x.ctx.intake.evidence.push({[mode]:true});
   if(mode==='full')x.ctx.intake.evidence.length=32;
   else x.ctx.d.inbox.files.length=32;
   await x.action('start');x.items.push(x.entry());
   await x.tick();await x.tick();
   assert.equal(x.watching(),mode==='locked');
   assert.equal(x.ctx.intake.evidence.length,mode==='full'?32:1);
   if(mode==='full')assert.deepEqual(x.read,[]);
   else if(mode==='locked'){
     assert.match(x.host.innerHTML,/Unlock/);
     x.ctx.intake.evidence[0].locked=false;
     x.ctx.remainingDownloads=()=>[];
     await x.tick();assert.equal(x.watching(),false);
   }else assert.match(x.host.innerHTML,/Reference documents/);
 }
});
test('tax pickup stops before reading more files when the plan is met elsewhere',async()=>{
 const x=mock();x.ctx.intake.source='tax';
 Object.assign(x.ctx,{evidenceOnly:()=>false,remainingDownloads:()=>['ais']});
 await x.action('start');x.items.push(x.entry());x.ctx.remainingDownloads=()=>[];
 await x.tick();assert.equal(x.watching(),false);assert.deepEqual(x.read,[]);
 // A generic watch started with no outstanding reports can still read multiple files.
 x.items.length=0;await x.action('start');x.items.push(x.entry('a.csv'),x.entry('b.csv'));
 await x.tick();await x.tick();assert.deepEqual(x.imported,['a.csv','b.csv']);
});
test('stopping an in-progress metadata check cancels handoff',async()=>{
 const x=mock();await x.action('start');const f=x.entry();x.items.push(f);await x.tick();
 f.getFile=async()=>{x.ctx.stopFolder();return {size:10,lastModified:123}};
 await x.tick();assert.equal(x.watching(),false);assert.deepEqual(x.imported,[]);
});
