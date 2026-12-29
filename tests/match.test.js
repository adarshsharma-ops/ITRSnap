'use strict';
// Synthetic uploads only. Exercise the same public parsers and batch API as the UI.
const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const file of ['form16','india-docs','prefill','equity-docs','import','tax','match'])require('../'+file+'.js');
const M=globalThis.TaxMatch;
const keys=['salary','interest','dividends','stcg','ltcg','otherGains','fno','business','freelance','tds','otherCredits','oldDeductions'];
const amounts=()=>Object.fromEntries(keys.map(k=>[k,'']));
const fresh=()=>({records:amounts(),filed:amounts(),reported:amounts(),profile:'resident',assets:[],inbox:M.blank(),
  guide:{step:'0'},checks:{data:true,utility:true}});
const payload=(text,name='private-synthetic-file.txt')=>({text,name,type:'auto',tables:[],json:null});
const json=v=>({...payload(JSON.stringify(v),'synthetic.json'),json:v});
const table=(rows,name='Zerodha.xlsx')=>{
  const all=[['Financial Year 2025-26'],...rows];
  return {...payload(all.map(r=>r.join('\t')).join('\n'),name),tables:[{name:'Data',rows:all}]};
};
const form16=()=>payload([
 'FORM NO. 16','Assessment Year 2026-27','Employee PAN: SYNPA1234Q','TAN of Employer: SYNA54321X','Part A',
 'Summary of amount paid/credited and tax deducted at source',
 'Quarter(s) Amount paid/credited Amount of tax deducted Amount of tax deposited',
 'Total (Rs.) 12,35,000 90,000 90,000','Part B','1. Gross Salary',
 '(b) Value of perquisites under section 17(2) Rs. 35,000','(d) Total ₹12,35,000'
].join('\n'));
const ais=()=>payload([
 'Annual Information Statement','Financial Year 2025-26',
 '1 SFT-015 Dividend income Example 1 1,500','2 SFT-016(SB) Savings Interest Bank 1 80',
 '3 SFT-016(TD) Term deposits Bank 3 1,250','4 SFT-017 Sale of listed equity 2 1,00,000'
].join('\n'));
const credit=()=>payload('FORM 26AS\nFY 2025-26\nPART I\n1 Sample Corp SYNA54321X 12,35,000 90,000 90,000');
const broker=()=>table([['Symbol','Sale Date','Sell Value (INR)','STCG 111A (INR)','LTCG 112A (INR)','Gross Dividend (INR)'],
 ['ABC','2025-06-12','100000','12000','4200','1500']]);
const rsu=(unit='INR',n=35000)=>table([['Symbol','Country','Vest Date','Release Date','Taxable Perquisite ('+unit+')'],
 ['TEST','United States','2025-11-02','2025-11-03',String(n)]],'Stock award.xlsx');
const prefill=(pan='SYNPA1234Q')=>json({metadata:{financialYear:'2025-26'},personalInfo:{pan,assesseeVerName:'private-marker'},
 form24q:{incomeDeductions:{salary:1200000,profitsInSalary:0,perquisitesValue:35000}},
 form26as:{tdsOnSalaries:{tdsOnSalary:[{totalTDSSal:90000,incChrgSal:1235000}]}}});
const prior=(pan='SYNPA1234Q')=>json({ITR:{ITR1:{Form_ITR1:{FormName:'ITR-1',AssessmentYear:'2026'},PersonalInfo:{PAN:pan},
 ITR1_IncomeDeductions:{GrossSalary:1210000},TaxPaid:{TaxesPaid:{TDS:88000,TCS:0,AdvanceTax:0,SelfAssessmentTax:0}}}}});
const parse=async doc=>M.parse(doc,await M.hash(doc.text));
async function load(...docs){
 const d=fresh();
 for(const doc of docs)M.add(d.inbox,await parse(doc));
 return d;
}
const pending=d=>M.plan(d).questions.map(q=>q.id);
const set=(d,answers)=>Object.assign(d.inbox.answers,answers);
const unidentifiable=/SYNPA1234Q|SYNA54321X|private-marker|private-synthetic-file|Sample Corp|FORM NO. 16|Zerodha\.xlsx/i;

