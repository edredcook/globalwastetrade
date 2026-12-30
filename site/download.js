// Data downloads, the same on every page (Ed, 2 December 2026).
// GWTDown.make(spec, fmt) resolves to [filename, data] for fmt "csv", "json" or "xlsx".
// spec = {
//   name: [material, what, place, years, reporter],   file name parts, joined as globalwastetrade_<a>_<b>_….<fmt>
//   title, eachRow, materials, reporter, filters, years, source, link,   the notes block (units are worked out from the columns)
//   units?: override, notes?: [[label, text]] extra lines after Filters,
//   cols: [[key, label, fmt, code?, meaning?]],   fmt: t (tonnes), usd, int (counts), n (mixed units), ratio, pct (per cent, already ×100),
//          share (0–1, shown as per cent), year, text; code = the CSV/JSON column name (else made from the label, the same
//          names as the data API where they overlap); meaning overrides content/downloads.json
//   rows: [{key: value}] }
// Excel (Ed, 2 December 2026): plain column names, full precision shown as whole numbers with 1,000 separators, notes and
// column guide on a second sheet. CSV and JSON: code names for scripts. Every CSV opens with '#' lines (the notes, then one
// line per column: code name, plain label, meaning), a blank line, then the data.
// pandas: read_csv(f, comment="#"); R: readr::read_csv(f, comment = "#").
window.GWTDown=(function(){
  "use strict";
  const SITE="Global Waste Trade Data Observatory",URL0="https://globalwastetrade.org";
  const MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
  const today=()=>{const d=new Date();return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`};
  const cite=()=>`Cook, E. (2026) ${SITE}. Available at: ${URL0} (Accessed: ${today()}). Licence: CC BY 4.0`;
  const VIEW=["exporters-reports","importers-reports","resolved"];
  // reporter type in words, from the site's view number (0 exporters, 1 importers, 2 resolved)
  const RT=["Exporters' reports","Importers' reports","Resolved"];
  const reporter=(v,method)=>v===2||v==="2"?`Resolved reports: one value per route from the exporter's and importer's reports${method?` (${method})`:""}; where only one side reports, that report`:v===0||v==="0"?"Exporters' reports: as the sending countries reported":"Importers' reports: as the receiving countries reported";

  // ---------- column meanings (site/content/downloads.json, edited at /admin) ----------
  let MEAN=null;
  const loadMeanings=()=>MEAN||(MEAN=fetch("content/downloads.json",{cache:"no-cache"}).then(r=>r.ok?r.json():{columns:[]}).catch(()=>({columns:[]}))
    .then(j=>{const m={};for(const c of j.columns||[])if(c&&c.name)m[String(c.name).trim().toLowerCase()]=c.meaning||"";return m}));
  // "Plastic scrap (tonnes)" falls back to the meaning of "(tonnes)" columns in general
  function meaningOf(M,c){if(c[4])return c[4];const l=c[1].trim().toLowerCase();if(M[l])return M[l];if(M[code(c)])return M[code(c)];
    const u=l.match(/\(([^)]+)\)$/);if(u&&M["("+u[1]+")"])return M["("+u[1]+")"];return ""}
  // CSV and JSON names: from the label unless given, with the unit as a suffix (Net weight (tonnes) -> net_weight_t)
  const SUF={"tonnes":"t","us$":"usd","%":"pct","us$ per tonne":"usd_per_t"};
  function code(c){if(c[3])return c[3];const m=c[1].match(/^(.*?)\s*\(([^)]+)\)$/),base=(m?m[1]:c[1]),u=m?SUF[m[2].toLowerCase()]||m[2]:"";
    return [base,u].filter(Boolean).map(t=>part(t).replace(/-/g,"_")).join("_")}

  // ---------- numbers ----------
  // Whole numbers, except values that would round to zero, which keep two significant figures.
  // CSV and JSON keep the accuracy (tonnes to 0.01, US$ whole, ratios to 0.001) without float noise such as 41318.159999999996.
  const whole=v=>v===0?0:Math.abs(v)>=0.5?Math.round(v):+v.toPrecision(2);
  const num=v=>v!==""&&v!=null&&isFinite(+v)&&typeof v!=="boolean";
  function shown(v,f){
    if(v==null||v===""||(typeof v==="number"&&!isFinite(v)))return "";
    if(f==="text"||f==="year"||!num(v))return v;
    v=+v;
    if(f==="ratio")return +v.toFixed(3);
    if(f==="pct")return +v.toFixed(2);
    if(f==="share")return +(v*100).toFixed(2);
    if(f==="n")return +v.toFixed(2);
    if(f==="t")return Math.abs(v)>=0.005||v===0?+v.toFixed(2):+v.toPrecision(2);
    return whole(v)}
  const UNIT={t:"tonnes (net weight)",usd:"US dollars at current prices, free on board (importers' values converted from CIF)",pct:"per cent",share:"per cent"};
  function units(cols){const u=[...new Set(cols.map(c=>UNIT[c[2]]).filter(Boolean))];return u.length?u.join("; "):"None"}

  // ---------- file name ----------
  const part=s=>String(s==null?"":s).toLowerCase().replace(/['’]/g,"").replace(/&/g," and ").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  const fileName=(parts,ext)=>"globalwastetrade_"+parts.map(part).filter(Boolean).join("_")+"."+ext;

  // ---------- notes ----------
  function notes(s){
    const L=[["Title",s.title],["Each row",s.eachRow],["Materials",s.materials],["Reporter type",s.reporter],["Units",s.units||units(s.cols)],
      ["Filters",s.filters],...(s.notes||[]),["Years",s.years],["Rows",String(s.rows.length)],
      ["Source",s.source||"UN Comtrade"],["Cite as",cite()],["This view",(typeof s.link==="function"?s.link():s.link)||(location.href.split("#")[0])]];
    return L.map(([k,v])=>[k,(v==null||v===""?"None":String(v)).replace(/\s+/g," ").trim()])}

  // ---------- CSV ----------
  const cell=v=>{const t=v==null?"":String(v);return /[",\n\r#]/.test(t)||/^\s|\s$/.test(t)?`"${t.replace(/"/g,'""')}"`:t};
  function csv(s,M){
    const out=notes(s).map(([k,v])=>"# "+k+","+cell(v));
    for(const c of s.cols)out.push("# Column: "+code(c)+","+cell(c[1]+(meaningOf(M,c)?". "+meaningOf(M,c):"")));
    out.push("",s.cols.map(c=>cell(code(c))).join(","));
    for(const r of s.rows)out.push(s.cols.map(c=>cell(shown(r[c[0]],c[2]))).join(","));
    return "﻿"+out.join("\r\n")+"\r\n"}

  // ---------- JSON ----------
  const key=l=>part(l).replace(/-/g,"_");
  function json(s,M){
    const n=Object.fromEntries(notes(s).map(([k,v])=>[key(k),v]));
    const cols=s.cols.map(c=>({key:code(c),label:c[1],meaning:meaningOf(M,c)}));
    return JSON.stringify({notes:n,columns:cols,rows:s.rows.map(r=>Object.fromEntries(s.cols.map((c,i)=>{const v=shown(r[c[0]],c[2]);return [cols[i].key,v===""?null:v]})))},null,1)}

  // ---------- Excel (.xlsx, written here: a zip of a few XML parts, no library) ----------
  const x=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"");
  const colName=i=>{let s="";i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26)}return s};
  // styles: 0 plain, 1 bold, 2 #,##0, 3 0.00, 4 0.0, 5 title, 6 bold header with a rule, 7 wrapped text, 8 0.0### for tiny values,
  // 9 header of a number column (right-aligned)
  const STYLES=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="0.0"/><numFmt numFmtId="165" formatCode="0.0###"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF808080"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  const strC=(r,c,v,st)=>`<c r="${colName(c)}${r}" t="inlineStr"${st?` s="${st}"`:""}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const numC=(r,c,v,st)=>`<c r="${colName(c)}${r}"${st?` s="${st}"`:""}><v>${v}</v></c>`;
  function sheet(rows,o={}){
    const cols=o.widths?`<cols>${o.widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join("")}</cols>`:"";
    const pane=o.freeze?`<sheetViews><sheetView workbookViewId="0"><pane ySplit="${o.freeze}" topLeftCell="A${o.freeze+1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`:`<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>${pane}${cols}<sheetData>${rows.join("")}</sheetData>${o.filter?`<autoFilter ref="${o.filter}"/>`:""}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`}
  function xlsxParts(s,M){
    const N=notes(s),C=s.cols,H=3,last=H+s.rows.length;
    // Data sheet: title, units, blank, header, rows
    const D=[`<row r="1">${strC(1,0,s.title,5)}</row>`,`<row r="2">${strC(2,0,"Units: "+(s.units||units(C))+". Notes, sources and what each column means: see the Notes sheet.")}</row>`];
    D.push(`<row r="${H}">${C.map((c,i)=>strC(H,i,c[1],c[2]==="text"?6:9)).join("")}</row>`);
    s.rows.forEach((r,j)=>{const R=H+1+j;D.push(`<row r="${R}">${C.map((c,i)=>{const v=r[c[0]],f=c[2];
      if(v==null||v===""||(typeof v==="number"&&!isFinite(v)))return "";
      if(f==="text"||!num(v))return strC(R,i,v);
      if(f==="year")return numC(R,i,+v);
      if(f==="share")return numC(R,i,+v*100,4);
      if(f==="pct")return numC(R,i,+v,4);
      if(f==="ratio")return numC(R,i,+v,3);
      if(f==="n")return numC(R,i,+v,Math.abs(+v)>=10?2:3);
      return numC(R,i,+v,Math.abs(+v)<0.5&&+v!==0?8:2)}).join("")}</row>`)});
    const W=C.map(c=>Math.min(48,Math.max(10,c[1].length*0.9+2,...s.rows.slice(0,200).map(r=>String(r[c[0]]==null?"":(c[2]==="text"?r[c[0]]:Math.round(+r[c[0]]||0).toLocaleString("en-GB"))).length+2))));
    const data=sheet(D,{freeze:H,widths:W,filter:s.rows.length?`A${H}:${colName(C.length-1)}${last}`:null});
    // Notes sheet: the notes block, then the column guide
    const Nr=[`<row r="1">${strC(1,0,s.title,5)}</row>`];let r=2;
    for(const [k,v] of N){r++;Nr.push(`<row r="${r}">${strC(r,0,k,1)}${strC(r,1,v,7)}</row>`)}
    r+=2;Nr.push(`<row r="${r}">${strC(r,0,"Column",6)}${strC(r,1,"Meaning",6)}</row>`);
    for(const c of C){r++;Nr.push(`<row r="${r}">${strC(r,0,c[1],1)}${strC(r,1,meaningOf(M,c),7)}</row>`)}
    const notesS=sheet(Nr,{widths:[30,110]});
    return {
      "[Content_Types].xml":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
      "_rels/.rels":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
      "docProps/core.xml":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(s.title)}</dc:title><dc:creator>${SITE}</dc:creator></cp:coreProperties>`,
      "xl/workbook.xml":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/><sheet name="Notes" sheetId="2" r:id="rId2"/></sheets>${s.rows.length?`<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Data!$A$${H}:$${colName(C.length-1)}$${last}</definedName></definedNames>`:""}</workbook>`,
      "xl/_rels/workbook.xml.rels":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      "xl/styles.xml":STYLES,
      "xl/worksheets/sheet1.xml":data,
      "xl/worksheets/sheet2.xml":notesS}}
  // A zip with stored (uncompressed) entries.
  const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
  const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0};
  function zip(files){
    const te=new TextEncoder(),parts=[],cen=[];let off=0;
    for(const [name,text] of Object.entries(files)){
      const nb=te.encode(name),db=te.encode(text),crc=crc32(db),h=new DataView(new ArrayBuffer(30));
      h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);h.setUint32(14,crc,true);h.setUint32(18,db.length,true);h.setUint32(22,db.length,true);h.setUint16(26,nb.length,true);
      parts.push(new Uint8Array(h.buffer),nb,db);
      const c=new DataView(new ArrayBuffer(46));
      c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint32(16,crc,true);c.setUint32(20,db.length,true);c.setUint32(24,db.length,true);c.setUint16(28,nb.length,true);c.setUint32(42,off,true);
      cen.push(new Uint8Array(c.buffer),nb);off+=30+nb.length+db.length}
    const size=cen.reduce((a,b)=>a+b.length,0),n=Object.keys(files).length,e=new DataView(new ArrayBuffer(22));
    e.setUint32(0,0x06054b50,true);e.setUint16(8,n,true);e.setUint16(10,n,true);e.setUint32(12,size,true);e.setUint32(16,off,true);
    return new Blob([...parts,...cen,new Uint8Array(e.buffer)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"})}

  // Reporting coverage by country and year, for the Explorer: the ticked streams' files (data/completeness*.csv) added up.
  // o: {files, base (completeness_hs.json: the economies counted each year), noun, materials}; size: {key t|usd|pop, by,
  // name, total by year} adds each economy's size and its percentage of the total, as the chart measures it.
  // A country reported its exports when it filed them for at least one of the streams; the same for its imports.
  function whoRows(texts,base){const M=new Map(),INC={H:"HIC",U:"UMC",M:"LMC",L:"LIC",N:"NS"},E=base.economies,ADD=/_(t|usd)$/,ys=new Set(),head=d3.csvParse(texts[0]).columns.filter(k=>ADD.test(k));
    const row=(y,c)=>{const k=y+" "+c;let o=M.get(k);if(!o){const e=E[c],i=base.years.indexOf(+y);M.set(k,o={year:+y,comtrade_code:c,iso3:e[0],country:e[1],income_group:INC[e[3][i]]||"NS",reported_exports:"no",reported_imports:"no"});for(const h of head)o[h]=0;o.population=0}return o};
    const L=texts.map(t=>d3.csvParse(t));for(const rs of L)for(const r of rs)ys.add(+r.year);
    base.years.forEach((y,i)=>{if(ys.has(y))for(const c of base.universe[i])row(y,String(c))});
    for(const rs of L)for(const r of rs){const o=row(r.year,r.comtrade_code);for(const k of ["reported_exports","reported_imports"])if(r[k]==="yes")o[k]="yes";for(const h of head)o[h]+=+r[h]||0}
    // one economy under two codes (Sudan to 2011) has its people once, with the code listed last
    const hold=new Map();for(const o of M.values())hold.set(o.year+o.iso3,o);
    for(const o of hold.values())o.population=E[o.comtrade_code][4][base.years.indexOf(o.year)];
    return [...M.values()].sort((a,b)=>a.year-b.year||a.country.localeCompare(b.country))}
  async function whoSpec(link,o){const noun=o.noun,texts=await Promise.all(o.files.map(async f=>{const r=await GWTData.fetch(f);if(!r.ok)throw new Error(r.status);return r.text()}));
  const z=o.size,V=(r,...ks)=>ks.reduce((a,k)=>a+(+r[k]||0),0),SZ={t:r=>V(r,"own_reported_exports_t","imputed_exports_t","own_reported_imports_t","imputed_imports_t"),usd:r=>V(r,"own_reported_exports_usd","imputed_exports_usd","own_reported_imports_usd","imputed_imports_usd"),pop:r=>V(r,"population")};
  const zcols=!z?[]:[...(z.key==="pop"?[]:[["size","Exports plus imports ("+(z.key==="t"?"tonnes":"US$")+")",z.key,"exports_plus_imports_"+z.key]]),["size_share",`Percentage of ${z.name} (%)`,"share",`percentage_of_${z.name.replace(/ /g,"_")}`]];
  const rows=whoRows(texts,o.base),INCW={HIC:"High income",UMC:"Upper-middle income",LMC:"Lower-middle income",LIC:"Low income",NS:"Not classified"};
  return {name:[noun,"reporting coverage"+(z?" "+z.by:""),"world",`${rows[0].year}-${rows[rows.length-1].year}`],title:`Reporting coverage${z?" "+z.by:""}: ${noun}, by country and year`,
    eachRow:`One country and year: whether it reported exports and imports of ${o.files.length>1?"at least one of the streams listed under Materials":noun}, and how much it and its partners reported`,
    materials:o.materials,reporter:"Each country's own reports beside its partners' reports for the same trade",filters:"None",years:`${rows[0].year} to ${rows[rows.length-1].year}`,
    source:"UN Comtrade. Population: United Nations, World Population Prospects 2024 (CC BY 3.0 IGO)",link,
    cols:[["year","Year","year"],["comtrade_code","UN Comtrade country code","text","comtrade_code"],["iso3","ISO3 code","text","iso3"],["country","Country","text"],["income_group","Income group","text","income_group"],
      ["reported_exports","Reported its exports","text"],["reported_imports","Reported its imports","text"],["own_reported_exports_t","Exports, own report (tonnes)","t","own_reported_exports_t"],["own_reported_imports_t","Imports, own report (tonnes)","t","own_reported_imports_t"],
      ["partners_report_imports_from_t","Partners' reports of imports from it (tonnes)","t","partners_report_imports_from_t"],["partners_report_exports_to_t","Partners' reports of exports to it (tonnes)","t","partners_report_exports_to_t"],
      ["imputed_exports_t","Exports, imputed (tonnes)","t","imputed_exports_t"],["imputed_imports_t","Imports, imputed (tonnes)","t","imputed_imports_t"],
      ["own_reported_exports_usd","Exports, own report (US$)","usd","own_reported_exports_usd"],["own_reported_imports_usd","Imports, own report (US$)","usd","own_reported_imports_usd"],
      ["imputed_exports_usd","Exports, imputed (US$)","usd","imputed_exports_usd"],["imputed_imports_usd","Imports, imputed (US$)","usd","imputed_imports_usd"],["population","Population","int","population"],...zcols],
    rows:rows.map(r=>({...r,income_group:INCW[r.income_group]||r.income_group,...(z?{size:SZ[z.key](r),size_share:z.total[r.year]?SZ[z.key](r)/z.total[r.year]:""}:{})}))}}
  async function make(s,fmt){
    const M=await loadMeanings();
    const name=fileName(s.name,fmt);
    if(fmt==="json")return [name,json(s,M)];
    if(fmt==="xlsx")return [name,zip(xlsxParts(s,M))];
    return [name,csv(s,M)]}
  return {make,whoSpec,whoRows,fileName,reporter,RT,VIEW,whole,shown,cite,part,code,meanings:loadMeanings,meaning:meaningOf}
})();
