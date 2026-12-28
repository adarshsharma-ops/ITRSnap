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
  d:{inbox:{files:[]}},el:()=>host,esc:String,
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
 assert.equal(x.read.length,5);assert.doesNotMatch(x.ctx.folderPanel(),/a\.csv/);
 await x.action('stop');assert.equal(x.watching(),false);assert.match(x.host.innerHTML,/stopped/);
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
test('stopping an in-progress metadata check cancels handoff',async()=>{
 const x=mock();await x.action('start');const f=x.entry();x.items.push(f);await x.tick();
 f.getFile=async()=>{x.ctx.stopFolder();return {size:10,lastModified:123}};
 await x.tick();assert.equal(x.watching(),false);assert.deepEqual(x.imported,[]);
});