test('five uploads reconcile once, preserve evidence, and never double count the benefit, credits or gross sale',async()=>{
 const d=await load(form16(),ais(),credit(),broker(),rsu());
 const original=structuredClone(d);
 const p=M.plan(d);
 assert.deepEqual(d,original,'preview cannot edit the return');
 assert.deepEqual(p.questions,[]);
 assert.deepEqual(p.records,{salary:1235000,tds:90000,dividends:1500,interest:1330,stcg:12000,ltcg:4200});
 assert.equal(p.reported.tds,90000);
 assert.equal(p.assets[0].perquisite,35000);
 assert.equal(p.lines.filter(f=>f.key==='perquisite').length,2);
 assert.equal(p.lines.filter(f=>f.key==='saleProceeds').length,2);
 assert.ok(p.matches>=3);
 assert.ok(p.lines.every(f=>f.kind&&f.label&&f.ref));
 assert.doesNotMatch(JSON.stringify(p),unidentifiable);
 M.apply(d);
 assert.equal(d.guide.step,'4');
 assert.equal(d.checks.utility,false);assert.equal(d.checks.data,false);
 assert.equal(d.records.salary,1235000);
 assert.doesNotMatch(JSON.stringify(d.inbox),unidentifiable);
 const once=structuredClone(d);
 d.inbox=M.restore(JSON.parse(JSON.stringify(d.inbox)));
 M.apply(d);
 assert.deepEqual(d,once,'re-apply must not accumulate amounts or lots');
});

test('a corrected or additional credit does not overwrite a conflict without an answer',async()=>{
 const revised=credit();revised.text=revised.text.replaceAll('90,000','91,000');
 const d=await load(form16(),revised);
 assert.deepEqual(pending(d),['choice_tds']);
 const unchanged=structuredClone(d);
 assert.throws(()=>M.apply(d));assert.deepEqual(d,unchanged);
 set(d,{choice_tds:'n-1'});assert.deepEqual(pending(d),['choice_tds']);
 set(d,{choice_tds:'n90500'});M.apply(d);
 assert.equal(d.records.tds,90500);
 assert.equal(d.reported.tds,91000);
});

test('employer and employee stock mismatch asks about the total instead of adding the perquisite',async()=>{
 const d=await load(form16(),rsu('INR',38000));
 assert.deepEqual(pending(d),['benefit']);
 set(d,{benefit:'fix'});assert.deepEqual(pending(d),['missing_salary']);
 set(d,{missing_salary:'n1238000'});M.apply(d);
 assert.equal(d.records.salary,1238000);assert.equal(d.assets[0].perquisite,38000);
});

test('foreign currency amounts require checked rupees, map to the right lot, and never count as domestic TDS',async()=>{
 const f=table([['Symbol','Vest Date','Release Date','Taxable Perquisite (USD)','Foreign Tax (USD)'],
 ['TEST','2025-11-01','2025-11-02','400','12.5']],'Stock award.xlsx');
 const d=await load(form16(),f);
 const p=M.plan(d);
 assert.equal(p.questions.length,2);
 assert.equal(p.assets[0].perquisite,'');assert.equal(p.assets[0].foreignTax,'');
 for(const q of p.questions){
   const i=Number(q.id.split('_').at(-1)),field=d.inbox.files[1].issues[i].field;
   assert.ok(['foreignTax','perquisite'].includes(field));
   set(d,{[q.id]:field==='perquisite'?'n35000':'n1094'});
 }
 M.apply(d);
 assert.equal(d.records.salary,1235000);assert.equal(d.records.tds,90000);
 assert.equal(d.assets[0].foreignTax,1094);assert.equal(d.assets[0].perquisite,35000);
});

test('missing residency, unknown period and blank tax credit cannot become silent defaults',async()=>{
 const d=await load(payload('Taxpayer Information Summary\n1 Interest from savings bank 5,600 5,000'));
 d.profile='';
 assert.deepEqual(pending(d).sort(),['missing_tds','period','profile']);
 set(d,{profile:'resident',period:'yes',missing_tds:'n0'});M.apply(d);
 assert.equal(d.records.tds,0);assert.equal(d.records.interest,5000);
});

