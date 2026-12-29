'use strict';
// A single visible portal action may claim one new download. The downloads API
// has no initiating tab ID, so never select a download by timing alone.
(()=>{
 const tax=['https://eportal.incometax.gov.in','https://www.incometax.gov.in','https://incometax.gov.in'];
 const insight=['https://ais.insight.gov.in','https://compliance.insight.gov.in'];
 const valid=code=>typeof code==='string'&&/^[0-9a-f]{16}$/.test(code);
 function address(value){
   if(typeof value!=='string'||!value)return null;
   const url=new URL(value);
   const inner=url.protocol==='blob:'?new URL(url.pathname):url;
   if(inner.protocol!=='https:'||inner.username||inner.password||inner.port||url.origin!==inner.origin)return null;
   url.hash='';
   return url;
 }
 function candidate(job,item){
   if(!Number.isInteger(item.id)||item.id<0||item.byExtensionId||item.incognito||
      item.state!=='in_progress'||item.error||item.danger&&item.danger!=='safe')return '';
   const start=Date.parse(item.startTime);
   if(!Number.isFinite(start)||start<job.start||start>=job.until)return '';
   const url=address(item.url),final=address(item.finalUrl||item.url);
   if(!url||!final||url.origin!==job.origin||final.origin!==job.origin)return '';
   if(item.referrer&&address(item.referrer)?.origin!==job.origin)return '';
   if(job.href&&url.href!==job.href)return '';
   const name=item.filename.split(/[\\/]/).pop();
   const ext=/^.+\.(json|pdf)$/i.exec(name)?.[1].toLowerCase();
   if(!ext||job.format&&ext!==job.format)return '';
   const mime=(item.mime||'').split(';')[0].trim().toLowerCase();
   if(mime&&!/^(?:application|binary)\/octet-stream$/.test(mime)&&
     !(ext==='json'?['application/json','text/json','text/plain']:['application/pdf','application/x-pdf']).includes(mime))return '';
   // A portal can serve several unrelated exports of the same type.
   const hint=(name+' '+decodeURIComponent(url.pathname)+' '+decodeURIComponent(final.pathname)).replaceAll('_',' ');
   if(/\b(?:ack|acknowledg\w*|itr[- ]?v|prefill\w*|pre[- ]fill\w*|intimation|receipt|draft|26as|tis|challan)\b/i.test(hint))return '';
   const filed=job.kind==='filed';
   const report=filed?/\b(?:itr\d*|filed|returns?)\b/i:/\b(?:fai|foreign[- ]?assets?|assets?|exchange)\b/i;
   if(!job.href&&!report.test(hint))return '';
   for(const [,tag,y] of hint.matchAll(/\b(ay|cy|itr|filed|return|fai|asset|exchange)[- =:]*(20\d\d)(?!\d)/gi)){
     if(+y!==job.year||filed===/^(?:cy|fai|asset|exchange)$/i.test(tag))return '';
   }
   return ext;
 }
 function create(code){
   if(!valid(code))throw Error('Invalid folder code');
   const dir='ITRSnap-'+code;
   const downloads=chrome.downloads;
   let current=null,closed=false;
   const listeners=[];
   function settle(job,result){
     if(!job||job.done)return;
     job.done=true;
     job.href='';
     clearTimeout(job.timer);
     job.resolve(result);
   }
   function cancel(){settle(current,'failed')}
   function close(){
     closed=true;
     cancel();
     for(const [event,handler] of listeners.splice(0)){
       try{event.removeListener(handler)}catch{}
     }
   }
   function arm(item,origin,href=''){
     cancel();
     current=null;
     if(closed||!item)return false;
     const {kind,year,format}=item;
     if(!['filed','exchange'].includes(kind)||!Number.isInteger(year)||year<2022||
        year>(kind==='filed'?2026:2025)||!(kind==='filed'?tax:insight).includes(origin)||
        format&&!['pdf','json'].includes(format)||kind==='exchange'&&format==='json')return false;
     try{
       if(href){
         const url=address(href);
         if(url?.origin!==origin)return false;
         href=url.href;
       }
     }catch{return false}
     const start=Date.now();
     const job=current={kind,year,origin,href,format:kind==='exchange'?'pdf':format,
       start,until:start+75000,id:null,matched:false,done:false};
     job.promise=new Promise(resolve=>{job.resolve=resolve});
     job.timer=setTimeout(()=>settle(job,'failed'),75000);
     return true;
   }
   function active(job){
     if(!job||job.done)return false;
     if(Date.now()<job.until)return true;
     settle(job,'failed');return false;
   }
   function determine(item,suggest){
     const job=current;
     let suggestion;
     try{
       if(active(job)&&job.id===null){
         const ext=candidate(job,item);
         if(ext){
           const base=(job.kind==='filed'?'itr-':'fai-')+job.year;
           job.id=item.id;
           job.href='';
           job.target=dir+'/'+base+'.'+ext;
           suggestion={filename:job.target,conflictAction:'uniquify'};
         }
       }
     }catch{} // Malformed or unrelated metadata leaves the original download alone.
     try{if(suggestion)suggest(suggestion);else suggest()}
     catch{if(suggestion)settle(job,'failed')}
   }
   function changed(delta){
     const job=current;
     if(!active(job)||job.id===null||delta.id!==job.id)return;
     try{
       if(delta.error?.current||delta.state?.current==='interrupted'||
          delta.finalUrl&&address(delta.finalUrl.current)?.origin!==job.origin)return cancel();
       if(delta.filename){
         // A collision preserves the original but changes the name expected by ITRSnap.
         const path=delta.filename.current.replaceAll('\\','/');
         if(path!==job.target&&!path.endsWith('/'+job.target))return cancel();
         job.matched=true;
       }
       if(delta.state?.current==='complete')settle(job,job.matched?'saved':'failed');
     }catch{cancel()}
   }
   function listen(event,handler){
     event.addListener(handler);
     listeners.push([event,handler]);
   }
   try{
     listen(downloads.onDeterminingFilename,determine);
     listen(downloads.onChanged,changed);
     listen(downloads.onErased,id=>{if(current?.id===id)cancel()});
     listen(chrome.permissions.onRemoved,removed=>{if(removed.permissions?.includes('downloads'))close()});
   }catch{
     close();throw Error('Download permission unavailable');
   }
   return {arm,wait:()=>current?.promise||Promise.resolve('failed'),cancel,close};
 }
 globalThis.itrSnapRouting={valid,create};
})();
