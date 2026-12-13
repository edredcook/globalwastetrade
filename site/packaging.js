// Packaging page (Ed, 13 December 2026: a page of its own, out of the main Explorer).
// Reported: packaging statistics as published (packaging_reported.json). Against customs: packaging reported as sent
// abroad beside customs exports of the same material (packaging_check.json). Both built by pipeline/build_packaging.py.
// Exporters' and importers' customs reports are separate views and are never added together.
(function(){
"use strict";
var esc=function(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})};
var tip=document.getElementById("tip");
(function(){var m=document.querySelector("header.mast");if(!m)return;
  var set=function(){document.documentElement.style.setProperty("--mast-h",m.offsetHeight+"px")};set();
  if(window.ResizeObserver)new ResizeObserver(set).observe(m);else addEventListener("resize",set)})();
function showTip(e,html){tip.innerHTML=html;tip.hidden=false;var x=e.clientX+14,y=e.clientY+14;
  var w=tip.offsetWidth,h=tip.offsetHeight;if(x+w>innerWidth-8)x=e.clientX-w-14;if(y+h>innerHeight-8)y=e.clientY-h-14;
  tip.style.left=x+"px";tip.style.top=y+"px"}
function hideTip(){tip.hidden=true}
// Site rounding rule: whole numbers from 10 up, one decimal place below 10
function rnd(n){var a=Math.abs(n);
  return a<9.95?n.toLocaleString("en-GB",{minimumFractionDigits:1,maximumFractionDigits:1}):Math.round(n).toLocaleString("en-GB")}
function fmt(v){if(v==null)return "–";var a=Math.abs(v);
  if(a>=999500)return rnd(v/1e6)+" Mt";if(a>=999.5)return rnd(v/1e3)+" kt";return rnd(v)+" t"}
function seg(el,opts,cur,on){
  el.innerHTML=opts.map(function(o){return '<button type="button" data-v="'+o[0]+'" aria-pressed="'+(String(cur)===String(o[0]))+'">'+esc(o[1])+"</button>"}).join("");
  el.onclick=function(e){var b=e.target.closest("button");if(!b||b.disabled)return;
    [].forEach.call(el.children,function(c){c.setAttribute("aria-pressed",String(c===b))});on(b.dataset.v)}}
var css=function(v){return getComputedStyle(document.documentElement).getPropertyValue(v).trim()};

// ---------- tabs ----------
var TABS={reported:"reported",customs:"against-customs",data:"get-the-data"};
function setTab(t,push){
  document.querySelectorAll(".xtabs [data-tab]").forEach(function(a){a.setAttribute("aria-selected",String(a.dataset.tab===t))});
  document.querySelectorAll("[data-panel]").forEach(function(p){p.hidden=p.dataset.panel!==t});
  if(push)history.replaceState(history.state,"","#"+TABS[t]);
  if(t==="reported"&&R.draw)R.draw()}
function fromHash(){var h=location.hash.slice(1);for(var k in TABS)if(TABS[k]===h)return k;return "reported"}
document.querySelector(".xtabs").addEventListener("click",function(e){var a=e.target.closest("[data-tab]");if(!a)return;e.preventDefault();setTab(a.dataset.tab,true)});
addEventListener("hashchange",function(){setTab(fromHash())});

var SITE_NOTE="Global Waste Trade Data Observatory, globalwastetrade.org, CC BY 4.0.";
var EUROSTAT="Eurostat, env_waspac",NPWD="Environment Agency, National Packaging Waste Database";

// ---------- Reported ----------
var R={st:{chart:"year",mat:"plastic",place:"DEU",year:null}};
var MATS=[["all","All packaging"],["paper","Paper and card"],["plastic","Plastic"],["glass","Glass"],["aluminium","Aluminium"],["steel","Steel"],["wood","Wood"]];
var MATN={};MATS.forEach(function(m){MATN[m[0]]=m[1]});
var OPN={generated:"Packaging generated",recycled:"Recycled",in_country:"Recycled in the country",other_eu:"Recycled in other EU countries",outside_eu:"Recycled outside the EU"};
// stacked parts, bottom up
var PARTS=[["in_country","Recycled in the country","var(--in)"],["other_eu","Recycled in other EU countries","var(--res)"],["outside_eu","Recycled outside the EU","var(--out)"],
  ["unsplit","Recycled, destination not reported","var(--g-ns)"]];
