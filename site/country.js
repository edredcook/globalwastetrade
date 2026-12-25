// Country pages: the chart of exports and imports by year, drawn from the numbers in the page (#ct-data, written by
// pipeline/build_country_pages.py), with the standard save and share bar. Exports and imports are never added together.
(function(){
"use strict";
const D=JSON.parse(document.getElementById("ct-data").textContent),$=i=>document.getElementById(i),card=$("trend"),el=$("trend-c"),tip=$("tip");
const css=n=>getComputedStyle(card).getPropertyValue(n).trim(),part=new Set(D.part),mod=new Set(D.mod),star=y=>part.has(y)?mod.has(y)?"**":"*":"",esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;");
const VN=["exporters' reports","importers' reports","resolved reports"],N=D.years.length;
let V=2;
const r10=n=>Math.abs(n)<9.95?n.toFixed(1):d3.format(",.0f")(n),fT=v=>!(v>0)?"0 t":v>=999.5e3?r10(v/1e6)+" Mt":v>=1e3?r10(v/1e3)+" kt":d3.format(",.0f")(v)+" t";
const title=()=>`${D.name}: quantity of waste exported and imported, ${D.years[0]} to ${D.years[N-1]}, ${VN[V]}`;
function draw(){
  const W=Math.max(300,el.clientWidth||el.parentNode.clientWidth),nar=W<560,H=nar?300:380,m={t:14,r:24,b:34,l:nar?52:70},ys=D.years;
  $("trend-t").textContent=title();el.setAttribute("aria-label",title());
  const svg=d3.select(el).attr("viewBox",`0 0 ${W} ${H}`);svg.selectAll("*").remove();
  const X=D.x.map(r=>r[V]),M=D.m.map(r=>r[V]),mx=d3.max([...X,...M])||1,[dv,ul]=mx>=1e6?[1e6,"Million tonnes per year"]:mx>=1e3?[1e3,"Thousand tonnes per year"]:[1,"Tonnes per year"];
  const x=d3.scaleLinear([ys[0],ys[N-1]],[m.l+6,W-m.r]),y=d3.scaleLinear([0,mx*1.06],[H-m.b,m.t]).nice(),st=x(ys[0]+1)-x(ys[0]);
  svg.append("defs").html(`<pattern id="ct-h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="${css("--muted")}" stroke-width=".8" opacity=".5"/></pattern>`);
  if(part.size){const a=x(Math.min(...part))-st/2;svg.append("rect").attr("x",a).attr("y",m.t).attr("width",W-m.r-a).attr("height",H-m.t-m.b).attr("fill","url(#ct-h)")}
  GWTChart.y(svg,y,W-m.r,{ticks:5,fmt:v=>d3.format(",~r")(+(v/dv).toPrecision(6)),at:m.l,gridFrom:m.l});
  svg.append("text").attr("class","ytitle").attr("transform",`translate(14,${(m.t+H-m.b)/2}) rotate(-90)`).attr("text-anchor","middle").text(ul);
  const step=nar?6:2;GWTChart.x(svg,x,H-m.b,{values:ys.filter(v=>(v-ys[0])%step===0),fmt:v=>v+star(v),minor:ys,span:[m.l,W-m.r]});
  for(const [s,c] of [[X,css("--out")],[M,css("--in")]]){
    svg.append("path").attr("d",d3.line((v,i)=>x(ys[i]),v=>y(v)).curve(GWTChart.curve)(s)).attr("fill","none").attr("stroke",c).attr("stroke-width",2.6);
    GWTChart.dots(svg,s.map((v,i)=>[ys[i],v]),x,y,c)}
  svg.append("rect").attr("x",m.l).attr("y",m.t).attr("width",W-m.l-m.r).attr("height",H-m.t-m.b).attr("fill","transparent")
    .on("mousemove",e=>{const i=ys.indexOf(Math.round(x.invert(d3.pointer(e)[0])));if(i<0)return;
      tip.innerHTML=`<b>${ys[i]}${part.has(ys[i])?" (partly imputed)":""}</b>, ${VN[V]}<br>Exports: ${fT(X[i])}<br>Imports: ${fT(M[i])}`;tip.hidden=false;
      tip.style.left=Math.max(8,Math.min(e.clientX+14,innerWidth-tip.offsetWidth-8))+"px";tip.style.top=(e.clientY+14)+"px"})
    .on("mouseleave",()=>{tip.hidden=true});
  $("trend-k").innerHTML=`<li><i style="background:${css("--out")}"></i>Exports</li><li><i style="background:${css("--in")}"></i>Imports</li>`+
    (part.size?`<li><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M0,5L5,0M0,10L10,0M1,13L13,1M5,14L14,5M10,14L14,10M.5,.5h13v13h-13z" fill="none" stroke="${css("--muted")}"/></svg>Partly imputed year (${[...part].map(y=>y+star(y)).join(", ")})</li>`:"");
}
$("trend-v").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;V=+b.dataset.v;
  $("trend-v").querySelectorAll("button").forEach(q=>q.setAttribute("aria-pressed",String(q===b)));draw()});
