// ITRSnap. Local broker and employee stock-plan imports. Only explicit tax
// classifications flow to 111A/112A. Realisation proceeds, perquisites and
// withholding are independent evidence and must not be added to those gains.
// https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1
// https://www.incometaxindia.gov.in/income-from-salary
(() => {
  'use strict';
  const norm = s => String(s ?? '').slice(0, 600)
    .replace(/([a-zA-Z])(?=11[12][Aa]\b)/g,'$1 ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
    .replace(/f\s*&\s*o\b/g, 'fno').replace(/p\s*&\s*l\b/g, 'pnl')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  const currencyPattern = /\b(?:INR|USD|GBP|EUR|AUD|CAD|SGD|HKD|CHF|JPY|AED|NZD|CNY|SEK|DKK|KRW|ZAR|NOK|BRL|TWD|MYR|ILS|MXN)\b/ig;
  function units(s) {
    const t = String(s ?? '').replace(/US\$/ig,' USD ').replace(/\b(?:rs\.?|rupees?)\s*(?=\d|\s|$)|₹/ig, ' INR ')
      .replace(/€/g,' EUR ').replace(/£/g,' GBP ');
    const found = new Set((t.match(currencyPattern) || []).map(x => x.toUpperCase()));
    if (t.includes('$') && !found.size) return '$';
    return found.size === 1 ? [...found][0] : found.size > 1 ? '?' : '';
  }
  function amount(s) {
    let v = String(s ?? '').slice(0, 95).trim().replace(/\u2212/g,'-').replace(/US\$/ig,'')
      .replace(currencyPattern,'').replace(/\b(?:rs\.?|rupees?)\s*(?=\d|\s|$)|[₹€£$]/ig,'').trim();
    if (/^\(.*\)$/.test(v)) v = '-' + v.slice(1,-1).trim();
    if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,8})?$/.test(v)) return null;
    const n = Number(v.replaceAll(',',''));
    return Math.abs(n) <= 1e12 ? n : null;
  }
  function date(s, us) {
    const str=String(s??'').trim();
    if(!str || str==='-')return '';
    if(/^\d{5}(?:\.\d+)?$/.test(str)){
      const serial=Math.floor(Number(str));
      return new Date(Date.UTC(1899,11,30+serial)).toISOString().slice(0,10);
    }
    let year,month,day;
    const exact=str.match(/^(\d{4})[-/.](\d\d?)[-/.](\d\d?)(?:[T ].*)?$/);
    const local=str.match(/^(\d\d?)[-/.](\d\d?)[-/.](\d{4})(?:[T ].*)?$/);
    const named=str.match(/^(?:(\d\d?)[ /-])?([a-z]{3,9})[ /-](?:(\d\d?),? )?(\d{4})$/i);
    if(exact) [year,month,day] = exact.slice(1).map(Number);
    else if(local) {
      const [a,b,c]=local.slice(1).map(Number);
      year=c;
      if(a<=12 && b<=12 && a!==b && us===null)return '?';
      [month,day]=b>12 || (us && a<=12)?[a,b]:[b,a];
    } else if(named) {
      year=+named[4]; day=+(named[1]||named[3]);
      month='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(named[2].slice(0,3).toLowerCase())+1;
    } else return '?';
    if(year<1900 || year>2100 || month<1 || month>12 || day<1 || day>31 || !day)return '?';
    const iso=new Date(Date.UTC(year,month-1,day)).toISOString().slice(0,10);
    return Number(iso.slice(5,7))===month?iso:'?';
  }
  const inFY = iso => iso>='2025-04-01' && iso<='2026-03-31';
  const inCY = iso => iso>='2025-01-01' && iso<='2025-12-31';
  const rsuPattern=/\b(?:rsus?|restricted stock|stock plan|esops?|employee stock|vest(?:ing|ed)? (?:date|qty|quantity|shares|value)|grant number|benefit history|share release)\b/;
  const brokerPattern=/\b(?:broker|zerodha|groww|upstox|angel one|tax pnl|tax p l|tax profit|capital gains?|tradewise exits?|equity|mutual funds?|fno|stcg|ltcg|111a|112a|stock trades?|gross dividends?|total dividends?|dividend statement|securities|profit and loss)\b/;
  const indian=/\b(?:zerodha|groww|nse|bse|upstox|angel one|111a|112a|stcg|ltcg|fno|cams|kfintech|inr|nifty|sensex|hdfc|icici direct|indian rupees?)\b/;
  const usFirm=/\b(?:e trade|etrade|schwab|morgan stanley|fidelity|shareworks|benefit history)\b/;
  const fno=/\b(?:fno|f o|futures and options|equity derivatives|futures options)\b/;
  const short=/\b(?:stcg|short term|shortterm|st capital gain)\b/;
  const long=/\b(?:ltcg|long term|longterm|lt capital gain)\b/;
  const rowMeta={
    symbol:/^(?:symbol|security|ticker|stock symbol|script|scrip|isin|stock|instrument|security name|scheme name|security symbol)$/,
    country:/^(?:country|country of issuer|issuer country|country code)$/,
    category:/^(?:type|segment|classification|section|tax section|transaction type|asset type|gain type|nature of gain|tax category|particulars|category|holding type|gain category|capital gain type|term|description|holding period type|income type)$/,
    record:/^record type$/,currency:/^(?:currency|ccy|currency code|trade currency|transaction currency|reporting currency)$/,
    event:/^(?:vest(?:ing|ed)?|exercise|exercised|rsu vest) date$|^date (?:vested|exercised)$/,
    acquired:/^(?:allotment|allotted|purchase|entry|acquisition|acquired|release|buy|date of allotment) date$|^date (?:acquired|purchased|released|of allotment|of acquisition|of purchase)$/,
    disposed:/^(?:disposal|sale|sell|sold|exit|redemption|transfer) date$|^date (?:sold|of sale|of transfer)$/,
    paid:/^(?:credit|credited|payment|paid|dividend|pay|payout) date$|^date paid$/,
    when:/^(?:date|transaction date|trade date|activity date|txn date|settlement date)$/,
  };
  const valueLabels = {
    stcg:'111A gains',ltcg:'112A gains',otherGains:'slab-rate gains',fno:'F&O result',dividends:'gross dividends',
    saleProceeds:'sale proceeds',perquisite:'stock benefit',foreignTax:'foreign tax',basis:'cost of units sold',
    unclassified:'capital gains',short:'short-term gains',long:'long-term gains',peak:'peak value',closing:'closing value',
    after:'post-exemption gain', netDividend:'net dividend', charges:'trading charges', intraday:'intraday trades'
  };
  function classify(label,context,stock=false){
    if(!label||/\b(?:stt|gross profit before charges|income tax|tax due|tax liability|tax payable|gain percentage|taxable rate|date|qty|quantity|rate|unit price|per share|per unit|turnover|brokerage|unrealized|unrealised|price|loss carried|tax rate|tds|net proceeds)\b/.test(label))return '';
    if(/\b(?:foreign tax(?:es)?|foreign withholding|foreign income tax|foreign tax paid)\b/.test(label))return 'foreignTax';
    if(/\b(?:withholding|tax withheld|taxes withheld|deducted|net dividends?)\b/.test(label))return /net dividends?/.test(label)?'netDividend':'';
    if(/\bdividends?\b/.test(label)&&!/\b(?:yield|company|equivalent|reinvested|capital gains?|count|type)\b/.test(label))return 'dividends';
    if(/\b(?:sale consideration|gross sales?|sales? proceeds|total proceeds|gross proceeds|sell value|sale value|sales value|sale amount|sell amount|proceeds)\b/.test(label))return 'saleProceeds';
    if(/\b(?:cost basis|acquisition cost|cost of acquisition|purchase value|buy value|adjusted basis|cost of units sold)\b/.test(label))return 'basis';
    if(/\b(?:perquisites?|perq value|taxable benefit|taxable compensation|compensation income|employment income|ordinary income)\b/.test(label)||
       (stock&&/\btaxable gain\b/.test(label)&&rsuPattern.test(context)))return 'perquisite';
    if(/\bpeak (?:value|balance)\b/.test(label))return 'peak';
    if(/\b(?:closing (?:value|balance)|year end value)\b/.test(label))return 'closing';
    if(/\b(?:exemption|threshold)\b/.test(label)&&!/\bbefore\b/.test(label))return 'after';
    const text=label+' '+context;
    const gain=/\b(?:gain|gains|profit|profits|pnl|p l|loss|stcg|ltcg|111a|112a|pl)\b/.test(label);
    const generic=/^(?:total |net |taxable |realised |realized |gross )*(?:amount|value|result|income|net|total)$/.test(label);
    if(generic && /\bdividends?\b/.test(context))return 'dividends';
    if(!gain&&!generic&&!short.test(label)&&!long.test(label)&&!fno.test(label))return '';
    if(/\b(?:intraday|speculative|intra day)\b/.test(text))return 'intraday';
    if(fno.test(text))return 'fno';
    if(/\b(?:excluding|other than|non|not under|debt|unlisted|foreign stock|international)\b/.test(text)&&!/\bslab\b/.test(text))return 'unclassified';
    if(/\b111a\b/.test(text) && !/\b112a\b/.test(text))return 'stcg';
    if(/\b112a\b/.test(text) && !/\b111a\b/.test(text))return 'ltcg';
    if(short.test(text)&&!long.test(text))return /\bslab\b/.test(text)?'otherGains':'short';
    if(long.test(text)&&!short.test(text))return 'long';
    if(stock&&gain&&/\b(?:vesting|vest|release)\b/.test(context)&&/\btaxable gain\b/.test(label))return 'perquisite';
    return gain&&!/\b(?:profit and loss|statement|summary|report|portfolio|tax pnl)\b/.test(label)?'unclassified':'';
  }
  function asTables(doc){
    if(doc.tables?.length)return doc.tables;
    if(doc.json){
      const result=[];
      function add(obj,name='',depth=0){
        if(depth>3||result.length>=128||!obj||typeof obj!=='object')return;
        if(Array.isArray(obj)){
          const rr=obj.filter(row=>row&&typeof row==='object'&&!Array.isArray(row));
          const hdr=[...new Set(rr.slice(0,50).flatMap(row=>Object.keys(row)))].slice(0,150);
          if(hdr.length)result.push({name,rows:[hdr,...rr.map(row=>hdr.map(k=>typeof row[k]==='object'?'':String(row[k]??'')))]});
        }else{
          const row={};
          for(const [k,v] of Object.entries(obj))if(v&&typeof v==='object')add(v,k,depth+1);else row[k]=v;
          if(Object.keys(row).length)add([row],name,depth+1);
        }
      }
      add(doc.json);return result;
    }
    return String(doc.text||'').split('\f').map((v,i)=>({name:'Page '+(i+1),rows:v.split(/\r?\n/).map(x=>x.trim().split(/\t+|\s{2,}/))}));
  }
  function holding(type){
    return {name:'',country:'',kind:type,eventDate:'',acquired:'',disposed:'',peak:'',closing:'',cyIncome:'',cyProceeds:'',
      perquisite:'',sale:'',basis:'',dividends:'',foreignTax:'',salaryChecked:false,dividendsChecked:false};
  }
  function header(row){
    const cols={},values=[];
    row.forEach((label,index)=>{
      const key=Object.keys(rowMeta).find(k=>rowMeta[k].test(label));
      if(key)cols[key]=index;
      else if(classify(label,'')||/^(?:amount|value|taxable gain|income|net|result|total|profit|realised pnl|realized pnl)$/.test(label))values.push(index);
    });
    if(!values.length&&!(Object.hasOwn(cols,'event')&&(Object.hasOwn(cols,'symbol')||Object.hasOwn(cols,'acquired'))))return null;
    return {cols,values};
  }
  function parse(doc){
    if(!doc||doc.type&& !['auto','broker','rsu'].includes(doc.type))return null;
    const tables=asTables(doc);
    const outline=[norm(doc.name),...tables.slice(0,40).map(t=>[norm(t.name),...t.rows.slice(0,28).map(r=>norm(r.join(' ')))].join(' '))].join(' ');
    const forced=doc.type==='broker'||doc.type==='rsu';
    if(!forced && /\b(?:annual information statement|taxpayer information summary|form (?:16|26as)|tax credit statement)\b/.test(outline))return null;
    const stock = doc.type==='rsu'||doc.type!=='broker'&&(rsuPattern.test(outline)||/\bbenefithistory\b/.test(outline));
    const home=indian.test(outline), american=usFirm.test(outline)||/\b(?:united states|usa|us dollar)\b/.test(outline);
    if(!forced&&!stock&&!brokerPattern.test(outline)&&!/\b(?:isin|symbol|ticker|scrip)\b/.test(outline))return null;
    const type=stock?'rsu':'broker',issues=[],assets=[],buckets=new Map(),seen=new Set();
    const flags=new Set();
    let outOfPeriod=0,badDates=0,unknownCurrency=0,overflow=false,missing=0,truncated=false;
    function warn(message,key=''){
      if(flags.has(message))return;
      flags.add(message);issues.push({key,message});
    }
    function add(key,n,ref,isSummary,table){
      if(!buckets.has(key))buckets.set(key,[]);
      buckets.get(key).push({n,ref,isSummary,table});
    }
    const allRows=tables.reduce((count,t)=>count+t.rows.length,0);
    if(allRows>125000)return {type,facts:[],assets,issues:[{key:'',message:'Too many rows. Split this report by period and check totals.'}]};
    for(let ti=0;ti<tables.length;ti++){
      const table=tables[ti],sheet=norm(table.name);
      const sheetContext=sheet.replace(/\b(?:summary|annual|statement|report|detailed|sheet)\b/g,' ');
      const isSummary=/\b(?:summary|overview|consolidated)\b/.test(sheet);
      const isPage=/^page\s*\d+/.test(sheet)||/\.pdf$/i.test(doc.name||'');
      const tag=(isPage?'Page ':'Sheet ')+(ti+1);
      let section='',meta=null,headerUnits='',ccy='',head=null;
      let loose=[];
      const rows=table.rows;
      function consume(record,fields,ref,summary,qualifier){
        const event=date(record.event,american?true:home?false:null),acq=date(record.acquired,american?true:home?false:null);
        const closed=date(record.disposed,american?true:home?false:null),paid=date(record.paid,american?true:home?false:null);
        const when=date(record.when,american?true:home?false:null);
        const lot=holding(/\besop/.test(qualifier)?'esop':stock?'rsu':'equity');
        const symbol=String(record.symbol||'').trim();
        lot.name=(/^[A-Z][A-Z0-9.-]{0,7}$/.test(symbol)?symbol+' ':'')+(stock?'Award ':'Holding ')+(assets.length+1);
        const country=String(record.country||'').trim();
        if(/^[a-zA-Z .-]{2,46}$/.test(country))lot.country=country;
        for(const [k,v] of [['eventDate',event],['acquired',acq],['disposed',closed]]){
          if(v==='?')badDates++;else lot[k]=v;
        }
        const assetIndex=assets.length;
        const include=stock&&!summary&&assets.length<250;
        const transactions=new Set();
        let used=false, needsGain=false, countedGain=false;
        const fx=[];
        for(const item of fields){
          const {key,n,unit}=item;
          if(!key)continue;
          if(n===null){missing++;continue}
          let day=when;
          if(key==='saleProceeds'||key==='basis'||['stcg','ltcg','unclassified','short','long','otherGains','fno'].includes(key))day=closed||when;
          if(key==='perquisite')day=acq||event||when;
          if(key==='dividends'||key==='foreignTax')day=paid||when;
          if(key==='peak'||key==='closing')day=when;
          if(day==='?'){badDates++;continue}
          const validFY=!day||inFY(day), validCY=inCY(day);
          const isFA=key==='peak'||key==='closing';
          if(isFA ? (day&&!validCY) : !validFY){
            outOfPeriod++;
            if(!include||!validCY||!['saleProceeds','dividends'].includes(key))continue;
          }
          if(isFA&&!day&&!/2025/.test(qualifier)){
            warn('Check the calendar year for peak and closing balances. Use January through December 2025 for this worksheet.');continue;
          }
          if(transactions.has(key)){
            warn('There are multiple columns for the same amount. Check which total applies before using this statement.');continue;
          }
          transactions.add(key);
          if(key==='after'||key==='netDividend'||key==='intraday'){
            if(n)warn(({after:'Enter gross eligible 112A gains before the exemption.',netDividend:'The report lists net dividends. Supply gross dividends before withholding.',intraday:'Intraday activity needs separate business income and loss review.'})[key]);continue;
          }
          if(key==='saleProceeds'&&n>0)needsGain=true;
          if(['stcg','ltcg','short','long','otherGains','unclassified'].includes(key))countedGain=true;
          if(key==='basis'&&!stock)continue;
          if(stock&&['stcg','ltcg','short','long','unclassified','otherGains'].includes(key)&&n!==0){
            warn('Verify taxable gains from employee shares separately. Confirm cost, dates and tax treatment for India.');
            continue;
          }
          if(!unit||unit==='?'){unknownCurrency++;continue}
          if(key==='fno'&&unit==='INR'&&/\brealised|\brealized/.test(item.label||''))warn('Check that the F&O result includes all allowable charges before using this profit.','fno');
          const field=key==='saleProceeds'?'sale':key;
          const cyField=key==='dividends'?'cyIncome':key==='saleProceeds'?'cyProceeds':'';
          const useField=Object.hasOwn(lot,field)&&include;
          if(unit!=='INR'){
            if(!n)continue;
            if(['stcg','ltcg','long','short','otherGains','unclassified','fno'].includes(key)){
              warn('Foreign gains need Indian cost, conversion dates and holding period review. Keep them out of domestic equity totals.');continue;
            }
            if(summary&&stock){warn('Confirm the foreign currency summary against individual award or sale rows before conversion.');continue}
            const f=validFY?field:cyField;
            const question={key:validFY&& !['basis','peak','closing'].includes(key)?key:'',currency:unit,foreignAmount:n,
              message:ref+' · '+valueLabels[key]+' ('+unit+' '+n+'). Confirm the applicable INR figure.'};
            if(useField&&f){question.assetIndex=assetIndex;question.field=f;used=true}
            fx.push(question);continue;
          }
          if(useField&&n>=0){
            if(validFY||isFA)lot[field]=Math.round(n);
            if(validCY&&cyField)lot[cyField]=Math.round(n);
            used=true;
          }
          if(isFA||key==='basis'||!validFY)continue;
          if(n<0&&key!=='fno'){
            warn('A loss or reversal is present. Review set-offs, carry-forward and adjustments before relying on this category.');
          }
          add(key,n,ref,summary,ti);
        }
        if(include&&(used||lot.eventDate||lot.acquired||lot.disposed)){
          if(!lot.acquired&&(lot.eventDate||lot.disposed))warn('Check the share allotment or acquisition date against your release statement. A vesting date alone may not establish acquisition.');
          assets.push(lot);
        }else if(stock&&assets.length>=250)overflow=true;
        if(needsGain&&!countedGain&&!summary)seen.add('sale');
        for(const question of fx){
          if(issues.length<180)issues.push(question);else truncated=true;
        }
      }
      function flush(){
        if(!loose.length)return;
        const totals=loose.filter(a=>a.key);
        if(totals.length){
          const ref=tag+', lines '+loose[0].line+'–'+loose[loose.length-1].line;
          consume(Object.fromEntries(loose.filter(a=>a.keyMeta).map(a=>[a.keyMeta,a.raw])),totals,ref,
            isSummary||!stock||!loose.some(x=>x.keyMeta),sheetContext+' '+section);
        }
        loose=[];
      }
      for(let i=0;i<rows.length;i++){
        const raw=rows[i].map(c=>String(c??'').trim());
        const nonempty=raw.filter(Boolean);
        if(!nonempty.length)continue;
        const labels=raw.map(norm);
        let line=nonempty.join(' '),expanded=norm(line);
        const ref=tag+', '+(isPage?'line ':'row ')+(i+1);
        if(line.length<120&&/^(?:reporting\s+)?(?:currency|amounts? in|figures in|all (?:amounts|values) in|values in)\b/i.test(line)){
          ccy=units(line)||'?';continue;
        }
        if(nonempty.length===1&&!/\d{1,3}(?:,\d+)*(?:\.\d+)?$/.test(line)){
          if(short.test(expanded)||long.test(expanded)||fno.test(expanded)||/\b(?:dividends?|equity|intraday|mutual funds?|intra day|speculative)\b/.test(expanded)){
            flush();section=expanded;head=null;meta=null;
          }
          continue;
        }
        const spec=header(labels);
        const textOnly=nonempty.every(x=>amount(x)===null);
        if(spec&&textOnly&&nonempty.length>=2&&(Object.keys(spec.cols).length||spec.values.length>=2)){
          flush();meta=spec;head=raw;
          headerUnits=units(line);
          if(headerUnits==='?')headerUnits='';
          continue;
        }
        let parsed=false;
        if(meta&&head){
          const record=Object.fromEntries(Object.entries(meta.cols).map(([k,idx])=>[k,raw[idx]||'']));
          const rt=norm(record.record);
          const total=/^(?:grand total|sub total|subtotal|total|net total|overall total|summary)\b/.test(norm(nonempty[0]))||/\b(?:summary|total|subtotal)\b/.test(rt);
          if(/^(?:grant|award|purchase|buy|order)$/.test(rt)&&stock)continue;
          if(/^(?:description|note|disclaimer)\b/.test(expanded))continue;
          const ctx=[sheetContext,section,norm(record.category),rt].join(' ');
          if(stock&&/\b(?:vest|exercise|release)\b/.test(rt)&&!record.event&&!record.when&&!record.acquired&&!raw.some(v=>amount(v)!==null))continue;
          const cc=record.currency?units(record.currency)||'?':'';
          const fallback=cc||ccy||headerUnits||(!stock&&home?'INR':'');
          let fields=[];
          const absent=[];
          for(const idx of meta.values){
            if(!raw[idx]||/^(?:-|—|N\/A)$/i.test(raw[idx]))continue;
            const label=norm(head[idx]);
            const key=classify(label,ctx,stock);
            if(!key)continue;
            const n=amount(raw[idx]);
            const marker=units(raw[idx]);
            const hint=units(head[idx])||fallback;
            const unit=marker==='$'&&['USD','AUD','CAD','NZD','SGD','HKD'].includes(hint)?hint:marker||hint;
            if(n!==null)fields.push({key,n,unit,label});
            else absent.push(idx);
          }
          const priority=f=>/\b(?:taxable|adjusted|net profit)\b/.test(f.label)?3:/\b(?:111a|112a|slab|fno)\b/.test(f.label)?2:1;
          if(fields.length){
            const occupied=new Set(fields.map(f=>f.key));
            if(occupied.has('stcg'))fields=fields.filter(f=>f.key!=='short');
            if(occupied.has('ltcg'))fields=fields.filter(f=>f.key!=='long');
            if(['stcg','ltcg','short','long','otherGains'].some(k=>occupied.has(k)))fields=fields.filter(f=>f.key!=='unclassified');
            fields.sort((a,b)=>priority(b)-priority(a));
            fields=fields.filter((f,j)=>!j||!fields.some(g=>g.key===f.key&&priority(g)>priority(f)));
          }
          if(fields.length||stock&&[record.event,record.acquired,record.disposed].some(Boolean)&&raw.length>=head.length){
            flush();
            if(absent.length)missing+=absent.length;
            consume(record,fields,ref,total||isSummary,ctx+' '+head.map(norm).join(' '));
            parsed=true;
          }else if(absent.length&&record.symbol&&nonempty.length>=3)missing+=absent.length;
        }
        if(parsed)continue;
        // Label–value lines from summary sheets and selectable-text statements.
        // A row with multiple numeric cells needs a header. Taking only its
        // last number could confuse a rate, another period or a subtotal.
        if(nonempty.filter(cell=>amount(cell)!==null).length>1)continue;
        const pair=line.replace(/[:=](?=\S)/g,': ').match(/^(.{1,140}?)\s*[:=]?\s+((?:(?:[A-Z]{3}|Rs\.?|₹|\$|£|€)\s*)?[−+\-(]?[\d,]+(?:\.\d+)?\)?(?:\s+[A-Z]{3})?)$/);
        const label=norm(pair?pair[1]:nonempty[0]),rawValue=pair?pair[2]:nonempty[1];
        const keyMeta=Object.keys(rowMeta).find(k=>rowMeta[k].test(label));
        if(keyMeta&&rawValue&&nonempty.length===2){
          if(loose.some(x=>x.keyMeta===keyMeta))flush();
          loose.push({keyMeta,raw:rawValue,line:i+1});continue;
        }
        if(pair&&amount(rawValue)!==null&&!/\d,?\s*$/.test(pair[1])){
          const key=classify(label,sheetContext+' '+section,stock);
          if(!key||/\b(?:per unit|per share|tax on|tax payable|rate)\b/.test(label))continue;
          if(loose.some(x=>x.key===key))flush();
          const unit=units(line)||ccy||(!stock&&home?'INR':'');
          loose.push({key,n:amount(rawValue),unit,line:i+1});
        }
      }
      flush();
    }
    const facts=[];
    // Pick one detail representation per category. If the same transaction
    // appears in multiple worksheets, compare totals instead of stacking them.
    const precisions=rows=>Math.round(rows.reduce((a,b)=>a+b.n,0)*100)/100;
    for(const [key,values] of buckets){
      const detail=values.filter(v=>!v.isSummary);
      const totals=values.filter(v=>v.isSummary);
      const groups=new Map();
      for(const v of detail){
        if(!groups.has(v.table))groups.set(v.table,[]);
        groups.get(v.table).push(v);
      }
      const sums=[...groups.values()].map(precisions);
      let selected=detail.length?detail:totals.slice(0,1);
      if(groups.size>1&&new Set(sums).size===1&&sums[0]!==0){
        selected=[...groups.values()][0];
        warn('Two sheets show the same '+valueLabels[key]+'. Counted one copy. Check whether these are separate items.');
      }
      const n=precisions(selected);
      const ref=selected[0].ref+(selected.length>1?' + '+(selected.length-1)+' rows':'');
      if(!Number.isFinite(n)||Math.abs(n)>1e12){warn('Check the size of the statement totals.');continue}
      if(totals.some(v=>Math.abs(v.n-n)>0.01)){
        warn('Compare the summary and rows for '+valueLabels[key]+'. The figures do not agree. Enter the verified total.',Object.hasOwn({stcg:1,ltcg:1,otherGains:1,fno:1,dividends:1},key)?key:'');continue;
      }
      if(key!=='fno'&&selected.some(v=>v.n<0))continue;
      if(['short','long','unclassified'].includes(key)){
        if(!n)continue;
        const issue={key:'',message:ref+' · '+valueLabels[key]+' ₹'+n+'. Confirm the Indian tax section from your tax report. Do not classify foreign shares as 111A or 112A.'};
        if(!stock&&key!=='unclassified'){
          issue.choices=key==='short'?['stcg','otherGains']:['ltcg'];issue.amount=n;
        }
        issues.push(issue);continue;
      }
      facts.push({key,amount:n,ref});
    }
    if(outOfPeriod)warn('Some entries fall outside the relevant period. Check FY 2025–26 income and calendar 2025 holdings separately.');
    if(badDates)warn('A transaction date is unclear. Check the reporting period and supply the missing amounts.');
    if(unknownCurrency)warn('Currency is unclear for some amounts. Enter verified INR figures or add an explicit currency column.');
    if(overflow||truncated)warn('Too many stock-plan entries for one preview. Split this report and verify each lot.');
    if(missing)warn('Some statement amounts were unreadable. Check the source totals or export a spreadsheet with numeric values.');
    if(seen.has('sale')&&!['short','long','unclassified','stcg','ltcg','otherGains','fno'].some(k=>buckets.has(k))){
      warn('Sale proceeds are not gains. Supply the taxable gain or loss after checking cost, dates and expenses.');
    }
    if(!facts.length&&!issues.length&&!assets.length)warn('No supported totals found. Upload a tax P&L or stock release statement with labelled amounts and currencies.');
    return {type,facts,issues,assets};
  }
  globalThis.EquityDocs=Object.freeze({parse});
  if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.EquityDocs;
})();
