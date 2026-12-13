(function(){
"use strict";
var css=function(v){return getComputedStyle(document.documentElement).getPropertyValue(v).trim()};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})};
var tip=document.getElementById("tip");
// Column headings stay in view under the masthead
(function(){var m=document.querySelector("header.mast");if(!m)return;
  var set=function(){document.documentElement.style.setProperty("--mast-h",m.offsetHeight+"px")};set();
  if(window.ResizeObserver)new ResizeObserver(set).observe(m);else addEventListener("resize",set)})();
// Material colour for each group of comparisons
var GMAT={"Metals":"Metals","Paper and card":"Paper and card","Textiles":"Textiles","E-waste":"E-waste","Batteries":"Batteries"};
function gcol(g){return window.matCol?matCol(GMAT[g]||"Plastic scrap"):"var(--ink)"}
// Card labels on narrow screens, from the column headings
function label(table){var h=[].map.call(table.querySelectorAll("thead th"),function(th){return th.textContent.trim()});
  [].forEach.call(table.querySelectorAll("tbody tr:not(.grp)"),function(tr){[].forEach.call(tr.children,function(td,i){
    if(!td.classList.contains("d0")&&!td.classList.contains("why")&&h[i])td.setAttribute("data-label",h[i])})})}
function showTip(e,html){tip.innerHTML=html;tip.hidden=false;var x=e.clientX+14,y=e.clientY+14;
  var w=tip.offsetWidth,h=tip.offsetHeight;if(x+w>innerWidth-8)x=e.clientX-w-14;if(y+h>innerHeight-8)y=e.clientY-h-14;
  tip.style.left=x+"px";tip.style.top=y+"px"}
function hideTip(){tip.hidden=true}

// Site rounding rule: whole numbers from 10 up, one decimal place below 10 (16 Mt, 7.0 Mt, 442 kt, 56%, 3.2%)
function rnd(n){var a=Math.abs(n);
  return a<9.95?n.toLocaleString("en-GB",{minimumFractionDigits:1,maximumFractionDigits:1}):Math.round(n).toLocaleString("en-GB")}
function fmt(v,unit){
  if(v==null)return "–";
  if(unit==="%")return rnd(v)+"%";
  var a=Math.abs(v);
  if(a>=999500)return rnd(v/1e6)+" Mt";
  if(a>=999.5)return rnd(v/1e3)+" kt";
  return Math.round(v).toLocaleString("en-GB")+" t";
}
function chip(d){
  if(d==null)return "";
  var a=Math.abs(d),cls=a<=0.1?"ok":a<=0.25?"warn":"bad";
  var p=Math.round(a*100),s=(p===0?"":d>0?"+":"−")+p+"%";
  return '<span class="d '+cls+'" title="Difference from the published study">'+s+"</span>";
}