test('a definite year mismatch rejects before population, and a mixed document asks for confirmation',async()=>{
 for(const year of ['F.Y. 2024/25','Assessment Year: 2025–26','A.Y. 2027-28','Financial Year 2026-27']){
   const c=credit();c.text=c.text.replace('FY 2025-26',year);
   await assert.rejects(()=>parse(c),/different year|year/i);
 }
 const mixed=credit();mixed.text+='\nAssessment Year 2024-25';
 assert.equal((await parse(mixed)).year,false);
 const bad=prior().json;bad.ITR.ITR1.Form_ITR1.AssessmentYear='2025';
 await assert.rejects(()=>parse(json(bad)),/year/i);
});

test('documents fingerprinted without retaining PAN, TAN, filenames or raw statement bodies',async()=>{
 const d=await load(form16(),prefill());
 const [a,b]=d.inbox.files;
 assert.match(a.identity,/^[a-f0-9]{64}$/);assert.equal(a.identity,b.identity);
 assert.match(a.issuer,/^[a-f0-9]{64}$/);
 assert.doesNotMatch(JSON.stringify(d.inbox),unidentifiable);
 const dup=await parse({...form16(),name:'renamed-file.pdf'});
 const wrong=await parse(prefill('SYNPA6543Q'));
 assert.throws(()=>M.add(d.inbox,dup),/already|duplicate/i);
 assert.throws(()=>M.add(d.inbox,wrong),/PAN|taxpayer/i);
 assert.equal(d.inbox.files.length,2);
});

test('a prior ITR only supplies the filed comparison, and another taxpayer’s return is refused',async()=>{
 const d=await load(form16(),prior());M.apply(d);
 assert.equal(d.records.salary,1235000);assert.equal(d.filed.salary,1210000);assert.equal(d.filed.tds,88000);
 const other=await parse(prior('SYNPA6543Q'));
 assert.throws(()=>M.add(d.inbox,other),/PAN|taxpayer/i);
});

test('distinct employers sum automatically, repeated issuer produces a choice without an additive option',async()=>{
 const other=form16();other.text=other.text.replace('SYNA54321X','SYNA12345X');
 const d=await load(form16(),other);
 assert.equal(M.plan(d).records.salary,2470000);
 assert.equal(M.plan(d).records.tds,180000);
 const copy=form16();copy.text+='\nReprint';
 const c=await load(form16(),copy);
 const q=M.plan(c).questions.find(x=>x.id==='copies_form16');
 assert.ok(q);assert.equal(q.options.some(([a])=>a==='all'),false);
 set(c,{copies_form16:'0'});M.apply(c);assert.equal(c.records.salary,1235000);
});

test('mixed broker reports require overlap review, and generic STCG needs a tax classification',async()=>{
 const extra=table([['Symbol','STCG (INR)'],['XYZ','1200']],'Groww.xlsx');
 const d=await load(form16(),broker(),extra);
 assert.deepEqual(pending(d),['copies_broker']);
 set(d,{copies_broker:'all'});
 const q=M.plan(d).questions.find(q=>q.options.some(([key])=>key==='stcg'));
 assert.ok(q);set(d,{[q.id]:'stcg'});M.apply(d);assert.equal(d.records.stcg,13200);
});

test('F&O losses retain their sign, turnover is excluded, and estimates remain blocked',async()=>{
 const d=await load(form16(),table([['Segment','Turnover','Taxable Profit (INR)'],['F&O','8000000','(16200)']]));
 const p=M.plan(d);
 assert.equal(p.records.fno,-16200);
 assert.doesNotMatch(JSON.stringify(p.records),/8000000/);
 assert.equal(globalThis.TaxCalc.calculate(p.records).new,null);
});

