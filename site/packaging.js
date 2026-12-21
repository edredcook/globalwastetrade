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
// Axis ticks drop a decimal that only shows zeros (5.0 Mt -> 5 Mt)
function tk(t){return String(t).replace(/\.(\d*?)0+(?!\d)/g,function(m,a){return a?"."+a:""})}
function fmt(v){if(v==null)return "–";var a=Math.abs(v);
  if(a>=999500)return rnd(v/1e6)+" Mt";if(a>=999.5)return rnd(v/1e3)+" kt";return rnd(v)+" t"}
function seg(el,opts,cur,on){
  el.innerHTML=opts.map(function(o){return '<button type="button" data-v="'+o[0]+'" aria-pressed="'+(String(cur)===String(o[0]))+'">'+esc(o[1])+"</button>"}).join("");
  el.onclick=function(e){var b=e.target.closest("button");if(!b||b.disabled)return;
    [].forEach.call(el.children,function(c){c.setAttribute("aria-pressed",String(c===b))});on(b.dataset.v)}}
var css=function(v){return getComputedStyle(document.documentElement).getPropertyValue(v).trim()};

// ---------- tabs ----------
var TABS={reported:"reported",customs:"against-customs",dest:"destinations",data:"get-the-data"};
function setTab(t,push){
  document.querySelectorAll(".xtabs [data-tab]").forEach(function(a){a.setAttribute("aria-selected",String(a.dataset.tab===t))});
  document.querySelectorAll("[data-panel]").forEach(function(p){p.hidden=p.dataset.panel!==t});
  if(push)history.replaceState(history.state,"","#"+TABS[t]);
  if(t==="reported"&&R.draw)R.draw();if(t==="dest"&&D.draw)D.draw()}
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
  if(uk)ttl=(st.mat==="glass"?"Glass (re-melt)":st.mat==="all"?"All":MATN[st.mat])+" packaging exported for recycling, "+name+", tonnes per year";
  else ttl=(st.mat==="all"?"Packaging":MATN[st.mat]+" packaging")+" recycled, by where it was recycled, "+name+", tonnes per year";
  document.getElementById("rep-title").textContent=ttl;R.title=ttl;
  if(!rows.length){el.innerHTML='<p class="empty">No report for '+esc(name)+", "+esc(mlab)+".</p>";legend([],null);return}
  var W=Math.max(320,el.clientWidth||800),H=Math.round(Math.min(440,Math.max(280,W*.5))),m={t:12,r:12,b:28,l:58};
  var x=d3.scaleBand().domain(rows.map(function(r){return r.year})).range([m.l,W-m.r]).padding(.22);
  var top=d3.max(rows,function(r){var s=0;parts.forEach(function(p){s+=r.parts[p[0]]||0});return Math.max(s,r.line||0)})||1;
  var y=d3.scaleLinear().domain([0,top]).nice().range([H-m.b,m.t]);
  var svg=d3.select(el).html("").append("svg").attr("viewBox","0 0 "+W+" "+H).attr("role","img").attr("aria-label",ttl);
  svg.append("g").attr("class","grid").attr("transform","translate("+m.l+",0)").call(d3.axisLeft(y).ticks(5).tickSize(-(W-m.l-m.r)).tickFormat(""));
  svg.append("g").attr("class","axis").attr("transform","translate("+m.l+",0)").call(d3.axisLeft(y).ticks(5).tickFormat(function(v){return tk(fmt(v).replace(" t","")+(v<1000?" t":""))}));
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
  svg.append("g").attr("class","axis").attr("transform","translate(0,"+(H-m.b)+")").call(d3.axisBottom(x).ticks(5).tickFormat(function(v){return tk(fmt(v))}));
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

