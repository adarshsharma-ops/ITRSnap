'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../form16.js');
const {parse}=require('../india-docs.js');
const values=r=>Object.fromEntries(r.facts.map(f=>[f.key,f.amount]));
const certificate='FORM NO. 16\nEmployee PAN: SYNPA1234Q\nTAN of Employer: SYNA54321X\nPart A\nSummary of amount paid/credited and tax deducted at source\nQuarter(s) Amount paid/credited Amount of tax deducted Amount of tax deposited\nTotal (Rs.) 12,35,000 90,000 90,000\nPart B\n1. Gross Salary\n(b) Value of perquisites under section 17(2) Rs. 35,000\n(d) Total ₹12,35,000\n(e) Reported total amount of salary received from other employer(s) Rs. 25,000';
test('Form 16 reads current employer figures, counts perquisite separately as a cross-check',()=>{
 const r=parse({text:certificate});
 assert.equal(r.type,'form16');assert.equal(r.issuer,'SYNA54321X');
 assert.deepEqual(values(r),{salary:1235000,salaryTds:90000,perquisite:35000});
 assert.match(r.issues[0].message,/another employer/);
 assert.doesNotMatch(JSON.stringify(r.facts),/SYNA|SYNPA/);
});
test('inconsistent salary credits and multiple certificates do not get combined',()=>{
 assert.equal(values(parse({text:certificate.replace('90,000 90,000','90,000 80,000')})).salaryTds,undefined);
 assert.deepEqual(parse({text:certificate+'\n'+certificate}).facts,[]);
});
const traces=['Annual Tax Statement','PART-I - Details of Tax Deducted at Source','Sr. No.^Name of Deductor^TAN of Deductor^Total Amount Paid/Credited^Total Tax Deducted^Total TDS Deposited',
 '1^SYNTHETIC^SYNA12345P^1,00,000.00^10000.50^10000.50',
 'Sr. No.^Section^Transaction Date^Status of Booking^Date of Booking^Remarks^Amount Paid/Credited^Tax Deducted^TDS Deposited',
 '1^192^05-Apr-2025^F^17-Jun-2025^^60000.00^6000.50^6000.50',
 '2^192^02-May-2025^F^17-Jun-2025^^40000.00^4000^4000',
 'PART-VI : Details of Tax Collected at Source','1^SHOP^SYNA00001Z^999^5^5','PART-VII: Details of Paid Refund','1^CPC^12345^2026'].join('\n');