test('manual edits survive recomputation, original entries can be recovered and removed lots are not doubled',async()=>{
 const d=await load(form16(),rsu());d.records.salary=1000000;
 assert.deepEqual(pending(d),['choice_salary']);set(d,{choice_salary:'1235000'});
 M.apply(d);
 assert.equal(M.base(d).records.salary,1000000);
 d.records.salary=1250000;
 d.assets[0].name='Checked award';
 const base=M.base(d);
 assert.equal(base.records.salary,1250000);assert.equal(base.assets[0].name,'Checked award');
 const p=M.plan(d);
 assert.ok(p.questions.some(q=>q.id==='lots'));
 assert.ok(p.questions.some(q=>q.id==='choice_salary'),'a stale choice must not silently replace a later manual edit');
});

test('tampered snapshot evidence cannot inject unexpected fields or reuse the same file',async()=>{
 const d=await load(form16());
 const snapshot=d.inbox;
 for(const tamper of [
   x=>x.files.push(x.files[0]),
   x=>x.files[0].hash='bad',
   x=>x.files[0].facts[0].key='grossRevenue',
   x=>x.files[0].facts[0].amount=Infinity,
   x=>x.answers.constructor='unsafe',
   x=>x.owned.push({group:'records',key:'salary',value:-1,before:''})
 ]){
  const x=structuredClone(snapshot);tamper(x);assert.throws(()=>M.restore(x));
 }
 const x=structuredClone(snapshot);x.files[0].source='should-not-persist';
 assert.doesNotMatch(JSON.stringify(M.restore(x)),/should-not-persist/);
});

test('exceeding the combined lot limit rejects the entire batch without partial changes',async()=>{
 const d=await load(form16(),rsu());
 d.assets=Array.from({length:250},(_,index)=>({name:'Lot '+index}));
 set(d,{lots:'append'});
 const before=structuredClone(d);
 assert.throws(()=>M.apply(d),/250|lot|holding/i);
 assert.deepEqual(d.records,before.records);assert.deepEqual(d.inbox.owned,before.inbox.owned);
});


test('separate Form 16 parts for one TAN match without counting an employer twice',async()=>{
 const a=form16(),b=form16();
 a.text=a.text.split('Part B')[0];
 b.text=b.text.split('Part A')[0]+'Part B'+b.text.split('Part B')[1];
 const d=await load(a,b);
 assert.deepEqual(pending(d),[]);
 assert.equal(M.plan(d).records.salary,1235000);
 assert.equal(M.plan(d).records.tds,90000);
 const other=await load(a,{...b,text:b.text.replace('SYNA54321X','SYNA54320X')});
 assert.ok(pending(other).includes('missing_salary'));
 assert.ok(pending(other).includes('missing_tds'));
});

test('adding a file retains the tax profile and row answers while rechecking total decisions',async()=>{
 const d=await load(rsu('USD',400));
 d.profile='';
 set(d,{profile:'resident',issue_0_0:'n35000',missing_salary:'n1235000'});
 M.add(d.inbox,await parse(form16()));
 assert.deepEqual(d.inbox.answers,{profile:'resident',issue_0_0:'n35000'});
 assert.deepEqual(pending(d),[]);
});

test('section 192 identifies a missing Form 16 without assuming gross income from TDS',async()=>{
 const d=await load(payload('Annual Information Statement\nFY 2025-26\n1 TDS-192 Salary Employer 1 1000000'),credit());
 assert.deepEqual(pending(d),['missing_salary']);
 assert.equal(M.plan(d).records.salary,undefined);
 M.add(d.inbox,await parse(form16()));
 assert.deepEqual(pending(d),[]);
 assert.equal(M.plan(d).records.salary,1235000);
 assert.ok(!M.plan(d).notes.some(x=>x.includes('Add Form 16')));
});
test('checklist selections add questions only for absent figures and new files resolve them',async()=>{
 const d=await load(form16());
 Object.assign(d.guide,{job:true,bank:true,div:true});
 assert.deepEqual(pending(d),['missing_interest','missing_dividends']);
 M.add(d.inbox,await parse(ais()));
 assert.deepEqual(pending(d),['sales']);
 M.add(d.inbox,await parse(broker()));
 assert.deepEqual(pending(d),[]);
});
