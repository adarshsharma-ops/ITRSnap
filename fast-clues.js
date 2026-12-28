// A clue from the labelled field on a matching return. A reported status
// alone cannot establish residency or the reporting duty for any asset.
// ITR2.PartA_GEN1.FilingStatus.ResidentialStatus uses RES, NRI or NOR.
// https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-08/ITR-2_2026_Main_V1.2.json
(()=>{
 'use strict';
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const key=s=>s.replace(/[\s_.-]/g,'').toLowerCase();
 function status(value){
   if(typeof value!=='string'||value.length>120)return '';
   const s=value.trim().toUpperCase().replace(/[\s–—-]+/g,' ');
   if(/^(?:ROR|RESIDENT (?:AND )?ORDINARILY RESIDENT(?: \(ROR\))?)$/.test(s))return 'ROR';
   if(/^(?:RNOR|NOR|RESIDENT (?:BUT )?NOT ORDINARILY RESIDENT(?: \((?:RNOR|NOR)\))?)$/.test(s))return 'RNOR';
   if(/^(?:NR|NRI|NON ?RESIDENT(?: \((?:NR|NRI)\))?)$/.test(s))return 'NR';
   if(/^(?:RES|RESIDENT(?: \(RES\))?)$/.test(s))return 'resident';
   return '';
 }
 function jsonClues(root,found){
   // Read the taxpayer's current return only. Ignore previous returns,
   // related parties, conditions for residence and free-text descriptions.
   const fields=(obj,pattern)=>object(obj)?Object.keys(obj).filter(k=>pattern.test(key(k))).map(k=>obj[k]):[];
   const wrappers=fields(root,/^itr$/);
   if(wrappers.length>1)return;
   const body=wrappers.length?wrappers[0]:root;
   const forms=fields(body,/^itr[1-4]$/);
   if(forms.length!==1||fields(body,/^itr[5-7]$/).length||wrappers.length&&fields(root,/^itr[1-7]$/).length)return;
   const form=forms[0];
   for(const general of [form,...fields(form,/^parta(?:gen1?)?$/)]){
     for(const filing of fields(general,/^filingstatus$/)){
       for(const value of fields(filing,/^residentialstatus(?:inindia)?$/))found.add(status(value));
     }
   }
 }
 function textClues(text,found){
   // Match an entire labelled row or a stand-alone value directly below it.
   // Unknown choices and contradictory fields invalidate the clue.
   const label=/^[ \t]*(?:(?:\([a-z0-9]{1,3}\)|[a-z]?\d{1,2}[.)]?|[a-z][.)])[ \t]+)?residential[ \t]+status(?:[ \t]+in[ \t]+india)?\b[ \t]*[:=–—-]?[ \t]*(.*)$/gim;
   for(const m of text.matchAll(label)){
     let value=m[1],rest=text.slice(m.index+m[0].length,m.index+m[0].length+180);
     if(!value.trim()){
       const next=/^\r?\n([^\r\n\f]+)/.exec(rest);
       if(!next||next[0].length===180){found.add('');return}
       value=next[1];rest=rest.slice(next[0].length);
     }
     if(/^\r?\n[ \t]*(?:but|and|ordinarily|not|non[- ]resident|resident|ROR|RNOR|NOR|NR|NRI)\b/i.test(rest)){
       found.add('');return;
     }
     found.add(status(value));
     if(found.has('')||found.size>1)return;
   }
 }
 function inspect(doc,fy){
   const info=globalThis.TaxEvidence?.inspect(doc,fy);
   if(info?.kind!=='filed'||info.period!=='match')return '';
   const found=new Set();
   if(object(doc.json))jsonClues(doc.json,found);
   else if(typeof doc.text==='string')textClues(doc.text,found);
   return found.size===1?found.values().next().value:'';
 }
 globalThis.FastClues=Object.freeze({inspect});
 if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.FastClues;
})();
