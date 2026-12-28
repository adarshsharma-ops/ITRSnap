'use strict';
// One visible, bounded action per tick, inside the provider the user opened.
// The local bridge only accepts these report names. No arbitrary selectors or URLs.
// Keep the year in the queue and download identity, but pass the base name
// to the report adapter. All year-specific commands are explicit.
const returnKeys=Object.freeze([2025,2024,2023,2022,2021].map(y=>'filed-'+y));
const exchangeKeys=Object.freeze([2025,2024,2023,2022].map(y=>'exchange-'+y));
const kinds={
 tax:['ais','26as','prefill','filed',...returnKeys,...exchangeKeys],
 groww:['stocks','funds','fno','dividend'],
 shareworks:['activity','holdings']
};
const hub={tax:/^Dashboard$/i,groww:/^Reports\s*(?:&|and)\s*statements$/i,shareworks:/^Activity$/i};
function newSequence(){
 const visited=new Map();
 let current=null;
 async function step(context,provider,kind,h){
   if(!Object.hasOwn(kinds,provider)||!kinds[provider].includes(kind))return 'unavailable';
   const task=kind.split('-')[0];
   const pages=context.pages();
   const p=pages.at(-1);
   if(!p||!h.trusted(p.url()))return 'waiting';
   const stopped=await h.gate(p);
   if(stopped)return stopped==='manual'?'consent':stopped;
   if(current?.kind!==kind){
     if(visited.has(kind))return visited.get(kind).issued?'requested':'manual';
     const previous=current;
     current={kind,task,progress:{},issued:false,count:0};
     if(returnKeys.includes(kind))current.progress.preferJson=true;
     visited.set(kind,current);
     // Return from a report popup only when this action opened it and its
     // requested file has been collected. Leave all unrelated tabs alone.
     if(previous?.collected&&previous.task!==task&&previous.screen===p&&previous.location===p.url()){
       const parent=await p.opener();
       if(previous.startPage!==p&&previous.startPage===parent&&pages.at(-2)===parent&&
          parent&&!parent.isClosed()&&h.trusted(parent.url())&&!await h.gate(parent)){
         await p.close();
         return 'progress';
       }
       const back=p.locator('a[href],button,[role=tab],[role=link],[role=menuitem]').filter({visible:true,hasText:hub[provider]});
       if(await back.count()===1&&await h.clickVisible(p,back))return 'progress';
     }
   }
   if(current.issued)return 'requested';
   if(current.count>=30)return 'manual';
   if(!current.startPage)current.startPage=p;
   const advance=provider==='tax'?(
     task==='filed'?require('./filed.cjs').filedStep:
     task==='exchange'?require('./exchange.cjs').exchangeStep:require('./tax-reports.cjs').taxStep):
    provider==='groww'?require('./groww.cjs').growwStep:require('./shareworks.cjs').shareworksStep;
   current.count++;
   current.screen=p;
   const result=await advance(p,task,h,current.progress);
   if(result==='requested'){
     current.issued=true;
     current.location=p.url();
     current.time=Date.now();
   }
   if(result==='consent'||result==='signin')current.count--;
   return result;
 }
 function record(page){return current?.screen===page?current:null}
 function receive(job){
   if(job&&job.issued&&!job.collected&&Date.now()-job.time<=120000){
     job.collected=true;return job.kind;
   }
   return '';
 }
 return {step,record,receive};
}
module.exports={newSequence,kinds,returnKeys,exchangeKeys};
