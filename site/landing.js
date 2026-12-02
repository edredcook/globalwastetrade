// Landing Home page. Numbers: data/stories_landing.json (pipeline/build_stories.py, stage 12);
// text: content/landing.json (edited at /admin), where {words} in curly brackets are filled from the data.
(function(){
  "use strict";
  const $=s=>document.querySelector(s);
  const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  // big number colours, from the site's material colours (matcol.js)
  const TINT=["Plastic scrap","Metals","Paper and card","Ships for breaking","E-waste","Refuse-derived fuel","Glass","Textiles","Hazardous","Plastic scrap","Animal and organic","Rubber and tyres"];
  const reduce=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  const num=(v,dp)=>Number(v).toLocaleString("en-GB",{minimumFractionDigits:dp,maximumFractionDigits:dp});

  function tokens(L,built){
    const v="2";   // Resolved, the site default
    return {first:L.first,last:L.last,nyears:L.nyears,year:L.year,streams:L.streams,groups:L.groups,codes:L.codes,
      total:num(L.total[v][0]/1e6,0),usd:num(L.total[v][1]/1e9,0),scored:L.scored,methods:L.resolve_methods,national:L.national.countries,
      national_sources:L.national.sources.join(" and ")||"national statistics offices",months:L.months,imputed:num(L.imputed,0),
      plastic:num(L.plastic[v][1]/1e6,1),scrap:num(L.plastic[v][0]/1e6,1),valid:L.validation[0],checks:L.validation[1],
      routes:L.routes.length,records:num(L.records/1e6,1),updated:built?new Date(built+"T00:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}):""};
  }
  const fill=(s,T)=>String(s==null?"":s).replace(/\{(\w+)\}/g,(m,k)=>k in T?T[k]:m);

  // Small charts beside the big numbers. Each reads the same data file; "chart" in content/landing.json picks one.
  const SETTINGS=["Material","Count","Year","Reporter type","Resolve by","Measure","Leave out trade","Select a country","+ Group","Data gaps","Hong Kong trade","Map shows","Region type","Region","Trade","Highlight","Shade countries by size","Non-reporters","Group partners","Map area","Decimals","Chart type","Levels","Group by","Split by partner","Bar length","Number of countries","Filters","Colour flows by","Values on labels","From","To","Year range","Top routes","Columns","Format"];
  const METHODS=["Reliability-weighted mean","Mean of export and import reports","Most reliable reporter used","Exporter report preferred","Importer report preferred","High case","Larger report (ceiling)"];
  // Live Monte Carlo band: the reels show what each run drew (montecarlo.js)
  const MCN=10000,MSHORT={rel:"Reliability-weighted",mean:"Mean of reports",exp:"Exporter preferred",imp:"Importer preferred"};
  const pc=v=>(v<1?num(v,2):v<10?num(v,1):num(v,0))+"%";
  const MCREELS=[["Resolve by",r=>MSHORT[r.m]],["Non-plastic in plastic scrap",r=>pc(r.d.np)],["Footwear in used clothing",r=>pc(r.d.foot)],["Plastic in paper and card",r=>pc(r.d.paper)]];
  const MON=["J","F","M","A","M","J","J","A","S","O","N","D"];
  const col=k=>matCol(k,"dark");
  const key=items=>`<ul class="lg-key">${items.map(([c,t])=>`<li><i style="background:${c}"></i>${esc(t)}</li>`).join("")}</ul>`;
  const hatch=c=>`repeating-linear-gradient(135deg,${c} 0 2px,transparent 2px 5px)`;
  function bar(obj,unit,dp,label){
    const tot=Object.values(obj).reduce((a,b)=>a+b,0),E=Object.entries(obj).filter(e=>e[1]>0);
    return `<div class="lg-bar">${E.map(([k,v])=>`<div style="flex:${v};background:${col(k)}" title="${esc(k)}: ${num(v/unit,dp)}">${v/tot>.1?esc(k):""}</div>`).join("")}</div>`+
      key(E.map(([k,v])=>[col(k),`${k} ${num(v/unit,v/unit<.1&&dp?2:dp)}`]).concat([["transparent",label]]));
  }
  const CH={
    years:L=>{const ys=[];for(let y=L.first;y<=L.last;y++)ys.push(y);
      return `<div class="lg-yr" style="--n:${ys.length}">${ys.map(y=>`<i class="${L.modelled.includes(y)?"mod":L.part.includes(y)?"part":""}" title="${y}"></i>`).join("")}</div>`+
        `<div class="lg-ax"><span>${L.first}</span><span>${L.last}</span></div>`+key([["var(--or)","Reported"],[hatch("var(--or)"),"Modelled"]])},
    records:L=>bar(L.records_by,1e3,0,"Thousand reports, all years"),
    streams:L=>`<div class="lg-sq">${Object.entries(L.streams_by).map(([g,n])=>`<span>${esc(g)}</span><div>${`<i style="background:${col(g)}"></i>`.repeat(n)}</div>`).join("")}</div>`,
    materials:L=>bar(L.mat,1e6,1,`Million tonnes, ${L.year}, resolved`),
    views:L=>{const R=[["Exporters' reports",L.total["0"][0],"#ff9a52"],["Importers' reports",L.total["1"][0],"#3fc1b5"],["Resolved",L.total["2"][0],"#a98bf0"]],mx=Math.max(...R.map(r=>r[1]));
      return `<div class="lg-chips lg-first">${METHODS.map((m,i)=>`<span class="${i?"":"on"}">${esc(m)}</span>`).join("")}</div>`+
        `<div class="lg-vb">${R.map(([k,v,c])=>`<span>${esc(k)}</span><b style="width:${(v/mx*100).toFixed(1)}%;background:${c}"></b><em>${num(v/1e6,0)} Mt</em>`).join("")}</div>`},
    national:L=>{const S=Object.entries(L.national.by||{}),C=["#6fa8e6","#ff7a3d","#3fc1b5","#e08ab0","#f0b955","#8fc25c"];
      return `<div class="lg-dots" style="--d:22px">${S.map(([k,n],j)=>`<i style="background:${C[j%C.length]}"></i>`.repeat(n)).join("")}</div>`+key(S.map(([k,n],j)=>[C[j%C.length],`${k} (${n})`]))},
    months:L=>`<div class="lg-yr" style="--n:12;--c:#5cc3c6">${MON.map((m,j)=>`<i class="${j<L.months?"":"mod"}"></i>`).join("")}</div>`+
      `<div class="lg-yr" style="--n:12;height:auto;margin-top:6px">${MON.map(m=>`<span style="font-size:14px;color:var(--mu);text-align:center">${m}</span>`).join("")}</div>`+
      key([["#5cc3c6",`Filed, ${L.last}`],[hatch("#5cc3c6"),"Modelled"]]),
    imputed:L=>bar(L.imputed_by,1,0,`Reports filled in, ${L.year}`),
    settings:()=>`<div class="lg-chips">${SETTINGS.map((x,i)=>`<span class="${[0,3,4,6,8,21].includes(i)?"on":""}">${esc(x)}</span>`).join("")}</div>`,
    plastic:L=>bar(L.plastic_by,1e6,1,`Million tonnes of plastic, ${L.year}, resolved`),
    validation:L=>`<div class="lg-dots" style="--c:#8fc25c">${Array.from({length:L.validation[1]},(x,j)=>`<i class="${j<L.validation[0]?"":"off"}"></i>`).join("")}</div>`+
      key([["#8fc25c",`Within 10% (${L.validation[0]})`],["#4a5d69",`Further apart (${L.validation[1]-L.validation[0]})`]]),
    montecarlo:L=>`<div class="mc" data-year="${L.year}"><div class="mc-reels">${MCREELS.map(([t],j)=>`<div class="mc-reel"><span>${esc(t)}</span><div class="mc-win"><div class="mc-strip"></div></div></div>`).join("")}`+
      `<div class="mc-res"><span>Plastic traded, ${L.year}</span><b>&nbsp;</b></div></div>`+
      `<p class="mc-ct">Live Monte Carlo: plastic traded in ${L.year}, material content, million tonnes</p><div class="mc-fig"><canvas></canvas><svg aria-hidden="true"></svg></div>`+
      key([["#ff7a3d","One run"],["transparent","95% of runs"]]).replace('<i style="background:transparent">','<i style="border:2px solid #a98bf0;background:none">')+
      `<div class="mc-foot"><span class="mc-ctr">0 runs (iterations)</span><button type="button" class="mc-again">Run again</button></div></div>`,
    monthly:L=>`<div class="lg-yr" style="--n:12;--c:#c9d3d8">${MON.map(()=>"<i></i>").join("")}</div>`+
      `<div class="lg-yr" style="--n:12;height:auto;margin-top:6px">${MON.map(m=>`<span style="font-size:14px;color:var(--mu);text-align:center">${m}</span>`).join("")}</div>`
  };
  function bands(C,T,L){
    $("#ld-bands").innerHTML=(C.tiles||[]).map((t,i)=>{
      const n=fill(t.number,T),u=fill(t.unit,T),title=window.GWTDef?GWTDef.wrap(esc(fill(t.title,T))):esc(fill(t.title,T));
      let ch="";try{ch=CH[t.chart]?CH[t.chart](L):""}catch(e){console.error(e)}
      return `<section class="ld-band" style="--c:${col(TINT[i%TINT.length])}"><div class="wrap"><div class="disp n ld-rv${String(n).length>4?" wide":""}" data-n="${esc(n)}">${esc(n)}<small class="${u.trim().length>8?"long":/^\s/.test(u)?"sp":""}">${esc(u.trim())}</small></div>`+
        `<div class="ld-rv"><h2>${title}</h2>${ch}${t.link?`<a class="more" href="${esc(t.link)}">${esc(t.link_text||t.link)}</a>`:""}</div></div></section>`;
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
    // stagger each chart's parts so they build in order, the whole chart within about a second
    document.querySelectorAll(".ld-band").forEach(b=>{
      const v=b.querySelectorAll(".lg-vb b");v.forEach((e,j)=>e.style.transitionDelay=(300+j*180)+"ms");
      [".lg-yr i",".lg-sq i",".lg-dots i",".lg-chips span"].forEach(sel=>{const P=b.querySelectorAll(sel),step=Math.min(45,900/Math.max(1,P.length));
        P.forEach((e,j)=>e.style.transitionDelay=Math.round(300+j*step)+"ms")})});
    const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;e.target.classList.add("shown");
      if(e.target.dataset.n)count(e.target);io.unobserve(e.target)}),{threshold:.15});
    document.querySelectorAll(".ld-rv").forEach(e=>io.observe(e));
  }

  function monteCarlo(L){
    const box=document.querySelector(".mc");if(!box||!L.mc||!window.GWTMC||!window.GWTC)return;
    let R=null,T=[],raf=0;
    const fig=box.querySelector(".mc-fig"),cv=fig.querySelector("canvas"),sv=fig.querySelector("svg"),strips=[...box.querySelectorAll(".mc-strip")],
      res=box.querySelector(".mc-res b"),ctr=box.querySelector(".mc-ctr"),iy=L.year-L.first,FACE=46;
    const count=n=>ctr.textContent=num(n,0)+" runs (iterations)";
    function play(){
      if(!R)R=GWTMC.simulate(L.mc,GWTC,L.first,MCN);
      T.forEach(clearTimeout);T=[];cancelAnimationFrame(raf);
      const v=R.runs.map(r=>r.v[iy]),[p2,p50,p97]=R.q[iy],srt=v.slice().sort((a,b)=>a-b);
      const W=fig.clientWidth,H=fig.clientHeight,dpr=window.devicePixelRatio||1,m={l:8,r:8,t:8,b:26};
      cv.width=W*dpr;cv.height=H*dpr;const g=cv.getContext("2d");g.setTransform(dpr,0,0,dpr,0,0);
      const lo=Math.floor(srt[Math.floor(.001*MCN)]*2)/2,hi=Math.ceil(srt[Math.floor(.999*MCN)]*2)/2,X=x=>m.l+(W-m.l-m.r)*(x-lo)/(hi-lo);
      const step=(hi-lo)>6?2:(hi-lo)>2.5?1:.5,ts=[];for(let t=Math.ceil(lo/step)*step;t<=hi;t+=step)ts.push(t);
      const axis=`<line x1="${m.l}" x2="${W-m.r}" y1="${H-m.b}" y2="${H-m.b}" stroke="#4a5d69"/>`+ts.map(t=>`<text x="${X(t).toFixed(1)}" y="${H-7}" text-anchor="middle">${num(t,step<1?1:0)}</text>`).join("");
      sv.innerHTML=axis;g.clearRect(0,0,W,H);
      const yj=i=>m.t+4+(H-m.t-m.b-10)*((i*.6180339887)%1);
      const dot=(i,a,r)=>{g.globalAlpha=a;g.fillStyle=i<6?"#ffd1b5":"#ff7a3d";g.beginPath();g.arc(X(v[i]),yj(i),r,0,7);g.fill()};
      const done=()=>{count(MCN);res.textContent=num(v[MCN-1],1)+" Mt";show(R.runs[MCN-1]);
        sv.innerHTML=axis+`<g class="mc-in"><rect x="${X(p2).toFixed(1)}" y="${m.t}" width="${(X(p97)-X(p2)).toFixed(1)}" height="${H-m.t-m.b}" rx="4" fill="none" stroke="#a98bf0" stroke-width="2.5"/>`+
          `<text class="mc-lab" x="${((X(p2)+X(p97))/2).toFixed(1)}" y="${m.t+18}" text-anchor="middle">95% of runs: ${num(p2,1)} to ${num(p97,1)} Mt, median ${num(p50,1)}</text></g>`};
      const face=(j,r)=>esc(MCREELS[j][1](r));
      const spin=(r,ms)=>strips.forEach((s,j)=>{const f=[];for(let x=0;x<14;x++)f.push(face(j,R.runs[(x*997+j*31+Math.floor(performance.now()))%MCN]));f.push(face(j,r));
        s.style.transition="none";s.style.transform="translateY(0)";s.innerHTML=f.map(x=>`<div>${x}</div>`).join("");void s.offsetHeight;
        s.style.transition=`transform ${Math.round(ms*(1+j*.25))}ms cubic-bezier(.15,.6,.2,1)`;s.style.transform=`translateY(-${(f.length-1)*FACE}px)`});
      const show=r=>strips.forEach((s,j)=>{s.style.transition="none";s.style.transform="translateY(0)";s.innerHTML=`<div>${face(j,r)}</div>`});
      if(reduce){for(let i=0;i<MCN;i++)dot(i,.1,2);show(R.runs[0]);done();return}
      // the first six spins slow enough to read, then thousands
      let t=0;res.innerHTML="&nbsp;";count(0);
      [1300,1300,700,700,380,380].forEach((ms,i)=>{T.push(setTimeout(()=>{spin(R.runs[i],ms);res.innerHTML="&nbsp;";
        T.push(setTimeout(()=>{res.textContent=num(v[i],1)+" Mt";dot(i,1,4.5);count(i+1)},ms*1.75))},t));t+=ms*1.75+(i<2?700:250)});
      T.push(setTimeout(()=>{let i=6;const t0=performance.now();
        const f=now=>{const k=Math.min(1,(now-t0)/3500),want=Math.round(6+(MCN-6)*k*k);
          for(;i<want;i++)dot(i,.12,2);
          if(i%5===0||k>=1){show(R.runs[i-1]);res.textContent=num(v[i-1],1)+" Mt"}
          count(i);if(k<1)raf=requestAnimationFrame(f);else done()};
        raf=requestAnimationFrame(f)},t));
    }
    box.querySelector(".mc-again").addEventListener("click",play);
    let w=fig.clientWidth,rs=0;
    new ResizeObserver(()=>{if(!R||fig.clientWidth===w)return;w=fig.clientWidth;clearTimeout(rs);rs=setTimeout(play,300)}).observe(fig);
    if(!("IntersectionObserver" in window)){play();return}
    const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();setTimeout(play,400)}},{threshold:.4});io.observe(fig);
  }

  // the map: the largest routes in the default year, coloured by the material with most tonnes on each
  let world=null,routes=[],played=false,size="";
  const stage=$("#ld-stage"),svg=$("#ld-map");
  function draw(){
    if(!world||!routes.length||!stage.clientWidth)return;
    const W=stage.clientWidth,H=stage.clientHeight,narrow=W<700;
    if(W+"x"+H===size)return;size=W+"x"+H;
    const feats=topojson.feature(world,world.objects.countries).features.filter(f=>+f.id!==10);
    const pr=d3.geoNaturalEarth1().fitExtent([[-W*.04,H*.04],[W*1.04,H*1.02]],{type:"Sphere"});
    if(narrow)pr.scale(pr.scale()*1.7).center([30,30]).translate([W/2,H*.3]);
    const path=d3.geoPath(pr),C={};
    feats.forEach(f=>{const g=f.geometry;if(!g)return;
      const big=g.type==="MultiPolygon"?g.coordinates.map(c=>({type:"Polygon",coordinates:c})).sort((a,b)=>d3.geoArea(b)-d3.geoArea(a))[0]:f;
      C[+f.id]=pr(d3.geoCentroid(big))});
    const at=(id,ll)=>(id!=null&&C[+id])||(ll?pr(ll):null);
    const w=d3.scaleSqrt().domain([0,d3.max(routes,r=>r[6])]).range([0,narrow?5:8]);
    // First view: routes take off one by one, smallest first, each drawn from the exporter to the importer
    const intro=!reduce&&!played;played=true;
    const N=routes.length,DUR=1500,SPAN=8000,glow=[],arcs=[];
    routes.slice().reverse().forEach((r,j)=>{const a=at(r[0],r[1]),b=at(r[3],r[4]);if(!a||!b)return;
      const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy),cx=(a[0]+b[0])/2-dy*.28,cy=(a[1]+b[1])/2+dx*.28-d*.08;
      const p=`M${a[0].toFixed(1)},${a[1].toFixed(1)}Q${cx.toFixed(1)},${cy.toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`,c=matCol(r[7],"dark"),sw=w(r[6]);
      const dl=Math.round(SPAN*j/N),run=`ld-run ${(1.2+d/W*3).toFixed(2)}s linear infinite`;
      glow.push(`<path d="${p}" stroke="${c}" stroke-width="${(sw*2+3).toFixed(1)}"/>`);
      arcs.push(`<path class="ld-arc${intro?" ld-dr":""}"${intro?` pathLength="1" style="animation-delay:${dl}ms"`:""} d="${p}" stroke="${c}" stroke-opacity=".5" stroke-width="${sw.toFixed(1)}"><title>${esc(r[2])} to ${esc(r[5])}: ${num(r[6]/1e6,1)} Mt, mostly ${esc(r[7].toLowerCase())}</title></path>`+
        `<path class="ld-arc ld-flow" d="${p}" stroke="${d3.color(c).brighter(.8)}" stroke-width="${Math.max(1.6,sw*.6).toFixed(1)}" style="animation:${run}${intro?`,ld-in .6s ease ${dl+DUR}ms both`:""}" pointer-events="none"/>`+
        (intro?`<path class="ld-arc ld-tip" pathLength="1" d="${p}" stroke="${d3.color(c).brighter(1.6)}" stroke-width="${(sw+2.5).toFixed(1)}" style="animation-delay:${dl}ms" pointer-events="none"/>`+
          `<circle class="ld-ping" cx="${b[0].toFixed(1)}" cy="${b[1].toFixed(1)}" r="${(sw+5).toFixed(1)}" stroke="${d3.color(c).brighter(1)}" style="animation-delay:${dl+DUR-80}ms"/>`:""))});
    svg.innerHTML=`<defs><filter id="ld-glow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${narrow?3:5}"/></filter></defs><g>${feats.map(f=>`<path class="ld-land" d="${path(f)||""}"/>`).join("")}</g><g class="ld-glow" filter="url(#ld-glow)"${intro?` style="animation:ld-in 1.5s ease ${SPAN+DUR-500}ms both"`:""}>${glow.join("")}</g><g>${arcs.join("")}</g>`;
  }

  Promise.all([GWTText.load("landing"),GWTData.fetch("stories_landing.json").then(r=>r.json())]).then(([C,D])=>{
    const L=D.landing,T=tokens(L,D.built);routes=L.routes;
    document.querySelectorAll("[data-t]").forEach(el=>{const v=C[el.dataset.t];if(v!=null)el.textContent=fill(v,T)});
    $("#ld-lede").textContent=fill(C.lede,T);
    svg.setAttribute("aria-label",fill(C.map_caption,T));
    bands(C,T,L);reveal();draw();monteCarlo(L);
  }).catch(e=>console.error(e));
  GWTData.fetch("world-110m.json").then(r=>r.json()).then(t=>{world=t;draw()}).catch(e=>console.error(e));
  new ResizeObserver(()=>draw()).observe(stage);
})();
