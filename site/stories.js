// Home, Plastics, Tyres, E-waste, Textiles and Slag and ash pages: text, sources and charts. Data: data/stories_<page>.json (pipeline/build_stories.py).

// ---------------- sources: content/sources.json, edited at /admin ----------------
const REFS={};
let TXT={}; // this page's content file
const ref=k=>REFS[k]||{t:`Missing source "${k}": add it under Sources at /admin.`,u:""};

// ---------------- text: content/<page>.json, edited at /admin ([[source|note]] or "(Author, year)" marks a citation) ----------------

// citation rendering: numbers in order of first use on each page
const CITES={home:[],plastics:[],tyres:[],ewaste:[],textiles:[],slag:[]};
let HARVARD=null; // "(Baldé et al., 2022)" to [[balde2022]], set up once the sources have loaded
const wrapDef=s=>window.GWTDef?GWTDef.wrap(s):s; // each 'resolved' gets its pop-out (glossary.js)
function cited(page,txt){
  if(HARVARD)txt=HARVARD(txt);
  txt=txt.replace(/((?:\[\[[^\]]+\]\])+)([,;:])/g,"$2$1");
  return txt.replace(/((?:\[\[[^\]]+\]\])+)/g,run=>'<span class="cites">'+citeRun(page,run)+'</span>');
}
function citeRun(page,txt){
  return txt.replace(/\[\[(\w+)(?:\|([^\]]+))?\]\]/g,(m,k,note)=>{
    let n=CITES[page].indexOf(k); if(n<0){CITES[page].push(k);n=CITES[page].length-1}
    return `<a href="#${page}-ref-${k}" role="button" class="cite" data-page="${page}" data-ref="${k}"${note?` data-note="${note.replace(/"/g,"&quot;")}"`:""} aria-label="Source ${n+1}">${n+1}</a>`;
  }).replace(/<\/a><a /g,"</a>,<a ");
}
function renderText(C){
  const page=document.body.dataset.page;
  document.querySelectorAll("[data-t]").forEach(el=>{const v=GWTText.pick(C,el.dataset.t);if(v!=null)el.textContent=v});
  document.querySelectorAll("[data-text]").forEach(el=>{
    el.innerHTML=GWTText.paras(GWTText.pick(C,el.dataset.text)).map(p=>"<p>"+wrapDef(cited(page,GWTText.inline(p)))+"</p>").join("");
  });
}
const TEXT_READY=Promise.all([GWTText.load(document.body.dataset.page),GWTText.load("sources")]).then(([C,S])=>{
  (S.sources||[]).forEach(r=>{if(r.key)REFS[r.key]={t:r.reference||"",u:r.link||""}});
  HARVARD=GWTText.harvard(S.sources);
  TXT=C; renderText(C);
});
function openRef(){const t=location.hash&&document.getElementById(location.hash.slice(1));const d=t&&t.closest("details");if(d){d.open=true;t.scrollIntoView()}}
addEventListener("hashchange",openRef);
function refList(page,host){
  document.querySelector(host+" ol").innerHTML=CITES[page].map(k=>`<li id="${page}-ref-${k}">${ref(k).t}${ref(k).u?` Available at: <a href="${ref(k).u}" target="_blank" rel="noopener">${ref(k).u}</a>`:""}</li>`).join("");
  openRef();
}
const pop=document.getElementById("pop");
document.addEventListener("click",e=>{
  const h=e.target.closest(".hs");
  if(h){pop.innerHTML=`<div>${h.dataset.tip}</div>`;pop.hidden=false;const rc=h.getBoundingClientRect(),w=pop.offsetWidth;pop.style.left=Math.max(12,Math.min(scrollX+rc.left-20,scrollX+document.documentElement.clientWidth-w-12))+"px";pop.style.top=(scrollY+rc.bottom+8)+"px";return}
  const b=e.target.closest(".cite");
  if(!b){ if(!e.target.closest("#pop")) pop.hidden=true; return; }
  e.preventDefault();
  const r=ref(b.dataset.ref), n=CITES[b.dataset.page].indexOf(b.dataset.ref)+1;
  pop.innerHTML=`<div class="n">${n}</div><div>${r.t}</div>${b.dataset.note?`<div class="note">${wrapDef(b.dataset.note)}</div>`:""}${r.u?`<a href="${r.u}" target="_blank" rel="noopener">Open the source</a>`:""}`;
  pop.hidden=false;
  const rc=b.getBoundingClientRect(), w=pop.offsetWidth;
  pop.style.left=Math.max(12,Math.min(scrollX+rc.left-20,scrollX+document.documentElement.clientWidth-w-12))+"px";
  pop.style.top=(scrollY+rc.bottom+8)+"px";
});
addEventListener("keydown",e=>{if(e.key==="Escape")pop.hidden=true;if((e.key==="Enter"||e.key===" ")&&e.target.classList&&e.target.classList.contains("hs")){e.preventDefault();e.target.click()}});
document.addEventListener("mouseover",e=>{const h=e.target.closest&&e.target.closest(".hs");if(h&&pop.hidden){h.click();pop.dataset.tip="1"}});
document.addEventListener("mouseout",e=>{const h=e.target.closest&&e.target.closest(".hs");if(h&&pop.dataset.tip){pop.hidden=true;delete pop.dataset.tip}});

// ---------------- state and routing ----------------
const plDark=true;
const DIM={get row(){return plDark?.76:.28},get seg(){return plDark?.6:.2}};
const cssEl=()=>plDark&&document.querySelector(`#p-${cur} .card,#p-${cur} .ty-card`)||document.documentElement;
const css=n=>getComputedStyle(cssEl()).getPropertyValue(n).trim();
const fmtMt=t=>(t/1e6).toFixed(t>=1e8?0:1);
const fmtBn=u=>(u/1e9).toFixed(u>=1e10?0:1);
const VIEW={"0":"exporters' reports","1":"importers' reports","2":"resolved reports"};
const S={hv:"2",ht:"all",hpk:"all",hps:"dest",pv:"2",pt:"all",pk:"all",pm:"t",ry:2023,ey:"2023",xy:"2023",sy:"2023"};
let D,W,G=null,drawn={};
const ROWS={}; // CSV rows for each chart, by its svg id
let cur=document.body.dataset.page;
function show(){
  const p=cur;
  document.querySelectorAll("main.page").forEach(m=>m.classList.toggle("dk",plDark));
  pop.hidden=true;
  if(D){ p==="home"?drawHome():p==="tyres"?drawTyres():p==="ewaste"?drawEwaste():p==="textiles"?drawTextiles():p==="slag"?drawSlag():drawPlastics(); }
  if(p!=="plastics") stopPlay();
}
document.querySelectorAll(".seg[data-k]").forEach(seg=>seg.addEventListener("click",e=>{
  const b=e.target.closest("button"); if(!b) return; const k=seg.dataset.k;
  S[k]=b.dataset.v;
  document.querySelectorAll(`.seg[data-k="${k}"] button`).forEach(x=>x.setAttribute("aria-pressed",x.dataset.v===S[k]));
  drawn={}; show();
}));
let rz; addEventListener("resize",()=>{clearTimeout(rz);rz=setTimeout(()=>{drawn={};show()},150)});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>{drawn={};show()});

// ---------------- chart helpers ----------------
function frame(sel,h,m){
  const svg=d3.select(sel); const w=svg.node().getBoundingClientRect().width||600;
  svg.attr("viewBox",`0 0 ${w} ${h}`).attr("height",h).selectAll("*").remove();
  return {svg,w,h,m,iw:w-m.l-m.r,ih:h-m.t-m.b,g:svg.append("g").attr("transform",`translate(${m.l},${m.t})`)};
}
// Axes: a solid axis line on the left and along the bottom, light grid lines across the plot, tick marks under each year
function xAxis(f,x,every,Y){
  Y=Y||D.years; const end=Y[Y.length-1];
  const yrs=Y.filter(y=>((y-2008)%every===0&&y<=end-every)||y===end);
  const ax=f.g.append("g").attr("class","ax ax-x").attr("transform",`translate(0,${f.ih})`)
    .call(d3.axisBottom(x).tickValues(yrs).tickFormat(y=>y).tickSize(6).tickSizeOuter(0).tickPadding(6));
  ax.selectAll(".tick").filter(d=>d===end&&end>=2025).select("text").append("tspan").attr("x",0).attr("dy","1.25em").attr("font-size",13.5).text(end===2026?"(modelled)":"(partly modelled)");
}
function yAxis(f,y,n,fmt,title){
  f.g.insert("g",":first-child").attr("class","ax ay").call(d3.axisLeft(y).ticks(n).tickFormat(fmt).tickSize(-f.iw).tickPadding(9)).call(g=>g.select(".domain").remove());
  axLine(f,0,0,0,f.ih);
  if(title) f.g.append("text").attr("class","ytitle").attr("transform",`translate(${-f.m.l+13},${f.ih/2}) rotate(-90)`).attr("text-anchor","middle").text(title);
}
// an axis line drawn above the marks, so bars and areas never cover it
function axLine(f,x1,y1,x2,y2){f.g.append("line").attr("class","axl").attr("x1",x1).attr("y1",y1).attr("x2",x2).attr("y2",y2)}
// value axis under horizontal bars: grid lines up through the bars, and a solid baseline at zero
function xGrid(f,x,h,n,fmt){
  f.g.insert("g",":first-child").attr("class","ax ag").attr("transform",`translate(0,${h})`).call(d3.axisBottom(x).ticks(n).tickFormat(fmt).tickSize(-h).tickSizeOuter(0).tickPadding(7)).call(g=>g.select(".domain").remove());
  return ()=>{axLine(f,0,0,0,h);axLine(f,0,h,f.iw,h)}
}
function hatch(f,id){f.svg.append("defs").html(`<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="${css('--panel')}" stroke-width="2" opacity=".55"/></pattern>`);
  return id}
const mt=v=>v?String(+(v/1e6).toFixed(1)):"0";
// stacked area over years. keys:[[key,label,cssVar]], get(key,i)
function stackChart(sel,keys,get,o={}){
  const wide=innerWidth>760;
  const ev=o.events||[];
  const fs=wide?15:13, lh=Math.round(fs*1.25), mr=wide?40:30, ml=62;
  const iw0=(d3.select(sel).node().getBoundingClientRect().width||600)-ml-mr;
  const Y=o.years||D.years, Y1=Y[Y.length-1];
  const x0s=d3.scaleLinear().domain([2008,Y1]).range([0,iw0]);
  const EL=ev.map(([yr,t])=>({yr,t,xx:x0s(yr)}));
  EL.forEach(e=>e.right=e.xx<iw0-60);
  EL.forEach((e,i)=>{const pv=EL[i-1],nx=EL[i+1];
    if(e.right){e.lo=e.xx+6;e.hi=nx?(nx.right?nx.xx-8:(e.xx+nx.xx)/2-4):iw0+mr-4}
    else{e.hi=e.xx-6;e.lo=pv?(pv.right?(pv.xx+e.xx)/2+4:pv.xx+8):-ml+4}
    const cx=document.createElement("canvas").getContext("2d");cx.font=`500 ${fs}px "IBM Plex Sans",sans-serif`;
    const W=Math.max(46,e.hi-e.lo), lines=[]; let cur="";
    e.t.split(" ").forEach(wd=>{const tr=cur?cur+" "+wd:wd;if(cx.measureText(tr).width>W&&cur){lines.push(cur);cur=wd}else cur=tr});
    if(cur)lines.push(cur); e.lines=lines;});
  const compact=EL.some(e=>e.hi-e.lo<64);
  const nl=compact?0:(d3.max(EL,e=>e.lines.length)||0);
  const f=frame(sel,(o.h||(wide?400:300))+(compact?EL.length*lh+8:0),{t:!ev.length?14:compact?26:10+(nl+1)*lh+4,r:mr,b:44+(compact?EL.length*lh+8:0),l:ml});
  const hid=hatch(f,sel.slice(1)+"h");
  const rows=Y.map((y,i)=>Object.fromEntries([["y",y],...keys.map(k=>[k[0],get(k[0],i)])]));
  const st=d3.stack().keys(keys.map(k=>k[0]))(rows);
  ROWS[sel.slice(1)]=()=>{const c=keys.map(k=>k[1]+", tonnes");return [["year",...c],Y.map((y,i)=>Object.assign({year:y},...keys.map((k,j)=>({[c[j]]:Math.round(get(k[0],i)||0)}))))]};
  const x=d3.scaleLinear().domain([2008,Y1]).range([0,f.iw]);
  const max=o.pc?1:o.ymax||d3.max(st[st.length-1],d=>d[1])*1.08;
  const y=d3.scaleLinear().domain([0,max]).range([f.ih,0]); if(!o.ymax)y.nice(5);
  yAxis(f,y,wide?6:4,o.pc?d3.format(".0%"):mt,o.pc?"Share of exported tonnes":"Million tonnes");
  f.g.selectAll(".s").data(st).join("path").attr("d",d3.area().x(d=>x(d.data.y)).y0(d=>y(d[0])).y1(d=>y(d[1])).curve(d3.curveMonotoneX)).attr("fill",(d,i)=>kcol(keys[i][2]))
    .attr("stroke",css("--panel")).attr("stroke-width",.8).attr("stroke-linejoin","round");
  f.g.append("rect").attr("x",x(Y1-1)).attr("y",0).attr("width",x(Y1)-x(Y1-1)).attr("height",f.ih).attr("fill",`url(#${hid})`);
  // event labels sit in a band above the plot: year on one line, the event below, each kept clear of the others
  if(compact) EL.forEach((e,k)=>{
    const xx=x(e.yr);
    f.g.append("line").attr("x1",xx).attr("x2",xx).attr("y1",-8).attr("y2",f.ih).attr("stroke",css("--ink")).attr("stroke-opacity",.55).attr("stroke-dasharray","2 3");
    f.g.append("circle").attr("cx",xx).attr("cy",-15).attr("r",8).attr("fill",css("--ink"));
    f.g.append("text").attr("x",xx).attr("y",-11).attr("text-anchor","middle").attr("font-size",12).attr("font-weight",700).style("fill",css("--panel")).text(k+1);
    const ky=f.ih+44+k*lh+6, kx=-f.m.l+4;
    f.g.append("circle").attr("cx",kx+7).attr("cy",ky-4).attr("r",7).attr("fill",css("--ink"));
    f.g.append("text").attr("x",kx+7).attr("y",ky).attr("text-anchor","middle").attr("font-size",11).attr("font-weight",700).style("fill",css("--panel")).text(k+1);
    const t=f.g.append("text").attr("x",kx+20).attr("y",ky).attr("font-size",fs).style("fill",css("--ink"));
    t.append("tspan").attr("font-weight",700).text(e.yr+" ");t.append("tspan").attr("font-weight",500).text(e.t);
  });
  else EL.forEach(e=>{
    const xx=x(e.yr);
    f.g.append("line").attr("x1",xx).attr("x2",xx).attr("y1",-f.m.t+4).attr("y2",f.ih).attr("stroke",css("--ink")).attr("stroke-opacity",.55).attr("stroke-dasharray","2 3");
    const tx=f.g.append("text").attr("font-size",fs).style("fill",css("--ink")).attr("y",-f.m.t+14).attr("text-anchor",e.right?"start":"end");
    const ax=e.right?xx+6:xx-6;
    tx.append("tspan").attr("x",ax).attr("font-weight",700).text(e.yr===2026?"2026":e.yr);
    e.lines.forEach(l=>tx.append("tspan").attr("x",ax).attr("dy",lh).attr("font-weight",500).text(l));
  });
  if(wide&&o.labels) o.labels.forEach(([key,yr,txt,light])=>{const i=Y.indexOf(yr),ki=keys.findIndex(k=>k[0]===key),s=st[ki]&&st[ki][i];if(!s||y(s[0])-y(s[1])<18)return;
    f.g.append("text").attr("x",x(yr)).attr("y",(y(s[0])+y(s[1]))/2+5).attr("text-anchor","middle").attr("font-size",15.5).attr("font-weight",700).style("fill",light?"#fff":css("--ink")).text(txt)});
  xAxis(f,x,wide?2:6,Y); axLine(f,0,0,0,f.ih);
  return {f,x,y,st};
}
function lines(sel,series,o={}){
  const f=frame(sel,o.h||170,{t:10,r:18,b:26,l:58});
  const x=d3.scaleLinear().domain([2008,2026]).range([0,f.iw]);
  const max=d3.max(series.flatMap(s=>s.v));
  const y=d3.scaleLinear().domain([0,max*1.08]).nice(3).range([f.ih,0]);
  yAxis(f,y,3,mt,o.ytitle||"Million tonnes");
  series.forEach(s=>{
    const pts=s.v.map((v,i)=>[D.years[i],v]);
    if(s.fill) f.g.append("path").attr("d",d3.area().x(d=>x(d[0])).y0(f.ih).y1(d=>y(d[1])).curve(d3.curveMonotoneX)(pts)).attr("fill",s.c).attr("opacity",.18);
    f.g.append("path").attr("d",d3.line().x(d=>x(d[0])).y(d=>y(d[1])).curve(d3.curveMonotoneX)(pts.slice(0,-1))).attr("fill","none").attr("stroke",s.c).attr("stroke-width",2.2);
    f.g.append("path").attr("d",d3.line().x(d=>x(d[0])).y(d=>y(d[1])).curve(d3.curveMonotoneX)(pts.slice(-2))).attr("fill","none").attr("stroke",s.c).attr("stroke-width",2.2).attr("stroke-dasharray","3 3");
  });
  f.g.append("g").attr("class","ax ax-x").attr("transform",`translate(0,${f.ih})`).call(d3.axisBottom(x).tickValues(o.ticks||[2008,2013,2018,2023]).tickFormat(d3.format("d")).tickSize(6).tickSizeOuter(0));
}
function hbars(sel,rows,keys,o={}){
  // rows:[{label, vals:{key:v}}]
  const rh=26, f=frame(sel,rows.length*rh+30,{t:4,r:54,b:24,l:o.l||150});
  const max=d3.max(rows,r=>d3.sum(keys,k=>r.vals[k[0]]||0));
  const x=d3.scaleLinear().domain([0,max]).nice(4).range([0,f.iw]);
  const base=xGrid(f,x,rows.length*rh,4,v=>v?mt(v)+" Mt":"0");
  rows.forEach((r,i)=>{
    let x0=0; const g=f.g.append("g").attr("transform",`translate(0,${i*rh})`);
    g.append("text").attr("x",-8).attr("y",rh/2+4).attr("text-anchor","end").attr("font-size",15.5).style("fill",css("--ink")).text(r.label);
    keys.forEach(k=>{const v=r.vals[k[0]]||0; if(!v)return; g.append("rect").attr("x",x(x0)).attr("y",4).attr("height",rh-8).attr("width",Math.max(0,x(x0+v)-x(x0))).attr("fill",kcol(k[2])); x0+=v;});
    g.append("text").attr("x",x(x0)+6).attr("y",rh/2+4).attr("font-size",14.5).text(fmtMt(x0));
  });
  base();
}

