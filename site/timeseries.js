// The Explorer's Time series tab: Totals, Year by year, At a glance, Compare two years and Reporting coverage.
// Reads data/flows.json (HS 3915) or data/flows_<stream>.json: every route, every year, per view. Exporters' and
// importers' reports are filtered and drawn separately and never added together.
// The Explorer's control bar owns the material, count, reporter type, measure, routes, data gaps, Hong Kong and the
// selected country, and hands them over with GWTTS.set(); everything else sits in the tab's left-hand panel.
(function(){
const ROOT=document.getElementById("timeseries");if(!ROOT)return;
const $=s=>document.querySelector(s),$$=s=>[...ROOT.querySelectorAll(s)];
const {MCFG,POLY,PKEYS,GORD,HOME,claimKey,RMETH}=GWTC;
const andList=a=>a.length<2?a.join(""):a.slice(0,-1).join(", ")+" and "+a[a.length-1];
const GL=["H","U","M","L","N"];
const GC={H:"--g-hic",U:"--g-umc",M:"--g-lmc",L:"--g-lic",N:"--g-ns"};
const GN={H:"High income",U:"Upper-middle income",M:"Lower-middle income",L:"Low income",N:"Not classified"};
const SCHEMES={un:"UN regions",unsub:"UN sub-regions",wb:"World Bank regions",oecd2:"OECD members / non-OECD",oecd:"OECD regions"};
const REGPAL=["#4e79a7","#f28e2b","#59a14f","#e15759","#76b7b2","#edc948","#b07aa1","#ff9da7","#9c755f","#8cd17d","#499894","#d37295","#a0cbe8","#bab0ac","#86bcb6","#f1ce63"];
const VN=["exporters' reports","importers' reports","resolved reports"],VCOL=["--out","--in","--res"];
// Reporting coverage has no resolved view: it shows the exporters' side then.
const WV=()=>S.v===2?0:S.v;
const TOPS=[0,100,50,30,20,10,5,3,1];
const SHOWS=[12,24,48,96,200,0];
const MINS=[0,100,1e3,1e4,1e5,1e6,1e7];
const NONC=/nes$|^Areas|^Special Categories|^Free Zones|^Bunkers/;
const EVENTS=[["china",2018,"China import ban"],["bplas",2021,"Basel plastic amendments"],["bew",2025,"Basel e-waste amendments"],["eu",2026,"EU waste shipment rules"]];
const SPLITN={bs:"reported or imputed",rep:"reporter type",none:"",gp:"material group",mt:"material stream",sx:"exporter",rx:"importer",rg:"importer's income group",sg:"exporter's income group",rr:"importer's region",sr:"exporter's region"};
// Split by exporter or importer: the largest over the years shown, then the rest together.
const TOPN=10,CPAL=["#4e79a7","#f28e2b","#59a14f","#e15759","#76b7b2","#edc948","#b07aa1","#ff9da7","#9c755f","#a0cbe8"];
// Each chart's key for saving and sharing, its sub-tab and the address of that sub-tab.
const KEYSUB={T:"totals",E:"years",F:"glance",G:"compare",W:"coverage",S:"coverage",V:"coverage"};
const SUBHASH={totals:"time-series",years:"year-by-year",glance:"at-a-glance",compare:"compare-two-years",coverage:"reporting-coverage"};

// ---------- state ----------
// The tab's own choices come from the address (older Trends links are rewritten by trends.html); the Explorer's come
// through set().
const q=new URLSearchParams(location.search);
const toks=s=>(s||"").split(",").filter(t=>/^(c|g|r):/.test(t));
const pick=(v,ok,d)=>ok.includes(v)?v:d;
const OLDLINK=!q.has("tdir")&&location.hash==="#time-series";
const DEF={sch:"wb",ts:0,tr:0,from:[],to:[],split:"sx",ctype:"area",smooth:"off",ev:["china","bplas","bew","eu"],fdir:"both",hdir:"in",hrows:30,gdir:"out",gsort:"total",gshow:2,gmin:0,gscale:"own",cdir:"in",cgrp:"c",csort:"b",cn:20,cchart:"dumb",cscale:"lin"};
const S={...DEF,ptn:toks(new URLSearchParams(location.search).get("with")),groups:["plastic"],content:false,v:2,m:"t",res:"rel",incf:"all",imp:"1",basis:"split",hk:"cn",focus:null,tab:"totals",gq:"",
  sch:pick(q.get("tsch"),Object.keys(SCHEMES),"wb"),
  ts:Math.max(0,TOPS.indexOf(+q.get("ts"))),tr:Math.max(0,TOPS.indexOf(+q.get("tr"))),
  from:q.has("from")?toks(q.get("from")):DEF.from.slice(),to:q.has("to")?toks(q.get("to")):DEF.to.slice(),
  y0:+q.get("y0")||0,y1:+q.get("y1")||0,ya:+q.get("ya")||0,yb:+q.get("yb")||0,
  split:pick(q.get("split"),Object.keys(SPLITN),DEF.split),ctype:pick(q.get("ct"),["lines","area","bars","pct"],DEF.ctype),smooth:q.get("sm")==="on"?"on":"off",incn:q.get("incn")==="off"?"off":"on",wby:pick(q.get("cov"),["n","t","usd","pop"],"n"),
  ev:q.has("ev")?q.get("ev").split(",").filter(k=>EVENTS.some(e=>e[0]===k)):DEF.ev.slice(),
  fdir:pick(q.get("tfd"),["out","in","both"],"both"),
  hdir:pick(q.get("hdir"),["in","out"],"in"),gdir:pick(q.get("gdir"),["in","out"],"out"),cdir:pick(q.get("cdir"),["in","out"],"in"),cgrp:pick(q.get("cgrp"),["c","r","g"],"c")};
// The Explorer's material ticks: polymers, plastic scrap, each stream and the contents of a group's own shipments.
let PON=Object.fromEntries(PKEYS.map(k=>[k,true])),SCRAP=true,XHON={};const INOFF=new Set();
let X=null,STARTED=false,READY=false,VISIBLE=false,DIRTY=true,SIG="";

// ---------- helpers ----------
const css=n=>getComputedStyle(document.getElementById("tsview")||document.documentElement).getPropertyValue(n).trim();
const dark=()=>{const t=document.documentElement.dataset.theme;return t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches};
// Site rounding rule: whole numbers from 10 up, one decimal place below 10
const r10=n=>Math.abs(n)<9.95?n.toFixed(1):d3.format(",.0f")(n);
const pc10=f=>r10(f*100)+"%";
const fTn=v=>v>=1e6?r10(v/1e6)+" Mt":v>=1e3?d3.format(",.0f")(v/1e3)+" kt":d3.format(",.0f")(v)+" t";
const fUs=v=>v>=1e9?"US$"+r10(v/1e9)+" bn":v>=1e6?"US$"+r10(v/1e6)+" m":v>=1e3?"US$"+d3.format(",.0f")(v/1e3)+" k":"US$"+d3.format(",.0f")(v);
// US$ per tonne: value ÷ net weight of the same routes (both reported), shown where at least MINT tonnes were traded
// (the Explorer's Price minimum, 500 t unless the reader lowers it); elsewhere a gap. A price from under MFULL (500 t) is a
// small trade: faded and labelled. A ratio never stacks or adds: lines only, and groups (Other, regions) are their summed
// value ÷ summed tonnes.
const PPT=()=>S.m==="ppt",MFULL=GWTC.PMIN;let MINT=MFULL;
const pr=(u,t)=>t>0&&t>=MINT&&u>0?u/t:NaN;
const smallT=t=>t>0&&t<MFULL,SMALLT=`small trade, under ${MFULL} t`;
// a price, with 'small trade' after it when it comes from under 500 t
const fVs=(v,t)=>fV(v)+(PPT()&&v!=null&&!Number.isNaN(v)&&smallT(t)?` (${SMALLT})`:"");
const fPt=v=>"US$"+d3.format(",.0f")(v)+"/t";
const fV=v=>v==null||Number.isNaN(v)?"—":S.m==="usd"?fUs(v):PPT()?fPt(v):fTn(v);
const MNAME={t:"Tonnes",usd:"US$",ppt:"US$ per tonne"};
const fAx=v=>PPT()?(v>=1e3?d3.format("~g")(v/1e3)+" k":d3.format("~g")(v)):S.m==="usd"?(v>=1e9?d3.format("~g")(v/1e9)+" bn":v>=1e6?d3.format("~g")(v/1e6)+" m":v>=1e3?d3.format("~g")(v/1e3)+" k":d3.format("~g")(v)):(v>=1e6?d3.format("~g")(v/1e6)+" Mt":v>=1e3?d3.format("~g")(v/1e3)+" kt":d3.format("~g")(v)+" t");
const pct=d3.format("+.0%");
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const tip=$("#tip");
const showTip=(e,h)=>{tip.innerHTML=h;tip.hidden=false;let x=e.clientX+14,y=e.clientY+14;if(x>innerWidth-290)x=e.clientX-290;if(y>innerHeight-160)y=e.clientY-150;tip.style.left=x+"px";tip.style.top=y+"px"};
const hideTip=()=>tip.hidden=true;

// ---------- data ----------
// Each material file has its own country list; all are mapped onto one shared index.
let OECD={};
const D={codes:[],idx:new Map(),names:[],inc:[],regions:{},years:null,mats:{},nc:0,span:[0,0],modelled:[]};
// Disagreement scores for the reliability-weighted mean (pipeline/build_reliability.py).
let REL={scores:{},median:{}},RELP=null;
async function load(k){await RELP;if(D.mats[k])return;const r=await GWTData.fetch(k==="plastic"?"flows.json":`flows_${k}.json`);if(!r.ok)throw new Error(r.status);const d=await r.json();
  if(!D.years){D.years=d.years;D.modelled=d.modelled||[]}
  const map=d.codes.map((c,j)=>{let g=D.idx.get(c);if(g==null){g=D.codes.length;D.codes.push(c);D.idx.set(c,g);D.names.push(d.names[j]);D.inc.push(d.inc[j]);for(const sch in d.regions)(D.regions[sch]||(D.regions[sch]=[]))[g]=d.regions[sch][j]}return g});
  const remap=fl=>[0,1].map(v=>fl[String(v)].map(a=>{const o=Float64Array.from(a);for(let p=0;p<o.length;p+=4){o[p]=map[o[p]];o[p+1]=map[o[p+1]]}return o}));
  const F=remap(d.flows),FI=d.imputed?remap(d.imputed):[0,1].map(()=>d.years.map(()=>new Float64Array(0)));
  // reported_part[view][year]: [reporter, part filed, ...] for reporters whose routes were partly modelled that year
  const RPd=d.reported_part||{},P0=[0,1].map(v=>d.years.map((y,i)=>{const L=(RPd[String(v)]||[])[i]||[],m=new Map();for(let p=0;p<L.length;p+=2)m.set(map[L[p]],L[p+1]);return m}));
  D.mats[k]={F0:F,FI0:FI,P0};hkApply(D.mats[k]);
  D.nc=D.codes.length;D.nm=D.names.map(n=>n[1]);D.real=D.nm.map(n=>!NONC.test(n));if(S.hk==="cn"&&D.idx.has("344")){D.real[D.idx.get("344")]=false;if(D.idx.has("156"))D.nm[D.idx.get("156")]="China incl. Hong Kong"}D.incY=D.years.map((y,i)=>D.inc.map(s=>s[i]));
  const o=D.regions.oecd||[];D.regions.oecd2=D.codes.map((c,j)=>o[j]?(o[j].startsWith("OECD")?"OECD members":"Non-OECD"):"")}
// Hong Kong as part of China: its routes become mainland China's (each side's own reports summed), and
// routes between the two drop out.
function hkMerge(a,hi,ci){const m=new Map(),out=[];
  for(let p=0;p<a.length;p+=4){let ex=a[p],rc=a[p+1];if(ex===hi)ex=ci;if(rc===hi)rc=ci;if(ex===rc)continue;
    const key=ex*1e6+rc,j=m.get(key);if(j==null){m.set(key,out.length);out.push(ex,rc,a[p+2],a[p+3])}else{out[j+2]+=a[p+2];out[j+3]+=a[p+3]}}
  return Float64Array.from(out)}
function hkApply(M){const hi=D.idx.get("344"),ci=D.idx.get("156"),on=S.hk==="cn"&&hi!=null&&ci!=null;
  const f=L=>on?L.map(ys=>ys.map(a=>hkMerge(a,hi,ci))):L;M.F=f(M.F0);M.FI=f(M.FI0);M.hk=on?[hi,ci]:null;M.R={};M.RM={};
  // Hong Kong's part filed joins mainland China's, weighted by the tonnes each reported
  M.P=[0,1].map(v=>M.P0[v].map((mp,i)=>{if(!on||!(mp.has(hi)||mp.has(ci)))return mp;const a=M.F0[v][i];let th=0,tc=0;
    for(let p=0;p<a.length;p+=4){const rep=v===0?a[p]:a[p+1];if(rep===hi)th+=a[p+2];else if(rep===ci)tc+=a[p+2]}
    const o=new Map(mp);o.delete(hi);if(th+tc>0)o.set(ci,((mp.get(hi)??1)*th+(mp.get(ci)??1)*tc)/(th+tc));return o}));
  if(D.real&&hi!=null)D.real[hi]=!on&&!NONC.test(D.nm[hi]);if(D.nm&&ci!=null)D.nm[ci]=on&&hi!=null?"China incl. Hong Kong":D.names[ci][1]}
// Resolved routes for material k in year i, by the Resolve by method. Where only one side reports, that report is used.
// rel: a mean weighted towards the country whose reports agree more with its partners' (weight on the exporter =
// s(importer) / (s(exporter) + s(importer))); mean; imp or exp: that side's report; high: the mean plus the share of the
// gap that persists one way on that route (highcase files); max: the larger report.
let HC={};
async function loadHigh(){const ys=D.years.filter(y=>!(y in HC));if(!ys.length)return;
  await Promise.all(ys.map(y=>GWTData.fetch(`highcase_${y}.json`).then(r=>r.ok?r.json():{}).catch(()=>({})).then(o=>HC[y]=o)))}
function highMap(k,y){const o=HC[y]||{};if(k==="plastic"||PKEYS.includes(k))return (o.plastic||{}).routes||{};
  const h=HOME[k];if(o[h]&&o[h].hidden&&o[h].hidden[k])return o[h].hidden[k];for(const g in o)if(o[g].hidden&&o[g].hidden[k])return o[g].hidden[k];return {}}
// M.RM[key] holds each resolved route's modelled tonnes, in route order. With Hong Kong counted with China, trade with
// each is resolved on its own before the two are added (Ed, 2026-12-25), as in the Explorer's pairUp.
function resolvedArr(k,i){const M=D.mats[k],key=S.res+i;if(M.R[key])return M.R[key];
  const y=D.years[i],sc=REL.scores[y]||{},med=REL.median[y]??.5,sv=g=>sc[D.codes[g]]??med,hm=S.res==="high"?highMap(k,y):null;
  const x=M.F0[0][i],m=M.F0[1][i],idx=new Map(),P0=M.P0[0][i],P1=M.P0[1][i];let out=[],mo=[];
  for(let p=0;p<x.length;p+=4){idx.set(x[p]*1e6+x[p+1],out.length);out.push(x[p],x[p+1],x[p+2],x[p+3]);mo.push(x[p+2]*(1-(P0.get(x[p])??1)))}
  for(let p=0;p<m.length;p+=4){const j=idx.get(m[p]*1e6+m[p+1]),mm=m[p+2]*(1-(P1.get(m[p+1])??1));
    if(j==null){out.push(m[p],m[p+1],m[p+2],m[p+3]);mo.push(mm);continue}
    const xt=out[j+2],xu=out[j+3],mt=m[p+2],mu=m[p+3],mx=mo[j/4];let t,u,md;
    if(!(xt>0)||!(mt>0)){t=Math.max(xt,mt);u=Math.max(xu,mu);md=xt>=mt?mx:mm}
    else if(S.res==="rel"){const se=sv(m[p]),si=sv(m[p+1]),w=se+si>0?si/(se+si):.5;t=w*xt+(1-w)*mt;u=w*xu+(1-w)*mu;md=w*mx+(1-w)*mm}
    else if(S.res==="mean"||S.res==="high"){t=(xt+mt)/2;u=(xu+mu)/2;md=(mx+mm)/2;const f=hm?hm[D.codes[m[p]]+">"+D.codes[m[p+1]]]||0:0;if(f>0){const big=xt>=mt;t+=f*((big?xt:mt)-t);u+=f*((big?xu:mu)-u);md+=f*((big?mx:mm)-md)}}
    else{const im=S.res==="imp"||S.res==="max"&&mt>xt;t=im?mt:xt;u=im?mu:xu;md=im?mm:mx}
    out[j+2]=t;out[j+3]=u;mo[j/4]=md}
  if(M.hk){const a=[],b=[];for(let p=0;p<out.length;p+=4){a.push(out[p],out[p+1],out[p+2],out[p+3]);b.push(out[p],out[p+1],mo[p/4],0)}
    out=hkMerge(a,...M.hk);mo=hkMerge(b,...M.hk).filter((_,p)=>p%4===2)}
  M.RM[key]=Float64Array.from(mo);
  return M.R[key]=Float64Array.from(out)}

// ---------- materials ----------
// The streams counted, as on the Explorer: each selected group's own shipments and, when counting material content,
// its claims on material inside other groups' shipments. Each part of a stream sits in exactly one group's total.
let HS={},HON={};
const polyOn=()=>PKEYS.filter(k=>PON[k]),polyAll=()=>PKEYS.every(k=>PON[k]);
function buildHS(){HS={};HON={};
  for(const g of S.groups)for(const k in MCFG[g].hs){const h=MCFG[g].hs[k],vk=h.core?k:k+"-"+g;
    if(h.core)HS[vk]={n:h.n,codes:h.codes,f:100,core:true,src:h.src||"",own:g,sk:k,col:MCFG[g].col[k]};
    else if(S.content)HS[vk]={n:h.n,codes:h.codes,f:h.f,claim:true,src:h.src||"",own:g,sk:k,col:MCFG[g].col[k],np:h.np};
    else continue;
    HON[vk]={on:XHON[vk]!==false}}
  ATC.clear()}
const gsh=GWTC.defSh;
// Plastic scrap's parts (plastic, paper, metal, other non-plastic): their shares differ by polymer and year (GWTC.npOf),
// so these atoms give only the names and who counts each part.
const SATOM=GWTC.scrapAtoms("pother",9999);
const ATC=new Map(),atoms=k=>{if(k==="scrap")return SATOM;let a=ATC.get(k);if(!a){a=GWTC.atoms(k,gsh);ATC.set(k,a)}return a};
// Which selected group's total a part of stream k sits in, or null when it is not counted.
function ownerOf(k,a){const h=HOME[k]||null;
  if(!S.content)return h&&S.groups.includes(h)?h:null;
  for(const c of a.g){if(c===h||!S.groups.includes(c))continue;const o=HON[claimKey(k,c)];if(o&&o.on)return c}
  return h&&S.groups.includes(h)&&!INOFF.has(h+"|"+(a.t||a.n))?h:null}
const cntSh=vk=>{const s=HS[vk];if(s.np){const a=SATOM.find(a=>a.n===s.np);return S.content&&a&&ownerOf("scrap",a)===s.own?1:0}if(!S.content)return HOME[s.sk]===s.own?1:0;return d3.sum(atoms(s.sk),a=>ownerOf(s.sk,a)===s.own?a.f:0)};
const hasPlastic=()=>S.groups.includes("plastic");
// Plastic scrap: HS 3915 whole, or the ticked polymers, which split it and are never added to it. Counting material
// content, each polymer counts the share Plastics takes of it, year by year (weights as an array by year).
const scrapW=p=>D.years.map(y=>d3.sum(GWTC.scrapAtoms(p,y),a=>ownerOf("scrap",a)==="plastic"?a.f:0));
// With every polymer ticked, HS 3915 whole is weighted by each year's polymer mix, so the parts add up to whole shipments
// exactly (routes resolved polymer by polymer can add up to a little more than the routes resolved whole).
// The mix is the world's reported tonnes by polymer (exporters' and importers' reports, from the trend files).
let MIX=null,MIXP=null;
const loadMix=()=>MIXP||(MIXP=Promise.all(PKEYS.map(p=>GWTData.fetch(`trends_${p}.json`).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()})))
  .then(T=>{MIX={};T[0].years.forEach((y,i)=>{const t=T.map(d=>d3.sum(["0","1"],v=>d.world[v]?d.world[v].t[i]:0)),s=d3.sum(t);MIX[y]=t.map(x=>s>0?x/s:.25)})}).catch(e=>{MIXP=null;throw e}));
