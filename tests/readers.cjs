// Requires the pinned portal and build dependencies and a supported Chromium browser.
// Run swift tools/example-pdf.swift on macOS to include the locked-PDF case.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {launchBrowser}=require('../portal/start.cjs');
const {ZipWriter,TextReader,Uint8ArrayWriter}=require('@zip.js/zip.js');
const attempt=(op,pattern)=>assert.rejects(op,pattern);
async function zip(documents,options={}){
  const writer=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false});
  for(const [name,text] of Object.entries(documents))await writer.add(name,new TextReader(text),{...options,useWebWorkers:false});
  return Buffer.from(await writer.close());
}
function tinyPdf(text){
  const content='BT /F1 12 Tf 30 80 Td ('+text+') Tj ET';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream'];
  let pdf='%PDF-1.4\n',xref='xref\n0 6\n0000000000 65535 f \n';
  for(let i=0;i<objects.length;i++){
    xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
    pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';
  }
  return Buffer.from(pdf+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n');
}
(async()=>{
  const src=['vendor/readers.js','file-reader.js'].map(f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')).join('\n;\n');
  const hash=createHash('sha256').update(src).digest('base64');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'taxfold-test-'));
  const fn=path.join(dir,'local.html');
  fs.writeFileSync(fn,'<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-'+hash+'\'"><script>'+src+'</script>');
  const browser=await launchBrowser(undefined,true),remote=[],errors=[];
  try{
    const page=await browser.newPage({offline:true});
    page.on('request',request=>{if(!request.url().startsWith('file:'))remote.push(request.url())});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))});
    await page.goto(pathToFileURL(fn).href);
    assert.deepEqual(errors,[]);
    async function read(name,data,password){
      const result=await page.evaluate(async({name,encoded,password})=>{
        const bytes=Uint8Array.from(atob(encoded),s=>s.charCodeAt(0));
        try{return await TaxFiles.read(new File([bytes],name),password)}
        catch(e){return {err:e.message,code:e.code}}
      },{name,encoded:Buffer.from(data).toString('base64'),password});
      if(result.err)throw Object.assign(Error(result.err),{code:result.code});
      return result;
    }
    const matchesPassword={code:'PASSWORD'};
    const pdf=await read('sample.pdf',tinyPdf('Gross salary 1535000'));
    assert.equal(pdf.text,'Gross salary 1535000');
    await attempt(read('scan.pdf',tinyPdf('')),/no readable text/);
    console.log('PASS PDF text extraction and empty-page rejection');
    const locked=path.join(os.tmpdir(),'taxfold-synthetic/Example-Form16.pdf');
    if(fs.existsSync(locked)){
      const data=fs.readFileSync(locked);
      await attempt(read('locked.pdf',data),matchesPassword);
      await attempt(read('locked.pdf',data,'not-correct'),matchesPassword);
      const decoded=await read('locked.pdf',data,'example2026');
      assert.match(decoded.text,/15,35,000/);
      assert.match(decoded.text,/Gross Salary/);
      console.log('PASS password-protected PDF and wrong password');
    }else console.log('SKIP locked PDF. Generate it with swift tools/example-pdf.swift.');
    const csv=await read('Broker.csv','\ufeffDate,Amount,Memo\r\n2026-01-02,"1,234.00","A ""quoted""\nvalue"\n');
    assert.deepEqual(csv.tables[0].rows[1],['2026-01-02','1,234.00','A "quoted"\nvalue']);
    assert.equal((await read('x.tsv','key\tvalue\nTax\t12')).tables[0].rows[1][1],'12');
    assert.equal((await read('x.txt','key^value\nTax^12')).text,'key^value\nTax^12');
    assert.equal((await read('x.json','{"a":42}')).json.a,42);
    await attempt(read('ais.json','{"encryptedData":"opaque"}'),/encrypted AIS/);
    await attempt(read('x.csv','Amount\n"123,45'),/quotation/);
    console.log('PASS CSV, TSV, TXT and JSON');
    for(const mode of [{},{password:'password-123',zipCrypto:true},{password:'password-123'}]){
      const archive=await zip({'26AS.txt':'income^tds\n1200000^82000'},mode);
      if(mode.password){
        await attempt(read('statement.zip',archive),matchesPassword);
        await attempt(read('statement.zip',archive,'wrong'),matchesPassword);
      }
      assert.equal((await read('statement.zip',archive,mode.password)).text,'income^tds\n1200000^82000');
    }
    await attempt(read('f.zip',await zip({'a.txt':'x','b.txt':'y'})),/one statement/);
    await attempt(read('f.zip',await zip({'a.exe':'x'})),/one statement/);
    console.log('PASS ZIP extraction, encrypted 26AS-style archives and allow-list');
    const wb={
      'xl/workbook.xml':'<workbook xmlns:r="urn:id"><sheets><sheet name="Profits" r:id="r1"/><sheet name="Dividends" r:id="r2"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="r1" Type="urn:excel/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="urn:excel/worksheet" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
      'xl/sharedStrings.xml':'<sst><si><t>Dividend</t></si></sst>',
      'xl/styles.xml':'<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>',
      'xl/worksheets/sheet1.xml':'<worksheet><sheetData><row><c r="A1" t="inlineStr"><is><t>Gains</t></is></c><c r="C1"><v>785.5</v></c></row></sheetData></worksheet>',
      'xl/worksheets/sheet2.xml':'<worksheet><sheetData><row><c r="A1" t="s"><v>0</v></c><c r="B1" s="1"><v>46023</v></c></row></sheetData></worksheet>'
    };
    const x=await read('book.xlsx',await zip(wb));
    assert.deepEqual(x.tables[0],{name:'Profits',rows:[['Gains','','785.5']]});
    assert.deepEqual(x.tables[1],{name:'Dividends',rows:[['Dividend','2026-01-01']]});
    await attempt(read('formulas.xlsx',await zip({...wb,'xl/worksheets/sheet1.xml':'<sheetData><row><c><f>1+1</f></c></row></sheetData>'})),/formulas/);
    console.log('PASS multiple XLSX sheets, dates, shared strings and no uncalculated formulas');
    assert.deepEqual(remote,[]);assert.deepEqual(errors,[]);
    console.log('PASS no network requests or browser errors');
  }finally{
    await browser.close();
    fs.unlinkSync(fn);fs.rmdirSync(dir);
  }
})().catch(error=>{console.error(error);process.exitCode=1});
