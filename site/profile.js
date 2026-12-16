// The Explorer's Country profile tab: one country, one material and one year, at the site defaults (resolved by the
// reliability-weighted mean, whole shipments, Hong Kong with mainland China, imputed shown). Its own short bar
// replaces the Explorer's control bar. Numbers come from the same route files as the Time series tab
// (GWTTS.prof in timeseries.js). Exports and imports are never added together.
(function(){
const ROOT=document.getElementById("profile");if(!ROOT)return;
const $=s=>ROOT.querySelector(s);
const {MCFG,GORD,HOME}=GWTC;
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const plain=s=>String(s).replace(/&amp;/g,"&");
// Site rounding rule: whole numbers from 10 up, one decimal place below 10
const r10=n=>Math.abs(n)<9.95?n.toFixed(1):d3.format(",.0f")(n);
const fT=v=>!(v>0)?"0 t":v>=999.5e3?r10(v/1e6)+" Mt":v>=1e3?d3.format(",.0f")(v/1e3)+" kt":d3.format(",.0f")(v)+" t";
const fU=v=>!(v>0)?"US$0":v>=1e9?"US$"+r10(v/1e9)+" bn":v>=1e6?"US$"+r10(v/1e6)+" m":v>=1e3?"US$"+d3.format(",.0f")(v/1e3)+" k":"US$"+d3.format(",.0f")(v);
const fP=f=>(f*100<9.95?(f*100).toFixed(1):d3.format(",.0f")(f*100))+"%";
const fAx=v=>v>=1e6?d3.format("~g")(v/1e6)+" Mt":v>=1e3?d3.format("~g")(v/1e3)+" kt":d3.format("~g")(v)+" t";
const ord=n=>n+(n%100>10&&n%100<14?"th":["th","st","nd","rd"][n%10]||"th");
const PMIN=GWTC.PMIN;
const INC={H:"High income",U:"Upper-middle income",L:"Low income",M:"Lower-middle income"};
const TOPN=10;

// ---------- materials ----------
// Whole shipments: each group's own streams, at their full weight. "plastic" is HS 3915 (plastic scrap).
const own=g=>Object.keys(MCFG[g].hs).filter(k=>MCFG[g].hs[k].core&&HOME[k]===g);
const gKeys=g=>(g==="plastic"?["plastic"]:[]).concat(own(g));
const keysOf=m=>m==="all"?GORD.flatMap(gKeys):m.startsWith("g:")?gKeys(m.slice(2)):[m.slice(2)==="scrap"?"plastic":m.slice(2)];
const grpOf=k=>k==="plastic"?"plastic":HOME[k];
const kName=k=>k==="plastic"?"Plastic scrap":MCFG[HOME[k]].hs[k].n;
const kCol=k=>k==="plastic"?MCFG.plastic.col.scrap:MCFG[HOME[k]].col[k]||"#9aa7ad";
const gName=g=>plain(GWTC.GLAB[g]||MCFG[g].n);
const matName=m=>m==="all"?"All materials":m.startsWith("g:")?gName(m.slice(2)):kName(keysOf(m)[0]);
const matPhrase=m=>(m==="all"?"all materials":m.startsWith("g:")?gName(m.slice(2)).toLowerCase():kName(keysOf(m)[0]).toLowerCase())+" (whole shipments)";
const matOK=m=>m==="all"||m.startsWith("g:")&&GORD.includes(m.slice(2))||m.startsWith("s:")&&(m==="s:scrap"||!!HOME[m.slice(2)]&&own(HOME[m.slice(2)]).includes(m.slice(2)));
function matOptions(){let h=`<option value="all">All materials</option>`;
  for(const g of GORD){const ks=gKeys(g);h+=`<optgroup label="${esc(gName(g))}"><option value="g:${g}">${esc(gName(g))}: all</option>`;
    if(ks.length>1)for(const k of ks)h+=`<option value="s:${k==="plastic"?"scrap":k}">${esc(kName(k))}</option>`;h+=`</optgroup>`}
  return h}

// ---------- state ----------
const q=new URLSearchParams(location.search);
const P={c:q.get("pc")||q.get("c")||"",mat:matOK(q.get("pmat")||"")?q.get("pmat"):"all",y:+q.get("py")||0};
let D=null,R=null,READY=false,LOADN=0,VISIBLE=false;
function syncURL(){const u=new URL(location.href),p=u.searchParams;
  if(P.c)p.set("pc",P.c);else p.delete("pc");if(P.mat!=="all")p.set("pmat",P.mat);else p.delete("pmat");if(P.y)p.set("py",P.y);else p.delete("py");
  history.replaceState(null,"",u)}
const yi=()=>D.years.indexOf(P.y);
const defYear=()=>{const ys=D.years.filter(y=>!D.modelled.includes(y));return ys.length?ys[ys.length-1]:D.years[D.years.length-1]};
const nm=j=>D.nm[j];
const iso=j=>(D.names[j]||[])[0]||"";

// ---------- loading ----------
async function load(){const n=++LOADN;READY=false;
  $("#pfbody").innerHTML=`<div class="pfempty">Loading…</div>`;
  try{await GWTTS.prof.load(keysOf(P.mat))}catch(e){if(n===LOADN)$("#pfbody").innerHTML=`<div class="pfempty">The data could not load. Refresh the page to try again.</div>`;return}
  if(n!==LOADN)return;
  D=GWTTS.prof.D();if(!D.years.includes(P.y))P.y=defYear();
  fillBar();READY=true;draw()}
function fillBar(){
  const cs=D.codes.map((c,j)=>[c,j]).filter(([c,j])=>D.real[j]).sort((a,b)=>nm(a[1]).localeCompare(nm(b[1])));
  if(P.c==="344"&&D.nm[D.idx.get("156")]==="China incl. Hong Kong")P.c="156";
  $("#pfc").innerHTML=`<option value="">Select a country</option>`+cs.map(([c,j])=>`<option value="${c}"${c===P.c?" selected":""}>${esc(nm(j))}</option>`).join("");
  $("#pfy").innerHTML=D.years.slice().reverse().map(y=>`<option value="${y}"${y===P.y?" selected":""}>${y}${D.modelled.includes(y)?" (partly imputed)":""}</option>`).join("");
  $("#pfm").value=P.mat}

// ---------- drawing ----------
function draw(){if(!READY||!VISIBLE)return;syncURL();fullLink();
  if(!P.c||D.idx.get(P.c)==null){R=null;$("#pfbody").innerHTML=`<div class="pfempty">Select a country</div>`;return}
  const i=yi();R=GWTTS.prof.calc(P.c,keysOf(P.mat),i);const j=R.j;
  const inc=INC[(D.incY||[])[i]?D.incY[i][j]:""],reg=(D.regions.wb||[])[j];
  $("#pfbody").innerHTML=`<div class="pfhead"><h3>${esc(nm(j))}</h3><div class="sub">${[inc,reg].filter(Boolean).map(esc).join(" · ")}</div>
      <div class="sub">${esc(matName(P.mat))} (whole shipments) · ${P.y}${D.modelled.includes(P.y)?" (partly imputed)":""} · <span data-def="res">resolved</span> reports</div></div>
    <div class="pfkpis">${kpi("x")}${kpi("m")}</div>
    <div class="pfgrid">
      <div class="pfcard pfwide"><h4 id="pfT-t"></h4><div class="pfchart" id="pfT"></div><div class="pfkey" id="pfT-k"></div><div class="pfsave" data-k="pfT"></div></div>
      <div class="pfcard"><h4 id="pfX-t"></h4><div class="pfchart" id="pfX"></div><div class="pfsave" data-k="pfX"></div></div>
      <div class="pfcard"><h4 id="pfM-t"></h4><div class="pfchart" id="pfM"></div><div class="pfsave" data-k="pfM"></div></div>
      ${keysOf(P.mat).length>1?`<div class="pfcard pfwide"><h4 id="pfS-t"></h4><div class="pfchart" id="pfS"></div><div class="pfkey" id="pfS-k"></div><div class="pfsave" data-k="pfS"></div></div>`:""}
    </div>`;
  ROOT.querySelectorAll(".pfsave").forEach(el=>el.appendChild(GWTShare.bar(el.dataset.k)));
  trend();partners("x");partners("m");if(keysOf(P.mat).length>1)mats()}
function kpi(d){const i=yi(),T=R.T[d],t=T.t[i],u=T.u[i],imp=t>0?T.m[i]/t:0,pp=T.pt[i]>=PMIN?T.pu[i]/T.pt[i]:null;
  const all=R.all[d],tot=d3.sum(all),rk=[];for(let k=0;k<all.length;k++)if(all[k]>0&&D.real[k])rk.push(all[k]);rk.sort((a,b)=>b-a);
  const pos=t>0?rk.findIndex(v=>v<=t)+1:0,X=d==="x",ow=R.own[d],mi=R.mir[d];
  return `<div class="pfkpi ${X?"out":"in"}"><span>${X?"Exports":"Imports"}</span><b>${fT(t)}</b>
    <em>${fU(u)}${pp!=null?" · US$"+d3.format(",.0f")(pp)+"/t":""}${imp>0.0005?" · "+fP(imp)+" imputed":""}</em>
    ${t>0?`<em>${ord(pos)} of ${rk.length} ${X?"exporters":"importers"} · ${fP(tot>0?t/tot:0)} of world ${X?"exports":"imports"}</em>`:""}
    <dl><div><dt>Own report</dt><dd>${ow[2]?fT(ow[0]):"No report"}</dd></div><div><dt>Partners' reports</dt><dd>${fT(mi[0])}</dd></div></dl></div>`}

const W0=el=>Math.max(300,el.clientWidth||600);
// Exports and imports, every year; a part year's point is hollow and the line into it dashed.
function trend(){const el=$("#pfT"),W=W0(el),H=260,m={t:14,r:16,b:30,l:58},ys=D.years,last=ys.length-1,T=R.T;
  const tt=`${esc(nm(R.j))}: exports and imports of ${matPhrase(P.mat)}, ${ys[0]} to ${ys[last]}`;$("#pfT-t").innerHTML=tt;
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${W} ${H}`);
  const x=d3.scaleLinear().domain([ys[0],ys[last]]).range([m.l,W-m.r]);
  const y=d3.scaleLinear().domain([0,(d3.max([...T.x.t,...T.m.t])||1)*1.08]).nice().range([H-m.b,m.t]);
  GWTChart.y(svg,y,W-m.r,{ticks:5,fmt:fAx,at:m.l,gridFrom:m.l});
  const step=W<520?4:2;GWTChart.x(svg,x,H-m.b,{values:ys.filter(v=>(v-ys[0])%step===0),fmt:d3.format("d"),minor:ys,span:[m.l,W-m.r]});
  const md=new Set(D.modelled);
  for(const [d,col] of [["x",css("--out")],["m",css("--in")]]){const pts=ys.map((yy,k)=>[yy,T[d].t[k]]);
    const solid=pts.filter(p=>!md.has(p[0])),line=d3.line().x(p=>x(p[0])).y(p=>y(p[1])).curve(GWTChart.curve);
    svg.append("path").attr("d",line(solid)).attr("fill","none").attr("stroke",col).attr("stroke-width",2.2);
    for(const p of pts)if(md.has(p[0])){const k=ys.indexOf(p[0]);if(k>0)svg.append("path").attr("d",line([pts[k-1],p])).attr("fill","none").attr("stroke",col).attr("stroke-width",2).attr("stroke-dasharray","4 3")}
    GWTChart.dots(svg,solid,x,y,col);
    svg.append("g").selectAll("circle").data(pts.filter(p=>md.has(p[0]))).join("circle").attr("cx",p=>x(p[0])).attr("cy",p=>y(p[1])).attr("r",3.5).attr("fill",css("--panel")).attr("stroke",col).attr("stroke-width",1.8)}
  svg.append("line").attr("x1",x(P.y)).attr("x2",x(P.y)).attr("y1",m.t).attr("y2",H-m.b).attr("stroke",css("--ink")).attr("stroke-opacity",.35).attr("stroke-dasharray","2 3");
  // hover: the year's values
  const tip=document.getElementById("tip");
  svg.append("rect").attr("x",m.l).attr("y",m.t).attr("width",W-m.l-m.r).attr("height",H-m.t-m.b).attr("fill","transparent")
    .on("mousemove",e=>{const [px]=d3.pointer(e),yy=Math.round(x.invert(px)),k=ys.indexOf(yy);if(k<0)return;
      tip.innerHTML=`<b>${yy}</b>${md.has(yy)?" (partly imputed)":""}<br>Exports ${fT(T.x.t[k])} · ${fU(T.x.u[k])}<br>Imports ${fT(T.m.t[k])} · ${fU(T.m.u[k])}`;tip.hidden=false;
      let tx=e.clientX+14,ty=e.clientY+14;if(tx>innerWidth-290)tx=e.clientX-290;tip.style.left=tx+"px";tip.style.top=ty+"px"})
    .on("mouseleave",()=>tip.hidden=true)
    .on("click",e=>{const yy=Math.round(x.invert(d3.pointer(e)[0]));if(D.years.includes(yy)&&yy!==P.y){P.y=yy;$("#pfy").value=yy;draw()}});
  KEYS.pfT=[["Exports",css("--out"),"line"],["Imports",css("--in"),"line"]].concat(D.modelled.length?[["Partly imputed",css("--muted"),"hollow"]]:[]);
  $("#pfT-k").innerHTML=keyHTML(KEYS.pfT)}
// Main partners: the largest ten, then the rest together.
function partners(d){const el=$(d==="x"?"#pfX":"#pfM"),X=d==="x",col=css(X?"--out":"--in");
  const list=[...R.P[d]].filter(([k,v])=>v[0]>0).sort((a,b)=>b[1][0]-a[1][0]),top=list.slice(0,TOPN),rest=list.slice(TOPN);
  const rows=top.map(([k,v])=>({n:nm(k),iso:iso(k),t:v[0],u:v[1],col}));
  if(rest.length)rows.push({n:`${rest.length} others`,iso:"",t:d3.sum(rest,r=>r[1][0]),u:d3.sum(rest,r=>r[1][1]),col:css("--muted"),other:true});
  const tot=d3.sum(rows,r=>r.t);
  $(X?"#pfX-t":"#pfM-t").innerHTML=`${esc(nm(R.j))}: ${X?"exports by importer":"imports by exporter"}, ${P.y}`;
  DATA[X?"pfX":"pfM"]=rows.map(r=>({...r,pct:tot>0?r.t/tot:0}));
  if(!rows.length){el.innerHTML=`<div class="pfempty sm">No ${X?"exports":"imports"} in ${P.y}</div>`;return}
  hbars(el,rows.map(r=>({n:r.n,vals:[[r.t,r.col]],lab:`${fT(r.t)} · ${fP(tot>0?r.t/tot:0)}`})))}
// By material group (all materials) or by stream (one group): exports and imports side by side.
function mats(){const el=$("#pfS"),byG=P.mat==="all",A=new Map();
  for(const k in R.K){const id=byG?grpOf(k):k,o=A.get(id)||{x:0,m:0,xu:0,mu:0};o.x+=R.K[k].x[0];o.m+=R.K[k].m[0];o.xu+=R.K[k].x[1];o.mu+=R.K[k].m[1];A.set(id,o)}
  const rows=[...A].filter(([k,o])=>o.x>0||o.m>0).sort((a,b)=>Math.max(b[1].x,b[1].m)-Math.max(a[1].x,a[1].m))
    .map(([k,o])=>({id:k,n:byG?gName(k):kName(k),sw:byG?GWTC.gcol(k):kCol(k),...o}));
  $("#pfS-t").innerHTML=`${esc(nm(R.j))}: exports and imports by ${byG?"material":"stream"}, ${P.y}`;
  DATA.pfS=rows;
  KEYS.pfS=[["Exports",css("--out"),"bar"],["Imports",css("--in"),"bar"]];$("#pfS-k").innerHTML=keyHTML(KEYS.pfS);
  if(!rows.length){el.innerHTML=`<div class="pfempty sm">No trade in ${P.y}</div>`;return}
  hbars(el,rows.map(r=>({n:r.n,sw:r.sw,vals:[[r.x,css("--out")],[r.m,css("--in")]],labs:[fT(r.x),fT(r.m)]})))}
// Horizontal bars drawn in SVG, so the saved picture is the chart on screen.
function hbars(el,items){const W=W0(el),two=items[0].vals.length>1,rh=two?30:22,m={t:4,l:Math.min(170,W*.36),r:W<420?92:118},H=m.t+items.length*rh+4;
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${W} ${H}`).attr("class","pfbars");
  const mx=d3.max(items,it=>d3.max(it.vals,v=>v[0]))||1,x=d3.scaleLinear().domain([0,mx]).range([0,W-m.l-m.r]);
  const fit=(s,w)=>{if(s.length*6.6<=w)return s;let t=s;while(t.length>3&&t.length*6.6>w)t=t.slice(0,-1);return t.trimEnd()+"…"};
  items.forEach((it,n)=>{const y0=m.t+n*rh,g=svg.append("g");
    let tx=m.l-8;if(it.sw){g.append("rect").attr("x",4).attr("y",y0+rh/2-5).attr("width",10).attr("height",10).attr("rx",2).attr("fill",it.sw)}
    g.append("text").attr("x",tx).attr("y",y0+rh/2+4).attr("text-anchor","end").attr("font-size",12.5).attr("fill",css("--ink")).text(fit(it.n,m.l-(it.sw?24:12))).append("title").text(it.n);
    const bh=two?10:12;it.vals.forEach(([v,c],k)=>{const yy=two?y0+4+k*(bh+2):y0+(rh-bh)/2;
      g.append("rect").attr("x",m.l).attr("y",yy).attr("width",Math.max(v>0?1.5:0,x(v))).attr("height",bh).attr("rx",2).attr("fill",c);
      g.append("text").attr("x",m.l+x(v)+6).attr("y",yy+bh-1.5).attr("font-size",11).attr("font-family","IBM Plex Mono, Menlo, monospace").attr("fill",css("--muted")).text(it.labs?it.labs[k]:it.lab)})});
  svg.append("line").attr("class","gc-axisline").attr("x1",m.l).attr("x2",m.l).attr("y1",0).attr("y2",H)}
const KEYS={},DATA={};
function keyHTML(items){return items.map(([t,c,k])=>`<span><i class="pk-${k}" style="${k==="hollow"?"border-color:"+c:"background:"+c}"></i>${esc(t)}</span>`).join("")}

// ---------- the bar ----------
function fullLink(){const u=new URL("explorer.html",location.href),p=u.searchParams,g=P.mat==="all"?"all":P.mat.startsWith("g:")?P.mat.slice(2):grpOf(keysOf(P.mat)[0]);
  p.set("mat",g);if(P.c)p.set("c",P.c);if(P.y)p.set("year",P.y);$("#pffull").href=u.pathname.split("/").pop()+u.search}
$("#pfm").innerHTML=matOptions();$("#pfm").value=P.mat;
$("#pfc").onchange=e=>{P.c=e.target.value;draw()};
$("#pfy").onchange=e=>{P.y=+e.target.value;draw()};
$("#pfm").onchange=e=>{P.mat=e.target.value;load()};
let rT;addEventListener("resize",()=>{if(!VISIBLE)return;clearTimeout(rT);rT=setTimeout(draw,150)});

// ---------- saving and sharing ----------
const TITLES={pfT:()=>$("#pfT-t").textContent,pfX:()=>$("#pfX-t").textContent,pfM:()=>$("#pfM-t").textContent,pfS:()=>$("#pfS-t").textContent};
const NOTE=()=>`Resolved reports (reliability-weighted mean of the exporter's and importer's reports; where only one side reports, that report). Whole shipments. Hong Kong counted with mainland China.${D.modelled.length?` ${D.modelled.join(", ")} partly imputed: months not yet filed scaled up from the months filed.`:""} Source: UN Comtrade. Global Waste Trade Data Observatory, globalwastetrade.org, CC BY 4.0.`;
function wrap(t,n){const out=[];let l="";for(const w of t.split(" ")){if(l&&(l+" "+w).length>n){out.push(l);l=w}else l=l?l+" "+w:w}if(l)out.push(l);return out}
function standalone(k){const src=$("#"+k+" svg");if(!src)return null;const vb=src.viewBox.baseVal,VW=vb.width,VH=vb.height,W=Math.max(VW+32,560);
  const ns="http://www.w3.org/2000/svg",tl=wrap(TITLES[k](),Math.floor((W-32)/10.5)),top=20+tl.length*25,key=KEYS[k]||[],kh=key.length?24:0,cap=wrap(NOTE(),Math.floor((W-32)/6)),TH=top+VH+kh+16+cap.length*15;
  const out=document.createElementNS(ns,"svg");out.setAttribute("xmlns",ns);out.setAttribute("viewBox",`0 0 ${W} ${TH}`);out.setAttribute("width",W);out.setAttribute("height",TH);
  const el=(tag,at,par)=>{const e=document.createElementNS(ns,tag);for(const a in at)e.setAttribute(a,at[a]);(par||out).appendChild(e);return e};
  const tx=(t,x,y,size,col,w,fam)=>{const e=el("text",{x,y,"font-size":size,fill:col,"font-family":fam||"IBM Plex Sans, Arial, sans-serif"});if(w)e.setAttribute("font-weight",w);e.textContent=t;return e};
  el("rect",{width:W,height:TH,fill:css("--panel")});
  tl.forEach((l,n)=>tx(l,16,30+n*25,20,css("--ink"),700,"Archivo, Arial Narrow, Arial, sans-serif"));
  const clone=src.cloneNode(true),orig=src.querySelectorAll("*"),cl=clone.querySelectorAll("*");
  const props=["fill","stroke","stroke-width","stroke-opacity","fill-opacity","opacity","font-size","font-weight","font-family","stroke-dasharray","text-anchor","shape-rendering","display"];
  orig.forEach((o,n)=>{const cs=getComputedStyle(o),t=cl[n];for(const p of props){const v=cs.getPropertyValue(p);if(v)t.setAttribute(p,v)}t.removeAttribute("class");t.style.cssText=""});
  const inner=el("svg",{x:16,y:top,width:VW,height:VH,viewBox:`0 0 ${VW} ${VH}`,overflow:"visible"});while(clone.firstChild)inner.appendChild(clone.firstChild);
  let lx=16;const ly=top+VH+14;
  for(const [t,c,kind] of key){if(kind==="line")el("line",{x1:lx,x2:lx+14,y1:ly,y2:ly,stroke:c,"stroke-width":2.5});else if(kind==="hollow")el("circle",{cx:lx+6,cy:ly,r:4,fill:css("--panel"),stroke:c,"stroke-width":1.8});else el("rect",{x:lx,y:ly-5,width:10,height:10,rx:2,fill:c});
    tx(t,lx+19,ly+4,12,css("--muted"));lx+=19+t.length*6.8+18}
  cap.forEach((l,n)=>tx(l,16,top+VH+kh+16+n*15,11,css("--muted")));
  return new XMLSerializer().serializeToString(out)}
function svgToPNG(str){return new Promise((res,rej)=>{const img=new Image();img.onload=()=>{const s=2,c=document.createElement("canvas");c.width=img.width*s;c.height=img.height*s;const x=c.getContext("2d");x.scale(s,s);x.drawImage(img,0,0);c.toBlob(b=>b?res(b):rej(new Error("png")),"image/png")};img.onerror=rej;img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(str)})}
function spec(k){const ys=D.years,T=R.T,cname=nm(R.j),T_=["t"],base={materials:`${matName(P.mat)} (whole shipments)`,reporter:GWTDown.reporter(2,"reliability-weighted mean"),
    filters:`${cname} only; Hong Kong trade counted with mainland China`,source:"UN Comtrade. Importers' values converted from CIF to free on board.",link:()=>page.link(k),title:TITLES[k]()};
  if(k==="pfT")return {...base,name:[matName(P.mat),"exports and imports",cname,`${ys[0]}-${ys[ys.length-1]}`,"resolved"],eachRow:"One year",years:`${ys[0]} to ${ys[ys.length-1]}`+(D.modelled.length?`; ${D.modelled.join(", ")} partly imputed from monthly returns, provisional`:""),
    cols:[["year","Year","year"],["exports_t","Exports (tonnes)","t","exports_resolved_t"],["exports_usd","Exports (US$)","usd","exports_resolved_usd"],["exports_imputed_t","Exports, imputed (tonnes)","t","exports_imputed_t"],
      ["imports_t","Imports (tonnes)","t","imports_resolved_t"],["imports_usd","Imports (US$)","usd","imports_resolved_usd"],["imports_imputed_t","Imports, imputed (tonnes)","t","imports_imputed_t"]],
    rows:ys.map((y,n)=>({year:y,exports_t:T.x.t[n],exports_usd:T.x.u[n],exports_imputed_t:T.x.m[n],imports_t:T.m.t[n],imports_usd:T.m.u[n],imports_imputed_t:T.m.m[n]}))};
  if(k==="pfS"){const byG=P.mat==="all";return {...base,name:[matName(P.mat),"by "+(byG?"material":"stream"),cname,String(P.y),"resolved"],eachRow:byG?"One material group":"One stream",years:String(P.y),
    cols:[["n",byG?"Material group":"Stream","text",byG?"material_group":"stream"],["x","Exports (tonnes)","t","exports_resolved_t"],["xu","Exports (US$)","usd","exports_resolved_usd"],["m","Imports (tonnes)","t","imports_resolved_t"],["mu","Imports (US$)","usd","imports_resolved_usd"]],
    rows:DATA.pfS.map(r=>({n:r.n,x:r.x,xu:r.xu,m:r.m,mu:r.mu}))}}
  const X=k==="pfX",who=X?"Importer":"Exporter";
  return {...base,name:[matName(P.mat),X?"exports by importer":"imports by exporter",cname,String(P.y),"resolved"],eachRow:`One ${who.toLowerCase()}; the last row adds up the rest`,years:String(P.y),
    cols:[["n",who,"text",who.toLowerCase()],["iso",who+" ISO3 code","text",who.toLowerCase()+"_iso3"],["t","Net weight (tonnes)","t","net_weight_t"],["u","Value (US$)","usd","value_usd"],["pct","Percentage of "+(X?"exports":"imports")+" (%)","share",(X?"exports":"imports")+"_pct"]],
    rows:DATA[k].map(r=>({n:r.n,iso:r.iso,t:r.t,u:r.u,pct:r.pct}))}}
const slug=s=>String(s).toLowerCase().replace(/&/g,"and").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const page={keys:k=>/^pf[TXMS]$/.test(k),
  title:k=>TITLES[k]?TITLES[k]():"Country profile",
  link:()=>{syncURL();const u=new URL(location.href);u.hash="#country-profile";return u.toString()},
  file:async(k,f)=>{if(!R)throw new Error("nothing");
    if(f==="csv"||f==="json"||f==="xlsx")return GWTDown.make(spec(k),f);
    const s=standalone(k);if(!s)throw new Error("nothing");const b="gwt-"+slug(TITLES[k]());return f==="svg"?[b+".svg",s]:[b+".png",await svgToPNG(s)]}};

window.GWTProfile={page,
  show(c){VISIBLE=true;if(!P.c&&c)P.c=String(c);if(!D)load();else{fillBar();draw()}},
  hide(){VISIBLE=false}};
})();
