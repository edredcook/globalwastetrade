// Share of the weight and of the value, by stream, with the average value a tonne: one chart for every story page and
// the Data Explorer (Single year, Weight and value). Needs d3 and chart.js (GWTChart).
// GWTValue.draw(svg, rows, o): rows [{name, codes, col, t (tonnes), usd (US$)}], drawn in the order given;
// o: width (default: the svg's own width), ink, muted (colours), font (label size), height (false: leave the svg's height alone),
// pmin (no US$ a tonne under this many tonnes), pfull (a price from under this many tonnes is a small trade: faded, labelled).
// Returns the rows with wt (share of weight), vu (share of value) and p (US$ a tonne) added.
(function(){
const pct=v=>v>0&&v<.005?"<1%":d3.format(".0%")(v);
const price=p=>p?"US$"+d3.format(",")(Math.round(p)):"–";
// Site rounding rule: whole numbers from 10 up, one decimal place below 10
const r10=n=>Math.abs(n)<9.95?n.toFixed(1):d3.format(",.0f")(n);
const amt=t=>t>=1e6?r10(t/1e6)+" Mt":t>=1e3?Math.round(t/1e3)+" kt":Math.round(t)+" t";
const bn=u=>u>=1e9?"US$"+r10(u/1e9)+" bn":"US$"+Math.round(u/1e6)+" m";
const pc10=f=>r10(f*100)+"%";
function shares(rows){const T=d3.sum(rows,r=>r.t)||1,U=d3.sum(rows,r=>r.usd)||1;
  return rows.map(r=>({...r,wt:r.t/T,vu:r.usd/U,p:r.t>0?r.usd/r.t:0}))}
function draw(el,rows,o={}){
  const svg=d3.select(el);svg.selectAll("*").remove();
  const W=o.width||svg.node().getBoundingClientRect().width||600,fs=o.font||14.5,ink=o.ink||"currentColor",mu=o.muted||ink;
  const nar=W<560,wide=W>=900,R=shares(rows),pmin=o.pmin||0,pfull=o.pfull||0;
  R.forEach(r=>{if(!(r.t>0&&r.t>=pmin))r.p=0;r.sm=r.p>0&&r.t<pfull});
  const cx=document.createElement("canvas").getContext("2d");cx.font=`600 ${fs}px "IBM Plex Sans",sans-serif`;
  const fit=(s,w)=>{if(cx.measureText(s).width<=w)return s;const a=s.split(" ");let l=a.shift();while(a.length&&cx.measureText(l+" "+a[0]+"…").width<=w)l+=" "+a.shift();return l+"…"};
  const fitc=(s,w,f)=>{cx.font=`${f}px "IBM Plex Sans",sans-serif`;let t=s;if(cx.measureText(t).width>w){while(t.length>3&&cx.measureText(t+"…").width>w)t=t.slice(0,-1);t+="…"}cx.font=`600 ${fs}px "IBM Plex Sans",sans-serif`;return t};
  // narrow screens: the name on up to two lines above the bars, the value a tonne at the right of the first line
  const wrap=(s,w)=>{if(cx.measureText(s).width<=w)return [s];const a=s.split(" ");let l=a.shift();while(a.length&&cx.measureText(l+" "+a[0]).width<=w)l+=" "+a.shift();return a.length?[l,fit(a.join(" "),w)]:[l]};
  const m={t:18,r:nar?40:wide?150:96,b:30,l:nar?10:wide?Math.min(330,W*.3):150},iw=W-m.l-m.r;
  R.forEach(r=>{r.lines=nar?wrap(r.name,iw+m.r-78):[r.name];r.h=nar?r.lines.length*17+46:50});
  let acc=0;R.forEach(r=>{r.y=acc;acc+=r.h});const ih=acc,H=ih+m.t+m.b;
  svg.attr("viewBox",`0 0 ${W} ${H}`);if(o.height!==false)svg.attr("height",H);
  const g=svg.append("g").attr("transform",`translate(${m.l},${m.t})`);
  const x=d3.scaleLinear().domain([0,Math.max(.1,d3.max(R,r=>Math.max(r.wt,r.vu))||0)]).nice(5).range([0,iw]);
  const n=nar?4:5;GWTChart.grid(g,x,"x",ih,n);GWTChart.x(g,x,ih,{ticks:n,fmt:d3.format(".0%")});
  const px=nar?iw+m.r-4:iw+(wide?140:88);
  g.append("text").attr("x",px).attr("y",-4).attr("text-anchor","end").attr("font-size",12.5).attr("font-weight",600).style("fill",mu).text("US$ per tonne");
  R.forEach(r=>{const row=g.append("g").attr("transform",`translate(0,${r.y})`),c=r.col,rh=r.h,yl=17;
    const [y1,y2]=nar?[r.lines.length*17+9,r.lines.length*17+25]:[rh/2-15,rh/2+1];
    if(nar){r.lines.forEach((l,j)=>row.append("text").attr("x",4).attr("y",yl+j*17).attr("font-size",fs-.5).attr("font-weight",600).style("fill",ink).text(l));
      row.append("text").attr("x",px).attr("y",yl).attr("text-anchor","end").attr("font-size",13.5).attr("font-weight",700).style("fill",c).attr("opacity",r.sm?.45:null).text(price(r.p))}
    else{row.append("text").attr("x",-10).attr("y",rh/2-2).attr("text-anchor","end").attr("font-size",fs).attr("font-weight",600).style("fill",ink).text(fit(r.name,m.l-12));
      if(r.codes)row.append("text").attr("x",-10).attr("y",rh/2+15).attr("text-anchor","end").attr("font-size",fs-1.5).style("fill",mu).text(fitc(r.codes,m.l-12,fs-1.5));
      row.append("text").attr("x",px).attr("y",rh/2+5).attr("text-anchor","end").attr("font-size",wide?15:13.5).attr("font-weight",700).style("fill",c).attr("opacity",r.sm?.45:null).text(price(r.p))}
    row.append("rect").attr("x",0).attr("y",y1).attr("height",12).attr("width",Math.max(1,x(r.wt))).attr("fill",c).attr("opacity",.38);
    row.append("rect").attr("x",0).attr("y",y2).attr("height",12).attr("width",Math.max(1,x(r.vu))).attr("fill",c);
    row.append("text").attr("x",x(r.wt)+6).attr("y",y1+10).attr("font-size",12.5).style("fill",mu).text(pct(r.wt));
    row.append("text").attr("x",x(r.vu)+6).attr("y",y2+10).attr("font-size",12.5).attr("font-weight",600).style("fill",ink).text(pct(r.vu));
    row.append("title").text(`${r.name}${r.codes?" ("+r.codes+")":""}\nShare of the weight: ${pc10(r.wt)} (${amt(r.t)})\nShare of the value: ${pc10(r.vu)} (${bn(r.usd)})\nAverage value: ${price(r.p)} a tonne${r.sm?` (small trade, under ${pfull} t)`:""}`)});
  return R}
// The legend's two entries, as list items (story pages) or spans (Explorer)
const KEY=[["Share of the weight",.38],["Share of the value",1]];
const legend=(tag,ink)=>KEY.map(([l,op])=>tag==="li"?`<li><i style="background:${ink};opacity:${op}"></i><span>${l}</span></li>`:`<span><span class="dot" style="background:${ink};opacity:${op}"></span>${l}</span>`).join("");
window.GWTValue={draw,shares,legend};
})();