var UKPARTS=[["net","Exported, net","var(--out)"]];

function ukSeries(P,mat){var u=P.uk,net=(u.exported_t||{})[mat]||{},gk=mat==="glass"?"glass_all":mat,gross=(u.gross_exported_t||{})[gk]||{};
  return {net:net,gross:gross,glassAll:mat==="glass"}}
function yearRows(P,place,mat){ // [{year, parts{}, line}] for one place and material
  if(place==="GBR"){var s=ukSeries(P,mat),ys={};Object.keys(s.net).concat(Object.keys(s.gross)).forEach(function(y){ys[y]=1});
    return Object.keys(ys).sort().map(function(y){return {year:+y,parts:{net:s.net[y]},line:s.gross[y]}})}
  var d=((P.eurostat[place]||{})[mat])||{};
  return Object.keys(d).sort().map(function(y){var o=d[y],p={},split=o.in_country!=null||o.other_eu!=null||o.outside_eu!=null;
    if(split){p.in_country=o.in_country;p.other_eu=o.other_eu;p.outside_eu=o.outside_eu}else p.unsplit=o.recycled;
    return {year:+y,parts:p,line:o.generated,raw:o}}).filter(function(r){return r.line!=null||Object.keys(r.parts).some(function(k){return r.parts[k]!=null})})}
function rankRows(P,mat,year){
  var out=[];Object.keys(P.eurostat).forEach(function(iso){if(iso==="EU27")return;
    var o=((P.eurostat[iso][mat]||{})[year]);if(!o||(o.other_eu==null&&o.outside_eu==null))return;
    out.push({iso:iso,parts:{other_eu:o.other_eu||0,outside_eu:o.outside_eu||0},src:"eurostat"})});
  var n=(((P.uk||{}).exported_t||{})[mat]||{})[year];
  if(n!=null)out.push({iso:"GBR",parts:{abroad:n},src:"npwd"});
  out.forEach(function(r){r.total=Object.keys(r.parts).reduce(function(a,k){return a+(r.parts[k]||0)},0)});
  return out.filter(function(r){return r.total>0}).sort(function(a,b){return b.total-a.total})}
function rankYears(P,mat){var ys={};Object.keys(P.eurostat).forEach(function(iso){if(iso==="EU27")return;var d=P.eurostat[iso][mat]||{};
    Object.keys(d).forEach(function(y){if(d[y].other_eu!=null||d[y].outside_eu!=null)ys[y]=1})});
  Object.keys((((P.uk||{}).exported_t||{})[mat])||{}).forEach(function(y){ys[y]=1});
  return Object.keys(ys).map(Number).sort()}

