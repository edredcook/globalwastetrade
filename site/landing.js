// Landing Home page. Numbers: data/stories_landing.json (pipeline/build_stories.py, stage 12);
// text: content/landing.json (edited at /admin), where {words} in curly brackets are filled from the data.
(function(){
  "use strict";
  const $=s=>document.querySelector(s);
  const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  // tile number colours, from the site's material colours (matcol.js)
  const TINT=["Plastic scrap","Metals","Paper and card","Ships for breaking","E-waste","Refuse-derived fuel","Glass","Textiles","Hazardous","Plastic scrap","Animal and organic","Rubber and tyres"];
  const reduce=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  const num=(v,dp)=>Number(v).toLocaleString("en-GB",{minimumFractionDigits:dp,maximumFractionDigits:dp});

  function tokens(L,built){
    const v="2";   // Resolved, the site default
    return {first:L.first,last:L.last,nyears:L.nyears,year:L.year,streams:L.streams,groups:L.groups,codes:L.codes,
      total:num(L.total[v][0]/1e6,0),usd:num(L.total[v][1]/1e9,0),scored:L.scored,national:L.national.countries,
      national_sources:L.national.sources.join(" and ")||"national statistics offices",months:L.months,imputed:L.imputed,
      plastic:num(L.plastic[v][1]/1e6,1),scrap:num(L.plastic[v][0]/1e6,1),valid:L.validation[0],checks:L.validation[1],
      routes:L.routes.length,records:num(L.records/1e6,1),updated:built?new Date(built+"T00:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}):""};
  }
  const fill=(s,T)=>String(s==null?"":s).replace(/\{(\w+)\}/g,(m,k)=>k in T?T[k]:m);

  function tiles(C,T){
    $("#ld-tiles").innerHTML=(C.tiles||[]).map((t,i)=>{
      const n=fill(t.number,T),u=fill(t.unit,T),title=window.GWTDef?GWTDef.wrap(esc(fill(t.title,T))):esc(fill(t.title,T));
      return `<div class="ld-tile ld-rv" style="--c:${matCol(TINT[i%TINT.length],"dark")}"><div class="disp" data-n="${esc(n)}">${esc(n)}<small>${esc(u)}</small></div>`+
        `<p>${title}</p>${t.link?`<a href="${esc(t.link)}">${esc(t.link_text||t.link)}</a>`:""}</div>`;
    }).join("");
  }

  // count up from zero when a tile scrolls into view
  function count(el){
    const t=el.dataset.n,v=parseFloat(String(t).replace(/,/g,""));if(isNaN(v)||reduce||!/^[\d.,]+$/.test(t))return;
    const dp=(String(t).split(".")[1]||"").length,u=el.querySelector("small"),uh=u?u.outerHTML:"",t0=performance.now();
    const f=now=>{const k=Math.min(1,(now-t0)/1100),e=1-(1-k)**3;el.innerHTML=(k<1?num(v*e,dp):esc(t))+uh;if(k<1)requestAnimationFrame(f)};
    requestAnimationFrame(f);
  }
  function reveal(){
    if(!("IntersectionObserver" in window))return;
    document.documentElement.classList.add("ld-js");
    const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;e.target.classList.add("shown");
      e.target.querySelectorAll("[data-n]").forEach(count);io.unobserve(e.target)}),{threshold:.2});
    document.querySelectorAll(".ld-rv").forEach(e=>io.observe(e));
  }

  // the map: the largest routes in the default year, coloured by the material with most tonnes on each
  let world=null,routes=[];
  const stage=$("#ld-stage"),svg=$("#ld-map");
  function draw(){
    if(!world||!routes.length||!stage.clientWidth)return;
    const W=stage.clientWidth,H=stage.clientHeight,narrow=W<700;
    const feats=topojson.feature(world,world.objects.countries).features.filter(f=>+f.id!==10);
    const pr=d3.geoNaturalEarth1().fitExtent([[-W*.04,H*.04],[W*1.04,H*1.02]],{type:"Sphere"});
    if(narrow)pr.scale(pr.scale()*1.7).center([30,30]).translate([W/2,H*.27]);
    const path=d3.geoPath(pr),C={};
    feats.forEach(f=>{const g=f.geometry;if(!g)return;
      const big=g.type==="MultiPolygon"?g.coordinates.map(c=>({type:"Polygon",coordinates:c})).sort((a,b)=>d3.geoArea(b)-d3.geoArea(a))[0]:f;
      C[+f.id]=pr(d3.geoCentroid(big))});
    const at=(id,ll)=>(id!=null&&C[+id])||(ll?pr(ll):null);
    const w=d3.scaleSqrt().domain([0,d3.max(routes,r=>r[6])]).range([0,narrow?5:8]);
    const arcs=routes.map(r=>{const a=at(r[0],r[1]),b=at(r[3],r[4]);if(!a||!b)return"";
      const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy),cx=(a[0]+b[0])/2-dy*.28,cy=(a[1]+b[1])/2+dx*.28-d*.08;
      const p=`M${a[0].toFixed(1)},${a[1].toFixed(1)}Q${cx.toFixed(1)},${cy.toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`,c=matCol(r[7],"dark"),sw=w(r[6]);
      return `<path class="ld-arc" d="${p}" stroke="${c}" stroke-opacity=".28" stroke-width="${sw.toFixed(1)}"><title>${esc(r[2])} to ${esc(r[5])}: ${num(r[6]/1e6,1)} Mt, mostly ${esc(r[7].toLowerCase())}</title></path>`+
        `<path class="ld-arc ld-flow" d="${p}" stroke="${c}" stroke-width="${Math.max(1.2,sw*.55).toFixed(1)}" style="animation-duration:${(1.2+d/W*3).toFixed(2)}s" pointer-events="none"/>`}).join("");
    svg.innerHTML=`<g>${feats.map(f=>`<path class="ld-land" d="${path(f)||""}"/>`).join("")}</g><g>${arcs}</g>`;
  }
  function key(){
    const tot={};routes.forEach(r=>tot[r[7]]=(tot[r[7]]||0)+r[6]);
    $("#ld-key").innerHTML=Object.keys(tot).sort((a,b)=>tot[b]-tot[a]).map(g=>`<li><i style="background:${matCol(g,"dark")}"></i>${esc(g)}</li>`).join("");
  }

  Promise.all([GWTText.load("landing"),GWTData.fetch("stories_landing.json").then(r=>r.json())]).then(([C,D])=>{
    const L=D.landing,T=tokens(L,D.built);routes=L.routes;
    document.querySelectorAll("[data-t]").forEach(el=>{const v=C[el.dataset.t];if(v!=null)el.textContent=fill(v,T)});
    $("#ld-lede").textContent=fill(C.lede,T);
    $("#ld-capt").textContent=fill(C.map_caption,T);
    svg.setAttribute("aria-label",fill(C.map_caption,T));
    tiles(C,T);key();reveal();draw();
  }).catch(e=>console.error(e));
  GWTData.fetch("world-110m.json").then(r=>r.json()).then(t=>{world=t;draw()}).catch(e=>console.error(e));
  new ResizeObserver(()=>draw()).observe(stage);
})();