draw();
let w=el.clientWidth;new ResizeObserver(()=>{if(Math.abs(el.clientWidth-w)>2){w=el.clientWidth;draw()}}).observe(card);
card.appendChild(GWTShare.bar("trend",{formats:["png","svg","csv","xlsx"]}));
const SRC="UN Comtrade and national statistics",LINK=()=>location.origin+location.pathname+"#trend";
GWTShare.page={title,link:LINK,file(k,f){
  if(f==="csv"||f==="xlsx"){const c=(d,v)=>D[d].map(r=>r[v]),rows=D.years.map((y,i)=>({y,x0:c("x",0)[i],x1:c("x",1)[i],x2:c("x",2)[i],m0:c("m",0)[i],m1:c("m",1)[i],m2:c("m",2)[i],s:mod.has(y)?"partly imputed, mostly monthly returns":part.has(y)?"partly imputed, mostly annual returns":"reported"}));
    return GWTDown.make({name:["all materials","exports and imports",D.slug,D.years[0]+"-"+D.years[N-1],"all reporter types"],title:`${D.name}: quantity of waste exported and imported, ${D.years[0]} to ${D.years[N-1]}`,
      eachRow:"One year",materials:"All 13 material groups, whole shipments",reporter:"Exporters' reports, importers' reports and resolved reports in separate columns: never add them together",filters:"None",
      years:D.years[0]+" to "+D.years[N-1],source:SRC,link:LINK(),rows,cols:[["y","Year","year"],
        ["x0","Exports, exporters' reports (tonnes)","t","exports_exporter_reports_t","Net weight of the country's exports, as the country itself reported."],["x1","Exports, importers' reports (tonnes)","t","exports_importer_reports_t","Net weight of the country's exports, as the receiving countries reported."],["x2","Exports, resolved (tonnes)","t","exports_resolved_t","Net weight of the country's exports, one value per route from the exporter's and importer's reports (reliability-weighted mean)."],
        ["m0","Imports, exporters' reports (tonnes)","t","imports_exporter_reports_t","Net weight of the country's imports, as the sending countries reported."],["m1","Imports, importers' reports (tonnes)","t","imports_importer_reports_t","Net weight of the country's imports, as the country itself reported."],["m2","Imports, resolved (tonnes)","t","imports_resolved_t","Net weight of the country's imports, one value per route from the exporter's and importer's reports (reliability-weighted mean)."],
        ["s","Year status","text","year_status","'reported': annual returns. 'partly imputed, mostly annual returns': monthly returns, scaled up to a full year, only for countries that had not yet filed the annual one. 'partly imputed, mostly monthly returns': the months filed so far, scaled up to a full year."]]},f)}
  const svg=GWTShare.domSVG(card,{note:`All 13 material groups, whole shipments. Source: ${SRC}. Global Waste Trade Data Observatory, globalwastetrade.org, CC BY 4.0.`,collapse:".ctls,.gwt-bar",skip:"button,input,select,.gwt-bar,.ctls",bg:getComputedStyle(document.body).backgroundColor});
  const n=`globalwastetrade_all-materials_exports-and-imports_${D.slug}.${f}`;return f==="svg"?Promise.resolve([n,svg]):GWTShare.svgToPNG(svg).then(b=>[n,b])}};
GWTShare.arrive();
})();