function drawYear(P,el,st){
  var rows=yearRows(P,st.place,st.mat),uk=st.place==="GBR",parts=uk?UKPARTS:PARTS,name=P.names[st.place]||st.place;
  var mlab=MATN[st.mat].toLowerCase(),ttl;
  if(uk)ttl=(st.mat==="glass"?"Glass (re-melt)":st.mat==="all"?"All":MATN[st.mat])+" packaging exported for recycling, "+name+", tonnes";
  else ttl=(st.mat==="all"?"Packaging":MATN[st.mat]+" packaging")+" recycled, by where it was recycled, "+name+", tonnes";
  document.getElementById("rep-title").textContent=ttl;R.title=ttl;
  if(!rows.length){el.innerHTML='<p class="empty">No report for '+esc(name)+", "+esc(mlab)+".</p>";legend([],null);return}
  var W=Math.max(320,el.clientWidth||800),H=Math.round(Math.min(440,Math.max(280,W*.5))),m={t:12,r:12,b:28,l:58};
  var x=d3.scaleBand().domain(rows.map(function(r){return r.year})).range([m.l,W-m.r]).padding(.22);
  var top=d3.max(rows,function(r){var s=0;parts.forEach(function(p){s+=r.parts[p[0]]||0});return Math.max(s,r.line||0)})||1;
  var y=d3.scaleLinear().domain([0,top]).nice().range([H-m.b,m.t]);
  var svg=d3.select(el).html("").append("svg").attr("viewBox","0 0 "+W+" "+H).attr("role","img").attr("aria-label",ttl);
  svg.append("g").attr("class","grid").attr("transform","translate("+m.l+",0)").call(d3.axisLeft(y).ticks(5).tickSize(-(W-m.l-m.r)).tickFormat(""));
  svg.append("g").attr("class","axis").attr("transform","translate("+m.l+",0)").call(d3.axisLeft(y).ticks(5).tickFormat(function(v){return fmt(v).replace(" t","")+(v<1000?" t":"")}));
  var every=Math.ceil(rows.length/Math.max(4,Math.floor((W-m.l)/46)));
  svg.append("g").attr("class","axis").attr("transform","translate(0,"+(H-m.b)+")").call(d3.axisBottom(x).tickValues(x.domain().filter(function(d,i){return i%every===0})).tickSizeOuter(0));
  var g=svg.append("g");
  rows.forEach(function(r){var y0=0;parts.forEach(function(p){var v=r.parts[p[0]];if(!v)return;
    g.append("rect").attr("x",x(r.year)).attr("width",x.bandwidth()).attr("y",y(y0+v)).attr("height",Math.max(0,y(y0)-y(y0+v))).attr("fill",p[2]);y0+=v})});
  var ln=rows.filter(function(r){return r.line!=null});
  if(ln.length){var line=d3.line().x(function(r){return x(r.year)+x.bandwidth()/2}).y(function(r){return y(r.line)});
    svg.append("path").attr("d",line(ln)).attr("fill","none").attr("stroke","var(--ink)").attr("stroke-width",2);
    svg.selectAll("circle.pt").data(ln).enter().append("circle").attr("cx",function(r){return x(r.year)+x.bandwidth()/2}).attr("cy",function(r){return y(r.line)}).attr("r",3).attr("fill","var(--ink)")}
  // hover: one band per year
  svg.append("g").selectAll("rect").data(rows).enter().append("rect").attr("x",function(r){return x(r.year)-x.step()*x.paddingInner()/2}).attr("width",x.step())
    .attr("y",m.t).attr("height",H-m.t-m.b).attr("fill","transparent")
    .on("mousemove",function(e,r){var h="<b>"+esc(name)+", "+r.year+"</b>";
      if(uk){h+="<br>Exported, net: "+fmt(r.parts.net);if(r.line!=null)h+="<br>Exported, gross"+(st.mat==="glass"?" (all glass)":"")+": "+fmt(r.line)}
      else{["generated","recycled","in_country","other_eu","outside_eu"].forEach(function(k){if(r.raw[k]!=null)h+="<br>"+OPN[k]+": "+fmt(r.raw[k])})}
      showTip(e,h)}).on("mouseleave",hideTip);
  var used=parts.filter(function(p){return rows.some(function(r){return r.parts[p[0]]})});
  legend(used,ln.length?(uk?"Exported, gross"+(st.mat==="glass"?" (all glass)":""):"Packaging generated"):null);
  document.getElementById("rep-src").innerHTML="Source: "+(uk?esc(NPWD)+'. <a href="https://npwd.environment-agency.gov.uk/public/PublicSummaryData.aspx" target="_blank" rel="noopener">Public summary data</a>':
    esc(EUROSTAT)+'. <a href="https://ec.europa.eu/eurostat/databrowser/view/env_waspac/default/table" target="_blank" rel="noopener">Data browser</a>');
  R.rows=rows;R.kind="year"}
