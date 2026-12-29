'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parse}=require('../prefill.js');
const get=(j)=>parse({json:j,type:'auto'});
const values=r=>Object.fromEntries(r.facts.map(x=>[x.key,x.amount]));
test('prefill cross-checks repeated salary, keeps payroll benefits separate',()=>{
 const salaries={salary:[{salarys:{grossSalary:1500000,valueOfPerquisites:200000}},{salarys:{grossSalary:500000,valueOfPerquisites:0}}]};
 const doc={personalInfo:{pan:'SYNPA1234Q',assesseeVerName:'Private'},form24q:{salaries,incomeDeductions:{salary:1800000,profitsInSalary:0,perquisitesValue:200000}},insights:{salaries},lastFiledITR:{salary:99}};
 const r=get(doc);
 assert.equal(r.identity,'SYNPA1234Q');assert.doesNotMatch(JSON.stringify(r.facts),/SYNPA|Private/);
 assert.deepEqual(values(r),{salary:2000000,perquisite:200000});
 doc.form24q.incomeDeductions.salary=700000;
 assert.equal(values(get(doc)).salary,undefined);
 assert.ok(get(doc).issues.some(x=>x.key==='salary'));
});
test('interest component de-duplication, additional credits and TDS totals',()=>{
 const info={incOthThanOwnRaceHorse:{dividendGross:5000,intrstFrmOthers:300}};
 const form26as={intrstFrmTermDeposit:15000,tdsOnSalaries:{tdsOnSalary:[{totalTDSSal:100000,incChrgSal:1000000}]},tdsOnOthThanSals:{tdSonOthThanSal:[{tdsDeducted:800,totTDSOnAmtPaid:800,grossAmount:8000}]},scheduleTCS:{tcs:[{totalTCS:500}]},taxPayments:{taxPayment:[{amt:7000}],totalTaxPayments:7000}};
 const r=get({form26as,ais:{scheduleOS:info},insights:{intrstFrmTermDeposit:15000,intrstFrmSavingBank:2000,scheduleOS:info}});
 assert.deepEqual(values(r),{tds:100800,otherCredits:7500,interest:17300,dividends:5000});
});
test('partial or malformed groups do not produce totals',()=>{
 const r=get({form26as:{tdsOnSalaries:{tdsOnSalary:[{totalTDSSal:10},{}]},taxPayments:{taxPayment:[{amt:50}],totalTaxPayments:100}},form24q:{incomeDeductions:{salary:80000}}});
 assert.deepEqual(r.facts,[]);assert.equal(r.issues.length,2);
});
test('does not claim unrelated JSON or a filed ITR, or read unsupported historical totals',()=>{
 for(const j of [{ITR:{ITR1:{}}},{partA:{},partB:{}},{ais:{interest:50}},{records:{salary:50000}}])assert.equal(get(j),null);
 assert.deepEqual(get({personalInfo:{},filingStatus:{},lastFiledITR:{salary:100000}}).facts,[]);
});

test('prefill salary withholding prompts for Form 16 only without a gross salary',()=>{
 const salary=(row,form24q)=>get({form26as:{tdsOnSalaries:{tdsOnSalary:[row]}},form24q});
 for(const row of [{totalTDSSal:90000},{totalTDSSal:0,incChrgSal:1200000}]){
   const r=salary(row);
   assert.deepEqual(values(r),{tds:row.totalTDSSal});
   assert.equal(r.issues.filter(x=>x.key==='salary'&&x.message.includes('Form 16')).length,1);
 }
 const complete=salary({totalTDSSal:90000},{incomeDeductions:{salary:1200000,profitsInSalary:0,perquisitesValue:35000}});
 assert.deepEqual(values(complete),{salary:1235000,perquisite:35000,tds:90000});
 for(const r of [complete,salary({}),salary({totalTDSSal:0,incChrgSal:0}),salary({totalTDSSal:'bad'}),
    salary({totalTDSSal:10,status:'Inactive'}),get({form26as:{tdsOnOthThanSals:{tdSonOthThanSal:[{tdsDeducted:800}]}}})])
   assert.ok(!r.issues.some(x=>x.key==='salary'));
});