GWTData.fetch("validation.json").then(function(r){return r.json()}).then(function(v){
  var S=v.sources;
  if(window.GWTFoot)GWTFoot.data(v.built);
  function srcLink(k){var s=S[k];return s?'<a href="#ref-'+esc(k)+'">'+esc(s.short)+"</a>":esc(k)}

  // Comparisons table
  var tb=document.querySelector("#checktable tbody"),html="",last=null;
  v.checks.forEach(function(c){
    if(c.group!==last){html+='<tr class="grp" style="--gc:'+gcol(c.group)+'"><td colspan="8"><span>'+esc(c.group)+"</span></td></tr>";last=c.group}
    html+='<tr><td class="d0 full">'+esc(c.label)+'</td><td class="yr">'+esc(c.year)+'</td><td class="n pub">'+fmt(c.published,c.unit)+'</td><td class="src two">'+srcLink(c.source)+
      '</td><td class="n x">'+fmt(c.x,c.unit)+chip(c.dx)+
      '</td><td class="n m">'+fmt(c.m,c.unit)+chip(c.dm)+'</td><td class="n full">'+(c.larger!=null?fmt(c.larger,c.unit)+chip(c.dl):"")+
      '</td><td class="why full">'+esc(c.why)+"</td></tr>";
  });
  tb.innerHTML=html;label(document.getElementById("checktable"));

  // Comparisons in numbers: how far the closer of the exporters' and importers' reports sits from each published value
  var near=v.checks.map(function(c){var d=[c.dx,c.dm].filter(function(x){return x!=null}).map(Math.abs);return d.length?Math.min.apply(null,d):null}).filter(function(d){return d!=null});
  var cnt=function(f){return near.filter(f).length},nsrc=Object.keys(v.checks.reduce(function(o,c){o[c.source]=1;return o},{})).length;
  var sm=document.getElementById("summary");
  sm.innerHTML="<div><b>"+v.checks.length+"</b><span>Published values compared</span></div><div><b>"+nsrc+"</b><span>Published sources</span></div>"+
    '<div class="ok"><b>'+cnt(function(d){return d<=0.1})+"</b><span>Closer of exporters' and importers' reports within 10% of the published value</span></div>"+
    '<div class="warn"><b>'+cnt(function(d){return d>0.1&&d<=0.25})+"</b><span>Closer of exporters' and importers' reports 10% to 25% from the published value</span></div>"+
    '<div class="bad"><b>'+cnt(function(d){return d>0.25})+"</b><span>Closer of exporters' and importers' reports more than 25% from the published value</span></div>";
  sm.hidden=false;

  // Streams table
  document.getElementById("streamyear").textContent=v.streams.year;
  document.querySelector("#streamtable tbody").innerHTML=v.streams.rows.map(function(s){
    return '<tr><td class="d0 full">'+esc(s.label)+'</td><td class="n pub">'+fmt(s.baci,"t")+'</td><td class="n x">'+fmt(s.x,"t")+chip(s.dx)+
      '</td><td class="n m">'+fmt(s.m,"t")+chip(s.dm)+'</td><td class="why full">'+esc(s.why)+"</td></tr>";
  }).join("");label(document.getElementById("streamtable"));

  // Findings
  document.getElementById("findings").innerHTML=v.findings.map(function(f){
    return '<div class="finding"><h3>'+esc(f.title)+'</h3><span class="st">'+esc(f.status)+"</span><p>"+esc(f.text)+"</p></div>";
  }).join("");

  // Corrections to reported records
  var C=v.corrections;
  if(C&&C.groups.length){
    document.getElementById("corrections").hidden=false;
    var rule={A:"No weight",B:"Partner's weight",D:"From value",E:"Comtrade estimate",F:"Reviewed",C:"Reviewed"};
    document.querySelector("#corrtable tbody").innerHTML=C.groups.map(function(g){
      return '<tr><td class="full">'+esc(g.rule)+" · "+esc(rule[g.rule]||"")+'</td><td class="d0 full">'+esc(g.group)+"</td><td>"+esc(g.years)+'</td><td class="n">'+
        g.records.toLocaleString("en-GB")+'</td><td class="n">'+fmt(g.t_reported,"t")+'</td><td class="n">'+fmt(g.t_used,"t")+
        '</td><td class="full">'+esc(g.decision)+(g.reason?'<span class="use">'+esc(g.reason)+"</span>":"")+'</td><td class="full">'+esc(g.agreed)+"</td></tr>";
    }).join("");label(document.getElementById("corrtable"));
    document.getElementById("jumpcorr").hidden=false;
  }

  // Sources (Harvard, alphabetical)
  var keys=Object.keys(S).sort(function(a,b){return S[a].cite.localeCompare(S[b].cite)});
  document.getElementById("refs").innerHTML=keys.map(function(k){var s=S[k];
    return '<li id="ref-'+esc(k)+'">'+s.cite+' Available at: <a href="'+esc(s.url)+'" target="_blank" rel="noopener">'+esc(s.url)+
      '</a>.<span class="use">'+esc(s.kind)+". "+esc(s.data)+".</span></li>";
  }).join("");

  // Comparisons as a data file (GWTDown, download.js): plain names in Excel, code names in CSV
  function compSpec(){
    var rows=v.checks.map(function(c){return {group:c.group,measure:c.label,year:c.year,unit:c.unit==="%"?"per cent":"tonnes",published:c.published,source:S[c.source]?S[c.source].short:c.source,x:c.x,m:c.m,larger:c.larger,dx:c.dx,dm:c.dm,dl:c.dl,why:c.why}});
    v.streams.rows.forEach(function(s){rows.push({group:"Against BACI",measure:s.label,year:v.streams.year,unit:"tonnes",published:s.baci,source:S[v.streams.source].short,x:s.x,m:s.m,larger:"",dx:s.dx,dm:s.dm,dl:"",why:s.why})});
    var ys=[].concat.apply([],rows.map(function(r){return String(r.year).match(/\d{4}/g)||[]})).map(Number).sort();
    return {name:["plastic scrap","validation against published studies","world",ys[0]+"-"+ys[ys.length-1]],title:"This site's reports compared with published studies",
      eachRow:"One published value, beside this site's exporters' and importers' reports for the same thing",materials:"Plastic scrap (HS 3915), and other streams where named in the Measure column.",
      reporter:"Exporters' reports and importers' reports side by side, and the larger of the two per route: never add them together",filters:"None",years:ys[0]+" to "+ys[ys.length-1],
      source:"UN Comtrade, and the published studies named in the Source column (see Sources on the Validation page)",link:location.href.split("#")[0],
      units:"Tonnes or per cent, as given in the Unit column; differences in per cent",
      cols:[["group","Group","text"],["measure","Measure","text"],["year","Year","year"],["unit","Unit","text"],["published","Published value","n","published","The value in the published study, in the unit given."],["source","Source","text","source","The published study (see Sources on the Validation page)."],
        ["x","Exporters' reports","n","exporters_reports","This site's value for the same measure from exporters' reports."],["m","Importers' reports","n","importers_reports","This site's value for the same measure from importers' reports."],["larger","Larger report","n","larger_report","This site's value taking the larger of the two reports on each route."],
        ["dx","Difference, exporters' reports (%)","share","diff_exporters_pct","This site's exporters' reports minus the published value, as a per cent of the published value."],["dm","Difference, importers' reports (%)","share","diff_importers_pct","This site's importers' reports minus the published value, as a per cent of the published value."],["dl","Difference, larger report (%)","share","diff_larger_pct","The larger report minus the published value, as a per cent of the published value."],["why","Finding","text","finding","What the comparison shows."]],rows:rows}}
  document.querySelectorAll("[data-vdl]").forEach(function(b){b.addEventListener("click",function(){
    GWTDown.make(compSpec(),b.dataset.vdl).then(function(r){GWTShare.download(r[0],r[1])})})});

  drawWorld(v);
  // Save and share, as on every chart
  if(window.GWTShare){
    var wt="World trade in plastic waste (HS 3915)",wn="Plastic scrap: HS 3915. This site's exporters' and importers' reports, against published studies. Source: UN Comtrade. Global Waste Trade Data Observatory, globalwastetrade.org, CC BY 4.0.";
    document.getElementById("world").appendChild(GWTShare.bar("world"));
    GWTShare.page={title:function(){return wt},link:function(){var u=new URL(location.href);u.hash="world";return u.toString()},
      file:function(k,f){
        if(f==="csv"||f==="xlsx"){var rows=[];v.world.years.forEach(function(y,i){rows.push({year:y,series:"This site, exporters' reports",t:v.world.x[i]});rows.push({year:y,series:"This site, importers' reports",t:v.world.m[i]})});
          v.checks.filter(function(c){return c.group==="World"&&c.unit==="t"&&c.agg!=="sum"}).forEach(function(c){rows.push({year:c.year,series:S[c.source]?S[c.source].short:c.source,t:c.published})});
          var ys=v.world.years;
          return GWTDown.make({name:["plastic scrap","world trade compared with published studies","world",ys[0]+"-"+ys[ys.length-1]],title:wt,eachRow:"One year and series: this site's exporters' or importers' reports, or a published value",
            materials:"Plastic scrap (HS 3915).",reporter:"Exporters' reports and importers' reports as separate series, beside published studies: never add them together",filters:"None",
            years:ys[0]+" to "+ys[ys.length-1],source:"UN Comtrade, and the published studies named in the Series column",link:location.href.split("#")[0]+"#world",
            cols:[["year","Year","year"],["series","Series","text"],["t","Net weight (tonnes)","t","net_weight_t"]],rows:rows},f)}
        var svg=GWTShare.domSVG(document.getElementById("world"),{note:wn,collapse:".gwt-bar"});
        return f==="svg"?Promise.resolve(["gwt-world-trade-hs3915.svg",svg]):GWTShare.svgToPNG(svg).then(function(b){return ["gwt-world-trade-hs3915.png",b]})}};
    GWTShare.arrive()}
  var redraw;window.addEventListener("resize",function(){clearTimeout(redraw);redraw=setTimeout(function(){drawWorld(v)},150)});
}).catch(function(e){console.error(e)});