// ---------------- keys ----------------
const DKEYS=[["China","China","--d1"],["Hong Kong","Hong Kong","--d2"],["SEA","Malaysia, Vietnam, Indonesia and Thailand","--d3"],["Turkey","Turkey","--d4"],["India","India","--d5"],["Pakistan","Pakistan","--d7"],["OtherM","Other middle- and low-income","--d8"],["EU","EU-27","--d9"],["OtherH","Other high-income","--d10"]];
// A key colour is a CSS variable name or a colour
const kcol=c=>c.startsWith("--")?css(c):c;
const MKEYS=[["Plastic scrap","Plastic scrap",matCol("Plastic scrap","dark")],["Textiles","Textiles (plastic fraction)",matCol("Textiles","dark")],["Rubber and tyres","Rubber and tyres",matCol("Rubber and tyres","dark")],["Refuse-derived fuel","Refuse-derived fuel (plastic fraction)",matCol("Refuse-derived fuel","dark")],["Paper and card","Paper and card (plastic contamination)",matCol("Paper and card","dark")],["E-waste","E-waste (plastic fraction)",matCol("E-waste","dark")]];
const legend=(sel,keys)=>d3.selectAll(sel).html(keys.map(k=>{const m=k[1].match(/^(.*?) (\(.*\))$/);return `<li><i style="background:${k[2].startsWith("--")?`var(${k[2]})`:k[2]}"></i><span>${m?`${m[1]}<small>${m[2]}</small>`:k[1]}</span></li>`}).join(""));
const EVENTS=[[2018,"China's import ban"],[2021,"Basel plastic rules"],[2026,"EU ban on exports to non-OECD"]];

// Two-country import charts (paper and card; iron and steel scrap): direct labels, optional event marker, end values
function twoLines(sel,series,o={}){
  const wide=innerWidth>640;
  const f=frame(sel,wide?300:240,{t:o.event?36:24,r:wide?104:84,b:34,l:62});
  const x=d3.scaleLinear().domain([2008,2026]).range([0,f.iw]);
  const y=d3.scaleLinear().domain([0,o.ymax]).range([f.ih,0]);
  yAxis(f,y,4,mt,"Million tonnes");
  const gid=sel.slice(1)+"g", defs=f.svg.append("defs");
  const gr=defs.append("linearGradient").attr("id",gid).attr("x1",0).attr("x2",0).attr("y1",0).attr("y2",1);
  gr.append("stop").attr("offset",0).attr("stop-color",series[0].c).attr("stop-opacity",.22);
  gr.append("stop").attr("offset",1).attr("stop-color",series[0].c).attr("stop-opacity",0);
  const pts=s=>s.map((v,i)=>[D.years[i],v]);
  const ln=d3.line().x(d=>x(d[0])).y(d=>y(d[1])).curve(d3.curveMonotoneX);
  f.g.append("path").attr("d",d3.area().x(d=>x(d[0])).y0(f.ih).y1(d=>y(d[1])).curve(d3.curveMonotoneX)(pts(series[0].v))).attr("fill",`url(#${gid})`);
  if(o.event){const [yr,txt]=o.event, xb=x(yr);
    f.g.append("line").attr("x1",xb).attr("x2",xb).attr("y1",-26).attr("y2",f.ih).attr("stroke",css("--ink")).attr("stroke-opacity",.5).attr("stroke-dasharray","2 3");
    const left=xb>f.iw*.55, bt=f.g.append("text").attr("x",left?xb-6:xb+6).attr("text-anchor",left?"end":"start").attr("y",-15).attr("font-size",wide?15:13).style("fill",css("--ink"));
    bt.append("tspan").attr("font-weight",700).text(yr+" ");bt.append("tspan").text(txt);}
  series.forEach(s=>{const p=pts(s.v);
    f.g.append("path").attr("d",ln(p.slice(0,-1))).attr("fill","none").attr("stroke",s.c).attr("stroke-width",2.8).attr("stroke-linejoin","round");
    f.g.append("path").attr("d",ln(p.slice(-2))).attr("fill","none").attr("stroke",s.c).attr("stroke-width",2.8).attr("stroke-dasharray","3 4");});
  if(o.peak){const [k,yr]=o.peak, s=series[k], i=D.years.indexOf(yr);
    f.g.append("circle").attr("cx",x(yr)).attr("cy",y(s.v[i])).attr("r",4.5).attr("fill",css("--panel")).attr("stroke",s.c).attr("stroke-width",2);
    f.g.append("text").attr("x",x(yr)).attr("y",y(s.v[i])-11).attr("text-anchor","middle").attr("font-size",15).attr("font-weight",600).style("fill",s.c).text(fmtMt(s.v[i])+" Mt in "+yr);}
  const iE=D.years.indexOf(2025);
  const E=series.map(s=>({s,v:s.v[iE],yy:y(s.v[iE])}));
  if(Math.abs(E[0].yy-E[1].yy)<20){const [hi,lo]=E[0].yy<E[1].yy?[E[0],E[1]]:[E[1],E[0]];const m=(hi.yy+lo.yy)/2;hi.yy=m-10;lo.yy=m+10}
  E.forEach(e=>{
    f.g.append("circle").attr("cx",x(2025)).attr("cy",y(e.v)).attr("r",4).attr("fill",e.s.c);
    const t=f.g.append("text").attr("x",f.iw+8).attr("y",Math.min(e.yy+5,f.ih-2)).attr("font-size",15).style("fill",e.s.c);
    t.append("tspan").attr("font-weight",700).text(e.s.n+" ");t.append("tspan").text(fmtMt(e.v));});
  f.g.append("g").attr("class","ax ax-x").attr("transform",`translate(0,${f.ih})`).call(d3.axisBottom(x).tickValues(wide?[2008,2012,2016,2020,2025]:[2008,2016,2025]).tickFormat(d3.format("d")).tickSize(6).tickSizeOuter(0).tickPadding(6));
}
function paperChart(){
  const P=D.paper["1"];
  twoLines("#h-paper",[{n:"China",v:P.China,c:"#4fdde3"},{n:"India",v:P.India,c:"#ff82c0"}],{ymax:32e6,event:[2021,"China bans all solid waste imports"],peak:[0,2016]});
}
function steelChart(){
  const P=D.steel["1"];
  twoLines("#h-steel",[{n:"Turkey",v:P.Turkey,c:"#f0b955"},{n:"India",v:P.India,c:"#ff82c0"}],{ymax:28e6,peak:[0,D.years[d3.maxIndex(P.Turkey.slice(0,-2))]]});
}

// Material bars: one row per group, ranked, each labelled with tonnes, value and share
function matBars(){
  const i=D.years.indexOf(2023), v=S.hv, hm=S.ht==="hm", M=D.homeMat[v];
  const rows=Object.entries(M).map(([k,m])=>({k,t:m.t[i],u:m.usd[i],h:m.hm[i],hu:m.hmusd[i]})).sort((a,b)=>b.t-a.t);
  const T=d3.sum(rows,r=>r.t), H=d3.sum(rows,r=>r.h), U=d3.sum(rows,r=>r.u), HU=d3.sum(rows,r=>r.hu);
  const max=d3.max(rows,r=>r.t);
  const pc=x=>x>=.995?"99%":x>=.1?Math.round(x*100)+"%":x>=.0005?(x*100).toFixed(1)+"%":"<0.1%";
  const mtx=t=>t>=1e7?(t/1e6).toFixed(0):t>=5e4?(t/1e6).toFixed(1):"<0.1";
  const ux=u=>u>=1e10?(u/1e9).toFixed(0):u>=5e7?(u/1e9).toFixed(1):"<0.1";
  document.getElementById("h-mat-title").innerHTML=wrapDef((hm?"Waste exported from high-income to middle- and low-income countries":"Waste traded between countries")+", by material, 2023, "+VIEW[v]);
  document.getElementById("h-mb").innerHTML=
    `<div class="mb-r mb-h"><span>Material</span><span></span><span>Million tonnes</span><span>US$ billion</span><span>${hm?"Share of the material's trade":"Share of total"}</span></div>`+
    rows.map(r=>`<div class="mb-r"><span class="mb-n">${r.k}</span><span class="mb-b">${hm?`<i class="all" style="width:${r.t/max*100}%;background:${matCol(r.k,"dark")}"></i>`:""}<i style="width:${(hm?r.h:r.t)/max*100}%;background:${matCol(r.k,"dark")}"></i></span><span class="num">${mtx(hm?r.h:r.t)}</span><span class="num">${ux(hm?r.hu:r.u)}</span><span class="num mb-s">${hm?pc(r.h/r.t):pc(r.t/T)}</span></div>`).join("")+
    `<div class="mb-r mb-t"><span class="mb-n">Total</span><span></span><span class="num">${mtx(hm?H:T)}</span><span class="num">${ux(hm?HU:U)}</span><span class="num mb-s">${hm?pc(H/T):"100%"}</span></div>`;
  const leg=document.getElementById("h-mb-leg"); leg.hidden=!hm;
  leg.innerHTML=hm?`<li><i style="background:var(--ink)"></i><span>High-income to middle- and low-income</span></li><li><i style="background:var(--ink);opacity:.3"></i><span>All trade in the material</span></li>`:"";
}

// ================= HOME =================
function drawHome(){
  if(drawn.home) return; drawn.home=true;
  const i23=D.years.indexOf(2023), v=S.hv;
  const tot=w=>d3.sum(Object.values(D.homeMat[w]),m=>m.t[i23]);
  const usd=w=>d3.sum(Object.values(D.homeMat[w]),m=>m.usd[i23]);
  document.getElementById("h-big").innerHTML=
    `<div class="exp"><b class="num">${fmtMt(tot("0"))}<small>Mt</small></b><span>Exporters' reports &middot; US$${fmtBn(usd("0"))}bn</span></div>`+
    `<div class="imp"><b class="num">${fmtMt(tot("1"))}<small>Mt</small></b><span>Importers' reports &middot; US$${fmtBn(usd("1"))}bn</span></div>`+
    `<div class="res"><b class="num">${fmtMt(tot("2"))}<small>Mt</small></b><span><span data-def="res" tabindex="0">Resolved</span> &middot; US$${fmtBn(usd("2"))}bn</span></div>`;
  matBars();
  paperChart(); steelChart();
  // plastics chart
  const all=S.hpk==="all";
  if(S.hps==="dest"){
    const src=all?D.destAll[v]:D.dest[v];
    document.getElementById("h-pl-title").textContent=(all?"Plastic traded, including embedded plastic,":"Plastic scrap traded,")+" by destination";
    legend("#h-pl-leg",DKEYS);
    stackChart("#h-pl",DKEYS,(k,i)=>src[k][i],{ymax:25e6,events:EVENTS,labels:[["China",2012,"China",true],["Hong Kong",2010,"Hong Kong",true],["EU",2016,"EU-27",true],["OtherM",2022,"Other middle- and low-income",true]]});
  } else {
    const keys=all?MKEYS:MKEYS.slice(0,1);
    document.getElementById("h-pl-title").textContent=(all?"Plastic traded, including embedded plastic,":"Plastic scrap traded,")+" by material";
    legend("#h-pl-leg",keys);
    stackChart("#h-pl",keys,(k,i)=>D.streams[v][k][i],{ymax:25e6,events:EVENTS,labels:[["Plastic scrap",2012,"Plastic scrap",true],["Textiles",2022,"Textiles",true],["Rubber and tyres",2023,"Rubber and tyres",true]]});
  }
  refList("home","#h-refs");
}

// ================= PLASTICS =================
const sumG=(obj,i)=>Object.values(obj).reduce((s,a)=>s+a[i],0);
function drawTyres(){
  if(drawn.tyres) return; drawn.tyres=true;
  const v=S.pv;
  buildTyMap(); window.tyTicks&&tyTicks(); tyAutoplay();
  tyShare(D.tyresIndia[v]); tySuppliers(v);
  refList("tyres","#t-refs");
}
function drawPlastics(){
  const v=S.pv, i23=D.years.indexOf(2023);
  if(!drawn.plastics){
  drawn.plastics=true;
  // tiles
  const sc=D.streams[v]["Plastic scrap"][i23], al=sumG(D.streams[v],i23);
  document.getElementById("p-tiles").innerHTML=`<div><b class="num">${fmtMt(sc)} Mt</b><span>Plastic scrap (<span class="hs" tabindex="0" role="button" data-tip="Harmonized System (HS) code 3915: waste, parings and scrap of plastics. The Harmonized System is the international list of codes that customs authorities use to classify traded goods.">HS 3915</span>)</span></div><div class="all"><b class="num">${fmtMt(al)} Mt</b><span>Including embedded plastic</span></div>`;
  legend("#p-mat-leg",MKEYS); legend(".p-matleg",MKEYS);
  const phm=S.pt==="hm";
  document.getElementById("p-mat-title").textContent=phm?"Plastic exported from high-income to middle- and low-income countries, by material":"Plastic traded, by material";
  stackChart("#p-mat",MKEYS,phm?(k,i)=>D.hicCN[v][k]?D.hicCN[v][k][i]:0:(k,i)=>D.streams[v][k][i],{ymax:25e6,events:EVENTS,labels:[["Plastic scrap",2012,"Plastic scrap",true],["Textiles",2022,"Textiles",true],["Rubber and tyres",2023,"Rubber and tyres",true]]});
  legend("#p-dest-leg",DKEYS.filter(k=>(S.pk==="all"?D.destAll[v]:D.dest[v])[k[0]]));
  document.getElementById("p-dest-title").textContent=S.pk==="all"?"Plastic traded, including embedded plastic, by destination":"Plastic scrap (HS 3915) traded, by destination";
  const DS=S.pk==="all"?D.destAll[v]:D.dest[v];
  stackChart("#p-dest",DKEYS.filter(k=>DS[k[0]]),(k,i)=>DS[k][i],{ymax:25e6,events:EVENTS.slice(0,1),labels:[["China",2012,"China",true],["Hong Kong",2010,"Hong Kong",true],["EU",2016,"EU-27",true],["OtherM",2022,"Other middle- and low-income",true]]});
  // HIC by income group
  buildSankey();
  // receivers
  buildRace();
  const C=D.csel[v];
  // country cards
  const host=document.getElementById("p-cards"); host.innerHTML="";
  // every country that has been among the largest receivers: the 12 with the highest yearly total in any year
  const tt=(g,i)=>sumG(g,i), mlicY=(c,i)=>"UML".includes((D.countries[c].inc||"N".repeat(19))[i]);
  const pk=Object.keys(C).filter(c=>D.countries[c]).map(c=>{let b=0,by=2008;D.years.forEach((y,i)=>{if(y<2026&&mlicY(c,i)&&tt(C[c],i)>b){b=tt(C[c],i);by=y}});return {c,n:D.countries[c].n,b,by}})
    .sort((a,b)=>b.b-a.b).slice(0,12);
  ROWS["p-cards"]=()=>[["country","year",...MKEYS.map(m=>m[1]+", tonnes")],pk.flatMap(({c,n})=>D.years.map((y,i)=>Object.assign({country:n,year:y},...MKEYS.map(m=>({[m[1]+", tonnes"]:C[c][m[0]]?Math.round(C[c][m[0]][i]):0})))))];
  pk.forEach(({c,n,b,by},k)=>{
    const g=C[c];
    const el=document.createElement("div"); el.className="p-card";
    el.innerHTML=`<h3>${n}<small>Peak ${fmtMt(b)} Mt in ${by}</small></h3><svg class="chart" id="pc${k}" role="img" aria-label="${n}: plastic received by material, 2008 to 2026"></svg>`;
    host.appendChild(el);
    const f=frame("#pc"+k,170,{t:14,r:22,b:26,l:56});
    const st=d3.stack().keys(MKEYS.map(m=>m[0]))(D.years.map((y,i)=>Object.fromEntries([["y",y],...MKEYS.map(m=>[m[0],g[m[0]]?g[m[0]][i]:0])])));
    const x=d3.scaleLinear().domain([2008,2026]).range([0,f.iw]);
    const y=d3.scaleLinear().domain([0,d3.max(st[st.length-1],d=>d[1])*1.08]).nice(3).range([f.ih,0]);
    yAxis(f,y,3,v=>v?String(+(v/1e6).toFixed(2)):"0","Million tonnes");
    f.g.selectAll(".s").data(st).join("path").attr("d",d3.area().x(d=>x(d.data.y)).y0(d=>y(d[0])).y1(d=>y(d[1])).curve(d3.curveMonotoneX)).attr("fill",(d,i)=>kcol(MKEYS[i][2]));
    f.g.append("g").attr("class","ax").attr("transform",`translate(0,${f.ih})`).call(d3.axisBottom(x).tickValues(d3.range(2008,2027,innerWidth<400?6:3)).tickFormat(d3.format("d")).tickSizeOuter(0));
  });
  // embedded table
  const SH=[["Plastic scrap","HS 3915","100%",["Plastic scrap",1],"By definition"],
    ["Used clothing","HS 6309","65%",null,"Textile Exchange (2023), synthetic share of fibre","tex"],
    ["Rags, twine and rope","HS 6310","65%",null,"Assumption, using Textile Exchange (2023)","tex"],
    ["Synthetic fibres","HS 5505.10","100%",null,"Assumption: synthetic fibre is plastic",""],
    ["Used tyres","HS 4012.20","100%",null,"Assumption: the whole tyre counts as plastic",""],
    ["Rubber waste and scrap","HS 4004","100%",null,"Assumption: all rubber counts as plastic",""],
    ["Hard rubber","HS 4017","100%",null,"Assumption: all rubber counts as plastic",""],
    ["Refuse-derived fuel","HS 3825.10","33.25%",["Refuse-derived fuel",1],"Gerassimidou et al. (2020), Table 1","ger"],
    ["Electronic and electrical waste","HS 8549.31, .39, .91, .99","24.7%",["E-waste",1],"OECD (2022) and Baldé et al. (2024)","oecd"],
    ["Paper and card bales","HS 4707","2%",["Paper and card",1],"Assumption, for illustration",""]];
  if(document.getElementById("p-tbl"))document.getElementById("p-tbl").innerHTML=SH.map(r=>{
    const val=r[3]?fmtMt(D.streams[v][r[3][0]][i23]).replace(/^0\.0$/,"<0.1")+" Mt":"";
    return `<tr><td>${r[0]}</td><td><small>${r[1]}</small></td><td class="n">${r[2]}</td><td class="n">${val}</td><td>${r[4]}${r[5]?cited("plastics",`[[${r[5]}]]`):""}</td></tr>`}).join("")+
    `<tr><td>Textiles together</td><td></td><td></td><td class="n">${fmtMt(D.streams[v]["Textiles"][i23])} Mt</td><td></td></tr><tr><td>Rubber and tyres together</td><td></td><td></td><td class="n">${fmtMt(D.streams[v]["Rubber and tyres"][i23])} Mt</td><td></td></tr>`;
  refList("plastics","#p-refs");
  }
}