// ---------- Destinations (modelled) ----------
// Customs routes of each material times the exporter's packaging percentage (pipeline/build_packaging.py).
// Paper and card is every HS 4707.10 route, counted whole, for every exporter.
var D={st:{chart:"rank",mat:"pkpla",ex:"all",year:null,view:"0",line:"us_pet"},files:{}},LN={lines:{},data:{},names:{}};
var DMATS=[["pkpap","Paper and card","HS 4707.10","paper"],["pkpla","Plastic","HS 3915","plastic"],["pkgla","Glass","HS 7001","glass"],["pkalu","Aluminium","HS 7602","aluminium"]];
var DM={};DMATS.forEach(function(m){DM[m[0]]={name:m[1],code:m[2],key:m[3]}});
var EU27=[40,56,100,191,196,203,208,233,246,250,276,300,348,372,380,428,440,442,470,528,616,620,642,703,705,724,752];
var EUISO=["AUT","BEL","BGR","HRV","CYP","CZE","DNK","EST","FIN","FRA","DEU","GRC","HUN","IRL","ITA","LVA","LTU","LUX","MLT","NLD","POL","PRT","ROU","SVK","SVN","ESP","SWE"];
function euPartner(code,year){return EU27.indexOf(code)>=0||(code===826&&year<=2020)}
var VIEWN={"0":"exporters' reports","1":"importers' reports"};
function yearFile(y){if(!D.files[y])D.files[y]=GWTData.fetch("packaging_"+y+".json").then(function(r){return r.json()});return D.files[y]}
function inSet(iso,ex){return ex==="all"||(ex==="EU27"?EUISO.indexOf(iso)>=0:iso===ex)}
function dYears(S){var c=S.streams[D.st.mat]||{},ys={};Object.keys(c).forEach(function(v){Object.keys(c[v]).forEach(function(i){Object.keys(c[v][i]).forEach(function(y){ys[y]=1})})});
  return Object.keys(ys).map(Number).sort()}
