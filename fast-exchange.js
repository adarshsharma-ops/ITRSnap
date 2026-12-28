// Compliance Portal, Reports > Foreign Assets Information (FAI).
// These are calendar-year summaries, never dated trades or a tax assessment.
// https://expatorbit.com/articles/foreign-assets-information-report-itr-guide/
(()=>{
 'use strict';
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const str=x=>typeof x==='string'||typeof x==='number'?String(x).trim():'';
 const key=x=>str(x).toLowerCase().replace(/[^a-z0-9]/g,'');
 const title=/\b(?:foreign\s+assets?\s+information(?:\s+report)?|foreign\s+financial\s+account\s+information|(?:CRS|FATCA|AEOI)(?:\s*[/&-]\s*(?:CRS|FATCA|AEOI))?\s+(?:report|statement|information|data|details)|automatic\s+exchange\s+of\s+information)\b/i;
 const short=/\b(?:FATCA|CRS|AEOI|FAI)\b/i;
 function name(s){
   s=str(s).replace(/\s+/g,' ');
   return s.length<=120&&/[a-z]/i.test(s)&&!/[<>@=]|[a-z]{5}\d{4}[a-z]|\d{4}|(?:\d[\s-]*){5}|\b(?:acct|a\/c|account|pan|tsn|total|na|nil|none)\b/i.test(s)?s:'';
 }
 function place(s){
   const v=name(str(s).replace(/^\d{1,3}\s*[-:]\s*/,'').replace(/\s*[-:]\s*\d{1,3}$/,''));
   return /^(?:us|usa|unitedstates(?:ofamerica)?)$/.test(key(v))?'US':v.toUpperCase();
 }
 const year=x=>+(/^(?:(?:calendar\s*year|reporting\s*year|c\.?\s*y\.?)\s*[:-]?\s*)?(20\d\d)$/i.exec(str(x))?.[1]||0);
 const currency=x=>/^[a-z]{3}$/i.test(str(x))?str(x).toUpperCase():/^(?:₹|Indian Rupees?|Rs\.?)$/i.test(str(x))?'INR':'';
 function money(value){
   const s=str(value).replace(/^(?:INR|Rs\.?|₹)\s*/i,'');
   return /^(?:-?\d{1,14}|-?\d{1,3}(?:,\d{3}){1,4}|-?\d{1,2}(?:,\d{2}){1,4},\d{3})(?:\.\d{1,6})?$/.test(s)?Number(s.replace(/,/g,'')):null;
 }
 const amounts=['dividend','interest','sale','other','balance','amount'];
 const fields={
   year:['calendaryear','calendaryearcy','reportingyear','cy','reportableyear'],
   country:['countryname','country','reportingcountry','countrycode','jurisdiction','reportingjurisdiction','countryofreporting','reportingcountryname'],
   institution:['institution','institutionname','nameofinstitution','reportingentity','reportingentityname','financialinstitution','financialinstitutionname','financialinstitutionnamereportingentityname','reportingfinancialinstitution','reportingfinancialinstitutionname','nameoffinancialinstitution','nameofreportingfinancialinstitution','reportingfi','bankname','nameofbank'],
   issuer:['issuer','issuername','companyname','entityname','nameofentity','nameofissuer','securityname'],
   currency:['currency','currencycode','reportedcurrency','currencyreported','incomecurrency','paymentcurrency','originalcurrency','currencyofincome','foreigncurrency','currencyofincomepayments','reportedcurrencycode'],
   balanceCurrency:['accountbalancecurrency','balancecurrency','currencyofaccountbalance'],
   account:['accounttype','typeofaccount','assettype','typeofasset','natureofaccount'],
   type:['incometype','typeofincome','typeofpayment','paymenttype','transactiontype','natureofpayment','natureofamount','natureofincome','informationtype','typeofinformation','category','particulars'],
   amount:['amount','reportedamount','amountreported','grossamount','amountinreportedcurrency','paymentamount','value'],
   dividend:['dividend','dividends','dividenda','dividendincome','grossdividend','dividendamount','dividendpaid'],
   interest:['interest','interestb','interestincome','grossinterest','interestamount','interestpaid'],
   sale:['grossproceeds','grossproceedsc','grosssaleproceeds','saleproceeds','grossproceedsfromsale','grossproceedsfromsaleorredemption','grossproceedsredemptions'],
   other:['otherpayments','otherpayment','anyotherpayment','anyotherpayments','otherpaymentsd','anyotherpaymentsd','otherincome'],
   balance:['accountbalance','accountbalanceinreportedcurrency','accountbalanceorvalue','closingbalance','accountvalue','balance','closingvalue','accountbalancevalue','yearendbalance'],
   pan:['pan','taxpayerpan','permanentaccountnumber','permanentaccountnumberpan','panoftaxpayer']
 };
 const aliases=new Map(Object.entries(fields).flatMap(([k,vs])=>vs.map(v=>[v,k])));
 function field(x){
   let k=key(x);
   if(aliases.has(k))return aliases.get(k);
   if(/^currencyinwhich(?:incomepayments|incomeorpayments|incomeandpayments)arereported/.test(k))return 'currency';
   if(/^(?:inr|inindianrupeesinr|inindianrupees|inrequivalent|inramount)$/.test(k))return 'amountInr';
   const inr=/inr$|inindianrupees$/.test(k)||str(x).includes('₹');
   k=k.replace(/(?:ininr|inr|inindianrupees|inreportedcurrency|inforeigncurrency|reportedcurrency)$/,'');
   const v=aliases.get(k);
   return amounts.includes(v)?v+(inr?'Inr':''):'';
 }
 const accountKind=x=>/^(?:bank|bankaccount|depository|depositoryaccount|depositaccount|savingsaccount)$/.test(key(x))?'bank':
    /^(?:custodial|custody|brokerage|custodialaccount|custodyaccount|brokerageaccount)$/.test(key(x))?'custody':
    /^(?:equity|equityinterest|shares|stock|foreignequity|security|equitydebtinterest)$/.test(key(x))?'equity':'';
 const isAmount=k=>amounts.includes(k.replace(/Inr$/,''));
 function parse(doc){
   const out={recognized:false,records:[],warnings:[],pan:''}, warnings=new Set(),pans=new Set(),years=new Set();
   const warn=msg=>warnings.add(msg);
   const ambiguous=()=>warn('Check the original report. Some headings, rows or currencies could not be aligned safely.');
   function rememberPan(v){if(/^[a-z]{5}\d{4}[a-z]$/i.test(str(v)))pans.add(str(v).toUpperCase())}
   function metadata(s){
     for(const [,v] of s.matchAll(/\b(?:calendar\s*year(?:\s*\(c\.?y\.?\))?|reporting\s*year|c\.?\s*y\.?)\s{0,8}[:=-]?\s{0,8}(20\d\d)(?!\d|\s*[-–/]\s*\d)/ig))years.add(+v);
     for(const [,v] of s.matchAll(/\b(?:pan|permanent account number(?:\s*\(PAN\))?)\s{0,6}[:=-]?\s{0,6}([a-z]{5}\d{4}[a-z])\b/ig))rememberPan(v);
   }
   let bad=false;
   const groups=[];
   function queue(row,ref){
     rememberPan(row.pan);
     if(groups.length>=5000){bad=true;return}
     groups.push({row,ref});
   }
   function convert(row,ref){
     const y=year(row.year)||(str(row.year)===''&&years.size===1?[...years][0]:0);
     if(!y||years.size&&(!years.has(y)||years.size>1&&!year(row.year))){
       warn('Check the calendar year. Missing or conflicting years were skipped. A financial year is not a calendar year.');return;
     }
     const institution=name(row.institution),issuer=name(row.issuer),country=place(row.country);
     if(!institution&&!issuer&&!country){ambiguous();return}
     const account=accountKind(row.account)||accountKind(row.type);
     const typed=field(row.type);
     const values=new Map();
     for(const k of amounts){
       const raw=row[k],rupees=row[k+'Inr'];
       if(!str(raw)&&!str(rupees))continue;
       const label=k==='amount'?accountKind(row.type)?'balance':typed:k;
       if(!amounts.includes(label)||label==='amount'){ambiguous();continue}
       if(values.has(label)){ambiguous();return}
       values.set(label,{raw,rupees});
     }
     if(!values.size){ambiguous();return}
     for(const [k,{raw,rupees}] of values){
       const kind=k==='balance'?account||'other':k;
       const code=k==='balance'?row.balanceCurrency:row.currency;
       const inline=/^([a-z]{3})\s+(-?\d.*)$/i.exec(str(raw));
       let unit=currency(code)||inline?.[1].toUpperCase()||(/^(?:INR|Rs\.?|₹)/i.test(str(raw))?'INR':currency(row.currency));
       if((inline&&inline[1].toUpperCase()!==unit)||(/^(?:INR|Rs\.?|₹)/i.test(str(raw))&&unit!=='INR')){ambiguous();continue}
       const value=money(inline?.[2]??raw),inr=money(rupees);
       if((str(raw)&&value===null&&!/^(?:-|—|NA|N\/A)$/i.test(str(raw)))||(str(rupees)&&inr===null&&!/^(?:-|—|NA|N\/A)$/i.test(str(rupees))))ambiguous();
       if(value===null&&inr===null)continue;
       if(unit==='INR'&&inr!==null&&value!==null&&inr!==value){ambiguous();continue}
       if(k!=='balance'&&(value===0||value===null)&&(inr===0||inr===null))continue;
       if(value!==null&&!unit)warn('A reported currency is missing. Verify it before comparing the amount.');
       if(k==='balance'&&!account)warn('The report does not identify the account type. Check whether the balance is for a bank, brokerage or other account.');
       if(out.records.length>=5000){bad=true;return}
       out.records.push({year:y,kind,institution,issuer,country,currency:unit,amount:value,inr:inr??(unit==='INR'?value:null),
         ref:ref+' · '+({balance:'Account balance',interest:'Interest',dividend:'Dividend',sale:'Gross proceeds',other:'Other payments'})[k]});
     }
   }
   const j=doc?.json;
   if(j!=null){
     if(!object(j))return out;
     const pairs=Object.entries(j);
     const recognized=pairs.find(([k])=>/^(?:foreignassetsinformation|foreignassetsinformationreport|aeoi|fatca|crs|fai)(?:report|details)?$/.test(key(k)));
     if(!recognized&&!pairs.some(([k,v])=>/^(?:reportname|title|reporttype|source)$/.test(key(k))&&(title.test(str(v))||short.test(str(v)))))return out;
     out.recognized=true;
     const data=recognized?recognized[1]:j;
     for(const h of [j,data])if(object(h))for(const [k,v] of Object.entries(h)){
       if(field(k)==='pan')rememberPan(v);
       if(field(k)==='year'&&year(v))years.add(year(v));
     }
     const list=Array.isArray(data)?data:object(data)?Object.entries(data).find(([k,v])=>/^(?:records|entries|rows|data|accounts|details|reports|financialaccounts)$/.test(key(k))&&Array.isArray(v))?.[1]:null;
     if(list?.length>5000)bad=true;
     else (list||[]).forEach((rec,i)=>{
       if(!object(rec)){ambiguous();return}
       const row={};
       for(const [k,v] of Object.entries(rec)){
         const f=field(k);if(!f)continue;
         if(Object.hasOwn(row,f)){ambiguous();return}
         row[f]=v;
       }
       queue(row,'FAI row '+(i+1));
     });
   }else{
     const text=typeof doc?.text==='string'?doc.text:'';
     const tables=Array.isArray(doc?.tables)&&doc.tables.length?doc.tables:[{rows:text.split(/\r?\n|\f/).map(l=>l.split(/\t|\s*\|\s*| {2,}/))}];
     const intro=(text.slice(0,5000)+' '+tables.slice(0,2).map(t=>[str(t.name),...(t.rows||[]).slice(0,10).map(r=>Array.isArray(r)?r.map(str).join(' '):'')].join(' ')).join(' ')).replace(/\s+/g,' ');
     if(/\b(?:income\s+tax\s+return|ITR\s*[- ]?\d|Schedule\s+FA)\b/i.test(intro))return out;
     out.recognized=title.test(intro);
     const possible=short.test(intro);
     let count=0;
     for(let t=0;t<tables.length;t++){
       const rows=tables[t].rows;
       if(!Array.isArray(rows))continue;
       let header=null,last=null,block={},origin='';
       function flush(){
         if(Object.keys(block).some(isAmount))queue(block,origin);
         block={};origin='';
       }
       for(let i=0;i<rows.length;i++){
         if(++count>100000){bad=true;break}
         if(!Array.isArray(rows[i])||rows[i].length>100)continue;
         const row=rows[i].map(str);
         const line=row.join(' ').trim(),ref='FAI p'+(t+1)+' row '+(i+1);
         if(!line)continue;
         metadata(line);
         const columns=row.map(field);
         if(columns.some(isAmount)&&columns.some(c=>['institution','country','issuer','type','currency'].includes(c))&&columns.filter(Boolean).length>=3){
           flush();last=null;header=null;
           if(possible||columns.includes('institution')&&columns.includes('country')&&columns.includes('year')&&columns.includes('balance'))out.recognized=true;
           const used=columns.filter(Boolean);
           if(new Set(used).size!==used.length){ambiguous();continue}
           header=columns;continue;
         }
         if(!out.recognized)continue;
         if(/^(?:grand\s+)?(?:total|subtotal|summary)\b/i.test(line)){last=null;flush();continue}
         if(/^(?:in\s+indian\s+rupees(?:\s*\(INR\))?|INR\s+equivalent|equivalent\s+in\s+INR)\b/i.test(line)){
           const target=last||block,values=row.filter(Boolean).slice(1),present=['dividend','interest','sale','other'].filter(k=>Object.hasOwn(target,k));
           if(!present.length||values.length!==present.length||present.some(k=>Object.hasOwn(target,k+'Inr'))){ambiguous();continue}
           present.forEach((k,n)=>{target[k+'Inr']=values[n]});
           last=null;continue;
         }
         if(header&&row.length===header.length){
           const obj={};
           header.forEach((k,index)=>{if(k)obj[k]=row[index]});
           if(['institution','country','issuer'].some(k=>/^(?:grand\s+)?(?:total|subtotal|summary)\b/i.test(str(obj[k])))){last=null;continue}
           if(/^(?:in indian rupees(?:\s*\(inr\))?|inr equivalent)$/i.test(str(obj.currency))){
             if(!last||['institution','country','issuer','year'].some(k=>obj[k]&&obj[k]!==last[k]))ambiguous();
             else for(const k of amounts){
               if(!str(obj[k]))continue;
               if(!str(last[k])||Object.hasOwn(last,k+'Inr'))ambiguous();
               else last[k+'Inr']=obj[k];
             }
             last=null;continue;
           }
           if(last&&currency(obj.currency)==='INR'&&currency(last.currency)!=='INR'&&
             (!obj.institution&&!obj.country&&!obj.issuer)&&(!obj.year||obj.year===last.year)){
             for(const k of amounts)if(str(obj[k])&&str(last[k])&&!Object.hasOwn(last,k+'Inr'))last[k+'Inr']=obj[k];
             last=null;continue;
           }
           queue(obj,ref);last=obj;continue;
         }
         if(header&&/\d/.test(line)&&!/^(?:page|calendar year|part [ab])\b/i.test(line)){ambiguous();last=null}
         // Labelled PDF blocks. Never use a TSN, account number or taxpayer
         // name as an output value, and never join across account boundaries.
         const pair=row.length===2?row:row.length===1?line.split(/\s*:\s*/,2):[];
         if(!header&&pair.length===2){
           const f=field(pair[0]);
           if(/^tsn\b/i.test(pair[0])){flush();continue}
           if(!f)continue;
           if(Object.hasOwn(block,f)){
             if(['institution','country','year'].includes(f))flush();else{ambiguous();continue}
           }
           if(!origin)origin=ref;
           block[f]=pair[1];
         }
       }
       flush();
     }
   }
   if(!out.recognized)return out;
   if(pans.size===1)out.pan=[...pans][0];
   if(pans.size>1)warn('Multiple taxpayer identities. Supply one person’s report.');
   else for(const {row,ref} of groups)convert(row,ref);
   if(bad){out.records=[];warn('This report exceeds the local row limit. Use a smaller file.')}
   if(!out.records.length)warn('No usable annual rows found. Check the full Foreign Assets Information report and year.');
   out.warnings=[...warnings];
   return out;
 }
 globalThis.FastExchange=Object.freeze({parse});
 if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.FastExchange;
})();