// ---------------- map ----------------
let bYear=2008,bTimer=null,bBuilt=false,bProj,bCent={},bW,bH;
const OVR={"842":[-96,39],"251":[2.4,46.6],"579":[9.5,61],"643":[44,56],"124":[-82,47],"156":[114,31],"458":[102,3.6],"360":[107,-6.5],"76":[-46,-23],"36":[147,-33],"392":[138,36],"484":[-100,21],"704":[106.5,15],"826":[-1.5,52.5],"616":[19,52],"300":[22.5,39.5]};
function buildMap(){
  const box=document.getElementById("b-map"); box.innerHTML="";
  const r=box.getBoundingClientRect(); bW=r.width; bH=r.height;
  const land=topojson.feature(W,W.objects.countries); land.features=land.features.filter(f=>f.id!=="010");
  bProj=d3.geoNaturalEarth1().fitExtent([[4,4],[bW-4,bH-4]],{type:"FeatureCollection",features:land.features.filter(f=>f.id!=="304")});
  const path=d3.geoPath(bProj), byId={}; land.features.forEach(f=>byId[f.id]=f);
  bCent={};
  for(const [c,o] of Object.entries(D.countries)){const ll=OVR[c]||(o.m&&byId[o.m]?d3.geoCentroid(byId[o.m]):o.ll); if(ll) bCent[c]=bProj(ll);}
  const svg=d3.select(box).append("svg").attr("viewBox",`0 0 ${bW} ${bH}`).attr("role","img").attr("aria-label","Animated map of the largest plastic trade routes each year");
  svg.append("g").selectAll("path").data(land.features).join("path").attr("class","land").attr("d",path);
  svg.append("defs").attr("id","bdefs"); svg.append("g").attr("id","b-routes"); svg.append("g").attr("id","b-flows"); svg.append("g").attr("id","b-labs");
  bBuilt=true;
}
function arc(a,b){const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy),k=.22;return `M${a[0]},${a[1]}Q${(a[0]+b[0])/2-dy*k},${(a[1]+b[1])/2+dx*k-d*.06} ${b[0]},${b[1]}`}
function drawMap(){
  if(!drawn.map){buildMap();drawn.map=true}
  setYear(bYear,true);
  const rm=matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(!bTimer&&!rm&&!document.getElementById("b-play").dataset.paused) startPlay(); else if(!bTimer) document.getElementById("b-play").textContent="Play";
}
function setYear(y,instant){
  bYear=y; const v=S.pv, i=D.years.indexOf(y);
  document.getElementById("b-year").textContent=y;
  document.getElementById("b-yrnote").innerHTML=wrapDef((y===2026?"Modelled · ":"")+(S.pk==="all"?"Including embedded · ":"Plastic scrap · ")+VIEW[v].replace(/^./,c=>c.toUpperCase()));
  document.getElementById("b-range").value=y;
  const R=(S.pk==="all"?D.routesAll:D.routes)[v][i].filter(r=>bCent[r[0]]&&bCent[r[1]]).slice(0,180);
  const wS=d3.scaleSqrt().domain([0,2.5e6]).range([0,Math.max(10,bW/90)]), key=r=>r[0]+"-"+r[1];
  d3.select("#bdefs").selectAll("linearGradient").data(R,key).join(en=>{const g=en.append("linearGradient").attr("gradientUnits","userSpaceOnUse");g.append("stop").attr("offset",0).attr("stop-color","#ff7a3d");g.append("stop").attr("offset",1).attr("stop-color","#3cc3c4");return g})
    .attr("id",r=>"g"+key(r)).attr("x1",r=>bCent[r[0]][0]).attr("y1",r=>bCent[r[0]][1]).attr("x2",r=>bCent[r[1]][0]).attr("y2",r=>bCent[r[1]][1]);
  const t=d3.transition().duration(instant?0:650);
  d3.select("#b-routes").selectAll("path").data(R,key).join(en=>en.append("path").attr("class","route").attr("stroke-width",0),up=>up,ex=>ex.transition(t).attr("stroke-width",0).remove())
    .attr("d",r=>arc(bCent[r[0]],bCent[r[1]])).attr("stroke",r=>`url(#g${key(r)})`).sort((a,b)=>a[2]-b[2])
    .transition(t).attr("stroke-width",r=>Math.max(.6,wS(r[2])));
  d3.select("#b-flows").selectAll("path").data(R.slice(0,40),key).join("path").attr("class","flow").attr("d",r=>arc(bCent[r[0]],bCent[r[1]])).attr("stroke-width",r=>Math.max(1,wS(r[2])*.35));
  const inn={}; R.forEach(r=>inn[r[1]]=(inn[r[1]]||0)+r[2]);
  const top=[]; Object.entries(inn).sort((a,b)=>b[1]-a[1]).forEach(d=>{if(top.length>=(bW>700?6:3))return;const p=bCent[d[0]];if(top.every(q=>Math.abs(bCent[q[0]][0]-p[0])>90||Math.abs(bCent[q[0]][1]-p[1])>18))top.push(d)});
  d3.select("#b-labs").selectAll("text").data(top,d=>d[0]).join("text").attr("class","lab").attr("x",d=>bCent[d[0]][0]+6).attr("y",d=>bCent[d[0]][1]-6).html(d=>`${D.countries[d[0]].n} <tspan>${fmtMt(d[1])} Mt</tspan>`);
}
function startPlay(){stopPlay();const b=document.getElementById("b-play");b.textContent="Pause";delete b.dataset.paused;bTimer=setInterval(()=>setYear(bYear>=2026?2008:bYear+1),1500)}
// ---------------- tyres into India: dark animated map ----------------
let tyYear=2008,tyTimer=null,TY=null;
function buildTyMap(){
  const box=document.getElementById("ty-box"); box.innerHTML="";
  box.style.height=""; box.style.aspectRatio="";
  let r=box.getBoundingClientRect(), w=r.width, h=r.height; const narrow=w<600;
  const land=topojson.feature(W,W.objects.countries); land.features=land.features.filter(f=>f.id!=="010");
  // crop to the land: Alaska on the left edge, just inside New Zealand on the right, no empty Pacific
  const proj=d3.geoNaturalEarth1().rotate([-10,0]);
  if(narrow) proj.rotate([-20,0]).fitExtent([[4,4],[w-4,h-4]],{type:"MultiPoint",coordinates:[[-100,55],[155,-42],[-100,-42],[155,55]]});
  else{const bx={type:"MultiPoint",coordinates:[[-166,58],[-166,68],[176,-37],[176,-46],[10,76],[-40,76],[-68,-56]]}; proj.fitWidth(w,bx); const bb=d3.geoPath(proj).bounds(bx); h=Math.round(bb[1][1]-bb[0][1]); proj.translate([proj.translate()[0],proj.translate()[1]-bb[0][1]]); box.style.aspectRatio="auto"; box.style.height=h+"px"}
  const path=d3.geoPath(proj), byId={}; land.features.forEach(f=>byId[f.id]=f);
  const cen={}; for(const [c,o] of Object.entries(D.countries)){const ll=OVR[c]||(o.m&&byId[o.m]?d3.geoCentroid(byId[o.m]):o.ll); if(ll) cen[c]=proj(ll);}
  cen["699"]=proj([79,22]);
  const svg=d3.select(box).append("svg").attr("viewBox",`0 0 ${w} ${h}`).attr("role","img").attr("aria-label","Animated map of used tyres and rubber shipped to India each year");
  const df=svg.append("defs");
  df.append("filter").attr("id","tyglow").attr("x","-50%").attr("y","-50%").attr("width","200%").attr("height","200%").html('<feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>');
  svg.append("g").selectAll("path").data(land.features).join("path").attr("class",f=>"land"+(f.id==="356"?" in":"")).attr("d",path);
  ["oth","rt","fl","pl","ld","lab"].forEach(k=>svg.append("g").attr("class","g-"+k));
  svg.select(".g-rt").attr("filter","url(#tyglow)");
  const [ix,iy]=cen["699"];
  svg.select(".g-pl").append("circle").attr("class","pulse").attr("cx",ix).attr("cy",iy).attr("r",narrow?14:22);
  TY={svg,cen,w,h,narrow,df,proj};
  setTyYear(tyYear,true);
}
function setTyArc(a,b){const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy),k=.2;return `M${a[0]},${a[1]}Q${(a[0]+b[0])/2-dy*k},${(a[1]+b[1])/2+dx*k-d*.08} ${b[0]},${b[1]}`}
function setTyYear(y,instant){
  tyYear=y; document.getElementById("ty-range").value=y; const yl=Math.floor(y+1e-6); document.getElementById("ty-yr").textContent=yl>=2026?"2026*":yl;
  if(!TY) return;
  // glide between years: each route's tonnage is interpolated, so lines swell and fade smoothly
  const {svg,cen,w,h,narrow,df,proj}=TY, v=S.pv, n=D.years.length, i0=Math.max(0,Math.min(n-1,Math.floor(y-2008+1e-6))), i1=Math.min(n-1,i0+1), fr=Math.max(0,Math.min(1,y-2008-i0));
  const M={}; [[i0,1-fr],[i1,fr]].forEach(([ii,wt])=>D.tyreRoutes[v][ii].forEach(r=>{if(!cen[r[0]]||!cen[r[1]])return;const k=r[0]+"-"+r[1];(M[k]=M[k]||[r[0],r[1],0])[2]+=r[2]*wt}));
  const Rt=Object.values(M).filter(r=>r[2]>=300).sort((a,b)=>b[2]-a[2]);
  const ind=Rt.filter(r=>r[1]==="699"), oth=Rt.filter(r=>r[1]!=="699").slice(0,narrow?30:60), key=r=>r[0]+"-"+r[1];
  const T=D.tyresIndia[v], li=a=>a[i0]*(1-fr)+a[i1]*fr, tot=d3.sum(ind,r=>r[2]);
  const ti=li(T.india); document.getElementById("ty-t").innerHTML=ti<1e5?`${Math.round(ti/1e3)}<small>thousand tonnes per year</small>`:`${(ti/1e6).toFixed(2)}<small>million tonnes per year</small>`;
  document.getElementById("ty-s").textContent=`${Math.round(li(T.india)/li(T.world)*100)}% of world trade in used tyres and rubber${yl>=2026?" · modelled":""}`;
  const wS=d3.scaleSqrt().domain([0,5e5]).range([0,narrow?7:Math.max(8,w/95)]);
  svg.select(".g-oth").selectAll("path").data(oth,key).join(en=>en.append("path").attr("class","oth").attr("stroke-width",0),up=>up,ex=>ex.remove())
    .attr("d",r=>setTyArc(cen[r[0]],cen[r[1]])).attr("stroke-width",r=>Math.max(.4,wS(r[2])*.6));
  df.selectAll("linearGradient").data(ind,key).join(en=>{const g=en.append("linearGradient").attr("gradientUnits","userSpaceOnUse");g.append("stop").attr("offset",0).attr("stop-color","#ffd166");g.append("stop").attr("offset",1).attr("stop-color","#ff4d2e");return g})
    .attr("id",r=>"tg"+key(r)).attr("x1",r=>cen[r[0]][0]).attr("y1",r=>cen[r[0]][1]).attr("x2",r=>cen[r[1]][0]).attr("y2",r=>cen[r[1]][1]);
  svg.select(".g-rt").selectAll("path").data(ind,key).join(en=>en.append("path").attr("class","rt").attr("stroke-width",0),up=>up,ex=>ex.remove())
    .attr("d",r=>setTyArc(cen[r[0]],cen[r[1]])).attr("stroke",r=>`url(#tg${key(r)})`).sort((a,b)=>a[2]-b[2])
    .attr("stroke-width",r=>Math.max(.7,wS(r[2])));
  svg.select(".g-fl").selectAll("path").data(ind.slice(0,30),key).join("path").attr("class","fl").attr("d",r=>setTyArc(cen[r[0]],cen[r[1]])).attr("stroke-width",r=>Math.max(1,wS(r[2])*.4));
  svg.select(".pulse").attr("r",(narrow?10:16)+wS(tot)*1.4);
  // name the suppliers: European ones in a column out in the Atlantic with leader lines, the rest beside their country, never overlapping
  const fv=t=>t>=1e5?fmtMt(t)+" Mt":Math.round(t/1e3)+" kt", tw=r=>(D.countries[r[0]].n.length+fv(r[2]).length+1)*7.2;
  const [ex0,ey0]=proj([-12,71]), [ex1,ey1]=proj([32,35]), eu=p=>p[0]>ex0&&p[0]<ex1&&p[1]>ey0&&p[1]<ey1;
  const cand=ind.filter(r=>r[2]>=(narrow?3e4:6e3)).slice(0,narrow?5:22), boxes=[], labs=[], col=[];
  const [ix,iy]=cen["699"]; boxes.push([ix+6,iy+8,ix+70,iy+30]);
  const hit=b=>b[0]<4||b[2]>w-4||b[1]<4||b[3]>h-4||boxes.some(q=>b[0]<q[2]&&b[2]>q[0]&&b[1]<q[3]&&b[3]>q[1]);
  cand.forEach(r=>{const p=cen[r[0]];
    if(!narrow&&eu(p)){col.push(r);return}
    const W2=tw(r);
    // labels sit on the far side from India, so they never cross their own flow: west of India to the left, east of India to the right or below
    const opts=p[0]<ix?[[-8,4,"end"],[-8,-7,"end"],[-8,16,"end"],[0,-10,"middle"]]:[[8,4,"start"],[0,18,"middle"],[8,16,"start"],[8,-7,"start"]];
    for(const [dx,dy,an] of opts){
      const x0=an==="start"?p[0]+dx:an==="end"?p[0]+dx-W2:p[0]+dx-W2/2, b=[x0,p[1]+dy-11,x0+W2,p[1]+dy+3];
      if(!hit(b)){boxes.push(b);labs.push({r,x:p[0]+dx,y:p[1]+dy,an});return}
    }});
  if(col.length){
    const cx=proj([-14,50])[0], gap=15, ys=col.map(r=>cen[r[0]][1]), mid=d3.mean(ys);
    col.sort((a,b)=>cen[a[0]][1]-cen[b[0]][1]);
    let y0=Math.max(18,Math.min(h-col.length*gap-10,mid-col.length*gap/2));
    col.forEach((r,k)=>labs.push({r,x:cx,y:y0+k*gap,an:"end",ld:true}));
  }
  svg.select(".g-lab").selectAll("text.lab:not(.in)").data(labs,d=>d.r[0]).join("text").attr("class","lab").attr("text-anchor",d=>d.an).attr("x",d=>d.x).attr("y",d=>d.y)
    .html(d=>`${D.countries[d.r[0]].n} <tspan>${fv(d.r[2])}</tspan>`);
  svg.select(".g-ld").selectAll("path").data(labs.filter(d=>d.ld),d=>d.r[0]).join("path").attr("fill","none").attr("stroke","#ffb37a").attr("stroke-width",.8).attr("opacity",.7)
    .attr("d",d=>{const p=cen[d.r[0]];return `M${d.x+4},${d.y-4}L${d.x+14},${d.y-4}L${p[0]-2},${p[1]}`});
  svg.select(".g-lab").selectAll("text.in").data([0]).join("text").attr("class","lab in").attr("x",ix+10).attr("y",iy+24).text("India");
}
const TY_MS=1700; // per year
function tyStop(){if(tyTimer)cancelAnimationFrame(tyTimer);tyTimer=null;document.getElementById("ty-play").textContent="Play"}
function tyPlay(){tyStop();if(tyYear>=2026)tyYear=2008;document.getElementById("ty-play").textContent="Pause";let last=performance.now();
  const step=now=>{const dt=Math.min(100,now-last);last=now;const y=Math.min(2026,tyYear+dt/TY_MS);setTyYear(y);if(y>=2026){tyStop();return}tyTimer=requestAnimationFrame(step)};
  tyTimer=requestAnimationFrame(step)}
document.getElementById("ty-play")?.addEventListener("click",()=>tyTimer?tyStop():tyPlay());
document.getElementById("ty-range")?.addEventListener("input",e=>{tyStop();setTyYear(+e.target.value)});
(function(){const tk=document.getElementById("ty-ticks"); if(!tk)return; const pc=y=>(y-2008)/18*100;
  const draw=window.tyTicks=()=>{const w=tk.getBoundingClientRect().width||600, every=w>900?1:w>440?2:6;
    tk.innerHTML=d3.range(2008,2027).map(y=>`<span class="${(y-2008)%every===0||y===2026?"":"n"}" style="left:${pc(y)}%">${y}</span>`).join("")};
  draw(); new ResizeObserver(draw).observe(tk);})();