function drawRank(P,el,st){
  var rows=rankRows(P,st.mat,st.year),mlab=st.mat==="all"?"Packaging":MATN[st.mat]+" packaging";
  var ttl=mlab+" sent abroad for recycling, by country, "+st.year+", tonnes";
  document.getElementById("rep-title").textContent=ttl;R.title=ttl;
  if(!rows.length){el.innerHTML='<p class="empty">No report for '+st.year+".</p>";legend([],null);return}
  var P2=[["other_eu","To other EU countries","var(--res)"],["outside_eu","Outside the EU","var(--out)"],["abroad","Abroad, destination not published","var(--warn)"]];
  var W=Math.max(320,el.clientWidth||800),bh=20,m={t:6,r:70,b:26,l:130},H=m.t+m.b+rows.length*(bh+6);
  var x=d3.scaleLinear().domain([0,d3.max(rows,function(r){return r.total})]).nice().range([m.l,W-m.r]);
  var y=d3.scaleBand().domain(rows.map(function(r){return r.iso})).range([m.t,H-m.b]).padding(.22);
  var svg=d3.select(el).html("").append("svg").attr("viewBox","0 0 "+W+" "+H).attr("role","img").attr("aria-label",ttl);
  svg.append("g").attr("class","grid").attr("transform","translate(0,"+(H-m.b)+")").call(d3.axisBottom(x).ticks(5).tickSize(-(H-m.t-m.b)).tickFormat(""));
  svg.append("g").attr("class","axis").attr("transform","translate(0,"+(H-m.b)+")").call(d3.axisBottom(x).ticks(5).tickFormat(function(v){return fmt(v)}));
  rows.forEach(function(r){var x0=0;
    svg.append("text").attr("class","lab").attr("x",m.l-8).attr("y",y(r.iso)+y.bandwidth()/2).attr("dy",".35em").attr("text-anchor","end").text(P.names[r.iso]||r.iso);
    P2.forEach(function(p){var v=r.parts[p[0]];if(!v)return;
      svg.append("rect").attr("x",x(x0)).attr("width",Math.max(0,x(x0+v)-x(x0))).attr("y",y(r.iso)).attr("height",y.bandwidth()).attr("fill",p[2]);x0+=v});
    svg.append("text").attr("class","val").attr("x",x(r.total)+6).attr("y",y(r.iso)+y.bandwidth()/2).attr("dy",".35em").text(fmt(r.total));
    svg.append("rect").attr("x",0).attr("width",W).attr("y",y(r.iso)-y.step()*y.paddingInner()/2).attr("height",y.step()).attr("fill","transparent")
      .on("mousemove",function(e){var h="<b>"+esc(P.names[r.iso]||r.iso)+", "+st.year+"</b>";
        P2.forEach(function(p){if(r.parts[p[0]]!=null)h+="<br>"+p[1]+": "+fmt(r.parts[p[0]])});
        h+='<br><span style="color:var(--muted)">'+esc(r.src==="npwd"?NPWD:EUROSTAT)+"</span>";showTip(e,h)}).on("mouseleave",hideTip)});
  legend(P2.filter(function(p){return rows.some(function(r){return r.parts[p[0]]})}),null);
  document.getElementById("rep-src").innerHTML="Sources: "+esc(EUROSTAT)+"; "+esc(NPWD)+".";
  R.rows=rows;R.kind="rank"}
function legend(parts,line){
  document.getElementById("rep-leg").innerHTML=parts.map(function(p){return '<li><i style="background:'+p[2]+'"></i>'+esc(p[1])+"</li>"}).join("")+
    (line?'<li><i class="ln" style="background:var(--ink)"></i>'+esc(line)+"</li>":"")}