function exName(S,ex){return ex==="all"?(D.st.mat==="pkpap"?"all exporters":"all exporters with packaging statistics"):ex==="EU27"?"EU-27 countries":(S.names[ex]||ex)}
function initDest(S,PCT){
  D._pct=PCT;var st=D.st,el=document.getElementById("dst-chart"),exSel=document.getElementById("d-ex"),yrSel=document.getElementById("d-year");
  function exporters(){var c=((S.streams[st.mat]||{})[st.view])||{},tot={};
    Object.keys(c).forEach(function(i){var s=0;Object.keys(c[i]).forEach(function(y){s+=c[i][y][0]+c[i][y][1]});tot[i]=s});
    var isos=Object.keys(tot).filter(function(i){return tot[i]>0}).sort(function(a,b){return (S.names[a]||a).localeCompare(S.names[b]||b)});
    exSel.innerHTML='<option value="all">'+(st.mat==="pkpap"?"All exporters":"All exporters with packaging statistics")+'</option><option value="EU27">EU-27</option>'+
      isos.map(function(i){return '<option value="'+i+'">'+esc(S.names[i]||i)+"</option>"}).join("");
    if(st.ex!=="all"&&st.ex!=="EU27"&&isos.indexOf(st.ex)<0)st.ex="all";exSel.value=st.ex}
  function years(){var ys=dYears(S);if(st.year==null||ys.indexOf(+st.year)<0)st.year=ys.filter(function(y){return y<=2024}).pop()||ys[ys.length-1];
    yrSel.innerHTML=ys.slice().reverse().map(function(y){return "<option>"+y+"</option>"}).join("");yrSel.value=st.year}
  function cov(y){var c=((S.coverage[st.mat]||{})[y]||{})[st.view];if(!c||!c[0])return "";
    if(st.mat==="pkpap")return "Every exporter's HS 4707.10 routes, counted whole ("+VIEWN[st.view]+").";
    return "Exporters with packaging statistics sent "+rnd(c[1]/c[0]*100)+"% of world customs exports of "+DM[st.mat].code+" in "+y+" ("+VIEWN[st.view]+"). Other exporters are excluded."}
  D.draw=function(){if(document.querySelector('[data-panel="dest"]').hidden)return;
    var ln=st.chart==="lines";
    document.getElementById("d-year-c").hidden=st.chart==="time";document.getElementById("d-ex-c").hidden=st.chart==="pct"||ln;
    document.getElementById("d-view-c").hidden=st.chart==="pct"||ln;document.getElementById("d-mat-c").hidden=ln;document.getElementById("d-line-c").hidden=!ln;
    if(ln){linesYears();document.getElementById("dst-src").textContent="Source: US Census Bureau, USA Trade, exports by Schedule B code.";drawLines();return}
    [].forEach.call(document.querySelectorAll("#d-chart button"),function(b){if(b.dataset.v==="pct"){b.disabled=st.mat==="pkpap";if(b.disabled&&st.chart==="pct"){st.chart="rank";b.setAttribute("aria-pressed","false");document.querySelector('#d-chart [data-v="rank"]').setAttribute("aria-pressed","true")}}});
    exporters();years();
    document.getElementById("dst-src").textContent="Sources: UN Comtrade; "+EUROSTAT+"; "+NPWD+".";
    if(st.chart==="rank")drawDRank(S);else if(st.chart==="time")drawDTime(S);else drawPct(PCT)};
  function drawDRank(S){var y=+st.year,m=DM[st.mat];
    var ttl=m.name+" packaging sent abroad from "+exName(S,st.ex)+", by destination, "+y+", tonnes (modelled)";
    document.getElementById("dst-title").textContent=ttl;D.title=ttl;document.getElementById("dst-cov").textContent=cov(y);
    el.innerHTML='<p class="empty">Loading</p>';
    yearFile(y).then(function(doc){if(+st.year!==y||st.chart!=="rank")return;
      var C=doc.countries,by={};(doc.hidden[st.mat]||[]).forEach(function(r){if(String(r[0])!==st.view)return;var ex=C[r[1]],im=C[r[2]];if(!ex||!inSet(ex[0],st.ex))return;
        var k=r[2];by[k]=by[k]||{code:k,iso:im?im[0]:String(k),name:im?im[1]:String(k),t:0,eu:euPartner(r[2],y)};by[k].t+=r[3]});
      var rows=Object.keys(by).map(function(k){return by[k]}).filter(function(r){return r.t>=0.5}).sort(function(a,b){return b.t-a.t});
      D.rows=rows;D.kind="rank";
      if(!rows.length){el.innerHTML='<p class="empty">No routes.</p>';dLegend([]);return}
      var top=rows.slice(0,25),rest=rows.slice(25).reduce(function(a,r){return a+r.t},0);
      if(rest>0)top.push({iso:"_rest",name:"Other destinations ("+(rows.length-25)+")",t:rest,eu:null});
      var total=rows.reduce(function(a,r){return a+r.t},0);
      var W=Math.max(320,el.clientWidth||800),bh=18,mg={t:6,r:110,b:26,l:150},H=mg.t+mg.b+top.length*(bh+6);
      var x=d3.scaleLinear().domain([0,d3.max(top,function(r){return r.t})]).nice().range([mg.l,W-mg.r]);
      var yb=d3.scaleBand().domain(top.map(function(r){return r.iso})).range([mg.t,H-mg.b]).padding(.22);
      var svg=d3.select(el).html("").append("svg").attr("viewBox","0 0 "+W+" "+H).attr("role","img").attr("aria-label",ttl);
      svg.append("g").attr("class","grid").attr("transform","translate(0,"+(H-mg.b)+")").call(d3.axisBottom(x).ticks(5).tickSize(-(H-mg.t-mg.b)).tickFormat(""));
      svg.append("g").attr("class","axis").attr("transform","translate(0,"+(H-mg.b)+")").call(d3.axisBottom(x).ticks(5).tickFormat(function(v){return tk(fmt(v))}));
      top.forEach(function(r){var col=r.eu==null?"var(--g-ns)":r.eu?"var(--res)":"var(--out)";
        svg.append("text").attr("class","lab").attr("x",mg.l-8).attr("y",yb(r.iso)+yb.bandwidth()/2).attr("dy",".35em").attr("text-anchor","end").text(r.name.length>24?r.name.slice(0,23)+"…":r.name);
        svg.append("rect").attr("x",x(0)).attr("width",Math.max(0,x(r.t)-x(0))).attr("y",yb(r.iso)).attr("height",yb.bandwidth()).attr("fill",col);
        svg.append("text").attr("class","val").attr("x",x(r.t)+6).attr("y",yb(r.iso)+yb.bandwidth()/2).attr("dy",".35em").text(fmt(r.t)+" · "+rnd(r.t/total*100)+"%");
        svg.append("rect").attr("x",0).attr("width",W).attr("y",yb(r.iso)-yb.step()*yb.paddingInner()/2).attr("height",yb.step()).attr("fill","transparent")
          .on("mousemove",function(e){showTip(e,"<b>"+esc(r.name)+", "+y+"</b><br>"+esc(m.name)+" packaging received, modelled: "+fmt(r.t)+"<br>"+rnd(r.t/total*100)+"% of the total from "+esc(exName(S,st.ex)))}).on("mouseleave",hideTip)});
      dLegend([["EU partner"+(y<=2020?" (with the UK)":""),"var(--res)"],["Outside the EU","var(--out)"]].concat(rest>0?[["Other destinations","var(--g-ns)"]]:[]))})}
  function drawDTime(S){var m=DM[st.mat],c=((S.streams[st.mat]||{})[st.view])||{},ys=dYears(S);
    var ttl=m.name+" packaging sent abroad from "+exName(S,st.ex)+", tonnes per year (modelled)";
    document.getElementById("dst-title").textContent=ttl;D.title=ttl;
    var rows=ys.map(function(y){var a=0,b=0;Object.keys(c).forEach(function(i){if(!inSet(i,st.ex))return;var v=c[i][y];if(v){a+=v[0];b+=v[1]}});return {year:y,eu:a,other:b}});
    D.rows=rows;D.kind="time";var last=ys.filter(function(y){return y<=2024}).pop();document.getElementById("dst-cov").textContent=cov(last);
    var W=Math.max(320,el.clientWidth||800),H=Math.round(Math.min(420,Math.max(260,W*.45))),mg={t:12,r:12,b:28,l:58};
    var x=d3.scaleBand().domain(ys).range([mg.l,W-mg.r]).padding(.22),
        y=d3.scaleLinear().domain([0,d3.max(rows,function(r){return r.eu+r.other})||1]).nice().range([H-mg.b,mg.t]);
    var svg=d3.select(el).html("").append("svg").attr("viewBox","0 0 "+W+" "+H).attr("role","img").attr("aria-label",ttl);
    svg.append("g").attr("class","grid").attr("transform","translate("+mg.l+",0)").call(d3.axisLeft(y).ticks(5).tickSize(-(W-mg.l-mg.r)).tickFormat(""));
    svg.append("g").attr("class","axis").attr("transform","translate("+mg.l+",0)").call(d3.axisLeft(y).ticks(5).tickFormat(function(v){return tk(fmt(v))}));
    var every=Math.ceil(ys.length/Math.max(4,Math.floor((W-mg.l)/46)));
    svg.append("g").attr("class","axis").attr("transform","translate(0,"+(H-mg.b)+")").call(d3.axisBottom(x).tickValues(ys.filter(function(d,i){return i%every===0})).tickSizeOuter(0));
    rows.forEach(function(r){svg.append("rect").attr("x",x(r.year)).attr("width",x.bandwidth()).attr("y",y(r.eu)).attr("height",y(0)-y(r.eu)).attr("fill","var(--res)");
      svg.append("rect").attr("x",x(r.year)).attr("width",x.bandwidth()).attr("y",y(r.eu+r.other)).attr("height",y(r.eu)-y(r.eu+r.other)).attr("fill","var(--out)");
      svg.append("rect").attr("x",x(r.year)-x.step()*x.paddingInner()/2).attr("width",x.step()).attr("y",mg.t).attr("height",H-mg.t-mg.b).attr("fill","transparent")
        .on("mousemove",function(e){var cv=((S.coverage[st.mat]||{})[r.year]||{})[st.view];
          showTip(e,"<b>"+r.year+"</b><br>To EU partners: "+fmt(r.eu)+"<br>Outside the EU: "+fmt(r.other)+(cv&&cv[0]&&st.mat!=="pkpap"?'<br><span style="color:var(--muted)">Coverage: '+rnd(cv[1]/cv[0]*100)+"% of world customs exports</span>":""))}).on("mouseleave",hideTip)});
    dLegend([["EU partner (with the UK to 2020)","var(--res)"],["Outside the EU","var(--out)"]])}
  // National customs lines that separate packaging-type scrap: reported, not modelled
  function linesYears(){var d=(LN.data[st.line]||{}),ys=Object.keys(d).map(Number).sort();
    if(ys.indexOf(+st.year)<0)st.year=ys.filter(function(y){return y<=2024}).pop()||ys[ys.length-1];
    yrSel.innerHTML=ys.slice().reverse().map(function(y){return "<option>"+y+"</option>"}).join("");yrSel.value=st.year}
  function drawLines(){var L=LN.lines[st.line],y=String(st.year),d=(LN.data[st.line]||{})[y]||{};
    var ttl=L.name.replace(/ \(.*\)$/,"")+" exported from the United States (Schedule B "+L.code+"), by destination, "+y+", tonnes";
    document.getElementById("dst-title").textContent=ttl;D.title=ttl;
    document.getElementById("dst-cov").textContent="Reported: the United States' own customs report for this line.";
    var rows=Object.keys(d).map(function(k){return {iso:k,name:LN.names[k]||k,t:d[k],eu:EUISO.indexOf(k)>=0}}).filter(function(r){return r.t>=0.5}).sort(function(a,b){return b.t-a.t});
    D.rows=rows;D.kind="rank";
    if(!rows.length){el.innerHTML='<p class="empty">No exports.</p>';dLegend([]);return}
    var total=rows.reduce(function(a,r){return a+r.t},0),top=rows.slice(0,25),rest=rows.slice(25).reduce(function(a,r){return a+r.t},0);
    if(rest>0)top.push({iso:"_rest",name:"Other destinations ("+(rows.length-25)+")",t:rest,eu:null});
    var W=Math.max(320,el.clientWidth||800),bh=18,mg={t:6,r:110,b:26,l:150},H=mg.t+mg.b+top.length*(bh+6);
    var x=d3.scaleLinear().domain([0,d3.max(top,function(r){return r.t})]).nice().range([mg.l,W-mg.r]);
    var yb=d3.scaleBand().domain(top.map(function(r){return r.iso})).range([mg.t,H-mg.b]).padding(.22);
    var svg=d3.select(el).html("").append("svg").attr("viewBox","0 0 "+W+" "+H).attr("role","img").attr("aria-label",ttl);
    svg.append("g").attr("class","grid").attr("transform","translate(0,"+(H-mg.b)+")").call(d3.axisBottom(x).ticks(5).tickSize(-(H-mg.t-mg.b)).tickFormat(""));
    svg.append("g").attr("class","axis").attr("transform","translate(0,"+(H-mg.b)+")").call(d3.axisBottom(x).ticks(5).tickFormat(function(v){return tk(fmt(v))}));
    top.forEach(function(r){
      svg.append("text").attr("class","lab").attr("x",mg.l-8).attr("y",yb(r.iso)+yb.bandwidth()/2).attr("dy",".35em").attr("text-anchor","end").text(r.name.length>24?r.name.slice(0,23)+"…":r.name);
      svg.append("rect").attr("x",x(0)).attr("width",Math.max(0,x(r.t)-x(0))).attr("y",yb(r.iso)).attr("height",yb.bandwidth()).attr("fill",r.eu==null?"var(--g-ns)":"var(--in)");
      svg.append("text").attr("class","val").attr("x",x(r.t)+6).attr("y",yb(r.iso)+yb.bandwidth()/2).attr("dy",".35em").text(fmt(r.t)+" · "+rnd(r.t/total*100)+"%")});
    dLegend([["Exports reported by the United States","var(--in)"]].concat(rest>0?[["Other destinations","var(--g-ns)"]]:[]))}
  function drawPct(PCT){var y=String(st.year),m=DM[st.mat],T=((PCT.years[y]||{})[m.key])||{};
    var ttl=m.name+" packaging percentages, by exporter, "+y;document.getElementById("dst-title").textContent=ttl;D.title=ttl;
    document.getElementById("dst-cov").textContent="Packaging reported as sent abroad, per cent of the exporter's customs exports of "+m.code+". Above 100%: the exporter's percentage for both destination groups together, capped at 100%, was used.";
    var isos=Object.keys(T).sort(function(a,b){return (S.names[a]||a).localeCompare(S.names[b]||b)});D.rows=isos.map(function(i){var r=T[i];r.iso=i;return r});D.kind="pct";
    if(!isos.length){el.innerHTML='<p class="empty">No percentages.</p>';dLegend([]);return}
    var p=function(v){return v==null?"–":rnd(v)+"%"},o=function(v){return v!=null&&v>100?' class="over"':""};
    el.innerHTML='<div class="pkwrap"><table class="pct"><thead><tr><th>Exporter</th><th>Report year</th><th>Source</th><th>To EU partners, used</th><th>To EU partners, reported</th><th>Outside the EU, used</th><th>Outside the EU, reported</th></tr></thead><tbody>'+
      isos.map(function(i){var r=T[i],uk=r.source==="npwd";return "<tr><td>"+esc(S.names[i]||i)+"</td><td>"+r.year+'</td><td class="l">'+(uk?"NPWD":"Eurostat")+"</td><td>"+p(r.eu)+"</td><td"+o(r.raw_eu)+">"+(uk?"–":p(r.raw_eu))+"</td><td>"+p(r.other)+"</td><td"+o(r.raw_other)+">"+p(r.raw_other)+"</td></tr>"}).join("")+"</tbody></table></div>";
    dLegend([["Reported above 100%","var(--g-hic)"]]);
    document.getElementById("dst-leg").insertAdjacentHTML("beforeend","<li>UK: one percentage for every destination (no destination published)</li>")}
  function dLegend(items){document.getElementById("dst-leg").innerHTML=items.map(function(i){return '<li><i style="background:'+i[1]+'"></i>'+esc(i[0])+"</li>"}).join("")}
  seg(document.getElementById("d-chart"),[["rank","Destinations"],["time","By year"],["pct","Percentages"]].concat(Object.keys(LN.lines).length?[["lines","US customs lines"]]:[]),st.chart,function(v){st.chart=v;D.draw()});
  seg(document.getElementById("d-line"),Object.keys(LN.lines).map(function(k){return [k,LN.lines[k].name.replace(/ \(.*\)$/,"")]}),st.line,function(v){st.line=v;st.year=null;D.draw()});
  seg(document.getElementById("d-mat"),DMATS.map(function(m){return [m[0],m[1]+" ("+m[2]+")"]}),st.mat,function(v){st.mat=v;D.draw()});
  seg(document.getElementById("d-view"),[["0","Exporters' reports"],["1","Importers' reports"]],st.view,function(v){st.view=v;D.draw()});
  exSel.onchange=function(){st.ex=exSel.value;D.draw()};yrSel.onchange=function(){st.year=+yrSel.value;D.draw()};
  var t;addEventListener("resize",function(){clearTimeout(t);t=setTimeout(D.draw,150)});
  D.draw()}