// Autoplay once the map is both drawn and in view, whichever happens last (the data can arrive after the map is first seen)
let tyInView=false,tyAuto=false;
function tyAutoplay(){if(tyAuto||!tyInView||!TY||tyTimer||matchMedia("(prefers-reduced-motion: reduce)").matches)return;tyAuto=true;tyYear=2008;tyPlay()}
new IntersectionObserver(es=>{es.forEach(e=>{tyInView=e.isIntersecting;tyAutoplay()})},{threshold:.45}).observe(document.getElementById("ty-box")||document.createElement("i"));
// India against the rest of the world: stacked area, India glowing at the bottom, share called out
function tyShare(T){
  const f=frame("#t-share",260,{t:26,r:96,b:28,l:44}), Y=D.years, n=Y.length, last=Y.indexOf(2025);
  const x=d3.scaleLinear().domain([2008,2026]).range([0,f.iw]), y=d3.scaleLinear().domain([0,d3.max(T.world)*1.08]).nice(4).range([f.ih,0]);
  const df=f.svg.append("defs"), gi=df.append("linearGradient").attr("id","tyA").attr("x1",0).attr("x2",0).attr("y1",0).attr("y2",1);
  gi.append("stop").attr("offset",0).attr("stop-color","#ff7a3d").attr("stop-opacity",.95);gi.append("stop").attr("offset",1).attr("stop-color","#ff4d2e").attr("stop-opacity",.35);
  f.g.append("g").selectAll("line").data(y.ticks(4)).join("line").attr("x1",0).attr("x2",f.iw).attr("y1",y).attr("y2",y).attr("stroke","var(--hero-line)");
  f.g.append("g").selectAll("text").data(y.ticks(4)).join("text").attr("x",-8).attr("y",d=>y(d)+4).attr("text-anchor","end").style("fill","var(--hero-muted)").attr("font-size",13.5).style("font-family","var(--mono)").text(d=>d?+(d/1e6).toFixed(1):"0");
  f.g.append("text").attr("x",-f.m.l).attr("y",-12).attr("text-anchor","start").style("fill","var(--hero-muted)").attr("font-size",13.5).text("Million tonnes");
  const ar=(lo,hi)=>d3.area().x((d,i)=>x(Y[i])).y0((d,i)=>y(lo(i))).y1((d,i)=>y(hi(i))).curve(d3.curveMonotoneX)(T.world);
  f.g.append("path").attr("d",ar(()=>0,i=>T.world[i])).style("fill","var(--hero-land)");
  f.g.append("path").attr("d",d3.line().x((d,i)=>x(Y[i])).y(d=>y(d)).curve(d3.curveMonotoneX)(T.world)).style("fill","none").attr("stroke","var(--hero-muted)").attr("stroke-width",1.2);
  f.g.append("path").attr("d",ar(()=>0,i=>T.india[i])).style("fill","url(#tyA)").attr("filter","url(#tyglow2)");
  df.append("filter").attr("id","tyglow2").attr("x","-20%").attr("y","-20%").attr("width","140%").attr("height","140%").html('<feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>');
  f.g.append("path").attr("d",d3.line().x((d,i)=>x(Y[i])).y(d=>y(d)).curve(d3.curveMonotoneX)(T.india)).style("fill","none").attr("stroke","#ffd166").attr("stroke-width",2);
  // the 2022 ban on importing waste tyres for pyrolysis
  const bx=x(2022.5); f.g.append("line").attr("x1",bx).attr("x2",bx).attr("y1",-4).attr("y2",f.ih).attr("stroke","var(--hero-ink)").attr("stroke-dasharray","2 3").attr("opacity",.6);
  f.g.append("text").attr("x",bx-6).attr("y",innerWidth<500?20:4).attr("text-anchor","end").style("fill","var(--hero-ink)").attr("font-size",13.5).attr("font-weight",600).style("paint-order","stroke").style("stroke","var(--hero)").style("stroke-width","6px").style("stroke-linejoin","round").text(innerWidth<500?"2022 ban":"July 2022: pyrolysis import ban");
  // shares at a few points
  [2008,2016,2025].forEach(yy=>{const i=Y.indexOf(yy),px=x(yy),py=y(T.india[i]);
    f.g.append("circle").attr("cx",px).attr("cy",py).attr("r",4).style("fill","#ffd166").attr("stroke","var(--hero)").attr("stroke-width",1.5);
    f.g.append("text").attr("x",px+(yy===2008?6:0)).attr("y",py-10).attr("text-anchor",yy===2008?"start":"middle").style("fill","#ffd166").attr("font-size",14.5).attr("font-weight",700).text(Math.round(T.india[i]/T.world[i]*100)+"%")});
  // end labels
  const ex=f.iw+8;
  f.g.append("text").attr("x",ex).attr("y",y(T.world[last])+4).style("fill","var(--hero-ink)").attr("font-size",14.5).attr("font-weight",600).html(`World <tspan fill="var(--hero-muted)" font-weight="500">${fmtMt(T.world[last])} Mt</tspan>`);
  f.g.append("text").attr("x",ex).attr("y",y(T.india[last])+4).style("fill","#ff9a5c").attr("font-size",14.5).attr("font-weight",700).html(`India <tspan font-weight="500">${fmtMt(T.india[last])} Mt</tspan>`);
  f.g.append("g").attr("transform",`translate(0,${f.ih})`).call(d3.axisBottom(x).tickValues(d3.range(2008,2027,innerWidth<500?6:3)).tickFormat(d3.format("d")).tickSizeOuter(0)).call(g=>{g.selectAll("text").style("fill","var(--hero-muted)").style("font-family","var(--mono)");g.selectAll("line,path").attr("stroke","var(--hero-line)")});
}
// India's suppliers in 2025: ranked glowing bars that grow in when scrolled into view
function tySuppliers(v){
  const i=D.years.indexOf(2025), R=D.tyreRoutes[v][i].filter(r=>r[1]==="699"&&D.countries[r[0]]).sort((a,b)=>b[2]-a[2]), tot=d3.sum(R,r=>r[2]), top=R.slice(0,10);
  const narrow=innerWidth<560, rh=24, f=frame("#t-from",top.length*rh+8,{t:4,r:narrow?88:110,b:4,l:narrow?108:120});
  const x=d3.scaleLinear().domain([0,top[0][2]]).range([0,f.iw]), df=f.svg.append("defs"), g=df.append("linearGradient").attr("id","tyB");
  g.append("stop").attr("offset",0).attr("stop-color","#ff4d2e");g.append("stop").attr("offset",1).attr("stop-color","#ffd166");
  const rows=f.g.selectAll("g").data(top).join("g").attr("transform",(r,k)=>`translate(0,${k*rh})`);
  rows.append("text").attr("x",-10).attr("y",rh/2+4).attr("text-anchor","end").style("fill","var(--hero-ink)").attr("font-size",15.5).attr("font-weight",600).text(r=>D.countries[r[0]].n);
  rows.append("rect").attr("y",4).attr("height",rh-8).attr("rx",3).style("fill","url(#tyB)").attr("width",0).attr("class","tyb");
  rows.append("text").attr("class","tyv").attr("y",rh/2+4).attr("x",6).style("fill","var(--hero-ink)").attr("font-size",14.5).style("font-family","var(--mono)").attr("opacity",0)
    .html(r=>`${r[2]>=1e5?fmtMt(r[2])+" Mt":Math.round(r[2]/1e3)+" kt"} <tspan fill="#ffb37a">${Math.round(r[2]/tot*100)}%</tspan>`);
  const grow=()=>{rows.select(".tyb").transition().duration(1100).delay((r,k)=>k*90).ease(d3.easeCubicOut).attr("width",r=>x(r[2]));
    rows.select(".tyv").transition().duration(1100).delay((r,k)=>k*90).ease(d3.easeCubicOut).attr("x",r=>x(r[2])+6).attr("opacity",1)};
  if(matchMedia("(prefers-reduced-motion: reduce)").matches) grow();
  else new IntersectionObserver((es,o)=>{es.forEach(e=>{if(e.isIntersecting){grow();o.disconnect()}})},{threshold:.4}).observe(f.svg.node());
}
// ---------------- animated sankey: HIC exports, material -> recipient income group ----------------
// ---------------- receivers race ----------------
let rcYear=2008, rcRAF=null, rcLast=0, RC=null, rcHold=0, rcBeat=0, rcCom=true, rcCap=null;
const RC_N=15, RC_MS=2400, RC_HOLD=4200;
function buildRace(){
  const C=D.csel[S.pv], narrow=innerWidth<600, N=RC_N, rh=narrow?24:27;
  const f=frame("#p-recv",N*rh+30+rh+18,{t:30,r:narrow?52:64,b:rh+18,l:narrow?104:170});
  const cs=Object.keys(C).filter(c=>D.countries[c]);
  ["world","grid","bars","other","ann","yr"].forEach(c=>f.g.append("g").attr("class",c));
  f.g.select(".yr").append("text").attr("class","rc-yr").attr("text-anchor","end").attr("x",f.iw+(narrow?40:0)).attr("y",N*rh-10).style("font-size",narrow?"26px":null);
  RC={f,C,cs,N,rh,narrow,pos:{},beats:raceBeats(C)};
  setRaceYear(rcYear);
}
// commentary: numbers come from the data for whichever reporter type is selected
function raceBeats(C){
  const Y=y=>D.years.indexOf(y), tot=(c,y)=>C[c]?d3.sum(Object.values(C[c]),a=>a[Y(y)]||0):0, nm=c=>D.countries[c].n;
  const ml=(c,y)=>D.countries[c]&&"UML".includes((D.countries[c].inc||"N".repeat(19))[Y(y)]);
  const rank=y=>Object.keys(C).filter(c=>ml(c,y)).sort((a,b)=>tot(b,y)-tot(a,y));
  const T=D.rcTot[S.pv], mt=v=>fmtMt(v)+" Mt", B=[], ch="156", ord=n=>n+(["th","st","nd","rd"][(n%100-20)%10]||["th","st","nd","rd"][n%100]||"th");
  const pk=d3.greatest(d3.range(2008,2018),y=>tot(ch,y));
  B.push({y:2008,d:.4,c:[ch],k:"2008",h:`China receives ${mt(tot(ch,2008))}`,s:`${Math.round(tot(ch,2008)/T.mlic[0]*100)}% of plastic sent to middle- and low-income countries`});
  if(pk>2009&&pk<2017)B.push({y:pk,d:.25,c:[ch],k:String(pk),h:`China's imports peak at ${mt(tot(ch,pk))}`});
  if(tot(ch,2017)<tot(ch,2016))B.push({y:2016,c:[ch],k:"2016",h:`China starts to scale down`,s:`${mt(tot(ch,2016))} in 2016, ${mt(tot(ch,2017))} in 2017`});
  B.push({y:2017.5,c:[ch],k:"July 2017",h:`China announces a ban on plastic scrap and other solid waste imports[[china2017]]`});
  B.push({y:2018,c:[ch],k:"2018",h:`China's imports fall to ${mt(tot(ch,2018))}`});
  const sea=["458","704","764","360"].filter(c=>C[c]).sort((a,b)=>tot(b,2018)-tot(a,2018)).slice(0,3);
  B.push({y:2018,d:.8,c:sea,k:"2018",h:`Shipments turn to South-East Asia`,s:sea.map(c=>`${nm(c)} ${mt(tot(c,2018))}`).join(" · ")});
  const TY="Rubber and tyres", ty=(c,y)=>C[c]&&C[c][TY]?C[c][TY][Y(y)]||0:0, tyAll=y=>d3.sum(Object.keys(C).filter(c=>ml(c,y)),c=>ty(c,y));
  const ty20=Object.keys(C).filter(c=>ml(c,2020)).sort((a,b)=>ty(b,2020)-ty(a,2020)).slice(0,3);
  B.push({y:2020,d:.5,c:ty20,m:TY,k:"2020",h:`Tyres and rubber start to stand out`,s:ty20.map(c=>`${nm(c)} ${(ty(c,2020)/1e6).toFixed(2)} Mt`).join(" · ")});
  B.push({y:2021,c:[],k:"January 2021",h:`Basel amendments require prior informed consent to export mixed or contaminated plastic scrap[[baselP]]`});
  const r21=rank(2021), lead=r21.slice(0,5), cr=r21.indexOf(ch)+1;
  B.push({y:2021,c:lead,k:"2021",h:`New leaders: ${lead.slice(0,-1).map(nm).join(", ")} and ${nm(lead[lead.length-1])}`,s:cr>0?`China has dropped to ${ord(cr)}`:""});
  const ty23=Object.keys(C).filter(c=>ml(c,2023)).sort((a,b)=>ty(b,2023)-ty(a,2023)), q=tyAll(2023)/tyAll(2020);
  B.push({y:2023,d:.5,c:ty23.slice(0,1),m:TY,k:"2023",h:q>=1.9&&q<2.2?`Tyres and rubber double to ${mt(tyAll(2023))}`:`Tyres and rubber reach ${mt(tyAll(2023))}`,s:`${nm(ty23[0])} takes ${mt(ty(ty23[0],2023))}, ${Math.round(ty(ty23[0],2023)/tot(ty23[0],2023)*100)}% of all it receives`});
  const yl=2025, L=rank(yl)[0], S2=rank(yl)[1];
  const mats=Object.entries(C[L]).map(([g,a])=>[g,a[Y(yl)]||0]).sort((a,b)=>b[1]-a[1]), mname={"Rubber and tyres":"tyres and rubber","Plastic scrap":"plastic scrap","Textiles":"textiles"};
  B.push({y:yl,d:1,c:[L],k:String(yl),h:`${nm(L)} leads with ${mt(tot(L,yl))}`,s:`${Math.round(mats[0][1]/tot(L,yl)*100)}% of it ${mname[mats[0][0]]||mats[0][0].toLowerCase()} · ${nm(S2)} next at ${mt(tot(S2,yl))}`});
  B.forEach((b,i)=>{b.id=i;if(b.d==null)b.d=1.5;cited("plastics",b.h+(b.s||""))}); // number the citations before the reference list is drawn
  return B;
}
function setRaceYear(y,dt){
  rcYear=y; document.getElementById("rc-range").value=y;
  if(!RC) return;
  const {f,C,cs,N,rh,narrow,pos}=RC, n=D.years.length, T=D.rcTot[S.pv];
  const i0=Math.max(0,Math.min(n-1,Math.floor(y-2008))), i1=Math.min(n-1,i0+1), fr=Math.max(0,Math.min(1,y-2008-i0)), yi=Math.round(y-2008);
  const lerp=a=>a?a[i0]*(1-fr)+a[i1]*fr:0, val=(g,k)=>lerp(g[k]);
  const rows=cs.filter(c=>"UML".includes((D.countries[c].inc||"N".repeat(n))[yi]))
    .map(c=>{const vals=MKEYS.map(k=>val(C[c],k[0]));return {c,label:D.countries[c].n,vals,tot:d3.sum(vals)}})
    .sort((a,b)=>b.tot-a.tot);
  const top=rows.slice(0,N), shown=d3.sum(top,r=>r.tot), wT=lerp(T.world), mT=lerp(T.mlic), hT=lerp(T.hic), oth=Math.max(0,mT-shown);
  const max=Math.max(top.length?top[0].tot:0,oth,1e5);
  const step=[0.25,0.5,1,2,5].find(s=>max/1e6/s<=(narrow?6:10))||10;
  const x=d3.scaleLinear().domain([0,max*1.04]).range([0,f.iw]);
  const ticks=d3.range(0,max*1.04/1e6+1e-9,step).map(v=>v*1e6);
  f.g.select(".grid").selectAll("g").data(ticks,d=>d).join(en=>{const g=en.append("g");g.append("line").attr("y1",-6).attr("y2",(N+1)*rh+10).attr("stroke",css("--border"));g.append("text").attr("y",-10).attr("text-anchor","middle").attr("font-size",13.5).style("fill",css("--muted")).style("font-family","var(--mono)");return g})
    .attr("transform",d=>`translate(${x(d)},0)`).call(g=>g.select("text").text(d=>d?`${+(d/1e6).toFixed(2)}`:"0 Mt"));
  // rows ease towards their rank, so countries glide past each other
  const k=dt?Math.min(1,dt/160):1, keep=new Set(top.map(r=>r.c));
  top.forEach((r,ri)=>{const tgt=ri*rh;pos[r.c]=pos[r.c]==null?(dt?N*rh:tgt):pos[r.c]+(tgt-pos[r.c])*k;r.py=pos[r.c]});
  Object.keys(pos).forEach(c=>{if(!keep.has(c))delete pos[c]});
  const cap=rcCom?rcCap:null, focus=cap&&cap.c.length?new Set(cap.c):null, mf=cap&&cap.m?MKEYS.findIndex(k=>k[0]===cap.m):-1, dimRow=r=>focus&&mf<0&&!focus.has(r.c);
  const g=f.g.select(".bars").selectAll("g.r").data(top,r=>r.c).join(en=>{const g=en.append("g").attr("class","r");
    MKEYS.forEach(()=>g.append("rect"));g.append("text").attr("class","rc-n").attr("x",-8).attr("y",rh/2+4).attr("text-anchor","end");g.append("text").attr("class","rc-v").attr("y",rh/2+4);return g});
  g.attr("transform",r=>`translate(0,${r.py})`).style("opacity",r=>Math.max(0,Math.min(1,1-(r.py-(N-1)*rh)/rh))*(dimRow(r)?DIM.row:1));
  g.each(function(r){const e=d3.select(this);let x0=0;e.selectAll("rect:not(.lbg)").each(function(_,j){const v=r.vals[j];d3.select(this).attr("x",x(x0)).attr("y",3).attr("height",rh-6).attr("width",Math.max(0,x(x0+v)-x(x0))).attr("fill",kcol(MKEYS[j][2])).style("opacity",mf>=0&&j!==mf?DIM.seg:1);x0+=v});
    e.select(".rc-n").text(r.label);GWTShare.labelBg(e.select(".rc-v").attr("x",x(x0)+6).text(fmtMt(x0)))});
  // everyone else, pinned below the race
  const O=f.g.select(".other"), oy=N*rh+10;
  O.selectAll("line").data([0]).join("line").attr("x1",-f.m.l+8).attr("x2",f.iw).attr("y1",oy-4).attr("y2",oy-4).attr("stroke",css("--border")).attr("stroke-dasharray","3 3");
  O.selectAll("rect:not(.lbg)").data([0]).join("rect").attr("x",0).attr("y",oy+3).attr("height",rh-6).attr("width",x(oth)).attr("fill",css("--d8")).style("opacity",focus||mf>=0?DIM.row:1);
  O.selectAll("text.rc-n").data([0]).join("text").attr("class","rc-n").attr("x",-8).attr("y",oy+rh/2+(narrow?4:-3)).attr("text-anchor","end")
    .selectAll("tspan").data(narrow?["All others"]:["All other middle-","and low-income"]).join("tspan").attr("x",-8).attr("dy",(d,j)=>j?"1.1em":null).text(d=>d);
  GWTShare.labelBg(O.selectAll("text.rc-v").data([0]).join("text").attr("class","rc-v").attr("x",x(oth)+6).attr("y",oy+rh/2+4).text(fmtMt(oth)));
  f.g.select(".rc-yr").text(Math.floor(y+1e-6)>=2026?"2026 (modelled)":Math.floor(y+1e-6));
  // caption and pointer
  const box=document.getElementById("rc-cap");
  box.classList.toggle("on",!!cap);
  if(cap&&box.dataset.id!==String(cap.id)){box.dataset.id=cap.id;
    box.innerHTML=`<span class="k">${cap.k}</span><p class="h">${cited("plastics",cap.h)}</p>${cap.s?`<p class="s">${cited("plastics",cap.s)}</p>`:""}`;
    box.classList.remove("pop");void box.offsetWidth;box.classList.add("pop")}
  if(!cap){box.dataset.id="";box.classList.remove("pop")}
  if(!narrow&&cap) box.style.top=(f.m.t+rh*4.5)+"px";
  const trs=focus&&focus.size<=6?top.filter(r=>focus.has(r.c)):[], A=f.g.select(".ann");
  if(cap&&trs.length&&!narrow){
    const sb=f.svg.node().getBoundingClientRect(), bb=box.getBoundingClientRect(), sc=f.w/sb.width;
    const hb=box.querySelector(".h").getBoundingClientRect(), bx=(hb.left-sb.left)*sc-f.m.l-10, by=(hb.top-sb.top+Math.min(18,hb.height/2))*sc-f.m.t;
    const pts=trs.map(tr=>{if(mf>=0){const a=d3.sum(tr.vals.slice(0,mf)),v=tr.vals[mf];return {c:tr.c,tx:x(a+v/2),ty:tr.py+rh/2}}
      const long=tr.tot>max*.8;return {c:tr.c,tx:long?x(tr.tot)-40:x(tr.tot)+44,ty:long?tr.py+rh-2:tr.py+rh/2}});
    A.selectAll("path").data(pts,d=>d.c).join("path").attr("fill","none").attr("stroke",css("--d4")).attr("stroke-width",1.6).attr("stroke-linecap","round")
      .attr("d",d=>`M${bx},${by}C${(bx+d.tx)/2},${by} ${(bx+d.tx)/2},${d.ty} ${d.tx},${d.ty}`);
    A.selectAll("circle").data(pts,d=>d.c).join("circle").attr("r",4.5).attr("stroke",css("--panel")).attr("stroke-width",1.5).attr("cx",d=>d.tx).attr("cy",d=>d.ty).attr("fill",css("--d4"));
  } else A.selectAll("*").remove();
}
function rcPick(y){const b=RC&&RC.beats;if(!b)return null;let c=null;b.forEach(z=>{if(y>=z.y-1e-6&&y<z.y+z.d)c=z});return c}
(function(){
  const tk=document.getElementById("rc-ticks"); if(!tk)return; const  pc=y=>(y-2008)/18*100;
  const draw=()=>{const w=tk.getBoundingClientRect().width||600, every=w>760?1:w>420?2:6;
    tk.innerHTML=d3.range(2008,2027).map(y=>`<span class="${(y-2008)%every===0||y===2026?"":"n"}" style="left:${pc(y)}%">${y}</span>`).join("")};
  draw(); new ResizeObserver(draw).observe(tk);
})();
function rcStop(){if(rcRAF)cancelAnimationFrame(rcRAF);rcRAF=null;rcHold=0;document.getElementById("rc-play").textContent="Play"}
function rcPlay(){rcStop();document.getElementById("rc-play").textContent="Pause";if(rcYear>=2026)rcYear=2008;rcLast=performance.now();
  rcBeat=RC?RC.beats.findIndex(b=>b.y>=rcYear-1e-6):0; if(rcBeat<0)rcBeat=RC.beats.length;
  const step=now=>{const dt=Math.min(100,now-rcLast);rcLast=now;let y=rcYear;if(!RC){rcRAF=requestAnimationFrame(step);return}
    if(rcHold>now){setRaceYear(y,dt)}
    else{y=Math.min(2026,rcYear+dt/RC_MS);const b=RC&&RC.beats[rcBeat];
      if(b&&y>=b.y){y=b.y;rcBeat++;rcCap=b;if(rcCom)rcHold=now+RC_HOLD}
      else if(rcCap&&y>=rcCap.y+rcCap.d)rcCap=null;
      setRaceYear(y,dt)}
    if(y>=2026&&rcHold<=now){rcStop();return}rcRAF=requestAnimationFrame(step)};rcRAF=requestAnimationFrame(step)}