function initReported(P){
  var st=R.st,el=document.getElementById("rep-chart"),place=document.getElementById("r-place"),yr=document.getElementById("r-year");
  var isos=Object.keys(P.eurostat).filter(function(i){return i!=="EU27"}).concat(["GBR"]).sort(function(a,b){return (P.names[a]||a).localeCompare(P.names[b]||b)});
  place.innerHTML='<option value="EU27">EU-27</option>'+isos.map(function(i){return '<option value="'+i+'">'+esc(P.names[i]||i)+"</option>"}).join("");
  place.value=st.place;
  // default year: the latest with at least half as many reporting countries as the best-covered year
  function years(){var ys=rankYears(P,st.mat);if(st.year==null||ys.indexOf(+st.year)<0){
      var n=ys.map(function(y){return rankRows(P,st.mat,y).length}),top=Math.max.apply(null,n.concat([0]));
      for(var i=ys.length-1;i>=0;i--)if(n[i]*2>=top){st.year=ys[i];break}}
    yr.innerHTML=ys.slice().reverse().map(function(y){return "<option>"+y+"</option>"}).join("");yr.value=st.year}
  R.draw=function(){if(document.querySelector('[data-panel="reported"]').hidden)return;
    document.getElementById("r-place-c").hidden=st.chart!=="year";document.getElementById("r-year-c").hidden=st.chart!=="rank";
    if(st.chart==="year")drawYear(P,el,st);else{years();drawRank(P,el,st)}};
  seg(document.getElementById("r-chart"),[["year","By year"],["rank","Ranking"]],st.chart,function(v){st.chart=v;R.draw()});
  seg(document.getElementById("r-mat"),MATS,st.mat,function(v){st.mat=v;R.draw()});
  place.onchange=function(){st.place=place.value;R.draw()};
  yr.onchange=function(){st.year=+yr.value;R.draw()};
  var t;addEventListener("resize",function(){clearTimeout(t);t=setTimeout(R.draw,150)});
  R.draw()}

function reportedSpec(P){ // every published value, one row each
  var rows=[],ys=[];
  Object.keys(P.eurostat).forEach(function(iso){Object.keys(P.eurostat[iso]).forEach(function(mat){if(!MATN[mat]&&mat!=="metal")return;
    var d=P.eurostat[iso][mat];Object.keys(d).forEach(function(y){ys.push(+y);Object.keys(d[y]).forEach(function(op){
      rows.push({country:P.names[iso]||iso,iso:iso,material:MATN[mat]||"Metal (aluminium and steel)",year:+y,measure:OPN[op],t:d[y][op],source:EUROSTAT})})})})});
  [["exported_t","Exported for recycling, net"],["gross_exported_t","Exported for recycling, gross"]].forEach(function(k){
    var d=(P.uk||{})[k[0]]||{};Object.keys(d).forEach(function(mat){Object.keys(d[mat]).forEach(function(y){ys.push(+y);
      rows.push({country:P.names.GBR||"United Kingdom",iso:"GBR",material:mat==="glass_all"?"Glass (all)":mat==="glass"?"Glass (re-melt)":MATN[mat]||mat,year:+y,measure:k[1],t:d[mat][y],source:NPWD})})})});
  ys.sort(function(a,b){return a-b});
  return {name:["packaging","reported statistics","europe",ys[0]+"-"+ys[ys.length-1]],title:"Packaging statistics as published",
    eachRow:"One country (or the EU-27), material, year and measure, as the source published it",
    materials:"Packaging: all packaging, paper and card, plastic, glass, metal, aluminium, steel and wood, as each source defines them.",
    reporter:"Packaging statistics, not customs reports",filters:"Countries that publish packaging statistics: EU-27 countries, Norway, Iceland and Liechtenstein (Eurostat) and the UK (National Packaging Waste Database).",
    notes:[["Eurostat",P.sources.eurostat+(P.eurostat_updated?" (updated "+String(P.eurostat_updated).slice(0,10)+")":"")],["UK",P.sources.npwd]],
    years:ys[0]+" to "+ys[ys.length-1],source:EUROSTAT+"; "+NPWD,link:location.href.split("#")[0]+"#reported",
    cols:[["country","Country","text"],["iso","ISO code","text","iso3"],["material","Material","text"],["year","Year","year"],["measure","Measure","text"],["t","Packaging (tonnes)","t","packaging_t"],["source","Source","text"]],rows:rows}}

