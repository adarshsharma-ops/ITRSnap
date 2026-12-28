'use strict';
// All identities, issuers, rows, amounts and file names in these fixtures are fictional.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {compare,period,sameIssuer}=require('../fast-compare.js');

const base={issuer:'Example Labs Inc.',symbol:'EXLA',country:'US',date:'2024-06-15'};
const event=(kind,overrides={})=>({...base,kind,currency:'INR',amount:180,grossInr:null,quantity:null,ref:'Sheet 1 row 4',...overrides});
const line=(kind,schedule,overrides={})=>({...base,kind,schedule,amount:180,quantity:null,aggregate:false,ref:schedule+' row 5',...overrides});
const asset=(overrides={})=>line('asset','FA',{amount:null,ref:'FA A3 row 1',...overrides});
const total=(kind,schedule,amount,overrides={})=>line(kind,schedule,{issuer:'',symbol:'',date:'',amount,aggregate:true,...overrides});
const broker=(events,id='statement',provider='Fidelity')=>({id,label:id,broker:{provider,events,warnings:[]}});
const itr=(fy,entries=[],options={})=>{
 const {id='filed-'+fy,residence='ROR',coverage={},warnings=[],identity=''}=options;
 return {id,label:id,residence,identity,itr:{returns:true,fy,entries,warnings,coverage:{fa:true,fsi:true,os:true,cg:true,salary:true,...coverage}}};
};
const year=(out,fy=2024)=>out.years.find(y=>y.fy===fy);
const rows=(out,track,fy)=>year(out,fy).rows.filter(r=>r.track===track);
const first=(out,track,fy)=>rows(out,track,fy)[0];
const single=(ev,entries,options)=>compare([broker([ev]),itr(2024,entries,options)]);
const allRows=out=>out.years.flatMap(y=>y.rows);

test('Calendar and income years split exactly on 1 January and 1 April, independent of local timezone',()=>{
 for(let y=2021;y<=2026;y++){
   assert.deepEqual(period(y+'-01-01'),{cy:y,fy:y-1});
   assert.deepEqual(period(y+'-03-31'),{cy:y,fy:y-1});
   assert.deepEqual(period(y+'-04-01'),{cy:y,fy:y});
   assert.deepEqual(period(y+'-12-31'),{cy:y,fy:y});
 }
 assert.deepEqual(period('2024-02-29'),{cy:2024,fy:2023});
 for(const bad of ['2025-02-29','2024-04-31','04/05/2024','2024-12-01T10:00Z','',undefined,null])
   assert.equal(period(bad),null);
});

test('March sale uses next FA schedule for proceeds and previous income year for gain',()=>{
 const date='2025-03-31',sale=event('sale',{date,amount:10000,gainInr:900});
 const out=compare([broker([sale]),itr(2025,[asset(),line('sale','FA',{date:'',amount:10000,ref:'A3 proceeds'})]),
   itr(2024,[line('gain','CG',{date,amount:900})])]);
 assert.equal(out.count,1);
 assert.deepEqual(out.years.map(y=>y.fy),[2025,2024]);
 assert.deepEqual(year(out,2025).rows.map(r=>r.track),['fa']);
 assert.deepEqual(year(out,2024).rows.map(r=>r.track),['income']);
 assert.equal(first(out,'fa',2025).state,'total');
 assert.deepEqual(first(out,'fa',2025).refs,['A3 proceeds']);
 assert.equal(first(out,'income').state,'matched');
 assert.deepEqual(first(out,'income').refs,['CG row 5']);
});

test('Outside-range tracks appear separately, never moved into the nearest return',()=>{
 const out=compare([broker([event('dividend',{date:'2021-03-31'}),event('dividend',{date:'2026-01-01'})])]);
 assert.deepEqual(out.outside.map(x=>[x.fy,x.track]),[[2020,'income'],[2026,'fa']]);
 assert.deepEqual(out.years.map(y=>y.fy),[2025,2021]);
 assert.deepEqual(allRows(out).map(r=>r.track),['income','fa']);
 assert.ok(allRows(out).every(r=>r.state==='waiting'));
});

