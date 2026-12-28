// Reference documents only. These are labels, never a finding about what
// was reported, whether a return was filed or whether anything is owed.
(() => {
 'use strict';
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const normal=key=>key.replace(/[\s_.-]/g,'').toLowerCase();
 const label=/\b(financial\s*year|assessment\s*year|[af]\.?\s*y\.?)\s{0,8}[:=|^,"'-]?\s{0,8}["']?(20\d\d)(?:[ \t]*[-/][ \t]*(20\d\d|\d\d))?(?!\w|[ \t]*[-/][ \t]*\d)/ig;
 function inspect(doc,fy){
   const out={period:'unknown',kind:'unknown',fa:false,fsi:false};
   if(!Number.isInteger(fy)||fy<2021||fy>2025)return out;
   const kinds=new Set();
   function year(isAssessment,start,end){
     const expected=fy+Number(isAssessment);
     if(Number(start)!==expected||end&&Number(end.slice(-2))!==(expected+1)%100)out.period='conflict';
     else if(out.period!=='conflict')out.period='match';
   }
   if(doc?.json!=null){
     // TaxFiles also supplies the JSON serialisation as text. Do not scan
     // it for headings, free-text mentions, prior returns or transaction years.
     if(!object(doc.json))return out;
     const keys=Object.keys(doc.json).map(normal);
     const has=name=>keys.includes(name);
     if(has('itr')||keys.some(k=>/^itr[1-7]$/.test(k)))kinds.add('filed');
     if(has('prefill')||has('prefilleddata')||has('form24q')||has('insights')||
        has('personalinfo')&&(has('filingstatus')||has('form26as')))kinds.add('prefill');
     if(!kinds.has('prefill')){
       if(has('ais')||has('tis')||has('parta')&&has('partb'))kinds.add('ais');
       if(has('form26as')||has('26as'))kinds.add('26as');
     }
     function metadata(data,depth){
       if(depth>4||!object(data))return;
       for(const key of Object.keys(data)){
         const k=normal(key);
         if(k==='schedulefa')out.fa=true;
         if(k==='schedulefsi')out.fsi=true;
         if(/^(?:fy|financialyear|finyear|ay|assessmentyear|asstyear|assessmentyr)$/.test(k)){
           const value=data[key];
           if(typeof value!=='number'&&typeof value!=='string')continue;
           const m=/^(?:(FY|AY)\s*[:.-]?\s*)?(20\d\d)(?:\s*[-–—/]\s*(20\d\d|\d\d))?$/i.exec(String(value).trim());
           if(!m)continue;
           const ay=k.startsWith('a');
           if(m[1]&&/^a/i.test(m[1])!==ay)out.period='conflict';
           else year(ay,m[2],m[3]);
         }
         if(/^(?:itr[1-7]?|formitr[1-7]|header|meta|metadata|filingstatus|schedules|prefill|prefilleddata|parta|ais|tis|form26as|26as)$/.test(k))
           metadata(data[key],depth+1);
       }
     }
     metadata(doc.json,0);
   }else{
     const text=typeof doc?.text==='string'?doc.text.replace(/[–—−]/g,'-').replace(/\r\n?/g,'\n'):'';
     const intro=text.slice(0,6000);
     if(/^\s*(?:(?:indian\s+)?income\s*tax\s+return\b|(?:filed\s+)?ITR\s*-?\s*[1-7]\b|filed\s+ITR\b)/im.test(intro))kinds.add('filed');
     if(/^\s*(?:annual information statement|taxpayer information summary|AIS|TIS)\b/im.test(intro))kinds.add('ais');
     if(/^\s*(?:form(?:\s+no\.?)?\s*26\s*as|annual tax statement)\b/im.test(intro))kinds.add('26as');
     if(/^\s*pre[- ]?fill(?:ed)?\s+(?:data|json)\b/im.test(intro))kinds.add('prefill');
     for(const [,name,start,end] of text.matchAll(label))year(/^a/i.test(name),start,end);
     for(const [,schedule] of text.matchAll(/^[ \t]*(?:\d+[.)]\s*)?schedule[ \t_-]*(FA|FSI)\b(?=[ \t]*(?:$|[:(-]|details\b|foreign\b|income\b))/gim)){
       out[schedule.toLowerCase()]=true;
     }
   }
   if(kinds.size===1)out.kind=kinds.values().next().value;
   return out;
 }
 globalThis.TaxEvidence=Object.freeze({inspect});
 if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.TaxEvidence;
})();