const polyMix=()=>MIX&&D.years?D.years.map(y=>MIX[y]||[.25,.25,.25,.25]):null;
const blendW=f=>{const m=polyMix();return D.years.map((y,i)=>d3.sum(PKEYS,(p,j)=>(m?m[i][j]:.25)*f(p,y)))};
const scrapY=(p,y)=>d3.sum(GWTC.scrapAtoms(p,y),a=>ownerOf("scrap",a)==="plastic"?a.f:0);
const scrapList=()=>!hasPlastic()||!SCRAP||!polyOn().length?[]:S.content?polyAll()?[["scrap","plastic",blendW(scrapY)]]:polyOn().map(k=>["poly-"+k,k,scrapW(k)]):polyAll()?[["scrap","plastic",1]]:polyOn().map(k=>["poly-"+k,k,1]);
// Paper or metal found in plastic scrap: HS 3915 at that part's share, by polymer mix and year.
const npList=vk=>{const s=HS[vk];return cntSh(vk)>0&&D.mats.plastic?[[vk,"plastic",blendW((p,y)=>GWTC.npOf(p,y)[s.np])]]:[]};
const wOn=w=>typeof w==="number"?w>1e-9:w.some(x=>x>1e-9);
// Counted streams as [id, data file key, weight (a number, or an array by year)].
const matList=()=>scrapList().filter(d=>wOn(d[2])).concat(Object.keys(HS).filter(vk=>HON[vk].on&&(HS[vk].np||D.mats[HS[vk].sk])).flatMap(vk=>HS[vk].np?npList(vk):[[vk,HS[vk].sk,cntSh(vk)]]).filter(d=>wOn(d[2])));
const grpOf=id=>id==="scrap"||id.startsWith("poly-")?"plastic":HS[id].own;
const idName=id=>id==="scrap"?"Plastic scrap":id.startsWith("poly-")?POLY[id.slice(5)].n:HS[id].n;
const idCodes=id=>id==="scrap"?"HS 3915":id.startsWith("poly-")?POLY[id.slice(5)].codes:HS[id].codes;
const idCol=id=>id==="scrap"?MCFG.plastic.col.scrap:id.startsWith("poly-")?POLY[id.slice(5)].col:HS[id].col||"#9aa7ad";
function setSpan(){const ml=matList(),has=D.years.map((y,i)=>ml.some(([,k])=>D.mats[k].F[0][i].length+D.mats[k].F[1][i].length>0));
  const a=has.indexOf(true),b=has.lastIndexOf(true);D.span=a<0?[0,D.years.length-1]:[a,b]}
let I0=0,I1=0,Y=[],N=0,LAST=0;
const sl=a=>Array.from(a.slice(I0,I1+1),v=>Number.isNaN(v)?null:v);
const name=j=>D.nm[j];
const regCol=nm=>{if(!nm||nm==="Other")return css("--g-ns");const all=[...new Set(D.regions[S.sch])].filter(Boolean).sort();return REGPAL[Math.max(0,all.indexOf(nm))%REGPAL.length]};
const evOn=()=>EVENTS.filter(e=>S.ev.includes(e[0]));

// OECD members in year i (by accession year).
const oecdMask=i=>{const y=D.years[i],m=new Uint8Array(D.nc);for(let j=0;j<D.nc;j++){const a=OECD[D.codes[j]];if(a!=null&&a<=y)m[j]=1}return m};
// Token → member mask for year i.
function mask(tokens,i){if(!tokens.length)return null;const m=new Uint8Array(D.nc);
  for(const t of tokens){const k=t[0];
    if(k==="c"){const j=D.idx.get(t.slice(2));if(j!=null)m[j]=1}
    else if(k==="g"){const g=t.slice(2),inc=D.incY[i];for(let j=0;j<D.nc;j++)if(inc[j]===g)m[j]=1}
    else{const p=t.indexOf(":",2),sch=t.slice(2,p),nm=t.slice(p+1),R=D.regions[sch];if(R)for(let j=0;j<D.nc;j++)if(R[j]===nm)m[j]=1}}
  return m}
// The country, region or group picked in the Explorer's bar.
// Split by is two choices, both kept in S.split: whose side (or materials, reporting, nothing), then the grouping.
const SIDES={sx:["ex","c"],sr:["ex","r"],sg:["ex","g"],rx:["rc","c"],rr:["rc","r"],rg:["rc","g"],gp:["mt","gp"],mt:["mt","mt"],rep:["rp","rep"],bs:["rp","bs"],none:["no",""]};
const LEV={ex:"c",mt:"gp",rp:"rep"},lkey=sd=>sd==="rc"?"ex":sd,bySide=()=>["ex","rc"].includes(SIDES[S.split][0]);
const splitOf=(sd,lv)=>sd==="no"?"none":lkey(sd)==="ex"?(sd==="ex"?"s":"r")+(lv==="c"?"x":lv):lv;
// Which of a picked country's trade counts. Split by exporters or importers on Totals, the split says so: exporters are
// those exporting to the country, importers those importing from it.
// A link made before 22 Dec 2026 (a picked country, no tdir=) keeps its own Exports / Imports / Both until the split is touched.
let OLDDIR=null;
const sideSets=()=>!!S.focus&&S.tab==="totals"&&bySide()&&OLDDIR!==S.focus.name;
const fdr=()=>sideSets()?(SIDES[S.split][0]==="ex"?"in":"out"):S.fdir;
function focusMask(){if(!S.focus)return null;const m=new Uint8Array(D.nc);for(const c of S.focus.codes){const j=D.idx.get(String(c));if(j!=null)m[j]=1}return m}

// One pass over the routes of view v with every filter applied.
function agg(v,lim,meas,pair){const NY=D.years.length,nc=D.nc,R=D.regions[S.sch],usd=(meas||S.m)==="usd",sk=S.split,doSplit=sk!=="rep"&&sk!=="none";
  const LW=x=>x==="U"||x==="M"||x==="L",FM=focusMask(),fd=fdr();
  const tot=new Float64Array(NY),ti=new Float64Array(NY),out=new Float64Array(nc*NY),inn=new Float64Array(nc*NY),split=new Map();
  const ml=matList();
  for(let i=I0;i<=I1;i++){const fm=mask(S.from,i),tm=mask(S.to,i),inc=D.incY[i],oe=S.incf==="oe"?oecdMask(i):null,PM=FM?mask(S.ptn,i):null;
   for(const [id,mk,w0] of ml){const w=typeof w0==="number"?w0:w0[i];if(!w)continue;for(const im of S.imp==="1"&&v!==2?[0,1]:[0]){const a=v===2?resolvedArr(mk,i):D.mats[mk][im?"FI":"F"][v][i];
    const RMa=v===2?D.mats[mk].RM[S.res+i]:null,Pm=v<2?D.mats[mk].P[v][i]:null,BS=S.basis;
    for(let p=0;p<a.length;p+=4){const e=a[p],r=a[p+1];
      if(fm&&!fm[e]||tm&&!tm[r])continue;
      if(FM&&!(fd!=="in"&&FM[e]&&(!PM||PM[r])||fd!=="out"&&FM[r]&&(!PM||PM[e])))continue;
      if(lim&&(lim.ex&&!lim.ex[e]||lim.rc&&!lim.rc[r]))continue;
      if(S.incf==="hl"&&!(inc[e]==="H"&&LW(inc[r])))continue;
      if(S.incf==="oe"&&!(oe[e]&&!oe[r]))continue;
      if(pair&&!(a[p+2]>0&&a[p+3]>0))continue;
      // the route's modelled part (fm), and what the Reported and modelled setting keeps of it
      const mfr=im?0:v===2?(a[p+2]>0?Math.min(1,RMa[p/4]/a[p+2]):0):1-(Pm.get(v===0?e:r)??1);
      const kb=BS==="all"||BS==="split"?1:BS==="imp"?im:im?0:BS==="rep"?1-mfr:mfr;if(!kb)continue;
      const val=(usd?a[p+3]*1000:a[p+2])*w*kb;if(!val)continue;
      tot[i]+=val;if(im)ti[i]+=val;out[e*NY+i]+=val;inn[r*NY+i]+=val;
      if(!doSplit)continue;
      if(sk==="bs"){for(const [bk,bv] of im?[["imp",val]]:[["rep",val*(1-mfr)],["imp",val*mfr]]){if(!bv)continue;let s=split.get(bk);if(!s){s=new Float64Array(NY);split.set(bk,s)}s[i]+=bv}continue}
      const key=sk==="mt"?id:sk==="gp"?grpOf(id):sk==="sx"?e:sk==="rx"?r:sk==="rg"?inc[r]:sk==="sg"?inc[e]:sk==="rr"?(R[r]||"Other"):(R[e]||"Other");
      let s=split.get(key);if(!s){s=new Float64Array(NY);split.set(key,s)}s[i]+=val}}}}
  return {tot,ti,out,inn,split}}
const series=(arr,j)=>{const NY=D.years.length;return Array.from(arr.slice(j*NY+I0,j*NY+I1+1),v=>Number.isNaN(v)?null:v)};
function limits(){if(!S.ts&&!S.tr)return null;const base=agg(S.v,null,PPT()?"t":S.m),NY=D.years.length;
  const top=(arr,n)=>{const s=[];for(let j=0;j<D.nc;j++){if(!D.real[j])continue;let t=0;for(let i=I0;i<=I1;i++)t+=arr[j*NY+i];if(t>0)s.push([j,t])}
    s.sort((a,b)=>b[1]-a[1]);const m=new Uint8Array(D.nc);s.slice(0,n).forEach(([j])=>m[j]=1);return m};
  return {ex:S.ts?top(base.out,TOPS[S.ts]):null,rc:S.tr?top(base.inn,TOPS[S.tr]):null}}
let A=[null,null,null];
// Every reporter type is needed only for Totals split by reporter type; the others use the chosen one.
function compute(){const lim=limits();A=[0,1,2].map(v=>v===S.v||S.split==="rep"?(PPT()?price(agg(v,lim,"t",true),agg(v,lim,"usd",true)):agg(v,lim)):null)}
// Prices from the tonnes (T) and value (U) of the same routes; T ranks and weights, as the largest by weight.
function price(T,U){const r=(t,u)=>{const o=new Float64Array(t.length);for(let i=0;i<t.length;i++)o[i]=pr(u[i],t[i]);return o},split=new Map();
  for(const [k,t] of T.split)split.set(k,r(t,U.split.get(k)||new Float64Array(t.length)));
  return {tot:r(T.tot,U.tot),out:r(T.out,U.out),inn:r(T.inn,U.inn),split,ti:new Float64Array(T.ti.length),T,U}}
const cur=()=>A[S.v];

// ---------- chart scaffolding ----------
function frame(el,H,m,pad=0){el.innerHTML="";const W=Math.max(300,el.clientWidth||600);
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${W} ${H}`);
  const st=pad?(W-m.l-m.r)/Math.max(N,1):0;
  const x=d3.scaleLinear().domain([Y[0],Math.max(LAST,Y[0]+1)]).range([m.l+st/2,W-m.r-st/2]);return {svg,W,H,m,x,st}}
function xticks(W){const step=N>12?(W<600?4:2):1;return Y.filter(v=>(v-Y[0])%step===0)}
function axes(f,y,fmt){const {svg,W,H,m,x}=f;
  GWTChart.y(svg,y,W-m.r,{ticks:6,fmt,at:m.l,gridFrom:m.l});
  GWTChart.x(svg,x,H-m.b,{values:xticks(W),fmt:d3.format("d"),minor:Y,span:[m.l,W-m.r]})}
function axisLabels(f,yl,xl){const {svg,H,m}=f;
  svg.append("text").attr("class","axl").attr("transform",`translate(16,${(m.t+H-m.b)/2}) rotate(-90)`).attr("text-anchor","middle").text(yl);
  if(xl)svg.append("text").attr("class","axl").attr("x",(m.l+f.W-m.r)/2).attr("y",H-6).attr("text-anchor","middle").text(xl)}
// The modelled years, hatched (named in the key), and the chosen events. Each event's line rises above the plot to
// its own row and ends in a dot, with its label beside the dot. Labels sit in as few rows as possible: none touching,
// none crossed by another event's line. A label goes right of its line if there is room, else left, else slides
// along its row with a short leader back to the dot. Rows are counted up from the plot. When even that cannot
// fit, each event gets a numbered marker (spread apart, with a short leader to its line) and the key names them.
const EV_RH=28,EV_GAP=36,EV_CLR=6;// row height, gap between labels in a row, clearance between a line and a label
function evPlace(it,W){// it: [{x,w}] in order of year; returns [{L,R,r}] or null
  const n=it.length;if(!n)return [];if(it.some(o=>o.w>W-8))return null;
  const cands=(o,slide)=>{const c=[],lo=2,hi=W-2-o.w;
    if(o.x+6<=hi)c.push([o.x+6,0]);if(o.x-6-o.w>=lo)c.push([o.x-6-o.w,1]);
    if(slide)for(let s=16;s<W;s+=16){const r=o.x+6+s,l=o.x-6-o.w-s;if(r<=hi)c.push([r,2+s/24]);if(l>=lo)c.push([l,2+s/24]);if(r>hi&&l<lo)break}
    return c.sort((a,b)=>a[1]-b[1])};
  // First beside the line only, in as few rows as possible; sliding along a row only when that cannot fit.
  for(const slide of [false,true]){const C=it.map(o=>cands(o,slide));
  for(let R=1;R<=n;R++){let best=null,bc=Infinity,nodes=0;const cur=[];
    const ok=(k,L,r)=>{const o=it[k],a=Math.min(o.x,L),b=Math.max(o.x,L+o.w);
      return cur.every((p,j)=>{const q=it[j];
        if(p.r===r&&a<p.b+EV_GAP&&p.a<b+EV_GAP)return false;// same row: apart
        if(r<p.r&&q.x>a-EV_CLR&&q.x<b+EV_CLR)return false;// this label under a higher event's line
        if(p.r<r&&o.x>p.a-EV_CLR&&o.x<p.b+EV_CLR)return false;// this event's line through a lower label
        return true})};
    const go=(k,cost)=>{if(cost>=bc||++nodes>60000)return;if(k===n){bc=cost;best=cur.map((p,j)=>({L:p.L,R:p.L+it[j].w,r:p.r}));return}
      for(const [L,c] of C[k])for(let r=0;r<R;r++){if(!ok(k,L,r))continue;const o=it[k];
        cur.push({L,r,a:Math.min(o.x,L),b:Math.max(o.x,L+o.w)});go(k+1,cost+c+r*.3);cur.pop()}};
    go(0,0);if(best)return best}}
  return null}
function evLayout(f,evs){const {svg,W,m,x}=f;
  const md=D.modelled.filter(y=>y>=Y[0]&&y<=LAST),band=md.length?[Math.max(m.l,x(md[0])-Math.max(f.st/2,x(md[0])-x(md[0]-.5))),Math.min(W-m.r,x(LAST)+f.st/2)]:null;
  const ev=(evs||[]).filter(e=>e[1]>=Y[0]&&e[1]<=LAST);
  const t=svg.append("g").attr("class","note"),wOf=s=>{const n=t.append("text").text(s),w=n.node().getComputedTextLength()||s.length*6.4;n.remove();return w};
  const it=ev.map(([,yr,l])=>({x:x(yr),w:wOf(`${l}, ${yr}`)}));t.remove();
  const lay=evPlace(it,W),num=!lay;let mk=[];
  if(num){mk=ev.map(([,yr],n)=>({x:x(yr),cx:x(yr),n}));const gap=19;
    for(let k=1;k<mk.length;k++)mk[k].cx=Math.max(mk[k].cx,mk[k-1].cx+gap);
    const over=mk.length?mk[mk.length-1].cx-(W-10):0;if(over>0)mk.forEach(o=>o.cx-=over);
    for(let k=mk.length-2;k>=0;k--)mk[k].cx=Math.min(mk[k].cx,mk[k+1].cx-gap)}
  const rows=num?(mk.length?1:0):lay.length?d3.max(lay,p=>p.r)+1:0,top=rows?(num?40:30+EV_RH*rows):22;
  return {rows,num,top,draw(){const {H}=f,g=svg.append("g").attr("class","note"),yb=r=>m.t-18-EV_RH*r,ly0=18;
    if(band){ensureHatch(svg);g.append("rect").attr("x",band[0]).attr("y",m.t).attr("width",Math.max(0,band[1]-band[0])).attr("height",H-m.t-m.b).attr("fill","url(#mhatch)").attr("stroke","none")}
    const dot=(cx,cy)=>g.append("circle").attr("cx",cx).attr("cy",cy).attr("r",2.6).style("fill",css("--muted")).style("stroke","none");
    if(num)for(const o of mk){
      g.append("path").attr("fill","none").attr("d",`M${o.cx},${ly0+4}L${o.x},${m.t-4}L${o.x},${H-m.b}`).style("stroke",css("--muted"));
      g.append("circle").attr("cx",o.cx).attr("cy",ly0-4).attr("r",8).style("fill",css("--muted")).style("stroke","none");
      g.append("text").attr("x",o.cx).attr("y",ly0).attr("text-anchor","middle").style("fill",css("--panel")).style("stroke","none").attr("font-weight",700).text(o.n+1)}
    else lay.forEach((p,k)=>{const o=it[k],y=yb(p.r),cy=y-4;
      g.append("line").attr("x1",o.x).attr("x2",o.x).attr("y1",cy).attr("y2",H-m.b);
      const side=p.L>o.x?1:-1,edge=side>0?p.L-3:p.R+3;
      if(Math.abs(edge-o.x)>4)g.append("line").attr("x1",o.x).attr("x2",edge).attr("y1",cy).attr("y2",cy);
      dot(o.x,cy);
      g.append("text").attr("x",side>0?p.L:p.R).attr("y",y).attr("text-anchor",side>0?"start":"end").text(`${ev[k][2]}, ${ev[k][1]}`)})},
    key(){return (num?ev.map(([,yr,l],n)=>`<span><b class="evn">${n+1}</b>${esc(l)}, ${yr}</span>`).join(""):"")+(band?`<span><i class="mhk"></i>Partly imputed</span>`:"")}}}
function hover(f,fn){const {svg,W,H,m,x}=f;const guide=svg.append("line").attr("stroke",css("--muted")).attr("y1",m.t).attr("y2",H-m.b).attr("opacity",0);
  svg.append("rect").attr("x",m.l).attr("y",m.t).attr("width",Math.max(0,W-m.l-m.r)).attr("height",H-m.t-m.b).attr("fill","transparent")
   .on("mousemove",e=>{const [px]=d3.pointer(e);const yr=Math.round(x.invert(px)),i=Y.indexOf(yr);if(i<0)return;guide.attr("x1",x(yr)).attr("x2",x(yr)).attr("opacity",.6);showTip(e,fn(i))})
   .on("mouseleave",()=>{guide.attr("opacity",0);hideTip()})}
function ensureHatch(svg){if(svg.select("#mhatch").size())return;
  svg.append("defs").html(`<pattern id="mhatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" style="stroke:var(--muted)" stroke-width=".8" opacity=".35"/></pattern>`)}
const empty=(el,lg)=>{el.innerHTML=`<div class="empty">No trade for this selection.</div>`;if(lg)lg.innerHTML=""};
// The y axis in a unit that suits the largest value, named in full on the axis label: each year's value is a flow, so per year.
function yUnit(mx){if(PPT())return mx>=1e5?[1e3,"US$ thousand per tonne"]:[1,"US$ per tonne"];
  if(S.m==="usd")return mx>=1e9?[1e9,"US$ billion per year"]:mx>=1e6?[1e6,"US$ million per year"]:mx>=1e3?[1e3,"US$ thousand per year"]:[1,"US$ per year"];
  return mx>=1e6?[1e6,"Million tonnes per year"]:mx>=1e3?[1e3,"Thousand tonnes per year"]:[1,"Tonnes per year"]}

// The key's series in aligned columns, read down then across: as many columns as fit the width.
const LG_SW=15,LG_GAP=22;
function lgFit(texts,avail,px){const n=texts.length,w=texts.map(t=>LG_SW+tw(t,px)+4);
  for(let c=Math.min(n,8);c>1;c--){const rows=Math.ceil(n/c),cols=Math.ceil(n/rows),cw=d3.range(cols).map(k=>d3.max(w.slice(k*rows,(k+1)*rows)));
    if(d3.sum(cw)+LG_GAP*(cols-1)<=avail)return {rows,cols,cw}}
  return {rows:n,cols:1,cw:[d3.max(w)||0]}}
function lgGrid(ser,avail){if(!ser.length)return "";const {rows,cols}=lgFit(ser.map(s=>s.n),avail,12);
  return `<div class="lgc" style="grid-template-rows:repeat(${rows},auto);grid-template-columns:repeat(${cols},max-content)">`+ser.map(s=>`<span><i style="background:${s.c}"></i>${lgName(s.n)}</span>`).join("")+`</div>`}
// A stream name's tag, such as '(used goods)', gets its pop-out (glossary.js) in the key.
const lgName=n=>{const m=String(n).match(/^(.*?) (\(.*\))$/),d=m&&window.GWTDef&&GWTDef.tag?GWTDef.tag(m[2]):"";return d?`${esc(m[1])} <span data-def="${d}" tabindex="0">${esc(m[2])}</span>`:esc(n)};
// ---------- totals ----------
// One flexible chart: the total split by reporter type, material, income group or region, as lines, stacked area,
// stacked bars or shares, with dated events.
const matShort=()=>S.groups.map(g=>MCFG[g].n).join(" + ")+(S.content?" (material content)":"");
// the materials in a sentence: "plastics", "plastics and paper and card", "5 materials"
// A group narrowed to some of its streams is named by those streams (GWTC.matPhrase): "used tyres", "12 materials and used tyres".
const matWords=content=>GWTC.matPhrase({groups:S.groups,full:g=>MCFG[g].n.toLowerCase(),has:()=>true,on:k=>!!(HON[k]&&HON[k].on),
  scrap:hasPlastic()?SCRAP:null,poly:polyAll()?true:polyOn(),content,claims:g=>Object.keys(HS).some(vk=>HS[vk].claim&&HS[vk].own===g&&HON[vk].on),many:3});
const matLow=()=>matWords(S.content).t+(S.content?" (material content)":"");
const cap1=t=>t.charAt(0).toUpperCase()+t.slice(1);
const focusTxt=()=>{const F=S.focus;if(!F)return "";return fdr()==="out"?` from ${F.name}`:fdr()==="in"?` to ${F.name}`:` to and from ${F.name}`};
const ptnTxt=()=>S.focus&&S.ptn.length?`${fdr()==="out"?" to ":fdr()==="in"?" from ":", trade with "}${placeTxt(S.ptn)}`:"";
const HLF=()=>S.from.join()==="g:H"&&[...S.to].sort().join()==="g:L,g:M,g:U";
const GW={H:"high-income",U:"upper-middle-income",M:"lower-middle-income",L:"low-income"};
const placeTxt=a=>{if(a.length&&a.every(t=>t[0]==="g"&&GW[t[2]])){const g=a.map(t=>t[2]).sort().join("");
    return (g==="LMU"?"middle- and low-income":andList(a.map(t=>GW[t[2]])))+" countries"}
  return a.length>3?a.length+" places":andList(a.map(t=>tokLabel(t)[0]))};
const routeTxt=()=>S.incf==="hl"||HLF()?" from high-income to middle- and low-income countries":S.incf==="oe"?" from OECD to non-OECD countries"
  :(S.from.length?" from "+placeTxt(S.from):"")+(S.to.length?" to "+placeTxt(S.to):"");
// A picked country whose income group (or OECD membership) changes over the years shown, on a route set by income
// group or by OECD: the years it sits on the route's exporting side are shaded, named in the key, and explained in a
// note the reader can switch off (Time series controls > Shaded years note).
const runTxt=ys=>{const r=[];for(const y of ys){const l=r[r.length-1];if(l&&y===l[1]+1)l[1]=y;else r.push([y,y])}
  return andList(r.map(([a,b])=>a===b?String(a):`${a}–${b}`))};
function incShade(){const F=S.focus;if(!F||F.codes.length!==1)return null;const j=D.idx.get(String(F.codes[0]));if(j==null)return null;
  let on,lab,kind;
  if(S.incf==="oe"){on=i=>!!oecdMask(i)[j];lab="in the OECD";kind="oe"}
  else if(S.incf==="hl"||HLF()){on=i=>D.incY[i][j]==="H";lab="high-income";kind="hl"}
  else{const gs=a=>a.filter(t=>t[0]==="g"&&GW[t[2]]),gf=gs(S.from),g=gf.length?gf:gs(S.to);if(!g.length)return null;
    const k=g.map(t=>t[2]);on=i=>k.includes(D.incY[i][j]);lab=placeTxt(g).replace(/ countries$/,"");kind="g"}
  const ys=Y.filter((y,k)=>on(I0+k));if(!ys.length||ys.length===N)return null;
  const nm=F.name,when=runTxt(ys);
  const note=kind==="hl"?`Shaded: years ${nm} was high-income (World Bank, by year): ${when}. In those years this route counts only ${nm}'s exports; in the other years only its imports from high-income countries.`
    :kind==="oe"?`Shaded: years ${nm} was an OECD member: ${when}. In those years this route counts only ${nm}'s exports; in the other years only its imports from OECD countries.`
    :`Shaded: years ${nm} was ${lab} (World Bank, by year): ${when}.`;
  return {ys,key:`${nm} ${lab}`,note}}
