// One chart style for every page: light gridlines behind the marks, a solid axis line on the value and time axes,
// short ticks, tabular numbers, straight lines between years with a dot on each year. Colours, weights and sizes live
// in chart.css; this file only draws and tags. Needs d3.
(function(){
const C={};
// Annual data: straight segments between years, so the line never suggests a peak or dip that isn't in the data.
C.curve=d3.curveLinear;
const vals=(s,v)=>Array.isArray(v)?v:s.ticks?s.ticks(v||5):s.domain();
// Axes go on top of the marks once the chart is drawn, so an area or bar never covers the axis line.
// Tick labels carry no decimal that only shows zeros (10.0 Mt -> 10 Mt, 2.50 -> 2.5); a decimal stays where ticks need it
// (0.5 Mt). o.keepZeros on an axis turns this off.
C.trim=t=>String(t).replace(/\.(\d*?)0+(?!\d)/g,(m,a)=>a?"."+a:"");
const tf=f=>(d,i,n)=>C.trim(f(d,i,n));
const lift=ax=>{queueMicrotask(()=>{if(ax.node()&&ax.node().parentNode)ax.raise()});return ax};
// Gridlines behind everything already drawn. dir "y": horizontal lines at y(v) across len; "x": vertical lines at x(v)
// down len. Skips the line that would sit on the axis itself.
C.grid=(g,scale,dir,len,v,o={})=>{
  const t=vals(scale,v).filter(d=>o.keepZero||Math.abs(scale(d)-scale.range()[0])>.5);
  const gg=g.insert("g",":first-child").attr("class","gc-grid").attr("aria-hidden","true");
  gg.selectAll("line").data(t).join("line")
    .attr(dir==="y"?"x1":"y1",o.from||0).attr(dir==="y"?"x2":"y2",len)
    .attr(dir==="y"?"y1":"x1",d=>scale(d)).attr(dir==="y"?"y2":"x2",d=>scale(d));
  return gg};
// Tag an axis drawn with d3.axis* so chart.css styles it, and drop the inline colours d3 or older code put on it.
C.style=ax=>{ax.classed("gc-axis",true);
  ax.selectAll(".domain,.tick line").attr("stroke",null).attr("opacity",null).attr("stroke-opacity",null).style("stroke",null);
  ax.selectAll(".tick text").attr("fill",null);return lift(ax)};
// Bottom axis at height h. o: values | ticks, fmt, pad, minor (values that get a small tick only, e.g. every year),
// span ([from, to]: the axis line's ends when the plot is wider than the scale's range), line (false hides the axis line).
C.x=(g,x,h,o={})=>{
  const a=d3.axisBottom(x).tickSizeInner(o.size??5).tickSizeOuter(0).tickPadding(o.pad??6);
  if(o.values)a.tickValues(o.values);else if(o.ticks!=null)a.ticks(o.ticks);
  if(o.fmt)a.tickFormat(o.keepZeros?o.fmt:tf(o.fmt));
  const ax=g.append("g").attr("class","ax gc-axis gc-x"+(o.cls?" "+o.cls:"")).attr("transform",`translate(0,${h})`).call(a);
  if(o.minor){const on=new Set((o.values||x.ticks(o.ticks)).map(Number));
    ax.insert("g",":first-child").attr("class","gc-minor").selectAll("line").data(o.minor.filter(d=>!on.has(+d))).join("line")
      .attr("x1",d=>x(d)).attr("x2",d=>x(d)).attr("y1",0).attr("y2",3)}
  if(o.span)ax.select(".domain").attr("d",`M${o.span[0]},0H${o.span[1]}`);
  if(o.line===false)ax.select(".domain").remove();
  return C.style(ax)};
// Left (or right, o.right=true at x=o.at) value axis with gridlines across width w. o: ticks | values, fmt, pad,
// grid (false for no gridlines), line (false hides the axis line).
C.y=(g,y,w,o={})=>{
  const a=(o.right?d3.axisRight:d3.axisLeft)(y).tickSizeInner(o.size??4).tickSizeOuter(0).tickPadding(o.pad??6);
  if(o.values)a.tickValues(o.values);else a.ticks(o.ticks??5);
  if(o.fmt)a.tickFormat(o.keepZeros?o.fmt:tf(o.fmt));
  if(o.grid!==false)C.grid(g,y,"y",w,o.values||o.ticks||5,{from:o.gridFrom});
  const ax=g.append("g").attr("class","ax gc-axis gc-y"+(o.cls?" "+o.cls:"")).call(a);
  if(o.at!=null)ax.attr("transform",`translate(${o.at},0)`);
  if(o.line===false)ax.select(".domain").remove();
  return C.style(ax)};
// A dot on each year of a line. pts: [[x value, y value]]; holes (null or NaN) are skipped.
C.dots=(g,pts,x,y,col,o={})=>g.append("g").attr("class","gc-dots").selectAll("circle").data(pts.filter(d=>d[1]!=null&&isFinite(d[1])))
  .join("circle").attr("cx",d=>x(d[0])).attr("cy",d=>y(d[1])).attr("r",o.r||3).attr("fill",col)
  .attr("stroke-dasharray",null);
window.GWTChart=C;
})();
