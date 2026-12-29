// ITRSnap | domestic evidence adapters | FY 2025-26
// https://www.incometax.gov.in/iec/foportal/ais-faq
// https://static.insight.gov.in/resources/pdf/AIS%20FAQs_v9.0.0.pdf
// https://traces61contents.tdscpc.gov.in/en/faq-taxpayer-26AS-general.html
// https://www.incometaxindia.gov.in/documents/d/guest/103120000000007849-pdf
// Currency remains INR including paise. Round only after reconciling the category.
// PAN/TAN keys are temporary identity checks. Never put them into user-visible notes.
(() => {
  'use strict';
  const clean = v => String(v ?? '').replace(/[\u00a0\s|]+/g, ' ').trim();
  const norm = v => clean(v).toLowerCase().replace(/[^a-z0-9]/g, '');
  const val = v => {
    if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) <= 1e12 ? v : null;
    const s = clean(v).replace(/^(?:₹|inr|rs\.?)\s*/i, '');
    const x = s[0] === '(' && s.endsWith(')') ? '-' + s.slice(1,-1) : s;
    if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(x)) return null;
    const n = Number(x.replaceAll(',', ''));
    return Math.abs(n) <= 1e12 ? n : null;
  };
  const pan = /\b[A-Z]{5}\d{4}[A-Z]\b/i, tan = /\b[A-Z]{4}\d{5}[A-Z]\b/i;
  const same = (x,y) => Math.round(x*100) === Math.round(y*100);
  const sum = list => list.reduce((n,x)=>n+Math.round(x*100),0)/100;
  const locate = (labels, pattern) => labels.findIndex(k=>pattern.test(k));
  function identifier(lines, label, token) {
    for (let i=0;i<Math.min(lines.length,90);i++) {
      const at=lines[i].match(label);
      if (!at) continue;
      // Use adjacent tokens only. An employer PAN elsewhere must never stand in for the employee.
      const re=new RegExp('^\\s*(?:[:\\-^]|\\(PAN\\))?\\s*('+token.source+')','i');
      let m=lines[i].slice(at.index+at[0].length).match(re);
      if (!m&&!(lines[i].slice(at.index+at[0].length).includes(':')&&lines[i].slice(at.index+at[0].length).replace(':','').trim())) {
        const next=(lines[i+1]||'').match(new RegExp(token.source,'gi'));
        if (next?.length===1 && !/\b(?:employer|deductor|collector)\b/i.test(lines[i+1])) m=['',next[0]];
      }
      if (m) return m[1].toUpperCase();
    }
  }
  function parse(doc={}) {
    const tables=Array.isArray(doc.tables)?doc.tables:[];
    const raw=String(doc.text||tables.map(t=>t.rows.map(r=>r.join('\t')).join('\n')).join('\n')).replace(/\r\n?/g,'\n').replace(/[–—−]/g,'-');
    const lines=raw.split(/[\n\f]/).map(clean).filter(Boolean);
    const head=lines.slice(0,80).join(' ').slice(0,6000);
    const name=String(doc.name||'').replace(/[_-]/g,' ');
    const json=doc.json;
    const auto=!doc.type||doc.type==='auto';
    const type=!auto ? doc.type :
      /\b(?:annual information statement|taxpayer information summary|part *b[12] *-? *information relating to)\b/i.test(head)||
      !!(json&&(json.partB||json.ais||json.tis||json.AIS||json.TIS))||/\bSFT-01[5-8]\b/i.test(head)?'ais':
      /\bform(?: no\.?)? *16\b/i.test(head)&&!/\b(?:annual tax statement|form 26as)\b/i.test(head)?'form16':
      /\b(?:form(?: no\.?)? *26 ?as|annual tax statement|tan of deductor|part *-? *(?:i|a) *[:-] *details of tax deducted)\b/i.test(head)?'26as':
      /\b(?:form(?: no\.?)? *16|gross salary.{0,45}section 17|summary of amount paid *\/ *credited and tax deducted)\b/i.test(head)?'form16':
      /\b(?:ais|tis)\b/i.test(name)?'ais':/\b26 *as\b/i.test(name)?'26as':/\bform *16\b/i.test(name)?'form16':null;
    if (!['26as','form16','ais'].includes(type)) return null;
    const result={type,facts:[],issues:[]};
    const issue=(key,message)=>{
      if(!result.issues.some(i=>i.message===message))result.issues.push({key,message});
    };
    const fact=(key,amount,ref)=>{
      if (amount!==null&&Number.isFinite(amount)&&amount>=0&&amount<=1e12) result.facts.push({key,amount,ref});
      else issue(key,'A total is negative or unclear. Check the original statement.');
    };
    const id=identifier(lines,type==='form16'?/\b(?:pan (?:of (?:the )?)?employee|employee(?:'s)? pan)\b/i:/\b(?:permanent account number(?: *\(pan\))?|assessee pan|pan(?: of taxpayer)?)\b/i,pan);
    if(id)result.identity=id;
    // Official PDFs often print several identifiers in one header. Use
    // the employee's column and never infer it from the employer's PAN.
    const matrix=raw.split(/[\n\f]/,80).map(row=>row.split(/[\t^|]/).map(clean));
    for(let r=0;r<matrix.length-1;r++){
      const row=matrix[r],below=matrix[r+1];
      if(row.length<2||below.length!==row.length)continue;
      for(let c=0;c<row.length;c++){
        const h=norm(row[c]),v=below[c].toUpperCase();
        const own=type==='form16'?/^(?:panoftheemployee|panofemployee|employeepan|panoftheemployees)$/:/^(?:pan|assesseeepan|assesseepan|permanentaccountnumberpan|permanentaccountnumber)$/;
        if(own.test(h)&&v.length===10&&pan.test(v))result.identity=v;
        if(type==='form16'&&/^(?:tanofdeductor|tanoftheemployer|tanofemployer|employertan)$/.test(h)&&v.length===10&&tan.test(v))result.issuer=v;
      }
    }
    const ctx={raw,lines,tables,json,result,issue,fact,name:doc.name};
    let salaryEntry=false;
    if(type==='26as')salaryEntry=traces(ctx);
    else if(type==='form16')salary(ctx);
    else salaryEntry=annual(ctx);
    // A section 192 row is evidence of salary, not a gross salary amount.
    if(salaryEntry&&!result.facts.some(x=>x.key==='salary')&&!result.issues.some(x=>x.key==='salary')){
      issue('salary','A salary tax entry appears in this statement. Add Form 16 Part B from each employer or confirm gross salary.');
    }
    return result;
  }
  function salary({lines,result,issue,fact}){
    const issuer=identifier(lines,/\btan (?:of (?:the )?)?(?:employer|deductor)\b/i,tan);
    if(issuer&&!result.issuer)result.issuer=issuer;
    const all=lines.join('\n');
    const names=['salary','salaryTds','perquisite','oldDeductions'];
    const bag=Object.fromEntries(names.map(k=>[k,[]]));
    const put=(key,x)=>{if(x!==null)bag[key].push(x)};
    const grossCount=(all.match(/\bgross salary\b/gi)||[]).length;
    const totalCount=(all.match(/summary of amount paid *\/ *credited/gi)||[]).length;
    if(grossCount>1||totalCount>1){
      issue('salary','Multiple salary summaries found. Provide one Form 16 per employer.');
      return;
    }
    const helper=globalThis.Form16?.read(all);
    const after=(i,m)=>{
      const content=lines[i].slice(m[0].length).trim().replace(/^[:=]\s*/,'');
      return val(/^(?:rs\.?|inr|₹)?$/i.test(content)?lines[i+1]:content);
    };
    let start=-100,summary=-100;
    for(let i=0;i<lines.length;i++){
      const s=lines[i];let m;
      if((m=s.match(/^(?:1[.)]?\s*)?(?:total )?gross salary\b(?:\s*\(.*?\))?/i))){
        start=i;put('salary',after(i,m));
      }
      if(i-start<18&&(m=s.match(/^(?:1\.?\s*)?(?:\(d\)|d[.)])\s*total\b(?:\s*[\[(] *(?:1?\(?a\)? *\+ *1?\(?b\)? *\+ *1?\(?c\)?) *[\])])?/i)))put('salary',after(i,m));
      if((m=s.match(/^(?:1\.?\s*)?(?:\(b\)|b[.)])?\s*value of perquisites (?:under section|u\/s) 17\s*\(2\)(?:\s*\(.*\))?/i)))put('perquisite',after(i,m));
      if((m=s.match(/^(?:1\.?\s*)?\(e\)\s*reported total amount of salary received from other employer(?:\(s\)|s)?/i))&&after(i,m)>0)issue('salary','This certificate refers to another employer. Include that employer’s Form 16 once.');
      if((m=s.match(/^(?:\d+[.)]?\s*)?(?:aggregate of deductible amount|total deductions?) under chapter vi[- ]?a(?:\s*\([^)]*\))?/i)))put('oldDeductions',after(i,m));
      if((m=s.match(/^(?:total )?(?:salary tds|tax deducted at source(?:\s*\(tds\))?|tds (?:deducted|on salary)|total tds)\b/i)))put('salaryTds',after(i,m));
      if(/summary of amount paid *\/ *credited/i.test(s))summary=i;
      if(i-summary<25&&/^total(?:\s*\(rs\.?\))?\s*[:\s]/i.test(s)){
        const values=s.replace(/^total(?:\s*\(rs\.?\))?\s*:?\s*/i,'').split(/\s+/).map(val);
        if(values.length===3&&values.every(v=>v!==null)&&values[1]<=values[0]){
          if(same(values[1],values[2]))put('salaryTds',values[1]);
          else issue('salaryTds','The employer’s tax deducted and tax deposited totals differ. Check Part A against Form 26AS.');
        }
      }
    }
    const unusableNPS=all.match(/(?:80ccd\s*\(2\)|employer.{0,20}pension)[^\n]{0,100}/ig)?.some(x=>/[1-9]/.test(x.replace(/80ccd\s*\(2\)/i,'')));
    const labels={salary:'Part B · gross salary',salaryTds:'Part A · employer TDS',perquisite:'Part B · benefits under 17(2)',oldDeductions:'Part B · Chapter VI-A'};
    for(const key of names){
      const options=[...new Set(bag[key])];
      if(key==='oldDeductions'&&unusableNPS){issue(key,'Check employer pension contributions separately before comparing regimes.');continue}
      if(options.length>1){issue(key,'The certificate contains conflicting figures for '+labels[key]+'.');continue}
      const n=options[0]??(key==='salary'?helper?.salary:key==='salaryTds'?helper?.tds:null);
      if(n!=null)fact(key,n,labels[key]);
    }
    if(!result.facts.some(f=>f.key==='salary'))issue('salary','Find the gross salary total on Form 16 Part B, row 1(d), before the standard deduction.');
    if(!result.facts.some(f=>f.key==='salaryTds')&&!result.issues.some(i=>i.key==='salaryTds'))issue('salaryTds','Check this employer’s TDS on the Part A summary.');
  }

  // In TRACES exports the deductor totals and the transaction detail repeat
  // the same money. Match the two where possible. Keep buyer-side TDS,
  // TCS and other parts out of the taxpayer's TDS claim.
  function traces({raw,fact,issue}){
    let part='I',group,header,unsafe=false,hasTcs=false,hasSpecial=false,salaryEntry=false;
    const groups=[],totals=[];
    const addGroup=(total=null)=>{group={total,entries:[]};groups.push(group)};
    for(const line of raw.split(/[\n\f]/)){
      const s=clean(line.replaceAll('^',' '));
      if(!s)continue;
      const p=s.match(/^\s*part\s*-?\s*(I{1,3}|IV|V(?:I{1,3})?|IX|X|A[12]?|[B-H])\b/i);
      if(p){part=p[1].toUpperCase();group=null;header=null;continue}
      if(!['I','A'].includes(part)){
        if(['VI','B'].includes(part)&&tan.test(s)&&/\d\s+[\d,]+(?:\.\d+)?$/.test(s))hasTcs=true;
        if(['III','IV','A2'].includes(part)&&/^\d+\s/.test(s))hasSpecial=true;
        continue;
      }
      const split=line.includes('^')?'^':line.includes('\t')?'\t':line.includes('|')?'|':null;
      const cells=split?line.split(split).map(clean):s.split(' ');
      const cols=cells.map(norm);
      const deposited=locate(cols,/^(?:total)?(?:tdsdeposited|taxdeposited|taxdeposit|tdscredited)(?:rs|inr)?$/);
      const deducted=locate(cols,/^(?:total)?(?:taxdeducted|tdsdeducted|tds)(?:rs|inr)?$/);
      if(split&&deposited>=0){
        header={deposited,deducted,status:locate(cols,/^(?:statusofbooking|bookingstatus|status)$/),isDetail:cols.some(c=>c==='section'||c==='transactiondate')};
        continue;
      }
      const isCollector=tan.test(s)&&!/\btan of\b/i.test(s);
      const detail=s.match(/^(?:\d+\.?\s+)?((?:19[2-9]|9[2-9])[a-z]{0,3}(?:\([a-z]\))?)\s+\d{1,2}[-/ ](?:[a-z]{3}|\d{1,2})[-/ ]\d{2,4}/i);
      const total=s.match(/^(?:grand\s+)?total\s+(?:tds(?:\s+(?:deposited|credited|deducted))?|tax deducted at source)(?:\s*\(.*?\))?\s*[:=]?\s*(?:₹\s*|rs\.?\s*)?([\d.,]+)$/i);
      if(total){const amount=val(total[1]);if(amount!==null)totals.push(amount);continue}
      if(!isCollector&&!detail&&!(header&&split&&/^\d+$/.test(cells[0])&&cells.length>header.deposited))continue;
      let a,b,status='';
      const atKnownColumns=split&&header&&cells.length>header.deposited&&(!isCollector||!header.isDetail)&&(!detail||header.isDetail);
      if(atKnownColumns){
        a=header.deducted<0?val(cells[header.deposited]):val(cells[header.deducted]);
        b=val(cells[header.deposited]);status=header.status<0?'':cells[header.status];
      }else{
        if(!isCollector&&!detail)continue;
        if(isCollector&&!/\d$/.test(s))continue;
        if(split==='^'&&cells.at(-1)==='')cells.pop();
        a=val(cells.at(-2));b=val(cells.at(-1));
        if(detail)status=s.match(/\b([FUPOM])\s+\d{1,2}[-/ ]/i)?.[1]||'';
      }
      if(a===null||b===null||!same(a,b)||status&&!/^(?:F|final)$/i.test(status)){
        unsafe=true;continue;
      }
      if(detail?.[1]==='192'&&b>0&&!/\binactive\b/i.test(s))salaryEntry=true;
      if(isCollector||atKnownColumns&&!header.isDetail&&!detail)addGroup(b);
      else {if(!group)addGroup();group.entries.push(b)}
    }
    const credits=groups.map(g=>{
      const amount=sum(g.entries);
      if(g.total!==null&&g.entries.length&&!same(g.total,amount))unsafe=true;
      return g.total??amount;
    });
    const total=sum(credits);
    if(new Set(totals).size>1||groups.length&&totals.some(t=>!same(total,t)))unsafe=true;
    if(hasSpecial)unsafe=true;
    if(hasTcs)issue('otherCredits','Form 26AS includes tax collected at source. Check TCS with your other tax payments.');
    if(unsafe)issue('tds','Check the full TDS credit in Form 26AS. Some entries are provisional, inconsistent or outside Part I.');
    else if(groups.length||totals.length)fact('tds',groups.length?total:totals[0],'Form 26AS · TDS deposited');
    else issue('tds','No complete TDS summary found. Try the original TRACES text file or check total TDS deposited.');
    return salaryEntry;
  }

  function category(text){
    const s=clean(text);
    if(/\b(?:purchase of|interest paid on|interest on loan|outward|deposit of cash|credit card|property)\b/i.test(s))return '';
    if(/SFT-01[58]\b|^dividends?\b|^income from dividend/i.test(s))return 'dividends';
    if(/SFT-016\b|^interest (?:from|income|on (?:deposits|savings|income tax refund|bonds|securities))|^interest$/i.test(s))return 'interest';
    if(/^sale of (?:listed |equity |unlisted )?(?:shares?|securities|mutual fund|units)|SFT-017\b/i.test(s))return 'saleProceeds';
    if(/^(?:gross )?salary(?: income)?$/i.test(s))return 'salary';
    if(/^(?:total )?(?:tds(?: deposited)?|tax deducted at source)$/i.test(s))return 'tds';
    return '';
  }
  function annual({name,lines,tables,json,result,fact,issue}){
    const ledger=new Map(),bad=new Set();
    let salaryEntry=false;
    const priority={tis:5,summary:4,detail:3,sft:2,withheld:1};
    function track(key,v,kind,ref){
      if(!key)return;
      const x=val(v);
      if(x===null){bad.add(key);return}
      if(!ledger.has(key))ledger.set(key,new Map());
      const options=ledger.get(key);
      if(!options.has(kind))options.set(kind,{ref,values:[]});
      options.get(kind).values.push(x);
    }
    function grid(head,rows,title){
      const labels=head.map(h=>norm(h?.name||h));
      const idx=p=>locate(labels,p);
      const code=idx(/^(?:informationcode|infocode)$/);
      const cat=idx(/^(?:informationcategory|category|incomehead|incometype|description|informationdescription)$/);
      const accepted=idx(/^(?:valueacceptedbytaxpayer|acceptedbytaxpayer|revisedvalue|derivedvalue|amountaccepted|acceptedvalue)/);
      const processed=idx(/^(?:valueprocessedbysystem|processedvalue|processedamount|processedbysystem)$/);
      const amt=idx(/^(?:amount|amountinr|totalamount|amountreported|reportedamount|reportedvalue|value|derivedamount)$/);
      const status=idx(/^status$/);
      const tds=idx(/^(?:tdsdeposited|taxdeposited|tdscredited|totaltdsdeposited)$/);
      const deducted=idx(/^(?:tdsdeducted|taxdeducted|amountoftaxdeducted)$/);
      const gross=idx(/^grosssalary$/),paid=idx(/^amountpaidcredited$/);
      const interest=idx(/^interestamount$/),dividend=idx(/^dividendamount$/),sale=idx(/^sales?consideration$/);
      const minor=idx(/^minorhead$/),tax=idx(/^totalabcd$/);
      if([amt,accepted,processed,tds,gross,interest,dividend,sale,tax].every(n=>n<0))return false;
      const used=new Set();
      rows.forEach((row,i)=>{
        if(!Array.isArray(row)||!row.length||/^(?:grand )?total\b/i.test(clean(row[0])))return;
        if(status>=0&&row[status]&&!/^(?:active|final|f)$/i.test(clean(row[status])))return;
        const summary=clean(row[code]||'')+' '+clean(row[cat]||title);
        const key=category(summary);
        const ref='AIS · row '+(i+1);
        const tsn=idx(/^tsn$/);
        if(tsn>=0&&row[tsn]&&row[tsn]!=='-'){
          if(used.has(row[tsn]))return;
          used.add(row[tsn]);
        }
        // Salary withholding grids may only show quarterly payments and credits.
        const section192=/^TDS-192\b/i.test(clean(summary));
        if((section192||key==='salary'&&(tds>=0||deducted>=0))&&
           [paid,tds,deducted,section192?amt:-1].some(col=>col>=0&&val(row[col])>0))salaryEntry=true;
        if(tds>=0){
          if(deducted>=0&&val(row[deducted])!==val(row[tds]))bad.add('tds');
          else track('tds',row[tds],'detail','AIS · TDS deposited');
        }
        if(gross>=0)track('salary',row[gross],'detail','AIS · salary annexure');
        if(interest>=0)track('interest',row[interest],'detail','AIS · interest received');
        if(dividend>=0)track('dividends',row[dividend],'detail','AIS · dividend income');
        if(sale>=0)track('saleProceeds',row[sale],'detail','AIS · sale consideration');
        if(minor>=0&&tax>=0&&/\b(?:100|300)\b|advance tax|self.assessment/i.test(clean(row[minor]))){
          const fy=idx(/^financialyear$/);
          if(fy<0||/^2025[-/](?:26|2026)$/.test(clean(row[fy])))track('otherCredits',row[tax],'detail','AIS · advance and self-assessment payments');
        }
        if((cat>=0||code>=0||title)&&key){
          const t=accepted>=0?accepted:processed;
          if(t>=0)track(key,row[t],'tis','TIS · category summary');
          else if(amt>=0&&!/^TDS-/i.test(summary))track(key,row[amt],code>=0?'sft':'summary',ref);
        }
      });
      return true;
    }
    function jsonGrids(obj,title='',depth=0){
      if(depth>14||!obj||typeof obj!=='object')return;
      if(Array.isArray(obj)){
        const first=obj[0];
        if(first&&typeof first==='object'&&!Array.isArray(first)){
          const names=Object.keys(first);
          if(grid(names,obj.map(r=>names.map(k=>r?.[k])),title))return;
        }
        obj.forEach(r=>jsonGrids(r,title,depth+1));return;
      }
      if(Array.isArray(obj.columnLabel)&&Array.isArray(obj.columnData)){
        grid(obj.columnLabel,obj.columnData,title);return;
      }
      // The portal repeats the same transactions in a reporter-level rollup (l2).
      if(obj.l1?.columnData){jsonGrids(obj.l1,obj.title||title,depth+1);return}
      for(const [k,v] of Object.entries(obj)){
        if(k==='l2'||k==='partA'||k==='metadata'||k==='header'||k==='footer')continue;
        if(depth<=2&&category(k)&&val(v)!==null)track(category(k),v,'summary','AIS · summary');
        else if(v&&typeof v==='object')jsonGrids(v,obj.title||title,depth+1);
      }
    }
    if(json){
      const ident=json?.metadata?.loggedInPan||json?.header?.pan||json?.pan;
      if(typeof ident==='string'&&ident.length===10&&pan.test(ident))result.identity=ident.toUpperCase();
      jsonGrids(json.partB||json);
    }
    const isPdf=/\.pdf$/i.test(name||'')||tables.some(t=>/^Page \d+$/.test(t.name));
    for(const table of isPdf?[]:tables){
      const labels=table.rows||[];
      for(let i=0;i<Math.min(30,labels.length);i++){
        if(grid(labels[i],labels.slice(i+1),table.name))break;
      }
    }
    // PDF source summary rows finish in a transaction count and amount.
    // Never multiply the amount by that count or add the child detail rows.
    if(!json&&(!tables.length||!ledger.size)){
      let tdsBlock=false;
      const seen=new Set();
      for(let i=0;i<lines.length;i++){
        const s=lines[i],ref='AIS · line '+(i+1);
        if(/(?:TDS|tax) deducted.*(?:TDS|tax) deposited/i.test(s)){tdsBlock=true;continue}
        if(/SFT-|information code|^part b|^TCS-/i.test(s))tdsBlock=false;
        if(tdsBlock){
          const tx=s.match(/\b([\d,]+(?:\.\d{1,2})?)\s+([\d,]+(?:\.\d{1,2})?)\s+([\d,]+(?:\.\d{1,2})?)\s+active\b/i);
          if(tx){
            if(val(tx[2])!==val(tx[3]))bad.add('tds');
            else track('tds',tx[3],'detail','AIS · TDS deposited');
            continue;
          }
        }
        let m=s.match(/^(?:\d+[.)]?\s+)?((?:SFT-01[5-8]|TDS-(?:194A?|194K|193|192|ANNEX2))\b[^ ]*)(.*)/i);
        if(m){
          const bits=m[2].match(/\s(\d+)\s+([\d,]+(?:\.\d{1,2})?)$/);
          const code=m[1].toUpperCase(),key=code.startsWith('TDS-')?({'TDS-194':'dividends','TDS-194K':'dividends','TDS-194A':'interest','TDS-193':'interest','TDS-ANNEX2':'salary'})[code]:category(m[1]+' '+m[2]);
          if(/^TDS-192\b/.test(code)&&bits&&val(bits[2])>0&&!/\binactive\b/i.test(s))salaryEntry=true;
          if(!key)continue;
          if(!bits){bad.add(key);continue}
          if(seen.has(s))continue;
          seen.add(s);
          track(key,bits[2],code.startsWith('SFT-')?'sft':'withheld',ref);continue;
        }
        m=s.match(/^(?:\d+[.)]?\s+)?((?:salary|interest|dividend|gross salary|sale of |total tds|tds deposited|tax deducted at source)[a-z ()/._-]{0,100}?)\s*[:=]?\s+([\d,]+(?:\.\d{1,2})?)(?:\s+([\d,]+(?:\.\d{1,2})?))?$/i);
        if(m){
          const k=category(m[1]);
          if(!k||/^interest amount|^dividend amount/i.test(m[1]))continue;
          track(k,m[3]??m[2],m[3]?'tis':'summary',m[3]?'TIS · accepted category total':ref);
        }
      }
    }
    for(const [key,options] of ledger){
      const order=[...options.keys()].sort((a,b)=>priority[b]-priority[a]);
      const top=order[0],best=options.get(top);
      if(bad.has(key)&&priority[top]<priority.tis)continue;
      if(top==='withheld'&&key!=='salary')issue(key,'Only withholding records were available for '+key+'. Check for additional amounts without TDS.');
      const amount=sum(best.values);
      if(top==='sft'&&options.has('withheld')&&sum(options.get('withheld').values)>amount)
        issue(key,'The withholding records exceed the SFT '+key+' report. Check the TIS value before using it.');
      fact(key,amount,best.values.length>1?'AIS · '+best.values.length+' contributing rows':best.ref);
    }
    for(const key of bad)if(!ledger.get(key)?.has('tis'))issue(key,'An AIS entry for '+key+' could not be confirmed. Check the final category total in TIS.');
    if(!result.facts.length&&!result.issues.length&&!salaryEntry)issue('','No usable AIS figures found. Try a text-based AIS PDF or Taxpayer Information Summary.');
    return salaryEntry;
  }
  const api=Object.freeze({parse});
  globalThis.IndiaDocs=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