function seriesSpec(S){var rows=[],ys=[];
  DMATS.forEach(function(m){var c=S.streams[m[0]]||{};Object.keys(c).forEach(function(v){Object.keys(c[v]).forEach(function(i){Object.keys(c[v][i]).forEach(function(y){var a=c[v][i][y];ys.push(+y);
    rows.push({material:m[1],code:m[2],exporter:S.names[i]||i,iso:i,year:+y,view:v==="0"?"Exporters' reports":"Importers' reports",eu:a[0],other:a[1]})})})})});
  ys.sort(function(a,b){return a-b});
  return {name:["packaging","modelled by exporter","world",ys[0]+"-"+ys[ys.length-1]],title:"Packaging sent abroad, modelled, by exporter and year",
    eachRow:"One material, exporter, year and reporter type: modelled packaging sent to EU partners and to others",
    materials:"Paper and card packaging (every HS 4707.10 route, counted whole), and plastic (HS 3915), glass (HS 7001) and aluminium (HS 7602) packaging from exporters with packaging statistics.",
    reporter:"Exporters' reports and importers' reports as separate rows: never add them together",filters:"Plastic, glass and aluminium: exporters with packaging statistics only (EU-27 countries, Norway, Iceland, Liechtenstein and the UK).",
    notes:[["Method","Each customs route of the material times the exporter's packaging percentage for the year and destination group (EU partners, others). The UK has one percentage for every destination. A percentage above 100% is replaced by the exporter's percentage for both groups together, capped at 100%. Years after an exporter's last report use that report's percentage."],["Modelled","These are estimates, not reported values."]],
    years:ys[0]+" to "+ys[ys.length-1],source:"UN Comtrade; "+EUROSTAT+"; "+NPWD,link:location.href.split("#")[0]+"#destinations",
    cols:[["material","Material","text"],["code","HS code","text"],["exporter","Exporter","text"],["iso","ISO code","text","iso3"],["year","Year","year"],["view","Reporter type","text"],
      ["eu","Packaging to EU partners, modelled (tonnes)","t","packaging_to_eu_t"],["other","Packaging to others, modelled (tonnes)","t","packaging_to_others_t"]],rows:rows}}