document.getElementById("rc-play")?.addEventListener("click",()=>rcRAF?rcStop():rcPlay());
document.getElementById("rc-com")?.addEventListener("click",e=>{rcCom=!rcCom;e.currentTarget.setAttribute("aria-pressed",rcCom);e.currentTarget.textContent=rcCom?"Commentary on":"Commentary off";rcHold=0;setRaceYear(rcYear)});
document.getElementById("rc-range")?.addEventListener("input",e=>{rcStop();rcCap=rcPick(+e.target.value);setRaceYear(+e.target.value)});
new IntersectionObserver((es,o)=>{es.forEach(e=>{if(e.isIntersecting&&!rcRAF){setRaceYear(2008);rcPlay();o.disconnect()}})},{threshold:.4}).observe(document.getElementById("p-recv")||document.createElement("i"));
let skYear=2016, skTimer=null, SK=null;
const GKEYS=[["HIC","High income","--g-hic"],["UMC","Upper middle income","--g-umc"],["LMC","Lower middle income","--g-lmc"],["LIC","Low income","--g-lic"]];
function buildSankey(){
  const X=D.hicX, v=S.pv;
  const mats=(S.pk==="all"?MKEYS:MKEYS.filter(k=>k[0]==="Plastic scrap"));
  const exps=[...X.top,"other"];
  const keep=r=>exps.includes(r[0])&&mats.some(m=>m[0]===r[1]);
  const narrow=innerWidth<600, L=narrow?56:152, Rm=narrow?128:222;
  const f=frame("#p-hic",narrow?470:540,{t:8,r:Rm,b:34,l:L});
  const YM=X.data[v].map(rs=>{const m=new Map();rs.filter(keep).forEach(r=>m.set(r[0]+"|"+r[1]+"|"+r[2],r));return m});
  const tot=i=>d3.sum([...YM[i].values()],r=>r[3]);
  const maxT=d3.max(D.years.map((y,i)=>tot(i)))||1;
  const gapL=narrow?4:6, gapM=8, gapR=14, avail=f.ih-gapL*(exps.length-1);
  ["ribs","nodes","lead","labs"].forEach(c=>f.g.append("g").attr("class",c));
  const gid="skrisk"+Math.random().toString(36).slice(2,7);
  const gr=f.svg.append("defs").append("linearGradient").attr("id",gid).attr("x1",0).attr("x2",0).attr("y1",0).attr("y2",1);
  gr.append("stop").attr("offset",0).attr("stop-color",css("--risk0"));gr.append("stop").attr("offset",1).attr("stop-color",css("--risk1"));
  f.g.append("g").attr("class","risk");
  SK={f,mats,exps,keep,YM,k:avail/maxT,nw:12,gapL,gapM,gapR,tot,narrow,gid,Rm};
  setSankeyYear(skYear,true);
}
function setSankeyYear(y,instant){
  skYear=y; const yi=Math.round(y); document.getElementById("sk-year").textContent=yi===2026?"2026 (modelled)":yi; document.getElementById("sk-range").value=y;
  if(!SK) return;
  const {f,mats,exps,k,nw,gapL,gapM,gapR,narrow,YM}=SK, X=D.hicX;
  const i0=Math.max(0,Math.min(D.years.length-1,Math.floor(y-2008))), i1=Math.min(D.years.length-1,i0+1), fr=Math.max(0,Math.min(1,y-2008-i0));
  const A=YM[i0], B=YM[i1], rows=[...new Set([...A.keys(),...B.keys()])].map(key=>{const a=A.get(key),b=B.get(key),r=a||b;return [r[0],r[1],r[2],(a?a[3]:0)*(1-fr)+(b?b[3]:0)*fr]});
  const T=d3.sum(rows,r=>r[3]);
  const mlic=d3.sum(rows.filter(r=>r[2]>0),r=>r[3]);
  document.getElementById("sk-total").textContent=`${fmtMt(T)} Mt exported · ${fmtMt(mlic)} Mt to middle- and low-income countries`;
  const sum=fn=>d3.sum(rows.filter(fn),r=>r[3]);
  const ename=c=>c==="other"?(narrow?["Other"]:["Other","high-income"]):[narrow?X.names[c][0]:X.names[c][1]];
  const GNAME=[["High-income"],["Upper-middle-","income"],["Lower-middle-","income"],["Low-income"]];
  const SHORT={"Plastic scrap":"Scrap","Textiles":"Textiles","Rubber and tyres":"Tyres","Refuse-derived fuel":"RDF","Paper and card":"Paper","E-waste":"E-waste"};
  const xm=f.iw/2-nw/2, xr=f.iw-nw;
  let y0=0; const LN=exps.map(c=>{const v=sum(r=>r[0]===c);const n={key:"e"+c,nm:ename(c),col:"--muted",v,y0,h:v*k,x:0,side:"l"};y0+=n.h+gapL;return n});
  const MN0=mats.map(m=>({m,v:sum(r=>r[1]===m[0])})), mh=d3.sum(MN0,d=>d.v*k)+gapM*(mats.length-1);
  y0=Math.max(0,(y0-gapL-mh)/2); const MN=MN0.map(({m,v})=>{const n={key:"m"+m[0],name:narrow?SHORT[m[0]]:m[1].replace(/ \(.*\)$/,""),sub:narrow?"":((m[1].match(/(\(.*\))$/)||[])[1]||""),col:m[2],v,y0,h:v*k,x:xm,side:"m"};y0+=n.h+gapM;return n});
  const GV=GKEYS.map((g,gi)=>sum(r=>r[2]===gi)), gh=d3.sum(GV)*k+gapR*3;
  y0=Math.max(0,(LN.length?LN[LN.length-1].y0+LN[LN.length-1].h:0)-gh)/2; const RN=GKEYS.map((g,gi)=>{const n={key:"g"+gi,nm:narrow?[g[0]]:GNAME[gi],col:g[2],v:GV[gi],y0,h:GV[gi]*k,x:xr,side:"r"};y0+=n.h+gapR;return n});
  const ribs=[];
  const oL=LN.map(n=>n.y0), oMl=MN.map(n=>n.y0), oMr=MN.map(n=>n.y0), oR=RN.map(n=>n.y0);
  LN.forEach((ln,ei)=>MN.forEach((mn,mi)=>{const v=sum(r=>r[0]===exps[ei]&&r[1]===mats[mi][0]),h=v*k;ribs.push({key:ln.key+mn.key,col:mn.col,x0:nw,x1:xm,s0:oL[ei],t0:oMl[mi],h});oL[ei]+=h;oMl[mi]+=h}));
  MN.forEach((mn,mi)=>RN.forEach((rn,gi)=>{const v=sum(r=>r[1]===mats[mi][0]&&r[2]===gi),h=v*k;ribs.push({key:mn.key+rn.key,col:rn.col,x0:xm+nw,x1:xr,s0:oMr[mi],t0:oR[gi],h});oMr[mi]+=h;oR[gi]+=h}));
  const band=r=>{const c=(r.x0+r.x1)/2;return `M${r.x0},${r.s0}C${c},${r.s0} ${c},${r.t0} ${r.x1},${r.t0}L${r.x1},${r.t0+r.h}C${c},${r.t0+r.h} ${c},${r.s0+r.h} ${r.x0},${r.s0+r.h}Z`};
  const t=d3.transition().duration(instant?0:450).ease(d3.easeCubicInOut);
  f.g.select(".ribs").selectAll("path").data(ribs,r=>r.key).join("path").attr("class","rib").attr("fill",r=>kcol(r.col)).transition(t).attr("d",band);
  const nodes=[...LN,...MN,...RN];
  f.g.select(".nodes").selectAll("rect").data(nodes,n=>n.key).join("rect").attr("fill",n=>kcol(n.col)).attr("x",n=>n.x).attr("width",nw)
    .transition(t).attr("y",n=>n.y0).attr("height",n=>Math.max(1,n.h));
  const pct=v=>T?Math.round(v/T*100)+"%":"";
  const rx=f.iw+SK.Rm-(narrow?16:22), rt=RN[0].y0+12, rb=RN[3].y0+Math.max(RN[3].h,1)-6;
  const rg=f.g.select(".risk").selectAll("g").data([0]).join(en=>{const g=en.append("g");g.append("rect").attr("class","bar");g.append("path").attr("class","head");g.append("text").attr("class","rl");g.append("text").attr("class","lo");g.append("text").attr("class","hi");return g});
  rg.select(".bar").attr("x",rx-(narrow?6:8)).attr("width",narrow?12:16).attr("rx",3).attr("fill",`url(#${SK.gid})`).transition(t).attr("y",rt).attr("height",Math.max(10,rb-rt-8));
  rg.select(".head").attr("fill",css("--risk1")).transition(t).attr("d",`M${rx-(narrow?12:16)},${rb-10}L${rx+(narrow?12:16)},${rb-10}L${rx},${rb+(narrow?6:9)}Z`);
  rg.select(".rl").attr("text-anchor","middle").attr("font-size",narrow?11.5:13).attr("font-weight",700).style("fill",css("--risk1"))
    .text(narrow?"":"Risk of mismanagement").transition(t).attr("transform",`translate(${rx-(narrow?12:16)},${(rt+rb)/2}) rotate(-90)`);
  rg.select(".lo").attr("text-anchor","middle").attr("font-size",13.5).attr("font-weight",700).style("fill",css("--muted")).text("Low").transition(t).attr("x",rx).attr("y",rt-4);
  rg.select(".hi").attr("text-anchor","middle").attr("font-size",13.5).attr("font-weight",700).style("fill",css("--risk1")).text("High").transition(t).attr("x",rx).attr("y",rb+(narrow?32:23));
  const spread=(arr,gap)=>{const G=typeof gap==="function"?gap:()=>gap, lo=5, hi=f.ih+f.m.b-26;
    arr.forEach(n=>n.ly=n.y0+Math.max(n.h,1)/2-8);
    // least-displacement placement: merge overlapping labels into blocks centred on their targets
    let B=[];arr.forEach(n=>{let b={it:[n],h:G(n),want:n.ly};b.top=b.want;B.push(b);
      while(B.length>1){const a=B[B.length-2],c=B[B.length-1];if(a.top+a.h<=c.top)break;
        const it=[...a.it,...c.it];let off=0,acc=0;it.forEach(m=>{acc+=m.ly-off;off+=G(m)});
        const m={it,h:a.h+c.h,want:0};m.top=acc/it.length;B.splice(-2,2,m)}});
    B.forEach(b=>{b.top=Math.max(lo,b.top)});for(let a=B.length-1;a>=0;a--){const lim=a===B.length-1?hi+G(B[a].it[B[a].it.length-1]):B[a+1].top;if(B[a].top+B[a].h>lim)B[a].top=lim-B[a].h}
    B.forEach(b=>{let y=b.top;b.it.forEach(m=>{m.ly=y;y+=G(m)})});return arr};
  const nl=n=>(n.nm||[1]).length, LH=16.5;
  const lab=[...spread(LN.map(n=>({...n})),n=>narrow?18:(nl(n)+1)*LH+2),...spread(MN.map(n=>({...n})),narrow?18:(MN.some(n=>n.sub)?34:18)),...spread(RN.map(n=>({...n})),n=>narrow?47:(nl(n)+2)*LH-1)];
  const lx=n=>n.side==="l"?(narrow?-16:-26):n.side==="r"?f.iw+8:xm+nw+6;
  const gl=f.g.select(".labs").selectAll("g").data(lab,n=>n.key).join(en=>{const g=en.append("g");g.append("text").attr("class","nl");g.append("text").attr("class","nv");g.append("text").attr("class","ns").attr("dy","1.25em");return g});
  gl.attr("class",n=>"sk-"+n.side).attr("text-anchor",n=>n.side==="l"?"end":"start");
  const val=n=>n.v<5e4?"<0.1 Mt":`${fmtMt(n.v)} Mt`+(n.side==="r"?` · ${pct(n.v)}`:"");
  gl.select(".nl").each(function(n){const e=d3.select(this).attr("x",lx(n));if(n.side==="m"){e.text(`${n.name} `);return}
    e.selectAll("tspan").data(n.nm).join("tspan").attr("x",lx(n)).attr("dy",(d,j)=>j?"1.25em":null).text(d=>d)});
  gl.select(".nv").text(n=>n.side==="m"?(narrow?"":val(n)):(narrow&&n.side==="l")?"":val(n)).attr("x",n=>n.side==="m"?null:lx(n)).attr("dy",n=>n.side==="m"?null:`${1.25*nl(n)}em`);
  const UNC=[1,18,73,97];
  gl.select(".ns").text(n=>n.side==="m"?(n.sub||""):n.side==="r"?(narrow?`${UNC[+n.key.slice(1)]}% uncontrolled`:`Uncontrolled waste: ${UNC[+n.key.slice(1)]}%`):"").attr("x",lx)
    .attr("dy",n=>n.side==="r"?`${1.25*(nl(n)+1)}em`:"1.25em").style("fill",n=>n.side==="r"?css("--risk1"):null).style("font-weight",n=>n.side==="r"?600:null);
  gl.each(function(n){if(n.side!=="m")return;const g=d3.select(this),w=g.select(".nl").node().getComputedTextLength();g.select(".nv").attr("x",lx(n)+w+6).attr("dy",null)});
  gl.transition(t).attr("transform",n=>`translate(0,${n.ly})`);
  f.g.select(".lead").selectAll("path").data(lab,n=>n.key).join("path").attr("fill","none").attr("stroke",css("--muted")).attr("stroke-width",.8)
    .transition(t).attr("d",n=>{const cy=n.y0+Math.max(n.h,1)/2, ty=n.ly+4;if(Math.abs(cy-ty)<6)return "M0,0";return n.side==="l"?`M-2,${cy}L${narrow?-5:-8},${cy}L${narrow?-12:-21},${ty}`:n.side==="r"?`M${f.iw+1},${cy}L${f.iw+6},${ty}`:`M${xm+nw+1},${cy}L${xm+nw+5},${ty}`});
}
let skRAF=null, skLast=0;
(function(){
  const tk=document.getElementById("sk-ticks"); if(!tk)return; const  ev=document.getElementById("sk-ev"), pc=y=>(y-2008)/18*100;
  const draw=()=>{const w=tk.getBoundingClientRect().width||600, every=w>760?1:w>420?2:6;
    tk.innerHTML=d3.range(2008,2027).map(y=>`<span class="${(y-2008)%every===0||y===2026?"":"n"}" style="left:${pc(y)}%">${y}</span>`).join("");
    // each label wraps inside the room between its own line and its neighbours'; numbered markers and a key when there is too little room
    const E=[[2018,"China's import ban"],[2021,"Basel plastic rules"],[2025,"Basel e-waste rules"]].map(([y,t])=>({y,t,x:w*(y-2008)/18,l:y>=2024}));
    E.forEach((e,i)=>{const p=E[i-1],n=E[i+1];
      if(!e.l){e.lo=e.x;e.hi=n?(n.l?(e.x+n.x)/2-4:n.x-6):w}else{e.hi=e.x;e.lo=p?(p.l?p.x+6:(p.x+e.x)/2+4):-8}});
    const compact=E.some(e=>e.hi-e.lo<62);
    ev.innerHTML=E.map((e,i)=>compact?`<span class="c" style="left:${e.x}px"><b>${i+1}</b></span>`
      :`<span class="${e.l?"l":""}" style="left:${e.lo}px;width:${e.hi-e.lo}px"><b>${e.y}</b>${e.t}</span>`).join("");
    const hgt=Math.max(18,...[...ev.children].map(c=>c.offsetHeight));
    ev.style.height=hgt+"px"; ev.parentNode.style.paddingTop=(hgt+4)+"px";
    const key=document.getElementById("sk-evkey"); key.classList.toggle("on",compact);
    key.innerHTML=E.map((e,i)=>`<li><i>${i+1}</i><span><b>${e.y}</b> ${e.t}</span></li>`).join("")};
  draw(); new ResizeObserver(draw).observe(tk);
})();
function skStop(){if(skRAF)cancelAnimationFrame(skRAF);skRAF=null;skTimer=null;document.getElementById("sk-play").textContent="Play"}
function skPlay(){skStop();const b=document.getElementById("sk-play");b.textContent="Pause";if(skYear>=2026)skYear=2008;skTimer=1;skLast=performance.now();
  const step=now=>{const dt=Math.min(100,now-skLast);skLast=now;const y=Math.min(2026,skYear+dt/1600);setSankeyYear(y,true);if(y>=2026){skStop();return}skRAF=requestAnimationFrame(step)};skRAF=requestAnimationFrame(step)}