test('Missing, wrong-year, unverified and unusable documents never generate a finding',()=>{
 const a=broker([event('dividend')]);
 const out=compare([a,itr(2023,[line('dividend','OS')]),itr(null,[]),{...itr(2024,[]),issue:'Unable to open document'}]);
 assert.equal(year(out).chosen,null);
 assert.equal(year(out,2023).rows.length,0);
 assert.ok(year(out).rows.every(r=>r.state==='waiting'&&!r.confirm));
 assert.ok(out.warnings.length>=2);
});

test('Multiple returns for a year require a selection, evidence does not merge across versions',()=>{
 const sources=[broker([event('dividend')]),itr(2024,[total('dividend','OS',0)],{id:'first'}),itr(2024,[line('dividend','OS')],{id:'revised'})];
 const out=compare(sources),q=year(out).questions[0];
 assert.equal(year(out).chosen,null);
 assert.equal(q.options.length,2);
 assert.ok(allRows(out).every(r=>r.state==='waiting'));
 assert.equal(year(compare(sources,new Map([[q.key,'nonexistent']]))).chosen,null);
 const choose=id=>compare(sources,new Map([[q.key,id]]));
 assert.equal(first(choose('first'),'income').state,'gap');
 assert.equal(first(choose('revised'),'income').state,'matched');
 assert.equal(year(choose('revised')).questions.length,0);
});

test('Distinct taxpayer identifiers block the entire comparison, including cross-workspace differences',()=>{
 const sources=[broker([event('purchase')]),itr(2024,[asset()],{identity:'person-a'})];
 for(const result of [compare([...sources,itr(2023,[],{identity:'person-b'})]),compare(sources,new Map(),['person-b'])]){
   assert.equal(result.blocked,true);
   assert.deepEqual(result.years,[]);
   assert.equal(result.count,0);
   assert.doesNotMatch(result.warnings.join(' '),/person-[ab]/);
 }
 assert.equal(compare(sources,new Map(),['person-a']).blocked,false);
});

test('Matching dividends are reconciled once per track, including whole-rupee rounding',()=>{
 const out=single(event('dividend',{amount:180.2}),[asset(),line('credit','FA'),line('dividend','OS')]);
 const income=first(out,'income'),fa=first(out,'fa');
 assert.equal(income.state,'matched');assert.deepEqual(income.refs,['OS row 5']);
 assert.equal(fa.state,'total');assert.deepEqual(fa.refs,['FA row 5']);
 assert.equal(income.confirm,undefined);
 assert.equal(income.inputs.length,0);
 assert.equal(year(out).questions.length,0);
});

test('Annual FSI other-income total corroborates a dividend plus interest but never matches them individually',()=>{
 const out=compare([broker([event('dividend'),event('interest',{amount:20,date:'2024-08-10'})]),
   itr(2024,[asset(),total('other','FSI',200,{country:'USA'}),total('other','FSI',900,{country:'GB'}),total('dividend','OS',180)])]);
 assert.deepEqual(rows(out,'income').map(x=>x.state),['total','total']);
 assert.ok(rows(out,'income').every(x=>x.refs.length===1&&x.refs[0]==='FSI row 5'));
});

test('FA A2 and A3 gross credits are not added to each other or to OS totals',()=>{
 const out=single(event('dividend'),[asset(),line('credit','FA',{ref:'FA A2 account'}),line('credit','FA',{ref:'FA A3 issuer'}),total('dividend','OS',180)]);
 assert.equal(first(out,'fa').state,'total');
 assert.deepEqual(first(out,'fa').refs,['FA A3 issuer']);
 assert.equal(first(out,'income').state,'total');
 assert.deepEqual(first(out,'income').refs,['OS row 5']);
});

