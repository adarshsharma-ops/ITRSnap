'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const {parse}=require('../fast-exchange.js');
const table=(...rows)=>parse({tables:[{rows:[['Foreign Assets Information'],...rows]}]});
const header=['TSN','Country Name','Financial Institution Name (Reporting Entity Name)','Bank Account Number','Currency in which Income/Payments are reported (Column A, B, C and D)','Dividend (A)','Interest (B)','Gross Proceeds (C)','Any Other Payments (D)','Account Balance (In Reported Currency)'];
test('reported amounts and INR line remain a single record per category',()=>{
 const a=table(['Calendar Year: 2024'],['PAN: TESTX1234Q'],header,
   ['ID000000','United States','Fidelity','123456789','USD','5','1','1500','0','100'],
   ['In Indian Rupees (INR)','400','80','120000','0']);
 assert.ok(a.pan==='TESTX1234Q');
 assert.equal(a.recognized,true);
 assert.deepEqual(a.records.map(r=>[r.year,r.kind,r.amount,r.inr]),[[2024,'dividend',5,400],[2024,'interest',1,80],[2024,'sale',1500,120000],[2024,'other',100,null]]);
 assert.doesNotMatch(JSON.stringify(a.records),/123456789|ID000|TESTX/);
});
test('two reporting years, balances and typed payments',()=>{
 const a=table(['Calendar Year','Reporting Financial Institution','Country','Account Type','Account Balance','Currency','Interest'],
 ['2024','Example Bank','USA','Depository','3,500','USD','5'],['2023','Fidelity','USA','Custodial','1,500','USD','0']);
 assert.deepEqual(a.records.map(r=>r.kind),['interest','bank','custody']);assert.equal(a.records.at(-1).year,2023);
 const b=table(['Calendar Year','Institution Name','Country','Income Type','Amount','Currency','Amount (INR)'],['2024','Example Inc','US','Dividend','30','USD','2500']);
 assert.equal(b.records.length,1);assert.equal(b.records[0].inr,2500);
});
test('year labels required, conflicting identities blocked, broker and ITR ignored',()=>{
 const h=['Country','Institution','Currency','Interest'],row=['USA','Example','USD','1'];
 assert.equal(table(['FY 2024-25'],h,row).records.length,0);
 assert.equal(table(['CY 2024'],['PAN TESTX1234Q'],['PAN OTHRX1234Q'],h,row).records.length,0);
 for(const text of ['ITR-2\nSchedule FA\nForeign Assets Information','Fidelity\nRun Date\tAction\tSymbol\tAmount'])assert.equal(parse({text}).recognized,false);
});
test('JSON, blank currency and explicit balance type',()=>{
 const a=parse({json:{ForeignAssetsInformation:{ReportingYear:2023,Records:[{FinancialInstitutionName:'Morgan Stanley',AccountType:'Equity',AccountBalance:200,AccountNumber:'12345678'}]}}});
 assert.equal(a.records[0].kind,'equity');assert.equal(a.records[0].inr,null);assert.ok(a.warnings.length);
});
test('labelled PDF block and separate account balance currency',()=>{
 const a=parse({text:'Foreign Assets Information\nCalendar Year: 2024\nCountry Name: USA\nFinancial Institution Name: Example Bank\nCurrency: USD\nDividend (A): 3\nAccount Balance (In Reported Currency): EUR 250'});
 assert.deepEqual(a.records.map(r=>r.currency),['USD','EUR']);
});
test('full-width INR continuation in the currency column is never a second payment',()=>{
 const a=table(['CY 2024'],header,['1','USA','Example','1234567','USD','20','5','0','0','100'],['1','USA','Example','1234567','In Indian Rupees (INR)','1600','400','0','0','']);
 assert.deepEqual(a.records.map(r=>[r.kind,r.inr]),[['dividend',1600],['interest',400],['other',null]]);
});