document.getElementById("sk-play")?.addEventListener("click",()=>skTimer?skStop():skPlay());
document.getElementById("sk-range")?.addEventListener("input",e=>{skStop();setSankeyYear(+e.target.value,true)});
new IntersectionObserver((es,o)=>{es.forEach(e=>{if(e.isIntersecting&&!skTimer){setSankeyYear(2008,true);skPlay();o.disconnect()}})},{threshold:.5}).observe(document.getElementById("p-hic")||document.createElement("i"));
function stopPlay(){clearInterval(bTimer);bTimer=null;const b=document.getElementById("b-play");if(b)b.textContent="Play"}
document.getElementById("b-play")?.addEventListener("click",e=>{if(bTimer){stopPlay();e.target.dataset.paused="1"}else startPlay()});
document.getElementById("b-range")?.addEventListener("input",e=>{stopPlay();document.getElementById("b-play").dataset.paused="1";setYear(+e.target.value)});

// ================= E-WASTE =================
const EKEYS=[["epcb","Circuit-board scrap (HS 7112.99 at US$1 to 15 per kg)","--m1"],["eprec","Scrap for precious-metal recovery (HS 8549.21, 8549.29)","--m7"],["weee","Electronic assemblies and boards (HS 8549.31, 8549.39)","--m2"],["weeeo","Other electrical and electronic scrap (HS 8549.91, 8549.99)","--m6"]];
const BKEYS=[["ball","All waste batteries, to 2021 (HS 8548.10)","--m5"],["bpba","Lead-acid (HS 8549.11)","--m1"],["bpbo","Other with lead, cadmium or mercury (HS 8549.12)","--d5"],["bsort","Sorted by type, no lead, cadmium or mercury (HS 8549.13)","--m6"],["bunsort","Unsorted, no lead, cadmium or mercury (HS 8549.14)","--m7"],["both","Other battery waste (HS 8549.19)","--m3"]];
const IKEYS=[["H","High-income","--g-hic"],["U","Upper-middle-income","--g-umc"],["M","Lower-middle-income","--g-lmc"],["L","Low-income","--g-lic"]];
const GINC={H:"HIC",U:"UMC",M:"LMC",L:"LIC"};
const GREYLAB="Shipped as used goods, estimate (exporters' reports)";
const greyAt=y=>G&&G.years.find(r=>r.year===y);
const fmtR=(a,b)=>`${fmtMt(a)} to ${fmtMt(b)}`;
function drawEwaste(){
  if(drawn.ewaste) return; drawn.ewaste=true;
  const v=S.pv, E=D.ewaste, n=D.years.length, i23=D.years.indexOf(2023);
  const cust=i=>EKEYS.reduce((t,k)=>t+(E.streams[v][k[0]][i]||0),0);
  const bat=i=>BKEYS.reduce((t,k)=>t+((E.batteries[v][k[0]]||[])[i]||0),0);
  // tiles
  const g23=greyAt(2023), ml=d3.sum(["U","M","L"],g=>E.toInc[v][g][i23]);
  document.getElementById("e-tiles").innerHTML=
    `<div class="all"><b class="num">${(cust(i23)/1e6).toFixed(2)}<small>Mt</small></b><span>E-waste in customs records</span></div>`+
    (g23?`<div><b class="num">${fmtR(g23.low_t,g23.high_t)}<small>Mt</small></b><span>Shipped as used goods (estimate)</span></div>`:"")+
    `<div><b class="num">${Math.round(ml/cust(i23)*100)}%</b><span>In customs records, sent to middle- and low-income countries</span></div>`+
    `<div><b class="num">${fmtMt(bat(i23))}<small>Mt</small></b><span>Waste batteries</span></div>`;
  // 1. customs e-waste by type, with the used-goods estimate on top
  const band=D.years.map((y,i)=>{const r=greyAt(y),b=cust(i);return r?{y,b,lo:b+r.low_t,mid:b+r.central_t,hi:b+r.high_t,r}:null});
  const top=d3.max(D.years.map((y,i)=>band[i]?band[i].hi:cust(i)));
  const ymax=d3.scaleLinear().domain([0,top*1.05]).nice(5).domain()[1];
  legend("#e-all-leg",EKEYS);
  d3.select("#e-all-leg").append("li").html(`<i style="background:var(--res);opacity:.45"></i><span>${GREYLAB}<small>(band: 33% to 70% of flagged used goods counted as e-waste; line: central estimate)</small></span>`);
  const c=stackChart("#e-all",EKEYS,(k,i)=>E.streams[v][k][i],{ymax});
  if(G){
    const pts=band.filter(Boolean), {f,x,y}=c;
    f.g.append("path").attr("d",d3.area().x(d=>x(d.y)).y0(d=>y(d.lo)).y1(d=>y(d.hi)).curve(d3.curveMonotoneX)(pts)).attr("fill",css("--res")).attr("opacity",.42);
    f.g.append("path").attr("d",d3.line().x(d=>x(d.y)).y(d=>y(d.mid)).curve(d3.curveMonotoneX)(pts)).attr("fill","none").attr("stroke",css("--res")).attr("stroke-width",2).attr("stroke-dasharray","5 4");
    const L=pts.find(d=>d.y===2019);
    if(L&&innerWidth>760) f.g.append("text").attr("x",x(2019)).attr("y",y(L.hi)-10).attr("text-anchor","middle").attr("font-size",13.5).attr("font-weight",600).style("fill",css("--ink")).text("Shipped as used goods (estimate)");
    // hover: one strip per year with every figure for that year
    const w=x(2009)-x(2008);
    f.g.selectAll(".hv").data(D.years).join("rect").attr("x",yy=>x(yy)-w/2).attr("y",0).attr("width",w).attr("height",f.ih).attr("fill","transparent")
      .append("title").text((yy,i)=>{const b=band[i];return `${yy}${yy>=2026?" (modelled)":yy>=2025?" (partly modelled)":""}\n`+EKEYS.map(k=>`${k[1].replace(/ \(.*$/,"")}: ${fmtMt(E.streams[v][k[0]][i])} Mt`).join("\n")+
        `\nIn customs records: ${fmtMt(cust(i))} Mt`+(b?`\nShipped as used goods (estimate): ${fmtR(b.r.low_t,b.r.high_t)} Mt, central ${fmtMt(b.r.central_t)} Mt`+(b.r.carried_t?`\n  of the flagged goods, ${Math.round(b.r.carried_t/b.r.scaled_t*100)}% carried forward from senders' earlier reports`:""):"")});
  }
  // 2. by receiving income group
  legend("#e-inc-leg",IKEYS); legend("#e-ginc-leg",IKEYS);
  stackChart("#e-inc",IKEYS,(k,i)=>E.toInc[v][k][i],{h:innerWidth>760?300:240});
  if(G) stackChart("#e-ginc",IKEYS,(k,i)=>{const r=greyAt(D.years[i]);return r?(r.to_income[GINC[k]]||0):0},{h:innerWidth>760?300:240});
  // 3. largest senders and receivers
  const yr=+S.ey, iy=D.years.indexOf(yr), gy=greyAt(yr);
  document.getElementById("e-top-title").textContent=`Largest senders and receivers of e-waste, ${yr}`;
  const nm=c=>(E.names[c]||(G&&G.names[c])||c);
  const TK=[["c","E-waste in customs records","--m2"],["g","Shipped as used goods (central estimate, line shows the range)","--res"]];
  legend("#e-top-leg",TK);
  [["from","#e-from"],["to","#e-to"]].forEach(([side,sel])=>{
    const cu=Object.fromEntries((E[side][v][iy]||[]).map(([cc,t])=>[cc,t])), gr=gy?(gy[side]||{}):{};
    const lo=gy?gy.low_t/gy.central_t:1, hi=gy?gy.high_t/gy.central_t:1;
    const cs=[...new Set([...Object.keys(cu),...Object.keys(gr)])].map(cc=>({cc,c:cu[cc]||0,g:gr[cc]||0})).sort((a,b)=>(b.c+b.g)-(a.c+a.g)).slice(0,12);
    ebars(sel,cs.map(r=>({label:nm(r.cc),c:r.c,g:r.g,glo:r.g*lo,ghi:r.g*hi})),TK);
  });
  // 4. batteries
  legend("#e-bat-leg",BKEYS);
  stackChart("#e-bat",BKEYS,(k,i)=>(E.batteries[v][k]||[])[i]||0,{});
  if(!CITES.ewaste.includes("comtrade")) CITES.ewaste.push("comtrade");
  refList("ewaste","#e-refs");
}
function ebars(sel,rows,keys,lab){
  const rh=26, f=frame(sel,rows.length*rh+30,{t:4,r:64,b:24,l:innerWidth>760?170:120});
  const max=d3.max(rows,r=>r.c+r.ghi)||1;
  const x=d3.scaleLinear().domain([0,max]).nice(4).range([0,f.iw]);
  const kt=t=>t>=1e6?fmtMt(t)+" Mt":Math.round(t/1e3)+" kt";
  const base=xGrid(f,x,rows.length*rh,4,v=>v?kt(v):"0");
  rows.forEach((r,i)=>{
    const g=f.g.append("g").attr("transform",`translate(0,${i*rh})`);
    g.append("text").attr("x",-8).attr("y",rh/2+4).attr("text-anchor","end").attr("font-size",14).style("fill",css("--ink")).text(r.label);
    g.append("rect").attr("x",0).attr("y",4).attr("height",rh-8).attr("width",x(r.c)).attr("fill",css(keys[0][2]));
    if(r.g){
      g.append("rect").attr("x",x(r.c)).attr("y",4).attr("height",rh-8).attr("width",x(r.c+r.g)-x(r.c)).attr("fill",css(keys[1][2])).attr("opacity",.75);
      g.append("line").attr("x1",x(r.c+r.glo)).attr("x2",x(r.c+r.ghi)).attr("y1",rh/2).attr("y2",rh/2).attr("stroke",css("--ink")).attr("stroke-width",1.4);
      [r.glo,r.ghi].forEach(t=>g.append("line").attr("x1",x(r.c+t)).attr("x2",x(r.c+t)).attr("y1",rh/2-5).attr("y2",rh/2+5).attr("stroke",css("--ink")).attr("stroke-width",1.4));
    }
    g.append("text").attr("x",x(r.c+Math.max(r.g,r.ghi))+6).attr("y",rh/2+4).attr("font-size",13).style("fill",css("--ink")).text(kt(r.c+r.g));
    g.append("title").text(`${r.label}\n${lab||"In customs records"}: ${kt(r.c)}`+(r.g?`\nShipped as used goods (estimate): ${kt(r.glo)} to ${kt(r.ghi)}, central ${kt(r.g)}`:""));
  });
  base();
}

// ================= TEXTILES =================
const XKEYS=[["clothing","Used clothing and other worn textile articles (HS 6309)","--d5",["clothing"]],["rags","Rags, scrap twine and rope (HS 6310)","--m3",["rags"]],
  ["fibre","Synthetic and artificial fibre waste (HS 5505)","--d7",["fibre","tartif"]],["natural","Cotton, wool, silk and flax waste (HS 5202, 5103, 5104, 5003, 5301.30)","--m6",["tcotton","twool","tsilk"]],
  ["plant","Plant fibres, including fibre ready for spinning (HS 5302 to 5305)","--m1",["tplant"]]];
const XREG=[["Sub-Saharan Africa","Sub-Saharan Africa","--d5"],["Middle East, North Africa, Afghanistan & Pakistan","Middle East, North Africa, Afghanistan and Pakistan","--d7"],["South Asia","South Asia","--d1"],["East Asia & Pacific","East Asia and Pacific","--d2"],["Latin America & Caribbean","Latin America and Caribbean","--d9"],["Europe & Central Asia","Europe and Central Asia","--d10"],["North America","North America","--d8"]];
const XSHORT={clothing:"Used clothing",rags:"Rags",fibre:"Synthetic fibre",natural:"Natural fibre"};
const XEST=[["Weighed or counted","--in"],["Reported by retailers","--d7"]];
const xsum=(v,k,arr)=>{const X=D.textiles,K=XKEYS.find(z=>z[0]===k)[3];return i=>K.reduce((t,s)=>t+(((X[arr][v][s]||[])[i])||0),0)};
const xprice=(v,k,i)=>{const t=xsum(v,k,"streams")(i),u=xsum(v,k,"usd")(i);return t?u*1000/t:null};
function drawTextiles(){
  if(drawn.textiles) return; drawn.textiles=true;
  const v=S.pv, X=D.textiles, i23=D.years.indexOf(2023), cl=X.streams[v].clothing;
  const all=i=>XKEYS.reduce((t,k)=>t+xsum(v,k[0],"streams")(i),0);
  const ml=d3.sum(["U","M","L"],g=>X.toInc[v][g][i23]);
  document.getElementById("x-tiles").innerHTML=
    `<div class="all"><b class="num">${fmtMt(cl[i23])}<small>Mt</small></b><span>Used clothing</span></div>`+
    `<div><b class="num">${fmtMt(all(i23))}<small>Mt</small></b><span>All used and waste textiles</span></div>`+
    `<div><b class="num">${Math.round(ml/cl[i23]*100)}%</b><span>Of used clothing, received by middle- and low-income countries</span></div>`+
    `<div><b class="num">${d3.format(",")(Math.round(xprice(v,"clothing",i23)))}</b><span>US$ a tonne, used clothing</span></div>`;
  // 1. every textile stream
  legend("#x-all-leg",XKEYS);
  stackChart("#x-all",XKEYS,(k,i)=>xsum(v,k,"streams")(i),{});
  // 2. price a tonne
  priceChart("#x-price",v);
  // 3. used clothing by receiving region
  legend("#x-reg-leg",XREG);
  stackChart("#x-reg",XREG,(k,i)=>X.toReg[v][k][i],{});
  // 4. senders and receivers
  const yr=+S.xy, iy=D.years.indexOf(yr);
  document.getElementById("x-top-title").textContent=`Largest senders and receivers of used clothing, ${yr}`;
  const TK=[["c","Used clothing (HS 6309)","--d5"],["g","","--d5"]];
  legend("#x-top-leg",TK.slice(0,1));
  [["from","#x-from"],["to","#x-to"]].forEach(([side,sel])=>ebars(sel,(X[side][v][iy]||[]).slice(0,12).map(([c,t])=>({label:X.names[c]||c,c:t,g:0,glo:0,ghi:0})),TK,"Used clothing"));
  // 5. published waste estimates
  estChart("#x-est");
  if(!CITES.textiles.includes("comtrade")) CITES.textiles.push("comtrade");
  refList("textiles","#x-refs");
}
function priceChart(sel,v){
  const wide=innerWidth>640, K=XKEYS.slice(0,4);
  const f=frame(sel,wide?330:270,{t:16,r:wide?150:56,b:46,l:66});
  const x=d3.scaleLinear().domain([2008,2026]).range([0,f.iw]);
  const S2=K.map(k=>({k,v:D.years.map((y,i)=>xprice(v,k[0],i))}));
  const y=d3.scaleLinear().domain([0,d3.max(S2.flatMap(s=>s.v))*1.1]).nice(5).range([f.ih,0]);
  yAxis(f,y,5,d3.format(","),"US$ a tonne");
  const ln=d3.line().defined(d=>d[1]!=null).x(d=>x(d[0])).y(d=>y(d[1])).curve(d3.curveMonotoneX);
  const hid=hatch(f,sel.slice(1)+"h");
  f.g.append("rect").attr("x",x(2025)).attr("y",0).attr("width",x(2026)-x(2025)).attr("height",f.ih).attr("fill",`url(#${hid})`);
  const ends=[];
  S2.forEach(s=>{const p=s.v.map((u,i)=>[D.years[i],u]),c=kcol(s.k[2]);
    f.g.append("path").attr("d",ln(p.slice(0,-1))).attr("fill","none").attr("stroke",c).attr("stroke-width",2.6);
    f.g.append("path").attr("d",ln(p.slice(-2))).attr("fill","none").attr("stroke",c).attr("stroke-width",2.6).attr("stroke-dasharray","3 4");
    const iE=D.years.indexOf(2025);ends.push({c,v:s.v[iE],yy:y(s.v[iE]),n:XSHORT[s.k[0]]})});
  ends.sort((a,b)=>a.yy-b.yy);for(let j=1;j<ends.length;j++)if(ends[j].yy-ends[j-1].yy<18)ends[j].yy=ends[j-1].yy+18;
  const xE=x(2025);
  ends.forEach(e=>{f.g.append("circle").attr("cx",xE).attr("cy",y(e.v)).attr("r",4).attr("fill",e.c);
    const t=f.g.append("text").attr("x",f.iw+8).attr("y",e.yy+5).attr("font-size",wide?14.5:12.5).style("fill",e.c);
    t.append("tspan").attr("font-weight",700).text(d3.format(",")(Math.round(e.v/10)*10)+" ");if(wide)t.append("tspan").text(e.n)});
  xAxis(f,x,wide?2:6);
  legend(sel+"-leg",K);
  ROWS[sel.slice(1)]=()=>{const c=K.map(k=>k[1]+", US$ a tonne");return [["year",...c],D.years.map((y,i)=>Object.assign({year:y},...K.map((k,j)=>({[c[j]]:S2[j].v[i]==null?"":Math.round(S2[j].v[i])}))))]};
}
function estChart(sel){
  const E=(TXT.estimates||[]).map(e=>({...e,mid:+e.mid,low:+e.low,high:+e.high})).filter(e=>isFinite(e.mid));
  const wide=innerWidth>760, rh=wide?66:92;
  const f=frame(sel,E.length*rh+60,{t:8,r:wide?96:14,b:56,l:wide?400:12});
  const x=d3.scaleLinear().domain([0,Math.max(50,d3.max(E,e=>e.high))]).nice(5).range([0,f.iw]);
  f.g.append("g").attr("class","ax ag").attr("transform",`translate(0,${E.length*rh})`).call(d3.axisBottom(x).ticks(5).tickFormat(v=>v+"%").tickSize(-E.length*rh).tickSizeOuter(0).tickPadding(8)).call(g=>g.select(".domain").remove());
  axLine(f,0,E.length*rh,f.iw,E.length*rh);
  f.g.append("text").attr("class","ytitle").attr("x",f.iw/2).attr("y",E.length*rh+40).attr("text-anchor","middle").text("Share of imported used clothing (%)");
  const col=k=>kcol((XEST.find(z=>z[0]===k)||XEST[1])[1]);
  E.forEach((e,i)=>{
    const g=f.g.append("g").attr("transform",`translate(0,${i*rh})`), yy=wide?rh/2:rh-22, c=col(e.kind);
    const lx=wide?-14:0, la=wide?"end":"start", ly=wide?rh/2-10:16;
    g.append("text").attr("x",lx).attr("y",ly).attr("text-anchor",la).attr("font-size",wide?15.5:13.5).attr("font-weight",600).style("fill",css("--ink")).text(e.study);
    g.append("text").attr("x",lx).attr("y",ly+18).attr("text-anchor",la).attr("font-size",wide?13.5:12.5).style("fill",css("--muted")).text(e.place);
    g.append("text").attr("x",lx).attr("y",ly+(wide?34:34)).attr("text-anchor",la).attr("font-size",wide?13.5:12.5).style("fill",css("--muted")).text(e.basis);
    if(e.high>e.low){g.append("line").attr("x1",x(e.low)).attr("x2",x(e.high)).attr("y1",yy).attr("y2",yy).attr("stroke",c).attr("stroke-width",3);
      [e.low,e.high].forEach(t=>g.append("line").attr("x1",x(t)).attr("x2",x(t)).attr("y1",yy-7).attr("y2",yy+7).attr("stroke",c).attr("stroke-width",2))}
    g.append("circle").attr("cx",x(e.mid)).attr("cy",yy).attr("r",7).attr("fill",c);
    const lab=(e.high>e.low?`${e.low} to ${e.high}%`:`${e.mid}%`);
    const left=x(e.high)+12+lab.length*8.5>f.iw+f.m.r;
    g.append("text").attr("x",left?x(e.low)-12:x(e.high)+12).attr("text-anchor",left?"end":"start").attr("y",yy+5).attr("font-size",15).attr("font-weight",700).style("fill",c).text(lab);
    g.append("title").text(`${e.study}\n${e.place}\n${e.basis}\n${lab}`);
  });
  legend(sel+"-leg",XEST.map(([k,c])=>[k,k,c]));
  ROWS[sel.slice(1)]=()=>[["study","place and year","basis","central, %","low, %","high, %","type"],E.map(e=>({study:e.study,"place and year":e.place,basis:e.basis,"central, %":e.mid,"low, %":e.low,"high, %":e.high,type:e.kind}))];
}

