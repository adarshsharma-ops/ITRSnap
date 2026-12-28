// Schedule evidence from a single filed-return export. Never infer an omission,
// tax residency or taxpayer identity from a heading or broker name.
// https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-08/ITR-2_2026_Main_V1.2.json
// https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-07/ITR-3_2026_Main_V1.1.json
(()=>{
 'use strict';
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const str=x=>typeof x==='string'||typeof x==='number'?String(x).trim():'';
 const key=x=>str(x).toLowerCase().replace(/[^a-z0-9]/g,'');
 // Whitelisted paths only. Ignore associated people's identities, previous
 // returns, filenames, feedback text, account numbers and employer details.
 function fields(row){
   const map=Object.create(null);
   if(object(row))for(const [k,v] of Object.entries(row)){
     const name=key(k);
     map[name]=Object.hasOwn(map,name)?undefined:v;
   }
   return (...names)=>{
     const hits=names.filter(k=>Object.hasOwn(map,k));
     return hits.length===1?map[hits[0]]:undefined;
   };
 }
 function amount(v){
   if(typeof v==='string'){
     let s=str(v).replace(/^(?:INR|Rs\.?|₹)\s*/i,'');
     if(!/^(?:-?\d+|-?\d{1,3}(?:,\d{3})+|-?\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,6})?$/.test(s))return null;
     v=Number(s.replace(/,/g,''));
   }
   return Number.isFinite(v)&&Math.abs(v)<1e14?v:null;
 }
 function date(v){
   const s=str(v);
   const a=/^(\d{4})[-/](\d\d?)[-/](\d\d?)$/.exec(s), b=/^(\d\d?)[-/](\d\d?)[-/](\d{4})$/.exec(s);
   if(!a&&!b)return '';
   const [y,m,d]=a?a.slice(1):b.slice(1).reverse();
   const iso=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');
   return Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().startsWith(iso)?iso:'';
 }
 function safe(v){
   const s=str(v).replace(/\s+/g,' ');
   return s.length<=120&&!/^(?:N\/?A|NIL|NONE|GRAND TOTAL|TOTAL|NULL|NOT APPLICABLE)$/i.test(s)&&/[a-z]/i.test(s)&&!/[<>@=]|[a-z]{5}\d{4}[a-z]|\d{5}|(?:\d[\s-]*){7}|\b(?:acct|account|pan)\b/i.test(s)?s:'';
 }
 function place(v){
   const x=str(v).replace(/^\d{1,4}\s*[-:]\s*/,'').replace(/\s*[-:]\s*\d{1,4}$/,'');
   if(/^(?:US|USA|UNITEDSTATES(?:OFAMERICA)?)$/.test(key(x).toUpperCase())||x==='840')return 'US';
   return safe(x).toUpperCase();
 }
 const empty=()=>({fa:false,fsi:false,os:false,cg:false,salary:false});
 function parse(doc){
   const result={fy:null,returns:false,pan:'',entries:[],coverage:empty(),warnings:[]};
   const warnings=new Set(), years=new Set(), pans=new Set(), invalid=new Set();
   const warn=msg=>warnings.add(msg);
   let malformedYear=false, overflow=false;
   function year(value,isAY){
     const match=/^(?:(AY|FY)\s*[:.-]?\s*)?(20\d\d)(?:\s*[-–—/]\s*(20\d\d|\d\d))?$/i.exec(str(value));
     if(!match||match[1]&&match[1].toLowerCase()!==(isAY?'ay':'fy')||match[3]&&Number(match[3].slice(-2))!==(Number(match[2])+1)%100){
       malformedYear=true;return;
     }
     years.add(Number(match[2])-Number(isAY));
   }
   function pan(value){
     if(/^[a-z]{5}\d{4}[a-z]$/i.test(str(value)))pans.add(str(value).toUpperCase());
   }
   function markWrong(code){
     invalid.add(code);
     warn('Some Schedule '+(code==='salary'?'S':code.toUpperCase())+' rows could not be read. Check the original before treating any item as missing.');
   }
   function emit(schedule,kind,ref,n,extra={},aggregate=true){
     if(result.entries.length>=5000){overflow=true;return}
     if(n===null&&kind!=='asset'&&kind!=='account')return;
     result.entries.push({schedule,kind,ref,aggregate,amount:n,quantity:null,date:'',symbol:'',issuer:'',country:'',...extra});
   }
   function identity(g){
     const symbol=safe(g('symbol','ticker','stocksymbol','tickersymbol')).toUpperCase();
     const issuer=safe(g('nameofentity','entityname','companyname','nameofcompany','issuer','issuername','entity','company','nameofissuer','securityname'));
     const country=place(g('countryname','country','countrynameandcode')??g('countrycodeexcludingindia','countrycode'));
     return {symbol:/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol)?symbol:'',issuer,country};
   }
   function assetRow(g,kind,ref){
     const a3=kind==='A3',bank=kind==='A1',id=identity(g);
     if(!a3)id.issuer=safe(g('financialinstname','nameofinstitution','bankname','financialinstitutionname','nameoffinancialinstitution','custodian','institution'));
     if(!id.issuer&&!id.symbol){if(a3)markWrong('fa');else warn('Review the unreadable account in Schedule FA.');return}
     const rawDate=a3?g('interestacquiringdate','dateofacquisition','dateofacquiringinterest','acquisitiondate','acquireddate','date'):g('accopendate','accountopeningdate','dateofopening','date');
     const day=date(rawDate);
     if(rawDate!=null&&str(rawDate)&&!day)warn('Check the acquisition or opening date in Schedule FA.');
     const number=g('quantity','numberofshares','shares','qty');
     const balance=g('closingbalance','closingvalue','closingbalanceinr','closingvalueinr');
     const quantity=amount(number),closing=amount(balance);
     if(str(balance)&&closing===null||str(number)&&quantity===null)warn('Check the INR closing value and quantity in Schedule FA. Some cells could not be read.');
     emit('FA',a3?'asset':'account',ref,closing,{...id,date:day,quantity},false);
     if(a3)result.coverage.fa=true;
     const gross=g('totgrossamtpaidcredited','grossamtpaidcredited','totalgrossamountpaidcredited','totalgrossamountpaidcreditedwithrespecttotheholdingduringtheperiod','grosscredits','grossamountpaidcredited','grossamountpaidcreditedduringtheperiod');
     const nature=key(g('natureofamount','nature'));
     const labels={i:'interest',interest:'interest',d:'dividend',dividend:'dividend',s:'sale'};
     const label=Object.hasOwn(labels,nature)?labels[nature]:'';
     for(const [field,value] of [
       [bank?'interest':a3?'credit':label||'credit',bank?g('intrstaccured','interestearned','interestaccrued'):gross],
       ['sale',g('totgrossproceeds','totalgrossproceeds','grossproceeds','totalgrossproceedsfromsaleorredemptionofinvestmentduringtheperiod','saleproceeds','grossproceedsfromsale')],
       ['dividend',g('grossdividend','dividend','dividends','dividendgross')]
     ]){
       if(value==null||value==='')continue;
       const n=amount(value);
       if(n===null){markWrong('fa');continue}
       if(n!==0||a3||field!=='credit')emit('FA',field,ref,n,id);
     }
   }
   const bySchedule={FA:'fa',FSI:'fsi',OS:'os',CG:'cg',S:'salary'};
   function incomeRow(g,schedule,ref,table=false){
     const id=identity(g);
     const day=date(g('date','paymentdate','dateofreceipt','dividenddate','crediteddate','dateofpayment','transactiondate','saledate','dateofsale','dateoftransfer'));
     const code=bySchedule[schedule];
     let seen=false;
     function add(kind,value,forceTotal=false){
       if(value==null||value==='')return;
       const n=amount(value);
       if(n===null){markWrong(code);return}
       seen=true;
       const aggregate=forceTotal||!table||!day||!(id.issuer||id.symbol);
       emit(schedule,kind,ref,n,{...id,date:day},aggregate);
     }
     if(schedule==='FSI'){
       for(const [name,kind] of [['incfromsal','salary'],['inccapgain','gain'],['incothsrc','other']]){
         const part=g(name);
         if(part!==undefined)add(kind,object(part)?fields(part)('incfrmoutsideind'):part,true);
       }
     }
     if(schedule==='OS'||schedule==='FSI'){
       add('dividend',g('dividendgross','grossdividend','dividends','dividend','dividendincome','grossdividends','dividendamount'));
       add('interest',g('interestgross','grossinterest','interest','interestincome','interestamount'));
     }
     if(schedule==='CG'||schedule==='FSI'){
       add('gain',g('capitalgains','capitalgain','gain','taxablegain','totalscapitalgains','totalcapitalgains','totschedulecgfor23','totschedulecg','totschedulecgfor24','totschedulecgfor25')??g('sumofcgincm'));
       if(schedule==='CG')add('sale',g('grossproceeds','grosssaleproceeds','fullvalueofconsideration','saleproceeds'));
     }
     if(schedule==='S')add('salary',g('totalgrosssalary','grosssalary','perquisites','taxableperquisite'));
     if(!seen&&table){
       const category=key(g('type','incometype','natureofincome','headofincome','particulars','nature'));
       const kinds={dividend:'dividend',dividends:'dividend',interest:'interest',othersources:'other',incomefromothersources:'other',capitalgains:'gain',salary:'salary',salaries:'salary'};
       if(Object.hasOwn(kinds,category))add(kinds[category],g('grossamount','grossincome','incomefromoutsideindia','incfrmoutsideind','amount'));
     }
     if(!seen)markWrong(code);else result.coverage[code]=true;
   }
   function list(raw,section,label,action){
     if(raw===undefined)return;
     const rows=Array.isArray(raw)?raw:object(raw)&&Object.keys(raw).length?[raw]:null;
     if(!rows){markWrong(section);return}
     if(!rows.length&&(section!=='fa'||label==='FA A3'))result.coverage[section]=true;
     if(rows.length>5000){overflow=true;return}
     for(let i=0;i<rows.length;i++){
       if(!object(rows[i])){markWrong(section);continue}
       action(fields(rows[i]),label+' '+(i+1));
     }
   }
   function jsonReturn(root){
     if(!object(root))return;
     const wrapper=fields(root)('itr');
     const forms=obj=>object(obj)?Object.keys(obj).filter(k=>/^itr[1-7]$/.test(key(k))):[];
     const body=wrapper===undefined?root:wrapper;
     const names=forms(body);
     if(!names.length)return;
     result.returns=true;
     if(names.length!==1||wrapper!==undefined&&forms(root).length||Object.keys(root).some(k=>/^(?:prefill|prefilleddata|form24q|ais|form26as)$/.test(key(k)))){
       warn('Multiple return forms or a prefill mixed with a return. Supply one complete ITR at a time.');return;
     }
     const form=body[names[0]], get=fields(form), id=key(names[0]);
     for(const group of [root,body,form,get('form'+id),get('header'),get('metadata'),fields(root)('metadata')]){
       if(object(group))for(const [k,v] of Object.entries(group)){
         if(/^(?:ay|assessmentyear|assessmentyr|asstyear)$/.test(key(k)))year(v,true);
         if(/^(?:fy|financialyear|finyear)$/.test(key(k)))year(v,false);
       }
     }
     for(const group of [form,get('partagen1'),get('partagen'),get('parta')])pan(fields(fields(group)('personalinfo'))('pan'));
     const nested=fields(get('schedules'));
     const schedule=name=>get(name)??nested(name);
     const raw=schedule('schedulefa'), fa=fields(raw);
     const a3=fa('dtlsforeignequitydebtinterest','detailsforeignequitydebtinterest','foreignequitydebtinterest','a3','foreignequityanddebtinterest');
     if(raw!==undefined&&a3===undefined)warn('No readable Schedule FA A3 table. An absent table does not establish an omission.');
     list(fa('detailsforiegnbank','detailsforeignbank','a1'),'fa','FA A1',(g,r)=>assetRow(g,'A1',r));
     list(fa('dtlsforeigncustodialacc','detailsforeigncustodialaccount','a2'),'fa','FA A2',(g,r)=>assetRow(g,'A2',r));
     list(a3,'fa','FA A3',(g,r)=>assetRow(g,'A3',r));
     const fsi=schedule('schedulefsi');
     if(fsi!==undefined){
       const rows=Array.isArray(fsi)?fsi:fields(fsi)('schedulefsidtls','schedulefsidetails','fsidetails');
       if(rows===undefined)markWrong('fsi');
       list(rows,'fsi','FSI',(g,r)=>incomeRow(g,'FSI',r));
     }
     for(const [code,label] of [['OS','scheduleos'],['S','schedules'],['CG','schedulecgfor23'],['CG','schedulecg'],['CG','schedulecgfor24'],['CG','schedulecgfor25']]){
       if(code==='S'&&get(label)===undefined)continue;
       const data=schedule(label);
       if(data===undefined)continue;
       // 'Schedules' (a wrapper for multiple schedules) normalises to
       // the same key as 'ScheduleS'. It is not itself salary evidence.
       if(code==='S'&&object(data)&&Object.keys(data).some(k=>/^schedule/.test(key(k))))continue;
       const amounts=code==='OS'?(fields(data)('incoththanownracehorse')??data):data;
       const detail=fields(amounts)('transactions','details','incomedetails');
       if(Array.isArray(amounts)||Array.isArray(detail)){
         const rows=Array.isArray(amounts)?amounts:detail;
         if(rows.length)list(rows,bySchedule[code],code,(g,r)=>incomeRow(g,code,r,true));
         else markWrong(bySchedule[code]);
       }else incomeRow(fields(amounts),code,code+' total');
     }
   }
   function printedReturn(doc){
     const text=typeof doc?.text==='string'?doc.text:'';
     if(!/^[\t ]*(?:(?:indian\s+)?income[\s-]*tax\s+return\b|(?:form\s+|filed\s+)?itr\s*-?\s*[1-7]\b|filed\s+itr\b)/im.test(text.slice(0,6000)))return;
     if(/\b(?:ITR[\s-]*V\b|INCOME TAX RETURN ACKNOWLEDGEMENT|ANNUAL INFORMATION STATEMENT|FORM 26AS)\b/i.test(text.slice(0,1200)))return;
     result.returns=true;
     const re=/\b(financial[ \t]*year|assessment[ \t]*year|[af]\.?\s?y\.?)\s{0,8}[:=|^,"'-]?\s{0,8}(20\d\d(?:[ \t]*[-–—/][ \t]*(?:20)?\d\d)?)(?!\w|[ \t]*[-–—/][ \t]*\d)/ig;
     for(const [,name,value] of text.matchAll(re))year(value,/^a/i.test(name));
     for(const [,value] of text.slice(0,5000).matchAll(/^[ \t]*(?:[a-z]?\d+[.)]?\s+)?(?:assessee['’]?s\s+)?pan\s{0,4}[:=-]?\s{0,4}([a-z]{5}\d{4}[a-z])\b/gim))pan(value);
     const tables=Array.isArray(doc.tables)&&doc.tables.length?doc.tables:[{rows:text.split(/\r?\n|\f/).map(l=>l.split(/\t|\s*\|\s*| {2,}/))}];
     let section='',sub='',count=0;
     const schedule=/^(?:\d+[.)]?\s*)?schedule[\s:-]*(fsi|fa|cg|os|s)\b/i;
     for(let t=0;t<tables.length;t++){
       const rows=tables[t]?.rows;
       if(!Array.isArray(rows))continue;
       let header=null,used=false;
       for(let i=0;i<rows.length;i++){
         if(++count>100000){overflow=true;return}
         if(!Array.isArray(rows[i])||rows[i].length>128)continue;
         const row=rows[i].map(str);
         if(!row.some(Boolean))continue;
         const line=row.join(' ').trim();
         const m=schedule.exec(line);
         if(m||/^schedule\b/i.test(line)){
           section=m?m[1].toUpperCase():'';sub='';header=null;
         }
         if(!section)continue;
         if(section==='FA'&&/^[B-G][.) -]+(?:details|financial|foreign|accounts|other|immovable)/i.test(line)){section='';header=null;continue}
         const code=bySchedule[section];
         if(section==='FA'){
           const part=/^(?:schedule\s*fa[\s:–-]*)?a\s*[-.]?\s*([1-6])\b/i.exec(line);
           if(part){sub='A'+part[1];header=null}
           if(sub==='A3'&&/^(?:(?:schedule\s*fa[\s:–-]*)?a\s*[-.]?\s*3\s*[:–-]?\s*)?(?:nil|none|no records(?: found)?)\.?$/i.test(line)){result.coverage.fa=true;continue}
           if(sub&& !['A1','A2','A3'].includes(sub))continue;
         }
         if(m)continue;
         const cols=row.map(v=>key(v).replace(/(?:inrupees|inrs|ininr|inr|rs)$/,''));
         const identityCol=cols.some(c=>/^(?:companyname|company|entity|nameofentity|entityname|issuer|issuername|symbol|ticker|securityname|nameoffinancialinstitution|financialinstname|financialinstitutionname|bankname|countryname|country)$/.test(c));
         const valueCol=cols.some(c=>/^(?:date|dateofacquisition|interestacquiringdate|dateofacquiringinterest|closingbalance|closingvalue|grossamount|quantity|amount|incomefromoutsideindia|dividend|dividendincome|dividends|grossdividends?|grossinterest|interest|capitalgains?|grossproceeds|saleproceeds|grosssalary|interestincome|taxablegain)$/.test(c));
         if(identityCol&&valueCol){
           header=null;used=false;
           if(/\b(?:USD|GBP|EUR|CAD|AUD|currency)\b|[$€£]/i.test(line)||cols.some(c=>!c)||new Set(cols).size!==cols.length){markWrong(code);continue}
           header=cols;continue;
         }
         if(!header)continue;
         if(/^(?:grand\s+)?total\b|^page\s+\d+/i.test(line)){header=null;continue}
         if(row.length!==header.length){
           if(!used||/\d/.test(line))markWrong(code);
           header=null;continue;
         }
         if(!used&&row.every((v,j)=>v==='('+String(j+1)+')'||v===String(j+1)))continue;
         const record=fields(Object.fromEntries(header.map((h,j)=>[h,row[j]])));
         const ref=section+(section==='FA'?' '+(sub||'A3'):'')+' p'+(t+1)+' row '+(i+1);
         if(section==='FA')assetRow(record,sub||'A3',ref);
         else incomeRow(record,section,ref,true);
         used=true;
       }
     }
     if(/\bschedule[\s:-]*fa\b/i.test(text)&&!result.coverage.fa)warn('Only part of Schedule FA was readable. Use the complete filed JSON to compare shares.');
   }
   if(doc?.json!=null)jsonReturn(doc.json);
   else printedReturn(doc);
   if(!result.returns)return result;
   if(years.size===1&&!malformedYear)result.fy=[...years][0];
   else warn('The return year is missing or inconsistent. Supply one return with a clear assessment year.');
   if(pans.size===1)result.pan=[...pans][0];
   if(overflow)warn('This return has too many rows to review reliably. Check the original.');
   if(pans.size>1)warn('Conflicting taxpayer identities. Keep each person’s records separate.');
   if(result.fy===null||pans.size>1||overflow){
     result.fy=null;result.coverage=empty();result.entries=[];
   }
   for(const k of invalid)result.coverage[k]=false;
   if(result.fy!==null&&!result.entries.length&&!Object.values(result.coverage).some(Boolean))
     warn('No readable foreign share or income rows. Try the full filed ITR JSON or check the schedules manually.');
   result.warnings=Array.from(warnings);
   return result;
 }
 globalThis.FastITR=Object.freeze({parse});
 if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.FastITR;
})();