function drawShade(f,sh){const {svg,W,H,m,x}=f,st=N>1?x(Y[1])-x(Y[0]):40,g=svg.insert("g",":first-child").attr("data-k","incshade"),lw=[];
  for(const y of sh.ys){const l=lw[lw.length-1];if(l&&y===l[1]+1)l[1]=y;else lw.push([y,y])}
  for(const [a,b] of lw){const L=Math.max(m.l,x(a)-st/2),R=Math.min(W-m.r,x(b)+st/2);
    g.append("rect").attr("x",L).attr("y",m.t).attr("width",Math.max(0,R-L)).attr("height",H-m.t-m.b).style("fill",css("--ink")).style("opacity",.09).style("stroke","none");
    if(R-L-10>=tw(sh.key,11))g.append("text").attr("x",L+5).attr("y",m.t+13).style("fill",css("--muted")).style("font-size","11px").text(sh.key)}}
function totTitle(){const rep=S.split==="rep";
  return `${PPT()?"Price per tonne of "+matLow():cap1(matLow())} traded${routeTxt()}${focusTxt()}${ptnTxt()}${rep?", by reporter type":`, ${VN[S.v]}${S.split==="none"?"":", by "+SPLITN[S.split]}`}, ${Y[0]===LAST?Y[0]:Y[0]+"–"+LAST}${BTAG()}`}
// what the Explorer's Reported and modelled setting keeps
const BTAG=()=>({rep:" (reported only)",mod:" (rest of the year only)",imp:" (imputed only)"})[S.basis]||"";
const vkey=v=>["exporters_reports","importers_reports","resolved"][v];
// Split by reported, modelled or imputed (the Sankey's colours on the Explorer)
const BSN={rep:"Reported",mod:"Imputed",imp:"Imputed"},BSC={rep:"#4e79a7",mod:"#f28e2b",imp:"#bab0ac"};
function totSeries(){const rep=S.split==="rep";
  // w: the tonnes behind each price, so prices from small trades can be faded
  const W=(o,k)=>PPT()?sl(o.T[k]):null;
  if(rep)return [[0,"Exporters' reports"],[1,"Importers' reports"],[2,"Resolved"]].map(([v,n])=>({k:vkey(v),v,n,c:css(VCOL[v]),d:sl(A[v].tot),w:W(A[v],"tot")}));
  if(S.split==="none")return [{k:vkey(S.v),v:S.v,n:"Total",c:css(VCOL[S.v]),d:sl(cur().tot),w:W(cur(),"tot")}];
  // With US$ per tonne, series are ranked by tonnes and drawn where they have a price.
  const P=PPT(),sp=cur().split,wsp=P?cur().T.split:sp,inc=S.split[1]==="g",mt=S.split==="mt",gp=S.split==="gp",has=k=>!P||sl(sp.get(k)).some(v=>v!=null);
  if(S.split==="sx"||S.split==="rx"){const all=[...wsp.keys()].map(j=>({j,d:sl(sp.get(j)),t:d3.sum(sl(wsp.get(j)))})).filter(o=>o.t>0).sort((a,b)=>b.t-a.t);
    const top=all.filter(o=>D.real[o.j]&&has(o.j)).slice(0,TOPN),keep=new Set(top.map(o=>o.j)),restOf=L=>Y.map((yy,i)=>d3.sum(all,o=>keep.has(o.j)?0:sl(L.get(o.j))[i]));
    const rest=P?(u=>restOf(wsp).map((t,i)=>{const v=pr(u[i],t);return Number.isNaN(v)?null:v}))(restOf(cur().U.split)):restOf(sp);
    return top.map((o,n)=>({k:"c"+D.codes[o.j],n:name(o.j),c:CPAL[n%CPAL.length],d:o.d,w:P?sl(wsp.get(o.j)):null})).concat(d3.sum(rest)>0?[{k:"other",n:S.split==="sx"?"Other exporters":"Other importers",c:css("--g-ns"),d:rest,w:P?restOf(wsp):null}]:[])}
  const wt=k=>wsp.has(k)?d3.sum(sl(wsp.get(k))):0;
  if(S.split==="bs")return ["rep","mod","imp"].filter(k=>wt(k)>0&&has(k)).map(k=>({k,n:BSN[k],c:BSC[k],d:sl(sp.get(k)),w:P?sl(wsp.get(k)):null}));
  let keys=[...wsp.keys()].filter(k=>wt(k)>0&&has(k));
  keys=inc?GL.filter(g=>keys.includes(g)):mt?[...new Set(matList().map(d=>d[0]))].filter(k=>keys.includes(k)):gp?GORD.filter(k=>keys.includes(k)):keys.sort((a,b)=>(a==="Other")-(b==="Other")||wt(b)-wt(a));
  const col=k=>inc?css(GC[k]):mt?idCol(k):gp?GWTC.gcol(k):regCol(k),lab=k=>inc?GN[k]:mt?idName(k):gp?MCFG[k].n:k;
  return keys.map(k=>({k,n:lab(k),c:col(k),d:sl(sp.get(k)),w:P?sl(wsp.get(k)):null}))}
const TL={};// column names in words for the Totals download, by code name
function chartT(){const el=$("#cT"),lg=$("#lT");$("#hT").textContent=totTitle();
  const P=PPT(),rep=S.split==="rep",kind=rep||P?"lines":S.ctype,share=kind==="pct",ser=totSeries();
  ROWS.T=null;if(!ser.length||!d3.max(ser,s=>d3.max(s.d)))return empty(el,lg);
  {const u=unit(),cols=["year","modelled"].concat(rep?[]:["reporter_type"]);for(const k of Object.keys(TL))delete TL[k];
    const ck=s=>{if(rep||S.split==="none")return s.k+"_"+u;const c=GWTDown.part(s.n).replace(/-/g,"_");TL[c]=s.n;return c+"_"+u};
    const t0=A[0]&&sl(A[0].ti),t1=A[1]&&sl(A[1].ti),impc=rep&&S.imp==="1"&&!P;
    ROWS.T=()=>[cols.concat(ser.map(ck),impc?["imputed_in_exporters_reports_"+u,"imputed_in_importers_reports_"+u]:[]),
      Y.map((y,i)=>{const o={year:y,modelled:D.modelled.includes(y)?"yes":"",reporter_type:GWTDown.RT[S.v]};ser.forEach(s=>o[ck(s)]=rnd(s.d[i]));
        if(impc){o["imputed_in_exporters_reports_"+u]=rnd(t0[i]);o["imputed_in_importers_reports_"+u]=rnd(t1[i])}return o})]}
  const evs=evOn(),narrow=(el.clientWidth||600)<600,H=narrow?380:520;
  const endLab=kind==="lines"&&ser.length<=8,cv=S.smooth==="on"&&kind!=="bars"?d3.curveMonotoneX:GWTChart.curve;
  const m={l:narrow?58:74,r:endLab?(narrow?96:150):14,t:22,b:48};
  const f=frame(el,H,m,kind==="bars"?1:0),{svg,x,W}=f,EL=evLayout(f,evs);m.t=EL.top;
  // values on the axis in one unit
  let stacked=null,mx;
  if(kind==="lines")mx=d3.max(ser,s=>d3.max(s.d));
  else{const rows=Y.map((yr,i)=>Object.fromEntries(ser.map((s,j)=>[j,s.d[i]])));stacked=d3.stack().keys(ser.map((_,j)=>j)).offset(share?d3.stackOffsetExpand:d3.stackOffsetNone)(rows);mx=share?1:d3.max(stacked.at(-1),d=>d[1])}
  const gr=rep||S.split==="none"?greyRows():null,gs=gr?sl(A[S.v].tot):null,ghi=gr?Y.map((yy,i)=>gs[i]+gr[i].high_t):[];
  if(gr)mx=Math.max(mx,d3.max(ghi));
  const [dv,ul]=share?[1,"Percentage of the total"]:yUnit(mx||1);
  const y=d3.scaleLinear().domain([0,(mx||1)*(share?1:1.06)]).nice().range([H-m.b,m.t]);
  axes(f,y,share?d3.format(".0%"):v=>d3.format(",~r")(+(v/dv).toPrecision(6)));
  axisLabels(f,ul,"Year");
  EL.draw();
  const sh=incShade();if(sh){drawShade(f,sh);svg.select('[data-k="incshade"]').lower()}
  {const n=$("#nT"),c=$("#incctl"),show=!!sh&&S.incn==="on";if(c)c.hidden=!sh;if(n){n.hidden=!show;n.textContent=show?sh.note:""}}
  if(gr){const c=css("--res"),at=k=>Y.map((yy,i)=>gs[i]+gr[i][k]),lo=at("low_t"),mid=at("central_t");
    const g=svg.append("g").attr("data-k","grey");g.append("title").text("Estimate, not customs records: the Global E-waste Monitor's method (Baldé et al. 2022). Exports of electrical goods from high-income countries priced far below normal, scaled so that 2019 matches its 3.3 Mt, of which 33 to 70% is e-waste. The band is that range, added to the customs records.");
    g.append("path").attr("fill",c).attr("opacity",.16).attr("stroke","none").attr("d",d3.area().x((d,i)=>x(Y[i])).y0((d,i)=>y(lo[i])).y1((d,i)=>y(ghi[i])).curve(cv)(Y));
    g.append("path").attr("fill","none").attr("stroke",c).attr("stroke-width",1.4).attr("stroke-dasharray","2 4").attr("d",d3.line().x((d,i)=>x(Y[i])).y((d,i)=>y(mid[i])).curve(cv)(Y));
    const R0=ROWS.T;ROWS.T=()=>{const [h,r]=R0();return [h.concat(["ewaste_as_used_goods_low_t","ewaste_as_used_goods_central_t","ewaste_as_used_goods_high_t"]),r.map((o,i)=>({...o,ewaste_as_used_goods_low_t:gr[i].low_t,ewaste_as_used_goods_central_t:gr[i].central_t,ewaste_as_used_goods_high_t:gr[i].high_t}))]}}
  if(kind==="lines"){
    if(rep&&S.imp==="1"&&S.v!==2&&!P){const s=ser[S.v].d,ti=sl(A[S.v].ti);ensureHatch(svg);
      svg.append("path").attr("fill","url(#mhatch)").attr("stroke","none").attr("d",d3.area().x((d,i)=>x(Y[i])).y0((d,i)=>y(s[i]-ti[i])).y1(d=>y(d)).curve(cv)(s))}
    const DASH=["","5 4","1.5 3.5"],em=s=>!rep||s.v===S.v;
    // each line ends at its last year with a value (a price can stop short of the last year)
    const li=s=>{let i=N-1;while(i>0&&s.d[i]==null)i--;return i};
    const ends=ser.filter(s=>s.d[li(s)]!=null).map(s=>({j:ser.indexOf(s),y:y(s.d[li(s)])})).sort((a,b)=>a.y-b.y);for(let k=1;k<ends.length;k++)if(ends[k].y-ends[k-1].y<14)ends[k].y=ends[k-1].y+14;
    const ly=Object.fromEntries(ends.map(e=>[e.j,e.y]));
    // a price from a small trade (under 500 t): the line through it faded, the full line only between other prices
    const smOf=s=>s.d.map((v,i)=>P&&v!=null&&!!s.w&&smallT(s.w[i]));
    ser.map((s,j)=>[s,j]).sort((a,b)=>em(a[0])-em(b[0])).forEach(([s,j])=>{const sm=smOf(s),anySm=sm.some(Boolean);
      const path=def=>svg.append("path").attr("fill","none").attr("stroke",s.c).attr("stroke-width",em(s)?(rep?3:2.4):1.6).attr("opacity",em(s)?1:.6).attr("stroke-dasharray",em(s)?null:DASH[s.v]).attr("stroke-linecap","round")
        .attr("stroke-linejoin","round").attr("d",d3.line().defined(def).x((d,i)=>x(Y[i])).y(d=>y(d)).curve(cv)(s.d));
      if(anySm)path(d=>d!=null).attr("stroke-opacity",.35);
      path((d,i)=>d!=null&&!sm[i]);
      if(em(s)&&N>1){GWTChart.dots(svg,s.d.map((v,i)=>[Y[i],sm[i]?null:v]),x,y,s.c,{r:(rep?3:2.4)/2+(N>24?2:2.6)});
        if(anySm)svg.append("g").attr("fill-opacity",.35).selectAll("circle").data(s.d.map((v,i)=>[v,i]).filter(d=>sm[d[1]])).join("circle").attr("cx",d=>x(Y[d[1]])).attr("cy",d=>y(d[0])).attr("r",(rep?3:2.4)/2+(N>24?2:2.6)).attr("fill",s.c)}
      const e=li(s);if(s.d[e]==null)return;
      svg.append("circle").attr("cx",x(Y[e])).attr("cy",y(s.d[e])).attr("r",3.5).attr("fill",s.c).attr("fill-opacity",sm[e]?.35:null);
      if(endLab)svg.append("text").attr("class","lbl").attr("x",x(Y[e])+8).attr("y",ly[j]+4).attr("fill",s.c).attr("font-weight",rep&&s.v===S.v?700:null).attr("data-def",rep&&s.v===2?"res":null).text(narrow&&s.n.length>14?s.n.slice(0,13)+"…":s.n)});
    const s0=rep?ser[S.v].d:ser.length===1?ser[0].d:null;
    if(s0&&N>2){const pk=d3.maxIndex(s0);if(s0[pk])svg.append("text").attr("class","lbl").attr("x",Math.max(m.l+60,Math.min(x(Y[pk]),W-m.r-60))).attr("y",y(s0[pk])-10).attr("text-anchor","middle").attr("fill",css("--ink")).text("Peak "+fV(s0[pk])+", "+Y[pk])}}
  else if(kind==="bars"){const bw=Math.max(2,Math.min(40,f.st*.72));
    stacked.forEach((L,j)=>svg.append("g").selectAll("rect").data(L).join("rect").attr("x",(d,i)=>x(Y[i])-bw/2).attr("width",bw).attr("y",d=>y(d[1])).attr("height",d=>Math.max(0,y(d[0])-y(d[1]))).attr("fill",ser[j].c))}
  else stacked.forEach((L,j)=>svg.append("path").attr("fill",ser[j].c).attr("opacity",.9).attr("stroke",css("--panel")).attr("stroke-width",.5)
    .attr("d",d3.area().x((d,i)=>x(Y[i])).y0(d=>y(d[0])).y1(d=>y(d[1])).curve(cv)(L)));
  const t0=A[0]&&sl(A[0].ti),t1=A[1]&&sl(A[1].ti);
  const all=P?sl(cur().tot):null;
  hover(f,i=>{const tot=P?all[i]:d3.sum(ser,s=>s.d[i]),fs=d3.format(".0%");
    return `<b>${Y[i]}${D.modelled.includes(Y[i])?" (partly imputed)":""}</b>${rep?"":" · "+VN[S.v]}<br>`+ser.slice().reverse().filter(s=>s.d[i]).map(s=>`<span style="color:${s.c}">■</span> ${esc(s.n)}: ${fVs(s.d[i],s.w?s.w[i]:0)}${!P&&!rep&&ser.length>1&&tot?` (${fs(s.d[i]/tot)})`:""}`).join("<br>")
      +(!rep&&ser.length>1?`<br>${P?"All":"Total"}: ${fV(tot)}`:"")+(rep&&S.imp==="1"&&S.v!==2&&[t0,t1][S.v][i]?`<br>of which imputed ${fV([t0,t1][S.v][i])}`:"")
      +(gr?`<br>E-waste shipped as used goods, estimate: ${fV(gr[i].low_t)} to ${fV(gr[i].high_t)}`:"")});
  const anySmall=P&&ser.some(s=>s.w&&s.d.some((v,i)=>v!=null&&smallT(s.w[i])));
  lg.innerHTML=(endLab?"":lgGrid(ser,lg.clientWidth||el.clientWidth||600))
    +(anySmall?`<span><i style="background:var(--muted);opacity:.35"></i>Faded: ${SMALLT}</span>`:"")
    +(gr?`<span><i style="background:var(--res);opacity:.3"></i>With e-waste shipped as used goods (estimate)</span>`:"")+EL.key()
    +(sh?`<span><i style="background:var(--ink);opacity:.18"></i>${esc(sh.key)}</span>`:"")}
// The Global E-waste Monitor's estimate of e-waste shipped as used goods, added as a band to the
// world total of e-waste in whole tonnes. It has no routes, so any filter or other material hides it.
const EWK=["eprec","epcb","weee","weeeo"];
function greyRows(){if(!GREY||S.m!=="t"||S.content||S.groups.join()!=="ewaste"||!EWK.every(k=>!HON[k]||HON[k].on)||S.from.length||S.to.length||S.focus||S.ts||S.tr||S.incf!=="all")return null;
  const by=new Map(GREY.years.map(r=>[r.year,r]));if(!Y.every(y=>by.has(y)))return null;return Y.map(y=>by.get(y))}

