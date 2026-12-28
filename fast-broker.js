// Local historical stock-plan activity. No FY filter here. The comparison
// engine assigns each observation to its income year and disclosure period.
// Keep statement row numbers, never account labels, plan IDs or data dumps.
(() => {
 'use strict';
 const LIMIT=2000;
 const str=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
 const norm=v=>str(v).slice(0,300).replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const iso=/\b(?:USD|INR|GBP|EUR|AUD|CAD|SGD|HKD|CHF|JPY|AED|NZD|CNY|SEK|DKK|KRW|ZAR|NOK|BRL|TWD|MYR|ILS|MXN|PLN|SAR|THB|IDR)\b/ig;
 function codes(s){
   return str(s).replace(/US\s*\$/ig,' USD ').replace(/₹|\brs\.?(?=\d|\s|$)/ig,' INR ')
    .replace(/€/g,' EUR ').replace(/£/g,' GBP ').replace(/\bUS dollars?\b/ig,' USD ');
 }
 function currency(...fields){
   const vals=new Set((codes(fields.join(' ')).match(iso)||[]).map(x=>x.toUpperCase()));
   return vals.size>1?'?':vals.size?[...vals][0]:'';
 }
 function numeric(value){
   let s=str(value);
   if(!s||s.length>80)return null;
   s=codes(s).replace(iso,'').replace(/\$/g,'').replace(/\u2212/g,'-').trim();
   if(/^\(.+\)$/.test(s))s='-'+s.slice(1,-1).trim();
   if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,10})?$/.test(s))return null;
   const n=Number(s.replace(/,/g,''));
   return Math.abs(n)<=1e12?n:null;
 }
 const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
 function date(s,order){
   const v=str(s).replace(/(?:T| )\d{1,2}:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d| [AP]M)?$/i,'');
   let y,m,d;
   const exact=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(v);
   const local=/^(\d\d?)[-/.](\d\d?)[-/.](\d{4})$/.exec(v);
   const named=/^(?:(\d\d?)[ /-])?([a-z]{3,9})[ /-](?:(\d\d?),? )?(\d{4})$/i.exec(v);
   if(exact)[y,m,d]=exact.slice(1).map(Number);
   else if(local){
     const [a,b]=local.slice(1).map(Number);
     if(a<=12&&b<=12&&a!==b&&!order)return '';
     [m,d]=order==='mdy'||(!order&&b>12)?[a,b]:[b,a];y=+local[3];
   }else if(named&&!!named[1]!==!!named[3]){
     m=months.indexOf(named[2].slice(0,3).toLowerCase())+1;
     d=+(named[1]||named[3]);y=+named[4];
   }else return '';
   if(y<1900||y>2100||m<1||m>12||d<1||d>31)return '';
   const value=new Date(Date.UTC(y,m-1,d));
   return value.getUTCMonth()===m-1?value.toISOString().slice(0,10):'';
 }
 function country(value){
   const n=norm(value);
   if(/^(?:us|u s|usa|u s a|united states(?: of america)?)$/.test(n))return 'US';
   const map={india:'IN',canada:'CA','united kingdom':'GB',uk:'GB',singapore:'SG',
     australia:'AU',germany:'DE',japan:'JP',france:'FR',ireland:'IE','hong kong':'HK',switzerland:'CH'};
   return Object.hasOwn(map,n)?map[n]:/^[a-z]{2}$/.test(n)?n.toUpperCase():'';
 }
 function safeName(value){
   const s=str(value);
   if(s.length>100||!/[a-z]/i.test(s)||/^[=+\-@]|[<>@]|[\u0000-\u001f]|\b(?:name on account|account|acct|a\/c|pan|grant id|ssn)\b|[a-z]{5}\d{4}[a-z]|\d{5,}/i.test(s))return '';
   return s;
 }
 const ticker=s=>/^[A-Z][A-Z0-9.-]{0,11}$/.test(s)&&!/\d{5}|[A-Z]{5}\d{4}[A-Z]/.test(s)?s:'';
 function identity(get,firm){
   const security=safeName(get('security'));
   let symbol=ticker(get('symbol').toUpperCase()),issuer=safeName(get('issuer'));
   const full=security||issuer;
   const pair=/^(.+?)\s*\(([A-Z][A-Z0-9.-]{0,11})\)$/.exec(full);
   if(pair&&ticker(pair[2])&&!/^(?:USD|INR|EUR|CAD|CASH|STOCK|RSU)$/.test(pair[2])){
     if(!symbol)symbol=pair[2];
     if(!issuer||issuer===full)issuer=pair[1].trim();
   }
   if(!issuer&&security&&!ticker(security))issuer=security;
   if(!symbol&&ticker(full))symbol=full;
   if(!issuer&&firm==='Fidelity'&&symbol){
     // Free-form descriptions may contain owner information. Only accept
     // common security names with an identifiable company suffix.
     const description=safeName(get('description'));
     if(/\b(?:corp(?:oration)?|inc(?:orporated)?|ltd|limited|plc|company)\b/i.test(description))issuer=description;
   }
   return {symbol,issuer};
 }
 const aliases=[
   ['symbol',/^(?:(?:stock|security|company|trading|ticker|share) )?(?:ticker|symbol)(?: symbol)?$/],
   ['issuer',/^(?:issuer|company|company name|name of (?:company|entity|issuer)|issuer name|entity name|employer|underlying company)$/],
   ['security',/^(?:security(?: name| description)?|instrument|stock|stock name|security or symbol|investment name|share class)$/],
   ['description',/^description$/],
   ['country',/^(?:country|country of issuer|country of incorporation|issuer country|country code)$/],
   ['currency',/^(?:(?:amount|trade|transaction|settlement|local|payment|stock) )?(?:currency|ccy)(?: code)?$/],
   ['action',/^(?:action|activity|transaction|event|transaction (?:type|description|action)|activity type|event type|record type|transaction category|txn type|distribution type)$/],
   ['type',/^(?:type|category|income type)$/],
   ['vestDate',/^(?:(?:rsu )?(?:vest|vesting|vested|exercise|exercised) date|date (?:vested|exercised|of vesting))$/],
   ['releaseDate',/^(?:release date|date released|date of release|allotment date|distribution date)$/],
   ['purchaseDate',/^(?:(?:purchase|buy|acquisition|acquired|bought) date|date (?:acquired|purchased|of purchase|of acquisition))$/],
   ['saleDate',/^(?:(?:sale|sell|sold|disposal|redemption) date|date (?:sold|of sale|of disposal))$/],
   ['dividendDate',/^(?:dividend date|dividend payment date|dividend pay date)$/],
   ['paymentDate',/^(?:(?:credit|credited|payment|paid|pay|payout) date|date (?:paid|credited))$/],
   ['holdingDate',/^(?:as of(?: date)?|valuation date|statement date|holding date|balance date|period end(?: date)?)$/],
   ['tradeDate',/^(?:transaction date|trade date|activity date|txn date|event date|date|effective date|execution date)$/],
   ['runDate',/^(?:run date|posted date|post date)$/],
   ['vestQty',/^(?:(?:vested|released|exercised|gross vested) (?:qty|quantity|shares|units)|(?:number of )?(?:shares|units) (?:vested|released|exercised))$/],
   ['saleQty',/^(?:sold (?:shares|units|qty|quantity)|(?:number of )?(?:shares|units) sold|sale (?:qty|quantity))$/],
   ['purchaseQty',/^(?:shares purchased|units purchased|purchase quantity|purchase qty)$/],
   ['holdingQty',/^(?:shares held|ending shares|closing quantity|ending quantity|units held)$/],
   ['quantity',/^(?:shares|quantity|shares quantity|qty|units|number of (?:shares|units)|no of shares|share quantity|quantity shares)$/],
   ['vest',/^(?:(?:rsu |taxable |total )?(?:perquisite|perquisite value|benefit income|taxable amount|taxable income|taxable value|compensation income)|taxable (?:benefit|compensation|perquisite value|gain on vesting|event value)|ordinary income|employment income|w 2 income)$/],
   ['taxableGain',/^taxable gain$/],
   ['saleGain',/^(?:indian? )?taxable capital gain(?:s| loss| or loss)?$/],
   ['sale',/^(?:(?:gross )?(?:sale|sales|sell) (?:consideration|proceeds|amount|value)|gross proceeds|gross sales|total gross proceeds|gross sale price total|total sale consideration)$/],
   ['purchase',/^(?:purchase (?:cost|amount|value)|acquisition cost|cost of acquisition|total purchase price|amount invested)$/],
   ['dividend',/^(?:(?:gross |total gross |cash )?dividends?(?: amount| income| gross)?|gross cash dividends?)$/],
   ['interest',/^(?:gross )?interest(?: income| amount| earned| paid)?$/],
   ['tax',/^(?:foreign (?:income )?tax(?:es)?(?: paid| withheld| amount)?|(?:foreign |dividend |us |federal )?withholding tax(?: amount)?|foreign withholding|dividend tax withheld)$/],
   ['withheld',/^(?:tax(?:es)? withheld|withholding amount)$/],
   ['holding',/^(?:closing value|year end value|ending (?:market )?value|current value|market value|closing market value|value at year end)$/],
   ['gross',/^(?:gross|gross amount|gross value|gross income|total gross amount|gross transaction amount)$/],
   ['amount',/^(?:amount|value|transaction amount|total amount|cash amount)$/]
 ];
 function header(row){
   const cols=Object.create(null);
   for(let i=0;i<row.length;i++){
     const value=row[i],label=norm(codes(value).replace(iso,'')).replace(/ (?:mm dd yyyy|dd mm yyyy|yyyy mm dd)$/,'');
     if(!label)continue;
     const entry=aliases.find(([,re])=>re.test(label));
     if(!entry)continue;
     (cols[entry[0]]??=[]).push({i,unit:currency(value),order:/\bmm[- /.]dd\b/i.test(value)?'mdy':/\bdd[- /.]mm\b/i.test(value)?'dmy':''});
   }
   const keys=Object.keys(cols);
   const temporal=keys.some(k=>k.endsWith('Date'));
   const pointer=cols.action||cols.type||cols.symbol||cols.issuer||cols.security||cols.description;
   if(keys.length<2||!pointer||!temporal&&!cols.action&&!cols.type&&!cols.holding&&!cols.holdingQty)return null;
   return cols;
 }

 const knownKinds=['vest','purchase','sale','dividend','interest','holding','tax'];
 function action(s){
   if(/\b(?:cancel\w*|revers\w*|correction|pending|estimated|scheduled|summary|total|projected|grant|unvested|forfeit\w*|dividend equivalent|cash in lieu|return of capital|split|withheld shares|shares withheld)\b/.test(s))return 'skip';
   if(/\b(?:foreign (?:income )?tax|tax withheld|withholding tax|tax withholding|tax paid)\b/.test(s))return 'tax';
   if(/\b(?:sold|sale|sales|sell|sold to cover|sell to cover|sale of shares|stock sale)\b/.test(s))return 'sale';
   if(/\b(?:dividend reinvestment|reinvested dividend)\b/.test(s))return 'skip';
   if(/\bdividends?\b/.test(s))return 'dividend';
   if(/\binterest(?: income| earned| received| payment)?\b/.test(s)&&!/\b(?:accrued|margin|charged)\b/.test(s))return 'interest';
   if(/\b(?:vest|vesting|vested|exercise|exercised|released?|share release|shares distributed|rsu distribution|restricted stock distribution)\b/.test(s))return 'vest';
   if(/\b(?:buy|bought|acquisition|acquired|purchased?|reinvestment|reinvested)\b/.test(s))return 'purchase';
   if(/\b(?:holding|holdings|position|positions|closing balance)\b/.test(s))return 'holding';
   return '';
 }
 function parse(doc){
   const events=[],issues=new Set(),warn=m=>issues.add(m);
   const finish=()=>({provider,events,warnings:[...issues]});
   let provider='';
   if(!doc||doc.json)return finish();
   let tables=Array.isArray(doc.tables)?doc.tables:[];
   if(!tables.length&&typeof doc.text==='string'&&doc.text.length<=2000000){
     tables=doc.text.split('\f',251).map((p,i)=>({name:'Page '+(i+1),rows:p.split(/\r?\n/,25001).map(line=>line.split(/\t|\|| {2,}/,257))}));
   }
   if(!tables.length)return finish();
   const outline=[norm(doc.name),...tables.slice(0,10).map(t=>[norm(t?.name),...(t?.rows||[]).slice(0,16).map(r=>Array.isArray(r)?norm(r.slice(0,22).map(v=>str(v).slice(0,72)).join(' ')):'')].join(' '))].join(' ');
   if(/\b(?:form 26as|income tax return|schedule fa|schedule fsi|annual information statement|form 16|taxpayer information summary|zerodha|groww|nse|bse|nifty|tax p l)\b/.test(outline))return finish();
   const fidelity=/\bfidelity\b/.test(outline)||/\brun date (?:account(?: name| number)? )*(?:action|transaction) symbol description\b/.test(outline);
   const morgan=/\b(?:morgan ?stanley|e ?trade|shareworks|stockplan connect|stock plan connect)\b/.test(outline);
   provider=fidelity&&morgan?'Stock plan':fidelity?'Fidelity':morgan?'Morgan Stanley':'';
   if(!provider&&/\b(?:stock plan|rsus?|employee stock|esop|espp|vest date|vesting date|vested qty|taxable perquisite|share release|restricted stock|stock award)\b/.test(outline))provider='Stock plan';
   if(tables.length>250||tables.some(t=>!Array.isArray(t?.rows))||tables.reduce((sum,t)=>sum+t.rows.length,0)>25000){
     if(provider)warn('Split this activity export into fewer than 25,000 rows and 250 pages.');
     return finish();
   }
   let skipped=0,slots=0;
   const truncated='Only part of this export could be read. Split it into smaller files and check the original.';
   outer:for(const [ti,t] of tables.entries()){
     const page=/^page \d+$/i.test(t.name)||/\.pdf$/i.test(doc.name);
     const prefix=(page?'Page ':'Sheet ')+(ti+1)+', row ';
     let head=null,asOf='',order='',sheetKind=action(norm(t.name));
     let tableCurrency='';
     if(sheetKind==='skip')sheetKind='';
     for(let ri=0;ri<t.rows.length;ri++){
       const cells=t.rows[ri];
       if(!Array.isArray(cells)||!cells.length)continue;
       if(cells.length>256||(slots+=cells.length)>500000){warn(truncated);break outer}
       const row=cells.map(v=>str(v).slice(0,400));
       if(!row.some(Boolean))continue;
       if(row.filter(Boolean).length<=2){
         const line=row.join(' ').trim();
         const stamp=/^(?:(?:holdings|positions|balance) )?(?:as of|statement date|period end(?: date)?)\s*[:.-]?\s*(.+)$/i.exec(line);
         if(stamp){asOf=date(stamp[1],'');continue}
         if(/^(?:transaction |statement |reporting )?currency\b/i.test(line)&&currency(line)){tableCurrency=currency(line);continue}
         if(row.filter(Boolean).length===1&&/^(?:purchase[s]?|sales?|dividends?|interest|positions?|holdings|vest[s]?|vesting)(?: history| details| activity)?$/i.test(line)){
           sheetKind=action(norm(line));head=null;continue;
         }
       }
       // Header fields, not row positions, define which numbers are safe to use.
       const candidate=row.some(v=>/\b(?:date|action|type|symbol|issuer|shares|quantity|description|name|transaction|security|ticker|event|as of)\b/i.test(v))&&header(row);
       if(candidate){
         head=candidate;
         if(!provider&&!head.symbol&&!head.issuer&&!head.security){head=null;continue}
         if(!provider)provider='Stock plan';
         order=head.runDate&&fidelity?'mdy':'';
         continue;
       }
       if(!head)continue;
       if(/\b(?:summary|overview|annual totals)\b/.test(norm(t.name))&&!Object.keys(head).some(k=>k.endsWith('Date')&&head[k].some(c=>row[c.i]))){skipped++;continue}
       if(row.some(v=>/^(?:(?:sub|grand|annual|yearly|year.to.date)\s*)?totals?\b|^summary\b|^YTD\b/i.test(v)))continue;
       if(page&&row.length<Math.max(...Object.values(head).flat().map(c=>c.i))+1){
         skipped++;continue;
       }
       const all=k=>(head[k]||[]).filter(c=>row[c.i]);
       function get(k){
         const vs=[...new Set(all(k).map(c=>row[c.i]))];
         return vs.length===1?vs[0]:'';
       }
       const {symbol,issuer}=identity(get,provider);
       const where=country(get('country'));
       const primary=norm(get('action')),secondary=norm(get('type'));
       const a=primary||secondary,act=action(a)||(!a?action(norm(get('description'))):'');
       const present=k=>!!all(k).length;
       if(!a&&!symbol&&!issuer&&!Object.keys(head).some(k=>k.endsWith('Date')&&present(k)))continue;
       if(act==='skip'||(primary&&!act&&primary!=='cash'&&primary!=='stock')){skipped++;continue}
       const kinds=new Set();
       if(act)kinds.add(act);
       else{
         for(const k of knownKinds){
           const hasValue=all(k).some(c=>{const n=numeric(row[c.i]);return n!==null&&(n!==0||k==='holding')});
           if(hasValue||k!=='purchase'&&present(k+'Date')||k==='holding'&&present('holdingQty'))kinds.add(k);
         }
         if(present('releaseDate')&&!present('saleDate'))kinds.add('vest');
         if(!kinds.size&&present('purchaseDate'))kinds.add('purchase');
         if(!kinds.size&&sheetKind)kinds.add(sheetKind);
         // A purchase date/cost on a sale or holdings row is often lot basis.
         if(kinds.has('sale')||kinds.has('holding')||kinds.has('vest'))kinds.delete('purchase');
         if(kinds.has('sale')&&!present('vestDate')&&!present('vestQty'))kinds.delete('vest');
         if(!asOf&&!present('holdingDate')&&!present('holdingQty')&&kinds.size>1)kinds.delete('holding');
       }
       if(present('tax')&&numeric(get('tax')))kinds.add('tax');
       if(present('withheld')&&numeric(get('withheld'))&&
         (kinds.has('dividend')||kinds.has('interest')))kinds.add('tax');
       if(!kinds.size){skipped++;continue}
       const taxGain=all('saleGain');
       if(!taxGain.length&&!kinds.has('vest')&&!present('vestDate')&&!present('releaseDate'))taxGain.push(...all('taxableGain'));
       // Generic amounts, quantities and dates apply to a single activity only.
       const one=[...kinds].filter(k=>k!=='tax').length<=1;
       for(const kind of kinds){
         if(events.length>=LIMIT){warn('Only 2,000 rows of activity were read. Split this export and recheck your records.');break outer}
         const useCommon=one&&(kind!=='tax'||kinds.size===1);
         const dates=[kind+'Date'];
         if(kind==='vest')dates.push('releaseDate');
         if(kind==='dividend'||kind==='interest'||kind==='tax')dates.push('paymentDate');
         if(kind==='tax'&&kinds.has('dividend'))dates.push('dividendDate');
         if(one)dates.push('tradeDate','runDate');
         const dk=dates.find(present),dc=dk?all(dk)[0]:null;
         const when=dc?date(get(dk),dc.order||order):kind==='holding'?asOf:'';
         if(dk==='runDate')warn('Run or posting dates may differ from trade dates. Verify dates close to year end.');
         if(!when)warn('Some dates are unclear. Check them against the export or use YYYY-MM-DD.');
         if(!symbol&&!issuer)warn('Some entries lack a security or issuer. Check the original activity.');
         const qk=present(kind+'Qty')?kind+'Qty':useCommon?'quantity':'';
         const units=numeric(get(qk));
         const quantity=units===null?null:Math.abs(units);
         let fields=all(kind);
         if(!fields.length&&kind==='vest'&&!kinds.has('sale'))fields=all('taxableGain');
         if(!fields.length&&kind==='tax')fields=all('withheld');
         if(!fields.length&&useCommon&&kind!=='vest')fields=all('gross');
         // Sale proceeds may be net of fees and tax. Never use the general
         // cash amount, payroll withholding or a realised gain as gross proceeds.
         if(!fields.length&&useCommon&&['dividend','interest','tax','holding'].includes(kind))fields=all('amount');
         const amounts=new Map();
         let conflict=false;
         for(const c of fields){
           const raw=row[c.i],n=numeric(raw);
           if(n===null||(n<0&&!['tax','purchase'].includes(kind))){conflict=true;continue}
           const explicit=currency(raw,c.unit),unit=explicit||currency(get('currency')||tableCurrency);
           if(c.unit==='?'||explicit==='?'||unit==='?'||
             (unit==='INR'&&raw.includes('$'))){conflict=true;continue}
           const amount=Math.abs(n);
           if(amounts.has(unit)&&amounts.get(unit)!==amount)conflict=true;
           amounts.set(unit,amount);
         }
         const foreign=[...amounts.keys()].filter(k=>k!=='INR');
         if(foreign.length>1)conflict=true;
         if(conflict){
           amounts.clear();warn('Some values conflict or are unreadable. Check original currencies and gross amounts.');
         }
         const unit=(amounts.size?(foreign[0]??'INR'):currency(get('currency')||tableCurrency));
         const amount=amounts.get(unit)??null;
         if(!amounts.size&&kind!=='holding')warn('Some gross amounts are missing. Net sales, per-share prices and gains are not used as gross amounts.');
         if(amount!==null&&!unit)warn('A currency is unclear. Confirm the currency code, especially where only $ is shown.');
         if(!symbol&&!issuer&&amount===null&&quantity===null&&(!when||!fields.length)){skipped++;continue}
         // Use a signed, explicitly labelled taxable INR figure only. Neither
         // reported overseas gains nor price × quantity establish it.
         const gain=kind==='sale'&&taxGain.length===1?taxGain[0]:null;
         const gainInr=gain&&gain.unit!=='?'&&currency(gain.unit,row[gain.i])==='INR'&&!row[gain.i].includes('$')?numeric(row[gain.i]):null;
         events.push({...(gainInr===null?{}:{gainInr}),kind,date:when,symbol,issuer,country:where,currency:unit==='?'?'':unit,amount,
           grossInr:amounts.get('INR')??null,quantity,ref:prefix+(ri+1)});
       }
     }
   }
   if(provider&&skipped)warn(skipped+' unsupported or ambiguous rows were left out. Check the original transactions.');
   if(provider&&!events.length)warn('No individual transactions were identified. Use an activity export with labelled dates, actions, securities and amounts.');
   return finish();
 }
 globalThis.FastBroker=Object.freeze({parse});
 if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.FastBroker;
})();