// ================= SLAG AND ASH =================
// Streams as named in the Data Explorer; the page draws 2008 to 2025, since 2026 is not yet modelled for this group.
const SKEYS=[["sgran","Granulated slag (HS 2618)","--d7"],["sslag","Slag, dross and scale from iron and steel (HS 2619)","--m1"],["sash","Metal-bearing ash and residues (HS 2620, 7112.30)","--d4"],
  ["sother","Other slag and ash, including coal fly ash (HS 2621.90)","--d2"],["sinc","Ash from municipal waste incineration (HS 2621.10)","--d5"],["smac","Slag macadam (HS 2517.20)","--d8"],["smica","Mica (HS 2525.30)","--m3"]];
const SCODES="Slag and ash: granulated slag (HS 2618); slag, dross and scale from iron and steel (2619); metal-bearing ash and residues (2620, 7112.30); ash from municipal waste incineration (2621.10); other slag and ash (2621.90); slag macadam (2517.20); mica (2525.30).";
const SUSE={cement:"Granulated slag (HS 2618) and other slag and ash, including coal fly ash (HS 2621.90).",metal:"Metal-bearing ash and residues (HS 2620, 7112.30)."};
const SYRS=()=>D.years.filter(y=>y<=2025);
const ssum=(v,i)=>SKEYS.reduce((t,k)=>t+(D.slag.streams[v][k[0]][i]||0),0);
const susd=(v,i)=>SKEYS.reduce((t,k)=>t+(D.slag.usd[v][k[0]][i]||0),0);
const kt2=t=>t>=1e6?fmtMt(t)+" Mt":Math.round(t/1e3)+" kt";
function drawSlag(){
  if(drawn.slag) return; drawn.slag=true;
  const v=S.pv, L=D.slag, i23=D.years.indexOf(2023), Y=SYRS(), nm=c=>L.names[c]||c;
  const tot=ssum(v,i23), usd=susd(v,i23)*1000;
  document.getElementById("s-tiles").innerHTML=
    `<div class="all"><b class="num">${fmtMt(tot)}<small>Mt</small></b><span>Slag and ash traded</span></div>`+
    `<div><b class="num">${Math.round(tot/L.allT[v][i23]*100)}%</b><span>Of all waste traded, by weight</span></div>`+
    `<div><b class="num"><small style="margin:0 2px 0 0">US$</small>${fmtBn(usd)}<small>bn</small></b><span>Value of slag and ash traded</span></div>`+
    `<div><b class="num">${Math.round(L.usd[v].sash[i23]*1000/usd*100)}%</b><span>Of that value, metal-bearing ash and residues</span></div>`;
  // 1. every stream
  legend("#s-all-leg",SKEYS);
  stackChart("#s-all",SKEYS,(k,i)=>L.streams[v][k][i],{years:Y});
  // 2. weight and value
  const yr=+S.sy, iy=D.years.indexOf(yr);
  document.getElementById("s-val-title").textContent=`Share of the weight and of the value of slag and ash traded, by type, ${yr}`;
  valBars("#s-val",v,iy);
  // 3, 4. routes for each use
  document.getElementById("s-crt-title").textContent=`Largest routes for granulated slag and other slag and ash, ${yr}`;
  document.getElementById("s-mrt-title").textContent=`Largest routes for metal-bearing ash and residues, ${yr}`;
  const RK=u=>[["r",u==="cement"?"Granulated slag and other slag and ash (HS 2618, 2621.90)":"Metal-bearing ash and residues (HS 2620, 7112.30)",u==="cement"?"--d7":"--d4"]];
  [["cement","#s-crt"],["metal","#s-mrt"]].forEach(([u,sel])=>{legend(sel+"-leg",RK(u));
    sbars(sel,(L.use[v][u].routes[iy]||[]).map(([a,b,t])=>({label:`${nm(a)} → ${nm(b)}`,t})),css(RK(u)[0][2]),{l:innerWidth>760?300:190});});
  // 5. by receiving income group
  legend("#s-inc-leg",IKEYS);
  stackChart("#s-inc",IKEYS,(k,i)=>L.toInc[v][k][i],{years:Y});
  // 6. senders and receivers
  document.getElementById("s-top-title").textContent=`Largest senders and receivers of slag and ash, ${yr}`;
  legend("#s-from-leg",[["t","Slag and ash, all types",matCol("Slag and ash","dark")]]);
  [["from","#s-from"],["to","#s-to"]].forEach(([side,sel])=>sbars(sel,(L[side][v][iy]||[]).slice(0,12).map(([c,t])=>({label:nm(c),t})),matCol("Slag and ash","dark"),{l:innerWidth>760?170:120}));
  ROWS["s-from"]=()=>[["year","role","country","tonnes"],["from","to"].flatMap(side=>(L[side][v][iy]||[]).map(([c,t])=>({year:yr,role:side==="from"?"sender":"receiver",country:nm(c),tonnes:Math.round(t)})))];
  if(!CITES.slag.includes("comtrade")) CITES.slag.push("comtrade");
  refList("slag","#s-refs");
}
// Ranked horizontal bars, one colour, value at the end of each bar
function sbars(sel,rows,col,o={}){
  const nar=(d3.select(sel).node().getBoundingClientRect().width||600)<520, rh=nar?42:28;
  const f=frame(sel,rows.length*rh+34,{t:4,r:nar?58:64,b:28,l:nar?10:(o.l||150)});
  const x=d3.scaleLinear().domain([0,d3.max(rows,r=>r.t)||1]).nice(4).range([0,f.iw]);
  const base=xGrid(f,x,rows.length*rh,Math.max(2,Math.min(6,Math.floor(f.iw/80))),v=>v?kt2(v):"0");
  const lw=nar?f.iw:f.m.l-12, cx=document.createElement("canvas").getContext("2d"); cx.font=`14.5px "IBM Plex Sans",sans-serif`;
  const fit=t=>{if(cx.measureText(t).width<=lw)return t;while(t.length>3&&cx.measureText(t+"…").width>lw)t=t.slice(0,-1);return t+"…"};
  rows.forEach((r,i)=>{const g=f.g.append("g").attr("transform",`translate(0,${i*rh})`), by=nar?20:5, bh=nar?16:rh-10;
    g.append("text").attr("x",nar?4:-10).attr("y",nar?15:rh/2+5).attr("text-anchor",nar?"start":"end").attr("font-size",14.5).style("fill",css("--ink")).text(fit(r.label));
    g.append("rect").attr("x",0).attr("y",by).attr("height",bh).attr("width",Math.max(1,x(r.t))).attr("rx",1.5).attr("fill",col);
    g.append("text").attr("x",x(r.t)+6).attr("y",by+bh/2+5).attr("font-size",13.5).attr("font-weight",600).style("fill",css("--ink")).text(kt2(r.t));
    g.append("title").text(`${r.label}: ${kt2(r.t)}`)});
  base();
  ROWS[sel.slice(1)]=()=>[["year","route or country","tonnes"],rows.map(r=>({year:+S.sy,"route or country":r.label,tonnes:Math.round(r.t)}))];
}
const pct=v=>v>0&&v<.005?"<1%":d3.format(".0%")(v);
// Each type's share of the weight (pale bar) and of the value (solid bar), with its average price a tonne
function valBars(sel,v,iy){
  const L=D.slag, T=ssum(v,iy)||1, U=susd(v,iy)||1, wide=innerWidth>760;
  const R=SKEYS.map(k=>({k,t:L.streams[v][k[0]][iy]||0,u:L.usd[v][k[0]][iy]||0})).map(r=>({...r,wt:r.t/T,vu:r.u/U,p:r.t?r.u*1000/r.t:0}));
  const nar=(d3.select(sel).node().getBoundingClientRect().width||600)<560;
  const rh=nar?72:50, f=frame(sel,R.length*rh+40,{t:4,r:nar?40:wide?150:96,b:30,l:nar?10:wide?330:150});
  const x=d3.scaleLinear().domain([0,Math.max(.7,d3.max(R,r=>Math.max(r.wt,r.vu)))]).nice(5).range([0,f.iw]);
  const base=xGrid(f,x,R.length*rh,nar?4:5,d3.format(".0%"));
  if(nar){R.forEach((r,i)=>{const g=f.g.append("g").attr("transform",`translate(0,${i*rh})`), c=kcol(r.k[2]), nmS=r.k[1].replace(/ \(.*$/,"");
      const t=g.append("text").attr("x",4).attr("y",17).attr("font-size",14).style("fill",css("--ink"));
      t.append("tspan").attr("font-weight",600).text(nmS.length>34?nmS.slice(0,33)+"…":nmS);
      g.append("text").attr("x",f.iw+f.m.r-4).attr("y",17).attr("text-anchor","end").attr("font-size",13.5).attr("font-weight",700).style("fill",c).text(r.p?"US$"+d3.format(",")(Math.round(r.p)):"–");
      g.append("rect").attr("x",0).attr("y",26).attr("height",12).attr("width",Math.max(1,x(r.wt))).attr("fill",c).attr("opacity",.38);
      g.append("rect").attr("x",0).attr("y",42).attr("height",12).attr("width",Math.max(1,x(r.vu))).attr("fill",c);
      g.append("text").attr("x",x(r.wt)+6).attr("y",36).attr("font-size",12.5).style("fill",css("--muted")).text(pct(r.wt));
      g.append("text").attr("x",x(r.vu)+6).attr("y",52).attr("font-size",12.5).attr("font-weight",600).style("fill",css("--ink")).text(pct(r.vu));});
    f.g.append("text").attr("x",f.iw+f.m.r-4).attr("y",-2).attr("text-anchor","end").attr("font-size",12).attr("font-weight",600).style("fill",css("--muted")).text("US$ a tonne");}
  else{
  const lw=f.m.l-12, cx=document.createElement("canvas").getContext("2d"); cx.font=`14.5px "IBM Plex Sans",sans-serif`;
  R.forEach((r,i)=>{const g=f.g.append("g").attr("transform",`translate(0,${i*rh})`), c=kcol(r.k[2]), nmS=r.k[1].replace(/ \(.*$/,"");
    let lab=nmS; if(cx.measureText(lab).width>lw){const w=lab.split(" ");lab=w[0];while(w.length>1&&cx.measureText(lab+" "+w[1]+"…").width<=lw){lab+=" "+w.splice(1,1)[0]}if(w.length>1)lab+="…"}
    g.append("text").attr("x",-10).attr("y",rh/2-2).attr("text-anchor","end").attr("font-size",14.5).attr("font-weight",600).style("fill",css("--ink")).text(lab);
    g.append("text").attr("x",-10).attr("y",rh/2+15).attr("text-anchor","end").attr("font-size",13).style("fill",css("--muted")).text(r.k[1].match(/\((.*)\)/)[1]);
    g.append("rect").attr("x",0).attr("y",rh/2-15).attr("height",12).attr("width",Math.max(1,x(r.wt))).attr("fill",c).attr("opacity",.38);
    g.append("rect").attr("x",0).attr("y",rh/2+1).attr("height",12).attr("width",Math.max(1,x(r.vu))).attr("fill",c);
    g.append("text").attr("x",x(r.wt)+6).attr("y",rh/2-5).attr("font-size",12.5).style("fill",css("--muted")).text(pct(r.wt));
    g.append("text").attr("x",x(r.vu)+6).attr("y",rh/2+11).attr("font-size",12.5).attr("font-weight",600).style("fill",css("--ink")).text(pct(r.vu));
    g.append("text").attr("x",f.iw+(wide?140:88)).attr("y",rh/2+5).attr("text-anchor","end").attr("font-size",wide?15:13.5).attr("font-weight",700).style("fill",c).text(r.p?"US$"+d3.format(",")(Math.round(r.p)):"–");
    g.append("title").text(`${nmS}\nShare of weight: ${d3.format(".1%")(r.wt)} (${kt2(r.t)})\nShare of value: ${d3.format(".1%")(r.vu)} (US$${fmtBn(r.u*1000)} bn)\nAverage price: US$${d3.format(",")(Math.round(r.p))} a tonne`)});
  f.g.append("text").attr("x",f.iw+(wide?140:88)).attr("y",-2).attr("text-anchor","end").attr("font-size",12.5).attr("font-weight",600).style("fill",css("--muted")).text("US$ a tonne");}
  f.g.attr("transform",`translate(${f.m.l},${f.m.t+14})`); f.svg.attr("height",f.h+14).attr("viewBox",`0 0 ${f.w} ${f.h+14}`);
  base();
  d3.select(sel+"-leg").html(`<li><i style="background:var(--ink);opacity:.38"></i><span>Share of the weight</span></li><li><i style="background:var(--ink)"></i><span>Share of the value</span></li>`);
  ROWS[sel.slice(1)]=()=>[["year","type","tonnes","share of weight, %","value, US$","share of value, %","average price, US$ a tonne"],R.map(r=>({year:+S.sy,type:r.k[1],tonnes:Math.round(r.t),"share of weight, %":+(r.wt*100).toFixed(1),"value, US$":Math.round(r.u*1000),"share of value, %":+(r.vu*100).toFixed(1),"average price, US$ a tonne":Math.round(r.p)}))];
}

// ---------------- save and share ----------------
// Each chart card gets the site's bar: Save chart (PNG, SVG, CSV) and Share. Links carry the page's choices.
const S0={...S};
const SEGV=k=>[...document.querySelectorAll(`.seg[data-k="${k}"] button`)].map(b=>b.dataset.v);
{const q=new URLSearchParams(location.search);for(const k in S){const v=q.get(k);if(v!=null&&SEGV(k).includes(v))S[k]=v}
  document.querySelectorAll(".seg[data-k]").forEach(sg=>sg.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v===String(S[sg.dataset.k])))))}
function viewURL(hash){const u=new URL(location.href),p=u.searchParams;
  for(const k in S){if(!SEGV(k).length)continue;if(String(S[k])!==String(S0[k]))p.set(k,S[k]);else p.delete(k)}
  if(hash!==undefined)u.hash=hash||"";return u.toString()}