// ---------- year by year ----------
// Heatmap ramp: pale sand to teal to deep navy in light; the reverse journey in dark.
const RAMP_L=["#f6efd9","#cfe6c9","#7cc4b9","#2a8f9a","#1d5878","#1b2b4f"];
const RAMP_D=["#16222b","#1f4552","#22737c","#3aa59a","#93d3a8","#f1eab0"];
function chartE(){const el=$("#cE");el.innerHTML="";const P=PPT(),ramp=dark()?RAMP_D:RAMP_L,side=o=>S.hdir==="in"?o.inn:o.out,arr=side(cur()),warr=P?side(cur().T):arr;
  $("#hE").textContent=`${S.hdir==="in"?"Importers":"Exporters"} of ${matLow()}${routeTxt()}${routeTxt()?",":""} year by year${PPT()?", price per tonne":""}, ${VN[S.v]}${BTAG()}`;$("#hrv").textContent=S.hrows;
  const top=d3.range(D.nc).filter(j=>D.real[j]).map(j=>({j,s:series(arr,j),w:series(warr,j),t:d3.sum(series(warr,j))})).filter(d=>d.t>0&&d.s.some(v=>v>0)).sort((a,b)=>b.t-a.t).slice(0,S.hrows);
  ROWS.E=null;if(!top.length)return empty(el,$("#lE"));
  ROWS.E=()=>wide(top,S.hdir==="in"?"receiver":"sender");
  const m={l:150,r:8,t:6,b:24},cw=Math.max(18,Math.min(64,((el.clientWidth||560)-m.l-m.r)/N)),ch=18,W=m.l+cw*N+m.r,H=m.t+ch*top.length+m.b;
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${W} ${H}`).style("min-width",Math.min(W,m.l+18*N+m.r)+"px").style("max-width",W+"px");
  const mx=d3.max(top,d=>d3.max(d.s))||1,lo=P?Math.max(1,Math.min(mx/2,d3.min(top,d=>d3.min(d.s.filter(v=>v>0))))):Math.max(1,mx/2000);
  const col=d3.scaleSequentialLog(d3.interpolateRgbBasis(ramp)).domain([lo,mx]).clamp(true);
  const verb=S.hdir==="in"?"imported":"exported";
  top.forEach((d,r)=>{svg.append("text").attr("x",m.l-8).attr("y",m.t+r*ch+ch/2+4).attr("text-anchor","end").attr("class","lbl").attr("fill","var(--ink)").style("font-weight",500).text(name(d.j).length>22?name(d.j).slice(0,21)+"…":name(d.j));
    svg.append("g").selectAll("rect").data(d.s.map((v,i)=>({v,i}))).join("rect").attr("x",p=>m.l+p.i*cw+1).attr("y",m.t+r*ch+1).attr("width",cw-2).attr("height",ch-2).attr("rx",2)
      .attr("fill",p=>p.v>0?col(p.v):"var(--raise)").attr("fill-opacity",p=>P&&p.v>0&&smallT(d.w[p.i])?.35:null).on("mousemove",(e,p)=>showTip(e,`<b>${esc(name(d.j))}</b>, ${Y[p.i]}<br>${fVs(p.v,d.w[p.i])} ${verb} (${VN[S.v]})`)).on("mouseleave",hideTip)});
  const smE=P&&top.some(d=>d.s.some((v,i)=>v>0&&smallT(d.w[i])));
  Y.forEach((yr,i)=>{if((yr-Y[0])%2===0||N<8)svg.append("text").attr("x",m.l+i*cw+cw/2).attr("y",H-8).attr("text-anchor","middle").attr("fill","var(--muted)").style("font-family","var(--mono)").style("font-size","11px").text("’"+String(yr).slice(2))});
  $("#lE").innerHTML=`<span>${fV(lo)}</span><span class="ramp" style="background:linear-gradient(90deg,${ramp.join(",")})"></span><span>${fV(mx)}</span><span>${P?`US$ per tonne, ${S.hdir==="in"?"imports":"exports"}`:`${MNAME[S.m]} ${verb} each year`}</span>${smE?`<span><i style="background:var(--muted);opacity:.35"></i>Faded: ${SMALLT}</span>`:""}`}

// ---------- reporting coverage ----------
// Coverage is about reporting, so it counts whole shipments of the streams ticked in the Explorer's bar, by HS code as
// traded, whatever the count or measure. One file per stream: completeness.json for plastic scrap (HS 3915),
// completeness_hs_<stream>.json for the others and for each polymer; completeness_hs.json lists them, with the
// economies counted each year. covJoin adds the ticked streams up; WR is the result, WK the streams it holds.
let WR=null,WY=null,REC=null,WK=null,WIDX=null;const WRS={};
// The streams counted, as [name, codes, file]: the ticked groups' own streams, plastic scrap whole or by ticked polymer.
const wList=()=>{const L=!hasPlastic()||!SCRAP?[]:polyAll()?[["Plastic scrap","HS 3915","completeness"]]:polyOn().map(k=>[POLY[k].n,POLY[k].codes,"completeness_hs_"+k]);
  for(const g of S.groups)for(const k in MCFG[g].hs){const h=MCFG[g].hs[k];if(h.core&&HOME[k]===g&&HON[k]&&HON[k].on)L.push([h.n,h.codes.replace(/, \d+% counted.*$/,""),"completeness_hs_"+k])}
  return L};
const wKey=()=>wList().map(d=>d[2]).join();
// The selection in words, without the material content count: "13 materials", or one stream with its codes.
const wNoun=()=>matWords(false).t;
const wName=()=>{const L=wList();return L.length===1?`${L[0][0]}, ${L[0][1]}`:cap1(wNoun())};
const wMat=()=>{const n=S.groups.map(g=>MCFG[g].n).join(" + "),L=wList().map(([a,c])=>`${a} (${c})`);return `${L.length===1?"":n+": "}${L.join(", ")}. Whole shipments as reported.`};
// Adds the streams' files up. An economy reported its exports when it filed them for at least one of the streams, and the
// same for its imports; its size is the sum over the streams, and its people count once. base: completeness_hs.json.
// Statuses: 0 neither, 1 exports only, 2 imports only, 3 both.
function covJoin(base,files){const Z=()=>[],NY=base.years.length,add=(a,b)=>a==null?b:b==null?a:a+b,E=base.economies;
  const out={years:base.years,universe:Z(),both:Z(),x_only:Z(),m_only:Z(),none:Z(),unsized:Z(),partial:Z(),sources:Z(),nonrep:{0:Z(),1:Z()},names:{},groups:{},
    size:{},size_imputed:{},partner_only_t:{},named_only_t:{},total_t:{},built_t:{0:{},1:{}},source_names:Object.assign({},...files.map(f=>f.source_names))};
  for(const c in E){out.names[c]=E[c].slice(0,3);out.groups[c]=E[c][3]}
  const sum=g=>base.years.map((y,i)=>files.reduce((a,f)=>add(a,(g(f)||[])[i]),null));
  for(const v of [0,1]){out.partner_only_t[v]=sum(f=>f.partner_only_t[v]);out.total_t[v]=sum(f=>f.total_t[v]);
    // the part of partner_only_t with an economy counted here; the rest is with a partner not named, such as 'Areas, nes'
    out.named_only_t[v]=base.years.map((y,i)=>files.reduce((a,f)=>{if(f.universe[i]==null)return a;const R=f.rows[i];let t=0;for(let p=4+v;p<R.length;p+=6)t+=R[p];return add(a,t)},null));
    for(const k in files[0].built_t[v])out.built_t[v][k]=sum(f=>f.built_t[v][k])}
  for(const m of ["t","usd"])out.size_imputed[m]=sum(f=>f.size_imputed[m]);
  for(const m of ["t","usd","pop"])out.size[m]={both:Z(),one:Z(),none:Z()};
  for(let i=0;i<NY;i++){
    const on=files.filter(f=>f.universe[i]!=null),src=files.map(f=>f.sources[i]).filter(Boolean),nat={},ms=new Set();
    for(const s of src){(s.months||[]).forEach(x=>ms.add(x));for(const k in s.national||{})nat[k]=[...new Set((nat[k]||[]).concat(s.national[k]))].sort((a,b)=>a-b)}
    out.sources.push({modelled:src.some(s=>s.modelled),months:[...ms].sort((a,b)=>a-b),modelled_share:Math.max(0,...src.map(s=>s.modelled_share||0)),flows_known:src.every(s=>s.flows_known),national:nat});
    if(!on.length){for(const k of ["universe","both","x_only","m_only","none","unsized"])out[k].push(null);
      for(const m in out.size)for(const k in out.size[m])out.size[m][k].push(null);
      out.partial.push([]);out.nonrep[0].push([]);out.nonrep[1].push([]);continue}
    const M=new Map(base.universe[i].map(c=>[c,[0,0,0,0,0]]));// status, tonnes, US$, partners' records of its exports and of its imports
    for(const f of on){const a=f.rows[i];for(let p=0;p<a.length;p+=6){let o=M.get(a[p]);if(!o)M.set(a[p],o=[0,0,0,0,0]);
      o[0]|=a[p+1];for(let j=1;j<5;j++)o[j]+=a[p+1+j]}}
    // Sudan filed under an old code to 2011: its people count once, with the code listed last
    const hold=new Map();for(const c of M.keys())hold.set(E[c][0],c);
    const n=[0,0,0,0],sz={t:[0,0,0],usd:[0,0,0],pop:[0,0,0]},part=[],nr=[[],[]];let un=0;
    for(const [c,o] of M){const st=o[0],k=st===3?0:st?1:2,pop=hold.get(E[c][0])===c?E[c][4][i]:0,g=E[c][3][i];n[st]++;
      sz.t[k]+=o[1];sz.usd[k]+=o[2];sz.pop[k]+=pop;if(!st&&!o[1]&&!o[2])un++;
      if(st!==3)part.push([String(c),st,o[1],o[2],pop]);
      if(!(st&1))nr[0].push([String(c),o[3],g]);if(!(st&2))nr[1].push([String(c),o[4],g])}
    out.universe.push(M.size);out.none.push(n[0]);out.x_only.push(n[1]);out.m_only.push(n[2]);out.both.push(n[3]);out.unsized.push(un);
    for(const m in sz)["both","one","none"].forEach((k,j)=>out.size[m][k].push(sz[m][j]));
    const nm=c=>E[c][1];part.sort((a,b)=>b[2]-a[2]||nm(a[0]).localeCompare(nm(b[0])));out.partial.push(part);
    nr.forEach((L,v)=>out.nonrep[v].push(L.sort((a,b)=>b[1]-a[1]||nm(a[0]).localeCompare(nm(b[0])))))}
  return out}
// end covJoin
const getJ=async f=>{const r=await GWTData.fetch(f+".json");if(!r.ok)throw new Error(r.status);return r.json()};
// Loads the ticked streams' files and adds them up; null when nothing is ticked.
async function loadWR(){const k=wKey();if(WR&&WK===k)return WR;if(!k){WR=null;WK=k;return null}
  const fs=k.split(",");await Promise.all([loadREC(),WIDX?0:getJ("completeness_hs").then(o=>WIDX=o),...fs.map(f=>WRS[f]?0:getJ(f).then(o=>WRS[f]=o))]);
  if(wKey()!==k)return loadWR();
  if(WK!==k||!WR){WR=covJoin(WIDX,fs.map(f=>WRS[f]));WK=k}return WR}
// Labels, pop-outs, methods and sources of the Reporting coverage tab: content/records.json, edited at /admin.
async function loadREC(){if(REC)return REC;let j={};try{const r=await fetch("content/records.json",{cache:"no-cache"});if(r.ok)j=await r.json()}catch(e){}
  REC={j,term:{},method:{}};for(const t of j.terms||[])REC.term[t.key]=t;for(const t of j.methods||[])REC.method[t.key]=t;
  if(window.GWTDef)for(const [g,o] of [["t",REC.term],["m",REC.method]])for(const k in o)GWTDef.add(`rec-${g}-${k}`,()=>`<b>${esc(o[k].name)}</b><p>${esc(o[k].what||"")}</p>`);
  return REC}
const WTERM={both:"Reported both exports and imports",one:"Reported exports or imports only",none:"Reported neither",importer_only:"Trade reported by the importer only",exporter_only:"Trade reported by the exporter only",unnamed:"Partner not named"};
const tName=k=>(REC&&REC.term[k]&&REC.term[k].name)||WTERM[k];
const tChip=(k,sw)=>`<span><i style="${sw}"></i><span${REC&&REC.term[k]?` data-def="rec-t-${k}" tabindex="0"`:""}>${esc(tName(k))}</span></span>`;
const oneSide=()=>WV()?"exporter_only":"importer_only";
// ---------- how each economy is sized ----------
// Economies counts them; Quantity traded, Value and Population weigh each by its exports plus imports (its own reports,
// or imputed where it filed none) or by its people, as a percentage of all economies (WR.size).
const WSIZE={n:["Economies","Number of economies","","economies"],t:["Quantity traded","Percentage of quantity traded (%)","by quantity traded","quantity traded"],
  usd:["Value","Percentage of value traded (%)","by value traded","value traded"],pop:["Population","Percentage of population (%)","by population","population"]};
const wBy=()=>WR&&!WR.size?"n":S.wby;
const wSum=(W0,m,i)=>m==="n"?W0.universe[i]:W0.size[m].both[i]+W0.size[m].one[i]+W0.size[m].none[i];
// both, one and neither in year i: counts, or parts of 1
function wParts(W0,m,i){if(m==="n")return [W0.both[i],W0.x_only[i]+W0.m_only[i],W0.none[i]];
  const t=wSum(W0,m,i);return ["both","one","none"].map(k=>t?W0.size[m][k][i]/t:0)}
const pcS=f=>!f?"0%":f<.0005?"<0.1%":f<1&&f>=.995?">99%":pc10(f);
const fPop=v=>v>=1e9?r10(v/1e9)+" billion":v>=1e6?r10(v/1e6)+" million":d3.format(",.0f")(v);
// The switch above the chart: its labels, and the pop-out of the choice made, come from content/records.json.
function wSizes(){const L=(REC&&REC.j.sizes)||[],of=k=>L.find(o=>o.key===k),h=$("#wbyh");
  $$('[data-k="wby"] button').forEach(b=>b.textContent=(of(b.dataset.v)||{}).name||WSIZE[b.dataset.v][0]);
  h.textContent=(REC&&REC.j.sizes_title)||"Measured by";
  if(window.GWTDef&&L.length&&!h.dataset.def){h.dataset.def="rec-size";h.tabIndex=0;
    GWTDef.add("rec-size",()=>{const o=of(S.wby)||{};return `<b>${esc(o.name||"")}</b>${String(o.what||"").split(/\n\s*\n/).map(t=>`<p>${esc(t)}</p>`).join("")}`})}}
// The months a year in progress has returns for ("January to November 2026"), or "" for a year with all twelve.
function partYear(W0,i){const s=(W0.sources||[])[i],ms=s&&s.modelled?s.months||[]:[];if(!ms.length||ms.length>11)return "";
  const mn=k=>new Date(2000,k-1,1).toLocaleString("en-GB",{month:"long"}),a=Math.min(...ms),b=Math.max(...ms);return `${a===b?"":mn(a)+" to "}${mn(b)} ${W0.years[i]}`}
function chartW(){const el=$("#cW"),key=wKey();$("#p-oneside").hidden=!key;
  if(!key){WR=null;WK=key;$("#hW").textContent="Reporting coverage";$("#wlist").innerHTML="";$("#p-built").hidden=$("#p-sources").hidden=true;return empty(el,$("#lW"))}
  if(!WR||WK!==key){loadWR().then(()=>VISIBLE&&S.tab==="coverage"&&chartW()).catch(()=>empty(el));return}
  $("#hW").textContent=TITLE.W();wSizes();
  const W0=WR,yrs=W0.years.filter((y,i)=>W0.universe[i]!=null&&inYrs(y)),ix=y=>W0.years.indexOf(y);
  if(!yrs.length)return empty(el,$("#lW"));
  if(!yrs.includes(WY))WY=yrs.at(-1);
  const share=y=>oneShare(W0,ix(y)),part=y=>partYear(W0,ix(y)),pt=yrs.map(part).find(Boolean);
  const by=wBy(),cnt=by==="n",P=new Map(yrs.map(y=>[y,wParts(W0,by,ix(y))])),up=y=>P.get(y)[0]+P.get(y)[1],dn=y=>P.get(y)[2],lab=cnt?String:pcS;
  const Wd=Math.max(300,el.clientWidth||600),H=Wd<600?380:470,m={l:54,r:12,t:22,b:40};el.innerHTML="";
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${Wd} ${H}`);
  const x=d3.scaleBand().domain(yrs).range([m.l,Wd-m.r]).padding(.28),bw=x.bandwidth();
  // Economies that reported above the zero line, those that reported neither below it, on one count axis.
  const mu=cnt?d3.max(yrs,up)||1:1,md=d3.max(yrs,dn)||1,yc=d3.scaleLinear().domain([-md,mu]).range([H-m.b,m.t]),z=yc(0),k=(H-m.t-m.b)/(mu+md);
  GWTChart.y(svg,yc,Wd-m.r,{at:m.l,gridFrom:m.l,ticks:H<400?5:7,fmt:d=>d3.format("d")(Math.abs(cnt?d:Math.round(d*100)))});
  svg.append("text").attr("class","axl").attr("transform",`translate(14,${(m.t+H-m.b)/2}) rotate(-90)`).attr("text-anchor","middle").text(WSIZE[by][1]);
  const muted="var(--muted)",out="var(--out)",labs=[],ins=[];// var(), so a saved picture takes its own background's colours
  const every=Math.max(1,Math.ceil(26/x.step()));// year labels thinned so they never run together on a phone
  yrs.forEach((y,yi)=>{const i=ix(y),[b,one,n]=P.get(y),xx=x(y),sel=y===WY;
    const g=svg.append("g").style("cursor","pointer").on("click",()=>{WY=y;chartW()})
      .on("mousemove",e=>showTip(e,wTip(W0,by,y,share(y),part(y)))).on("mouseleave",hideTip);
    g.append("rect").attr("x",xx-2).attr("width",bw+4).attr("y",m.t).attr("height",H-m.t-m.b).attr("fill","transparent");
    g.append("rect").attr("x",xx).attr("width",bw).attr("y",z-b*k).attr("height",b*k).attr("fill",muted).attr("opacity",.6);
    g.append("rect").attr("x",xx).attr("width",bw).attr("y",z-(b+one)*k).attr("height",one*k).attr("fill",muted).attr("opacity",.25);
    g.append("rect").attr("x",xx).attr("width",bw).attr("y",z).attr("height",n?Math.max(1,n*k):0).attr("fill",out).attr("opacity",.85);
    if(cnt?bw>=16:x.step()>=33)labs.push([xx+bw/2,z-(b+one)*k-4,muted,400,lab(b+one)],[xx+bw/2,z+n*k+12,"var(--ink)",600,lab(n)]);
    [[b,z-b*k,"#13212a"],[one,z-(b+one)*k,"var(--ink)"]].forEach(([v,top,c])=>{if(v&&v*k>=13&&bw>=lab(v).length*6.5+4)ins.push([xx+bw/2,top+v*k/2,c,lab(v)])});
    if(sel||(yrs.length-1-yi)%every===0&&Math.abs(yrs.indexOf(WY)-yi)>=every)g.append("text").attr("data-sel",sel?"":null).attr("x",xx+bw/2).attr("y",H-10).attr("text-anchor","middle").attr("fill",sel?"var(--ink)":muted).style("font-family","var(--mono)").style("font-size","11px").style("font-weight",sel?600:400).text((bw<24?"’"+String(y).slice(2):y)+(part(y)?"*":""));
    // the year listed under the chart: a line under its label, clear of the bars
    if(sel){const lw=Math.min(bw,34);g.append("rect").attr("data-sel","").attr("x",xx+(bw-lw)/2).attr("width",lw).attr("y",H-5).attr("height",2.5).attr("fill","var(--ink)")}});
  svg.append("line").attr("class","gc-axisline").attr("x1",m.l).attr("x2",Wd-m.r).attr("y1",z).attr("y2",z).attr("stroke","var(--ink)").attr("stroke-width",1);
  // counts on top, each on a box in the card colour so gridlines never run through them
  const lg=svg.append("g").attr("pointer-events","none");
  ins.forEach(([lx,ly,c,t])=>lg.append("text").attr("x",lx).attr("y",ly).attr("dy",".35em").attr("text-anchor","middle").attr("fill",c).style("font-family","var(--mono)").style("font-size","10.5px").style("font-weight",600).text(t));
  labs.forEach(([lx,ly,c,w,t])=>GWTShare.labelBg(lg.append("text").attr("x",lx).attr("y",ly).attr("text-anchor","middle").attr("fill",c).style("font-family","var(--mono)").style("font-size","10.5px").style("font-weight",w).text(t),"var(--panel)",2,0));
  $("#lW").innerHTML=tChip("both","background:var(--muted);opacity:.6")+tChip("one","background:var(--muted);opacity:.25")+tChip("none","background:var(--out)")+(pt?`<span>* Part year: ${pt}</span>`:"");
  nrList();chartS();chartV();recTable()}

