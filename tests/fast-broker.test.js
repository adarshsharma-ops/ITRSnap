'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {parse}=require('../fast-broker.js');
const read=(rows,name='Morgan Stanley Shareworks.xlsx',sheet='Activity')=>parse({name,tables:[{name:sheet,rows}]});
const event=(kind,date,amount,currency,grossInr,quantity)=>({kind,date,amount,currency,grossInr,quantity});
const values=({kind,date,amount,currency,grossInr,quantity})=>event(kind,date,amount,currency,grossInr,quantity);
test('Morgan Stanley activity keeps source row, denomination and independent rupee value',()=>{
 const r=read([['Account','Example-99881122'],
   ['Transaction Date','Transaction Type','Symbol','Company Name','Country','Currency','Quantity','Gross Amount','Gross Amount (INR)'],
   ['2024-03-01','Dividend','ACME','Acme Inc','United States','USD','','125','10300'],
   ['2023-01-31','Sale','ACME','Acme Inc','USA','EUR','-5','230.5',''],
   ['Total','','','','','','','355.5','10300']]);
 assert.equal(r.provider,'Morgan Stanley');
 assert.deepEqual(r.events[0],{...event('dividend','2024-03-01',125,'USD',10300,null),symbol:'ACME',issuer:'Acme Inc',country:'US',ref:'Sheet 1, row 3'});
 assert.deepEqual(values(r.events[1]),event('sale','2023-01-31',230.5,'EUR',null,5));
 assert.equal(r.events.length,2);assert.deepEqual(r.warnings,[]);
 assert.doesNotMatch(JSON.stringify(r),/99881122|Example/);
});
test('E*TRADE Benefit History excludes grants and keeps labelled taxable vesting income',()=>{
 const r=read([['Record Type','Grant Number','Ticker','Vest Date','Vested Qty.','Taxable Gain','Currency'],
  ['Grant','private','XYZ','','','5000','USD'],
  ['Vest','private','XYZ','06/26/2023','5.25','2500','USD']],'E*TRADE.xlsx');
 assert.equal(r.provider,'Morgan Stanley');
 assert.deepEqual(r.events.map(values),[event('vest','2023-06-26',2500,'USD',null,5.25)]);
 assert.equal(r.events[0].symbol,'XYZ');assert.doesNotMatch(JSON.stringify(r),/private/);
});
test('Fidelity history separates taxes and proceeds, leaves $ unassigned and avoids account references',()=>{
 const r=read([
   ['Run Date','Account','Account Number','Action','Symbol','Description','Type','Price ($)','Quantity','Commission ($)','Fees ($)','Accrued Interest ($)','Amount ($)','Settlement Date'],
   ['04/02/2024','SampleName','12349999','DIVIDEND RECEIVED ACME CORP (ACME) (Cash)','ACME','ACME CORP','Cash','','','','','','9.25',''],
   ['04/02/2024','SampleName','12349999','FOREIGN TAX PAID','ACME','ACME CORP','Cash','','','','','','-1.25',''],
   ['04/20/2024','SampleName','12349999','YOU SOLD ACME CORP','ACME','ACME CORP','Cash','100','-3','','2','','298',''],
   ['04/20/2024','SampleName','12349999','YOU BOUGHT ACME CORP','ACME','ACME CORP','Cash','100','3','','2','','-302',''],
   ['04/22/2024','SampleName','12349999','TRANSFERRED TO BANK','','SampleName','Cash','','','','','','260','']
 ],'History.csv');
 assert.equal(r.provider,'Fidelity');
 assert.deepEqual(r.events.map(values),[
   event('dividend','2024-04-02',9.25,'',null,null),event('tax','2024-04-02',1.25,'',null,null),
   event('sale','2024-04-20',null,'',null,3),event('purchase','2024-04-20',null,'',null,3)]);
 assert.doesNotMatch(JSON.stringify(r),/SampleName|12349999/);
 assert.match(r.warnings.join(' '),/dates/);assert.match(r.warnings.join(' '),/currency/);
});
test('tabular PDFs, mixed vest and sale dates, tax and dividend, independent INR amounts',()=>{
 const rows=[['Security','Vest Date','Vested Qty','Taxable Perquisite (INR)','Sale Date','Shares Sold','Gross Proceeds (INR)','Payment Date','Gross Dividend (INR)','Foreign Tax (INR)'],
 ['Example Inc (ACME)','01 Jan 2023','6','1,45,200','Jan 15, 2023','2','49,100','2023-04-12','₹500','₹75']];
 const r=parse({name:'Fidelity.pdf',text:rows.map(row=>row.join('\t')).join('\n')});
 assert.deepEqual(r.events.map(values),[event('vest','2023-01-01',145200,'INR',145200,6),
  event('sale','2023-01-15',49100,'INR',49100,2),event('dividend','2023-04-12',500,'INR',500,null),
  event('tax','2023-04-12',75,'INR',75,null)]);
 assert.equal(r.events[0].issuer,'Example Inc');assert.equal(r.events[0].symbol,'ACME');
 assert.equal(r.events[0].ref,'Page 1, row 2');
});
test('dated holdings, cost and interest are distinct from payroll or trading gains',()=>{
 const r=read([['As of','2023-12-31'],['Company Name','Shares Held','Market Value (USD)'],['ABCD','25','2,450'],
   ['Security','Purchase Date','Shares Purchased','Purchase Cost (GBP)'],['ABCD','2022-05-16','5','89.25'],
   ['Payment Date','Company Name','Gross Interest (EUR)'],['2023-03-01','Example Bank','3.75']]);
 assert.deepEqual(r.events.map(values),[event('holding','2023-12-31',2450,'USD',null,25),event('purchase','2022-05-16',89.25,'GBP',null,5),
   event('interest','2023-03-01',3.75,'EUR',null,null)]);
 assert.equal(r.events[0].symbol,'ABCD');
});
test('ambiguous dates, conflicting currencies and negative corrections never produce invented data',()=>{
 const r=read([['Symbol','Action','Date','Gross Amount (USD)'],
   ['ABC','Sale','04/05/2023','INR 123'],['ABC','Sale','2023-02-29','200'],
   ['ABC','Dividend','2024-03-21','-68.2'],['ABC','Dividend reversal','2024-05-01','100']]);
 assert.deepEqual(r.events.map(x=>[x.date,x.amount]),[['',null],['',200],['2024-03-21',null]]);
 assert.match(r.warnings.join(' '),/unclear/);assert.match(r.warnings.join(' '),/conflict/);
 const explicit=read([['Symbol','Action','Date (DD/MM/YYYY)','Gross Amount (USD)'],['ABC','Sale','04/05/2023','125']]);
 assert.equal(explicit.events[0].date,'2023-05-04');
});
test('no net dividend, price, withholding or realised gain substituted for gross consideration',()=>{
 const r=read([['Symbol','Action','Trade Date','Net Dividend','Net Proceeds','Quantity','Price','Realized Gain','Taxes Withheld'],
  ['EX','Dividend','2024-03-15','120','','','','','3'],
  ['EX','Sale','2024-02-01','','400','5','85','60','100']]);
 assert.deepEqual(r.events.map(x=>[x.kind,x.amount]),[['dividend',null],['tax',3],['sale',null]]);
});
test('unrelated documents, totals and activity parsing limits',()=>{
 assert.equal(parse({json:{ITR:{}}}).provider,'');
 assert.equal(read([['Date','Symbol','Action','Gross Amount'],['2023-01-13','XYZ','Dividend',123]],'Income Tax Return.pdf').events.length,0);
 const repeat=['ABC','2025-05-01','100'];
 const r=read([['Ticker','Payment Date','Gross Dividend (USD)'],...Array(2004).fill(repeat)]);
 assert.equal(r.events.length,2000);assert.match(r.warnings.join(' '),/2,000/);
 const q=read([['Symbol','Employee ID','Company Name','Vest Date','Taxable Perquisite (INR)'],['ABCDE1234F','12345678','Account 12345678','2025-06-04',500]]);
 assert.doesNotMatch(JSON.stringify(q),/ABCDE1234F|12345678/);
});
test('explicit taxable INR amounts are separate from proceeds, US gains and vesting benefits',()=>{
 const r=read([['Ticker','Sale Date','Gross Proceeds USD','Taxable Capital Gain (INR)','Realized Gain USD'],
  ['ETF','2023-03-10','1300','(225.60)','50'],['ACME','2023-03-11','900','','80']]);
 assert.equal(r.events[0].gainInr,-225.6);assert.equal(r.events[0].amount,1300);
 assert.equal(r.events[0].grossInr,null);assert.equal(r.events[1].gainInr,undefined);
 const both=read([['Ticker','Vest Date','Sale Date','Taxable Gain USD','Market Value USD','Foreign Tax USD'],
  ['ABCD','2023-05-01','2024-06-01','123','500','0']]);
 assert.deepEqual(both.events.map(x=>[x.kind,x.amount,x.gainInr]),[['vest',null,undefined],['sale',null,undefined]]);
});
test('mixed annual totals and placeholder amounts cannot create extra events',()=>{
 assert.equal(read([['Symbol','Gross Dividend INR','Market Value INR'],['ABCD','123','500']],'Shareworks.xlsx','Annual Summary').events.length,0);
 const r=read([['Symbol','Date','Gross Dividend USD','Gross Proceeds USD'],['ABC','2022-01-23','34','0']]);
 assert.deepEqual(r.events.map(x=>[x.kind,x.amount]),[['dividend',34]]);
});
