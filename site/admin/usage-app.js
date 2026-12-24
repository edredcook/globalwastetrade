// Usage page: reads the site's GoatCounter numbers with an API key that stays in this browser.
// Nothing here is public: without a key that GoatCounter accepts, the page shows only the sign-in box.
(function(){
"use strict";
const $=s=>document.querySelector(s);
const K_KEY="gwt-usage-key",K_SITE="gwt-usage-site",K_SEEN="gwt-usage-seen";
const store={get(k){try{return localStorage.getItem(k)||sessionStorage.getItem(k)}catch(e){return null}},
  set(k,v,keep){try{(keep?localStorage:sessionStorage).setItem(k,v);(keep?sessionStorage:localStorage).removeItem(k)}catch(e){}},
  del(k){try{localStorage.removeItem(k);sessionStorage.removeItem(k)}catch(e){}}};
const fmt=d3.format(","),pct=d3.format(".0%"),pct1=d3.format(".1%");
const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const css=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();

const configured=(window.GWTUsage&&window.GWTUsage.site)||"";
let SITE=configured||store.get(K_SITE)||"",KEY=store.get(K_KEY)||"";
const CSV={};

// ---------- GoatCounter API: at most a few requests a second ----------
let chain=Promise.resolve(),lastAt=0;
function api(path,params){
  const q=new URLSearchParams();for(const [k,v] of Object.entries(params||{}))if(v!=null&&v!=="")[].concat(v).forEach(x=>q.append(k,x));
  const url=`https://${SITE}.goatcounter.com/api/v0/${path}?${q}`;
  const run=async()=>{
    for(let i=0;i<4;i++){
      const wait=Math.max(0,lastAt+300-Date.now());if(wait)await new Promise(r=>setTimeout(r,wait));lastAt=Date.now();
      const r=await fetch(url,{headers:{Authorization:"Bearer "+KEY},cache:"no-store",credentials:"omit"});
      if(r.status===429){await new Promise(res=>setTimeout(res,1000*(+r.headers.get("Retry-After")||2)));continue}
      if(r.status===401||r.status===403){const e=new Error("key");e.auth=true;throw e}
      if(!r.ok)throw new Error(`GoatCounter ${r.status}`);
      return r.json()}
    throw new Error("GoatCounter is busy")};
  const p=chain.then(run,run);chain=p.catch(()=>{});return p}

// ---------- dates (UTC, YYYY-MM-DD) ----------
const iso=d=>d.toISOString().slice(0,10);
const day=s=>new Date(s+"T00:00:00Z");
const addDays=(s,n)=>{const d=day(s);d.setUTCDate(d.getUTCDate()+n);return iso(d)};
const nDays=(a,b)=>Math.round((day(b)-day(a))/864e5)+1;
const nice=s=>day(s).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const short=s=>day(s).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
const span=(a,b)=>`${short(a)}${a.slice(0,4)!==b.slice(0,4)?" "+a.slice(0,4):""} to ${nice(b)}`;
let period="30",range=null;
function currentRange(){
  const today=iso(new Date());
  if(period==="custom"){let a=$("#from").value,b=$("#to").value;if(!a||!b)return null;if(a>b)[a,b]=[b,a];return{start:a,end:b}}
  return{start:addDays(today,-(+period-1)),end:today}}
const prevOf=r=>{const n=nDays(r.start,r.end);return{start:addDays(r.start,-n),end:addDays(r.start,-1)}};
const P=r=>({start:r.start+"T00:00:00Z",end:r.end+"T23:59:59Z"});

// ---------- fetching ----------
async function pagesAndEvents(r,max){
  let hits=[],more=true,excl=[];
  for(let i=0;more&&i<max;i++){
    const j=await api("stats/hits",Object.assign(P(r),{limit:100,exclude_paths:excl.join(",")||null}));
    hits=hits.concat(j.hits||[]);more=!!j.more;excl=hits.map(h=>h.path_id)}
  return hits}
async function list(page,r,limit){const j=await api("stats/"+page,Object.assign(P(r),{limit:limit||100}));return{rows:j.stats||[],more:!!j.more}}

async function load(){
  range=currentRange();if(!range)return;
  const cmp=$("#cmp").checked,prev=prevOf(range),token={};load.token=token;
  status("Loading…");
  try{
    const total=await api("stats/total",P(range));
    const ptotal=cmp?await api("stats/total",P(prev)):null;
    const hits=await pagesAndEvents(range,5);
    const phits=cmp?await pagesAndEvents(prev,2):[];
    const [refs,locs,sizes,browsers,systems,langs]=[await list("toprefs",range),await list("locations",range),await list("sizes",range),
      await list("browsers",range,30),await list("systems",range,30),await list("languages",range,30)];
    if(load.token!==token)return;
    draw({total,ptotal,hits,phits,refs,locs,sizes,browsers,systems,langs,cmp,prev});status("")}
  catch(e){if(load.token!==token)return;if(e.auth){signOut("Key not accepted");return}console.error(e);status("Couldn't reach GoatCounter. Try Refresh.")}}
function status(t){$("#status").textContent=t}

// ---------- tables ----------
function table(el,rows,o={}){
  const node=typeof el==="string"?$(el):el;
  if(!rows.length){node.innerHTML=`<p class="empty">None in this period</p>`;return}
  const max=d3.max(rows,d=>d.count)||1,tot=o.total||d3.sum(rows,d=>d.count)||1,lim=o.limit||12,hasChg=rows.some(d=>"chg" in d);
  const tr=d=>`<tr><td class="name" title="${esc(d.title||d.name)}">${esc(d.name)}${d.note?`<small>${esc(d.note)}</small>`:""}</td><td class="bar"><span style="width:${(100*d.count/max).toFixed(1)}%;${d.color?`background:${d.color}`:""}"></span></td><td class="n">${fmt(d.count)}</td><td class="n">${pct(d.count/tot)}</td>${hasChg?`<td class="n">${chg(d.chg)}</td>`:""}</tr>`;
  const head=`<thead><tr><th>${esc(o.label||"Name")}</th><th></th><th class="n">${esc(o.unit||"Visitors")}</th><th class="n">Share</th>${hasChg?`<th class="n">Change</th>`:""}</tr></thead>`;
  node.innerHTML=`<table>${head}<tbody>${rows.slice(0,lim).map(tr).join("")}</tbody></table>${rows.length>lim?`<button class="btn ghost small more" type="button">Show all ${rows.length}</button>`:""}`;
  const b=node.querySelector(".more");if(b)b.onclick=()=>{node.querySelector("tbody").innerHTML=rows.map(tr).join("");b.remove()}}
function chg(c){if(c===undefined)return"";if(c===null)return`<span class="up">new</span>`;if(!isFinite(c))return"";
  return`<span class="${c>0.005?"up":c<-0.005?"down":""}">${c>0?"+":""}${pct(c)}</span>`}
const change=(a,b)=>b?(a-b)/b:(a?null:undefined);
function stack(el,parts,total){
  const t=total||d3.sum(parts,d=>d.count)||1;
  $(el).innerHTML=`<div class="stack">${parts.filter(d=>d.count).map(d=>`<span title="${esc(d.name)}: ${fmt(d.count)}" style="width:${100*d.count/t}%;background:${d.color}"></span>`).join("")}</div>
    <div class="legend">${parts.map(d=>`<span><b style="background:${d.color}"></b>${esc(d.name)} ${pct(d.count/t)}</span>`).join("")}</div>`}

// ---------- names and groups ----------
const PAGE_NAMES={"/":"Home","/plastics":"Plastics","/tyres":"Tyres","/ewaste":"E-waste","/textiles":"Textiles","/explorer":"Data Explorer","/trends":"Trends","/validation":"Validation","/methods":"Methods","/about":"About","/terms":"Terms and privacy","/overview":"Overview"};
const pageName=p=>{const k=p.replace(/\.html$/,"").replace(/\/index$/,"/")||"/";return PAGE_NAMES[k]||k};
const KINDS=[
  ["Search engines",/google|bing|duckduckgo|ecosia|yahoo|yandex|baidu|brave|qwant|startpage|kagi|naver|seznam/],
  ["AI assistants",/chatgpt|openai|perplexity|claude\.ai|anthropic|gemini|copilot|you\.com|phind|deepseek|mistral/],
  ["Social media",/linkedin|lnkd\.in|^t\.co$|twitter|(^|\.)x\.com|facebook|instagram|bsky|bluesky|mastodon|threads|reddit|whatsapp|telegram|youtube|tiktok|substack|hacker news|ycombinator/],
  ["Research and public bodies",/\.ac\.|\.edu|scholar|researchgate|academia|zenodo|wikipedia|un\.org|unep|unitar|basel\.int|oecd|worldbank|europa\.eu|\.gov|\.int$/],
  ["Email",/mail|outlook/]];
const KCOL=()=>[css("--g-lic"),css("--res"),css("--out"),css("--g-umc"),css("--warn"),css("--g-ns"),css("--border")];
const kindOf=n=>{n=String(n||"").toLowerCase();for(const [k,re] of KINDS)if(re.test(n))return k;return"Other sites"};
const INC=[["HIC","High income","--g-hic"],["UMC","Upper-middle income","--g-umc"],["LMC","Lower-middle income","--g-lmc"],["LIC","Low income","--g-lic"],["NC","Not classified","--g-ns"]];
const ISO="AD020AE784AF004AG028AI660AL008AM051AO024AQ010AR032AS016AT040AU036AW533AX248AZ031BA070BB052BD050BE056BF854BG100BH048BI108BJ204BL652BM060BN096BO068BQ535BR076BS044BT064BV074BW072BY112BZ084CA124CC166CD180CF140CG178CH756CI384CK184CL152CM120CN156CO170CR188CU192CV132CW531CX162CY196CZ203DE276DJ262DK208DM212DO214DZ012EC218EE233EG818EH732ER232ES724ET231FI246FJ242FK238FM583FO234FR250GA266GB826GD308GE268GF254GG831GH288GI292GL304GM270GN324GP312GQ226GR300GS239GT320GU316GW624GY328HK344HM334HN340HR191HT332HU348ID360IE372IL376IM833IN356IO086IQ368IR364IS352IT380JE832JM388JO400JP392KE404KG417KH116KI296KM174KN659KP408KR410KW414KY136KZ398LA418LB422LC662LI438LK144LR430LS426LT440LU442LV428LY434MA504MC492MD498ME499MF663MG450MH584MK807ML466MM104MN496MO446MP580MQ474MR478MS500MT470MU480MV462MW454MX484MY458MZ508NA516NC540NE562NF574NG566NI558NL528NO578NP524NR520NU570NZ554OM512PA591PE604PF258PG598PH608PK586PL616PM666PN612PR630PS275PT620PW585PY600QA634RE638RO642RS688RU643RW646SA682SB090SC690SD729SE752SG702SH654SI705SJ744SK703SL694SM674SN686SO706SR740SS728ST678SV222SX534SY760SZ748TC796TD148TF260TG768TH764TJ762TK772TL626TM795TN788TO776TR792TT780TV798TW158TZ834UA804UG800UM581US840UY858UZ860VA336VC670VE862VG092VI850VN704VU548WF876WS882YE887YT175ZA710ZM894ZW716";
const NUM={};for(let i=0;i<ISO.length;i+=5)NUM[ISO.slice(i,i+2)]=ISO.slice(i+2,i+5);
const COMTRADE={TW:"490",FR:"251",NO:"579",IN:"699",CH:"757",US:"842"};  // the site's data uses these codes
let REF=null;  // income group and World Bank region by country, from the site's latest data year
async function refData(){
  if(REF)return REF;
  const [man,world]=await Promise.all([GWTData.manifest(),GWTData.fetch("world-110m.json").then(r=>r.json())]);
  const d=await GWTData.fetch(`plastic_${man.latest}.json`).then(r=>r.json());
  return REF={countries:d.countries,wb:(d.schemes||{}).wb||{},year:man.latest,world}}
const countryCode=id=>{const c=String(id||"").slice(0,2).toUpperCase();return COMTRADE[c]||(NUM[c]?String(+NUM[c]):null)};

// ---------- drawing ----------
let last=null;
function draw(D){
  last=D;const r=range,cmp=D.cmp;
  const pages=D.hits.filter(h=>!h.event),events=D.hits.filter(h=>h.event);
  const visits=D.total.total-(D.total.total_events||0);
  const pvisits=D.ptotal?D.ptotal.total-(D.ptotal.total_events||0):null;
  const days=(D.total.stats||[]).map(s=>({day:s.day,n:s.daily,hourly:s.hourly||[]}));
  const pdays=D.ptotal?(D.ptotal.stats||[]).map(s=>({day:s.day,n:s.daily})):[];
  const busiest=d3.greatest(days,d=>d.n);
  const evSum=pre=>d3.sum(events.filter(e=>e.path.startsWith(pre)),e=>e.count);

  // tiles
  const tile=(k,v,s)=>`<div class="card tile"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s||"&nbsp;"}</div></div>`;
  const vs=(a,b)=>cmp&&b!=null?`${chg(change(a,b))||"–"} on previous ${nDays(r.start,r.end)} days`:"";
  const pev=pre=>d3.sum((D.phits||[]).filter(h=>h.event&&h.path.startsWith(pre)),h=>h.count);
  $("#tiles").innerHTML=[
    tile("Page visits",fmt(visits),vs(visits,pvisits)),
    tile("Visits per day",fmt(Math.round(visits/Math.max(1,days.length||nDays(r.start,r.end)))),span(r.start,r.end)),
    tile("Busiest day",busiest&&busiest.n?fmt(busiest.n):"–",busiest&&busiest.n?nice(busiest.day):""),
    tile("Charts saved",fmt(evSum("save:")),vs(evSum("save:"),cmp?pev("save:"):null)),
    tile("Shares",fmt(evSum("share:")),vs(evSum("share:"),cmp?pev("share:"):null)),
    tile("Data downloads",fmt(evSum("data:")),vs(evSum("data:"),cmp?pev("data:"):null)),
    tile("Links to other sites",fmt(evSum("out:")),vs(evSum("out:"),cmp?pev("out:"):null))].join("");

  drawDays(days,pdays,cmp);
  drawHours(days);

  // pages, with change on the previous period
  const prevBy=new Map();(D.phits||[]).filter(h=>!h.event).forEach(h=>{const k=pageName(h.path);prevBy.set(k,(prevBy.get(k)||0)+h.count)});
  const byPage=d3.rollups(pages,v=>d3.sum(v,h=>h.count),h=>pageName(h.path)).map(([name,count])=>{const o={name,count};if(cmp)o.chg=change(count,prevBy.get(name)||0);return o}).sort((a,b)=>b.count-a.count);
  table("#pages",byPage,{label:"Page",unit:"Visits"});
  CSV.pages=[["Page","Visits","Previous period"],...byPage.map(d=>[d.name,d.count,prevBy.get(d.name)||0])];

  // referrers
  const refs=D.refs.rows.map(d=>({name:d.name||"(unknown)",count:d.count,kind:kindOf(d.name)}));
  const refTotal=d3.sum(refs,d=>d.count);
  const direct=D.refs.more?null:Math.max(0,visits-refTotal);
  const kinds=d3.rollups(refs,v=>d3.sum(v,d=>d.count),d=>d.kind);
  const kc=KCOL(),order=[...KINDS.map(k=>k[0]),"Other sites","Direct or unknown"];
  if(direct!=null)kinds.push(["Direct or unknown",direct]);
  stack("#kinds",order.map((k,i)=>({name:k,count:(kinds.find(x=>x[0]===k)||[0,0])[1],color:kc[i]})).filter(d=>d.count));
  table("#refs",refs.map(d=>({name:d.name,count:d.count,note:d.kind})),{label:"Site"});
  CSV.refs=[["Referring site","Type","Visitors"],...refs.map(d=>[d.name,d.kind,d.count]),...(direct!=null?[["(direct or unknown)","Direct or unknown",direct]]:[])];

  // countries, income groups and regions
  const locs=D.locs.rows.map(d=>({id:d.id,name:d.name||"(unknown)",count:d.count}));
  table("#countries",locs,{label:"Country"});
  refData().then(R=>drawGroups(locs,R)).catch(e=>{console.error(e);drawGroups(locs,null)});

  // devices
  const simple=(sel,rows,label,key)=>{const x=rows.map(d=>({name:d.name||"(unknown)",count:d.count}));table(sel,x,{label});CSV[key]=[[label,"Visitors"],...x.map(d=>[d.name,d.count])]};
  simple("#sizes",D.sizes.rows,"Screen","sizes");
  simple("#browsers",D.browsers.rows,"Browser","browsers");
  simple("#systems",D.systems.rows,"System","systems");
  simple("#languages",D.langs.rows,"Language","languages");

  // events
  const parts=e=>e.path.split(":");
  const roll=(rows,f)=>d3.rollups(rows,v=>d3.sum(v,e=>e.count),f).map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count);
  const saves=events.filter(e=>e.path.startsWith("save:")),shares=events.filter(e=>e.path.startsWith("share:"));
  const data=events.filter(e=>e.path.startsWith("data:")),out=events.filter(e=>e.path.startsWith("out:"));
  const FMT=["png","svg","csv","json"].map((f,i)=>[f,[css("--out"),css("--in"),css("--res"),css("--warn")][i]]);
  const byFmt=roll(saves,e=>parts(e)[2]||"");
  stack("#savefmt",byFmt.map(d=>({name:d.name.toUpperCase(),count:d.count,color:(FMT.find(f=>f[0]===d.name)||[0,css("--g-ns")])[1]})));
  const byChart=roll(saves,e=>parts(e)[1]||"");table("#saves",byChart,{label:"Chart",unit:"Saves"});
  CSV.saves=[["Chart","Format","Saves"],...saves.map(e=>[parts(e)[1],parts(e)[2],e.count])];
  const byNet=roll(shares,e=>netName(parts(e)[2]||""));
  stack("#sharenet",byNet.map((d,i)=>({name:d.name,count:d.count,color:d3.schemeTableau10[i%10]})));
  table("#shares",roll(shares,e=>parts(e)[1]||""),{label:"Chart or page",unit:"Shares"});
  CSV.shares=[["Chart or page","Network","Shares"],...shares.map(e=>[parts(e)[1],netName(parts(e)[2]),e.count])];
  const byData=roll(data,e=>dataName(parts(e)[1]||""));table("#data",byData,{label:"Download",unit:"Downloads"});
  CSV.data=[["Download","Count"],...byData.map(d=>[d.name,d.count])];
  const byOut=roll(out,e=>parts(e)[1]||"");table("#out",byOut,{label:"Site",unit:"Clicks"});
  CSV.out=[["Site","Clicks"],...byOut.map(d=>[d.name,d.count])];
}
const NETS={linkedin:"LinkedIn",bluesky:"Bluesky",x:"X",facebook:"Facebook",mastodon:"Mastodon",email:"Email",whatsapp:"WhatsApp",reddit:"Reddit",link:"Copied link",apps:"Other apps"};
const netName=n=>NETS[n]||n;
const dataName=n=>({csv:"Get the data: CSV",json:"Get the data: JSON",copy:"Get the data: copied","completeness.csv":"Who reported (CSV)"}[n]||n);

function drawDays(days,pdays,cmp){
  const el=$("#c-days");el.innerHTML="";
  const weekly=days.length>120;
  let cur=days.map(d=>({x:day(d.day),n:d.n})),prv=pdays.map(d=>({x:day(d.day),n:d.n}));
  const toWeeks=a=>d3.rollups(a,v=>Math.round(d3.mean(v,d=>d.n)),d=>+d3.utcMonday.floor(d.x)).map(([x,n])=>({x:new Date(x),n})).sort((a,b)=>a.x-b.x);
  if(weekly){cur=toWeeks(cur);prv=toWeeks(prv)}
  // line up the previous period under the current one
  const shift=cur.length&&prv.length?cur[0].x-prv[0].x:0;prv=prv.map(d=>({x:new Date(+d.x+shift),n:d.n}));
  $("#t-days").textContent=`${weekly?"Average page visits per day, by week":"Page visits per day"}, ${span(range.start,range.end)}`;
  const W=Math.max(320,el.clientWidth||900),H=Math.round(Math.min(320,Math.max(220,W*.28))),m={t:10,r:12,b:34,l:48};
  const x=d3.scaleUtc().domain(d3.extent(cur,d=>d.x)).range([m.l,W-m.r]);
  const y=d3.scaleLinear().domain([0,d3.max([...cur,...(cmp?prv:[])],d=>d.n)||1]).nice().range([H-m.b,m.t]);
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${W} ${H}`).attr("role","img").attr("aria-label",$("#t-days").textContent);
  svg.append("g").attr("class","grid").attr("transform",`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W-m.l-m.r)).tickFormat("")).call(g=>g.select(".domain").remove());
  svg.append("g").attr("class","axis").attr("transform",`translate(0,${H-m.b})`).call(d3.axisBottom(x).ticks(Math.min(cur.length,W/90)).tickFormat(d3.utcFormat(days.length>200?"%b %Y":"%-d %b")));
  svg.append("g").attr("class","axis").attr("transform",`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(d3.format("~s"))).call(g=>g.select(".domain").remove());
  svg.append("text").attr("transform",`translate(12,${(H-m.b+m.t)/2}) rotate(-90)`).attr("text-anchor","middle").text("Visits per day");
  const line=d3.line().x(d=>x(d.x)).y(d=>y(d.n));
  if(cmp&&prv.length)svg.append("path").datum(prv).attr("fill","none").attr("stroke",css("--muted")).attr("stroke-dasharray","4 3").attr("stroke-width",1.5).attr("d",line);
  svg.append("path").datum(cur).attr("fill",css("--in")).attr("fill-opacity",.12).attr("d",d3.area().x(d=>x(d.x)).y0(y(0)).y1(d=>y(d.n)));
  svg.append("path").datum(cur).attr("fill","none").attr("stroke",css("--in")).attr("stroke-width",2).attr("d",line);
  // hover
  const tip=tipEl(),dot=svg.append("circle").attr("r",4).attr("fill",css("--in")).style("display","none");
  svg.append("rect").attr("x",m.l).attr("y",m.t).attr("width",W-m.l-m.r).attr("height",H-m.t-m.b).attr("fill","transparent")
    .on("pointermove",e=>{const [px]=d3.pointer(e),i=d3.bisector(d=>d.x).center(cur,x.invert(px)),d=cur[i];if(!d)return;
      const p=cmp&&prv[i]?prv[i]:null;dot.style("display",null).attr("cx",x(d.x)).attr("cy",y(d.n));
      tip.show(e,`<b>${weekly?"Week of ":""}${nice(iso(d.x))}</b><br>${fmt(d.n)} visits${weekly?" a day":""}${p?`<br>Previous period: ${fmt(p.n)}`:""}`)})
    .on("pointerleave",()=>{dot.style("display","none");tip.hide()});
  $("#k-days").innerHTML=`<span><i></i>${span(range.start,range.end)}</span>${cmp&&prv.length?`<span><i class="prev"></i>Previous period</span>`:""}`;
  CSV.days=[[weekly?"Week starting":"Day",weekly?"Average visits per day":"Visits","Previous period"],...cur.map((d,i)=>[iso(d.x),d.n,prv[i]?prv[i].n:""])];
}

function drawHours(days){
  const el=$("#c-hours");el.innerHTML="";
  const grid=d3.range(7).map(()=>d3.range(24).map(()=>0));
  days.forEach(d=>{const w=(day(d.day).getUTCDay()+6)%7;(d.hourly||[]).forEach((n,h)=>{grid[w][h]+=n||0})});
  const W=Math.max(320,el.clientWidth||520),m={t:6,r:6,b:30,l:34},cw=(W-m.l-m.r)/24,ch=Math.min(26,cw*1.3),H=m.t+m.b+ch*7;
  const max=d3.max(grid.flat())||1,col=d3.scaleSequential(t=>d3.interpolateRgb(css("--raise"),css("--in"))(t)).domain([0,max]);
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${W} ${H}`).attr("role","img").attr("aria-label",$("#t-hours").textContent);
  const WD=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"],tip=tipEl();
  grid.forEach((row,w)=>row.forEach((n,h)=>svg.append("rect").attr("x",m.l+h*cw+.5).attr("y",m.t+w*ch+.5).attr("width",cw-1).attr("height",ch-1).attr("rx",2).attr("fill",col(n))
    .on("pointermove",e=>tip.show(e,`<b>${WD[w]} ${String(h).padStart(2,"0")}:00</b><br>${fmt(n)} visits`)).on("pointerleave",()=>tip.hide())));
  WD.forEach((d,w)=>svg.append("text").attr("x",m.l-6).attr("y",m.t+w*ch+ch/2).attr("dy","0.35em").attr("text-anchor","end").text(d));
  [0,3,6,9,12,15,18,21].forEach(h=>svg.append("text").attr("x",m.l+h*cw).attr("y",H-m.b+14).text(String(h).padStart(2,"0")));
  svg.append("text").attr("x",m.l+(W-m.l-m.r)/2).attr("y",H-4).attr("text-anchor","middle").text("Hour of day");
  CSV.hours=[["Day","Hour","Visits"],...grid.flatMap((row,w)=>row.map((n,h)=>[WD[w],h,n]))];
}