function drawWorld(v){
  var S=v.sources,el=document.getElementById("worldchart");el.innerHTML="";
  var W=Math.max(320,el.clientWidth),H=Math.round(Math.min(420,Math.max(260,W*0.42)));
  var m={t:12,r:16,b:28,l:46},w=W-m.l-m.r,h=H-m.t-m.b;
  var yrs=v.world.years,out=css("--out"),inn=css("--in"),ink=css("--ink");
  var pts=v.checks.filter(function(c){return c.group==="World"&&c.unit==="t"&&c.agg!=="sum"});
  var x=d3.scaleLinear().domain(d3.extent(yrs)).range([0,w]);
  var ymax=d3.max(v.world.x.concat(v.world.m,pts.map(function(c){return Math.max(c.published,c.larger||0)})));
  var y=d3.scaleLinear().domain([0,ymax*1.05]).nice().range([h,0]);
  var svg=d3.select(el).append("svg").attr("viewBox","0 0 "+W+" "+H).attr("role","img").attr("aria-label","World trade in plastic waste: the site's reports and published studies");
  var g=svg.append("g").attr("transform","translate("+m.l+","+m.t+")");
  GWTChart.y(g,y,w,{ticks:5,fmt:function(d){return d/1e6+" Mt"},cls:"axis"});
  GWTChart.x(g,x,h,{ticks:Math.min(yrs.length,Math.floor(w/48)),fmt:d3.format("d"),cls:"axis",minor:yrs});
  var line=d3.line().x(function(d,i){return x(yrs[i])}).y(function(d){return y(d)}).curve(GWTChart.curve);
  [["x",out,"Exporters' reports"],["m",inn,"Importers' reports"]].forEach(function(s){
    g.append("path").attr("d",line(v.world[s[0]])).attr("fill","none").attr("stroke",s[1]).attr("stroke-width",2.5).attr("stroke-linejoin","round");
    g.selectAll(null).data(v.world[s[0]]).enter().append("circle").attr("cx",function(d,i){return x(yrs[i])}).attr("cy",function(d){return y(d)})
      .attr("r",3).attr("fill",s[1]).attr("stroke",css("--panel")).attr("stroke-width",1.5).on("mousemove",function(e,d){var i=v.world[s[0]].indexOf(d);showTip(e,"<b>"+yrs[i]+"</b><br>"+s[2]+": "+fmt(d,"t"))}).on("mouseleave",hideTip);
  });
  var srcs=[];pts.forEach(function(c){if(srcs.indexOf(c.source)<0)srcs.push(c.source)});
  var shapes=[d3.symbolDiamond,d3.symbolSquare,d3.symbolTriangle,d3.symbolCross,d3.symbolStar,d3.symbolWye];
  var sym=function(k){return d3.symbol().type(shapes[srcs.indexOf(k)%shapes.length]).size(90)()};
  pts.forEach(function(c){
    var label=c.label+(c.larger!=null?" (larger report per route)":"");
    var t="<b>"+esc(S[c.source].short)+", "+esc(c.year)+"</b><br>"+esc(label)+": "+fmt(c.published,"t");
    if(typeof c.year==="string"){var a=+c.year.slice(0,4),b=+c.year.slice(-4);
      g.append("line").attr("x1",x(a)).attr("x2",x(b)).attr("y1",y(c.published)).attr("y2",y(c.published)).attr("stroke",ink).attr("stroke-width",2).attr("stroke-dasharray","5 4")
        .on("mousemove",function(e){showTip(e,t)}).on("mouseleave",hideTip);
      g.append("path").attr("d",sym(c.source)).attr("transform","translate("+x(b)+","+y(c.published)+")").attr("fill",ink)
        .on("mousemove",function(e){showTip(e,t)}).on("mouseleave",hideTip);
    }else{
      g.append("path").attr("d",sym(c.source)).attr("transform","translate("+x(c.year)+","+y(c.published)+")").attr("fill",ink).attr("stroke",css("--panel")).attr("stroke-width",1)
        .on("mousemove",function(e){showTip(e,t)}).on("mouseleave",hideTip);
    }
  });
  var lg=document.getElementById("worldlegend"),items='<li><svg width="22" height="10"><line x1="0" x2="22" y1="5" y2="5" stroke="'+out+'" stroke-width="2.5"/></svg>This site, exporters\' reports</li>'+
    '<li><svg width="22" height="10"><line x1="0" x2="22" y1="5" y2="5" stroke="'+inn+'" stroke-width="2.5"/></svg>This site, importers\' reports</li>';
  srcs.forEach(function(k){items+='<li><svg width="14" height="14" viewBox="-7 -7 14 14"><path d="'+sym(k)+'" fill="'+ink+'"/></svg>'+esc(S[k].short)+"</li>"});
  lg.innerHTML=items;
}