function pctSpec(S,PCT){var rows=[],ys=Object.keys(PCT.years).sort();
  ys.forEach(function(y){DMATS.slice(1).forEach(function(m){var T=(PCT.years[y]||{})[m[3]]||{};Object.keys(T).forEach(function(i){var r=T[i];
    rows.push({year:+y,material:m[1],code:m[2],exporter:S.names[i]||i,iso:i,ry:r.year,source:r.source==="npwd"?NPWD:EUROSTAT,eu:r.eu,other:r.other,
      reu:r.raw_eu==null?"":r.raw_eu,rot:r.raw_other==null?"":r.raw_other,pooled:r.pooled?"Yes":"No",pkeu:r.pk_eu==null?"":r.pk_eu,pkot:r.pk_other,teu:r.t_eu,tot:r.t_other})})})});
  return {name:["packaging","packaging percentages","europe",ys[0]+"-"+ys[ys.length-1]],title:"Packaging percentages by exporter",
    eachRow:"One year, material and exporter: the packaging percentage used for routes to EU partners and to others, with the reported values behind it",
    materials:"Plastic (HS 3915), glass (HS 7001) and aluminium (HS 7602).",reporter:"Exporter's own customs report; its partners' reports only where it reported nothing",
    filters:"Exporters with packaging statistics",years:ys[0]+" to "+ys[ys.length-1],source:EUROSTAT+"; "+NPWD+"; UN Comtrade",link:location.href.split("#")[0]+"#destinations",
    cols:[["year","Year","year"],["material","Material","text"],["code","HS code","text"],["exporter","Exporter","text"],["iso","ISO code","text","iso3"],["ry","Report year used","year","report_year"],["source","Packaging source","text"],
      ["eu","Packaging percentage used, to EU partners (%)","pct","pct_used_eu"],["other","Packaging percentage used, to others (%)","pct","pct_used_others"],
      ["reu","Packaging percentage reported, to EU partners (%)","pct","pct_reported_eu"],["rot","Packaging percentage reported, to others (%)","pct","pct_reported_others"],["pooled","Pooled","text"],
      ["pkeu","Packaging reported, to other EU countries (tonnes)","t","packaging_reported_eu_t"],["pkot","Packaging reported, outside the EU (tonnes)","t","packaging_reported_others_t"],
      ["teu","Customs exports to EU partners (tonnes)","t","exports_eu_t"],["tot","Customs exports to others (tonnes)","t","exports_others_t"]],rows:rows}}

