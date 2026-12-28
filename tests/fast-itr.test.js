'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parse}=require('../fast-itr.js');
const form=(schedules,n=2)=>({json:{ITR:{['ITR'+n]:{
 ['Form_ITR'+n]:{AssessmentYear:'2025'},PartA_GEN1:{PersonalInfo:{PAN:'SYNPT1234X'}},...schedules
}}}});
const asset={NameOfEntity:'Example Inc',CountryName:'United States of America',InterestAcquiringDate:'2024-05-03',ClosingBalance:12345,TotGrossAmtPaidCredited:120,TotGrossProceeds:4540};
const read=(ScheduleFA,extra={})=>parse(form({ScheduleFA,...extra}));
test('ITR 2 and 3 distinguish custody, securities, credits, proceeds, income and country aggregates',()=>{
 for(const n of [2,3]){
   const result=parse(form({
     ScheduleFA:{DtlsForeignEquityDebtInterest:[asset],DtlsForeignCustodialAcc:[{FinancialInstName:'Fidelity',CountryName:'USA',AccOpenDate:'2023-01-10',ClosingBalance:2000,AccountNumber:'987654321',GrossAmtPaidCredited:120,NatureOfAmount:'D'}]},
     ScheduleFSI:{ScheduleFSIDtls:[{CountryName:'United States',IncOthSrc:{IncFrmOutsideInd:120},IncCapGain:{IncFrmOutsideInd:932},TotalCountryWise:{IncFrmOutsideInd:1052},TaxIdentificationNo:'hiddenTax'}]},
     ScheduleOS:{IncOthThanOwnRaceHorse:{DividendGross:500,InterestGross:80}},
     ScheduleCGFor23:{TotScheduleCGFor23:1450,SumOfCGIncm:1450},
     ScheduleS:{TotalGrossSalary:108000}
   },n));
   assert.equal(result.fy,2024);assert.equal(result.returns,true);
   assert.ok(result.pan==='SYNPT1234X');
   assert.deepEqual(result.coverage,{fa:true,cg:true,salary:true,os:true,fsi:true});assert.deepEqual(result.warnings,[]);
   const {entries}=result;
   assert.deepEqual(entries.map(e=>[e.schedule,e.kind,e.amount]),[
     ['FA','account',2000],['FA','dividend',120],['FA','asset',12345],['FA','credit',120],['FA','sale',4540],
     ['FSI','gain',932],['FSI','other',120],['OS','dividend',500],['OS','interest',80],['S','salary',108000],['CG','gain',1450]
   ]);
   assert.equal(entries[2].date,'2024-05-03');assert.equal(entries[2].country,'US');assert.equal(entries[2].symbol,'');
   assert.equal(entries[2].issuer,'Example Inc');assert.equal(entries[2].quantity,null);
   assert.match(entries[2].ref,/^FA A3/);assert.match(entries[0].ref,/^FA A2/);
   assert.ok(entries.filter(e=>!['asset','account'].includes(e.kind)).every(e=>e.aggregate&&!e.date));
   assert.doesNotMatch(JSON.stringify(entries),/987654321|hiddenTax|SYNPT/);
 }
});
test('only positive coverage for clear A3 arrays; invalid or unrecognised sections stay undecided',()=>{
 assert.equal(read({DtlsForeignEquityDebtInterest:[]}).coverage.fa,true);
 for(const src of [{},{DtlsForeignCustodialAcc:[]},{A2:[{FinancialInstName:'Fidelity'}]},{A3:[null]},{A3:[asset,{}]},{A3:[{NameOfEntity:'SYNPT1234X'}]}]){
   const result=read(src);assert.equal(result.coverage.fa,false);assert.ok(result.warnings.length);
 }
 const r=read({A3:[{Ticker:'XYZ',AcquisitionDate:'2023-02-29',ClosingValue:'$5500'}]});
 assert.equal(r.entries[0].amount,null);assert.equal(r.entries[0].date,'');assert.ok(r.warnings.length);
 const b=read({A3:[{Symbol:'ZZZZ',Quantity:4,ClosingBalance:'1,23,456',InterestAcquiringDate:'07/01/2022'}]});
 assert.equal(b.entries[0].date,'2022-01-07');assert.equal(b.entries[0].amount,123456);assert.equal(b.entries[0].quantity,4);
});
test('reject mixed years or forms, prefill and a mere acknowledgement',()=>{
 const bad=form({ScheduleFA:{A3:[asset]}});bad.json.metadata={financialYear:'2023-24'};
 const mixed=form({ScheduleFA:{A3:[asset]}});mixed.json.ITR.ITR3={};
 const pre=form({ScheduleFA:{A3:[asset]}});pre.json.prefill={};
 for(const doc of [bad,mixed,pre,{text:'ITR-2\nAY 2024-25\nFY 2022-23\nSchedule FA\nA3: Nil'},{text:'ITR-2\nAssessment Year 2025-27'}]){
   const t=parse(doc);assert.equal(t.fy,null);assert.equal(t.entries.length,0);assert.ok(t.warnings.length);
 }
 for(const doc of [{text:'ITR-V\nAY 2024-25'},{text:'INDIAN INCOME TAX RETURN ACKNOWLEDGEMENT\nAY 2025-26'},{json:{lastFiledITR:bad.json}},{text:'Annual Information Statement\nFY 2024-25'},null])assert.equal(parse(doc).returns,false);
});
test('dated OS rows and Schedule FA in a printed return retain row references',()=>{
 const rows=[['INDIAN INCOME TAX RETURN'],['Assessment Year','2025-26'],['Schedule FA'],['A3. Foreign equity and debt interest'],
 ['Country Name','Name of Entity','Date of acquiring interest','Closing balance (INR)','Total Gross Proceeds'],
 ['USA','XYZ Inc','17/06/2024','6,700','2,300'],
 ['Schedule OS - Other Sources'],['Date','Company Name','Gross Dividend (INR)'],['2024-08-01','XYZ Inc','150'],['2024-09-01','XYZ Inc','180'],
 ['Total','','330'],['Schedule FSI'],['Country','Head of income','Income from outside India'],['USA','Other Sources','330']];
 const text=rows.map(r=>r.join('\t')).join('\n');
 for(const doc of [{text},{text,tables:[{name:'Page 1',rows}]}]){
   const t=parse(doc);assert.equal(t.fy,2024);assert.deepEqual(t.warnings,[]);
   assert.deepEqual(t.entries.map(e=>[e.kind,e.amount,e.aggregate]),[['asset',6700,false],['sale',2300,true],['dividend',150,false],['dividend',180,false],['other',330,true]]);
   assert.equal(t.entries[2].date,'2024-08-01');assert.equal(t.entries[2].issuer,'XYZ Inc');assert.match(t.entries[2].ref,/row 9$/);
 }
});
test('headings alone, conflicting PANs, broken rows and foreign units cannot establish coverage',()=>{
 const base='ITR-2\nAY 2024-25\nSchedule FA\n';
 assert.equal(parse({text:base}).coverage.fa,false);
 assert.equal(parse({text:base+'A3: Nil'}).coverage.fa,true);
 assert.equal(parse({text:base+'A3: Nil\nPAN: SYNPX1234A\nPAN: SYNPX1234B'}).fy,null);
 const r=parse({text:base+'Name of Entity\tCountry\tClosing balance\nExample Inc\tUS\t100\nMore\t200'});
 assert.equal(r.coverage.fa,false);
 assert.equal(parse({text:base+'Schedule OS\nDate\tCompany Name\tGross Dividend (USD)\n2023-08-01\tExample\t13'}).entries.length,0);
});
test('explicit A3 zero credits and proceeds differ from omitted fields',()=>{
 const r=read({A3:[{...asset,TotGrossAmtPaidCredited:0,TotGrossProceeds:'0'}]});
 assert.deepEqual(r.entries.slice(1).map(e=>[e.kind,e.amount]),[['credit',0],['sale',0]]);
 assert.equal(read({A3:[{NameOfEntity:'Example Inc'}]}).entries.length,1);
});
test('account details and totals cannot masquerade as issuer-level equity evidence',()=>{
 for(const name of ['N/A','TOTAL','None','***1234']){
   const r=read({A3:[{NameOfEntity:name}]});
   assert.equal(r.entries.length,0);assert.equal(r.coverage.fa,false);
 }
 const x=read({A3:[{...asset,ClosingBalance:'USD 100'}]});
 assert.equal(x.entries[0].amount,null);assert.ok(x.warnings.length);
});
