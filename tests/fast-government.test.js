'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {review}=require('../fast-government.js');

const report=(extra={})=>({track:'exchange',ev:{year:2024,kind:'dividend',institution:'Fidelity',country:'US',issuer:'',currency:'USD',amount:3,inr:250,ref:'FAI row 1',...extra}});
const activity=(extra={})=>({track:'fa',ev:{date:'2024-02-03',provider:'Fidelity',kind:'dividend',issuer:'Example Inc',country:'US',currency:'USD',amount:3,inr:250,ref:'Row 1',file:'File 1',...extra}});
const fa=(kind,amount,extra={})=>({kind,schedule:'FA',amount,country:'USA',issuer:'Fidelity',ref:'FA A2 1',...extra});
const account=fa('account',900),div=fa('dividend',250);
function run(rows,entries=[account,div],residence='ROR',incomplete=false){
 const b={fy:2024,rows,chosen:entries?{itr:{entries}}:null,residence};
 review(b,incomplete);return rows[0];
}
test('broker calendar-year comparison works before choosing a return and excludes other tracks and providers',()=>{
 const r=run([report(),activity({amount:1}),activity({amount:2,date:'2024-11-10',ref:'Row 2'}),
   {...activity(),track:'income'},activity({date:'2023-12-29'}),activity({provider:'Morgan Stanley'}),activity({kind:'sale'})],null);
 assert.equal(r.state,'waiting');assert.match(r.text,/Fidelity activity totals USD 3,/);
 assert.deepEqual(r.refs,['File 1 · Row 1','File 1 · Row 2']);
});
test('institution, country, section and explicit issuer must agree',()=>{
 const h=report({kind:'custody',inr:900});
 assert.equal(run([h]).state,'total');
 assert.equal(run([report({kind:'bank',inr:900})]).state,'review');
 assert.equal(run([report({kind:'custody',country:'DE'})]).state,'review');
 assert.equal(run([report({kind:'custody',inr:null})]).state,'listed');
 const eq=[fa('asset',250,{ref:'FA A3 1'})];
 assert.equal(run([report({kind:'equity'})],eq).state,'review');
 assert.equal(run([report({kind:'equity',issuer:'Fidelity'})],eq).state,'total');
 const bank=[fa('account',250,{ref:'FA A1 1'})];
 assert.equal(run([report({kind:'bank'})],bank).state,'total');
 for(const status of ['NR','RNOR'])assert.equal(run([report()],[account],status).state,'outside');
});
test('no double counting of asset and account amounts, no gross credits treated as dividends',()=>{
 const entries=[account,div,fa('asset',250,{ref:'FA A3 1'}),fa('credit',250,{ref:'FA A3 1'})];
 const r=run([report(),activity()],entries);
 assert.equal(r.state,'total');assert.deepEqual(r.refs,['FA A2 1','File 1 · Row 1']);
 assert.equal(run([report({issuer:'Fidelity'})],entries).state,'listed');
 assert.equal(run([report({kind:'sale'})],[account,fa('gain',250,{schedule:'CG'})]).state,'listed');
});
test('repeated reports, ambiguous accounts or currencies, conflicting brokers and incomplete checks never confirm totals',()=>{
 for(const list of [[report(),activity(),report()],[report(),activity(),activity({file:'File 2'})],
    [report(),activity({currency:'EUR',inr:null})],[report(),activity({amount:6})],
    [report(),activity(),report({kind:'bank'}),report({kind:'custody'})]]){
    assert.equal(run(list).state,'review');
 }
 assert.equal(run([report()],[account,account,div]).state,'review');
 const r=run([report(),activity()],[account,div],'ROR',true);
 assert.equal(r.state,'review');assert.doesNotMatch(r.text,/totals USD/);
 assert.equal(run([report({year:2023})]).state,'review');
});
test('only corroborated explicit zero, same annual gross category and ROR can flag a gap',()=>{
 const extra={issuer:'Example Inc',ref:'FA A3 1'};
 const entries=[fa('asset',900,extra),fa('sale',0,extra)];
 const pair=()=>[report({kind:'sale',issuer:'Example Inc'}),activity({kind:'sale'})];
 assert.equal(run(pair(),entries).state,'gap');
 assert.equal(run(pair(),entries,'').state,'review');
 assert.equal(run(pair(),entries,'ROR',true).state,'review');
 assert.equal(run(pair(),entries.slice(0,1)).state,'listed');
 assert.equal(run([pair()[0]],entries).state,'review');
});
test('verified rupees permit cross-check without converting foreign amounts',()=>{
 const r=run([report({currency:'EUR'}),activity()]);
 assert.equal(r.state,'total');assert.match(r.text,/Fidelity activity totals ₹250/);
});