function destFile(S,f){var st=D.st,m=DM[st.mat];
  if(f==="csv"||f==="xlsx"){var spec;
    if(D.kind==="pct")spec=pctSpec(S,{years:(function(){var o={};o[st.year]=D._pct.years[st.year];return o})()});
    else{var rows,cols,ys;
      if(D.kind==="rank"){rows=D.rows.map(function(r){return {dest:r.name,iso:r.iso,grp:r.eu?"EU partner":"Outside the EU",t:r.t}});ys=[st.year,st.year];
        if(st.chart==="lines")return GWTDown.make({name:["packaging",LN.lines[st.line].name,"united states",String(st.year)],title:D.title,eachRow:"One destination: exports reported by the United States for this Schedule B line",
          materials:LN.lines[st.line].name+".",reporter:"Exporter's report (US customs)",filters:"None",years:String(st.year),source:"US Census Bureau, USA Trade",link:location.href.split("#")[0]+"#destinations",
          cols:[["dest","Destination","text"],["iso","ISO code","text","iso3"],["t","Exports (tonnes)","t","exports_t"]],rows:rows},f);
        cols=[["dest","Destination","text"],["iso","ISO code","text","iso3"],["grp","Destination group","text"],["t","Packaging received, modelled (tonnes)","t","packaging_modelled_t"]]}
      else{rows=D.rows;ys=[rows[0].year,rows[rows.length-1].year];
        cols=[["year","Year","year"],["eu","Packaging to EU partners, modelled (tonnes)","t","packaging_to_eu_t"],["other","Packaging to others, modelled (tonnes)","t","packaging_to_others_t"]]}
      spec={name:["packaging",D.kind==="rank"?"modelled by destination":"modelled by year",exName(S,st.ex),ys[0]===ys[1]?String(ys[0]):ys[0]+"-"+ys[1],VIEWN[st.view]],title:D.title,
        eachRow:D.kind==="rank"?"One destination: modelled packaging received":"One year: modelled packaging sent abroad",materials:m.name+" packaging ("+m.code+").",
        reporter:VIEWN[st.view].charAt(0).toUpperCase()+VIEWN[st.view].slice(1),filters:exName(S,st.ex),notes:[["Modelled","These are estimates, not reported values: customs routes times the exporter's packaging percentage."],["Coverage",document.getElementById("dst-cov").textContent]],
        years:ys[0]===ys[1]?String(ys[0]):ys[0]+" to "+ys[1],source:"UN Comtrade; "+EUROSTAT+"; "+NPWD,link:location.href.split("#")[0]+"#destinations",cols:cols,rows:rows}}
    return GWTDown.make(spec,f)}
  var svg=GWTShare.domSVG(document.getElementById("dst"),{note:document.getElementById("dst-src").textContent+" "+SITE_NOTE,collapse:".gwt-bar"});
  return f==="svg"?Promise.resolve(["gwt-packaging-modelled.svg",svg]):GWTShare.svgToPNG(svg).then(function(b){return ["gwt-packaging-modelled.png",b]})}

