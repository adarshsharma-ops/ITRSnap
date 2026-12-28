'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {parse}=require('../equity-docs.js');
const doc=(rows,name='Indian broker',type='auto')=>parse({name,type,tables:[{name:'Data',rows}]});
const values=r=>Object.fromEntries(r.facts.map(x=>[x.key,x.amount]));
const reason=(r,regex)=>assert.match(r.issues.map(x=>x.message).join(' '),regex);
test('Zerodha-style summary and detailed exits include only one set of verified amounts',()=>{
 const r=parse({name:'Zerodha Tax P&L.xlsx',tables:[
  {name:'Summary',rows:[['STCG 111A','8700'],['LTCG 112A','25000']]},
  {name:'Tradewise exits',rows:[
   ['Symbol','Exit Date','Sell Value','Taxable Profit','Tax section','Turnover'],
   ['ABC','2025-05-08','65000','5700','111A','550000'],
   ['XYZ','2025-07-08','92000','3000','111A','745000'],
   ['KLM','2025-12-05','255000','25000','112A','1950000'],
  ]}]});
 assert.deepEqual(values(r),{stcg:8700,ltcg:25000,saleProceeds:412000});
 assert.equal(r.issues.length,0);
 assert(!JSON.stringify(r).includes('XYZ'));
});
test('multiple rows, Indian grouping, decimals and repeated total',()=>{
 const r=doc([['Symbol','Sale Date','STCG 111A (INR)','LTCG 112A (INR)','Gross Dividend (INR)'],
 ['ABC','2025-06-12','16,000.50','1,03,000','450'],
 ['DEF','2025-06-14','1000','','15.27'],
 ['Total','','17,000.50','1,03,000','465.27']]);
 assert.deepEqual(values(r),{stcg:17000.5,ltcg:103000,dividends:465.27});
});
test('sale proceeds are never gains, missing categories are questions',()=>{
 const r=doc([['Symbol','Sell Value (INR)','STCG','LTCG'],['A','123456','12000','3000']]);
 assert.deepEqual(values(r),{saleProceeds:123456});
 assert.deepEqual(r.issues.map(i=>i.choices),[['stcg','otherGains'],['ltcg']]);
 assert.deepEqual(r.issues.map(i=>i.amount),[12000,3000]);
});
test('Indian F&O losses signed, no turnover or unrealised results included',()=>{
 const r=doc([['Segment','Turnover','Realized P&L','Unrealised P&L'],['F&O','991000','(42,500)','1400']]);
 assert.deepEqual(values(r),{fno:-42500});
});
test('reject equity loss offset, stale date and summary conflicts',()=>{
 const r=doc([['Symbol','Sale Date','STCG 111A INR','LTCG 112A INR'],['A','2025-06-12','1000','4300'],
 ['B','2025-10-12','-500','',''],['C','2026-04-20','800','600'],['Total','','500','4900']]);
 assert.deepEqual(values(r),{});reason(r,/outside/);reason(r,/loss/);reason(r,/agree/);
});
test('RSU release, dividend and cost populate the compatible asset fields',()=>{
 const r=doc([['Symbol','Country','Vest Date','Release Date','Sale Date','Taxable Perquisite (INR)','Gross Dividend (INR)','Foreign Tax (INR)','Gross Proceeds (INR)','Cost Basis (INR)'],
 ['TEST','United States','2025-06-02','2025-06-03','2025-07-01','200000','2500','600','91000','85400']]);
 assert.equal(r.type,'rsu');assert.equal(r.assets.length,1);
 assert.deepEqual(values(r),{perquisite:200000,dividends:2500,foreignTax:600,saleProceeds:91000});
 const a=r.assets[0];
 assert.equal(a.eventDate,'2025-06-02');assert.equal(a.acquired,'2025-06-03');assert.equal(a.disposed,'2025-07-01');
 assert.equal(a.cyProceeds,91000);assert.equal(a.sale,91000);assert.equal(a.basis,85400);
 assert.equal(a.salaryChecked,false);assert.equal(a.foreignTax,600);
});
test('E*Trade style USD release rows provide conversion questions, not Indian salary',()=>{
 const r=doc([['Record Type','Grant Number','Symbol','Vest Period','Vest Date','Vested Qty.','Taxable Gain','Currency'],
 ['Grant','12345678','ABC','','','','5000','USD'],
 ['Vest','12345678','ABC','1','06/26/2025','10','2500','USD']], 'ETrade Benefit History.xlsx');
 assert.deepEqual(r.facts,[]);assert.equal(r.assets.length,1);assert.equal(r.assets[0].eventDate,'2025-06-26');
 assert(!JSON.stringify(r).includes('12345678'));
 const q=r.issues.find(x=>x.currency==='USD');
 assert.equal(q.field,'perquisite');assert.equal(q.assetIndex,0);assert.equal(q.foreignAmount,2500);
});
test('sale and calendar dates independent of income year',()=>{
 const r=doc([['Symbol','Vest Date','Release Date','Sale Date','Perquisite INR','Sale Proceeds INR'],
 ['ABC','2025-01-15','2025-01-18','2025-03-29','55000','60000'],
 ['XYZ','2025-11-15','2025-11-18','2026-01-18','65000','75000']]);
 assert.deepEqual(values(r),{perquisite:65000,saleProceeds:75000});
 assert.equal(r.assets[0].cyProceeds,60000);assert.equal(r.assets[0].sale,'');
 assert.equal(r.assets[1].cyProceeds,'');assert.equal(r.assets[1].sale,75000);
});
test('Summary PDF text and unknown formats',()=>{
 const r=parse({text:'Tax P&L\nSTCG 111A Rs. 16,000\nLTCG 112A ₹30,000\nGross Dividend INR 850\nF&O Net Profit INR 7400'});
 assert.deepEqual(values(r),{stcg:16000,ltcg:30000,dividends:850,fno:7400});
 assert.equal(parse({text:'Annual Information Statement\nDividend 100'}),null);
 assert.equal(parse({text:'XYZ 123'}),null);
});
test('Mutual fund JSON, missing FX and amount columns with unsupported currencies',()=>{
 const r=parse({name:'Mutual funds',json:[{symbol:'ABC',saleDate:'2025-08-11',ltcg112A:'48500',currency:'INR'}]});
 assert.deepEqual(values(r),{ltcg:48500});
 const u=doc([['Symbol','Vest Date','Taxable Perquisite'],['ABC','2025-04-03','12000']],'stock awards');
 assert.equal(u.facts.length,0);reason(u,/Currency/);
});

test('Domestic rupee signs and multi-column summaries with unclear ordering',()=>{
 const r=parse({text:'Total Dividend ₹ 1,440\nSTCG 111A\t33000\t24000'});
 assert.deepEqual(values(r),{dividends:1440});
});
test('Dollar sign preserves explicit currency, never adds foreign tax to Indian credit',()=>{
 const r=doc([['Symbol','Vest Date','Perquisite (USD)','Foreign Tax (USD)'],['XX','2025-06-04','$4900','$220']]);
 assert.equal(r.facts.length,0);
 assert.deepEqual(r.issues.filter(x=>x.currency).map(x=>[x.currency,x.foreignAmount,x.field]),[['USD',4900,'perquisite'],['USD',220,'foreignTax']]);
});
