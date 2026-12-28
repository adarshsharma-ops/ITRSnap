// Read selected documents entirely inside the tab. No URLs, rendering, external
// workbook links, formulas, macros, scripts, temporary files or stored passwords.
(() => {
  'use strict';
  const MB=1024*1024, MAX_BYTES=20*MB, MAX_TEXT=12*MB;
  class ReaderError extends Error {
    constructor(message,code='DOCUMENT'){super(message);this.code=code}
  }
  function check(ok,msg){if(!ok)throw new ReaderError(msg)}
  function passwordError(kind,retry){
    return new ReaderError((retry?'Could not unlock this '+kind+'. Check the file password.':'This '+kind+' needs its file password.')+' Use the document password, never your e-filing login.','PASSWORD');
  }
  const readLimit='This statement is too large. Use a smaller export for the tax year.';
  const invalidJSON='This JSON could not be read. For an encrypted AIS export, use its PDF or CSV download instead.';
  const badWorkbook='This workbook is incomplete or unsupported. Save the original as a fresh XLSX or export each sheet as CSV.';
  const clean=s=>s.replace(/[\r\n\t]+/g,' ').trim();
  function decode(bytes){
    const label=bytes[0]===0xff&&bytes[1]===0xfe?'utf-16le':bytes[0]===0xfe&&bytes[1]===0xff?'utf-16be':'utf-8';
    try{return new TextDecoder(label,{fatal:true}).decode(bytes)}
    catch{return new TextDecoder('windows-1252').decode(bytes)}
  }
  function renderText(tables){
    let size=0;
    return tables.map(table=>table.rows.map(row=>{
      const line=row.map(clean).join('\t');
      size+=line.length+1;check(size<=MAX_TEXT,readLimit);return line;
    }).join('\n')).join('\f');
  }
  function parseTable(raw,sep){
    const rows=[];
    let row=[],value='',quoted=false,closed=false,count=0;
    const put=()=>{
      check(++count<=500000 && row.length<512,readLimit);
      row.push(value.trim());value='';closed=false;
    };
    const bad='The delimited statement has unbalanced quotation marks. Export a new CSV or XLSX.';
    for(let i=0;i<raw.length;i++){
      const c=raw[i];
      if(quoted){
        if(c==='"'){
          if(raw[i+1]==='"'){value+='"';i++}
          else{quoted=false;closed=true}
        }else value+=c;
      }else if(c===sep)put();
      else if(c==='\n'){
        put();rows.push(row);row=[];check(rows.length<=100000,readLimit);
      }else if(c==='"'&&value.trim()===''&&!closed){quoted=true;value=''}
      else if(closed)check(/\s/.test(c),bad);
      else value+=c;
      check(value.length<=200000,readLimit);
    }
    check(!quoted,bad);
    if(value||row.length||closed){put();rows.push(row)}
    check(rows.length<=100000,readLimit);
    return rows;
  }
  function delimited(raw,ext){
    let sep;
    const hint=/^sep=([,;\t|])\n/i.exec(raw);
    if(hint){sep=hint[1];raw=raw.slice(hint[0].length)}
    if(!sep&&ext==='tsv')sep='\t';
    if(!sep){
      const lines=raw.slice(0,24000).split('\n').slice(0,80);
      const candidates=ext==='txt'?['^','\t','|']:[',','\t',';','|','^'];
      // Skip a leading broker title and single-column metadata.
      let high=0;
      for(const c of candidates){
        const counts=lines.map(line=>line.replace(/"[^"]*"/g,'').split(c).length-1);
        const score=counts.filter(x=>x>0).length*3+Math.min(20,Math.max(0,...counts));
        if(score>high){sep=c;high=score}
      }
    }
    const rows=sep?parseTable(raw,sep):raw.split('\n').map(line=>[line]);
    check(rows.length<=100000,readLimit);
    const tables=[{name:'Statement',rows}];
    return {text:ext==='txt'?raw:renderText(tables),tables};
  }
  function pdfRows(items){
    // Baseline grouping, then horizontal order. A substantial gap is a new
    // column. Ordinary word spacing must not split a tax heading.
    const fragments=items.filter(it=>it.str?.trim()&&it.transform).map(it=>({
      x:it.transform[4],y:it.transform[5],width:it.width,
      h:Math.max(4,it.height||Math.abs(it.transform[3])||10),
      text:it.str.replace(/\s+/g,' ')
    })).sort((a,b)=>b.y-a.y||a.x-b.x);
    const lines=[];
    for(const f of fragments){
      const last=lines.at(-1);
      if(last&&Math.abs(last[0].y-f.y)<=Math.min(3.5,Math.max(1.2,Math.min(f.h,last[0].h)*0.32)))last.push(f);
      else lines.push([f]);
    }
    return lines.map(line=>{
      line.sort((a,b)=>a.x-b.x);
      let last=null, value='';
      const columns=[];
      for(const f of line){
        if(last){
          const gap=f.x-last.x-last.width, unit=Math.min(f.h,last.h);
          if(Math.abs(f.x-last.x)<0.3&&f.text===last.text)continue;
          if(gap>unit*0.78){columns.push(value.trim());value=''}
          else if(gap>unit*0.09&&!value.endsWith(' ')&&!f.text.startsWith(' '))value+=' ';
        }
        value+=f.text;last=f;
      }
      columns.push(value.trim());return columns;
    });
  }
  async function pdf(bytes,password){
    let task;
    try{
      task=TaxOffline.getDocument({
        data:bytes,password,verbosity:0,isEvalSupported:false,useWasm:false,
        useWorkerFetch:false,disableFontFace:true,useSystemFonts:false,
        disableAutoFetch:true,disableStream:true,disableRange:true,stopAtErrors:true,
        enableXfa:false
      });
      const doc=await task.promise;
      check(doc.numPages<=250,'Use a PDF with 250 pages or fewer, or a CSV statement.');
      const tables=[];let tokens=0;
      for(let i=1;i<=doc.numPages;i++){
        const page=await doc.getPage(i);
        const {items}=await page.getTextContent();
        tokens+=items.length;
        check(tokens<=500000,readLimit);
        const rows=pdfRows(items);
        check(rows.length>0,'Page '+i+' has no readable text. This may be a scan or a blank page. Use a text-based PDF, CSV or XLSX export.');
        tables.push({name:'Page '+i,rows});
        page.cleanup();
      }
      const text=renderText(tables);
      check(!/[\ufffd]{3}/.test(text),'Some text in this PDF could not be decoded. Use a different PDF or a CSV export.');
      return {text,tables};
    }catch(e){
      if(e instanceof ReaderError)throw e;
      if(e.name==='PasswordException')throw passwordError('PDF',!!password);
      throw new ReaderError('The PDF could not be read. Download a fresh searchable PDF, or use a CSV export.');
    }finally{if(task)await task.destroy().catch(()=>{})}
  }
  const xmlNodes=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
  function parseXML(data){
    const raw=decode(data);
    check(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(raw),badWorkbook);
    const xml=new DOMParser().parseFromString(raw,'application/xml');
    check(!xmlNodes(xml,'parsererror').length,badWorkbook);
    return xml;
  }
  const textValue=node=>xmlNodes(node,'t').map(n=>n.textContent).join('');
  async function workbook(entries,unpack){
    const xml=async name=>{check(entries.has(name),badWorkbook);return parseXML(await unpack(entries.get(name)))};
    const book=await xml('xl/workbook.xml');
    const relationships=await xml('xl/_rels/workbook.xml.rels');
    const paths=new Map();
    for(const rel of xmlNodes(relationships,'Relationship')){
      if(!rel.getAttribute('Type')?.endsWith('/worksheet'))continue;
      const target=rel.getAttribute('Target');
      check(!rel.hasAttribute('TargetMode')||rel.getAttribute('TargetMode')==='Internal',badWorkbook);
      check(/^(?:\/xl\/|\.\/)?worksheets\/[\w.-]+\.xml$/.test(target),badWorkbook);
      paths.set(rel.getAttribute('Id'),target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,''));
    }
    const is1904=/^(1|true)$/i.test(xmlNodes(book,'workbookPr')[0]?.getAttribute('date1904'));
    const dateStyles=new Set(), custom=new Set();
    if(entries.has('xl/styles.xml')){
      const styles=await xml('xl/styles.xml');
      for(const fmt of xmlNodes(styles,'numFmt')){
        const format=(fmt.getAttribute('formatCode')||'').replace(/"[^"]*"|\\.|[[\]]/g,'');
        if(/d/i.test(format)&&/[my]/i.test(format))custom.add(+fmt.getAttribute('numFmtId'));
      }
      const formats=xmlNodes(styles,'cellXfs')[0];
      if(formats)xmlNodes(formats,'xf').forEach((xf,i)=>{
        const id=+xf.getAttribute('numFmtId');
        if(custom.has(id)||(id>=14&&id<=17)||id===22)dateStyles.add(i);
      });
    }
    const shared=entries.has('xl/sharedStrings.xml')?xmlNodes(await xml('xl/sharedStrings.xml'),'si').map(textValue):[];
    check(shared.length<=500000,readLimit);
    const sheets=xmlNodes(book,'sheet');
    check(sheets.length>0&&sheets.length<=64,badWorkbook);
    const tables=[];let cellCount=0,rowCount=0,chars=0,slots=0;
    for(const sheet of sheets){
      const id=sheet.getAttribute('r:id')||Array.from(sheet.attributes).find(a=>a.localName==='id')?.value;
      if(!paths.has(id))continue;
      const body=await xml(paths.get(id));
      const rows=[];
      for(const row of xmlNodes(body,'row')){
        const cells=[];
        check(++rowCount<=100000,readLimit);
        for(const c of xmlNodes(row,'c')){
          check(++cellCount<=500000,readLimit);
          const addr=c.getAttribute('r'),type=c.getAttribute('t')||'n';
          const val=xmlNodes(c,'v')[0]?.textContent??'';
          if(val===''&&type!=='inlineStr'){
            check(!xmlNodes(c,'f').length,'This workbook has formulas without saved results. Recalculate and export it as CSV or XLSX.');
            continue;
          }
          let col=cells.length;
          if(addr){
            const letters=/^([A-Z]{1,3})\d+$/.exec(addr)?.[1];
            check(letters,badWorkbook);
            col=Array.from(letters).reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1;
          }
          check(col>=cells.length&&col<512,badWorkbook);
          let result=val;
          if(type==='s'){
            check(/^\d+$/.test(val)&&Number(val)<shared.length,badWorkbook);
            result=shared[Number(val)];
          }else if(type==='inlineStr')result=textValue(c);
          else if(type==='n'&&dateStyles.has(+c.getAttribute('s'))&&Number.isFinite(+val)){
            const day=Math.floor(+val);
            check(day>=0&&day<2900000,badWorkbook);
            const epoch=is1904?Date.UTC(1904,0,1):Date.UTC(1899,11,day<60?31:30);
            result=new Date(epoch+day*86400000).toISOString().slice(0,10);
          }
          check((chars+=result.length)<=MAX_TEXT,readLimit);
          while(cells.length<col)cells.push('');
          cells.push(result.trim());
        }
        check((slots+=cells.length)<=1500000,readLimit);
        if(cells.length)rows.push(cells);
      }
      if(rows.length)tables.push({name:(sheet.getAttribute('name')||'Worksheet').slice(0,64),rows});
    }
    check(tables.length>0,badWorkbook);
    return {tables,text:renderText(tables)};
  }
  async function archive(bytes,password,ext){
    const reader=new TaxOffline.ZipReader(new TaxOffline.Uint8ArrayReader(bytes),{useWebWorkers:false,checkSignature:true});
    const invalid='Upload one statement per ZIP, containing only one TXT, CSV, or PDF file.';
    try{
      const entries=new Map();let total=0,n=0;
      for await(const member of reader.getEntriesGenerator()){
        check(++n<=1024&&member.filename.length<=512,readLimit);
        if(member.directory)continue;
        check(!member.filename.split(/[\\\/]/).includes('..')&&!entries.has(member.filename),invalid);
        check(Number.isSafeInteger(member.uncompressedSize)&&member.uncompressedSize>=0,invalid);
        total+=member.uncompressedSize;
        check(total<=48*MB,readLimit);
        entries.set(member.filename,member);
      }
      async function unpack(member){
        if(member.encrypted&&!password)throw passwordError('ZIP',false);
        const out=new Uint8Array(member.uncompressedSize);
        let offset=0;
        const sink=new WritableStream({write(chunk){
          check(offset+chunk.length<=out.length,readLimit);
          out.set(chunk,offset);offset+=chunk.length;
        }});
        try{
          await member.getData(sink,{password:member.encrypted?password:undefined,useWebWorkers:false,checkSignature:true});
          check(offset===out.length,invalid);
        }catch(e){if(member.encrypted)throw passwordError('ZIP',true);throw e}
        return out;
      }
      if(ext==='xlsx')return await workbook(entries,unpack);
      check(entries.size===1,invalid);
      const member=entries.values().next().value;
      check(/^[^/\\:]+\.(txt|csv|pdf)$/i.test(member.filename),invalid);
      check(member.uncompressedSize<=MAX_BYTES,readLimit);
      const inside=await unpack(member);
      try{
        return await contents(inside,member.filename.split('.').pop().toLowerCase(),password);
      }catch(e){
        if(member.encrypted&&e.code==='PASSWORD')throw new ReaderError('The PDF inside this ZIP has its own password. Extract the PDF locally and import it separately.');
        throw e;
      }
    }catch(e){
      if(e instanceof ReaderError)throw e;
      throw new ReaderError(ext==='xlsx'?badWorkbook:'This ZIP could not be read. Extract it locally and import the statement directly.');
    }finally{await reader.close().catch(()=>{})}
  }
  async function contents(bytes,ext,password){
    if(ext==='pdf')return pdf(bytes,password);
    if(ext==='zip'||ext==='xlsx')return archive(bytes,password,ext);
    check(['txt','csv','tsv','json'].includes(ext),'Use a PDF, XLSX, CSV, TSV, TXT, JSON or single-statement ZIP. For older Excel files, save a new XLSX.');
    const raw=decode(bytes).replace(/\r\n?/g,'\n');
    check(raw.length<=MAX_TEXT,readLimit);
    check(raw.trim()&&!raw.includes('\0'),'Choose a readable text statement, PDF or spreadsheet.');
    if(ext==='json'){
      let json;
      try{json=JSON.parse(raw)}catch{throw new ReaderError(invalidJSON)}
      check(json&&typeof json==='object'&&Object.keys(json).length>0,invalidJSON);
      check(!Object.keys(json).some(k=>/^(ciphertext|encrypted(?:content|payload|data)?)$/i.test(k)&&typeof json[k]==='string'),invalidJSON);
      return {json,text:raw};
    }
    return delimited(raw,ext);
  }
  async function read(file,password=''){
    check(file?.size>0,'Choose a non-empty file.');
    check(file.size<=MAX_BYTES,'This file exceeds 20 MiB. Choose a smaller statement for the required year.');
    const ext=file.name.split('.').pop().toLowerCase();
    const bytes=new Uint8Array(await file.arrayBuffer());
    return {name:file.name,tables:[],json:null,...await contents(bytes,ext,password)};
  }
  globalThis.TaxFiles=Object.freeze({read,MAX_BYTES});
})();