function wTip(W0,by,y,share,part){const i=W0.years.indexOf(y),[b,one,n]=wParts(W0,by,i),head=`<b>${y}</b> · ${W0.universe[i]} economies${part?`<br>Part year: ${part}`:""}`;
  if(by==="n")return head+`<br>${esc(tName("both"))}: ${b}<br>Reported exports only: ${W0.x_only[i]}<br>Reported imports only: ${W0.m_only[i]}<br>${esc(tName("none"))}: ${n}<br>${esc(tName(oneSide()))}: ${d3.format(".1%")(share)}<br>${esc(tName("unnamed"))}: ${pcS(unShare(W0,i))}`;
  const ec=k=>` (${k} ${k===1?"economy":"economies"})`,im=W0.size_imputed[by];
  return head+`<br><b>Percentage of ${WSIZE[by][3]}</b><br>${esc(tName("both"))}: ${pcS(b)}${ec(W0.both[i])}<br>${esc(tName("one"))}: ${pcS(one)}${ec(W0.x_only[i]+W0.m_only[i])}<br>${esc(tName("none"))}: ${pcS(n)}${ec(W0.none[i])}`+
    (im?`<br>Imputed where no return was filed: ${pcS(im[i]/wSum(W0,by,i))}`+(W0.unsized[i]?`<br>Reported neither, with nothing to impute from:${ec(W0.unsized[i]).replace(/[()]/g,"")}`:""):"")}

// ---------- trade only one side reported ----------
// The share of all tonnes known only from the partner's report: importers' reports with no matching export report (or
// the other way round when exporters' reports are showing). Only economies counted here can be said to have filed no
// return, so trade with a partner not named ('Areas, nes', 'Free Zones') is kept apart (ChatGPT's audit, G67, 30 Dec 2026).
const oneShare=(W0,i)=>{const v=String(WV()),o=WV()?"0":"1",t=W0.total_t[o][i];return t?W0.named_only_t[v][i]/t:null};
const unShare=(W0,i)=>{const v=String(WV()),o=WV()?"0":"1",t=W0.total_t[o][i];return t?Math.max(0,W0.partner_only_t[v][i]-W0.named_only_t[v][i])/t:null};
const sTitle=()=>`${tName(oneSide())}, as a share of all trade: ${wName()}`;
function chartS(){const el=$("#cS");if(!el)return;$("#hS").textContent=sTitle();
  const W0=WR,pts=W0.years.map((y,i)=>[y,W0.universe[i]!=null&&inYrs(y)?oneShare(W0,i):null]).filter(d=>d[1]!=null);el.innerHTML="";$("#lS").innerHTML="";
  if(!pts.length)return empty(el);
  const un=pts.map(d=>[d[0],unShare(W0,W0.years.indexOf(d[0]))]);
  const Wd=Math.max(300,el.clientWidth||600),H=Wd<600?210:250,m={l:54,r:16,t:14,b:30};
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${Wd} ${H}`),g=svg.append("g");
  const ys=pts.map(d=>d[0]),x=d3.scaleLinear().domain(d3.extent(ys)).range([m.l+12,Wd-m.r-8]);
  const y=d3.scaleLinear().domain([0,Math.max(.02,d3.max(pts.concat(un),d=>d[1]))]).nice().range([H-m.b,m.t]),pf=d3.format(".0%"),p1=d3.format(".1%");
  GWTChart.y(g,y,Wd-m.r,{at:m.l,gridFrom:m.l,ticks:4,fmt:d=>y.domain()[1]<=.05?p1(d):pf(d)});
  const step=ys.length>12?(Wd<600?4:2):1;
  GWTChart.x(g,x,H-m.b,{values:ys.filter(v=>(v-ys[0])%step===0),fmt:d3.format("d"),minor:ys,span:[m.l,Wd-m.r]});
  svg.append("text").attr("class","axl").attr("transform",`translate(14,${(m.t+H-m.b)/2}) rotate(-90)`).attr("text-anchor","middle").text("Percentage of the quantity (%)");
  const c="var(--in)",c2="var(--muted)";
  g.append("path").attr("fill","none").attr("stroke",c2).attr("stroke-width",1.6).attr("stroke-dasharray","5 4").attr("d",d3.line().x(d=>x(d[0])).y(d=>y(d[1])).curve(GWTChart.curve)(un));
  g.append("path").attr("fill","none").attr("stroke",c).attr("stroke-width",2).attr("d",d3.line().x(d=>x(d[0])).y(d=>y(d[1])).curve(GWTChart.curve)(pts));
  GWTChart.dots(g,pts,x,y,c,{r:3});
  g.append("g").selectAll("rect").data(pts).join("rect").attr("x",(d,i)=>i?(x(pts[i-1][0])+x(d[0]))/2:m.l).attr("width",(d,i)=>((i<pts.length-1?(x(d[0])+x(pts[i+1][0]))/2:Wd-m.r)-(i?(x(pts[i-1][0])+x(d[0]))/2:m.l)))
    .attr("y",m.t).attr("height",H-m.t-m.b).attr("fill","transparent")
    .on("mousemove",(e,d)=>showTip(e,`<b>${d[0]}</b><br>${esc(tName(oneSide()))}: ${pc10(d[1])} of all tonnes<br>${esc(tName("unnamed"))}: ${pcS(unShare(W0,W0.years.indexOf(d[0])))} of all tonnes`)).on("mouseleave",hideTip);
  $("#lS").innerHTML=tChip(oneSide(),"background:var(--in);height:3px")+tChip("unnamed","background:var(--muted);height:3px")}

// ---------- reported, modelled and imputed ----------
// Each year's tonnes in one reporter type, by how they were put together (the coverage files' "built_t").
const BK=["annual","monthly","scaled","partner","line","trend"];
const BNAME={annual:"Annual returns",monthly:"Monthly returns: months filed",scaled:"Imputed: rest of the year",partner:"Imputed from partner reports",line:"Imputed on a straight line",trend:"Imputed from the trend"};
const bName=k=>(REC&&REC.method[k]&&REC.method[k].name)||BNAME[k];
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const srcName=k=>{const s=REC&&(REC.j.sources||[]).find(o=>o.key===k);return s?s.name:(WR&&WR.source_names&&WR.source_names[k])||k};
// Reporting coverage follows the years chosen in the Explorer's bar.
const inYrs=y=>!N||y>=Y[0]&&y<=LAST;
function vRows(){const W0=WR,v=String(WV()),B=W0.built_t[v];
  return W0.years.map((y,i)=>{const o={year:y,i,src:(W0.sources||[])[i]||{}};BK.forEach(k=>o[k]=(B[k]||[])[i]||0);o.imp=o.scaled+o.partner+o.line+o.trend;o.tot=o.annual+o.monthly+o.imp;return o}).filter(o=>o.tot>0&&inYrs(o.year))}
const vTitle=()=>`Reported and imputed trade: ${wName()}, ${VN[WV()]}`;
function chartV(){const el=$("#cV"),card=$("#p-built");if(!el)return;
  if(!WR||!WR.built_t){card.hidden=true;return}card.hidden=false;
  const rows=vRows();$("#hV").textContent=vTitle();el.innerHTML="";if(!rows.length)return empty(el,$("#lV"));
  // Two panels on one year axis: all tonnes by how they were built, then the imputed share on its own scale.
  const Wd=Math.max(300,el.clientWidth||600),Ht=Wd<600?240:300,Hb=Wd<600?130:150,gap=46,m={l:48,r:12,t:16,b:30},H=m.t+Ht+gap+Hb+m.b;
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${Wd} ${H}`);
  const x=d3.scaleBand().domain(rows.map(d=>d.year)).range([m.l,Wd-m.r]).padding(.28),bw=x.bandwidth();
  const y=d3.scaleLinear().domain([0,d3.max(rows,d=>d.tot)*1.04]).nice().range([m.t+Ht,m.t]);
  const b0=m.t+Ht+gap,ys=d3.scaleLinear().domain([0,Math.max(.02,d3.max(rows,d=>d.imp/d.tot)*1.2)]).nice().range([b0+Hb,b0+30]);
  GWTChart.y(svg,y,Wd-m.r,{ticks:5,fmt:t=>d3.format("~g")(t/1e6),at:m.l,gridFrom:m.l});
  GWTChart.y(svg,ys,Wd-m.r,{ticks:3,fmt:d3.format(".0%"),at:m.l,gridFrom:m.l});
  svg.append("text").attr("class","axl").attr("transform",`translate(12,${m.t+Ht/2}) rotate(-90)`).attr("text-anchor","middle").text("Million tonnes per year");
  svg.append("text").attr("class","axl").attr("transform",`translate(12,${b0+Hb/2}) rotate(-90)`).attr("text-anchor","middle").text("Imputed (%)");
  const vc=`var(${VCOL[WV()]})`,muted="var(--muted)";
  svg.append("text").attr("x",m.l).attr("y",b0+12).attr("fill","var(--ink)").style("font-size","12px").style("font-weight",600).text("Imputed share of the year's tonnes");
  const FILL={annual:[muted,.6],monthly:[muted,.4],scaled:["var(--warn)",.55],partner:[vc,1],line:[vc,.6],trend:[vc,.35]};
  const fp=pc10,lg=svg.append("g").attr("pointer-events","none");
  rows.forEach(d=>{let acc=0,sa=0;const g=svg.append("g")
      .on("mousemove",e=>showTip(e,vTip(d))).on("mouseleave",hideTip);
    g.append("rect").attr("x",x(d.year)-2).attr("width",bw+4).attr("y",m.t).attr("height",H-m.t-m.b).attr("fill","transparent");
    BK.forEach(k=>{if(!d[k])return;g.append("rect").attr("x",x(d.year)).attr("width",bw).attr("y",y(acc+d[k])).attr("height",Math.max(.5,y(acc)-y(acc+d[k]))).attr("fill",FILL[k][0]).attr("opacity",FILL[k][1]);acc+=d[k]});
    ["scaled","partner","line","trend"].forEach(k=>{if(!d[k])return;const v=d[k]/d.tot;g.append("rect").attr("x",x(d.year)).attr("width",bw).attr("y",ys(sa+v)).attr("height",Math.max(.5,ys(sa)-ys(sa+v))).attr("fill",FILL[k][0]).attr("opacity",FILL[k][1]);sa+=v});
    const lx=x(d.year)+bw/2,ly=ys(sa)-4,t=fp(d.imp/d.tot),txt=lg.append("text").attr("fill","var(--ink)").style("font-family","var(--mono)");
    if(bw>=30)txt.attr("x",lx).attr("y",ly).attr("text-anchor","middle").style("font-size","10.5px").text(t);
    else txt.attr("transform",`translate(${lx+3.5},${ly}) rotate(-90)`).attr("text-anchor","start").style("font-size","9.5px").text(t);
    svg.append("text").attr("x",lx).attr("y",H-m.b+16).attr("text-anchor","middle").attr("fill",muted).style("font-family","var(--mono)").style("font-size","11px").text(bw<16&&(d.year-rows[0].year)%2?"":bw<24?"’"+String(d.year).slice(2):d.year)});
  for(const yy of [m.t+Ht,b0+Hb])svg.append("line").attr("class","gc-axisline").attr("x1",m.l).attr("x2",Wd-m.r).attr("y1",yy).attr("y2",yy).attr("stroke","var(--ink)").attr("stroke-width",1);
  const chip=k=>`<span><i style="background:${FILL[k][0]};opacity:${FILL[k][1]}"></i><span${REC&&REC.method[k]?` data-def="rec-m-${k}" tabindex="0"`:""}>${esc(bName(k))}</span></span>`;
  $("#lV").innerHTML=BK.filter(k=>rows.some(d=>d[k]>0)).map(chip).join("");
  methodsTable()}
function vTip(d){const p=pc10,s=d.src,line=k=>d[k]?`<br>${esc(bName(k))}: ${fTn(d[k])} (${p(d[k]/d.tot)})`:"";
  let h=`<b>${d.year}</b> · ${fTn(d.tot)}`+BK.map(line).join("")+`<br><b>Imputed: ${p(d.imp/d.tot)}</b>`;
  if(s.modelled){const ms=(s.months||[]).map(x=>MON[x-1]).filter(Boolean);
    if(ms.length)h+=`<br>Months filed: ${ms.length===12?"all twelve":ms[0]+"–"+ms.at(-1)}`;
    if(!s.flows_known&&s.modelled_share<.5)h+=`<br>Modelled from monthly returns: ${d3.format(".0%")(s.modelled_share)} of reporter flows, counted here with the annual returns`;
    const n=Object.keys(s.national||{});if(n.length)h+=`<br>National sources: ${n.map(srcName).map(esc).join(", ")}`}
  return h}
function methodsTable(){const el=$("#vmethods");if(!el)return;const M=(REC&&REC.j.methods)||[];
  el.innerHTML=M.length?`<h3>${esc(REC.j.methods_title||"How each year is built")}</h3><table class="nrt rect"><tbody>${M.map(o=>`<tr><th scope="row">${esc(o.name)}</th><td>${esc(o.what||"")}</td></tr>`).join("")}</tbody></table>`:""}
// The years each source was used in, from the data.
function srcYears(k){const W0=WR;if(!W0||!W0.sources)return "";const ys=[];
  W0.years.forEach((y,i)=>{const s=W0.sources[i]||{},b=W0.built_t?W0.built_t["0"]:null,c=W0.built_t?W0.built_t["1"]:null;
    const ok=k==="comtrade"?(b&&(b.annual[i]>0||c.annual[i]>0)):k==="comtrade_monthly"?s.modelled:k==="wb"||k==="wpp"?W0.universe[i]!=null:s.national&&k in s.national;if(ok)ys.push(y)});
  if(!ys.length)return "—";const out=[];let a=ys[0],p=a;
  for(const y of ys.slice(1).concat([null])){if(y===p+1){p=y;continue}out.push(a===p?String(a):`${a}–${p}`);a=p=y}
  return out.join(", ")}
function recTable(){const el=$("#recsrc");if(!el)return;const L=(REC&&REC.j.sources)||[];if(!L.length){$("#p-sources").hidden=true;return}$("#p-sources").hidden=false;
  $("#hR").textContent=REC.j.sources_title||"Where the records come from";
  el.innerHTML=`<table class="nrt rect src"><thead><tr><th>Source</th><th>Reports for</th><th class="rg">Detail</th><th>How it is used</th><th class="n">Years</th></tr></thead><tbody>${L.map(o=>`<tr><td>${o.link?`<a href="${esc(o.link)}" target="_blank" rel="noopener">${esc(o.name)}</a>`:esc(o.name)}</td><td>${esc(o.reporters||"")}</td><td class="rg">${esc(o.detail||"")}</td><td>${esc(o.use||"")}</td><td class="n">${srcYears(o.key)}</td></tr>`).join("")}</tbody></table>`}

// Non-reporters for the chosen year: largest first, or grouped by World Bank region.
let NRM="top",NRALL=false,NRQ="";
// Under a size (Quantity traded, Value, Population) it lists every economy that did not report both directions, by that
// size, so the list adds up to the two smaller parts of the bar.
const WST=["Neither","Exports only","Imports only"];
function nrList(){const W0=WR,el=$("#wlist");if(!W0||!W0.nonrep)return;const v=String(WV()),i=W0.years.indexOf(WY),by=wBy(),sz=by!=="n";
  const src=sz?(W0.partial[i]||[]).map(([c,st,t,u,p])=>[c,{t,usd:u,pop:p}[by],W0.groups[c]?W0.groups[c][i]:"N",st]).sort((a,b)=>b[1]-a[1]):W0.nonrep[v][i]||[];
  const all=src.map(([c,t,g,st])=>{const n=W0.names[c]||[c,c,""];return {c,t,g,st,nm:n[1],rg:n[2]||"Other"}}),wt=sz?wSum(W0,by,i)||1:1;
  const q=NRQ.trim().toLowerCase(),L=q?all.filter(d=>d.nm.toLowerCase().includes(q)||d.rg.toLowerCase().includes(q)):all;
  const tot=d3.sum(all,d=>d.t),mx=d3.max(all,d=>d.t)||1,dot=g=>`<i class="nrdot" style="background:var(${GC[g]||"--g-ns"})" title="${GN[g]||""}"></i>`;
  const val=t=>t?(by==="usd"?fUs:by==="pop"?fPop:fTn)(t):"—",pcv=t=>t?pcS(t/wt):"—";
  let body;
  if(NRM==="top"){const rows=NRALL||q?L:L.slice(0,12);
    body=`<table class="nrt${sz?" sized":""}"><thead><tr><th>Economy</th><th class="rg">Region</th>${sz?`<th>Reported</th><th class="n">${by==="pop"?"Population":"Exports plus imports"}</th><th class="n">Percentage of total</th>`:`<th class="n">Recorded by partners</th>`}</tr></thead><tbody>${rows.map(d=>`<tr><td>${dot(d.g)}${esc(d.nm)}</td><td class="rg">${esc(d.rg)}</td>${sz?`<td>${WST[d.st]}</td>`:""}<td class="n"><span class="nrbar" style="width:${Math.max(1,d.t/mx*(sz?60:90))}px"></span>${val(d.t)}</td>${sz?`<td class="n">${pcv(d.t)}</td>`:""}</tr>`).join("")}</tbody></table>`+
      (!q&&L.length>12?`<button type="button" class="ctlbtn act exp nrmore" aria-expanded="${NRALL}">${NRALL?"Show the largest 12":`Show all ${L.length}`}</button>`:"")}
  else{const g=d3.groups(L,d=>d.rg).sort((a,b)=>d3.sum(b[1],d=>d.t)-d3.sum(a[1],d=>d.t)||a[0].localeCompare(b[0]));
    body=`<div class="nrg">${g.map(([r,ds])=>`<div><h4>${esc(r)} <span>${ds.length}</span></h4><ul>${ds.map(d=>`<li>${dot(d.g)}<span>${esc(d.nm)}</span><em>${d.t?val(d.t):""}</em></li>`).join("")}</ul></div>`).join("")}</div>`}
  el.innerHTML=`<div class="nrhd">${sz?`<b>Did not report both exports and imports, ${WY}</b><span>${all.length} economies · ${pcS(tot/wt)} of ${WSIZE[by][3]}</span>`:`<b>No ${WV()?"import":"export"} report, ${WY}</b><span>${all.length} economies · partners recorded ${fTn(tot)} with them</span>`}
    <div class="seg sm" id="nrm"><button data-m="top" aria-pressed="${NRM==="top"}">Largest first</button><button data-m="reg" aria-pressed="${NRM==="reg"}">By region</button></div>
    <input id="nrq" type="search" placeholder="Find a country or region" value="${esc(NRQ)}" aria-label="Find a country or region"></div>${body||""}
    <div class="nrleg">${["H","U","M","L"].map(g=>`<span>${dot(g)}${GN[g]}</span>`).join("")}</div>`;
  el.querySelectorAll("#nrm button").forEach(b=>b.onclick=()=>{NRM=b.dataset.m;nrList()});
  const qi=el.querySelector("#nrq");qi.oninput=()=>{NRQ=qi.value;const p=qi.selectionStart;nrList();const n=$("#nrq");n.focus();n.setSelectionRange(p,p)};
  const mb=el.querySelector(".nrmore");if(mb)mb.onclick=()=>{NRALL=!NRALL;nrList()}}