// ---------- load, share and downloads ----------
var J=function(f){return GWTData.fetch(f).then(function(r){return r.json()})};
Promise.all([J("packaging_reported.json"),J("packaging_check.json"),J("packaging_series.json"),J("packaging_percentages.json"),J("packaging_lines.json").catch(function(){return null})])
.then(function(d){var P=d[0],K=d[1],S=d[2],PCT=d[3];if(d[4])LN=d[4];
  S.names=Object.assign({},K.names,P.names,S.names||{});
  setTab(fromHash());
  initReported(P);initCustoms(K);initDest(S,PCT);
  var SPEC={reported:function(){return reportedSpec(P)},customs:function(){return customsSpec(K)},series:function(){return seriesSpec(S)},pct:function(){return pctSpec(S,PCT)}};
  document.querySelectorAll("[data-dl]").forEach(function(b){b.addEventListener("click",function(){
    GWTDown.make(SPEC[b.dataset.dl](),b.dataset.fmt).then(function(r){GWTShare.download(r[0],r[1])})})});
  if(!window.GWTShare)return;
  document.getElementById("rep").appendChild(GWTShare.bar("rep"));
  document.getElementById("cus").appendChild(GWTShare.bar("cus",{formats:["csv","xlsx"]}));
  document.getElementById("dst").appendChild(GWTShare.bar("dst"));
  GWTShare.page={title:function(k){return k==="cus"?document.getElementById("cus-title").textContent:k==="dst"?D.title:R.title},
    link:function(k){var u=new URL(location.href);u.hash=k==="cus"?"against-customs":k==="dst"?"destinations":"reported";return u.toString()},
    file:function(k,f){
      if(k==="cus")return GWTDown.make(customsSpec(K),f);
      if(k==="dst")return destFile(S,f);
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