test('TRACES text cross-checks summaries and detail, keeps TCS out',()=>{
 const r=parse({text:traces});assert.equal(r.type,'26as');assert.deepEqual(values(r),{tds:10000.5});
 assert.match(r.issues[0].message,/TCS/);
});
test('TRACES rejects provisional, missing or contradictory credit figures',()=>{
 for(const bad of [traces.replace('^F^','^U^'),traces.replace('6000.50^6000.50','^6000.50'),traces.replace('4000^4000','4001^4001')])assert.deepEqual(values(parse({text:bad})),{});
});
test('26AS text-based PDF supports grouped rupees and excludes buyer sections',()=>{
 const r=parse({text:'FORM 26AS\nPART I\n1 Sample Corp SYNA00000X 3,00,000 30,000 30,000\n2 Synthetic XYZB45678P 20,000 1,000 1,000\nPART-VIII\n3 Other SYNC45678W 50000 200 200'});
 assert.deepEqual(values(r),{tds:31000});
});
test('TIS takes the accepted amount and ignores detail lines',()=>{
 const r=parse({text:'Taxpayer Information Summary\n1 Salary 1,20,000 1,18,000\n2 Interest from savings bank 5,600 5,000\n3 Interest from deposit 300 300\n4 Dividend 1,500 1,400\n5 Sale of securities and units of mutual fund 25,000 25,000\n1 SFT-016(SB) Interest income Bank 1 5000'});
 assert.deepEqual(values(r),{salary:118000,interest:5300,dividends:1400,saleProceeds:25000});
});
test('AIS PDF deduplicates TDS and SFT, ignores share purchase totals',()=>{
 const r=parse({text:'Annual Information Statement\n1 TDS-194A Interest 1 1250\n2 TDS-194 Dividend 1 1500\n3 TDS-192 Salary 1 450000\n4 SFT-015 Dividend income Example 1 1,500\n5 SFT-016(SB) Savings Interest Bank 1 80\n6 SFT-016(TD) Term deposits Bank 3 1,250\n7 SFT-017 Sale of listed equity 2 1,00,000\n8 SFT-XYZ Purchase of securities 1 30000'});
 assert.deepEqual(values(r),{interest:1330,dividends:1500,saleProceeds:100000});
});
test('native plain AIS grids count active detail rows once without l2 rollup or salary components',()=>{
 const json={metadata:{loggedInPan:'SYNPA1234Q'},partB:{sections:[{elements:[
  {title:'Interest from savings bank',l1:{columnLabel:['TSN','Interest amount','Status'],columnData:[['a','1,234.50','Active'],['b','40','Inactive']]},l2:{columnLabel:['Interest amount'],columnData:[[1234.50]]}},
  {title:'Salary',l1:{columnLabel:['Quarter','Amount Paid/Credited','TDS Deducted','TDS Deposited','Status'],columnData:[['Q1',100000,4000,4000,'Active']]}},
  {title:'Salary',l1:{columnLabel:['Gross Salary u/s 17(1)','Gross Salary'],columnData:[[150000,155000]]}},
  {title:'Dividend',l1:{columnLabel:['Dividend Amount'],columnData:[[450]]}}
 ]}]}};
 const r=parse({json});assert.equal(r.identity,'SYNPA1234Q');
 assert.deepEqual(values(r),{salary:155000,dividends:450,tds:4000,interest:1234.50});
});
test('AIS/TIS tabular statements handle accepted values',()=>{
 const r=parse({name:'TIS.csv',tables:[{name:'TIS',rows:[['Information category','Value processed by system','Value accepted by taxpayer'],['Dividend','100','90'],['Interest from deposits','300','290']]}]});
 assert.deepEqual(values(r),{interest:290,dividends:90});
});
test('unknown inputs and Form 16A are not salary certificates',()=>{
 for(const text of ['FORM NO. 16A\nTDS payment','Net salary 1234','Employer Statement RSU'])assert.equal(parse({text}),null);
});
test('tab-separated TRACES and broker files stay separate',()=>{
 assert.deepEqual(values(parse({text:traces.replaceAll('^','\t')})),{tds:10000.5});
 assert.equal(parse({text:'Equity\tDividends\tInterest\nBroker\t12345\t6789',name:'Broker_2026.csv'}),null);
});
test('PDF layout tables never consume repeated AIS detail and section headings as summary totals',()=>{
 const rows=[['Annual Information Statement'],['Sr No','Information Code','Information Category','Information Source','Count','Amount'],['1','SFT-015','Dividend income','Bank','1','5,000'],['Sr No','Dividend amount','Status'],['1','5000','Active'],['2','SFT-016(SB)','Savings Interest','Bank','1','250']];
 const r=parse({name:'AIS.pdf',tables:[{name:'Page 1',rows}]});
 assert.deepEqual(values(r),{dividends:5000,interest:250});
});
test('salary identity comes from the employee column in multi-identifier headers',()=>{
 const r=parse({text:'FORM NO. 16\nPAN of Employer\tTAN of Employer\tPAN of Employee\tAssessment Year\nSYNEB1111X\tSYNA12345P\tSYNPA2222Y\t2026-27\nGross Salary: 600000\nTotal TDS: 12000'});
 assert.equal(r.identity,'SYNPA2222Y');assert.equal(r.issuer,'SYNA12345P');
 assert.deepEqual(values(r),{salary:600000,salaryTds:12000});
});
test('AIS TDS information amounts are never treated as tax deducted or the gross salary',()=>{
 const r=parse({text:'Annual Information Statement\n1 TDS-192 Salary Example 1 1000000\nSR NO QUARTER AMOUNT PAID/CREDITED TDS DEDUCTED TDS DEPOSITED STATUS\n1 Q1 1000000 10,000 10,000 Active'});
 assert.deepEqual(values(r),{tds:10000});
});

test('26AS only flags confirmed salary withholding in a taxpayer deduction section',()=>{
 const read=(line,part='I')=>parse({text:'FORM 26AS\nPART '+part+'\n'+line});
 const row='1^192^05-Apr-2025^F^17-Jun-2025^^60000^6000^6000';
 for(const sep of ['^','\t','|',' ']){
   const r=read(row.replaceAll('^',sep));
   assert.deepEqual(values(r),{tds:6000});
   assert.equal(r.issues.filter(x=>x.key==='salary').length,1);
 }
 for(const r of [read(row,'VIII'),read(row.replace('192','192A')),read(row.replace('192','194A')),
   read(row.replace('1^192','192^194A')),read(row.replace('^F^','^U^')),read(row.replace('60000^6000^6000','0^0^0')),read('1^192^')])
   assert.ok(!r.issues.some(x=>x.key==='salary'));
});
test('AIS salary withholding hints use active rows and never convert payments to gross salary',()=>{
 const payroll=(status,paid=100000,tds=4000)=>({title:'Salary',l1:{
   columnLabel:['Quarter','Amount Paid/Credited','TDS Deducted','TDS Deposited','Status'],
   columnData:[['Q1',paid,tds,tds,status]]}});
 const read=(...sections)=>parse({json:{partB:{sections}}});
 const active=read(payroll('Active'));
 assert.deepEqual(values(active),{tds:4000});
 assert.equal(active.issues.filter(x=>x.key==='salary').length,1);
 assert.ok(read(payroll('Active',100000,0)).issues.some(x=>x.key==='salary'));
 const gross={title:'Salary',l1:{columnLabel:['Gross Salary'],columnData:[[155000]]}};
 for(const r of [read(payroll('Inactive')),read(payroll('Active',0,0)),read(payroll('Active'),gross),
    read({...payroll('Active'),title:'Interest from deposits'})])
   assert.ok(!r.issues.some(x=>x.key==='salary'));
 const csv=status=>parse({name:'AIS.csv',tables:[{name:'AIS',rows:[
   ['Information code','Amount','Status'],['TDS-192','12000',status]]}]});
 assert.ok(csv('Active').issues.some(x=>x.key==='salary'));
 assert.ok(!csv('Inactive').issues.some(x=>x.key==='salary'));
});
