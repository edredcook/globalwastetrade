// Methods page text and sources, from content/methods.json (edited at /admin).
GWTText.load("methods").then(C=>{
  const T=GWTText;
  T.fill(C,document,{ol:"steps",dl:"rules"});
  document.getElementById("method-sources").innerHTML=(C.sources||[]).map(s=>{
    const u=s.link?` Available at: <a href="${T.esc(s.link)}" target="_blank" rel="noopener">${T.esc(s.link)}</a>${s.accessed?` (Accessed: ${T.esc(s.accessed)})`:""}.`:"";
    return `<li${s.anchor?` id="${T.esc(s.anchor)}"`:""}>${T.inline(s.reference)}${u}${s.used_for?`<span class="use">Used for: ${T.inline(s.used_for)}</span>`:""}</li>`;
  }).join("");
  embRows();
  // Old links to the two embedded plastic sections land on the one Embedded materials entry.
  const OLD={"embedded-plastic":"embedded-materials","embedded-method":"embedded-materials"};
  const h=location.hash.slice(1);
  if(OLD[h])history.replaceState(null,"","#"+OLD[h]);
  if(location.hash){const t=document.getElementById(location.hash.slice(1));if(t)t.scrollIntoView()}
});
// Embedded materials, by waste: what each waste contains, from the same settings the Data Explorer uses
// (site/controls.js), so the table and the Explorer always match.
function embRows(){
  const C=window.GWTC,tb=document.getElementById("emb-rows");
  if(!C||!tb)return;
  const esc=GWTText.esc,{MCFG,GORD,HOME,PKEYS,POLY,NP,NPWHY,OWHY}=C;
  const pc=f=>{const x=f*100;return (x>=1?Math.round(x*10)/10:Math.round(x*100)/100)+"%"};
  const NOUN={plastic:"Plastic",paper:"Paper",metals:"Metal",textiles:"Textiles",wood:"Wood"};
  const src=s=>String(s).replace(/^Source:\s*/,"");
  // Tyres and rubber are counted whole in Plastics, so their non-steel part is named for what it is.
  const part=(a,g,k)=>a.n==="plastic"&&k==="tyres"?"Rubber and other tyre materials":a.n==="plastic"&&k==="rubber"?"Rubber":C.partName(a.n,g);
  const cell=(n,codes,A,g,why,k)=>`<tr><td>${esc(n)}<small>${esc(codes)}</small></td>`+
    `<td>${A.map(a=>`<div>${esc(part(a,g,k))} <b>${pc(a.f)}</b></div>`).join("")}</td>`+
    `<td>${why.map(w=>`<p>${esc(w)}</p>`).join("")}</td></tr>`;
  const rows=[];
  // Plastic scrap (HS 3915): paper, metal and other non-plastic by polymer code and period.
  for(const p of PKEYS){const R=NP[p]||NP.pother;
    R.forEach((r,i)=>{const y=r[0],from=i?R[i-1][0]+1:null;
      const per=R.length<2?"":i?`, from ${from}`:`, to ${y}`;
      rows.push(cell(`Plastic scrap: ${POLY[p].s==="other plastics"?"other plastics":POLY[p].s}${per}`,POLY[p].codes,C.scrapAtoms(p,y),"plastic",[NPWHY[p]]))})}
  // Every other waste with a part that a group other than its own can count. The four grades of recovered
  // paper hold the same parts, so they are one row.
  const seen=new Set();
  for(const h of GORD)for(const k in MCFG[h].hs){const s=MCFG[h].hs[k];
    if(!s.core||HOME[k]!==h)continue;
    const A=C.atoms(k,C.defSh);
    if(!A.some(a=>a.g.some(g=>g!==h)))continue;
    const paper=h==="paper";if(paper&&seen.has("paper"))continue;seen.add(h==="paper"?"paper":k);
    const why=[];if(s.src)why.push(src(s.src));
    for(const g of GORD){if(g===h)continue;const kk=(g==="plastic"||g==="metals")&&paper?"paper":k,c=MCFG[g].hs[kk];
      if(c&&!c.core&&c.src)why.push(`${(g==="metals"&&(k==="tyres"||k==="rubber"))?"Steel":NOUN[g]||MCFG[g].n}: ${src(c.src)}`)}
    if(OWHY[k]&&!why.some(w=>w.includes(OWHY[k])))why.push(`All parts: ${OWHY[k]}`);
    rows.push(cell(paper?"Recovered paper":s.n,paper?"HS 4707":s.codes,A,h,why,k))}
  tb.innerHTML=rows.join("");
}