// ---------- Against customs ----------
var C={st:{mat:"plastic",dest:"all",view:"x",uk:"net"}};
var CMATS=[["paper","Paper"],["plastic","Plastic"],["glass","Glass"],["aluminium","Aluminium"]],
    DEST=[["all","All destinations"],["eu","To other EU countries"],["other","Outside the EU"]],
    VIEW=[["x","Exporter's report"],["m","Importers' reports"]],
    SRC={eurostat:EUROSTAT,npwd:NPWD},DL={eu:"to other EU countries",other:"outside the EU",all:"abroad"};
function parts(r,dest,uk){ // packaging, exporter's report, importers' reports, for one destination
  var pk=r.source==="npwd"&&uk==="gross"?(r.pk_gross!=null?r.pk_gross:null):r.pk;
  if(dest==="all")return [pk,r.x_eu+r.x_other,r.m_eu+r.m_other];
  if(r.source==="npwd")return [null,null,null];
  return dest==="eu"?[r.pk_eu,r.x_eu,r.m_eu]:[r.pk_other,r.x_other,r.m_other]}
function initCustoms(K){
  var st=C.st,MCODE=function(m){return K.materials[m].code.replace(/ \(.*\)/,"")};
  function draw(){
    var rows=K.materials[st.mat].rows,yrs=[],by={},hasGross=rows.some(function(r){return r.pk_gross!=null});
    document.getElementById("pkuk-c").hidden=!hasGross;
    var ukg=hasGross?st.uk:"net";
    rows.forEach(function(r){if(yrs.indexOf(r.year)<0)yrs.push(r.year);(by[r.iso]=by[r.iso]||{})[r.year]=r});yrs.sort();
    var isos=Object.keys(by).sort(function(a,b){return K.names[a].localeCompare(K.names[b])});
    var mname=CMATS.filter(function(m){return m[0]===st.mat})[0][1];
    document.getElementById("cus-title").textContent=mname+" packaging reported as sent "+DL[st.dest]+", per cent of customs exports ("+MCODE(st.mat)+", "+(st.view==="x"?"exporter's report":"importers' reports")+")";
    var tb=document.getElementById("pktable");
    tb.tHead.innerHTML="<tr><th>Country</th>"+yrs.map(function(y){return "<th>"+y+"</th>"}).join("")+"</tr>";
    tb.tBodies[0].innerHTML=isos.map(function(iso){
      return "<tr><td>"+esc(K.names[iso])+"</td>"+yrs.map(function(y){var r=by[iso][y];if(!r)return "<td></td>";
        var p=parts(r,st.dest,ukg),ex=st.view==="x"?p[1]:p[2],ot=st.view==="x"?p[2]:p[1];
        if(p[0]==null)return '<td title="No destination reported">·</td>';
        if(!ex)return '<td data-i="'+iso+'" data-y="'+y+'">'+(p[0]?"No exports":"–")+"</td>";
        var pc=p[0]/ex*100,hi=pc>100,both=hi&&ot&&p[0]/ot>1;
        return '<td class="'+(hi?"hi":"v")+(both?" hi2":"")+'" style="--p:'+Math.min(pc,100)/100+'" data-i="'+iso+'" data-y="'+y+'">'+rnd(pc)+"%</td>"}).join("")+"</tr>"}).join("");
    tb.tBodies[0].onmousemove=function(e){var td=e.target.closest("td[data-i]");if(!td){hideTip();return}
      var r=by[td.dataset.i][+td.dataset.y],p=parts(r,st.dest,ukg);
      showTip(e,"<b>"+esc(K.names[r.iso])+", "+r.year+"</b><br>Packaging reported as sent "+DL[st.dest]+" for recycling"+(r.source==="npwd"?" ("+ukg+")":"")+": "+fmt(p[0])+
        "<br>Customs exports, exporter's report: "+fmt(p[1])+"<br>Customs exports, importers' reports: "+fmt(p[2])+
        '<br><span style="color:var(--muted)">'+esc(SRC[r.source])+"</span>")};
    tb.tBodies[0].onmouseleave=hideTip;
    document.getElementById("pkkey").innerHTML='<li><i style="background:color-mix(in srgb,var(--in) 45%,transparent)"></i>Up to 100%</li>'+
      '<li><i style="background:color-mix(in srgb,var(--g-hic) 22%,transparent)"></i>Above 100%</li>'+
      '<li><i style="box-shadow:inset 0 0 0 2px var(--g-hic)"></i>Above 100% of both reports</li><li>· No destination reported</li>';
    document.getElementById("cus-src").textContent="Sources: "+EUROSTAT+"; "+NPWD+"; UN Comtrade. The UK counts as an EU country to 2020."}
  seg(document.getElementById("pkmat"),CMATS.map(function(m){return [m[0],m[1]+" ("+MCODE(m[0])+")"]}),st.mat,function(v){st.mat=v;draw()});
  seg(document.getElementById("pkdest"),DEST,st.dest,function(v){st.dest=v;draw()});
  seg(document.getElementById("pkview"),VIEW,st.view,function(v){st.view=v;draw()});
  seg(document.getElementById("pkuk"),[["net","Net"],["gross","Gross"]],st.uk,function(v){st.uk=v;draw()});
  draw()}