// Packaging reported as sent abroad (Eurostat env_waspac, UK NPWD) against customs exports of the same material
// (pipeline/build_packaging.py, packaging_check.json). Exporters' and importers' reports are separate views.
GWTData.fetch("packaging_check.json").then(function(r){return r.json()}).then(function(P){
  var sec=document.getElementById("packaging");if(!sec)return;
  var MATS=[["paper","Paper"],["plastic","Plastic"],["glass","Glass"],["aluminium","Aluminium"],["steel","Steel"]],
      DEST=[["all","All destinations"],["eu","To other EU countries"],["other","Outside the EU"]],
      VIEW=[["x","Exporter's report"],["m","Importers' reports"]],
      SRC={eurostat:"Eurostat, env_waspac",npwd:"Environment Agency, National Packaging Waste Database"},
      st={mat:"plastic",dest:"all",view:"x"};
  function seg(id,opts,key){var el=document.getElementById(id);
    el.innerHTML=opts.map(function(o){var lab=key==="mat"?o[1]+" ("+P.materials[o[0]].code.replace(/ \(.*\)/,"")+")":o[1];
      return '<button type="button" data-v="'+o[0]+'" aria-pressed="'+(st[key]===o[0])+'">'+esc(lab)+"</button>"}).join("");
    el.onclick=function(e){var b=e.target.closest("button");if(!b)return;st[key]=b.dataset.v;
      [].forEach.call(el.children,function(c){c.setAttribute("aria-pressed",c===b)});draw()}}
  function parts(r,dest){ // packaging, exporter's report, importers' reports, for one destination
    if(dest==="all")return [r.pk,r.x_eu+r.x_other,r.m_eu+r.m_other];
    if(r.source==="npwd")return [null,null,null];
    return dest==="eu"?[r.pk_eu,r.x_eu,r.m_eu]:[r.pk_other,r.x_other,r.m_other]}
  var DL={eu:"to other EU countries",other:"outside the EU",all:"abroad"};
  function draw(){
    var rows=P.materials[st.mat].rows,yrs=[],by={};
    rows.forEach(function(r){if(yrs.indexOf(r.year)<0)yrs.push(r.year);(by[r.iso]=by[r.iso]||{})[r.year]=r});yrs.sort();
    var isos=Object.keys(by).sort(function(a,b){return P.names[a].localeCompare(P.names[b])});
    var tb=document.querySelector("#pktable");
    tb.tHead.innerHTML="<tr><th>Country</th>"+yrs.map(function(y){return "<th>"+y+"</th>"}).join("")+"</tr>";
    tb.tBodies[0].innerHTML=isos.map(function(iso){
      return "<tr><td>"+esc(P.names[iso])+"</td>"+yrs.map(function(y){var r=by[iso][y];if(!r)return "<td></td>";
        var p=parts(r,st.dest),ex=st.view==="x"?p[1]:p[2],ot=st.view==="x"?p[2]:p[1];
        if(p[0]==null)return '<td title="No destination reported">·</td>';
        if(!ex)return '<td data-i="'+iso+'" data-y="'+y+'">'+(p[0]?"No exports":"–")+"</td>";
        var pc=p[0]/ex*100,hi=pc>100,both=hi&&ot&&p[0]/ot>1;
        return '<td class="'+(hi?"hi":"v")+(both?" hi2":"")+'" style="--p:'+Math.min(pc,100)/100+'" data-i="'+iso+'" data-y="'+y+'">'+rnd(pc)+"%</td>"}).join("")+"</tr>"}).join("");
    tb.tBodies[0].onmousemove=function(e){var td=e.target.closest("td[data-i]");if(!td){hideTip();return}
      var r=by[td.dataset.i][+td.dataset.y],p=parts(r,st.dest);
      showTip(e,"<b>"+esc(P.names[r.iso])+", "+r.year+"</b><br>Packaging reported as sent "+DL[st.dest]+" for recycling: "+fmt(p[0],"t")+
        "<br>Customs exports, exporter's report: "+fmt(p[1],"t")+"<br>Customs exports, importers' reports: "+fmt(p[2],"t")+
        '<br><span style="color:var(--muted)">'+esc(SRC[r.source])+"</span>")};
    tb.tBodies[0].onmouseleave=hideTip;
    document.getElementById("pkkey").innerHTML='<li><i style="background:color-mix(in srgb,var(--in) 45%,transparent)"></i>Packaging reported, per cent of customs exports ('+(st.view==="x"?"exporter's report":"importers' reports")+")</li>"+
      '<li><i style="background:color-mix(in srgb,var(--g-hic) 22%,transparent)"></i>Above 100%</li>'+
      '<li><i style="box-shadow:inset 0 0 0 2px var(--g-hic)"></i>Above 100% of both reports</li><li>· No destination reported</li>';
  }
  seg("pkmat",MATS,"mat");seg("pkdest",DEST,"dest");seg("pkview",VIEW,"view");draw();sec.hidden=false;
  document.querySelectorAll("[data-pkdl]").forEach(function(b){b.addEventListener("click",function(){
    var rows=[],ys=[];
    MATS.forEach(function(m){P.materials[m[0]].rows.forEach(function(r){ys.push(r.year);
      DEST.forEach(function(d){var p=parts(r,d[0]);if(p[0]==null)return;
        rows.push({material:m[1],code:P.materials[m[0]].code,country:P.names[r.iso],year:r.year,source:SRC[r.source],dest:d[1],pk:p[0],x:p[1],m:p[2],
          px:p[1]?p[0]/p[1]*100:"",pm:p[2]?p[0]/p[2]*100:""})})})});
    ys.sort();
    GWTDown.make({name:["packaging","reported against customs exports","europe",ys[0]+"-"+ys[ys.length-1]],title:"Packaging reported as sent abroad, against customs exports",
      eachRow:"One country, material, year and destination: packaging reported as sent abroad for recycling, beside customs exports of the same material",
      materials:"Paper (HS 4707), plastic (HS 3915), glass (HS 7001), aluminium (HS 7602) and steel (HS 7204, not 7204.21).",
      reporter:"Exporter's report and importers' reports as separate columns: never add them together",filters:"Countries that publish packaging sent abroad: EU-27, Norway, Iceland, Liechtenstein (Eurostat) and the UK (NPWD, no destination). 'Other EU countries' includes the UK to 2020.",
      years:ys[0]+" to "+ys[ys.length-1],source:"Eurostat, env_waspac; Environment Agency, National Packaging Waste Database; UN Comtrade",link:location.href.split("#")[0]+"#packaging",
      cols:[["material","Material","text"],["code","HS code","text"],["country","Country","text"],["year","Year","year"],["source","Packaging source","text"],["dest","Destination","text"],
        ["pk","Packaging reported as sent abroad (tonnes)","t","packaging_reported_t"],["x","Customs exports, exporter's report (tonnes)","t","exporter_report_t"],["m","Customs exports, importers' reports (tonnes)","t","importers_reports_t"],
        ["px","Packaging, per cent of exporter's report","pct","packaging_pct_of_exporter_report"],["pm","Packaging, per cent of importers' reports","pct","packaging_pct_of_importers_reports"]],rows:rows},b.dataset.pkdl)
      .then(function(r){GWTShare.download(r[0],r[1])})})});
}).catch(function(e){console.error(e)});
})();
