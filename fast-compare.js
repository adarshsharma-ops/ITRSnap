// A comparison of evidence, never an eligibility or filing decision.
// Schedule FA uses the calendar year ending in the financial year.
// https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-03/Step%20by%20Step%20Guide%20FA%20FSI.pdf
(function(){
'use strict';
const years=[2025,2024,2023,2022,2021];
const govNames={bank:'Bank balance',custody:'Custody balance',equity:'Equity balance',other:'Other payment',sale:'Gross proceeds',interest:'Interest',dividend:'Dividend'};
const names={dividend:'Dividend',interest:'Interest',vest:'Vesting',sale:'Sale',purchase:'Purchase',holding:'Holding',tax:'Tax withheld'};
const normal=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const country=v=>{
 const n=normal(v);
 return ['UNITEDSTATES','UNITEDSTATESOFAMERICA','US','USA','840','2US'].includes(n)?'US':n;
};
const company=v=>normal(String(v||'').toUpperCase().replace(/\bINCORPORATED\b/g,'INC').replace(/\bCORPORATION\b/g,'CORP').replace(/\bLIMITED\b/g,'LTD'));
const label=x=>String(x.issuer||x.symbol||'').trim();
const sameCountry=(a,b)=>!a.country||!b.country||country(a.country)===country(b.country);
function sameIssuer(a,b){
 if(!sameCountry(a,b))return false;
 const ax=normal(a.symbol),bx=normal(b.symbol),ai=company(a.issuer),bi=company(b.issuer);
 if(ax&&bx&&ax!==bx)return false;
 if(ai&&bi&&ai!==bi&&ai!==ax&&bi!==bx&&ai!==bx&&bi!==ax)return false;
 return !!(ax&&ax===bx||ai&&ai===bi||ax&&ax===bi||bx&&bx===ai);
}
const numeric=v=>Number.isFinite(v)&&Math.abs(v)<=1e12;
const sameValue=(v,w)=>numeric(v)&&numeric(w)&&Math.round(v)===Math.round(w);
const amt=v=>numeric(v)?'₹'+v.toLocaleString('en-IN',{maximumFractionDigits:2}):'unknown';
const valid=s=>typeof s==='string'&&/^(19|20)\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function period(s){
 if(!valid(s))return null;
 const cy=+s.slice(0,4);
 return {cy,fy:cy-(+s.slice(5,7)<4?1:0)};
}
function compare(sources,answers=new Map(),identities=[]){
 const warnings=[],questions=[],outside=[],buckets=new Map(),files=[],unplaced=[],duplicates=[];
 let count=0,skipped=0;
 const seenFiles=new Set(),people=new Set(identities.filter(Boolean));
 const signature=new Map(),asked=new Set();
 const uncertainProviders=new Set(sources.filter(s=>s.broker?.warnings?.length).map(s=>s.broker.provider));
 const governmentReview=b=>(globalThis.FastGovernment||require('./fast-government.js')).review(b,!!(duplicates.length||skipped||unplaced.length||
    files.some(s=>s.issue||s.exchange?.warnings?.some(w=>!w.startsWith('The report does not identify the account type'))&&s.exchange.records.some(r=>r.year===b.fy))),uncertainProviders);
 const ask=(key,title,options,field='select')=>{
   if(asked.has(key))return;
   asked.add(key);questions.push({key,title,options,field});
 };
 const bucket=fy=>{
   if(!buckets.has(fy))buckets.set(fy,{fy,returns:[],rows:[],chosen:null,questions:[],residence:''});
   return buckets.get(fy);
 };
 const place=(ev,fy,track)=>{
   if(!years.includes(fy)){outside.push({ev,fy,track});return}
   bucket(fy).rows.push({id:ev.id+'-'+track,fy,ev,track,state:'review',text:'',refs:[],inputs:[]});
 };
 for(const s of sources){
   if(seenFiles.has(s.id))continue;
   seenFiles.add(s.id);files.push(s);
   if(s.identity)people.add(s.identity);
   if(s.issue){warnings.push(s.label+' · '+s.issue);continue}
   if(s.itr?.returns){
     if(years.includes(s.itr.fy))bucket(s.itr.fy).returns.push(s);
     else warnings.push(s.label+' · No single supported return year could be verified. Add the filed JSON or a clearer complete return.');
   }
   for(const warning of (s.itr?.warnings||s.broker?.warnings||s.exchange?.warnings||[]).slice(0,8))warnings.push(s.label+' · '+warning);
 }
 const output={files,warnings,questions,outside,unplaced,duplicates,years:[],count,govCount:0,skipped,blocked:people.size>1};
 if(output.blocked){
   warnings.unshift('These records contain different taxpayer IDs. Remove the other person’s documents before comparing.');
   return output;
 }
 for(const s of files){
   if(s.issue)continue;
   if(s.exchange){
     const records=s.exchange.records;
     for(let i=0;i<records.length;i++){
       if(output.govCount>=2000){skipped+=records.length-i;break}
       const r=records[i];
       if(!Object.hasOwn(govNames,r.kind)||!years.includes(r.year)||r.year<2022){skipped++;continue}
       const ev={...r,id:s.id+'-gov-'+i,provider:'Government report',date:'',file:s.label,inputs:[],
         inr:numeric(r.inr)?r.inr:r.currency==='INR'&&numeric(r.amount)?r.amount:null};
       place(ev,r.year,'exchange');output.govCount++;
     }
   }
   if(!s.broker)continue;
   const {events,provider}=s.broker;
   for(let i=0;i<events.length;i++){
     if(count>=5000){skipped+=events.length-i;break}
     const raw=events[i],id=s.id+'-'+i;
     if(!Object.hasOwn(names,raw.kind)){skipped++;continue}
     const ev={...raw,id,provider:provider||'Stock plan',file:s.label,inputs:[]};
     const entered=answers.get('inr:'+id),gain=answers.get('gain:'+id);
     ev.inr=numeric(ev.grossInr)?ev.grossInr:ev.currency==='INR'&&numeric(ev.amount)?ev.amount:numeric(entered)&&entered>=0?entered:null;
     ev.gain=numeric(ev.gainInr)?ev.gainInr:numeric(gain)?gain:null;
     if(!valid(ev.date))ev.date=answers.get('date:'+id)||'';
     if(!label(ev)&&!['interest','tax'].includes(ev.kind))ev.issuer=String(answers.get('issuer:'+id)||'').trim();
     if(!valid(ev.date))ev.inputs.push({field:'date',key:'date:'+id,title:'What was the event date?'});
     if(!label(ev)&&!['interest','tax'].includes(ev.kind))ev.inputs.push({field:'text',key:'issuer:'+id,title:'Which company or ticker?'});
     const p=period(ev.date);
     if(!p){unplaced.push(ev);continue}
     // Cash and security fields are intentionally compared separately. Similar rows
     // may be separate lots, so a possible overlap needs a decision before summing.
     const sig=JSON.stringify([ev.kind,ev.date,normal(ev.symbol)||company(ev.issuer),ev.quantity,ev.currency,ev.amount,ev.grossInr]);
     if(signature.has(sig)){
       const prior=signature.get(sig),key='repeat:'+prior.id+':'+id;
       if(answers.get(key)!=='distinct'){
         if(answers.get(key)!=='duplicate')duplicates.push({key,ev,prior});
         continue;
       }
     }else signature.set(sig,ev);
     count++;
     if(['vest','purchase','sale','dividend','holding','interest'].includes(ev.kind))place(ev,p.cy,'fa');
     if(['vest','sale','dividend','interest','tax'].includes(ev.kind))place(ev,p.fy,'income');
   }
 }
 output.count=count;output.skipped=skipped;
 if(skipped)warnings.push('Review incomplete. '+skipped+' rows were outside the comparison period or limit, or unsupported. Check the original exports.');
 function result(row,state,text,refs=[]){
   row.state=state;row.text=text;row.refs=refs.map(x=>x.ref).filter(Boolean).slice(0,4);
 }
 const numberInput=(row,gain=false)=>{
   const ev=row.ev;
   const key=(gain?'gain:':'inr:')+ev.id;
   if(asked.has(key))return;
   asked.add(key);
   const title=gain?'What was the taxable gain or loss in ₹?':ev.kind==='sale'?'What were the gross sale proceeds in ₹?':ev.kind==='vest'?'What vest benefit did payroll include in ₹?':'What was the gross amount in ₹?';
   row.inputs.push({key,title,field:gain?'gain':'amount'});
 };
 for(const b of [...buckets.values()].sort((a,b)=>b.fy-a.fy)){
   output.years.push(b);
   const fy=b.fy,selectKey='return:'+fy;
   const doc=b.chosen=b.returns.length===1?b.returns[0]:b.returns.find(s=>s.id===answers.get(selectKey))||null;
   if(!doc){
     if(b.returns.length>1)b.questions.push({key:selectKey,title:'Which is the final applicable return for this year?',field:'select',options:b.returns.map(x=>[x.id,x.label])});
     for(const row of b.rows)result(row,'waiting',b.returns.length?'Choose the applicable return.':'Add the full filed return for this year.');
     if(b.rows.some(x=>x.track==='exchange'))governmentReview(b);
     continue;
   }
   const {entries,coverage}=doc.itr;
   const rk='resident:'+doc.id;
   b.residence=['ROR','RNOR','NR'].includes(doc.residence)?doc.residence:answers.get(rk)||'';
   const domestic=b.residence==='ROR';
   const byKind=kind=>entries.filter(e=>e.kind===kind);
   const assets=byKind('asset'),used=new Set(),groups=new Map();
   const addGroup=(key,row,records,which)=>{
      if(!groups.has(key))groups.set(key,{rows:[],records,which});
      groups.get(key).rows.push(row);
   };
   // resolve a company name once, rather than asking about every vest or sale
   const namesByCountry=new Map();
   for(const a of assets)if(label(a))namesByCountry.set(company(label(a))+'|'+country(a.country),a);
   const mapped=new Map();
   const link=ev=>{
     const fingerprint=JSON.stringify([normal(ev.symbol),company(ev.issuer),country(ev.country)]);
     if(mapped.has(fingerprint))return mapped.get(fingerprint);
     const direct=assets.filter(a=>sameIssuer(ev,a));
     let options=[],key='';
     if(!direct.length&&label(ev)&&assets.length){
       key='name:'+doc.id+':'+fingerprint;
       options=[...namesByCountry].filter(([,a])=>sameCountry(ev,a));
       const picked=options.find(([k])=>k===answers.get(key));
       if(picked)direct.push(...assets.filter(a=>company(label(a))+'|'+country(a.country)===picked[0]));
       else if(options.length&&answers.get(key)!=='none')b.questions.push({key,field:'select',title:'Which ITR company, if any, is '+label(ev)+'?',options:[...options.map(([k,a])=>[k,label(a)+(a.country?' · '+a.country:'')]),['none','None of these']]});
     }
     const value={direct,unresolved:!direct.length&&options.length>0&&answers.get(key)!=='none'};
     mapped.set(fingerprint,value);return value;
   };
   function income(row){
     const e=row.ev,kind=e.kind;
     if(kind==='tax'){
       result(row,'review','Withholding is separate from income. Check foreign tax credit records and Form 67 where applicable.');return;
     }
     const type=kind==='sale'?'gain':kind==='vest'?'salary':kind;
     const amount=kind==='sale'?e.gain:e.inr;
     const lines=byKind(type).filter(x=>x.schedule!=='FA'&&!x.aggregate&&x.date===e.date&&
       sameCountry(e,x)&&(kind==='interest'&&!label(e)&&!label(x)||sameIssuer(e,x)));
     const exact=lines.filter(x=>sameValue(amount,x.amount)&&(!numeric(e.quantity)||!numeric(x.quantity)||e.quantity===x.quantity));
     if(exact.length===1&&!used.has(exact[0])){
       used.add(exact[0]);result(row,'matched','Dated '+exact[0].schedule+' entry agrees at '+amt(amount)+' to the nearest rupee.',exact);return;
     }
     if(exact.length){result(row,'review','The same return entry may apply to more than one transaction. Check the individual amounts.',exact);return}
     if(lines.length){
       if(!numeric(amount))numberInput(row,kind==='sale');
       result(row,numeric(amount)&&lines.length===1&&numeric(lines[0].amount)&&!sameValue(amount,lines[0].amount)&&domestic&&!doc.itr.warnings?.length?'gap':'review',
        'A dated entry was found. Statement '+amt(amount)+' · ITR '+lines.map(x=>amt(x.amount)).slice(0,3).join(', ')+'. Check split entries and currency conversion.',lines);return;
     }
     if(kind==='vest'){
       result(row,'review','Confirm the vest benefit against Form 16 and the payslip. A salary total cannot prove which awards it includes.');return;
     }
     const fsi=entries.filter(x=>x.schedule==='FSI'&&x.kind===(type==='gain'?'gain':'other')&&sameCountry(e,x));
     const totals=entries.filter(x=>x.schedule!=='FA'&&x.schedule!=='FSI'&&x.kind===type&&x.aggregate);
     const identified=fsi.filter(x=>country(e.country)&&country(e.country)===country(x.country));
     if(identified.length||totals.length){
        const linked=identified.length?identified:totals;
        const bucketName=identified.length?'FSI '+country(e.country)+' · '+(kind==='sale'?'gains':'other income'):totals[0].schedule+' · '+type;
        addGroup('income:'+bucketName,row,linked,bucketName);
        if(!numeric(amount)&&linked.some(x=>numeric(x.amount)))numberInput(row,kind==='sale');
        return;
     }
     if(kind==='sale'){
       result(row,'review','Compare the cost basis and taxable gain with Schedule CG. Sale proceeds alone cannot establish a gain.');return;
     }
     const scope=kind==='dividend'?'dividend':'interest';
     result(row,'review',
       'Check '+scope+' income in Schedules OS and FSI. The available rows cannot identify this payment.',fsi);
   }
   function foreign(row){
     const e=row.ev;
     if(['RNOR','NR'].includes(b.residence)){
       result(row,'outside','Schedule FA is generally not required for this residential status. Review taxable income separately.');return;
     }
     if(e.kind==='interest'){
       result(row,'review','Check the foreign bank or custody account in FA A1 or A2. Interest alone does not identify an account.');return;
     }
     if(!label(e)){result(row,'review','The statement does not identify the company.');return}
     if(!coverage.fa&&!assets.length){
       result(row,'review','No readable FA A3 equity rows. Add the filed JSON or check the full schedule. A heading alone is insufficient.');return;
     }
     const {direct,unresolved}=link(e);
     if(!direct.length){
       if(unresolved)result(row,'review','Confirm the issuer name above before treating this as missing.');
       else if(!domestic)result(row,'review','No issuer match. Check whether Schedule FA applied to this year.');
       else if(!coverage.fa||doc.itr.warnings?.length)result(row,'review','The A3 rows may be incomplete. Inspect the original return.');
       else result(row,'gap','No matching issuer in the readable FA A3 rows. Check the issuer name, dates and any revised return.');
       return;
     }
     const entry=direct[0];
     const refs=direct;
     if(e.kind==='vest'||e.kind==='purchase'){
       const lots=direct.filter(x=>x.date===e.date&&(!numeric(e.quantity)||!numeric(x.quantity)||x.quantity===e.quantity));
       if(lots.length===1&&!used.has(lots[0])){
         used.add(lots[0]);
         result(row,'matched','FA A3 issuer and acquisition date agree. This does not verify the valuation or salary.',lots);
       }else result(row,'listed','Issuer listed in FA A3. Check the lot date and quantity against the original.',refs);
       return;
     }
     if(e.kind==='holding'){
       if(direct.length===1&&numeric(e.inr)&&numeric(entry.amount)&&e.date.endsWith('12-31')){
         const agrees=sameValue(e.inr,entry.amount);
         result(row,agrees?'listed':'review','FA A3 closing value '+amt(entry.amount)+' · statement '+amt(e.inr)+'. '+(agrees?'Values agree.':'Check currency, units and other accounts.'),refs);
       }else result(row,'listed','Issuer listed in FA A3. Verify peak and closing balances separately.',refs);
       return;
     }
     const target=e.kind==='sale'?'sale':'credit';
     const proceeds=entries.filter(x=>x.schedule==='FA'&&(x.kind===target||target==='credit'&&x.kind==='dividend')&&
       !/\bA2\b/i.test(x.ref)&&direct.some(a=>sameIssuer(a,x)));
     if(!proceeds.some(x=>numeric(x.amount))){
       result(row,'listed','Issuer listed in FA A3. No comparable gross '+(target==='sale'?'sale proceeds':'credits')+' identified.',refs);
       return;
     }
     addGroup('fa:'+target+':'+company(label(entry))+':'+country(entry.country),row,proceeds,
       'FA A3 '+(target==='sale'?'gross proceeds':'gross credits'));
     if(!numeric(e.inr))numberInput(row);
   }
   const taxRows=b.rows.filter(r=>r.track==='fa');
   if(!b.residence&&(taxRows.length||b.rows.some(x=>x.track==='exchange')||b.rows.some(x=>['dividend','interest','sale'].includes(x.ev.kind)))){
     b.questions.push({key:rk,title:'Which residential status applied for this return?'+(doc.residence==='resident'?' The return says resident but the category is unclear.':''),field:'select',options:[
       ['ROR','Resident and ordinarily resident'],['RNOR','Resident but not ordinarily resident'],['NR','Non-resident']]});
   }
   if(b.rows.some(x=>x.track==='exchange'))governmentReview(b);
   for(const row of b.rows){
     if(row.track==='fa')foreign(row);else if(row.track==='income')income(row);
   }
   for(const {rows,records,which} of groups.values()){
     const isGain=rows[0].track==='income'&&rows[0].ev.kind==='sale';
     const values=rows.map(x=>isGain?x.ev.gain:x.ev.inr);
     const sum=list=>list.every(numeric)?list.reduce((total,value)=>total+value,0):null;
     const gross=sum(values),reported=sum(records.map(x=>x.amount));
     const message=which+' · ITR '+amt(reported)+' · '+rows.length+' statement '+(rows.length===1?'row ':'rows ')+amt(gross)+'. ';
     const comparable=numeric(gross)&&numeric(reported)&&(!isGain||records.length===1);
     const agrees=comparable&&sameValue(gross,reported);
     const short=comparable&&gross>reported+1&&reported>=0&&domestic&&!isGain&&!doc.itr.warnings?.length&&!duplicates.length&&!skipped&&
       !rows.some(r=>r.ev.inputs.length)&&(!which.startsWith('FSI')||which.includes('other income'));
     for(const row of rows){
       const reason=agrees?'Annual amounts agree. Individual payments are not itemised.':
        !comparable?'Check the missing INR amounts and scope.':
        short?'The reported total is lower. Check other schedules, exchange rates and duplicates.':
        'Check other entries, reporting scope, costs and exchange rates.';
       result(row,agrees?'total':short?'gap':'review',message+reason,records);
     }
   }
   for(const row of b.rows){
     const e=row.ev;
     if(!asked.has(e.id)&&e.inputs.length&&row.state!=='outside'){
       asked.add(e.id);row.inputs.push(...e.inputs);
     }
     if(row.inputs.length&&row.state==='gap')row.state='review';
     if(row.state==='review'||row.state==='gap'||row.state==='listed'||row.state==='total'){
       row.confirm='verify:'+doc.id+':'+row.id;
       const answer=answers.get(row.confirm);
       if(['reported','omitted','exempt'].includes(answer))row.decision=answer;
     }
   }
 }
 return output;
}
const api=Object.freeze({compare,period,names,govNames,sameIssuer});
globalThis.FastCompare=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
