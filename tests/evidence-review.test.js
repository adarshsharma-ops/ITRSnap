'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {inspect}=require('../evidence-review.js');
const result=(period='unknown',kind='unknown',fa=false,fsi=false)=>({period,kind,fa,fsi});
const read=(json,fy=2024)=>inspect({json,text:JSON.stringify(json)},fy);
test('ITR headers and schedule names, with no taxpayer data or values returned',()=>{
 const form={Form_ITR2:{AssessmentYear:'2025'},ScheduleFA:{asset:'private'},ScheduleFSI:[],PersonalInfo:{PAN:'SYNTH0000Z'}};
 assert.deepEqual(read({ITR:{ITR2:form}}),result('match','filed',true,true));
 assert.deepEqual(read({ITR:{ITR2:form}},2025),result('conflict','filed',true,true));
 assert.deepEqual(read({ITR:{ITR2:form},metadata:{financialYear:2023}}),result('conflict','filed',true,true));
});
test('prefill includes nested provider data and may quote previous returns',()=>{
 const data={metadata:{financialYear:'2024-25',ay:'2025–26'},form24q:{},form26as:{},ais:{},lastFiledITR:{ScheduleFA:{},AssessmentYear:2023},note:'Schedule FSI AY 2022-23'};
 assert.deepEqual(read(data),result('match','prefill'));
 assert.deepEqual(read({...data,metadata:{assessmentYear:'FY 2025-26'}}),result('conflict','prefill'));
 assert.deepEqual(read({ais:{partA:{fy:2024}}}),result('match','ais'));
 assert.deepEqual(read({form26as:{assessmentYear:2025}}),result('match','26as'));
});
test('explicit FY and AY ranges are interpreted once and disagreements win',()=>{
 for(let y=2021;y<=2025;y++){
   const text='Annual Information Statement (AIS)\nF.Y. '+y+'–'+(y+1)+'\nAssessment Year: '+(y+1)+'/'+String(y+2).slice(-2);
   assert.deepEqual(inspect({text},y),result('match','ais'));
   assert.deepEqual(inspect({text:'AY 2020-21\n'+text},y),result('conflict','ais'));
 }
 for(const label of ['AY 2024-25','FY 2024-26','AY 2025–2027','FY 2024-25\nAssessment Year 2026-27'])
   assert.deepEqual(inspect({text:label},2024),result('conflict'));
 assert.deepEqual(inspect({text:'FORM NO. 26AS\nA.Y. 2025-26'},2024),result('match','26as'));
});
test('headings only, no inferences from notes, titles, dates, filenames or malformed inputs',()=>{
 const text='INDIAN INCOME TAX RETURN\nAssessment Year\n2025-26\nSchedule FA – Details of assets\nSCHEDULE FSI: Foreign income';
 assert.deepEqual(inspect({text},2024),result('match','filed',true,true));
 assert.deepEqual(inspect({text:'See Schedule FA. Check Schedule FSI.\n2024-25\nSchedule FA may apply',name:'ITR-2 FY 2024-25.pdf'},2024),result());
 assert.deepEqual(inspect({text:'Annual Information Statement\nForm 26AS\nFY 2024-25'},2024),result('match'));
 assert.deepEqual(inspect({json:null,text:'AY 2025-26'},2026),result());
 assert.deepEqual(inspect({json:[{fy:2024}]},2024),result());
 assert.deepEqual(inspect(null,2024),result());
 assert.equal(globalThis.TaxEvidence.inspect,inspect);
});