function drawGroups(locs,R){
  const byInc=new Map(INC.map(d=>[d[0],0])),byReg=new Map(),rows=[];
  locs.forEach(l=>{const c=countryCode(l.id),info=R&&c?R.countries[c]:null;
    const g=info&&byInc.has(info[2])?info[2]:"NC",reg=(R&&c&&R.wb[c])||"Not classified";
    byInc.set(g,byInc.get(g)+l.count);byReg.set(reg,(byReg.get(reg)||0)+l.count);rows.push([l.name,l.id,g,reg,l.count])});
  stack("#income",INC.map(([k,n,v])=>({name:n,count:byInc.get(k),color:css(v)})).filter(d=>d.count));
  table("#regions",[...byReg].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count),{label:"Region"});
  CSV.groups=[["Country","Code","Income group"+(R?` (World Bank, ${R.year})`:""),"World Bank region","Visitors"],...rows];
  CSV.countries=[["Country","Code","Visitors"],...locs.map(l=>[l.name,l.id,l.count])];
  drawMap(locs,R)}

function drawMap(locs,R){
  const el=$("#map");el.innerHTML="";$("#mapkey").innerHTML="";if(!R||!R.world)return;
  const feats=topojson.feature(R.world,R.world.objects.countries).features.filter(f=>f.id!=="010");
  const by=new Map();locs.forEach(l=>{const n=NUM[String(l.id||"").slice(0,2).toUpperCase()];if(n)by.set(n,(by.get(n)||0)+l.count)});
  const W=Math.max(320,el.clientWidth||900),H=Math.round(W*.46);
  const proj=d3.geoNaturalEarth1().fitExtent([[2,2],[W-2,H-2]],{type:"FeatureCollection",features:feats}),path=d3.geoPath(proj);
  const max=d3.max([...by.values()])||1,col=d3.scaleSequentialLog(t=>d3.interpolateRgb(css("--raise"),css("--in"))(.2+.8*t)).domain([1,Math.max(2,max)]);
  const svg=d3.select(el).append("svg").attr("viewBox",`0 0 ${W} ${H}`).attr("role","img").attr("aria-label","Map of visitors by country"),tip=tipEl();
  svg.selectAll("path").data(feats).join("path").attr("class","c").attr("d",path)
    .attr("fill",f=>by.get(f.id)?col(by.get(f.id)):css("--raise"))
    .on("pointermove",(e,f)=>tip.show(e,`<b>${esc((f.properties||{}).name||"")}</b><br>${fmt(by.get(f.id)||0)} visitors`)).on("pointerleave",()=>tip.hide());
  const steps=[1,Math.round(Math.sqrt(max)),max].filter((v,i,a)=>a.indexOf(v)===i);
  $("#mapkey").innerHTML=`<span><b style="background:${css("--raise")};outline:1px solid ${css("--border")}"></b>None</span>`+steps.map(v=>`<span><b style="background:${col(v)}"></b>${fmt(v)}</span>`).join("")+`<span>Visitors</span>`}

