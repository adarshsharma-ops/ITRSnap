'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../evidence-review.js');
const {inspect}=require('../fast-clues.js');
const text=(body,fy=2024)=>inspect({text:'INDIAN INCOME TAX RETURN\nAssessment Year 2025-26\n'+body},fy);
const form=code=>({Form_ITR2:{AssessmentYear:'2025'},PartA_GEN1:{FilingStatus:{ResidentialStatus:code}}});
const json=(code,fy=2024)=>inspect({json:{ITR:{ITR2:form(code)}}},fy);

test('explicit return labels permit PDF columns and separate value rows',()=>{
 for(const [value,out] of [
   ['Resident and Ordinarily Resident (ROR)','ROR'],['Resident but Not Ordinarily Resident','RNOR'],
   ['RNOR','RNOR'],['Non-Resident (NR)','NR'],['Resident','resident'],['ROR','ROR']
 ]){
   assert.equal(text('Residential Status in India\t'+value),out);
   assert.equal(text('(e) Residential status:\r\n  '+value+'\nOther field'),out);
   assert.equal(text('A12 Residential Status - '+value),out);
 }
 assert.equal(text('Residential status: Resident\nResidential status: RES'),'resident');
});
test('ITR fields use explicit official codes, without inflating a generic resident into ROR',()=>{
 assert.equal(json('RES'),'resident');assert.equal(json('NRI'),'NR');assert.equal(json('NOR'),'RNOR');
 const f=form('NOR');
 f.lastFiledITR={FilingStatus:{ResidentialStatus:'NRI'}};
 f.PartA_GEN1.PersonalInfo={PAN:'SYNTHETIC',name:'Example'};
 assert.equal(inspect({json:{ITR2:f}},2024),'RNOR');
 assert.equal(inspect({json:{ITR:{ITR3:{Form_ITR3:{AssessmentYear:'2025'},FilingStatus:{ResidentialStatus:'Resident'}}}}},2024),'resident');
 assert.equal(globalThis.FastClues.inspect,inspect);
 assert.ok(Object.isFrozen(globalThis.FastClues));
});
test('unmatched, missing, mixed and unrecognised return years are never used',()=>{
 assert.equal(text('Residential status: ROR',2023),'');
 assert.equal(text('FY 2025-26\nResidential status: NR'),'');
 assert.equal(json('NRI',2021),'');
 assert.equal(inspect({text:'ITR-2\nResidential status: Resident'},2024),'');
 assert.equal(inspect({text:'Form 26AS\nFY 2024-25\nResidential status: Resident'},2024),'');
 assert.equal(inspect({json:{metadata:{fy:2023},ITR:{ITR2:form('NOR')}}},2024),'');
 assert.equal(inspect({json:{ITR:{ITR2:form('NOR')},prefill:{}}},2024),'');
 assert.equal(inspect(null,2024),'');
});
test('ambiguous options, third parties, prose, malformed fields and conflicting clues are ignored',()=>{
 for(const body of ['Resident','Residential status of spouse: Resident','Conditions for residential status: ROR',
   'Residential Status: Resident / Non-resident','Residential status: Resident\nbut not ordinarily resident',
   'Residential status: NR\nResidential status: ROR','Residential status: ROR\nNon-resident',
   'Residential status:\nResident\nRNOR','Residential status: unknown\nResidential status: NR',
   'Review your residential status: ROR'])assert.equal(text(body),'',body);
 for(const value of ['ABC','',null,42,['NOR'],{code:'RES'}])assert.equal(json(value),'');
 const f=form('RES'); f.FilingStatus={ResidentialStatus:'NRI'};
 assert.equal(inspect({json:{ITR2:f}},2024),'');
 assert.equal(inspect({json:{ITR:{ITR2:form('RES'),ITR3:form('NOR')}}},2024),'');
 assert.equal(inspect({json:{ITR:{ITR2:form('RES'),ITR5:{}}}},2024),'');
 assert.equal(inspect({json:{ITR2:{Form_ITR2:{AssessmentYear:2025},lastFiledITR:form('RES')}},text:'Residential Status: NRI'},2024),'');
});
