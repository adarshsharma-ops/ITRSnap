const test=require('node:test');
const assert=require('node:assert/strict');
const {documentRequests,statementNeeds,missingReports,reportSources}=require('../statement-guide.js');
const fresh=()=>({guide:{},inbox:{files:[]},records:{},assets:[],notices:[],checks:{}});
test('only request relevant missing evidence and distinguish a Part A-only certificate',()=>{
 const d=fresh();
 const ask=()=>documentRequests(d).map(row=>row.id);
 d.inbox.files.push({type:'ais',facts:[{key:'interest',amount:500}]},{type:'26as',facts:[{key:'tds',amount:5000}]});
 assert.deepEqual(ask(),[]);
 d.inbox.files.push({type:'prefill',facts:[{key:'salary',amount:600000}]});
 assert.deepEqual(ask(),['form16']);
 d.inbox.files.push({type:'form16',facts:[{key:'salaryTds',amount:5000}]});
 assert.match(documentRequests(d)[0].title,/Part B/);
 d.inbox.files.push({type:'form16',facts:[{key:'salary',amount:600000}]});
 assert.deepEqual(ask(),[]);
 d.inbox.files[0].facts.push({key:'saleProceeds',amount:4000});
 assert.deepEqual(ask(),['broker']);
 d.inbox.files.push({type:'broker',facts:[{key:'stcg',amount:250}]});
 assert.deepEqual(ask(),[]);
 d.guide.awards=true;assert.deepEqual(ask(),['rsu']);
 d.inbox.files.push({type:'rsu',facts:[{key:'perquisite',amount:100}]});
 assert.deepEqual(ask(),[]);
});

const ids=d=>statementNeeds(d).map(x=>x.id);
test('checklist only asks for applicable reports, flags overseas period separately',()=>{
 const d=fresh();
 assert.deepEqual(ids(d),['ais','26as','prefill']);
 d.guide.job=d.guide.awards=d.guide.options=d.guide.consulting=true;
 assert.deepEqual(ids(d),['ais','26as','form16','broker','rsu','holdings','business','prefill']);
 const stock=statementNeeds(d).find(x=>x.id==='rsu');
 for(const source of ['shareworks','atwork','etrade','fidelity'])assert.ok(stock.sources.includes(source));
 d.notices.push({});assert.ok(ids(d).includes('itr'));
});
test('recognised data adds missing evidence and drops received tax reports from collection',()=>{
 const d=fresh();
 d.inbox.files.push({type:'ais',facts:['interest','saleProceeds','businessReceipts'].map(key=>({key,amount:100}))});
 assert.deepEqual(ids(d),['ais','26as','bank','broker','business','prefill']);
 assert.deepEqual(missingReports(d.inbox.files),['26as','prefill']);
 d.inbox.files.push({type:'broker',facts:[{key:'dividends',amount:50}]});
 assert.equal(statementNeeds(d).find(x=>x.id==='broker').status,'Check coverage');
 d.inbox.files.push({type:'rsu',facts:[{key:'perquisite',amount:2000}]});
 assert.ok(ids(d).includes('form16'));assert.ok(ids(d).includes('holdings'));
});
test('known connections launch HTTPS and other brokers only offer manual instructions',()=>{
 const {trusted,externalOnly}=require('../portal/start.cjs');
 for(const [key,x] of Object.entries(reportSources)){
  if(key==='other'){assert.equal(x.url,undefined);continue}
  assert.equal(trusted(x.url,false,key),!externalOnly.has(key),key);
 }
});

test('automatic request plan uses the chosen provider, evidence and taxpayer activities',()=>{
 const {reportPlan}=require('../statement-guide.js');
 const d=fresh();
 for(const id of ['other','zerodha','etrade','atwork','fidelity'])assert.deepEqual(reportPlan(id,d),[]);
 assert.deepEqual(reportPlan('shareworks',d),['activity','holdings']);
 assert.deepEqual(reportPlan('groww',d),['stocks','funds','fno','dividend']);
 d.guide.options=true;
 assert.deepEqual(reportPlan('groww',d),['fno']);
 d.inbox.files.push({type:'ais',facts:[{key:'dividends',amount:300}]});
 assert.deepEqual(reportPlan('groww',d),['fno','dividend']);
 assert.deepEqual(reportPlan('tax',d),['26as','prefill']);
});