// ---------- at a glance ----------
function chartF(){const el=$("#cF");el.innerHTML="";const P=PPT(),out=S.gdir==="out",side=o=>out?o.out:o.inn,arr=side(cur()),warr=P?side(cur().T):arr,c=css(out?"--out":"--in"),verb=out?"exported":"imported";
  $("#hF").textContent=`${out?"Exporters":"Importers"} of ${matLow()}${routeTxt()}${routeTxt()?",":""} at a glance${PPT()?", price per tonne":""}, ${VN[S.v]}${BTAG()}`;
  const lim=SHOWS[S.gshow],minv=MINS[S.gmin],qq=S.gq.trim().toLowerCase();
  // with US$ per tonne, Smallest counts tonnes and Total sorts by tonnes; rise and fall run from the first to the last year with a price
  $("#gshowv").textContent=lim?lim:"All";$("#gminv").textContent=minv?fTn(minv):"Any";
  let rows=d3.range(D.nc).filter(j=>D.real[j]).map(j=>{const s=series(arr,j),w=series(warr,j),pk=d3.maxIndex(s),dv=s.filter(v=>v!=null);return {j,s,w,t:d3.sum(w),pk,peak:s[pk],last:s[N-1],first:P?dv[0]:s[0],lastv:P?dv[dv.length-1]:s[N-1]}}).filter(d=>d.t>0&&d.t>=minv&&d.pk>=0&&d.peak>0);
  if(qq)rows=rows.filter(d=>name(d.j).toLowerCase().includes(qq));
  const key={total:d=>-d.t,last:d=>-(d.last??-1),peak:d=>-d.peak,rise:d=>d.first-d.lastv,fall:d=>d.lastv-d.first,name:d=>name(d.j)}[S.gsort];
  rows.sort((a,b)=>S.gsort==="name"?key(a).localeCompare(key(b)):key(a)-key(b));
  const total=rows.length;if(lim)rows=rows.slice(0,lim);
  $("#fcount").textContent=`${rows.length} of ${total}`;
  ROWS.F=null;if(!rows.length)return empty(el);
  ROWS.F=()=>wide(rows,out?"sender":"receiver");
  const shared=S.gscale==="shared"?d3.max(rows,d=>d.peak):0;
  for(const d of rows){const s=d.s;const box=document.createElement("div");box.className="m";
    box.innerHTML=`<b title="${esc(name(d.j))}">${esc(name(d.j))}</b><small>Peak ${fV(d.peak)} in ${Y[d.pk]}${P&&smallT(d.w[d.pk])?" (small trade)":""}</small><small>${LAST}: ${fV(d.last)}${P&&d.last!=null&&smallT(d.w[N-1])?" (small trade)":""}</small>`;el.appendChild(box);
    const W=160,H=50,svg=d3.select(box).append("svg").attr("viewBox",`0 0 ${W} ${H}`);
    const x=d3.scaleLinear().domain([Y[0],Math.max(LAST,Y[0]+1)]).range([2,W-4]),y=d3.scaleLinear().domain([0,shared||d.peak||1]).range([H-2,5]);
    const def=v=>v!=null,sm=s.map((v,i)=>P&&def(v)&&smallT(d.w[i])),full=(v,i)=>def(v)&&!sm[i];
    svg.append("path").attr("fill",c).attr("opacity",.18).attr("d",d3.area().defined(def).x((v,i)=>x(Y[i])).y0(H-2).y1(v=>y(v)).curve(GWTChart.curve)(s));
    // prices from small trades (under 500 t): faded line and dots
    if(sm.some(Boolean)){svg.append("path").attr("fill","none").attr("stroke",c).attr("stroke-width",1.8).attr("stroke-opacity",.35).attr("d",d3.line().defined(def).x((v,i)=>x(Y[i])).y(v=>y(v)).curve(GWTChart.curve)(s));
      svg.append("g").attr("fill-opacity",.35).selectAll("circle").data(s.map((v,i)=>[v,i]).filter(p=>sm[p[1]])).join("circle").attr("cx",p=>x(Y[p[1]])).attr("cy",p=>y(p[0])).attr("r",1.8).attr("fill",c)}
    svg.append("path").attr("fill","none").attr("stroke",c).attr("stroke-width",1.8).attr("d",d3.line().defined(full).x((v,i)=>x(Y[i])).y(v=>y(v)).curve(GWTChart.curve)(s));
    if(P)GWTChart.dots(svg,s.map((v,i)=>[Y[i],v]).filter((p,i)=>full(p[1],i)&&!full(s[i-1],i-1)&&!full(s[i+1],i+1)),x,y,c,{r:1.8});// a lone year with a price
    svg.append("circle").attr("cx",x(Y[d.pk])).attr("cy",y(d.peak)).attr("r",3).attr("fill",c).attr("fill-opacity",sm[d.pk]?.35:null);
    if(def(d.last))svg.append("circle").attr("cx",x(LAST)).attr("cy",y(d.last)).attr("r",2.5).attr("fill","var(--ink)").attr("fill-opacity",sm[N-1]?.35:null);
    svg.append("rect").attr("width",W).attr("height",H).attr("fill","transparent").on("mousemove",e=>{const yr=Math.round(x.invert(d3.pointer(e)[0])),i=Y.indexOf(yr);if(i>=0)showTip(e,`<b>${esc(name(d.j))}</b>, ${yr}<br>${fVs(s[i],d.w[i])} ${verb} (${VN[S.v]})`)}).on("mouseleave",hideTip)}}

// ---------- compare two years ----------
// With US$ per tonne, each row's price is its summed value ÷ summed tonnes, and the rows are the largest by tonnes in the
// later year that have a price in both years, then sorted as chosen.
function cmpRows(){const ia=D.years.indexOf(S.ya),ib=D.years.indexOf(S.yb),NY=D.years.length,P=PPT(),side=o=>S.cdir==="in"?o.inn:o.out,arr=side(P?cur().U:cur()),wa=P?side(cur().T):null;
  const g=new Map(),add=(k,lab,col,a,b,ta,tb)=>{let o=g.get(k);if(!o){o={k,lab,col,a:0,b:0,ta:0,tb:0};g.set(k,o)}o.a+=a;o.b+=b;o.ta+=ta;o.tb+=tb};
  for(let j=0;j<D.nc;j++){const a=arr[j*NY+ia],b=arr[j*NY+ib],ta=wa?wa[j*NY+ia]:0,tb=wa?wa[j*NY+ib]:0;if(!a&&!b)continue;
    if(S.cgrp==="c"){if(D.real[j])add(j,name(j),null,a,b,ta,tb)}
    else if(S.cgrp==="r"){const r=D.regions[S.sch][j]||"Other";add(r,r,regCol(r),a,b,ta,tb)}
    else{add(D.incY[ia][j]+"a",null,null,a,0,ta,0);add(D.incY[ib][j]+"a",null,null,0,b,0,tb)}}
  let rows=[...g.values()];
  if(P)rows=rows.map(o=>({...o,a:pr(o.a,o.ta),b:pr(o.b,o.tb)})).filter(o=>!Number.isNaN(o.a)&&!Number.isNaN(o.b)).sort((p,q)=>q.tb-p.tb).slice(0,S.cn);
  if(S.cgrp==="g")rows=rows.filter(o=>o.k[0]!=="N").map(o=>({...o,lab:GN[o.k[0]],col:css(GC[o.k[0]])}));
  const ch=r=>r.b-r.a,pc=r=>r.a?(r.b-r.a)/r.a:(r.b?Infinity:0);
  const key={b:r=>-r.b,a:r=>-r.a,chg:r=>-Math.abs(ch(r)),rise:r=>-ch(r),fall:r=>ch(r),pct:r=>-pc(r),pctf:r=>pc(r)}[S.csort];
  rows=rows.filter(r=>r.a||r.b);
  if(S.csort==="pct"||S.csort==="pctf")rows=rows.filter(r=>r.a>0&&r.b>0);
  return rows.sort((p,q)=>key(p)-key(q)).slice(0,S.cn)}
function chartG(){const el=$("#cG");el.innerHTML="";$("#cnv").textContent=S.cn;const rows=cmpRows();
  $("#hG").textContent=`${S.cdir==="in"?"Importers":"Exporters"} of ${matLow()}${routeTxt()}, ${S.ya} and ${S.yb} compared${PPT()?", price per tonne":""}, ${VN[S.v]}${BTAG()}`;
  {const u=unit(),a=S.ya+"_"+u,b=S.yb+"_"+u,who=(S.cdir==="in"?"receiver_":"sender_")+{c:"country",r:"region",g:"income_group"}[S.cgrp];
    ROWS.G=rows.length?()=>[[who,"reporter_type",a,b,"change_"+u,"change_pct"],rows.map(r=>({[who]:r.lab,reporter_type:GWTDown.RT[S.v],[a]:rnd(r.a),[b]:rnd(r.b),["change_"+u]:rnd(r.b-r.a),change_pct:r.a?+((r.b-r.a)/r.a*100).toFixed(1):""}))]:null}
  $("#lG").innerHTML=(S.cchart==="dumb"?`<span><i style="border:1.5px solid var(--muted);border-radius:50%"></i>${S.ya}</span><span><i style="background:var(--ink);border-radius:50%"></i>${S.yb}</span>`:"")+`<span><i style="background:var(--in)"></i>Rise</span><span><i style="background:var(--out)"></i>Fall</span><span>${MNAME[S.m]}${PPT()?"":" per year"}</span>`
    +(PPT()&&rows.some(r=>smallT(r.ta)||smallT(r.tb))?`<span><i style="background:var(--muted);opacity:.35"></i>Faded: ${SMALLT}</span>`:"");
  if(!rows.length)return empty(el,$("#lG"));
  (S.cchart==="slope"?slope:dumbbell)(el,rows)}
function dumbbell(el,rows){const W=Math.max(320,el.clientWidth||700),narrow=W<600,rh=26,m={l:narrow?110:180,r:narrow?96:200,t:30,b:8},H=m.t+rows.length*rh+m.b;
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${W} ${H}`);
  const mx=d3.max(rows,r=>Math.max(r.a,r.b))||1;
  const x=S.cscale==="log"?d3.scaleSymlog().constant(Math.max(1,mx/1e4)).domain([0,mx]).range([m.l,W-m.r]):d3.scaleLinear().domain([0,mx]).nice().range([m.l,W-m.r]);
  const ticks=S.cscale==="log"?[0,...[1,10,100,1e3,1e4,1e5,1e6,1e7,1e8,1e9,1e10].filter(v=>v<=mx&&v>=mx/1e4)]:x.ticks(narrow?3:6);
  svg.append("g").attr("class","gl").selectAll("line").data(ticks).join("line").attr("x1",d=>x(d)).attr("x2",d=>x(d)).attr("y1",m.t-4).attr("y2",H-m.b);
  svg.append("g").attr("class","ax").selectAll("text").data(ticks).join("text").attr("x",d=>x(d)).attr("y",m.t-10).attr("text-anchor","middle").text(fAx);
  rows.forEach((r,k)=>{const yy=m.t+k*rh+rh/2,c=`var(${r.b>=r.a?"--in":"--out"})`;
    const P=PPT(),sa=P&&smallT(r.ta),sb=P&&smallT(r.tb);
    const g=svg.append("g").on("mousemove",e=>showTip(e,`<b>${esc(r.lab)}</b> · ${VN[S.v]}<br>${S.ya}: ${fVs(r.a,r.ta)}<br>${S.yb}: ${fVs(r.b,r.tb)}${r.a?"<br>"+pct((r.b-r.a)/r.a):""}`)).on("mouseleave",hideTip);
    g.append("rect").attr("x",0).attr("y",yy-rh/2).attr("width",W).attr("height",rh).attr("fill","transparent");
    if(r.col)g.append("rect").attr("x",m.l-14).attr("y",yy-4).attr("width",8).attr("height",8).attr("rx",2).attr("fill",r.col);
    g.append("text").attr("class","lbl").attr("x",m.l-(r.col?20:10)).attr("y",yy+4).attr("text-anchor","end").attr("fill","var(--ink)").style("font-weight",500).text(narrow&&r.lab.length>15?r.lab.slice(0,14)+"…":r.lab);
    g.append("line").attr("x1",x(r.a)).attr("x2",x(r.b)).attr("y1",yy).attr("y2",yy).attr("stroke",c).attr("stroke-width",3).attr("opacity",sa||sb?.25:.55);
    g.append("circle").attr("cx",x(r.a)).attr("cy",yy).attr("r",5).attr("fill","var(--panel)").attr("stroke","var(--muted)").attr("stroke-width",1.5).attr("stroke-opacity",sa?.35:null);
    g.append("circle").attr("cx",x(r.b)).attr("cy",yy).attr("r",5).attr("fill",c).attr("fill-opacity",sb?.35:null);
    g.append("text").attr("class","lbl").attr("x",W-m.r+10).attr("y",yy+4).attr("fill",c).text(narrow?fV(r.b):`${fV(r.a)} → ${fV(r.b)}${r.a?"  "+pct((r.b-r.a)/r.a):""}`)})}
function slope(el,rows){const W=Math.max(320,el.clientWidth||700),narrow=W<600,H=Math.max(240,rows.length*24+60),m={l:narrow?118:200,r:narrow?118:200,t:28,b:12};
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${W} ${H}`);
  const mx=d3.max(rows,r=>Math.max(r.a,r.b))||1;
  const y=(S.cscale==="log"?d3.scaleSymlog().constant(Math.max(1,mx/1e4)):d3.scaleLinear()).domain([0,mx]).range([H-m.b,m.t]);
  const xa=m.l,xb=W-m.r;
  [[xa,S.ya],[xb,S.yb]].forEach(([xx,yr])=>{svg.append("text").attr("x",xx).attr("y",14).attr("text-anchor","middle").attr("class","lbl").attr("fill","var(--muted)").text(yr);
    svg.append("line").attr("x1",xx).attr("x2",xx).attr("y1",m.t-6).attr("y2",H-m.b).attr("stroke","var(--grid)")});
  const place=vals=>{const s=vals.slice().sort((p,q)=>p.y-q.y);for(let k=1;k<s.length;k++)if(s[k].y-s[k-1].y<14)s[k].y=s[k-1].y+14;const over=s.length?s.at(-1).y-(H-m.b+4):0;if(over>0)s.forEach(v=>v.y-=over);return new Map(s.map(v=>[v.k,v.y]))};
  const la=place(rows.map(r=>({k:r.k,y:y(r.a)}))),lb=place(rows.map(r=>({k:r.k,y:y(r.b)})));
  for(const r of rows){const c=`var(${r.b>=r.a?"--in":"--out"})`;const nm=r.lab;
    const P=PPT(),sa=P&&smallT(r.ta),sb=P&&smallT(r.tb);
    svg.append("line").attr("x1",xa).attr("x2",xb).attr("y1",y(r.a)).attr("y2",y(r.b)).attr("stroke",c).attr("stroke-width",2).attr("opacity",sa||sb?.3:.85)
      .on("mousemove",e=>showTip(e,`<b>${esc(nm)}</b> · ${VN[S.v]}<br>${S.ya}: ${fVs(r.a,r.ta)}<br>${S.yb}: ${fVs(r.b,r.tb)}`)).on("mouseleave",hideTip);
    [[xa,r.a,sa],[xb,r.b,sb]].forEach(([xx,v,sm])=>svg.append("circle").attr("cx",xx).attr("cy",y(v)).attr("r",3.5).attr("fill",c).attr("fill-opacity",sm?.35:null));
    svg.append("text").attr("class","lbl").attr("x",xa-8).attr("y",la.get(r.k)+4).attr("text-anchor","end").attr("fill","var(--ink)").text(narrow?`${fV(r.a)} ${nm.slice(0,12)}`:`${nm} ${fV(r.a)}`);
    svg.append("text").attr("class","lbl").attr("x",xb+8).attr("y",lb.get(r.k)+4).attr("fill",c).text(narrow?`${fV(r.b)} ${nm.slice(0,12)}`:`${fV(r.b)} ${nm}`)}}