test('Similar lots are held out of totals until the user resolves the duplicate, exact file repeats ignored',()=>{
 const ev=event('dividend'),a=broker([ev]),b=broker([ev],'second','Morgan Stanley');
 const docs=[a,a,b,itr(2024,[asset(),total('dividend','OS',360)])];
 const initial=compare(docs);
 assert.equal(initial.files.length,3);
 assert.equal(initial.count,1);
 assert.equal(initial.duplicates.length,1);
 const decision=choice=>compare(docs,new Map([[initial.duplicates[0].key,choice]]));
 const skip=decision('duplicate'),keep=decision('distinct');
 assert.equal(skip.count,1);assert.equal(keep.count,2);
 assert.equal(keep.duplicates.length,0);assert.equal(skip.duplicates.length,0);
 assert.deepEqual(rows(keep,'income').map(r=>r.state),['total','total']);
 assert.equal(first(skip,'income').state,'review');
});

test('One reported transaction is not matched twice and duplicate ITR lines remain ambiguous',()=>{
 const l=line('dividend','OS');
 const out=compare([broker([event('dividend',{quantity:1}),event('dividend',{quantity:2})]),itr(2024,[asset(),l])]);
 assert.deepEqual(rows(out,'income').map(r=>r.state),['matched','review']);
 assert.equal(first(single(event('dividend'),[l,{...l,ref:'OS row 6'}]),'income').state,'review');
});

test('Strict issuer and country matching, name uncertainty is asked once for several events',()=>{
 assert.equal(sameIssuer(base,{...base,issuer:'Example Labs Incorporated',country:'United States'}),true);
 assert.equal(sameIssuer(base,{...base,country:'GB'}),false);
 assert.equal(sameIssuer(base,{...base,symbol:'DIFF'}),false);
 const sources=[broker([event('vest'),event('purchase',{date:'2024-08-01'})]),
     itr(2024,[asset({issuer:'Parent Holdings Ltd',symbol:'PARENT'})])];
 const out=compare(sources);
 assert.equal(year(out).questions.length,1);
 const [question]=year(out).questions;
 assert.ok(rows(out,'fa').every(r=>r.state==='review'));
 const map=choice=>compare(sources,new Map([[question.key,choice]]));
 assert.ok(rows(map('none'),'fa').every(r=>r.state==='gap'));
 const paired=map(question.options[0][0]);
 assert.deepEqual(rows(paired,'fa').map(x=>x.state),['matched','listed']);
 assert.equal(year(paired).questions.length,0);
});

test('Same-date dividend amount mismatch is a lead, differing date or issuer does not constitute an exact match',()=>{
 const testRow=overrides=>first(single(event('dividend'),[asset(),line('dividend','OS',overrides)]),'income');
 assert.equal(testRow({amount:90}).state,'gap');
 assert.equal(testRow({date:'2024-06-16'}).state,'review');
 assert.equal(testRow({issuer:'Unrelated Ltd',symbol:'NO'}).state,'review');
 assert.equal(testRow({country:'GB'}).state,'review');
 const acquisition=first(single(event('purchase'),[asset({date:'2024-06-14'})]),'fa');
 assert.equal(acquisition.state,'listed');
});

test('Only readable relevant schedules can support omission leads, including separate FA and income decisions',()=>{
 const sources=[broker([event('dividend')]),itr(2024,[total('dividend','OS',0)])];
 const out=compare(sources),fa=first(out,'fa'),income=first(out,'income');
 assert.equal(fa.state,'gap');assert.equal(income.state,'gap');
 assert.notEqual(fa.confirm,income.confirm);
 const answered=compare(sources,new Map([[fa.confirm,'reported'],[income.confirm,'omitted']]));
 assert.equal(first(answered,'fa').decision,'reported');
 assert.equal(first(answered,'income').decision,'omitted');
 assert.equal(first(answered,'income').state,'gap');
 const partial=single(event('dividend'),[],{coverage:{fa:false,os:false,fsi:false}});
 assert.ok(allRows(partial).every(r=>r.state==='review'));
 assert.equal(first(single(event('purchase'),[],{warnings:['Incomplete FA rows']}),'fa').state,'review');
});