let tipNode=null;
function tipEl(){if(!tipNode){tipNode=document.createElement("div");tipNode.className="tip";tipNode.hidden=true;document.body.appendChild(tipNode)}
  return{show(e,h){tipNode.innerHTML=h;tipNode.hidden=false;const w=tipNode.offsetWidth;tipNode.style.left=Math.min(innerWidth-w-8,e.clientX+12)+"px";tipNode.style.top=(e.clientY+14)+"px"},hide(){tipNode.hidden=true}}}

// ---------- CSV ----------
document.addEventListener("click",e=>{const b=e.target.closest("[data-csv]");if(!b)return;const rows=CSV[b.dataset.csv];if(!rows)return;
  const q=v=>{v=v==null?"":String(v);return/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v};
  const blob=new Blob(["﻿"+rows.map(r=>r.map(q).join(",")).join("\r\n")],{type:"text/csv"}),a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=`gwt-usage-${b.dataset.csv}-${range.start}-to-${range.end}.csv`;document.body.appendChild(a);a.click();a.remove()});

// ---------- sign in and controls ----------
function show(){
  $("#off").hidden=!!configured;
  $("#sitebox").hidden=!!configured;$("#site").required=!configured;$("#site").value=SITE;
  const ok=!!(SITE&&KEY);$("#signin").hidden=ok;$("#dash").hidden=!ok;
  $("#gclink").href=SITE?`https://${SITE}.goatcounter.com/`:"https://www.goatcounter.com/";
  if(ok)load()}
