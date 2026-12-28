// State stays in memory. Dates are civil dates in India, amounts are INR.
const rows = {
  salary:['Salary before standard deduction','Include taxable stock perquisites once. No HRA exemption modelled.'],
  interest:['Interest','Savings, deposits and other taxable interest.'],
  dividends:['Dividends','Enter gross income before withholding.'],
  stcg:['Short-term gains · 111A','Eligible equity shares or equity funds only.'],
  ltcg:['Long-term gains · 112A','Eligible gains before the ₹1.25 lakh threshold.'],
  otherGains:['Other short-term gains','Only amounts already classified at slab rates.'],
  fno:['F&O trading','Net taxable business result, after expenses.'],
  business:['Other business','Net taxable result excluding F&O and freelance amounts.'],
  freelance:['Freelance work','Net taxable professional result, excluding other rows.'],
  oldDeductions:['Old regime deductions','Eligible Chapter VI-A total, excluding standard deduction.'],
  tds:['TDS','Tax deducted in India. Exclude overseas withholding.'],
  otherCredits:['Other tax credits','TCS, advance tax and self-assessment tax paid.']
};
const keys = Object.keys(rows), incomeKeys = keys.slice(0,9), sources=['records','reported','filed'];
const businessKeys = ['fno','business','freelance'];
const numericNames = new Set([...keys,'peak','closing','cyIncome','cyProceeds','perquisite','sale','basis','foreignTax','asset','income','overlap','explained','amount']);
const filled = v => v!=='' && v!=null;
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const inr = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2});
function money(v){return filled(v)&&Number.isFinite(v)?inr.format(v):'—'}
function today(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date())}
function fmt(iso){return iso && Number.isFinite(Date.parse(iso))?new Date(iso).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'—'}
function emptyCase(){
  const amounts=()=>Object.fromEntries(keys.map(k=>[k,'']));
  return {format:'Taxfold-AY2026-v1',sample:false,inbox:TaxMatch.blank(),guide:blankGuide(),profile:'',complex:false,records:amounts(),reported:amounts(),filed:amounts(),
    assets:[],items:[],fast:emptyFast(),correction:'',notices:[],memo:'',businessActive:false,checks:{data:false,utility:false,ack:false,verified:false}};
}
function example(){
  const x=emptyCase(); x.sample=true; x.profile='resident'; x.businessActive=true;
  Object.assign(x.records,{salary:1860000,interest:36400,dividends:18000,stcg:54000,ltcg:165000,fno:92000,freelance:200000,oldDeductions:180000,tds:248000,otherCredits:30000});
  Object.assign(x.reported,{salary:1860000,interest:40800,dividends:18000,tds:243000,otherCredits:30000});
  Object.assign(x.filed,{salary:1860000,interest:32000,dividends:18000,stcg:54000,ltcg:165000,fno:92000,freelance:200000,oldDeductions:180000,tds:243000,otherCredits:30000});
  x.assets.push({...emptyAsset(),name:'Example stock award',kind:'rsu',country:'United States',acquired:'2025-07-08',peak:352000,closing:330000,perquisite:280000,dividends:3500,cyIncome:3500,foreignTax:875,salaryChecked:true,dividendsChecked:true});
  Object.assign(x.fast,{explained:300000,income:2200});
  return x;
}
// Validate and reconstruct from a known shape. Do not merge arbitrary saved properties into live state.
function restoreCase(x){
  const fail=()=>{throw Error('Unexpected data in this file. Open a valid ITRSnap AY 2026–27 snapshot.')};
  function read(template,val,k=''){
    if(k==='inbox')return TaxMatch.restore(val);
    if(Array.isArray(template)){
      if(!Array.isArray(val)||val.length>250)fail();
      return val.map(v=>read(k==='assets'?emptyAsset():k==='items'?emptyItem():emptyNotice(),v));
    }
    if(typeof template==='object'){
      if(!val||typeof val!=='object'||Array.isArray(val)||Object.keys(template).length!==Object.keys(val).length)fail();
      return Object.fromEntries(Object.keys(template).map(key=>{
        if(!Object.hasOwn(val,key))fail();
        return [key,read(template[key],val[key],key)];
      }));
    }
    if(numericNames.has(k)&&val!==''){
      if(!Number.isSafeInteger(val)||Math.abs(val)>1e12||val<0&&!businessKeys.includes(k))fail();
    }else if(typeof template!==typeof val||typeof val==='string'&&val.length>12000)fail();
    if(['form1','issue','receipt','form3','acquired','eventDate','disposed','due','received'].includes(k)&&val!==''&&
      (!/^[1-9]\d{3}-\d\d-\d\d$/.test(val)||!Number.isFinite(Date.parse(val))||new Date(val).toISOString().slice(0,10)!==val))fail();
    return val;
  }
  const clean=read(emptyCase(),{inbox:TaxMatch.blank(),...x});
  if(!['0','1','2','3','4'].includes(clean.guide.step))fail();
  if(clean.format!==emptyCase().format||!['','resident','other'].includes(clean.profile))fail();
  return clean;
}
function sumFields(obj,fields){return fields.reduce((s,k)=>s+(obj[k]||0),0)}
function deltas(source){return keys.filter(k=>filled(d[source][k])&&filled(d.records[k])&&d[source][k]!==d.records[k])}
function activeBusiness(){return d.businessActive||businessKeys.some(k=>filled(d.records[k]))}
function estimate(){
  const blocked=msg=>({old:null,new:null,flags:[msg]});
  if(d.inbox.files.length&&!d.inbox.applied)return blocked('Complete your document review before using the estimate.');
  if(d.inbox.hold)return blocked('Some document checks are on hold. Resolve them in Documents before using the estimate.');
  if(d.profile!=='resident')return blocked(d.profile==='other'?'This estimate only covers resident and ordinarily resident individuals under 60. Keep using the review tools and verify tax in the official utility.':'Confirm your age group and residency in Income & credits before calculating.');
  if(d.complex)return blocked('Your entries need a calculation outside this version. Use the official utility to include all taxable amounts and reliefs.');
  if(unanswered().length)return blocked('Enter amounts for '+unanswered().join(', ')+'. Use 0 only if you confirmed that amount.');
  if(!incomeKeys.some(k=>filled(d.records[k])))return blocked('Enter at least one income amount in your records to compare regimes.');
  return TaxCalc.calculate(Object.fromEntries(Object.entries(d.records).filter(([,v])=>filled(v))));
}
function getPath(path){return path.split('.').reduce((o,k)=>o[k],d)}
function setPath(path,v){
  const parts=path.split('.'), key=parts.pop();
  const obj=parts.reduce((o,k)=>Object.hasOwn(o,k)?o[k]:null,d);
  if(!obj||!Object.hasOwn(obj,key))throw Error('Unexpected field');
  obj[key]=v;
}
function external(url,label){return `<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)} ↗</a>`}
function button(label,action,className=''){return `<button type="button" data-action="${esc(action)}" class="${esc(className)}">${esc(label)}</button>`}
function field(path,label,type='number',hint=''){
  const val=esc(getPath(path)), key=path.split('.').pop();
  const props=`data-path="${path}" autocomplete="off" spellcheck="false" aria-label="${esc(label)}"`;
  const attr=type==='number'?`step="1" min="${businessKeys.includes(key)?'-1000000000000':'0'}" max="1000000000000" placeholder="—" inputmode="${businessKeys.includes(key)?'decimal':'numeric'}"`:type==='date'?'min="1900-01-01" max="2100-12-31"':'maxlength="220"';
  const input=type==='textarea'?`<textarea ${props} maxlength="12000">${val}</textarea>`:`<input ${props} type="${type}" ${attr} value="${val}">`;
  return `<label>${esc(label)}${input}${hint?'<small>'+esc(hint)+'</small>':''}</label>`;
}
function select(path,label,options){
  return `<label>${esc(label)}<select data-path="${path}">${Object.entries(options).map(([key,name])=>`<option value="${esc(key)}" ${key===getPath(path)?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
}
function check(path,label){return `<label class="check"><input type="checkbox" data-path="${path}" ${getPath(path)?'checked':''}>${esc(label)}</label>`}
function notes(list,kind='warn'){return list.length?`<div class="box ${kind}">${list.map(t=>'<p>'+esc(t)+'</p>').join('')}</div>`:''}