function customsSpec(K){
  var rows=[],ys=[];
  CMATS.forEach(function(m){K.materials[m[0]].rows.forEach(function(r){ys.push(r.year);
    DEST.forEach(function(d){var p=parts(r,d[0],"net");if(p[0]==null)return;
      rows.push({material:m[1],code:K.materials[m[0]].code,country:K.names[r.iso],year:r.year,source:SRC[r.source],dest:d[1],pk:p[0],pkg:d[0]==="all"&&r.pk_gross!=null?r.pk_gross:"",x:p[1],m:p[2],
        px:p[1]?p[0]/p[1]*100:"",pm:p[2]?p[0]/p[2]*100:""})})})});
  ys.sort(function(a,b){return a-b});
  return {name:["packaging","reported against customs exports","europe",ys[0]+"-"+ys[ys.length-1]],title:"Packaging reported as sent abroad, against customs exports",
    eachRow:"One country, material, year and destination: packaging reported as sent abroad for recycling, beside customs exports of the same material",
    materials:"Paper (HS 4707), plastic (HS 3915), glass (HS 7001) and aluminium (HS 7602).",
    reporter:"Exporter's report and importers' reports as separate columns: never add them together",filters:"Countries that publish packaging sent abroad: EU-27 countries, Norway, Iceland, Liechtenstein (Eurostat) and the UK (National Packaging Waste Database, no destination). 'Other EU countries' includes the UK to 2020.",
    years:ys[0]+" to "+ys[ys.length-1],source:EUROSTAT+"; "+NPWD+"; UN Comtrade",link:location.href.split("#")[0]+"#against-customs",
    cols:[["material","Material","text"],["code","HS code","text"],["country","Country","text"],["year","Year","year"],["source","Packaging source","text"],["dest","Destination","text"],
      ["pk","Packaging reported as sent abroad (tonnes)","t","packaging_reported_t"],["pkg","UK packaging exported, gross (tonnes)","t","uk_packaging_gross_t","UK only: the shipped weight before the agreed protocols take out non-packaging material and contamination."],
      ["x","Customs exports, exporter's report (tonnes)","t","exporter_report_t"],["m","Customs exports, importers' reports (tonnes)","t","importers_reports_t"],
      ["px","Packaging, per cent of exporter's report","pct","packaging_pct_of_exporter_report"],["pm","Packaging, per cent of importers' reports","pct","packaging_pct_of_importers_reports"]],rows:rows}}