test('NR and RNOR suppress FA leads, generic resident and unanswered status do not assume ordinary residence',()=>{
 for(const residence of ['NR','RNOR']){
   const out=single(event('dividend'),[],{residence});
   assert.equal(first(out,'fa').state,'outside');
   assert.equal(first(out,'income').state,'review');
   assert.equal(year(out).questions.length,0);
 }
 for(const residence of ['resident','']){
   const sources=[broker([event('dividend')]),itr(2024,[total('dividend','OS',0)],{residence})];
   const out=compare(sources);
   assert.ok(allRows(out).every(r=>r.state==='review'));
   assert.equal(year(out).questions.length,1);
   const corrected=compare(sources,new Map([[year(out).questions[0].key,'ROR']]));
   assert.ok(allRows(corrected).every(r=>r.state==='gap'));
 }
});

test('Foreign currency needs a single INR input across both tracks, and broker-supplied INR takes precedence',()=>{
 const dollar=event('dividend',{amount:2,currency:'USD'});
 const run=(ev,answers)=>compare([broker([ev]),itr(2024,[asset(),line('credit','FA'),line('dividend','OS')])],answers);
 const out=run(dollar);
 const prompts=allRows(out).flatMap(r=>r.inputs);
 assert.equal(prompts.length,1);
 assert.equal(prompts[0].field,'amount');
 const corrected=run(dollar,new Map([[prompts[0].key,180]]));
 assert.equal(first(corrected,'income').state,'matched');
 assert.equal(first(corrected,'fa').state,'total');
 assert.equal(allRows(corrected).flatMap(r=>r.inputs).length,0);
 assert.equal(first(run({...dollar,grossInr:180},new Map([[prompts[0].key,500]])),'income').state,'matched');
});

test('Gross sale proceeds cannot substitute for a taxable gain, including a signed loss',()=>{
 const docs=[broker([event('sale',{amount:2200})]),itr(2024,[asset(),line('sale','FA',{amount:2200}),line('gain','CG',{amount:-55})])];
 const out=compare(docs),gain=first(out,'income');
 assert.equal(first(out,'fa').state,'total');
 assert.equal(gain.state,'review');assert.equal(gain.inputs[0].field,'gain');
 const corrected=compare(docs,new Map([[gain.inputs[0].key,-55]]));
 assert.equal(first(corrected,'income').state,'matched');
});

test('A payroll total cannot establish vesting, nor can a withheld tax amount establish income',()=>{
 const out=compare([broker([event('vest'),event('tax')]),itr(2024,[asset(),total('salary','S',180)])]);
 assert.deepEqual(rows(out,'fa').map(r=>r.state),['matched']);
 assert.deepEqual(rows(out,'income').map(r=>r.state),['review','review']);
});

test('Invalid dates stay unassigned until corrected, missing issuers are requested once',()=>{
 const docs=[broker([event('purchase',{date:'2024-02-31',symbol:'',issuer:''})]),itr(2024,[asset()])];
 const firstPass=compare(docs);
 assert.equal(firstPass.unplaced.length,1);
 assert.equal(allRows(firstPass).length,0);
 const inputs=firstPass.unplaced[0].inputs;
 for(const companyOrTicker of ['Example Labs Inc.','EXLA']){
   const answers=new Map(inputs.map(q=>[q.key,q.field==='date'?'2024-06-15':companyOrTicker]));
   const corrected=compare(docs,answers);
   assert.equal(corrected.unplaced.length,0);
   assert.equal(first(corrected,'fa').state,'matched',companyOrTicker);
 }
});

test('Bounded work reports excluded rows explicitly',()=>{
 const events=Array.from({length:5002},(_,i)=>event('purchase',{quantity:i+1}));
 const out=compare([broker(events)]);
 assert.equal(out.count,5000);assert.equal(out.skipped,2);assert.ok(out.warnings.length);
});