function signOut(msg){KEY="";store.del(K_KEY);$("#serr").textContent=msg||"";show();$("#key").focus()}
$("#sform").addEventListener("submit",e=>{e.preventDefault();
  const keep=$("#remember").checked;KEY=$("#key").value.trim();$("#key").value="";
  if(!configured){SITE=$("#site").value.trim().toLowerCase().replace(/^https?:\/\//,"").replace(/\.goatcounter\.com.*$/,"");store.set(K_SITE,SITE,true)}
  if(!/^[a-z0-9-]+$/.test(SITE)){$("#serr").textContent="Check the site code";return}
  store.set(K_KEY,KEY,keep);$("#serr").textContent="";
  // the first time this device signs in, stop counting its own visits
  try{if(!localStorage.getItem(K_SEEN)){localStorage.setItem(K_SEEN,"1");localStorage.setItem("skipgc","t")}}catch(err){}
  $("#skipme").checked=skipped();show()});
$("#signout").onclick=()=>signOut("");
$("#refresh").onclick=()=>load();
$("#cmp").onchange=()=>load();
$("#period").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;period=b.dataset.p;
  $("#period").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));
  $("#custom").hidden=period!=="custom";
  if(period==="custom"){if(!$("#from").value&&range){$("#from").value=range.start;$("#to").value=range.end}}
  load()});
["#from","#to"].forEach(s=>$(s).addEventListener("change",()=>load()));
const skipped=()=>{try{return localStorage.getItem("skipgc")==="t"}catch(e){return false}};
$("#skipme").checked=skipped();
$("#skipme").onchange=e=>{try{e.target.checked?localStorage.setItem("skipgc","t"):localStorage.removeItem("skipgc")}catch(err){}};
let rt;addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(()=>{if(last)draw(last)},200)});
const today=iso(new Date());$("#to").max=today;$("#from").max=today;
show();
})();