// ---------- saving ----------
// Every chart saves as PNG, SVG (title, legend and a source caption), CSV and Excel.
const ROWS={};let GREY=null;
const unit=()=>S.m==="usd"?"usd":PPT()?"usd_per_t":"t";
const rnd=v=>v==null?"":Math.round(v);
const wide=(list,who)=>[[who,"iso3","reporter_type",...Y.map(String)],list.map(d=>Object.assign({[who]:name(d.j),iso3:D.names[d.j][0],reporter_type:GWTDown.RT[S.v]},Object.fromEntries(Y.map((y,i)=>[String(y),rnd(d.s[i])]))))];
const slug=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,50);
let toastT;const toast=m=>{const t=$("#toast");t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,3400)};
async function saveFile(fn,data){const type=fn.endsWith(".csv")?"text/csv":fn.endsWith(".svg")?"image/svg+xml":"image/png";
  const blob=data instanceof Blob?data:new Blob([data],{type:type+";charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=fn;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);toast(`Saved ${fn}`)}
function matDesc(){const seen=new Set(),parts=matList().filter(([id])=>!seen.has(id)&&seen.add(id)).map(([id,,w])=>`${idName(id)} (${idCodes(id)}${typeof w!=="number"?", non-plastic shares by polymer and year (assumption)":w<.9995?`, ${d3.format(".3~r")(w*100)}% counted`:""})`);
  return `${matShort()}${S.content?"":" (whole shipments)"}: ${parts.join(", ")||"nothing ticked"}`}
const focusNote=()=>S.focus?(fdr()==="out"?`Exports from ${S.focus.name}`:fdr()==="in"?`Imports to ${S.focus.name}`:`Trade to and from ${S.focus.name}`)+(S.ptn.length?`, trade with ${S.ptn.map(t=>tokLabel(t)[0]).join(", ")}`:""):"";
function caption(c){const p=[];
  if(c==="S")p.push(wMat());
  else if(c==="W"&&wBy()!=="n"){const by=wBy();p.push(wMat(),by==="pop"?"Each economy sized by its population on 1 July.":`Each economy sized by its exports plus its imports, in ${by==="usd"?"US$":"tonnes"}, imputed where it filed no return.`)}
  else if(c==="W"||c==="V")p.push(`${wMat()} ${VN[WV()][0].toUpperCase()+VN[WV()].slice(1)}.`);
  else{p.push(matDesc()+".",(S.v===2?`Resolved reports (${RMETH[S.res]}).`:`${VN[S.v][0].toUpperCase()+VN[S.v].slice(1)}, ${S.imp==="1"?"with gaps imputed":"as reported"}.`),S.m==="usd"?"US$ per year.":PPT()?`US$ per tonne: value ÷ net weight. ${GWTC.pminNote(MINT)}.`:"Tonnes per year.");
    if(S.focus)p.push(focusNote()+".");
    if(S.from.length)p.push("From "+S.from.map(t=>tokLabel(t)[0]).join(", ")+".");
    if(S.to.length)p.push("To "+S.to.map(t=>tokLabel(t)[0]).join(", ")+".");
    if(S.ts)p.push(`Top ${TOPS[S.ts]} exporters.`);if(S.tr)p.push(`Top ${TOPS[S.tr]} importers.`);
    if(S.incf==="hl")p.push("Only trade from high-income to middle- and low-income countries.");if(S.incf==="oe")p.push("Only trade from OECD to non-OECD countries (membership by year).");
    if(S.hk==="cn")p.push("Hong Kong trade counted with mainland China.");
    const md=D.modelled.filter(y=>y>=Y[0]&&y<=LAST);if(md.length)p.push(md.join(", ")+" partly imputed.");
    if(c==="T"&&S.incn==="on"){const sh=incShade();if(sh)p.push(sh.note)}}
  p.push(`Source: UN Comtrade${c==="W"&&wBy()==="pop"?"; United Nations, World Population Prospects 2024 (CC BY 3.0 IGO)":c==="V"?" and national statistics offices":c==="W"||c==="S"?"":`, ${Y[0]}–${LAST}`}. Global Waste Trade Data Observatory, globalwastetrade.org, CC BY 4.0.`);return p.join(" ")}
const TITLE={T:()=>totTitle(),E:()=>$("#hE").textContent,W:()=>`Reporting coverage${wBy()==="n"?"":" "+WSIZE[wBy()][2]}: ${wName()}`,S:()=>sTitle(),V:()=>vTitle(),F:()=>$("#hF").textContent,G:()=>$("#hG").textContent};
const LEG={T:"#lT",E:"#lE",W:"#lW",S:"#lS",V:"#lV",F:null,G:"#lG"};
const mctx=document.createElement("canvas").getContext("2d");
const tw=(t,px,w)=>{mctx.font=`${w||400} ${px}px "IBM Plex Sans", Arial, sans-serif`;return mctx.measureText(t).width};
function wrapTxt(t,max,px,w){const out=[];let line="";for(const wd of t.split(" ")){const nx=line?line+" "+wd:wd;if(line&&tw(nx,px,w)>max){out.push(line);line=wd}else line=nx}if(line)out.push(line);return out}
// Legend chips (HTML) redrawn as SVG rows.
function legendItems(el){if(!el)return [];return [...el.children].map(function one(sp){
  if(sp.classList.contains("lgc"))return {grid:[...sp.children].map(one)};
  if(sp.classList.contains("ramp"))return {ramp:(sp.getAttribute("style").match(/#[0-9a-f]{6}/gi)||[])};
  const i=sp.querySelector("i"),nb=sp.querySelector(".evn"),o={text:(nb?sp.textContent.slice(nb.textContent.length):sp.textContent).trim()};
  if(nb)o.num=nb.textContent;
  else if(i){const cs=getComputedStyle(i);o.sw={fill:cs.backgroundColor,op:cs.opacity,h:Math.min(10,parseFloat(cs.height)||10),stroke:parseFloat(cs.borderTopWidth)?cs.borderTopColor:null,round:cs.borderTopLeftRadius==="50%"||parseFloat(cs.borderTopLeftRadius)>=5,hatch:i.classList.contains("mhk")}}
  return o})}
function standalone(svgEl,title,note,lgEl,raw){
  const ns="http://www.w3.org/2000/svg",vb=svgEl.viewBox.baseVal,VW=vb.width,H=vb.height,W=Math.max(VW+48,520);
  const tl=wrapTxt(title,W-32,20,700),top=22+tl.length*25;
  const all=legendItems(lgEl),items=[],pos=[];let lx=16,ly=0,lrows=0;
  for(const it of all){if(!it.grid)continue;const g=it.grid,fit=lgFit(g.map(o=>o.text),W-32,12);
    g.forEach((o,k)=>{const c=Math.floor(k/fit.rows),r=k%fit.rows;items.push(o);pos.push([16+d3.sum(fit.cw.slice(0,c))+LG_GAP*c,ly+r*20])});
    ly+=fit.rows*20;lrows+=fit.rows}
  const rest=all.filter(it=>!it.grid);if(rest.length)lrows++;
  for(const it of rest){const w=it.ramp?126:(it.sw||it.num?LG_SW+1:0)+tw(it.text,12)+16;if(lx+w>W-16&&lx>16){lx=16;ly+=20;lrows++}items.push(it);pos.push([lx,ly]);lx+=w}
  const cd=GWTShare.wm()?22:0,lgH=lrows?lrows*20+6:0,cap=wrapTxt(note||"",W-32,11),bot=cd+lgH+18+cap.length*15,TH=H+top+bot;
  const out=document.createElementNS(ns,"svg");out.setAttribute("xmlns",ns);out.setAttribute("viewBox",`0 0 ${W} ${TH}`);out.setAttribute("width",W);out.setAttribute("height",TH);
  const el=(tag,at,parent)=>{const e=document.createElementNS(ns,tag);for(const k in at)e.setAttribute(k,at[k]);(parent||out).appendChild(e);return e};
  const tx=(t,x,y,size,col,w,fam)=>{const e=el("text",{x,y,"font-size":size,fill:col,"font-family":fam||"IBM Plex Sans, Arial, sans-serif"});if(w)e.setAttribute("font-weight",w);e.textContent=t;return e};
  el("rect",{width:W,height:TH,fill:window.GWTSaveBG&&GWTSaveBG.get()==="clear"?"none":css("--panel")});
  tl.forEach((l,i)=>tx(l,16,30+i*25,20,css("--ink"),600,"IBM Plex Sans, Arial, sans-serif"));
  const clone=svgEl.cloneNode(true);
  if(!raw){const orig=svgEl.querySelectorAll("*"),cl=clone.querySelectorAll("*");
    const props=["fill","stroke","stroke-width","stroke-opacity","fill-opacity","opacity","font-size","font-weight","font-family","stroke-dasharray","text-anchor","dominant-baseline","paint-order","stroke-linejoin","stroke-linecap","display","visibility","shape-rendering"];
    orig.forEach((o,i)=>{const cs=getComputedStyle(o),t=cl[i];for(const p of props){const v=cs.getPropertyValue(p);if(v)t.setAttribute(p,v)}t.removeAttribute("class");t.style.cssText=""})}
  // the mark on a chosen year goes with the list under the chart, which a picture does not have
  clone.querySelectorAll("[data-sel]").forEach(e=>{if(e.tagName==="text"){e.setAttribute("fill",css("--muted"));e.setAttribute("font-weight",400)}else e.remove()});
  const inner=el("svg",{x:(W-VW)/2,y:top,width:VW,height:H,viewBox:`${vb.x} ${vb.y} ${VW} ${H}`,overflow:"visible"});
  while(clone.firstChild)inner.appendChild(clone.firstChild);
  // the credit, in a line under the chart on the right
  const cr=el("g",{});cr.innerHTML=GWTShare.creditSVG((W+VW)/2-4,H+top+2,{ink:css("--muted")});
  const ly0=H+top+cd+12;
  items.forEach((it,k)=>{const [x,y]=pos[k],yy=ly0+y;
    if(it.ramp){const id="lgr"+k,g=el("linearGradient",{id},el("defs",{}));it.ramp.forEach((c,n)=>el("stop",{offset:n/Math.max(1,it.ramp.length-1),"stop-color":c},g));el("rect",{x,y:yy,width:110,height:10,rx:2,fill:`url(#${id})`});return}
    let tx0=x;if(it.num){el("circle",{cx:x+7,cy:yy+5,r:7.5,fill:css("--muted")});const nt=tx(it.num,x+7,yy+8.5,10,css("--panel"),700);nt.setAttribute("text-anchor","middle");tx0+=LG_SW+3}
    else if(it.sw){const s=it.sw,h=s.h;
      if(s.hatch){const pid="lgh"+k,pt=el("pattern",{id:pid,width:5,height:5,patternUnits:"userSpaceOnUse",patternTransform:"rotate(45)"},el("defs",{}));el("line",{x1:0,y1:0,x2:0,y2:5,stroke:css("--muted"),"stroke-width":1},pt);
        el("rect",{x,y:yy,width:12,height:10,fill:`url(#${pid})`,stroke:css("--border"),"stroke-width":1})}
      else{const r=el("rect",{x,y:yy+5-h/2,width:10,height:h,rx:s.round?5:2,fill:s.fill,opacity:s.op});if(s.stroke){r.setAttribute("stroke",s.stroke);r.setAttribute("stroke-width",1.5)}}tx0+=LG_SW+1}
    tx(it.text,tx0,yy+9.5,12,css("--muted"))});
  cap.forEach((l,i)=>tx(l,16,H+top+cd+lgH+20+i*15,11,css("--muted")));
  return GWTShare.svgMeta(new XMLSerializer().serializeToString(out))}
function svgToPNG(str){return GWTShare.svgToPNG(str,2)}
// At a glance: the small charts laid out as one picture, in the grid's columns.
function glanceSVG(){const el=$("#cF"),boxes=[...el.querySelectorAll(".m")];if(!boxes.length)return null;
  const ns="http://www.w3.org/2000/svg",cols=Math.max(1,getComputedStyle(el).gridTemplateColumns.split(" ").length),cw=176,chh=104;
  const svg=document.createElementNS(ns,"svg"),W=cols*cw,H=Math.ceil(boxes.length/cols)*chh;svg.setAttribute("viewBox",`0 0 ${W} ${H}`);
  const ink=css("--ink"),mut=css("--muted");
  boxes.forEach((b,n)=>{const g=document.createElementNS(ns,"g"),x=(n%cols)*cw,y=Math.floor(n/cols)*chh;g.setAttribute("transform",`translate(${x},${y})`);svg.appendChild(g);
    const t=(s,yy,size,col,w,fam)=>{const e=document.createElementNS(ns,"text");e.setAttribute("x",0);e.setAttribute("y",yy);e.setAttribute("font-size",size);e.setAttribute("fill",col);e.setAttribute("font-family",fam||"IBM Plex Sans, Arial, sans-serif");if(w)e.setAttribute("font-weight",w);e.textContent=s;g.appendChild(e)};
    let nmT=b.querySelector("b").textContent;while(nmT.length>3&&tw(nmT,12.5,600)>cw-12)nmT=nmT.slice(0,-2)+"…";
    t(nmT,12,12.5,ink,600);[...b.querySelectorAll("small")].forEach((sm,i)=>t(sm.textContent,27+i*13,10.5,mut,null,"IBM Plex Sans, Arial, sans-serif"));
    const s=b.querySelector("svg").cloneNode(true),inner=document.createElementNS(ns,"svg");inner.setAttribute("x",0);inner.setAttribute("y",44);inner.setAttribute("width",160);inner.setAttribute("height",50);inner.setAttribute("viewBox","0 0 160 50");
    s.querySelectorAll('[fill="var(--ink)"]').forEach(e=>e.setAttribute("fill",ink));
    while(s.firstChild)inner.appendChild(s.firstChild);g.appendChild(inner)});
  return svg}
// Only this tab's charts (T, E, F, G, W); the Explorer saves its own.
ROOT.addEventListener("click",async e=>{const b=e.target.closest("[data-save]");if(!b||!KEYSUB[b.dataset.save])return;
  try{const r=await makeFile(b.dataset.save,b.dataset.fmt);if(r)saveFile(r[0],r[1])}catch(err){console.error(err);toast("Couldn't build that file. Try another format.")}});
// Builds a saved file as [filename, data], or null when there is nothing to save; the share menu also uses it.
async function makeFile(c,f){
  if(!READY){toast("The chart is still loading.");return null}
  const cov=c==="W"||c==="S"||c==="V";
  if(!cov&&KEYSUB[c]!==S.tab)try{({T:chartT,E:chartE,F:chartF,G:chartG})[c]()}catch(e){console.error(e)}// a chart on another sub-tab is drawn first
  if(cov){try{if(!wKey()){toast("Nothing to save for this selection.");return null}if(!WR||WK!==wKey()){await loadWR();chartW()}}catch(e){toast("The chart is still loading.");return null}}
  const wb=cov?slug(wNoun()):"",title=TITLE[c](),base=c==="W"?`gwt-reporting-coverage-${wBy()==="n"?"":slug(WSIZE[wBy()][2])+"-"}${wb}`:c==="S"?`gwt-${oneSide().replace("_","-")}-share-${wb}`:c==="V"?`gwt-reported-imputed-${wb}`:c==="G"?`gwt-compare-${S.ya}-${S.yb}-${slug(matShort())}`:`gwt-${slug(title)}-${Y[0]}-${LAST}`;
  if(f==="csv"||f==="json"||f==="xlsx"){if(c==="W"||c==="S")return GWTDown.make(await GWTDown.whoSpec(()=>page.link(c),{files:wKey().split(",").map(k=>k+".csv"),base:WIDX,noun:wNoun(),materials:wMat(),
      size:c==="W"&&wBy()!=="n"?{key:wBy(),by:WSIZE[wBy()][2],name:WSIZE[wBy()][3],total:Object.fromEntries(WR.years.map((y,i)=>[y,wSum(WR,wBy(),i)]))}:null}),f);
    if(c==="V")return GWTDown.make(vSpec(),f);
    if(!ROWS[c]){toast("Nothing to save for this selection.");return null}
    return GWTDown.make(dlSpec(c),f)}
  const run=window.GWTSaveBG?GWTSaveBG.run:f=>f();
  const st=run(()=>{const svg=c==="F"?glanceSVG():$(`#c${c} svg`);return svg?standalone(svg,title,caption(c),LEG[c]&&$(LEG[c]),c==="F"):null});
  if(!st){toast("Nothing to save for this selection.");return null}
  return f==="svg"?[base+".svg",st]:[base+".png",await svgToPNG(st)]}
// ---------- data files (GWTDown, download.js): plain names in Excel, code names in CSV ----------
// a column name in words: resolved_t -> Resolved (tonnes), 2008 -> 2008, share -> Share (%)
function tcol(k){const U={t:"tonnes",usd:"US$",usd_per_t:"US$ per tonne"},m=k.match(/^(.*?)_(usd_per_t|t|usd)$/),base=m?m[1]:k,u=m?m[2]:null,fm=u==="t"?"t":"usd";
  const W={year:["Year","year"],modelled:["Modelled","text"],reporter_type:["Reporter type","text"],iso3:["ISO3 code","text"],share:["Share (%)","share","share_pct"],change_pct:["Change (%)","pct"],
    sender:["Exporter","text","exporter"],receiver:["Importer","text","importer"],sender_country:["Exporter","text","exporter"],receiver_country:["Importer","text","importer"],sender_region:["Exporter region","text","exporter_region"],receiver_region:["Importer region","text","importer_region"],sender_income_group:["Exporter income group","text","exporter_income_group"],receiver_income_group:["Importer income group","text","importer_income_group"]};
  if(W[k])return [k,W[k][0],W[k][1],W[k][2]||k];
  if(k==="t"||k==="usd")return [k,k==="t"?"Net weight (tonnes)":"Value (US$)",k==="t"?"t":"usd",k==="t"?"net_weight_t":"value_usd"];
  if(/^\d{4}$/.test(k))return [k,k,unit()==="t"?"t":"usd","y"+k];
  const L={exporters_reports:"Exporters' reports",importers_reports:"Importers' reports",resolved:"Resolved",imputed_in_exporters_reports:"Imputed, in exporters' reports",imputed_in_importers_reports:"Imputed, in importers' reports",change:"Change",
    ewaste_as_used_goods_low:"E-waste shipped as used goods, low estimate",ewaste_as_used_goods_central:"E-waste shipped as used goods, central estimate",ewaste_as_used_goods_high:"E-waste shipped as used goods, high estimate"};
  if(u&&(L[base]||TL[base]||/^\d{4}$/.test(base)))return [k,`${L[base]||TL[base]||base} (${U[u]})`,fm,/^\d/.test(k)?"y"+k:k];
  return [k,k.charAt(0).toUpperCase()+k.slice(1).replace(/_/g," "),"text",k]}
const EACH={T:"One year",E:"One country, with one column per year",F:"One country, with one column per year",G:"One country or group"};
const trFilters=()=>{const p=[];
  if(S.focus)p.push(focusNote());
  if(S.from.length)p.push("From "+S.from.map(t=>tokLabel(t)[0]).join(", "));if(S.to.length)p.push("To "+S.to.map(t=>tokLabel(t)[0]).join(", "));
  if(S.ts)p.push(`Top ${TOPS[S.ts]} exporters`);if(S.tr)p.push(`Top ${TOPS[S.tr]} importers`);
  if(S.incf==="hl")p.push("Only trade from high-income to middle- and low-income countries");if(S.incf==="oe")p.push("Only trade from OECD to non-OECD countries (membership by year)");
  p.push(S.hk==="cn"?"Hong Kong trade counted with mainland China":"Hong Kong shown separately");p.push(S.imp==="1"?"Gaps imputed":"As reported, no gaps imputed");return p.join("; ")};
const trYears=()=>{const md=D.modelled.filter(y=>y>=Y[0]&&y<=LAST);return `${Y[0]} to ${LAST}`+(md.length?`; ${md.join(", ")} partly imputed from monthly returns, provisional`:"")};
const WHAT={T:"totals",E:"year by year",F:"at a glance",G:"compare years"};
function dlSpec(c){const [keys,rows]=ROWS[c](),all=c==="T"&&S.split==="rep";
  return {name:[matShort(),WHAT[c],S.focus?S.focus.name:"world",c==="G"?`${S.ya} and ${S.yb}`:`${Y[0]}-${LAST}`,all?"all reporter types":GWTDown.VIEW[S.v]],
    title:TITLE[c](),eachRow:EACH[c]||"One row of the chart",materials:matDesc()+".",
    units:PPT()?`US dollars per tonne: value (US dollars at current prices, free on board; importers' values converted from CIF) divided by net weight, on routes that report both. ${GWTC.pminNote(MINT)}`:undefined,
    reporter:all?`Exporters' reports, importers' reports and resolved (${RMETH[S.res]}) side by side: never add them together`:GWTDown.reporter(S.v,RMETH[S.res]),
    filters:trFilters(),years:trYears(),source:"UN Comtrade. Importers' values converted from CIF to free on board.",link:()=>page.link(c),cols:keys.map(tcol),rows}}
function vSpec(){const rows=vRows(),v=WV(),what=k=>(REC&&REC.method[k]&&REC.method[k].what)||"";
  const cols=[["year","Year","year"],...BK.map(k=>[k+"_t",bName(k)+" (tonnes)","t",{annual:"annual_returns_t",monthly:"monthly_returns_filed_t",scaled:"modelled_rest_of_year_t",partner:"imputed_partner_reports_t",line:"imputed_straight_line_t",trend:"imputed_trend_t"}[k],what(k)]),
    ["total_t","Total (tonnes)","t","total_t"],["imputed_share","Imputed share (%)","share","imputed_share_pct","Tonnes imputed by any method, the rest of a part-reported year included, as a percentage of the year's total"],
    ["months_filed","Months filed (modelled years)","text","months_filed","In a year modelled from monthly returns, the months filed so far"],["national_sources","National sources","text","national_sources","National statistics offices whose months were used where UN Comtrade did not yet have them"]];
  return {name:[wNoun(),"reported and imputed","world",`${rows[0].year}-${rows.at(-1).year}`,GWTDown.VIEW[v]],title:vTitle(),eachRow:"One year",
    materials:wMat(),reporter:GWTDown.reporter(v),filters:"None",years:`${rows[0].year} to ${rows.at(-1).year}`,
    source:"UN Comtrade; national statistics offices for months not yet in UN Comtrade",link:()=>page.link("V"),cols,
    rows:rows.map(d=>{const o={year:d.year,total_t:d.tot,imputed_share:d.tot?d.imp/d.tot:0};BK.forEach(k=>o[k+"_t"]=d[k]);
      const ms=d.src.modelled?(d.src.months||[]).map(x=>MON[x-1]):[];o.months_filed=ms.length?ms.join(" "):"";
      o.national_sources=Object.keys(d.src.national||{}).map(srcName).join("; ");return o})}}
// Sharing: the Explorer passes these keys on (GWTShare.page). A link opens the Explorer on the chart's sub-tab.
const page={title:c=>TITLE[c](),
  link:c=>X&&X.url?X.url("#"+SUBHASH[KEYSUB[c]]):location.href,
  file:async(c,f)=>{const r=await makeFile(c,f);if(!r)throw new Error("nothing");return r}};

// ---------- filter controls ----------
// Grouped choices for the From / To pickers.
let GROUPS=[];
function options(){const g=[["Income groups",["H","U","M","L"].map(x=>[GN[x],"g:"+x])],["OECD",[["OECD members","r:oecd2:OECD members"],["Non-OECD","r:oecd2:Non-OECD"]]]];
  for(const [sch,lab] of [["un","UN regions"],["unsub","UN sub-regions"],["wb","World Bank regions"],["oecd","OECD regions"]])
    g.push([lab,[...new Set(D.regions[sch]||[])].filter(Boolean).sort().map(r=>[r,`r:${sch}:${r}`])]);
  g.push(["Countries",d3.range(D.nc).filter(j=>D.real[j]).sort((a,b)=>name(a).localeCompare(name(b))).map(j=>[name(j),"c:"+D.codes[j]])]);
  GROUPS=g}
function tokLabel(t){if(t[0]==="g")return [GN[t.slice(2)]||t,css(GC[t.slice(2)]||"--g-ns")];
  if(t[0]==="c"){const j=D.idx.get(t.slice(2));return [j!=null?name(j):"Code "+t.slice(2),null]}
  const p=t.indexOf(":",2),r=t.slice(p+1);return [r,t.slice(2,p)===S.sch?regCol(r):"var(--g-ns)"]}
function chips(){$$(".pickbox").forEach(box=>{const k=box.dataset.p;box.querySelectorAll(".chip").forEach(c=>c.remove());const inp=box.querySelector("input");
  S[k].forEach(t=>{const [l,c]=tokLabel(t);const ch=document.createElement("span");ch.className="chip";ch.innerHTML=`${c?`<i style="background:${c}"></i>`:""}${esc(l)}<button type="button" aria-label="Remove ${esc(l)}">×</button>`;
    ch.querySelector("button").onclick=()=>{S[k]=S[k].filter(x=>x!==t);update()};box.insertBefore(ch,inp)})})}
$$(".pickbox").forEach(box=>{const inp=box.querySelector("input"),menu=box.querySelector(".menu"),k=box.dataset.p;let act=-1;
  const items=()=>[...menu.querySelectorAll(".mi")];
  const render=()=>{const qq=inp.value.trim().toLowerCase();let h="";
    for(const [hd,its] of GROUPS){const f=its.filter(([l])=>!qq||l.toLowerCase().includes(qq));if(!f.length)continue;
      h+=`<div class="mh">${esc(hd)}</div>`+f.map(([l,t])=>`<div class="mi${S[k].includes(t)?" on":""}" role="option" data-t="${esc(t)}">${esc(l)}</div>`).join("")}
    menu.innerHTML=h||`<div class="mh">No match</div>`;act=-1};
  const open=()=>{if(!READY)return;render();menu.hidden=false;inp.setAttribute("aria-expanded","true")};
  const close=()=>{menu.hidden=true;inp.setAttribute("aria-expanded","false")};
  const take=t=>{if(t&&!S[k].includes(t))S[k].push(t);inp.value="";close();update()};
  const mark=()=>items().forEach((el,n)=>{el.setAttribute("aria-selected",String(n===act));if(n===act)el.scrollIntoView({block:"nearest"})});
  inp.addEventListener("focus",open);inp.addEventListener("input",open);inp.addEventListener("blur",()=>setTimeout(close,120));
  menu.addEventListener("mousedown",e=>{e.preventDefault();const el=e.target.closest(".mi");if(el)take(el.dataset.t)});
  inp.addEventListener("keydown",e=>{const it=items();
    if(e.key==="ArrowDown"){e.preventDefault();if(menu.hidden)open();act=Math.min(items().length-1,act+1);mark()}
    else if(e.key==="ArrowUp"){e.preventDefault();act=Math.max(0,act-1);mark()}
    else if(e.key==="Enter"){e.preventDefault();const el=it[act>=0?act:0];if(el&&(act>=0||inp.value.trim()))take(el.dataset.t)}
    else if(e.key==="Escape")close();
    else if(e.key==="Backspace"&&!inp.value&&S[k].length){S[k].pop();update()}});
  box.addEventListener("click",e=>{if(e.target===box)inp.focus()})});

function yearsUI(){const a=D.span[0],b=D.span[1];const r0=$("#y0"),r1=$("#y1");[r0,r1].forEach(r=>{r.min=D.years[a];r.max=D.years[b];r.step=1});
  r0.value=Y[0];r1.value=LAST;
  const yo=D.years.slice(a,b+1).map(y=>`<option value="${y}">${y}</option>`).join("");for(const [id,v] of [["#y0s",Y[0]],["#y1s",LAST]]){const s=$(id);if(s.dataset.o!==yo){s.innerHTML=yo;s.dataset.o=yo}s.value=v}
  const span=D.years[b]-D.years[a]||1,p=v=>(v-D.years[a])/span*100;$("#yfill").style.left=`calc(${p(Y[0])}% )`;$("#yfill").style.width=`${p(LAST)-p(Y[0])}%`}
function cmpYears(){const opts=Y.map(y=>`<option value="${y}">${y}</option>`).join("");$("#ya").innerHTML=opts;$("#yb").innerHTML=opts;
  if(!Y.includes(S.ya))S.ya=Y.includes(2016)?2016:Y[0];if(!Y.includes(S.yb))S.yb=LAST;if(S.ya===S.yb&&N>1)S.ya=Y[0];$("#ya").value=S.ya;$("#yb").value=S.yb}
function setRange(){const [a,b]=D.span;let y0=S.y0&&D.years.indexOf(S.y0)>=a?D.years.indexOf(S.y0):a,y1=S.y1&&D.years.indexOf(S.y1)>=0&&D.years.indexOf(S.y1)<=b?D.years.indexOf(S.y1):b;
  if(y1<y0)[y0,y1]=[y1,y0];I0=y0;I1=y1;Y=D.years.slice(I0,I1+1);N=Y.length;LAST=Y[N-1]}

// The panel shows the chosen sub-tab's controls and the filters; the stacked chart types need a split.
function syncUI(){
  $$(".seg[data-k]").forEach(s=>s.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(String(S[s.dataset.k])===b.dataset.v))));
  $$("#tsev [data-ev]").forEach(b=>b.setAttribute("aria-pressed",String(S.ev.includes(b.dataset.ev))));
  // a price per tonne cannot stack or be shared out: lines only, and no share line
  const lineOnly=S.split==="rep"||PPT(),noT=PPT()?"Not used with US$ per tonne":"";
  $$('[data-k="ctype"] button').forEach(b=>{b.disabled=lineOnly&&b.dataset.v!=="lines";b.title=b.disabled?noT:""});
  if(lineOnly)$$('[data-k="ctype"] button').forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v==="lines")));
  {const bars=!lineOnly&&S.ctype==="bars";$$('[data-k="smooth"] button').forEach(b=>{b.disabled=bars;b.title=bars?"Lines and stacked areas only":""})}
  $("#tstop").value=S.ts;$("#trtop").value=S.tr;$("#tsv").textContent=S.ts?TOPS[S.ts]:"All";$("#trv").textContent=S.tr?TOPS[S.tr]:"All";
  $("#tssch").value=S.sch;$("#hrows").value=S.hrows;$("#gsort").value=S.gsort;$("#gshow").value=S.gshow;$("#gmin").value=S.gmin;$("#gq").value=S.gq||"";
  $("#csort").value=S.csort;$("#cn").value=S.cn;
  const [sd,lv]=SIDES[S.split],tot=S.tab==="totals";if(sd!=="no")LEV[lkey(sd)]=lv;
  $$("#tsside button").forEach(b=>{b.setAttribute("aria-pressed",String(b.dataset.v===sd&&(sideSets()||!S.focus||!bySide())));
    if(b.dataset.v==="ex")b.textContent=S.focus?`Exporting to ${S.focus.name}`:"Exporters";if(b.dataset.v==="rc")b.textContent=S.focus?`Importing from ${S.focus.name}`:"Importers"});
  $("#tslev").hidden=sd==="no";$$("#tslev .seg").forEach(g=>{g.hidden=!g.dataset.side.split(" ").includes(sd);g.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v===lv)))});
  // Region type only where regions are drawn; the older From / To and Top filters only where a link brings them
  (tot?$("#tslev"):$("#tscgrp")).after($("#tsreg"));$("#tsreg").hidden=tot?lv!=="r":S.cgrp!=="r";
  $("#tswith").hidden=!S.focus;const fb=$("#tsfocus");fb.hidden=!S.focus||sideSets();if(S.focus)$("#tsfocusn").textContent=S.focus.name;
  $$(".tstabs button").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.tab===S.tab)));
  $$(".tsp[data-for]").forEach(p=>p.hidden=!p.dataset.for.split(" ").includes(S.tab));
  $("#tscty").hidden=!S.focus||S.tab==="coverage";$("#tsold").hidden=S.tab==="coverage"||!(S.from.length||S.to.length||S.ts||S.tr);
  const np=!$$(".tsp[data-for]").some(p=>!p.hidden);$(".tspanel").hidden=np;$(".tsgrid").classList.toggle("nopanel",np);
  for(const t in SUBHASH)$("#p-"+t).hidden=t!==S.tab}