const nmC=c=>D.countries[c]?D.countries[c].n:c==="699"?"India":c;
const INC=["High income","Upper middle income","Lower middle income","Low income"],INCL={H:INC[0],U:INC[1],M:INC[2],L:INC[3]};
const rnd=v=>Math.round(v||0);
Object.assign(ROWS,{
  "h-paper":()=>[["year","China, tonnes","India, tonnes"],D.years.map((y,i)=>({year:y,"China, tonnes":rnd(D.paper["1"].China[i]),"India, tonnes":rnd(D.paper["1"].India[i])}))],
  "h-steel":()=>[["year","Turkey, tonnes","India, tonnes"],D.years.map((y,i)=>({year:y,"Turkey, tonnes":rnd(D.steel["1"].Turkey[i]),"India, tonnes":rnd(D.steel["1"].India[i])}))],
  "h-mb":()=>{const i=D.years.indexOf(2023),M=D.homeMat[S.hv];return [["year","material","all trade, tonnes","all trade, US$","high-income to middle- and low-income, tonnes","high-income to middle- and low-income, US$"],
    Object.entries(M).map(([k,m])=>({year:2023,material:k,"all trade, tonnes":rnd(m.t[i]),"all trade, US$":rnd(m.usd[i]),"high-income to middle- and low-income, tonnes":rnd(m.hm[i]),"high-income to middle- and low-income, US$":rnd(m.hmusd[i])})).sort((a,b)=>b["all trade, tonnes"]-a["all trade, tonnes"])]},
  "t-share":()=>{const T=D.tyresIndia[S.pv];return [["year","India, tonnes","World, tonnes","India's share"],D.years.map((y,i)=>({year:y,"India, tonnes":rnd(T.india[i]),"World, tonnes":rnd(T.world[i]),"India's share":T.world[i]?+(T.india[i]/T.world[i]).toFixed(4):""}))]},
  "t-from":()=>{const i=D.years.indexOf(2025),R=D.tyreRoutes[S.pv][i].filter(r=>r[1]==="699").sort((a,b)=>b[2]-a[2]),t=d3.sum(R,r=>r[2]);
    return [["year","supplier","tonnes","share"],R.map(r=>({year:2025,supplier:nmC(r[0]),tonnes:rnd(r[2]),share:t?+(r[2]/t).toFixed(4):""}))]},
  "ty-box":()=>[["year","exporter","importer","tonnes"],D.years.flatMap((y,i)=>D.tyreRoutes[S.pv][i].map(r=>({year:y,exporter:nmC(r[0]),importer:nmC(r[1]),tonnes:rnd(r[2])})))],
  "p-hic":()=>{const X=D.hicX,mats=S.pk==="all"?MKEYS:MKEYS.slice(0,1),exps=[...X.top,"other"],ex=c=>c==="other"?"Other high-income":X.names[c]?X.names[c][1]:nmC(c);
    return [["year","exporter","material","recipient's income group","tonnes"],D.years.flatMap((y,i)=>X.data[S.pv][i].filter(r=>exps.includes(r[0])&&mats.some(m=>m[0]===r[1])).map(r=>({year:y,exporter:ex(r[0]),material:r[1],"recipient's income group":INC[r[2]],tonnes:rnd(r[3])})))]},
  "p-recv":()=>{const C=D.csel[S.pv],n=D.years.length,cs=Object.keys(C).filter(c=>D.countries[c]),mc=MKEYS.map(m=>m[1]+", tonnes");
    return [["year","country","income group",...mc,"total, tonnes"],D.years.flatMap((y,i)=>cs.filter(c=>"UML".includes((D.countries[c].inc||"N".repeat(n))[i])).map(c=>{const v=MKEYS.map(m=>C[c][m[0]]?C[c][m[0]][i]:0);
      return Object.assign({year:y,country:D.countries[c].n,"income group":INCL[D.countries[c].inc[i]]},...mc.map((k,j)=>({[k]:rnd(v[j])})),{"total, tonnes":rnd(d3.sum(v))})}).sort((a,b)=>b["total, tonnes"]-a["total, tonnes"]))]}
});
const ECODES="E-waste in customs records: circuit-board scrap (HS 7112.99 at US$1 to 15 per kg) and, from 2022, HS 8549.21 to 8549.99.";
const EGREY="Shipped as used goods: estimate from exporters' reports of 82 HS codes for electrical and electronic goods, method of Baldé et al. (2022), scaled so that 2019 is 3.3 Mt, with 33% to 70% counted as e-waste (central 51.5%).";
const EBAT="Waste batteries: HS 8548.10 to 2021; HS 8549.11 to 8549.19 from 2022.";
Object.assign(ROWS,{
  "e-all":()=>{const E=D.ewaste,v=S.pv,hd=["year",...EKEYS.map(k=>k[1]+", tonnes"),"in customs records, tonnes","used goods low, tonnes","used goods central, tonnes","used goods high, tonnes"];
    return [hd,D.years.map((y,i)=>{const r=greyAt(y),o={year:y};EKEYS.forEach(k=>o[k[1]+", tonnes"]=rnd(E.streams[v][k[0]][i]));o[hd[EKEYS.length+1]]=rnd(d3.sum(EKEYS,k=>E.streams[v][k[0]][i]));
      o[hd[EKEYS.length+2]]=r?rnd(r.low_t):"";o[hd[EKEYS.length+3]]=r?rnd(r.central_t):"";o[hd[EKEYS.length+4]]=r?rnd(r.high_t):"";return o})]},
  "e-inc":()=>{const E=D.ewaste,v=S.pv;return [["year",...IKEYS.map(k=>k[1]+", tonnes")],D.years.map((y,i)=>Object.assign({year:y},...IKEYS.map(k=>({[k[1]+", tonnes"]:rnd(E.toInc[v][k[0]][i])}))))]},
  "e-ginc":()=>[["year",...IKEYS.map(k=>k[1]+", tonnes (central estimate)")],D.years.map(y=>{const r=greyAt(y);return Object.assign({year:y},...IKEYS.map(k=>({[k[1]+", tonnes (central estimate)"]:r?rnd(r.to_income[GINC[k[0]]]):""})))})],
  "e-from":()=>{const E=D.ewaste,v=S.pv,yr=+S.ey,iy=D.years.indexOf(yr),g=greyAt(yr),nm=c=>(E.names[c]||(G&&G.names[c])||c),rows=[];
    ["from","to"].forEach(side=>{const cu=Object.fromEntries(E[side][v][iy]||[]),gr=g?(g[side]||{}):{},f=g?g.low_t/g.central_t:1,h=g?g.high_t/g.central_t:1;
      [...new Set([...Object.keys(cu),...Object.keys(gr)])].forEach(c=>rows.push({year:yr,role:side==="from"?"sender":"receiver",country:nm(c),"in customs records, tonnes":rnd(cu[c]),"used goods central, tonnes":rnd(gr[c]),"used goods low, tonnes":rnd((gr[c]||0)*f),"used goods high, tonnes":rnd((gr[c]||0)*h)}))});
    rows.sort((a,b)=>a.role.localeCompare(b.role)||(b["in customs records, tonnes"]+b["used goods central, tonnes"])-(a["in customs records, tonnes"]+a["used goods central, tonnes"]));
    return [["year","role","country","in customs records, tonnes","used goods central, tonnes","used goods low, tonnes","used goods high, tonnes"],rows]},
  "e-bat":()=>{const E=D.ewaste,v=S.pv;return [["year",...BKEYS.map(k=>k[1]+", tonnes")],D.years.map((y,i)=>Object.assign({year:y},...BKEYS.map(k=>({[k[1]+", tonnes"]:rnd((E.batteries[v][k[0]]||[])[i])}))))]}
});
const XCODES="Textiles: used clothing (HS 6309), rags (6310), fibre waste (5505, 5202, 5103, 5104, 5003, 5301.30) and plant fibres such as jute and sisal, including fibre ready for spinning (5302 to 5305).";
Object.assign(ROWS,{
  "x-from":()=>{const X=D.textiles,v=S.pv,yr=+S.xy,iy=D.years.indexOf(yr),rows=[];
    ["from","to"].forEach(side=>(X[side][v][iy]||[]).forEach(([c,t])=>rows.push({year:yr,role:side==="from"?"sender":"receiver",country:X.names[c]||c,"used clothing, tonnes":rnd(t)})));
    return [["year","role","country","used clothing, tonnes"],rows]}
});

const CITE="Cook, E. (2026) Global Waste Trade Data Observatory. Available at: https://globalwastetrade.org. Licence: CC BY 4.0";
const HSP="Plastic scrap: HS 3915.",HSE="Embedded plastic at estimated plastic shares of used clothing (HS 6309), rags, twine and rope (6310), synthetic fibre (5505.10), refuse-derived fuel (3825.10), e-waste (8549) and paper and card bales (4707); used tyres and rubber (4012.20, 4004, 4017) counted whole.";
const HST="Used tyres and rubber: HS 4012.20, 4004 and 4017.",HSPA="Paper and card for recycling: HS 4707.",HSFE="Iron and steel scrap: HS 7204.";
const HKN="Hong Kong trade counted with mainland China.",INCN="Income groups: World Bank historical classification of each country in that year.";
const cap1=t=>t[0].toUpperCase()+t.slice(1)+".";
// What each chart counts, as parts: materials (HS codes), reporter type, other notes; joined into the caption under
// pictures and spread over the notes block of data files.
function chartParts(k){const pl=all=>all?HSP+" "+HSE:HSP,V=cap1(VIEW[S.pv]).slice(0,-1),o={mat:"",rep:V,oth:[],mod:true};
  if(k==="h-pl"){o.mat=pl(S.hpk==="all");o.rep=cap1(VIEW[S.hv]).slice(0,-1)}
  else if(k==="p-mat")Object.assign(o,{mat:pl(true),oth:S.pt==="hm"?[INCN,HKN]:[]});
  else if(k==="p-recv"||k==="p-cards")o.mat=pl(true);
  else if(k==="h-mb")Object.assign(o,{mat:"Each stream counted once, as whole shipments.",rep:cap1(VIEW[S.hv]).slice(0,-1),oth:S.ht==="hm"?[INCN,HKN]:[],mod:false});
  else if(k==="h-steel")Object.assign(o,{mat:HSFE,rep:"Importers' reports."});
  else if(k==="p-dest")o.mat=pl(S.pk==="all");
  else if(k==="p-hic")Object.assign(o,{mat:pl(S.pk==="all"),oth:[HKN]});
  else if(k==="h-paper")Object.assign(o,{mat:HSPA,rep:"Importers' reports."});
  else if(/^t-|^ty-/.test(k))Object.assign(o,{mat:HST,mod:k!=="t-from"});
  else if(k==="e-all"||k==="e-from")Object.assign(o,{mat:ECODES,rep:V+" for customs records; exporters' reports for shipments as used goods.",oth:[EGREY],mod:k!=="e-from"});
  else if(k==="e-inc")Object.assign(o,{mat:ECODES,oth:["Income groups: World Bank, by year."]});
  else if(k==="e-ginc")Object.assign(o,{mat:EGREY,rep:"Exporters' reports.",oth:["Receiving countries outside the OECD and the Gulf only. Income groups: World Bank, by year."]});
  else if(k==="e-bat")o.mat=EBAT;
  else if(k==="x-all")Object.assign(o,{mat:XCODES,oth:[HKN]});
  else if(k==="x-price")Object.assign(o,{mat:XCODES,oth:["Average value per tonne: exporters' reports are valued free on board, importers' reports include freight and insurance.",HKN]});
  else if(k==="x-reg"||k==="x-from")Object.assign(o,{mat:"Used clothing: HS 6309.",oth:["Regions: current World Bank regions.",HKN],mod:k!=="x-from"});
  else if(k==="s-all"||k==="s-inc"||k==="s-val")Object.assign(o,{mat:SCODES,oth:k==="s-inc"?[INCN,HKN]:k==="s-val"?["Average value per tonne: exporters' reports are valued free on board, importers' reports include freight and insurance.",HKN]:[HKN],mod:false});
  else if(k==="s-crt"||k==="s-mrt")Object.assign(o,{mat:SUSE[k==="s-crt"?"cement":"metal"],oth:[HKN],mod:false});
  else if(k==="s-from")Object.assign(o,{mat:SCODES,oth:[HKN],mod:false});
  else if(k==="x-est")Object.assign(o,{mat:"Unsold or unusable share of used clothing, as estimated by each study.",rep:"Published estimates.",mod:false,
    src:"Wang and Wang (2026), SMEP and UNCTAD; Ricketts and Skinner (2022), The Or Foundation; Engelhardt et al. (2024), GIZ; Skinner (2019), University of Cincinnati. Skinner's range is his 95% confidence interval; Engelhardt et al.'s high value adds the authors' safety factor of two."});
  if(!o.rep.endsWith("."))o.rep+=".";
  return o}
function chartNote(k){const o=chartParts(k);
  if(k==="x-est")return "Sources: "+o.src+" Global Waste Trade Data Observatory, globalwastetrade.org, CC BY 4.0.";
  return [o.mat,o.rep,...o.oth,o.mod?"2026 is modelled.":PG==="slag"&&/^s-(all|inc)$/.test(k)?"2025 is partly modelled.":"","Source: UN Comtrade. Global Waste Trade Data Observatory, globalwastetrade.org, CC BY 4.0."].filter(Boolean).join(" ")}
// A story chart's rows as a data file: plain names in Excel, code names in CSV (GWTDown, download.js).
function scol(k){const t=String(k),R={year:["Year","year"],country:["Country","text"],supplier:["Exporter","text"],exporter:["Exporter","text"],importer:["Importer","text"],
    "income group":["Income group","text"],"recipient's income group":["Importer income group","text"],material:["Material","text"],role:["Role","text"],tonnes:["Net weight (tonnes)","t","net_weight_t"],
    share:["Share (%)","share","share_pct"],"India's share":["India's share (%)","share","india_share_pct"],study:["Study","text"],"place and year":["Place and year","text"],basis:["Basis","text"],type:["Type","text"]};
  if(R[t])return [k,...R[t]];
  let m=t.match(/^(.*), (tonnes|US\$ a tonne|US\$|%)( \(central estimate\))?$/);
  if(m){const u={"tonnes":"tonnes","US$ a tonne":"US$ per tonne","US$":"US$","%":"%"}[m[2]],f={"tonnes":"t","US$ a tonne":"usd","US$":"usd","%":"pct"}[m[2]];
    const base=(m[1].charAt(0).toUpperCase()+m[1].slice(1)).replace(/ \(([^)]+)\)/g,", $1")+(m[3]?", central estimate":"");return [k,`${base} (${u})`,f]}
  return [k,t.charAt(0).toUpperCase()+t.slice(1),"text"]}
function storySpec(k){const t0=chartTitle(k),[keys,rows]=ROWS[k](),o=chartParts(k),ys=[...new Set(rows.map(r=>r.year).filter(y=>y!=null))].sort();
  const yrs=ys.length?(ys.length>1?`${ys[0]} to ${ys[ys.length-1]}`:String(ys[0])):"";
  // the map and the high-income chart show one year on screen, but their files hold every year
  const t=(k==="ty-box"||k==="p-hic")&&ys.length>1?t0.replace(/, \d{4}( \(modelled\))?$/,"")+", "+yrs:t0;
  const v=/^Importers'/.test(o.rep)?1:/^Exporters'/.test(o.rep)?0:+S[k.startsWith("h-")?"hv":"pv"];
  const EACH={"h-mb":"One material","p-hic":"One year, exporter, material and the importer's income group","p-recv":"One year and receiving country","p-cards":"One receiving country and year",
    "ty-box":"One year and exporting country","t-from":"One exporting country","e-from":"One country and its role (sender or receiver)","x-from":"One country and its role (sender or receiver)","x-est":"One published estimate"};
  return {name:[PG==="home"?"overview":PG==="ewaste"?"e-waste":PG==="slag"?"slag-and-ash":PG,t.replace(/,? (resolved|importers'|exporters') reports?$/i,"").replace(/,? (\d{4} to \d{4}|\d{4})( \(modelled\))?$/,""),ys.length>1?`${ys[0]}-${ys[ys.length-1]}`:yrs,k==="x-est"?"":GWTDown.VIEW[v]],
    title:t,eachRow:EACH[k]||(keys[0]==="year"?"One year":"One row of the chart"),
    materials:o.mat,reporter:k==="x-est"?"Published estimates":o.rep.replace(/\.$/,"")+(o.rep==="Resolved reports."?": one value per route from the exporter's and importer's reports (reliability-weighted mean); where only one side reports, that report":""),
    filters:o.oth.join(" ").replace(/\.$/,"")||"None",years:yrs+(o.mod&&ys.includes(2026)?"; 2026 modelled from monthly returns, provisional":""),
    source:k==="x-est"?o.src:"UN Comtrade",link:()=>viewURL(k),cols:keys.map(scol),rows}}
const cardOf=k=>k==="p-cards"?document.getElementById("p-cards"):(document.getElementById(k)||document.body).closest(".card,.ty-card");
function chartTitle(k){if(k==="p-cards")return "Largest middle- and low-income receivers: plastic received by material";
  const c=cardOf(k),h=c&&c.querySelector("h2,h3");if(!h)return document.title;
  const t=[...h.childNodes].filter(n=>n.nodeType===3||n.tagName!=="SMALL").map(n=>n.textContent).join("").trim();
  return k==="ty-box"?`${t}, ${document.getElementById("ty-yr").textContent.replace("*"," (modelled)")}`:k==="p-hic"?`${t}, ${document.getElementById("sk-year").textContent}`:t}
GWTShare.page={
  title:chartTitle,
  link:k=>viewURL(k),
  async file(k,f){const t=chartTitle(k),base="gwt-"+GWTShare.slug(t);
    if(f==="csv"||f==="xlsx"){if(!ROWS[k])throw new Error("no rows");return GWTDown.make(storySpec(k),f)}
    const el=cardOf(k),ty=el.classList.contains("ty-card");
    const svg=GWTShare.domSVG(el,{note:chartNote(k),title:k==="p-cards"?t:null,skip:"button,input,select,.gwt-bar,.ctls,.sk-bar",collapse:".ctls,.sk-bar,.gwt-bar",mutedVar:ty?"--hero-muted":"--muted",bg:getComputedStyle(document.body).backgroundColor});
    return f==="svg"?[base+".svg",svg]:[base+".png",await GWTShare.svgToPNG(svg)]}};
function shareInit(){
  document.querySelectorAll("main.page .card,main.page .ty-card").forEach(c=>{if(c.querySelector(".gwt-bar"))return;
    const s=c.querySelector("svg.chart[id]"),k=s?s.id:c.querySelector("#ty-box")?"ty-box":c.querySelector("#h-mb")?"h-mb":null;if(!k)return;
    c.appendChild(GWTShare.bar(k,{formats:ROWS[k]?["png","svg","csv","xlsx"]:["png","svg"]}))});
  const pc=document.getElementById("p-cards");if(pc&&!pc.nextElementSibling?.classList.contains("gwt-bar"))pc.after(GWTShare.bar("p-cards",{label:"Save charts"}));
  document.querySelectorAll(".seg[data-k]").forEach(sg=>sg.addEventListener("click",()=>history.replaceState(null,"",viewURL())));
  GWTShare.arrive()}

const PG=document.body.dataset.page;
Promise.all([GWTData.fetch(`stories_${PG}.json`).then(r=>r.json()),PG==="tyres"?GWTData.fetch("world-110m.json").then(r=>r.json()):null,TEXT_READY,
  PG==="ewaste"?GWTData.fetch("grey_ewaste.json").then(r=>r.json()).catch(()=>null):null]).then(([d,w,,g])=>{D=d;W=w;G=g;if(window.GWTFoot)GWTFoot.data(d.built);show();shareInit()});
show();
