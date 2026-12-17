// The site footer, the same on every page: share buttons (row added by share.js), cite this page, data, licence, contact, built with, site links.
// Each page holds the footer's HTML; this fills in the citation, its style menu and downloads (one row), and the dataset date (under Data).
// <footer class="gf" data-name="Plastics" data-updated="2026-12-13">: data-name is the page title in the citation (none for Home).
// data-updated is the date the dataset was last built: pipeline/build_versions.py writes the latest "built" date in site/data
// into every page (and manifest.json "updated"), so it moves on with each data refresh. The citation uses the same date.
// A page whose data carry a build date calls GWTFoot.data("YYYY-MM-DD"); the later of the two dates is shown.
// GWTCite.mount(box, {name, updated, url}) adds the same citation tools to any box holding a <p> and a .gf-copy button (About uses it for the whole site).
window.GWTCite=(function(){
  "use strict";
  const SITE="Global Waste Trade Data Observatory",AU={family:"Cook",given:"Ed",init:"E."};
  const M=["January","February","March","April","May","June","July","August","September","October","November","December"];
  const MS=["Jan.","Feb.","Mar.","Apr.","May","June","July","Aug.","Sept.","Oct.","Nov.","Dec."];       // MLA and IEEE
  const MV=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];                   // Vancouver
  const p2=n=>String(n).padStart(2,"0");
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const parts=d=>({y:d.getUTCFullYear(),m:d.getUTCMonth(),d:d.getUTCDate()});
  const dmy=x=>`${x.d} ${M[x.m]} ${x.y}`,mdy=x=>`${M[x.m]} ${x.d}, ${x.y}`;
  const iso=x=>`${x.y}-${p2(x.m+1)}-${p2(x.d)}`;
  function meta(o){
    const up=o.updated?parts(new Date(o.updated+"T00:00:00Z")):null,now=parts(new Date());
    return{name:o.name||"",url:o.url,up,acc:now,year:(up||now).y};
  }
  // Text styles. Each returns HTML (titles in italics where the style asks for them).
  const STYLES={
    harvard:{label:"Harvard",f:c=>`Cook, E. (${c.year}) ${c.name?`'${esc(c.name)}', `:""}<i>${SITE}</i>. Available at: ${c.url} (Accessed: ${dmy(c.acc)}).`},
    apa:{label:"APA 7",f:c=>`Cook, E. (${c.up?`${c.up.y}, ${M[c.up.m]} ${c.up.d}`:c.year}). <i>${esc(c.name||SITE)}</i>.${c.name?` ${SITE}.`:""} Retrieved ${mdy(c.acc)}, from ${c.url}`},
    chicago:{label:"Chicago",f:c=>`Cook, Ed. ${c.name?`“${esc(c.name)}.” ${SITE}.`:`<i>${SITE}</i>.`}${c.up?` Last modified ${mdy(c.up)}.`:""} Accessed ${mdy(c.acc)}. ${c.url}.`},
    mla:{label:"MLA 9",f:c=>`Cook, Ed. ${c.name?`“${esc(c.name)}.” <i>${SITE}</i>`:`<i>${SITE}</i>`}, ${c.up?`${c.up.d} ${MS[c.up.m]} ${c.up.y}`:c.year}, ${c.url.replace(/^https?:\/\//,"")}. Accessed ${c.acc.d} ${MS[c.acc.m]} ${c.acc.y}.`},
    vancouver:{label:"Vancouver",f:c=>`Cook E. ${esc(c.name||SITE)} [Internet]. ${c.name?`${SITE}; `:""}${c.year} [${c.up?`updated ${c.up.y} ${MV[c.up.m]} ${c.up.d}; `:""}cited ${c.acc.y} ${MV[c.acc.m]} ${c.acc.d}]. Available from: ${c.url}`},
    ieee:{label:"IEEE",f:c=>`E. Cook, ${c.name?`“${esc(c.name)},” <i>${SITE}</i>`:`<i>${SITE}</i>`}, ${c.up?`${MS[c.up.m]} ${c.up.d}, ${c.up.y}`:c.year}. [Online]. Available: ${c.url} (accessed ${MS[c.acc.m]} ${c.acc.d}, ${c.acc.y}).`}
  };
  const key=c=>"cook"+c.year+(c.name?c.name.toLowerCase().replace(/[^a-z0-9]+/g,""):"globalwastetrade");
  const slug=c=>c.name?c.name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""):"site";
  const ris=d=>`${d.y}/${p2(d.m+1)}/${p2(d.d)}`;
  // Reference-manager files: RIS (Zotero, Mendeley, EndNote, RefWorks, Papers), BibTeX, EndNote tagged, CSL-JSON.
  const FILES={
    ris:{label:"RIS",ext:"ris",type:"application/x-research-info-systems",f:c=>[
      "TY  - ELEC",`AU  - ${AU.family}, ${AU.given}`,`TI  - ${c.name||SITE}`,c.name?`T2  - ${SITE}`:"",`PY  - ${c.year}`,
      c.up?`DA  - ${ris(c.up)}`:"",`Y2  - ${ris(c.acc)}`,`UR  - ${c.url}`,"LA  - en","N1  - Licence: CC BY 4.0","ER  - ",""].filter(Boolean).join("\r\n")+"\r\n"},
    bib:{label:"BibTeX",ext:"bib",type:"application/x-bibtex",f:c=>{
      const r=[["author",`{${AU.family}, ${AU.given}}`],["title",`{{${c.name||SITE}}}`],c.name?["howpublished",`{${SITE}}`]:null,["year",`{${c.year}}`],
        c.up?["month",["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"][c.up.m]]:null,["url",`{${c.url}}`],["urldate",`{${iso(c.acc)}}`],
        ["note",`{Accessed: ${dmy(c.acc)}. Licence: CC BY 4.0}`]].filter(Boolean);
      return`@misc{${key(c)},\n${r.map(([k,v])=>`  ${k.padEnd(12)} = ${v}`).join(",\n")}\n}\n`}},
    enw:{label:"EndNote",ext:"enw",type:"application/x-endnote-refer",f:c=>[
      "%0 Web Page",`%A ${AU.family}, ${AU.given}`,`%T ${c.name||SITE}`,c.name?`%B ${SITE}`:"",`%D ${c.year}`,
      c.up?`%8 ${dmy(c.up)}`:"",`%[ ${dmy(c.acc)}`,`%U ${c.url}`,"%G English","%Z Licence: CC BY 4.0",""].filter(x=>x!=="").join("\r\n")+"\r\n"},
    csl:{label:"CSL-JSON",ext:"json",type:"application/vnd.citationstyles.csl+json",f:c=>JSON.stringify([Object.assign(
      {id:key(c),type:"webpage",title:c.name||SITE},c.name?{"container-title":SITE}:{},
      {author:[{family:AU.family,given:AU.given}],issued:{"date-parts":[c.up?[c.up.y,c.up.m+1,c.up.d]:[c.year]]},
       accessed:{"date-parts":[[c.acc.y,c.acc.m+1,c.acc.d]]},URL:c.url,language:"en-GB",license:"CC BY 4.0"})],null,2)+"\n"}
  };
  const pick=()=>{try{const s=localStorage.getItem("gwt-cite");return STYLES[s]?s:"harvard"}catch(e){return"harvard"}};
  function save(name,type,text){
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type:type+";charset=utf-8"}));
    a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);
  }
  const all=[];
  function mount(box,o){
    const p=box.querySelector("p"),copy=box.querySelector(".gf-copy"),row=copy.parentNode;
    let st=pick();
    const sel=document.createElement("select");sel.className="gc-sel";sel.setAttribute("aria-label","Citation style");
    sel.innerHTML=Object.entries(STYLES).map(([k,s])=>`<option value="${k}">${s.label}</option>`).join("");
    row.insertBefore(sel,copy);
    const dl=document.createElement("div");dl.className="gc-dl";
    dl.innerHTML=`<span class="gc-lab">Download</span>`+Object.entries(FILES).map(([k,f])=>`<button type="button" data-cite="${k}" title="${f.label} (.${f.ext})">${f.label}</button>`).join("");
    row.appendChild(dl);// beside Copy citation, so the downloads read as the citation's
    const draw=()=>{sel.value=st;p.innerHTML=STYLES[st].f(meta(o))};
    sel.onchange=()=>{try{localStorage.setItem("gwt-cite",sel.value)}catch(e){}all.forEach(w=>w.set(sel.value))};
    dl.onclick=e=>{const b=e.target.closest("button[data-cite]");if(!b)return;const f=FILES[b.dataset.cite],c=meta(o);
      save(`globalwastetrade_citation_${slug(c)}.${f.ext}`,f.type,f.f(c))};
    const label=copy.textContent;
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(p.textContent);copy.textContent="Copied"}
      catch(e){const r=document.createRange();r.selectNodeContents(p);const s=getSelection();s.removeAllRanges();s.addRange(r);copy.textContent="Selected, press Ctrl+C"}
      clearTimeout(copy.t);copy.t=setTimeout(()=>copy.textContent=label,2000)};
    draw();
    all.push({set(v){st=v;draw()}});
    return{update(u){o.updated=u;draw()}};
  }
  return{mount,STYLES,FILES,meta};
})();

window.GWTFoot=(function(){
  "use strict";
  const f=document.querySelector("footer.gf");if(!f)return{data(){}};
  const M=["January","February","March","April","May","June","July","August","September","October","November","December"];
  const fmt=d=>`${d.getUTCDate()} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  const url="https://globalwastetrade.org"+location.pathname.replace(/\/index\.html$/,"/").replace(/^(?!\/)/,"/");
  const upd=f.querySelector(".gf-upd");
  let latest=f.dataset.updated||"";
  const cite=GWTCite.mount(f.querySelector(".gf-cite"),{name:f.dataset.name,updated:latest,url});
  const draw=()=>{upd.innerHTML=latest?`Dataset last updated <time datetime="${latest}">${fmt(new Date(latest+"T00:00:00Z"))}</time>`:""};
  draw();
  const more=f.querySelector(".gf-more>button"),pop=f.querySelector(".gf-pop");
  more.onclick=()=>{pop.hidden=!pop.hidden;more.setAttribute("aria-expanded",String(!pop.hidden))};
  return{data(d){if(/^\d{4}-\d\d-\d\d$/.test(d||"")&&d>latest){latest=d;cite.update(d);draw()}}};
})();
