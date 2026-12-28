// Calendar-year cross-checks only. Do not add custody, equity and broker
// records together. They can be different views of the very same payment.
(()=>{
 'use strict';
 const flow=new Set(['dividend','interest','sale']);
 const key=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
 const company=v=>key(String(v||'').toUpperCase().replace(/\bINCORPORATED\b/g,'INC').replace(/\bCORPORATION\b/g,'CORP').replace(/\bLIMITED\b/g,'LTD'));
 const nation=v=>{
   const n=key(v);
   return ['UNITEDSTATES','UNITEDSTATESOFAMERICA','USA','US','840','2US'].includes(n)?'US':n;
 };
 // Provider names are hints for the broker cross-check only. A group of
 // companies may contain several different reporting institutions.
 const broker=v=>{
   const n=key(v);
   return /^(?:FIDELITY(?:INVESTMENTS|BROKERAGESERVICES|STOCKPLANSERVICES|NETBENEFITS)?(?:LLC|INC)?|NETBENEFITS)$/.test(n)?'Fidelity':
      /^(?:MORGANSTANLEY(?:SMITHBARNEY|ATWORK)?(?:LLC|INC|NA)?|ETRADE(?:SECURITIES)?(?:LLC)?|SHAREWORKS)$/.test(n)?'Morgan Stanley':'';
 };
 const finite=v=>Number.isFinite(v)&&Math.abs(v)<1e14;
 const rupees=e=>finite(e.inr)?e.inr:e.currency==='INR'&&finite(e.amount)?e.amount:null;
 const number=(x,unit='INR')=>(unit==='INR'?'₹':unit+' ')+x.toLocaleString('en-IN',{maximumFractionDigits:6});
 const equal=(a,b,unit)=>unit==='INR'?Math.round(a)===Math.round(b):Math.abs(a-b)<1e-6;
 const balance=e=>['bank','custody','equity'].includes(e.kind)||e.kind==='other'&&/\baccount balance\b/i.test(e.ref);
 const add=(map,k,v)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(v)};
 const increment=(map,k)=>map.set(k,(map.get(k)||0)+1);
 const institutionScope=e=>company(e.institution)+'|'+nation(e.country);
 const mode=e=>balance(e)?'balance':e.kind;
 function review(b,incomplete=false,uncertainProviders=new Set()){
   const rows=b.rows.filter(row=>row.track==='exchange');
   if(!rows.length)return;
   const itr=b.chosen?.itr;
   const partial=incomplete||!!itr?.warnings?.length;
   const books=new Map(),sources=new Map(),balances=new Map(),reported=new Map(),evidence=new Map(),holdings=new Map();
   // Index each relevant cell once. The provider check never consumes the
   // parallel income-track row for a broker transaction.
   for(const row of b.rows){
     if(row.track!=='fa'||!flow.has(row.ev.kind))continue;
     const e=row.ev,p=broker(e.provider);
     if(!p||!e.date?.startsWith(b.fy+'-'))continue;
     const id=p+'|'+e.kind;
     add(books,id,e);
     for(const name of new Set([e.issuer,e.symbol].map(company).filter(Boolean)))add(books,id+'|'+name,e);
   }
   for(const {ev:e} of rows){
     if(e.year!==b.fy)continue;
     const p=broker(e.institution);
     if(balance(e)&&e.kind!=='equity')increment(balances,p);
     if(flow.has(e.kind))increment(sources,p+'|'+e.kind);
     increment(reported,institutionScope(e)+'|'+mode(e));
     if(e.issuer)increment(reported,'issuer|'+company(e.issuer)+'|'+nation(e.country)+'|'+mode(e));
   }
   for(const a of itr?.entries||[]){
     if(a.schedule!=='FA'||!nation(a.country))continue;
     const group=/\bA1\b/i.test(a.ref)?'A1':/\bA2\b/i.test(a.ref)?'A2':/\bA3\b/i.test(a.ref)?'A3':
         a.kind==='asset'?'A3':'';
     if(!group)continue;
     for(const name of new Set([a.issuer,group==='A3'?a.symbol:''].map(company).filter(Boolean))){
       const id=group+'|'+name+'|'+nation(a.country);
       if(a.kind==='asset'||a.kind==='account')add(holdings,id,a);
       if(flow.has(a.kind))add(evidence,id+'|'+a.kind,a);
     }
   }
   const cache=new Map();
   function brokerCheck(e){
     if(!flow.has(e.kind))return {};
     const p=broker(e.institution);
     if(!p)return {text:'Check the annual payment against the institution’s own statement.'};
     const id=p+'|'+e.kind;
     const events=books.get(id+(e.issuer?'|'+company(e.issuer):''));
     if(!events?.length)return {text:'No comparable '+p+' activity found for this calendar year.'};
     if(partial||uncertainProviders.has(p)||sources.get(id)>1||balances.get(p)>1)return {text:p+' activity is available. Check individual accounts and possible overlaps before comparing totals.',uncertain:true};
     // One institution, one source file and one comparable currency. A
     // corporate relationship or matching name cannot prove account identity.
     const refs=events.slice(0,2).map(t=>[t.file,t.ref].filter(Boolean).join(' · '));
     const doubtful={text:'Check '+p+' account coverage and currencies before comparing this amount.',uncertain:true,refs};
     if(!e.country||!events[0].file||new Set(events.map(t=>t.file)).size>1||
        events.some(t=>t.country&&nation(e.country)!==nation(t.country)))return doubtful;
     const unit=e.currency&&finite(e.amount)&&events.every(t=>t.currency===e.currency&&finite(t.amount))?e.currency:'INR';
     const read=t=>unit==='INR'?rupees(t):t.amount;
     const expected=read(e);
     if(!finite(expected)||events.some(t=>!finite(read(t))))return doubtful;
     const total=events.reduce((s,t)=>s+read(t),0);
     if(!finite(total))return doubtful;
     const same=equal(total,expected,unit);
     return {same,refs,text:p+' activity totals '+number(total,unit)+(same?', in line with the annual report.':' versus '+number(expected,unit)+' reported. Check the period and account coverage.')};
   }
   function compare(e){
     const p=brokerCheck(e);
     const result=(state,what,refs=[])=>({state,text:[what,p.text].filter(Boolean).join(' '),
       refs:[...new Set([...refs.map(x=>x.ref),...(p.refs||[])].filter(Boolean))].slice(0,4)});
     if(!itr)return result('waiting',b.returns?.length?'Choose the applicable filed return.':'Add the complete return for this year.');
     if(['NR','RNOR'].includes(b.residence))return result('outside','Schedule FA generally does not apply for this status. Check taxable income separately.');
     if(!e.country)return result('review','Confirm the reporting country before comparing Schedule FA.');
     if(!balance(e)&&!flow.has(e.kind))return result('review','Confirm the nature of this payment in the underlying statement.');
     const groups=e.kind==='equity'?['A3']:e.kind==='bank'?['A1']:e.kind==='custody'?['A2']:e.issuer?['A3']:['A1','A2'];
     const issuer=groups[0]==='A3';
     const party=company(issuer?e.issuer:e.institution);
     if(!party)return result('review',issuer?'Identify the company before comparing the equity row in FA A3.':'Identify the financial institution and check FA A1 or A2.');
     const scope=issuer?'issuer|'+party+'|'+nation(e.country):institutionScope(e);
     const ids=groups.map(g=>g+'|'+party+'|'+nation(e.country));
     const present=ids.filter(id=>holdings.has(id));
     const label=issuer?'FA A3':groups.length===1?'FA '+groups[0]:'FA A1 or A2';
     if(!present.length)return result('review','No clear '+label+' name and country match. Check alternate names and the full schedule.');
     const id=present[0],base=holdings.get(id),section='FA '+id.slice(0,2);
     if(present.length>1||base.length!==1||reported.get(scope+'|'+mode(e))>1)
       return result('review','Multiple records could refer to this '+(issuer?'security':'account')+'. Check each one separately.',base.slice(0,2));
     const linked=balance(e)?base:evidence.get(id+'|'+e.kind)||[];
     const title=section+' lists the '+(issuer?'issuer':'institution')+' and country.';
     const expected=rupees(e);
     if(partial||p.uncertain||p.same===false){
       const detail=linked.length===1&&finite(linked[0].amount)&&finite(expected)?' Return '+number(linked[0].amount)+' vs report '+number(expected)+'.':'';
       return result('review',title+detail+' Verify account coverage and outstanding file checks.',base);
     }
     if(linked.length>1)return result('review',title+' Several amounts could apply. Verify the individual entries.',base);
     if(!finite(expected)||!finite(linked[0]?.amount)){
       const hint=!finite(expected)||balance(e)?'Check the rupee value before comparing amounts.':'Check the payment in the original statement. A balance alone does not establish income.';
       return result('listed',title+' '+hint,base);
     }
     const found=linked[0].amount;
     if(equal(expected,found,'INR'))return result('total',title+' Both show '+number(found)+' to the nearest rupee. This is an annual check only.',linked);
     // A positive report and an explicit zero for the same named annual
     // flow are stronger evidence than a missing field or valuation variance.
     const gap=b.residence==='ROR'&&flow.has(e.kind)&&p.same===true&&expected>=1&&found===0;
     return result(gap?'gap':'review',title+' Return '+number(found)+' vs report '+number(expected)+'. Check the account and valuation before drawing conclusions.',linked);
   }
   for(const row of rows){
     const e=row.ev;
     if(e.year!==b.fy){Object.assign(row,{state:'review',text:'Confirm the calendar year in the original report.',refs:[]});continue}
     const token=JSON.stringify([e.kind,mode(e),institutionScope(e),company(e.issuer),e.currency,e.amount,e.inr]);
     if(!cache.has(token))cache.set(token,compare(e));
     Object.assign(row,cache.get(token));
   }
 }
 globalThis.FastGovernment=Object.freeze({review});
 if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.FastGovernment;
})();