// ---------- load, share and downloads ----------
Promise.all([GWTData.fetch("packaging_reported.json").then(function(r){return r.json()}),GWTData.fetch("packaging_check.json").then(function(r){return r.json()})])
.then(function(d){var P=d[0],K=d[1];
  setTab(fromHash());
  initReported(P);initCustoms(K);
  var SPEC={reported:function(){return reportedSpec(P)},customs:function(){return customsSpec(K)}};
  document.querySelectorAll("[data-dl]").forEach(function(b){b.addEventListener("click",function(){
    GWTDown.make(SPEC[b.dataset.dl](),b.dataset.fmt).then(function(r){GWTShare.download(r[0],r[1])})})});
  if(!window.GWTShare)return;
  document.getElementById("rep").appendChild(GWTShare.bar("rep"));
  document.getElementById("cus").appendChild(GWTShare.bar("cus",{formats:["csv","xlsx"]}));
  GWTShare.page={title:function(k){return k==="cus"?document.getElementById("cus-title").textContent:R.title},
    link:function(k){var u=new URL(location.href);u.hash=k==="cus"?"against-customs":"reported";return u.toString()},
    file:function(k,f){
      if(k==="cus")return GWTDown.make(customsSpec(K),f);
      if(f==="csv"||f==="xlsx"){var st=R.st,rows,cols,ys;
        if(R.kind==="rank"){rows=R.rows.map(function(r){return {country:P.names[r.iso]||r.iso,eu:r.parts.other_eu!=null?r.parts.other_eu:"",other:r.parts.outside_eu!=null?r.parts.outside_eu:"",abroad:r.parts.abroad!=null?r.parts.abroad:"",total:r.total,source:r.src==="npwd"?NPWD:EUROSTAT}});
          cols=[["country","Country","text"],["eu","Recycled in other EU countries (tonnes)","t","other_eu_t"],["outside","Recycled outside the EU (tonnes)","t","outside_eu_t"],["abroad","Exported, destination not published (tonnes)","t","abroad_t"],["total","Sent abroad (tonnes)","t","abroad_total_t"],["source","Source","text"]];
          rows.forEach(function(r){r.outside=r.other});ys=[st.year,st.year]}
        else{rows=R.rows.map(function(r){var o={year:r.year};Object.keys(r.parts).forEach(function(k){o[k]=r.parts[k]!=null?r.parts[k]:""});o.line=r.line!=null?r.line:"";return o});
          cols=st.place==="GBR"?[["year","Year","year"],["net","Exported for recycling, net (tonnes)","t","exported_net_t"],["line","Exported for recycling, gross (tonnes)","t","exported_gross_t"]]:
            [["year","Year","year"],["in_country","Recycled in the country (tonnes)","t","in_country_t"],["other_eu","Recycled in other EU countries (tonnes)","t","other_eu_t"],["outside_eu","Recycled outside the EU (tonnes)","t","outside_eu_t"],["unsplit","Recycled, destination not reported (tonnes)","t","recycled_unsplit_t"],["line","Packaging generated (tonnes)","t","generated_t"]];
          ys=[R.rows[0].year,R.rows[R.rows.length-1].year]}
        return GWTDown.make({name:["packaging",R.kind==="rank"?"sent abroad by country":"recycled by destination",R.kind==="rank"?"europe":(P.names[st.place]||st.place),ys[0]+"-"+ys[1]],title:R.title,
          eachRow:R.kind==="rank"?"One country: packaging reported as sent abroad for recycling":"One year: packaging statistics as published",materials:MATN[st.mat]+" packaging.",reporter:"Packaging statistics, not customs reports",
          filters:"None",years:ys[0]===ys[1]?String(ys[0]):ys[0]+" to "+ys[1],source:EUROSTAT+"; "+NPWD,link:location.href.split("#")[0]+"#reported",cols:cols,rows:rows},f)}
      var svg=GWTShare.domSVG(document.getElementById("rep"),{note:document.getElementById("rep-src").textContent+" "+SITE_NOTE,collapse:".gwt-bar"});
      return f==="svg"?Promise.resolve(["gwt-packaging.svg",svg]):GWTShare.svgToPNG(svg).then(function(b){return ["gwt-packaging.png",b]})}};
}).catch(function(e){console.error(e)});
})();
