// Compare the previous standalone build and this one, using fictional data only.
const path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {launchBrowser}=require('../portal/start.cjs');
(async()=>{
 const browser=await launchBrowser(undefined,true);
 try{
   const page=await browser.newPage({offline:true});
   const url=name=>pathToFileURL(path.resolve(__dirname,'..',name)).href;
   const previousBuild=process.env.ITRSNAP_LEGACY_HTML;
   if(!previousBuild)throw Error('Set ITRSNAP_LEGACY_HTML to a trusted previous release before running this optional test.');
   await page.goto(url(previousBuild));
   const pass='fictional previous return';
   const previous=await page.evaluate(password=>TaxVault.seal(example(),password),pass);
   await page.goto(url('ITRSnap.html'));
   await page.locator('[data-action="open"]').first().click();
   await page.locator('dialog [name=upload]').setInputFiles({name:'example.taxfold',mimeType:'application/octet-stream',buffer:Buffer.from(previous)});
   await page.locator('dialog [name=pass]').fill(pass);
   await page.locator('dialog [type=submit]').click();
   await page.locator('dialog').waitFor({state:'hidden',timeout:4000});
   assert.equal(await page.evaluate(()=>d.records.salary),1860000);
   assert.equal(await page.evaluate(()=>d.assets.length),1);
   console.log('PASS encrypted file from previous release restored in ITRSnap');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
