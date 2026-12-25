// The Explorer's Country profile tab: one country's exports and imports, its main partners, its materials and the
// trend, under the Explorer's own top bar (materials, year, measure, country and More settings). With no country
// picked it lists the largest exporters and importers, and a tap on one picks it. Numbers come from the route files
// the Time series tab uses (GWTTS.prof in timeseries.js). Exports and imports are never added together.
(function(){
const ROOT=document.getElementById("profile");if(!ROOT)return;
const BODY=ROOT.querySelector("#pfbody"),$=s=>ROOT.querySelector(s);
const {MCFG}=GWTC;
const css=n=>getComputedStyle(BODY).getPropertyValue(n).trim();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const cap1=t=>t.charAt(0).toUpperCase()+t.slice(1);
// Site rounding rule: whole numbers from 10 up, one decimal place below 10
const r10=n=>Math.abs(n)<9.95?n.toFixed(1):d3.format(",.0f")(n);
const fT=v=>!(v>0)?"0 t":v>=999.5e3?r10(v/1e6)+" Mt":v>=1e3?r10(v/1e3)+" kt":d3.format(",.0f")(v)+" t";
const fU=v=>!(v>0)?"US$0":v>=999.5e6?"US$"+r10(v/1e9)+" bn":v>=999.5e3?"US$"+r10(v/1e6)+" m":v>=1e3?"US$"+r10(v/1e3)+" k":"US$"+d3.format(",.0f")(v);
const fPr=p=>p==null?"No price":"US$"+d3.format(",.0f")(p)+" per tonne";
const fPc=f=>(f*100<9.95?(f*100).toFixed(1):d3.format(",.0f")(f*100))+"%";
const ord=n=>n+(n%100>10&&n%100<14?"th":["th","st","nd","rd"][n%10]||"th");
const INC={H:"High income",U:"Upper-middle income",M:"Lower-middle income",L:"Low income"};
const TOPN=10,LISTN=15;

// ---------- state, from the Explorer ----------
let X=null;// the Explorer: state(), sel(), year(), pick(c), goYear(y), link(), years()
let D=null,R=null,LIST=null,VIS=false,SIG="",LOADN=0,TX=null,M="t",PMIN=GWTC.PMIN,BASIS="all",YI=-1;
const nm=j=>D.nm[j],iso=j=>(D.names[j]||[])[0]||"";
// the country or group shown, and the words for its trade
const WHO=()=>R.many?R.name:nm(R.j),OUT=()=>R.many?" to countries outside it":"",IN=()=>R.many?" from countries outside it":"";
const sigOf=x=>JSON.stringify([x.groups,x.content,x.hk,x.v,x.res,x.incf,x.imp,x.pon,x.scrap,x.hon,x.inoff]);
const price=(pt,pu)=>pt>=PMIN&&pt>0?pu/pt:null;
// the chosen measure's value of [t, u, pt, pu]
const val=(t,u,pt,pu)=>M==="usd"?u:M==="ppt"?price(pt,pu):t;
const fV=(t,u,pt,pu)=>M==="usd"?fU(u):M==="ppt"?fPr(price(pt,pu)):fT(t);
const MEASW={t:"quantity",usd:"value",ppt:"price per tonne"};

async function load(){const x=X.state(),sig=sigOf(x),n=++LOADN;M=x.m;PMIN=x.pmin??GWTC.PMIN;BASIS=x.basis;
  if(sig===SIG&&D){GWTTS.prof.load(x);return true}// the same files: only the measure or the like changed
  BODY.innerHTML=`<div class="pfempty">Loading…</div>`;
  try{await GWTTS.prof.load(x)}catch(e){console.error(e);if(n===LOADN)BODY.innerHTML=`<div class="pfempty">The data could not load.</div>`;return false}
  if(n!==LOADN)return false;D=GWTTS.prof.D();SIG=sig;LIST=null;R=null;return true}

let BUSY=null;
async function draw(){if(!VIS||!X)return;const ok=await load();if(!ok||!VIS)return;
  TX=GWTTS.prof.txt();const y=X.year();YI=D.years.indexOf(+y);if(YI<0)YI=D.years.length-1;
  let c=X.sel();if(c==="344"&&D.idx.get("344")==null)c="156";
  const j=c!=null?D.idx.get(String(c)):null,f=X.state().focus;
  // a region or group of countries (+ Group, or a region picked on the map)
  if(j==null&&f&&f.codes&&f.codes.length>1){R=GWTTS.prof.calc(f.codes,YI);if(R){R.name=f.name;R.n=f.codes.filter(k=>D.idx.get(String(k))!=null).length;profile();return}}
  if(j==null){R=null;LIST=GWTTS.prof.calc(null,YI);lists();return}
  R=GWTTS.prof.calc(c,YI);profile()}

// ---------- before a country is picked: the largest exporters and importers ----------
function lists(){const yr=D.years[YI],A=LIST.all;
  const col=d=>{const o=A[d],rows=[];for(let k=0;k<D.nc;k++)if(D.real[k]&&o.t[k]>0)rows.push({k,t:o.t[k],u:o.u[k],pt:o.pt[k],pu:o.pu[k]});
    const key=M==="usd"?"u":"t";rows.sort((a,b)=>b[key]-a[key]);const top=rows.slice(0,LISTN),mx=d3.max(top,r=>r[key])||1,X_=d==="x";
    return `<div class="pfbox"><h3>Largest ${X_?"exporters":"importers"}, ${yr}${D.modelled.includes(yr)?"*":""}</h3><ol class="pflist">${top.map((r,n)=>
      `<li><button type="button" data-c="${D.codes[r.k]}"><span class="pn">${n+1}</span><span class="pl">${esc(nm(r.k))}</span><span class="pb"><i style="width:${(r[key]/mx*100).toFixed(1)}%;background:var(${X_?"--out":"--in"})"></i></span><span class="pv">${fV(r.t,r.u,r.pt,r.pu)}</span></button></li>`).join("")}</ol></div>`};
  BODY.innerHTML=`<div class="pfhd"><h3>Select a country</h3><div class="sub">${esc(cap1(TX.mat))}${esc(TX.route)}, ${esc(TX.v)}</div></div><div class="pfgrid">${col("x")}${col("m")}</div>`}
BODY.addEventListener("click",e=>{const b=e.target.closest("button[data-c]");if(b&&X)X.pick(b.dataset.c)});

// ---------- one country ----------
function profile(){const j=R.j,i=YI,yr=D.years[i],inc=j>=0?INC[(D.incY||[])[i]?D.incY[i][j]:""]:"",reg=j>=0?(D.regions.wb||[])[j]:"";
  const many=Object.keys(R.K).length>1;
  BODY.innerHTML=`<div class="pfhd"><h3>${esc(WHO())}</h3><div class="sub">${R.many?`${R.n} countries`:[inc&&`${inc} (${yr})`,reg].filter(Boolean).map(esc).join(" · ")}</div></div>
    <div class="pfkpis${R.many?" three":""}">${kpi("x")}${kpi("m")}${R.many?kpiIn():""}</div>
    <div class="pfgrid">
      <section class="pfbox wide"><h4 id="pfT-t"></h4><div class="pfchart" id="pfT"></div><div class="pfkey" id="pfT-k"></div><div class="pfsave" data-k="pfT"></div></section>
      <section class="pfbox"><h4 id="pfX-t"></h4><div class="pfchart" id="pfX"></div><div class="pfsave" data-k="pfX"></div></section>
      <section class="pfbox"><h4 id="pfM-t"></h4><div class="pfchart" id="pfM"></div><div class="pfsave" data-k="pfM"></div></section>
      ${many?`<section class="pfbox wide"><h4 id="pfS-t"></h4><div class="pfchart" id="pfS"></div><div class="pfkey" id="pfS-k"></div><div class="pfsave" data-k="pfS"></div></section>`:""}
    </div>`;
  BODY.querySelectorAll(".pfsave").forEach(el=>el.appendChild(GWTShare.bar(el.dataset.k,{formats:["png","svg","csv","xlsx"]})));
  if(window.GWTSaveBG&&GWTSaveBG.add)GWTSaveBG.add(BODY);
  trend();partners("x");partners("m");if(many)mats()}
function kpi(d){const i=YI,T=R.T[d],t=T.t[i],u=T.u[i],pp=price(T.pt[i],T.pu[i]),X_=d==="x",A=R.all[d];
  const key=M==="usd"?"u":"t",me=key==="u"?u:t,rk=[];let tot=0;for(let k=0;k<D.nc;k++){const v=A[key][k];if(v>0){tot+=v;if(D.real[k])rk.push(v)}}rk.sort((a,b)=>b-a);
  const pos=me>0&&!R.many?rk.findIndex(v=>v<=me*(1+1e-9))+1:0,imp=BASIS==="split"&&M!=="ppt"?(key==="u"?T.mu[i]/(u||1):T.m[i]/(t||1)):0;
  const big=M==="usd"?fU(u):M==="ppt"?fPr(pp):fT(t),rest=[M!=="t"&&fT(t),M!=="usd"&&fU(u),M!=="ppt"&&pp!=null&&fPr(pp)].filter(Boolean);
  const ow=R.own[d],mi=R.mir[d],rep=k=>key==="u"?fU(k[1]):fT(k[0]);
  return `<div class="pfkpi ${X_?"out":"in"}"><span class="pk">${X_?"Exports":"Imports"}${R.many?(X_?" to non-members":" from non-members"):""}</span><b>${big}</b>
    ${rest.length?`<em>${rest.join(" · ")}</em>`:""}
    ${me>0?`<em>${pos?`${ord(pos)} of ${rk.length} ${X_?"exporters":"importers"} · `:""}${fPc(tot>0?me/tot:0)} of world ${X_?"exports":"imports"}</em>`:""}
    ${imp>0.0005?`<em>${fPc(imp)} imputed</em>`:""}
    <dl><div><dt>Own report</dt><dd>${ow[2]?rep(ow):"No report"}</dd></div><div><dt>Partners' reports</dt><dd>${rep(mi)}</dd></div></dl></div>`}

// a group's trade between its own members, counted once (each route has an exporter and an importer in the group)
function kpiIn(){const i=YI,T=R.T.i,t=T.t[i],u=T.u[i],pp=price(T.pt[i],T.pu[i]),imp=BASIS==="split"&&M!=="ppt"?(M==="usd"?T.mu[i]/(u||1):T.m[i]/(t||1)):0;
  const big=M==="usd"?fU(u):M==="ppt"?fPr(pp):fT(t),rest=[M!=="t"&&fT(t),M!=="usd"&&fU(u),M!=="ppt"&&pp!=null&&fPr(pp)].filter(Boolean);
  return `<div class="pfkpi mem"><span class="pk">Between members</span><b>${big}</b>${rest.length?`<em>${rest.join(" · ")}</em>`:""}${imp>0.0005?`<em>${fPc(imp)} imputed</em>`:""}</div>`}
const W0=el=>Math.max(280,el.clientWidth||600);
const KEYS={},DATA={};
function keyHTML(items){return items.map(([t,c,k])=>`<span><i class="pk-${k}" style="${k==="hatch"?"":k==="line"?"border-color:"+c:"background:"+c}"></i>${esc(t)}</span>`).join("")}
// the y axis in a unit that suits the largest value, per year (each year's value is a flow)
function yUnit(mx){if(M==="ppt")return [1,"US$ per tonne"];
  if(M==="usd")return mx>=1e9?[1e9,"US$ billion per year"]:mx>=1e6?[1e6,"US$ million per year"]:mx>=1e3?[1e3,"US$ thousand per year"]:[1,"US$ per year"];
  return mx>=1e6?[1e6,"Million tonnes per year"]:mx>=1e3?[1e3,"Thousand tonnes per year"]:[1,"Tonnes per year"]}
const hatch=svg=>svg.append("defs").html(`<pattern id="pfh-${svg.attr("id")}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" style="stroke:var(--muted)" stroke-width=".8" opacity=".5"/></pattern>`)&&`url(#pfh-${svg.attr("id")})`;

// Exports and imports, every year, in the chosen measure. Part years sit on a hatched band; with Show imputed data on,
// the imputed part of each line is hatched under it.
function trend(){const el=$("#pfT"),W=W0(el),narrow=W<520,H=narrow?230:270,m={t:14,r:14,b:30,l:narrow?50:62},ys=D.years,last=ys.length-1,T=R.T;
  const sv=d=>ys.map((_,k)=>val(T[d].t[k],T[d].u[k],T[d].pt[k],T[d].pu[k]));
  const S={x:sv("x"),m:sv("m"),i:R.many?sv("i"):[]},mx=d3.max([...S.x,...S.m,...S.i].filter(v=>v!=null))||1,[dv,ul]=yUnit(mx);
  $("#pfT-t").textContent=`${WHO()}: ${MEASW[M]} of ${TX.mat} ${R.many?"traded with countries outside it and between its members":"exported and imported"}${TX.route}, ${ys[0]} to ${ys[last]}, ${TX.v}${TX.tag}`;
  const svg=d3.select(el).append("svg").attr("class","chart").attr("id","pfTs").attr("viewBox",`0 0 ${W} ${H}`).attr("role","img").attr("aria-label",$("#pfT-t").textContent);
  const x=d3.scaleLinear().domain([ys[0],ys[last]]).range([m.l,W-m.r]);
  const y=d3.scaleLinear().domain([0,mx*1.06]).nice().range([H-m.b,m.t]);
  const md=new Set(D.modelled),hp=hatch(svg),st=x(ys[0]+1)-x(ys[0]);
  if(md.size){const a=d3.min([...md]);svg.append("rect").attr("x",Math.max(m.l,x(a)-st/2)).attr("y",m.t).attr("width",Math.min(W-m.r,x(ys[last])+st/2)-Math.max(m.l,x(a)-st/2)).attr("height",H-m.t-m.b).attr("fill",hp)}
  GWTChart.y(svg,y,W-m.r,{ticks:5,fmt:v=>d3.format(",~r")(+(v/dv).toPrecision(6)),at:m.l,gridFrom:m.l});
  svg.append("text").attr("class","axl").attr("transform",`translate(12,${(m.t+H-m.b)/2}) rotate(-90)`).attr("text-anchor","middle").attr("font-size",11.5).style("fill","var(--muted)").text(ul);
  const step=W<520?4:2;GWTChart.x(svg,x,H-m.b,{values:ys.filter(v=>(v-ys[0])%step===0||v===ys[last]),fmt:v=>v+(md.has(v)?"*":""),minor:ys,span:[m.l,W-m.r]});
  const split=BASIS==="split"&&M!=="ppt";let anyImp=false;
  for(const [d,col] of [["x","var(--out)"],["m","var(--in)"]].concat(R.many?[["i","var(--net)"]]:[])){const s=S[d],line=d3.line().defined(v=>v!=null).x((v,k)=>x(ys[k])).y(v=>y(v)).curve(GWTChart.curve);
    if(split){const im=ys.map((_,k)=>M==="usd"?T[d].mu[k]:T[d].m[k]);if(im.some(v=>v>s[0]*1e-4&&v>0)){anyImp=true;
      svg.append("path").style("fill",col).attr("fill-opacity",.22).attr("d",d3.area().x((v,k)=>x(ys[k])).y0((v,k)=>y(Math.max(0,s[k]-im[k]))).y1(v=>y(v)).curve(GWTChart.curve)(s))}}
    svg.append("path").attr("d",line(s)).attr("fill","none").style("stroke",col).attr("stroke-width",2.2);
    GWTChart.dots(svg,s.map((v,k)=>[ys[k],v]),x,y,col).style("fill",col)}
  if(D.years.includes(D.years[YI]))svg.append("line").attr("x1",x(ys[YI])).attr("x2",x(ys[YI])).attr("y1",m.t).attr("y2",H-m.b).style("stroke","var(--ink)").attr("stroke-opacity",.45).attr("stroke-dasharray","2 3");
  const tip=document.getElementById("tip");
  svg.append("rect").attr("x",m.l).attr("y",m.t).attr("width",W-m.l-m.r).attr("height",H-m.t-m.b).attr("fill","transparent").style("cursor","pointer")
    .on("mousemove",e=>{if(!tip)return;const yy=Math.round(x.invert(d3.pointer(e)[0])),k=ys.indexOf(yy);if(k<0)return;
      tip.innerHTML=`<b>${yy}${md.has(yy)?" (partly imputed)":""}</b> · ${esc(TX.v)}<br><span style="color:${"var(--out)"}">■</span> Exports: ${fV(T.x.t[k],T.x.u[k],T.x.pt[k],T.x.pu[k])}<br><span style="color:${"var(--in)"}">■</span> Imports: ${fV(T.m.t[k],T.m.u[k],T.m.pt[k],T.m.pu[k])}${R.many?`<br><span style="color:var(--net)">■</span> Between members: ${fV(T.i.t[k],T.i.u[k],T.i.pt[k],T.i.pu[k])}`:""}`;tip.hidden=false;
      let tx=e.clientX+14;if(tx>innerWidth-290)tx=e.clientX-290;tip.style.left=tx+"px";tip.style.top=(e.clientY+14)+"px"})
    .on("mouseleave",()=>{if(tip)tip.hidden=true})
    .on("click",e=>{const yy=Math.round(x.invert(d3.pointer(e)[0]));if(ys.includes(yy)&&yy!==ys[YI])X.goYear(yy)});
  KEYS.pfT=[[R.many?"Exports to non-members":"Exports","var(--out)","line"],[R.many?"Imports from non-members":"Imports","var(--in)","line"]].concat(R.many?[["Between members","var(--net)","line"]]:[],anyImp?[["Imputed","var(--muted)","area"]]:[],md.size?[[`Partly imputed year (${[...md].join(", ")}*)`,"","hatch"]]:[]);
  $("#pfT-k").innerHTML=keyHTML(KEYS.pfT)}
// Main partners in the year: the largest ten by quantity (by value when the measure is US$), then the rest together.
function partners(d){const el=$(d==="x"?"#pfX":"#pfM"),X_=d==="x",col=css(X_?"--out":"--in"),yr=D.years[YI];
  const key=M==="usd"?1:0,list=[...R.P[d]].filter(([k,v])=>v[0]>0||v[1]>0).sort((a,b)=>b[1][key]-a[1][key]),top=list.slice(0,TOPN),rest=list.slice(TOPN);
  const sum=(a,n)=>d3.sum(a,r=>r[1][n]),rows=top.map(([k,v])=>({c:D.codes[k],n:nm(k),iso:iso(k),t:v[0],u:v[1],pt:v[2],pu:v[3],mt:v[4]}));
  if(rest.length)rows.push({c:null,n:`${rest.length} other${rest.length>1?"s":""}`,iso:"",t:sum(rest,0),u:sum(rest,1),pt:sum(rest,2),pu:sum(rest,3),mt:sum(rest,4),other:true});
  const tot=d3.sum(rows,r=>key?r.u:r.t);
  $(X_?"#pfX-t":"#pfM-t").textContent=`${WHO()}: ${MEASW[M]} of ${TX.mat} ${X_?"exported"+OUT():"imported"+IN()}${TX.route}, by ${X_?"importer":"exporter"}, ${yr}${D.modelled.includes(yr)?"*":""}, ${TX.v}${TX.tag}`;
  DATA[X_?"pfX":"pfM"]=rows.map(r=>({...r,pct:tot>0?(key?r.u:r.t)/tot:0,p:price(r.pt,r.pu)}));
  if(!rows.length){el.innerHTML=`<div class="pfempty sm">No ${X_?"exports":"imports"} in ${yr}</div>`;return}
  const ppt=M==="ppt";
  hbars(el,X_?"pfXs":"pfMs",rows.map(r=>{const v=ppt?price(r.pt,r.pu):key?r.u:r.t;
    return {n:r.n,c:r.c,vals:[[v||0,r.other?"var(--muted)":col,ppt&&v==null]],lab:ppt?(v==null?"Under "+d3.format(",")(PMIN)+" t":fPr(v)):`${key?fU(r.u):fT(r.t)} · ${fPc(tot>0?(key?r.u:r.t)/tot:0)}`}}))}
// By material group, or by stream within one group: exports and imports side by side.
function mats(){const el=$("#pfS"),G=GWTTS.prof,ids=Object.keys(R.K),byG=new Set(ids.map(G.grp)).size>1,A=new Map();
  for(const k of ids){const id=byG?G.grp(k):k,o=A.get(id)||{x:0,m:0,i:0,xu:0,mu:0,iu:0};o.x+=R.K[k].x[0];o.m+=R.K[k].m[0];o.i+=R.K[k].i[0];o.xu+=R.K[k].x[1];o.mu+=R.K[k].m[1];o.iu+=R.K[k].i[1];A.set(id,o)}
  const key=M==="usd"?["xu","mu","iu"]:["x","m","i"];if(!R.many)key.pop();
  const rows=[...A].filter(([k,o])=>key.some(q=>o[q]>0)).sort((a,b)=>Math.max(...key.map(q=>b[1][q]))-Math.max(...key.map(q=>a[1][q])))
    .map(([k,o])=>({id:k,n:byG?(GWTC.GLAB[k]||MCFG[k].n).replace(/&amp;/g,"&"):G.name(k),sw:byG?GWTC.gcol(k):G.col(k),...o}));
  const yr=D.years[YI],ppt=M==="ppt";
  $("#pfS-t").textContent=`${WHO()}: ${ppt?"quantity":MEASW[M]} of ${TX.mat} ${R.many?"traded with countries outside it and between its members":"exported and imported"}${TX.route}, by ${byG?"material":"stream"}, ${yr}${D.modelled.includes(yr)?"*":""}, ${TX.v}${TX.tag}`;
  DATA.pfS={rows,byG};
  KEYS.pfS=[[R.many?"Exports to non-members":"Exports","var(--out)","bar"],[R.many?"Imports from non-members":"Imports","var(--in)","bar"]].concat(R.many?[["Between members","var(--net)","bar"]]:[]);$("#pfS-k").innerHTML=keyHTML(KEYS.pfS);
  if(!rows.length){el.innerHTML=`<div class="pfempty sm">No trade in ${yr}</div>`;return}
  const f=M==="usd"?fU:fT;
  hbars(el,"pfSs",rows.map(r=>({n:r.n,sw:r.sw,vals:key.map((q,n)=>[r[q],["var(--out)","var(--in)","var(--net)"][n]]),labs:key.map(q=>f(r[q]))})))}
// Horizontal bars drawn in SVG, so the saved picture is the chart on screen. A partner's name opens its profile.
function hbars(el,id,items){const W=W0(el),nv=items[0].vals.length,two=nv>1,rh=two?8+nv*13:24,m={t:4,l:Math.min(180,W*.38),r:W<420?110:140},H=m.t+items.length*rh+4;
  const svg=d3.select(el).append("svg").attr("class","chart pfbars").attr("id",id).attr("viewBox",`0 0 ${W} ${H}`).attr("role","img").attr("aria-label",el.previousElementSibling?el.previousElementSibling.textContent:"");
  const mx=d3.max(items,it=>d3.max(it.vals,v=>v[0]))||1,x=d3.scaleLinear().domain([0,mx]).range([0,W-m.l-m.r]);
  const fit=(s,w)=>{if(s.length*6.9<=w)return s;let t=s;while(t.length>3&&t.length*6.9>w)t=t.slice(0,-1);return t.trimEnd()+"…"};
  items.forEach((it,n)=>{const y0=m.t+n*rh,g=svg.append("g");
    if(it.sw)g.append("rect").attr("x",2).attr("y",y0+rh/2-5).attr("width",10).attr("height",10).attr("rx",2).style("fill",it.sw);
    const lab=g.append("text").attr("x",m.l-8).attr("y",y0+rh/2+4).attr("text-anchor","end").attr("font-size",12.5).style("fill","var(--ink)").text(fit(it.n,m.l-(it.sw?24:12)));
    lab.append("title").text(it.n);
    if(it.c&&X){lab.attr("class","pfgo").attr("tabindex",0).attr("role","link").on("click",()=>X.pick(it.c)).on("keydown",e=>{if(e.key==="Enter")X.pick(it.c)})}
    const bh=two?11:13;it.vals.forEach(([v,c,faint],k)=>{const yy=two?y0+4+k*(bh+2):y0+(rh-bh)/2;
      g.append("rect").attr("x",m.l).attr("y",yy).attr("width",Math.max(v>0?1.5:0,x(v))).attr("height",bh).attr("rx",2).style("fill",c).attr("fill-opacity",faint?.35:null);
      g.append("text").attr("x",m.l+x(v)+6).attr("y",yy+bh-2).attr("font-size",11.5).style("fill","var(--muted)").text(it.labs?it.labs[k]:it.lab)})});
  svg.append("line").attr("class","gc-axisline").attr("x1",m.l).attr("x2",m.l).attr("y1",0).attr("y2",H).style("stroke","var(--line2)")}

let rT;addEventListener("resize",()=>{if(!VIS)return;clearTimeout(rT);rT=setTimeout(()=>{if(R)profile();else if(LIST)lists()},150)});

// ---------- saving and sharing ----------
const TITLE=k=>{const t=$("#"+k+"-t");return t?t.textContent:"Country profile"};
const NOTE=k=>[TX.desc+".",TX.v==="resolved reports"?`Resolved reports (${TX.rm}).`:`${cap1(TX.v)}, ${TX.imp?"with gaps imputed":"as reported"}.`,
  M==="ppt"?GWTC.pminNote(PMIN)+".":"",(k==="pfT"?D.modelled.length:D.modelled.includes(D.years[YI]))?`${(k==="pfT"?D.modelled:[D.years[YI]]).join(", ")}*: partly imputed (months not yet filed scaled up from the months filed).`:"","Source: UN Comtrade."].filter(Boolean).join(" ");
function wrap(t,n){const out=[];let l="";for(const w of t.split(" ")){if(l&&(l+" "+w).length>n){out.push(l);l=w}else l=l?l+" "+w:w}if(l)out.push(l);return out}
function standalone(k){const src=$("#"+k+" svg");if(!src)return null;const vb=src.viewBox.baseVal,VW=vb.width,VH=vb.height,W=Math.max(VW+32,560);
  const ns="http://www.w3.org/2000/svg",tl=wrap(TITLE(k),Math.floor((W-32)/10)),top=22+tl.length*25,key=KEYS[k]||[],cd=GWTShare.wm()?22:0,kh=key.length?24:0,cap=wrap(NOTE(k),Math.floor((W-32)/6)),TH=top+VH+cd+kh+18+cap.length*15;
  const out=document.createElementNS(ns,"svg");out.setAttribute("xmlns",ns);out.setAttribute("viewBox",`0 0 ${W} ${TH}`);out.setAttribute("width",W);out.setAttribute("height",TH);
  const el=(tag,at,par)=>{const e=document.createElementNS(ns,tag);for(const a in at)e.setAttribute(a,at[a]);(par||out).appendChild(e);return e};
  const tx=(t,x,y,size,col,w)=>{const e=el("text",{x,y,"font-size":size,fill:col,"font-family":"IBM Plex Sans, Arial, sans-serif"});if(w)e.setAttribute("font-weight",w);e.textContent=t;return e};
  el("rect",{width:W,height:TH,fill:GWTSaveBG.get()==="clear"?"none":css("--panel")});
  tl.forEach((l,n)=>tx(l,16,30+n*25,20,css("--ink"),600));
  const clone=src.cloneNode(true),orig=src.querySelectorAll("*"),cl=clone.querySelectorAll("*");
  const props=["fill","stroke","stroke-width","stroke-opacity","fill-opacity","opacity","font-size","font-weight","font-family","stroke-dasharray","text-anchor","shape-rendering","display"];
  orig.forEach((o,n)=>{const cs=getComputedStyle(o),t=cl[n];for(const p of props){const v=cs.getPropertyValue(p);if(v)t.setAttribute(p,v)}t.removeAttribute("class");t.style.cssText=""});
  const inner=el("svg",{x:16,y:top,width:VW,height:VH,viewBox:`0 0 ${VW} ${VH}`,overflow:"visible"});while(clone.firstChild)inner.appendChild(clone.firstChild);
  const cr=el("g",{});cr.innerHTML=GWTShare.creditSVG(16+VW-4,top+VH+2,{ink:css("--muted")});
  let lx=16;const ly=top+VH+cd+14;
  for(let [t,c,kind] of key){if(/^var\(/.test(c))c=css(c.slice(4,-1));if(kind==="line")el("line",{x1:lx,x2:lx+14,y1:ly,y2:ly,stroke:c,"stroke-width":2.5});
    else if(kind==="hatch"){const pid="kh"+lx,pt=el("pattern",{id:pid,width:5,height:5,patternUnits:"userSpaceOnUse",patternTransform:"rotate(45)"},el("defs",{}));el("line",{x1:0,y1:0,x2:0,y2:5,stroke:css("--muted"),"stroke-width":1},pt);el("rect",{x:lx,y:ly-5,width:12,height:10,fill:`url(#${pid})`,stroke:css("--border")})}
    else el("rect",{x:lx,y:ly-5,width:10,height:10,rx:2,fill:c,"fill-opacity":kind==="area"?.35:1});
    tx(t,lx+19,ly+4,12,css("--muted"));lx+=19+t.length*6.6+18}
  cap.forEach((l,n)=>tx(l,16,top+VH+cd+kh+18+n*15,11,css("--muted")));
  return GWTShare.svgMeta(new XMLSerializer().serializeToString(out))}
function spec(k){const ys=D.years,T=R.T,cname=WHO(),yr=String(D.years[YI]),V=TX.v,rv=V==="resolved reports"?2:V==="exporters' reports"?0:1;
  const base={materials:TX.desc+".",reporter:GWTDown.reporter(rv,TX.rm),filters:`${R.many?`${cname} (${R.n} countries): exports and imports are trade with countries outside it; trade between members is a separate column`:cname+" only"}${TX.route?";"+TX.route.replace(/^ from/," only trade from"):""}`,
    source:"UN Comtrade. Importers' values converted from CIF to free on board.",link:()=>page.link(k),title:TITLE(k),
    units:M==="ppt"?`US dollars per tonne: value divided by net weight, on routes that report both. ${GWTC.pminNote(PMIN)}`:undefined};
  const RT=GWTDown.VIEW[rv];
  if(k==="pfT")return {...base,name:[TX.short,"exports and imports",cname,`${ys[0]}-${ys[ys.length-1]}`,RT],eachRow:"One year",years:`${ys[0]} to ${ys[ys.length-1]}`+(D.modelled.length?`; ${D.modelled.join(", ")} partly imputed from monthly returns, provisional`:""),
    cols:[["year","Year","year"],["exports_t","Exports (tonnes)","t","exports_t"],["exports_usd","Exports (US$)","usd","exports_usd"],["exports_usd_per_t","Exports (US$ per tonne)","usd","exports_usd_per_t"],["exports_imputed_t","Exports, of which imputed (tonnes)","t","exports_imputed_t"],
      ["imports_t","Imports (tonnes)","t","imports_t"],["imports_usd","Imports (US$)","usd","imports_usd"],["imports_usd_per_t","Imports (US$ per tonne)","usd","imports_usd_per_t"],["imports_imputed_t","Imports, of which imputed (tonnes)","t","imports_imputed_t"]].concat(R.many?[["members_t","Between members (tonnes)","t","between_members_t"],["members_usd","Between members (US$)","usd","between_members_usd"],["members_imputed_t","Between members, of which imputed (tonnes)","t","between_members_imputed_t"]]:[]),
    rows:ys.map((y,n)=>({year:y,exports_t:T.x.t[n],exports_usd:T.x.u[n],exports_usd_per_t:price(T.x.pt[n],T.x.pu[n])??"",exports_imputed_t:T.x.m[n],imports_t:T.m.t[n],imports_usd:T.m.u[n],imports_usd_per_t:price(T.m.pt[n],T.m.pu[n])??"",imports_imputed_t:T.m.m[n],members_t:T.i.t[n],members_usd:T.i.u[n],members_imputed_t:T.i.m[n]}))};
  if(k==="pfS"){const byG=DATA.pfS.byG;return {...base,name:[TX.short,"by "+(byG?"material":"stream"),cname,yr,RT],eachRow:byG?"One material group":"One stream",years:yr,
    cols:[["n",byG?"Material group":"Stream","text",byG?"material_group":"stream"],["x","Exports (tonnes)","t","exports_t"],["xu","Exports (US$)","usd","exports_usd"],["m","Imports (tonnes)","t","imports_t"],["mu","Imports (US$)","usd","imports_usd"]].concat(R.many?[["i","Between members (tonnes)","t","between_members_t"],["iu","Between members (US$)","usd","between_members_usd"]]:[]),
    rows:DATA.pfS.rows.map(r=>({n:r.n,x:r.x,xu:r.xu,m:r.m,mu:r.mu,i:r.i,iu:r.iu}))}}
  const X_=k==="pfX",who=X_?"Importer":"Exporter";
  return {...base,name:[TX.short,X_?"exports by importer":"imports by exporter",cname,yr,RT],eachRow:`One ${who.toLowerCase()}; the last row adds up the rest`,years:yr,
    cols:[["n",who,"text",who.toLowerCase()],["iso",who+" ISO3 code","text",who.toLowerCase()+"_iso3"],["t","Net weight (tonnes)","t","net_weight_t"],["u","Value (US$)","usd","value_usd"],["p","Price (US$ per tonne)","usd","usd_per_t"],["mt","Of which imputed (tonnes)","t","imputed_t"],["pct","Percentage of "+(X_?"exports":"imports")+" (%)","share",(X_?"exports":"imports")+"_pct"]],
    rows:DATA[k].map(r=>({n:r.n,iso:r.iso,t:r.t,u:r.u,p:r.p??"",mt:r.mt,pct:r.pct}))}}
const slug=s=>String(s).toLowerCase().replace(/&/g,"and").replace(/[^a-z0-9]+/g,"-").slice(0,60).replace(/^-|-$/g,"");
const page={keys:k=>/^pf[TXMS]$/.test(k),title:TITLE,
  link:()=>X?X.link():location.href,
  file:async(k,f)=>{if(!R)throw new Error("nothing");
    if(f==="csv"||f==="json"||f==="xlsx")return GWTDown.make(spec(k),f);
    const s=GWTSaveBG.run(()=>standalone(k));if(!s)throw new Error("nothing");const b="gwt-"+slug(TITLE(k));return f==="svg"?[b+".svg",s]:[b+".png",await GWTShare.svgToPNG(s,2)]}};

window.GWTProfile={page,
  init(x){X=x},
  // the tab opens (and draws), closes, or the Explorer's choices change while it is open
  show(){VIS=true;BUSY=draw();return BUSY},
  hide(){VIS=false},
  update(){if(VIS)BUSY=draw();return BUSY}};
})();