function syncURL(){const u=new URL(location.href),p=u.searchParams;const set=(k,v,d)=>{if(v===d||v===""||v==null)p.delete(k);else p.set(k,v)};
  for(const k of ["tab","sub","w","xr","xi","xm","xe"])p.delete(k);
  set("tsch",S.sch,"wb");set("ts",S.ts?TOPS[S.ts]:"","");set("tr",S.tr?TOPS[S.tr]:"","");const lst=(k,a)=>{if(a.join()===DEF[k].join())p.delete(k);else p.set(k,a.join(",")||"-")};lst("from",S.from);lst("to",S.to);
  set("y0",I0!==D.span[0]?Y[0]:"","");set("y1",I1!==D.span[1]?LAST:"","");
  set("split",S.split,DEF.split);set("ct",S.split==="rep"?"lines":S.ctype,DEF.ctype);set("sm",S.smooth,"off");set("incn",S.incn,"on");set("cov",S.wby,"n");p.delete("hs");set("tfd",S.fdir,"both");set("tdir",sideSets()?fdr():"","");set("with",S.focus?S.ptn.join(","):"","");
  if(S.ev.join(",")===DEF.ev.join(","))p.delete("ev");else p.set("ev",S.ev.join(","));
  set("hdir",S.hdir,"in");set("cgrp",S.cgrp,"c");set("cdir",S.cdir,"in");set("gdir",S.gdir,"out");
  set("ya",S.tab==="compare"?S.ya:"","");set("yb",S.tab==="compare"?S.yb:"","");
  if(VISIBLE)u.hash="#"+SUBHASH[S.tab];history.replaceState(null,"",u)}

const run=fns=>{hideTip();for(const f of fns){try{f()}catch(e){console.error(e)}}};
function drawTab(){if(!READY||!VISIBLE)return;({totals:()=>run([chartT]),years:()=>run([chartE]),glance:()=>run([chartF]),compare:()=>run([chartG]),coverage:()=>run([chartW])})[S.tab]()}
function update(){if(!READY)return;setRange();yearsUI();cmpYears();compute();chips();syncUI();DIRTY=false;drawTab();syncURL();if(GWTTS.onfilter)GWTTS.onfilter()}

// Data files the tab needs: every counted stream, and plastic scrap or its ticked polymers. Loads them, then redraws.
let LOADN=0;
async function setMats(){const n=++LOADN,need=new Set();
  let wantMix=false;const mix=()=>{need.add("plastic");wantMix=true};
  if(hasPlastic()&&SCRAP){if(S.content&&polyAll())mix();else if(polyAll())need.add("plastic");else polyOn().forEach(k=>need.add(k))}
  for(const vk in HS)if(HON[vk].on){if(HS[vk].np)mix();else need.add(HS[vk].sk)}
  try{await Promise.all([...need].map(load).concat(wantMix?[loadMix()]:[]))}catch(e){$("#cT").innerHTML=`<div class="empty">The data could not load. Refresh the page to try again.</div>`;return}
  if(n!==LOADN)return;if(S.res==="high")await loadHigh();
  if(!D.years)return;
  setSpan();options();READY=true;update()}

// ---------- wiring ----------
$$(".seg[data-k]").forEach(s=>s.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||b.disabled)return;const k=s.dataset.k,v=b.dataset.v;S[k]=v;
  if(k==="fdir")update();else{syncUI();drawTab();syncURL()}}));
function setSplit(v){const was=S.split,old=OLDDIR;OLDDIR=null;if(v===was&&!old)return;S.split=v;if(v==="rep")S.ctype="lines";else if(was==="rep"&&v!=="none")S.ctype="area";update()}
$("#tsside").addEventListener("click",e=>{const b=e.target.closest("button");if(b)setSplit(splitOf(b.dataset.v,LEV[lkey(b.dataset.v)]))});
$("#tslev").addEventListener("click",e=>{const b=e.target.closest("button");if(b)setSplit(splitOf(SIDES[S.split][0],b.dataset.v))});
$("#tsev").addEventListener("click",e=>{const b=e.target.closest("[data-ev]");if(!b)return;const k=b.dataset.ev;S.ev=S.ev.includes(k)?S.ev.filter(x=>x!==k):EVENTS.map(x=>x[0]).filter(x=>x===k||S.ev.includes(x));syncUI();drawTab();syncURL()});
$("#tssch").onchange=e=>{S.sch=e.target.value;options();update()};
$("#tstop").oninput=e=>{S.ts=+e.target.value;update()};$("#trtop").oninput=e=>{S.tr=+e.target.value;update()};
const yr=()=>{let a=+$("#y0").value,b=+$("#y1").value;if(a>b)[a,b]=[b,a];S.y0=a;S.y1=b;update()};
$("#y0").addEventListener("input",yr);$("#y1").addEventListener("input",yr);
for(const [s,r] of [["#y0s","#y0"],["#y1s","#y1"]])$(s).addEventListener("change",e=>{$(r).value=e.target.value;yr()});
$("#tsreset").onclick=()=>{Object.assign(S,{ptn:[],sch:"wb",ts:0,tr:0,from:DEF.from.slice(),to:DEF.to.slice(),y0:0,y1:0,smooth:"off"});update()};
$$(".tstabs button").forEach(b=>b.onclick=()=>GWTTS.show(b.dataset.tab));
$("#hrows").oninput=e=>{S.hrows=+e.target.value;chartE()};
$("#gsort").onchange=e=>{S.gsort=e.target.value;chartF()};$("#gshow").oninput=e=>{S.gshow=+e.target.value;chartF()};
$("#gmin").oninput=e=>{S.gmin=+e.target.value;chartF()};$("#gq").oninput=e=>{S.gq=e.target.value;chartF()};
$("#ya").onchange=e=>{S.ya=+e.target.value;chartG();syncURL()};$("#yb").onchange=e=>{S.yb=+e.target.value;chartG();syncURL()};
$("#csort").onchange=e=>{S.csort=e.target.value;chartG()};$("#cn").oninput=e=>{S.cn=+e.target.value;chartG()};
let rt;addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(()=>drawTab(),150)});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>drawTab());

// What the Explorer hands over; a change redraws now if the tab is showing, otherwise when it next shows.
function take(x){X=x;S.groups=x.groups;S.content=x.content;S.hk=x.hk;S.v=x.v;S.m=["usd","ppt"].includes(x.m)?x.m:"t";S.res=x.res;S.incf=x.incf;S.imp=x.imp?"1":"0";S.focus=x.focus;if(OLDDIR===null&&!STARTED&&S.focus&&OLDLINK)OLDDIR=S.focus.name;else if(OLDDIR!==null&&(!S.focus||S.focus.name!==OLDDIR))OLDDIR=null;MINT=x.pmin??MFULL;
  // Split on the Explorer splits Totals into reported, modelled and imputed; leaving it puts the last split back
  // the Explorer opens with Show imputed data on (Ed, 14 Dec 2026): only turning the switch on picks Reported and imputed as the split
  const bs=x.basis||"all";if(bs==="split"&&S.basis!=="split"&&S.split!=="bs"){S.split0=S.split;S.split="bs";if(S.ctype==="lines")S.ctype="area"}
  else if(bs!=="split"&&S.basis==="split"&&S.split==="bs")S.split=S.split0||DEF.split;S.basis=bs;
  PON={...x.pon};SCRAP=x.scrap;XHON=x.hon;INOFF.clear();for(const k of x.inoff)INOFF.add(k);
  for(const vk in HON)HON[vk].on=XHON[vk]!==false;ATC.clear();
  const sig=JSON.stringify([S.v,S.m,MINT,S.res,S.incf,S.imp,S.basis,S.split,S.focus,PON,SCRAP,XHON,x.inoff]);const ch=sig!==SIG;SIG=sig;return ch}
let SETT=0;
window.GWTTS={
  // first look at the tab: load the data
  async start(x){const ch=take(x);if(STARTED){if(ch)DIRTY=true;return}STARTED=true;
    RELP=GWTData.fetch("reliability.json").then(r=>r.ok?r.json():null).then(o=>{if(o)REL=o}).catch(()=>{});
    $("#cT").innerHTML=`<div class="empty">Loading…</div>`;
    try{const r=await GWTData.fetch("oecd.json");if(r.ok)OECD=(await r.json()).members||{}}catch(e){}
    try{const r=await GWTData.fetch("grey_ewaste.json");if(r.ok)GREY=await r.json()}catch(e){}
    buildHS();await setMats()},
  set(x){if(!take(x)&&READY)return;DIRTY=true;if(!STARTED||!VISIBLE)return;cancelAnimationFrame(SETT);SETT=requestAnimationFrame(()=>setMats())},
  // the tab (and sub-tab) is showing, or not
  show(sub){if(sub&&SUBHASH[sub]){if(S.focus&&S.tab!==sub&&[S.tab,sub].includes("totals"))DIRTY=true;S.tab=sub}VISIBLE=true;syncUI();if(GWTTS.onfilter)GWTTS.onfilter();if(READY){if(DIRTY)setMats();else{drawTab();syncURL()}}},
  hide(){VISIBLE=false;hideTip()},
  sub:()=>S.tab,
  // The Explorer's Routes choice as it applies here: the From / To filters can already give the same routes.
  route(incf){const f=S.from,t=S.to,same=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
    if(!f.length&&!t.length)return incf;
    if(incf!=="oe"&&same(f,["g:H"])&&same(t,["g:U","g:M","g:L"]))return "hl";
    return incf==="all"?"":incf},
  // Routes chosen in the Explorer's bar replace the From / To filters, so the choice always changes the chart.
  clearRoute(){S.from=[];S.to=[];if(READY)update()},
  // Income groups the From / To filters keep (null: any).
  incomeSets(){const g=a=>a.length&&a.every(x=>x[0]==="g")?a.map(x=>x.slice(2)):null;return {F:g(S.from),T:g(S.to)}},
  keys:KEYSUB,hash:SUBHASH,page,
  // The Explorer's Country profile tab (site/profile.js) reads the same route files and follows the same top bar:
  // materials, Allocate embedded material, Resolve by, Show imputed data, Hong Kong and the price minimum.
  prof:{
    // take the Explorer's choices and load the route files they need
    async load(x){take(x);DIRTY=true;buildHS();if(!RELP)RELP=GWTData.fetch("reliability.json").then(r=>r.ok?r.json():null).then(o=>{if(o)REL=o}).catch(()=>{});
      const need=new Set();let mx=false;
      if(hasPlastic()&&SCRAP){if(S.content&&polyAll()){need.add("plastic");mx=true}else if(polyAll())need.add("plastic");else polyOn().forEach(k=>need.add(k))}
      for(const vk in HS)if(HON[vk].on){if(HS[vk].np){need.add("plastic");mx=true}else need.add(HS[vk].sk)}
      await Promise.all([...need].map(load).concat(mx?[loadMix()]:[]));if(S.res==="high")await loadHigh();return D},
    D:()=>D,
    // One country's exports and imports for every year, by the Explorer's Reporter type, Show imputed data and Routes
    // (code null: none, only every country's totals). For year index yi also its partners, each stream's part, its own
    // reports and its partners' reports (as filed, never added together) and every country's totals, for its rank.
    // Tonnes and US$; m and mu = the imputed part (the modelled rest of a part year, and for one reporter type the trade
    // filled in from partners' reports or the years either side).
    // code may be a list of codes (a region or group): its exports and imports are then trade with countries outside
    // it, and trade between two members (i) is kept apart, counted once.
    calc(code,yi){const NY=D.years.length,many=Array.isArray(code),J=new Uint8Array(D.nc);let j=-1;
      if(many){for(const c of code){const k=D.idx.get(String(c));if(k!=null)J[k]=1}if(!J.some(Boolean))return null}
      else if(code!=null){j=D.idx.get(String(code));if(j==null)return null;J[j]=1}
      const z=()=>new Float64Array(NY),T={x:{t:z(),u:z(),m:z(),mu:z(),pt:z(),pu:z()},m:{t:z(),u:z(),m:z(),mu:z(),pt:z(),pu:z()},i:{t:z(),u:z(),m:z(),mu:z(),pt:z(),pu:z()}};
      const P={x:new Map(),m:new Map()},K={},own={x:[0,0,0],m:[0,0,0]},mir={x:[0,0],m:[0,0]},Z=()=>({t:new Float64Array(D.nc),u:new Float64Array(D.nc),pt:new Float64Array(D.nc),pu:new Float64Array(D.nc)}),all={x:Z(),m:Z()};
      const tal=(o,k,t,u)=>{o.t[k]+=t;o.u[k]+=u;if(t>0&&u>0){o.pt[k]+=t;o.pu[k]+=u}};
      const add=(mp,k,t,u,mt)=>{let o=mp.get(k);if(!o)mp.set(k,o=[0,0,0,0,0]);o[0]+=t;o[1]+=u;if(t>0&&u>0){o[2]+=t;o[3]+=u}o[4]+=mt};
      const v=S.v,LW=x=>x==="U"||x==="M"||x==="L";
      for(const [id,mk,w0] of matList()){const M=D.mats[mk],kk=K[id]={x:[0,0,0],m:[0,0,0],i:[0,0,0]};
        for(let i=0;i<NY;i++){const w=typeof w0==="number"?w0:w0[i];if(!w)continue;const cur=i===yi,inc=D.incY[i],oe=S.incf==="oe"?oecdMask(i):null;
          for(const im of S.imp==="1"&&v!==2?[0,1]:[0]){const a=v===2?resolvedArr(mk,i):M[im?"FI":"F"][v][i],RM=v===2?M.RM[S.res+i]:null,Pm=v<2?M.P[v][i]:null;
            for(let p=0;p<a.length;p+=4){const e=a[p],r=a[p+1];
              if(S.incf==="hl"&&!(inc[e]==="H"&&LW(inc[r])))continue;
              if(oe&&!(oe[e]&&!oe[r]))continue;
              const t=a[p+2]*w,u=a[p+3]*1000*w,f=im?1:v===2?(a[p+2]>0?Math.min(1,RM[p/4]/a[p+2]):0):1-(Pm.get(v===0?e:r)??1);
              if(cur){tal(all.x,e,t,u);tal(all.m,r,t,u)}
              const d=J[e]?(J[r]?"i":"x"):J[r]?"m":null;if(!d)continue;const o=T[d];
              o.t[i]+=t;o.u[i]+=u;o.m[i]+=t*f;o.mu[i]+=u*f;if(t>0&&u>0){o.pt[i]+=t;o.pu[i]+=u}
              if(cur){if(d!=="i")add(P[d],d==="x"?r:e,t,u,t*f);kk[d][0]+=t;kk[d][1]+=u;kk[d][2]+=t*f}}}}
        if(yi!=null&&code!=null){const w=typeof w0==="number"?w0:w0[yi];if(w)for(const vv of [0,1]){const a=M.F[vv][yi];for(let p=0;p<a.length;p+=4){const e=a[p],r=a[p+1],t=a[p+2]*w,u=a[p+3]*1000*w;
          if(J[e]&&J[r])continue;
          if(J[e]){if(vv===0){own.x[0]+=t;own.x[1]+=u;own.x[2]++}else{mir.x[0]+=t;mir.x[1]+=u}}
          else if(J[r]){if(vv===1){own.m[0]+=t;own.m[1]+=u;own.m[2]++}else{mir.m[0]+=t;mir.m[1]+=u}}}}}}
      return {j,many,J,years:D.years,modelled:D.modelled,T,P,K,own,mir,all}},
    // words the charts share with Time series
    txt:()=>({mat:matLow(),short:matShort(),desc:matDesc(),v:VN[S.v],rm:RMETH[S.res],tag:BTAG(),route:routeTxt(),pmin:MINT,imp:S.imp==="1"}),
    name:idName,col:idCol,grp:grpOf}};
})();
