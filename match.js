// Evidence stays separate from the return until the taxpayer applies a reviewed batch.
(() => {
'use strict';
const types={form16:'Form 16',ais:'AIS / TIS','26as':'Form 26AS',prefill:'Portal prefill',broker:'Broker report',rsu:'Stock award',itr:'Filed ITR'};
const labels={salary:'Gross salary',salaryTds:'Employer TDS',interest:'Interest',dividends:'Gross dividends',stcg:'Short-term gains · 111A',ltcg:'Long-term gains · 112A',otherGains:'Other short-term gains',fno:'F&O result',business:'Business profit',freelance:'Professional profit',oldDeductions:'Old-regime deductions',tds:'Indian TDS',otherCredits:'Other Indian tax paid',perquisite:'Payroll benefits',saleProceeds:'Sale proceeds',foreignTax:'Foreign tax',businessReceipts:'Business receipts'};
const usable=['salary','interest','dividends','stcg','ltcg','otherGains','fno','business','freelance','tds','otherCredits','oldDeductions'];
const signed=k=>['fno','business','freelance'].includes(k);
const known=x=>x!==null&&x!==undefined&&x!=='';
const groups=['records','reported','filed'];
const clean=(x,n=240)=>String(x??'').replace(/\b[A-Z]{5}\d{4}[A-Z]\b|\b[A-Z]{4}\d{5}[A-Z]\b/gi,'[masked]').slice(0,n);
const money=x=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0}).format(x);
function check(ok,msg='This document contains unsupported or invalid data. Check the export and try again.'){if(!ok)throw Error(msg)}
function num(v,negative=false){check(Number.isFinite(v)&&Math.abs(v)<=1e12&&(negative||v>=0));return v}
function blank(){return {files:[],answers:{},owned:[],lots:[],applied:false,hold:false}}
const lotKeys=['perquisite','dividends','foreignTax','sale','basis','peak','closing','cyProceeds','cyIncome'];
function lot(x){
 const l={};
 for(const k of ['name','country','kind','eventDate','acquired','disposed',...lotKeys,'salaryChecked','dividendsChecked']){
   const v=x[k];
   if(lotKeys.includes(k))l[k]=known(v)?Math.round(num(v)):'';
   else if(k.endsWith('Checked'))l[k]=v===true;
   else if(['eventDate','acquired','disposed'].includes(k)){
     check(!v||/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v)));l[k]=v||'';
   }else l[k]=clean(v,160);
 }
 return l;
}
function sanitize(f){
 check(Object.hasOwn(types,f.type)&&/^[a-f0-9]{64}$/.test(f.hash)&&f.facts.length<=1500&&f.issues.length<=250&&(f.assets||[]).length<=250);
 const out={type:f.type,hash:f.hash,year:f.year===true,identity:f.identity||'',issuer:f.issuer||'',assets:(f.assets||[]).map(lot)};
 for(const id of [out.identity,out.issuer])check(!id||/^[a-f0-9]{64}$/.test(id));
 out.facts=f.facts.map(({key,amount,ref})=>{
  check(Object.hasOwn(labels,key));
  return {key,amount:num(amount,signed(key)),ref:clean(ref,144)};
 });
 out.issues=f.issues.map(q=>{
   const r={key:Object.hasOwn(labels,q.key)?q.key:'',message:clean(q.message,500)};
   if(q.choices?.length){r.choices=q.choices.filter(k=>['stcg','ltcg','otherGains'].includes(k));r.amount=num(q.amount)}
   if(q.currency){r.currency=clean(q.currency,8);r.foreignAmount=num(q.foreignAmount,true)}
   if(Number.isInteger(q.assetIndex)&&out.assets[q.assetIndex]&&lotKeys.includes(q.field)){r.assetIndex=q.assetIndex;r.field=q.field}
   return r;
 });
 return out;
}
function restore(x){
 if(!x)return blank();
 check(Array.isArray(x.files)&&x.files.length<=32&&Array.isArray(x.owned)&&x.owned.length<=40&&x.lots.length<=250);
 const y=blank();y.files=x.files.map(sanitize);
 check(new Set(y.files.map(f=>f.hash)).size===y.files.length&&new Set(y.files.map(f=>f.identity).filter(Boolean)).size<2);
 for(const [k,v] of Object.entries(x.answers)){
   check(/^[A-Za-z][A-Za-z0-9_-]{0,115}$/.test(k)&&!Object.hasOwn(Object.prototype,k)&&typeof v==='string'&&v.length<100);
   y.answers[k]=v;
 }
 y.owned=x.owned.map(({group,key,value,before})=>{
   check(groups.includes(group)&&usable.includes(key));
   return {group,key,value:num(value,signed(key)),before:before===''?'':num(before,signed(key))};
 });
 y.lots=x.lots.map(lot);
 y.applied=x.applied===true;y.hold=x.hold===true;
 return y;
}
async function hash(data){
 const bytes=typeof data==='string'?new TextEncoder().encode(data):data;
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
}
function checkYear(doc){
 const intro=doc.text.slice(0,24000).replace(/[–—]/g,'-').replace(/[_\u00a0]/g,' ');
 let yes=false,wrong=false;
 for(const [,name,start,end] of intro.matchAll(/\b(financial\s*year|assessment\s*year|[af]\.?\s*y\.?)\b[\s.:"'=-]{0,16}(20\d\d)(?:\s*[-/]\s*(20\d\d|\d\d))?(?!\d)/ig)){
   const target=/^a/i.test(name)?2026:2025;
   if(Number(start)===target&&(!end||Number(end.slice(-2))===(target+1)%100))yes=true;
   else wrong=true;
 }
 const ay=doc.json?.ITR&&Object.values(doc.json.ITR)[0];
 if(ay)yes=true; // TaxImport validates the actual AY before returning.
 if(wrong&&!yes)throw Error('This statement identifies a different year. Use FY 2025–26 or AY 2026–27.');
 return yes&&!wrong;
}
async function parse(doc,fingerprint){
 let r=null;
 if(doc.json?.ITR&&['auto','itr'].includes(doc.type)){
   const z=TaxImport.parse(doc.text);
   const form=Object.values(doc.json.ITR)[0];
   const pan=(form.PersonalInfo||form.PartA_GEN1?.PersonalInfo||form.PartA_GEN2?.PersonalInfo||form.PartA_GEN?.PersonalInfo)?.PAN;
   r={type:'itr',identity:/^[a-z]{5}[0-9]{4}[a-z]$/i.test(pan)?pan:'',facts:Object.entries(z.filed).map(([key,amount])=>({key,amount,ref:'Filed ITR · selected totals'})),issues:[]};
 }
 if(!r&&['auto','prefill'].includes(doc.type)&&doc.json&&globalThis.TaxPrefill)r=TaxPrefill.parse(doc);
 if(!r&&['auto','ais','form16','26as'].includes(doc.type))r=IndiaDocs.parse(doc);
 if(!r&&['auto','rsu','broker'].includes(doc.type))r=EquityDocs.parse(doc);
 check(r,'I couldn’t identify the statement. Choose its type or upload a labelled export.');
 const year=checkYear(doc);
 check(r.facts.length||r.assets?.length||r.issues.some(q=>q.choices?.length||q.currency||q.key==='salary'&&q.message.startsWith('A salary tax entry')),r.issues[0]?.message||'No supported figures found. Try another export.');
 for(const k of ['identity','issuer'])if(r[k])r[k]=await hash('Taxfold FY25 · '+r[k].toUpperCase());
 return sanitize({...r,hash:fingerprint,year});
}
function base(d){
 const records={...d.records},reported={...d.reported},filed={...d.filed},assets=d.assets.slice();
 const b={records,reported,filed,assets};
 for(const change of d.inbox.owned)if(b[change.group][change.key]===change.value)b[change.group][change.key]=change.before;
 // Remove only exact earlier imports. Preserve edits and let the user decide on overlaps.
 for(const a of d.inbox.lots){
   const i=assets.findLastIndex(x=>JSON.stringify(lot(x))===JSON.stringify(a));if(i!==-1)assets.splice(i,1);
 }
 return b;
}
function add(inbox,file){
 check(inbox.files.length<32,'Use up to 32 files per return.');
 check(!inbox.files.some(x=>x.hash===file.hash),'Already included. This exact file was skipped.');
 check(!file.identity||!inbox.files.some(x=>x.identity&&x.identity!==file.identity),'The taxpayer PAN differs from another statement. Keep returns for different people separate.');
 check(inbox.files.reduce((n,x)=>n+x.assets.length,0)+file.assets.length<=250,'Too many holdings. Review up to 250 lots per return.');
 // Appending leaves the reviewed file indices intact. Recheck totals and overlaps
 // while retaining answers tied only to the person or a particular input row.
 inbox.files.push(file);inbox.applied=false;
 inbox.answers=Object.fromEntries(Object.entries(inbox.answers).filter(([k])=>k==='profile'||/^issue_\d+_\d+$/.test(k)));
}
function plan(d){
 const home=base(d),{files}=d.inbox,answers={...d.inbox.answers};
 if(d.inbox.applied){
   for(const c of d.inbox.owned)if(d[c.group][c.key]!==c.value){
     for(const prefix of ['choice_','missing_','filed_','overlap_'])delete answers[prefix+c.key];
   }
 }
 const out={records:{},reported:{},filed:{},assets:[],questions:[],done:[],lines:[],hold:false,profile:d.profile,notes:[],seen:{},matches:0};
 const docs=files.map((f,i)=>({...f,facts:f.facts.slice(),assets:f.assets.map(lot),index:i,label:types[f.type]+' #'+(i+1)}));
 const ask=(id,title,detail,options=[],manual=false,canDefer=true)=>{
   const opts=options.map(([id,label])=>[String(id),label]);
   if(canDefer)opts.push(['hold','Keep for professional review']);
   const a=Object.hasOwn(answers,id)?answers[id]:'';
   const custom=manual&&/^n-?\d{1,13}$/.test(a)&&Math.abs(Number(a.slice(1)))<=1e12&&(manual==='signed'||Number(a.slice(1))>=0);
   const answered=custom||opts.some(([key])=>key===a);
   const q={id,title,detail,options:opts,manual,value:answered?a:''};
   if(!answered){out.questions.push(q);return null}
   out.done.push(q);
   if(a==='hold'){out.hold=true;return null}
   return custom?Number(a.slice(1)):a;
 };
 const askValue=(id,title,detail,values,key)=>{
   const choices=[...new Set(values.filter(known))].map(n=>[String(n),money(n)]);
   const a=ask(id,title,detail,choices,signed(key)?'signed':true);
   return known(a)?Number(a):null;
 };
 if(!files.length)return out;
 if(!d.profile)out.profile=ask('profile','Which tax profile fits you?','Documents alone cannot confirm your tax residency and age group.',[['resident','Ordinarily resident in India and under 60'],['other','60 or over, another status, or unsure']],false,false)||'';
 const period=docs.filter(f=>!f.year);
 if(period.length)ask('period','Do these statements cover the right period?',period.map(f=>f.label).join(', ')+'. The year label is missing or mixed. Confirm FY 2025–26 for income and calendar 2025 for overseas holdings. Remove wrong-year files.',[['yes','These cover the right period']],false,false);
 // Separate Part A and Part B from the same TAN may be downloaded as two
 // files. Combine only disjoint sections, never two competing versions.
 const salaries=docs.filter(x=>x.type==='form16');
 const has=(doc,key)=>doc.facts.some(x=>x.key===key);
 const paired=new Set();
 for(const a of salaries){
   if(!a.issuer||!has(a,'salaryTds')||a.facts.some(x=>x.key!=='salaryTds'))continue;
   const same=salaries.filter(b=>a.issuer===b.issuer);
   const b=same.find(x=>has(x,'salary')&&!has(x,'salaryTds'));
   if(same.length!==2||!b)continue;
   paired.add(a);paired.add(b);
   a.issues=a.issues.filter(q=>q.message!=='Find the gross salary total on Form 16 Part B, row 1(d), before the standard deduction.');
   b.issues=b.issues.filter(q=>q.message!=='Check this employer’s TDS on the Part A summary.');
 }
 let active=docs.slice();
 const choose=(set,id,title,detail,allowSum)=>{
   const options=set.map(f=>[String(f.index),f.label]);
   if(allowSum)options.unshift(['all','These are separate. Use all.']);
   const choice=ask(id,title,detail,options,false,false);
   if(choice!=='all')active=active.filter(f=>!set.includes(f)||choice===String(f.index));
 };
 for(const type of ['ais','26as','prefill','itr','form16','rsu','broker']){
   const set=docs.filter(f=>f.type===type);
   if(set.length<2)continue;
   if(type==='form16'&&set.every(x=>x.issuer&&(paired.has(x)||set.filter(y=>y.issuer===x.issuer).length===1))){
     if(paired.size)out.notes.push('Matched separate Form 16 parts using the employer’s TAN.');
     continue;
   }
   const allow=['form16','rsu','broker'].includes(type)&&!(type==='form16'&&set.some(x=>x.issuer&&set.some(y=>x!==y&&x.issuer===y.issuer)));
   choose(set,'copies_'+type,allow?'Do the '+types[type]+' files cover separate amounts?':'Which '+types[type]+' should we use?',allow?'Only combine different employers, accounts or non-overlapping periods. Remove duplicates below.':'Two versions can repeat the same totals. Pick one complete statement.',allow);
 }
 if(out.questions.some(q=>q.id.startsWith('copies_')))return out;
 const flags=[];
 for(const f of active){
   out.seen[f.type]=true;
   f.issues.forEach((q,i)=>{
     const id='issue_'+f.index+'_'+i;
     if(q.choices?.length){
       const key=ask(id,'How is this gain classified?',f.label+' · '+q.message,q.choices.map(k=>[k,labels[k]]));
       if(key)f.facts.push({key,amount:q.amount,ref:'Classification you confirmed'});
     }else if(q.currency){
       const amount=askValue(id,'What is the verified value in rupees?',f.label+' · '+q.message,[],q.key);
       if(known(amount)){
         if(q.field&&f.assets[q.assetIndex])f.assets[q.assetIndex][q.field]=amount;
         if(q.key)f.facts.push({key:q.key,amount,ref:'Converted amount you supplied'});
       }
     }else flags.push({...q,id,label:f.label,sourceType:f.type});
   });
   out.assets.push(...f.assets);
   for(const fact of f.facts)out.lines.push({...fact,label:f.label,kind:f.type});
 }
 const total=(types,key)=>{
   const nums=out.lines.filter(x=>types.includes(x.kind)&&x.key===key);
   return nums.length?Math.round(nums.reduce((s,x)=>s+Math.round(x.amount*100),0)/100):null;
 };
 const tax=(type,key)=>total([type],key);
 const raw=out.records,reported=out.reported;
 const settle=(k,arr,id)=>{
   const entries=arr.filter(([,n])=>known(n));
   if(!entries.length)return null;
   if(new Set(entries.map(([,n])=>n)).size===1){
     if(entries.length>1)out.matches++;
     return entries[0][1];
   }
   return askValue(id,'Which '+labels[k].toLowerCase()+' total is right?',entries.map(([src,n])=>src+' '+money(n)).join(' · ')+'. Enter a different verified total if necessary.',entries.map(a=>a[1]),k);
 };
 const missing=new Map(), forced=new Set();
 for(const q of flags){
  if(q.key==='salary'&&q.message.startsWith('A salary tax entry')&&known(tax('form16','salary')))continue;
  if(q.key==='salaryTds'&&out.lines.some(x=>x.key==='tds')){out.notes.push(q.label+' · '+q.message);continue}
  if(q.key==='salaryTds'&&out.lines.some(x=>x.key==='salaryTds'))forced.add('tds');
  if(q.sourceType==='form16'&&q.key==='salary'&&active.filter(x=>x.type==='form16').length>1)forced.add('salary');
  const k=q.key==='salaryTds'?'tds':q.key;
  if(usable.includes(k)){
    missing.set(k,(missing.get(k)||'')+q.label+' · '+q.message+' ');
    if(/pension|inconsistent|conflict|differ|other employer|another employer|multiple|summary and rows/i.test(q.message))forced.add(k);
  }else if(/outside the relevant period/i.test(q.message))out.notes.push(q.label+' · '+q.message);
  else if(/Sale proceeds are not gains/i.test(q.message))out.notes.push(q.label+' · '+q.message);
  else ask(q.id,'One part needs a check',q.label+' · '+q.message,[['ok','I verified this separately']]);
 }

 for(const [activity,key,hint] of [
   ['job','salary','Add Form 16 Part B from each employer or confirm combined gross salary.'],
   ['bank','interest','Check your banks’ interest certificates. Include taxable savings and deposit interest.'],
   ['div','dividends','Include gross payouts before withholding. Check each broker and fund.'],
   ['options','fno','Use the net taxable F&O result from the trading report, excluding turnover.'],
   ['trade','business','Check the taxable business profit after expenses, separately from trading and freelance income.'],
   ['consulting','freelance','Check taxable professional profit after expenses, separately from other business income.']
 ])if(d.guide[activity]&&!missing.has(key)&&!known(home.records[key])&&!out.lines.some(x=>x.key===key&&x.kind!=='itr'))missing.set(key,hint);
 const stockPerk=tax('rsu','perquisite'),payrollPerk=tax('form16','perquisite')??tax('prefill','perquisite');
 if(stockPerk>0){
   if(payrollPerk===stockPerk){out.matches++;out.notes.push('Stock benefits match payroll. They were not added a second time.')}
   else if(!known(payrollPerk)||stockPerk>payrollPerk||payrollPerk>stockPerk){
    const a=ask('benefit','Are the stock benefits already in gross salary?',money(stockPerk)+' in the stock statement. '+(known(payrollPerk)?'Payroll shows '+money(payrollPerk)+' in total benefits. ':'')+'Other payroll benefits may explain differences. Never add the same benefit twice.',[['yes','Included in full'],['fix','I have the corrected gross salary']]);
    if(a==='fix'){missing.set('salary','Include all taxable stock benefits once.');forced.add('salary')}
   }
   if(!known(tax('form16','salary')??tax('prefill','salary')??home.records.salary))missing.set('salary','Include the taxable benefit in the verified gross salary total.');
 }
 const sales=total(['broker','rsu'],'saleProceeds')??tax('ais','saleProceeds');
 if(tax('ais','saleProceeds')>0&&known(total(['broker','rsu'],'saleProceeds'))&&sales!==tax('ais','saleProceeds')){
   ask('coverage','Does your report cover all sales?', 'Your statements show '+money(sales)+' in sales and AIS shows '+money(tax('ais','saleProceeds'))+'. Add any missing broker statements. Proceeds never count as gains.',[['ok','I checked all sales']]);
 }
 if((sales>0||d.guide.saleOfShares)&&!['stcg','ltcg','otherGains'].some(k=>known(total(['broker','rsu'],k))||known(home.records[k]))&&!active.some(f=>f.issues.some(i=>i.choices))){
   const kind=ask('sales','What did these sales produce?',(sales>0?money(sales)+' of proceeds cannot be used as profit. ':'')+'Add the tax report or check the cost and gain. For multiple categories, enter each in Income & tax.',[['stcg','111A short-term gain'],['ltcg','112A long-term gain'],['otherGains','Other confirmed slab-rate gain'],['zero','No taxable gain or loss']]);
   if(usable.includes(kind))missing.set(kind,'Use the gain after eligible cost and expenses. Never enter the entire sale amount.');
 }
 if(tax('ais','businessReceipts')>0&&!['business','freelance'].some(k=>known(home.records[k]))){
    const type=ask('receipts','What are these receipts for?',money(tax('ais','businessReceipts'))+' of receipts was reported. Taxable profit may differ.',[['business','Business'],['freelance','Freelance work'],['other','Already covered elsewhere']]);
    if(type==='business'||type==='freelance')missing.set(type,'Enter only the verified taxable profit, after eligible expenses.');
 }
 for(const k of usable){
   const before=home.records[k], filed=tax('itr',k);
   if(known(filed)){
     const prior=settle(k,[['Prior ITR',filed],['Already entered',home.filed[k]]],'filed_'+k);
     if(known(prior))out.filed[k]=prior;
   }
   const data=[];
   const bro=tax('broker',k), rsu=tax('rsu',k), emp=tax('form16',k==='tds'?'salaryTds':k);
   const statement=[['26AS',tax('26as',k)],['AIS / TIS',tax('ais',k)],['Prefill',tax('prefill',k)],['Prior statement',home.reported[k]]].filter(([,v])=>known(v));
   if(statement.length)reported[k]=statement[0][1];
   if(known(emp)){
    if(k==='oldDeductions'&&active.filter(f=>f.type==='form16'&&has(f,'salary')).length>1){
      forced.add(k);missing.set(k,'Deductions can repeat across employers. Verify the combined eligible amount.');
    }
    data.push(['Form 16',emp]);
   }
   if(known(bro)&&known(rsu)&&bro&&rsu){
     const amount=askValue('overlap_'+k,'Do both statements cover the same '+labels[k].toLowerCase()+'?', 'Broker '+money(bro)+' and stock plan '+money(rsu)+'. Use the combined figure only for distinct amounts.',[bro,rsu,bro+rsu],k);
     if(known(amount))data.push(['Investments',amount]);
   }else if(known(bro)||known(rsu))data.push(['Investments',bro||rsu||0]);
   if(known(before))data.push(['Your records',before]);
   data.push(...statement);
   let amount;
   if(forced.has(k)||!data.length&&missing.has(k)){
     amount=askValue('missing_'+k,'Confirm '+labels[k].toLowerCase(),missing.get(k)||'Check the total for the full financial year.',data.map(x=>x[1]),k);
   }else{
     amount=settle(k,data,'choice_'+k);
     if(missing.has(k))out.notes.push(missing.get(k));
   }
   if(known(amount)&&data.length+Number(missing.has(k))>0)raw[k]=amount;
 }
 if(!known(raw.tds)&&!known(home.records.tds)&&!out.questions.concat(out.done).some(q=>q.id.endsWith('_tds'))){
   const a=askValue('missing_tds','How much Indian tax was deducted?','Add Form 26AS or enter your verified TDS. Enter zero only if none was deducted.',[],'tds');
   if(known(a))raw.tds=a;
 }
 if(out.seen.rsu&&out.assets.length&&home.assets.length){
    const apply=ask('lots','Do these stock lots already appear in your worksheet?',out.assets.length+' imported entries and '+home.assets.length+' saved entries. Keep existing entries to avoid duplicates.',[['skip','Keep existing lots'],['append','Add these separate lots']]);
    if(apply!=='append')out.assets=[];
 }
 if(out.seen.rsu||out.seen.broker){
   if(out.lines.some(x=>x.kind==='rsu'&&x.key==='saleProceeds'&&x.amount>0)&&!out.questions.concat(out.done).some(q=>q.id==='sales')){
     ask('foreignSale','Is the stock sale accounted for?','Overseas share sales need a separate cost and holding-period check. No sale proceeds are added automatically.',[['yes','I verified the treatment and included the gain']]);
   }
 }
 for(const value of Object.values(raw))check(Number.isSafeInteger(value)&&Math.abs(value)<=1e12,'A combined figure exceeds the range of this worksheet.');
 return out;
}
function apply(d){
 const p=plan(d),inbox=d.inbox;
 check(!p.questions.length&&inbox.files.length,'Complete the open checks first.');
 const before=base(d);
 check(before.assets.length+p.assets.length<=250,'Reduce the number of imported holdings before applying.');
 inbox.owned=[];
 for(const group of groups){
   d[group]=before[group];
   for(const [key,value] of Object.entries(p[group])){
     if(value===before[group][key])continue;
     inbox.owned.push({group,key,value,before:d[group][key]});d[group][key]=value;
   }
 }

 d.assets=[...before.assets,...p.assets.map(lot)];
 inbox.lots=p.assets.map(lot);inbox.hold=p.hold;inbox.applied=true;
 d.profile=p.profile;
 d.checks.data=d.checks.utility=false;
 d.guide.step='4';
}
globalThis.TaxMatch=Object.freeze({types,labels,blank,parse,hash,add,plan,apply,base,restore,checkYear});
})();
