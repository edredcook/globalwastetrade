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
      national_sources:L.national.sources.join(" and ")||"national statistics offices",
      national_offices:L.national.sources.filter(x=>!/^Eurostat/.test(x)).length,months:L.months,imputed:num(L.imputed,0),
      plastic:num(L.plastic[v][1]/1e6,1),scrap:num(L.plastic[v][0]/1e6,1),valid:L.validation[0],checks:L.validation[1],
      routes:L.routes.length,records:num(L.records/1e6,1),updated:built?new Date(built+"T00:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}):""};
  }
  const fill=(s,T)=>String(s==null?"":s).replace(/\{(\w+)\}/g,(m,k)=>k in T?T[k]:m);

  // Small charts beside the big numbers. Each reads the same data file; "chart" in content/landing.json picks one.
  const SETTINGS=["Material","Count","Year","Reporter type","Resolve by","Measure","Routes","Select a country","+ Group","Data gaps","Hong Kong trade","Price minimum","Region type","Region","Trade","Highlight","Shade countries by size","Non-reporters","Group partners","Map area","Decimals","Chart type","Levels","Group by","Split by partner","Bar length","Number of countries","Filters","Colour flows by","Values on labels","From","To","Year range","Top routes","Columns","Format"];
  // Resolve by, as in the Explorer: one button each, with that method's total in landing.resolved_by (build_stories.py)
  const METHODS=[["rel","Reliability-weighted mean"],["mean","Mean of export and import reports"],["exp","Exporter report preferred"],["imp","Importer report preferred"],["high","High case"],["max","Larger report (ceiling)"]];
  // Live Monte Carlo band: the reels show what each run drew (montecarlo.js)
  const MCN=10000,MCPER=25,MSHORT={rel:"Reliability-weighted",mean:"Mean of reports",exp:"Exporter preferred",imp:"Importer preferred"};
  const pc=v=>(v<9.95?num(v,1):num(v,0))+"%";
  const MCREELS=[["Resolve by",r=>MSHORT[r.m]],["Non-plastic in plastic scrap",r=>pc(r.d.np)],["Footwear in used clothing",r=>pc(r.d.foot)],["Plastic in paper and card",r=>pc(r.d.paper)]];
  const MON=["J","F","M","A","M","J","J","A","S","O","N","D"];
  // AI-ready data: the three ways in, each with its address and a copy button
  const AI=[["AI connector","https://globalwastetrade-mcp.globalwastetrade.workers.dev/mcp","","Claude, ChatGPT"],
    ["Data API","https://globalwastetrade.org/api/v1/","api/v1/index.json","CSV, JSON"],
    ["llms.txt","https://globalwastetrade.org/llms.txt","llms.txt","Any AI tool"]];
  const col=k=>matCol(k,"dark");
  const key=items=>`<ul class="lg-key">${items.map(([c,t])=>`<li><i style="background:${c}"></i>${esc(t)}</li>`).join("")}</ul>`;
  // key in tidy columns, read down each column: swatch, name, value lined up on the right, units above
  const vkey=(items,unit,wide)=>`<p class="lg-unit">${esc(unit)}</p><ul class="lg-vkey${wide?" wide":""}">${items.map(([c,t,v])=>`<li><i style="background:${c}"></i><span>${esc(t)}</span><b>${esc(v)}</b></li>`).join("")}</ul>`;
  // site rounding: whole numbers from 10 up, one decimal place below 10, two below 0.1
  const rnd=(x,dp)=>num(x,dp?(x>=10?0:x<.1?2:1):0);
  const hatch=c=>`repeating-linear-gradient(135deg,${c} 0 2px,transparent 2px 5px)`;
  function bar(obj,unit,dp,label){
    const tot=Object.values(obj).reduce((a,b)=>a+b,0),E=Object.entries(obj).filter(e=>e[1]>0);
    return `<div class="lg-bar">${E.map(([k,v])=>`<div style="flex:${v};background:${col(k)}" title="${esc(k)}: ${rnd(v/unit,dp)}">${v/tot>.1?`<span>${esc(k)}</span>`:""}</div>`).join("")}</div>`+
      vkey(E.map(([k,v])=>[col(k),k,rnd(v/unit,dp)]),label);
  }
  const CH={
    // each block fills to the part of its year's tonnes that is reported; under 1% imputed is too thin to draw
    years:L=>`<div class="lg-yr" style="--n:${L.nyears}">${L.imputed_pct.map((p,j)=>`<i${p<1?"":` class="part" style="--r:${100-p}%"`} title="${L.first+j}${p>0?`: ${pc(p)} imputed`:""}"></i>`).join("")}</div>`+
        `<div class="lg-ax"><span>${L.first}</span><span>${L.last}</span></div>`+key([["var(--or)","Reported"],[hatch("var(--or)"),"Imputed"]]),
    records:L=>bar(L.records_by,1e3,0,"Thousand reports, all years"),
    streams:L=>`<div class="lg-sq">${Object.entries(L.streams_by).map(([g,n])=>`<span>${esc(g)}</span><div>${`<i style="background:${col(g)}"></i>`.repeat(n)}</div>`).join("")}</div>`,
    materials:L=>bar(L.mat,1e6,1,`Million tonnes, ${L.year}, resolved`),
    // one scale for every method, so only the Resolved bar moves; one decimal place, as some methods differ by under 1 Mt
    views:L=>{const by=L.resolved_by,mx=Math.max(L.total["0"][0],L.total["1"][0],...Object.values(by)),
        R=[["Exporters' reports",L.total["0"][0],"#ff9a52"],["Importers' reports",L.total["1"][0],"#3fc1b5"],["Resolved",by.rel,"#a98bf0"]];
      return `<div class="seg lg-meth" role="group" aria-label="Resolve by">${METHODS.map(([k,m])=>`<button type="button" data-by="${k}" data-v="${by[k]}" aria-pressed="${k==="rel"}">${esc(m)}</button>`).join("")}</div>`+
        `<div class="lg-vb" data-mx="${mx}">${R.map(([k,v,c],j)=>`<span>${esc(k)}</span><b style="width:${(v/mx*100).toFixed(1)}%;background:${c}"></b><em${j===2?' aria-live="polite"':""}>${num(v/1e6,1)} Mt</em>`).join("")}</div>`},
    national:L=>{const S=Object.entries(L.national.by||{}),C=["#6fa8e6","#ff7a3d","#3fc1b5","#e08ab0","#f0b955","#8fc25c","#a98bf0","#e06c6c","#c9d3d8","#c4935e","#7fd6cf","#d9c36a"];
      return `<div class="lg-dots" style="--d:22px">${S.map(([k,n],j)=>`<i style="background:${C[j%C.length]}"></i>`.repeat(n)).join("")}</div>`+vkey(S.map(([k,n],j)=>[C[j%C.length],k,n]),"Countries, by source",1)},
    months:L=>`<div class="lg-yr" style="--n:12;--c:#5cc3c6">${MON.map((m,j)=>`<i class="${j<L.months?"":"mod"}"></i>`).join("")}</div>`+
      `<div class="lg-yr" style="--n:12;height:auto;margin-top:6px">${MON.map(m=>`<span style="font-size:14px;color:var(--mu);text-align:center">${m}</span>`).join("")}</div>`+
      key([["#5cc3c6",`Filed, ${L.last}`],[hatch("#5cc3c6"),"Imputed"]]),
    imputed:L=>bar(L.imputed_by,1,0,`Imputed reports, ${L.year}`),
    ai:()=>`<div class="lg-ai">${AI.map(([t,u,h,w])=>{const a=u.replace(/^https:\/\//,"");
      return `<div><b>${esc(t)}</b><em>${esc(w)}</em>${h?`<a href="${esc(h)}">${esc(a)}</a>`:`<code>${esc(a)}</code>`}<button type="button" class="lg-cp" data-u="${esc(u)}" aria-label="Copy ${esc(t)} address">Copy</button></div>`}).join("")}</div>`,
    settings:()=>`<div class="lg-chips">${SETTINGS.map((x,i)=>`<span class="${[0,3,4,6,8,21].includes(i)?"on":""}">${esc(x)}</span>`).join("")}</div>`,
    plastic:L=>bar(L.plastic_by,1e6,1,`Million tonnes of plastic, ${L.year}, resolved`),
    validation:L=>`<div class="lg-dots" style="--c:#8fc25c">${Array.from({length:L.validation[1]},(x,j)=>`<i class="${j<L.validation[0]?"":"off"}"></i>`).join("")}</div>`+
      key([["#8fc25c",`Within 10% (${L.validation[0]})`],["#4a5d69",`Further apart (${L.validation[1]-L.validation[0]})`]]),
    montecarlo:L=>`<div class="mc" data-year="${L.year}"><div class="mc-reels">${MCREELS.map(([t],j)=>`<div class="mc-reel"><span>${esc(t)}</span><div class="mc-win"><div class="mc-strip"></div></div></div>`).join("")}`+
      `<div class="mc-res"><span>Plastic traded, ${L.year}</span><b>&nbsp;</b></div></div>`+
      `<p class="mc-ct">Live Monte Carlo: plastic traded in ${L.year}, material content, million tonnes</p><div class="mc-fig"><canvas></canvas><svg aria-hidden="true"></svg></div>`+
      `<ul class="lg-key"><li><i style="background:#ff7a3d;border-radius:50%"></i>25 runs</li><li><i class="mc-k-ptr"></i>This run</li><li><i style="height:3px;background:#a98bf0"></i>95% of runs</li><li><i class="mc-k-med"></i>Median</li></ul>`+
      `<div class="mc-foot"><span class="mc-ctr">0 runs (iterations)</span><button type="button" class="mc-again">Run again</button></div></div>`,
    monthly:L=>`<div class="lg-yr" style="--n:12;--c:#c9d3d8">${MON.map(()=>"<i></i>").join("")}</div>`+
      `<div class="lg-yr" style="--n:12;height:auto;margin-top:6px">${MON.map(m=>`<span style="font-size:14px;color:var(--mu);text-align:center">${m}</span>`).join("")}</div>`
  };
  function bands(C,T,L){
    $("#ld-bands").innerHTML=(C.tiles||[]).map((t,i)=>{
      const n=fill(t.number,T),u=fill(t.unit,T),title=window.GWTDef?GWTDef.wrap(esc(fill(t.title,T))):esc(fill(t.title,T));
      let ch="";try{ch=CH[t.chart]?CH[t.chart](L):""}catch(e){console.error(e)}
      return `<section class="ld-band" style="--c:${col(TINT[i%TINT.length])}"><div class="wrap"><div class="disp n${String(n).length>4?" wide":""}" data-n="${esc(n)}">${esc(n)}<small class="${u.trim().length>8?"long":/^\s/.test(u)?"sp":""}">${esc(u.trim())}</small></div>`+
        `<div class="ld-rv"><h2>${title}</h2>${ch}${t.link?`<a class="more" href="${esc(t.link)}">${esc(t.link_text||t.link)}</a>`:""}</div></div></section>`;
    }).join("");
  }

  // a name inside a bar segment wraps onto more lines; if a word still does not fit, the name is hidden (the key below has it)
  function fitBars(){
    document.querySelectorAll(".lg-bar span").forEach(sp=>{const d=sp.parentNode;sp.style.visibility="";
      if(sp.scrollWidth>d.clientWidth-8||sp.offsetHeight>d.clientHeight-8)sp.style.visibility="hidden"});
  }
  // copy an address from the AI band
  document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest(".lg-cp");if(!b)return;
    const done=()=>{b.textContent="Copied";b.classList.add("ok");setTimeout(()=>{b.textContent="Copy";b.classList.remove("ok")},1800)};
    if(navigator.clipboard)navigator.clipboard.writeText(b.dataset.u).then(done,()=>{});});
  // a Resolve by button: the Resolved bar and its quantity change to that method's total
  document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest(".lg-meth button");if(!b)return;
    b.parentNode.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));
    const vb=b.parentNode.nextElementSibling,bar=vb.querySelector("b:last-of-type"),v=+b.dataset.v;
    bar.style.transitionDelay="0s";bar.style.width=(v/vb.dataset.mx*100).toFixed(1)+"%";
    vb.querySelector("em:last-of-type").textContent=num(v/1e6,1)+" Mt"});
  function reveal(){
    if(!("IntersectionObserver" in window))return;
    document.documentElement.classList.add("ld-js");
    // stagger each chart's parts so they build in order, the whole chart within about a second
    document.querySelectorAll(".ld-band").forEach(b=>{
      const v=b.querySelectorAll(".lg-vb b");v.forEach((e,j)=>e.style.transitionDelay=(300+j*180)+"ms");
      [".lg-yr i",".lg-sq i",".lg-dots i"].forEach(sel=>{const P=b.querySelectorAll(sel),step=Math.min(45,900/Math.max(1,P.length));
        P.forEach((e,j)=>e.style.transitionDelay=Math.round(300+j*step)+"ms")})});
    const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;e.target.classList.add("shown");
      io.unobserve(e.target)}),{threshold:.15});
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
      const W=fig.clientWidth,H=fig.clientHeight,dpr=window.devicePixelRatio||1,m={l:8,r:8,t:40,b:36};
      cv.width=W*dpr;cv.height=H*dpr;const g=cv.getContext("2d");g.setTransform(dpr,0,0,dpr,0,0);
      const lo=Math.floor(srt[Math.floor(.001*MCN)]*2)/2,hi=Math.ceil(srt[Math.floor(.999*MCN)]*2)/2,X=x=>m.l+(W-m.l-m.r)*(x-lo)/(hi-lo);
      const step=(hi-lo)>6?2:(hi-lo)>2.5?1:.5,ts=[];for(let t=Math.ceil(lo/step)*step;t<=hi;t+=step)ts.push(t);
      const base=H-m.b,axis=`<line x1="${m.l}" x2="${W-m.r}" y1="${base}" y2="${base}" stroke="#4a5d69"/>`+ts.map(t=>`<text x="${X(t).toFixed(1)}" y="${H-5}" text-anchor="middle">${num(t,step<1?1:0)}</text>`).join("");
      // the bean machine: one bead for every MCPER runs, stacked in its column
      // each column of the machine holds its beads several abreast
      const bins=W<520?12:18,bw=(W-m.l-m.r)/bins,bin=x=>Math.max(0,Math.min(bins-1,Math.floor((x-lo)/(hi-lo)*bins))),cnt=new Array(bins).fill(0),beads=[];
      for(let j=0;j<MCN;j+=MCPER){const b=bin(v[j]);beads.push({b,h:cnt[b]++})}
      const mx=Math.max(...cnt);let rad=W<520?2.6:3.2,c=1,dy=0;
      for(;rad>1.2;rad-=.2){dy=2*rad+1.2;c=Math.max(1,Math.floor(bw*.86/dy));if(Math.ceil(mx/c)*dy<=base-m.t)break}
      const cw=bw*.86/c,bx=b=>m.l+bw*(b.b+.07)+cw*(b.h%c+.5),by=b=>base-dy*(Math.floor(b.h/c)+.5);
      const ball=(x,y,a,r,c)=>{g.globalAlpha=a;g.fillStyle=c||"#ff7a3d";g.beginPath();g.arc(x,y,r,0,7);g.fill()};
      // a pointer under the axis marks where the latest run landed
      const ptr=i=>{const x=X(v[i]).toFixed(1);return `<path d="M${x},${base+3}l6,9h-12z" fill="#ffd1b5"/>`};
      sv.innerHTML=axis;g.clearRect(0,0,W,H);
      const done=()=>{count(MCN);res.textContent=num(v[MCN-1],1)+" Mt";show(R.runs[MCN-1]);
        const yb=m.t-12;
        sv.innerHTML=axis+ptr(MCN-1)+`<g class="mc-in"><path d="M${X(p2).toFixed(1)},${yb+6}v-6H${X(p97).toFixed(1)}v6" fill="none" stroke="#a98bf0" stroke-width="2.5"/>`+
          `<line x1="${X(p50).toFixed(1)}" x2="${X(p50).toFixed(1)}" y1="${yb}" y2="${base}" stroke="#eef3f5" stroke-dasharray="3 4"/>`+
          `<text class="mc-lab" x="${((X(p2)+X(p97))/2).toFixed(1)}" y="${yb-6}" text-anchor="middle">95% of runs: ${num(p2,1)} to ${num(p97,1)} Mt, median ${num(p50,1)}</text></g>`};
      const face=(j,r)=>esc(MCREELS[j][1](r));
      const spin=(r,ms)=>strips.forEach((s,j)=>{const f=[];for(let x=0;x<14;x++)f.push(face(j,R.runs[(x*997+j*31+Math.floor(performance.now()))%MCN]));f.push(face(j,r));
        s.style.transition="none";s.style.transform="translateY(0)";s.innerHTML=f.map(x=>`<div>${x}</div>`).join("");void s.offsetHeight;
        s.style.transition=`transform ${Math.round(ms*(1+j*.25))}ms cubic-bezier(.15,.6,.2,1)`;s.style.transform=`translateY(-${(f.length-1)*FACE}px)`});
      const show=r=>strips.forEach((s,j)=>{s.style.transition="none";s.style.transform="translateY(0)";s.innerHTML=`<div>${face(j,r)}</div>`});
      if(reduce){beads.forEach(b=>ball(bx(b),by(b),1,rad));show(R.runs[MCN-1]);done();return}
      // the first six spins slow enough to read: each answer drops from the machine to its place on the scale
      let t=0;res.innerHTML="&nbsp;";count(0);
      const drop=i=>{const x=X(v[i]),t0=performance.now();
        const f=now=>{const k=Math.min(1,(now-t0)/420);g.clearRect(0,0,W,H);if(k<1){ball(x,m.t+(base-m.t)*k*k,1,4.5,"#ffd1b5");raf=requestAnimationFrame(f)}else sv.innerHTML=axis+ptr(i)};
        raf=requestAnimationFrame(f)};
      [1300,1300,700,700,380,380].forEach((ms,i)=>{T.push(setTimeout(()=>{spin(R.runs[i],ms);res.innerHTML="&nbsp;";
        T.push(setTimeout(()=>{res.textContent=num(v[i],1)+" Mt";count(i+1);drop(i)},ms*1.75))},t));t+=ms*1.75+(i<2?800:400)});
      // then thousands: the beads pour in and pile up into the range
      T.push(setTimeout(()=>{cancelAnimationFrame(raf);const t0=performance.now(),fall=450,span=4000,n=beads.length;
        const f=now=>{const e=now-t0;g.clearRect(0,0,W,H);let landed=0;
          beads.forEach((b,j)=>{const k=(e-span*(j/n)**1.4)/fall;if(k<0)return;if(k>=1){landed++;ball(bx(b),by(b),1,rad)}else ball(bx(b),m.t+(by(b)-m.t)*k*k,.9,rad)});
          const i=Math.max(6,Math.min(MCN,landed*MCPER))-1;show(R.runs[i]);res.textContent=num(v[i],1)+" Mt";sv.innerHTML=axis+ptr(i);count(i+1);
          if(landed<n)raf=requestAnimationFrame(f);else done()};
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
  const stage=$("#ld-stage"),svg=$("#ld-map"),land=$("#ld-land"),halo=$("#ld-glow");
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
    // Land, glow and routes sit on three stacked layers. The blurred glow is drawn once into a picture and faded in
    // as a whole, so the moving dashes above it never make the browser blur it again on every frame.
    land.innerHTML=feats.map(f=>`<path class="ld-land" d="${path(f)||""}"/>`).join("");
    const pic=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><filter id="b" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${narrow?3:5}"/></filter><style>path{fill:none;stroke-linecap:round;opacity:.35}</style><g filter="url(#b)">${glow.join("")}</g></svg>`;
    if(halo.src.startsWith("blob:"))URL.revokeObjectURL(halo.src);
    halo.src=URL.createObjectURL(new Blob([pic],{type:"image/svg+xml"}));
    halo.style.animation=intro?`ld-in 1.5s ease ${SPAN+DUR-500}ms both`:"";
    svg.innerHTML=arcs.join("");
    $("#ld-wait").classList.add("done");
  }
  // Data or map that did not arrive: say so in place of the Loading cue, with a button to try again.
  function failed(e){
    console.error(e);
    document.querySelectorAll(".ld-wait").forEach(w=>{
      w.classList.remove("done");w.classList.add("err");
      w.innerHTML=`<span>Could not load the data</span><button type="button" class="mc-again">Reload</button>`;
      w.querySelector("button").onclick=()=>location.reload();
    });
  }

  Promise.all([GWTText.load("landing"),GWTData.fetch("stories_landing.json").then(r=>r.json())]).then(([C,D])=>{
    const L=D.landing,T=tokens(L,D.built);if(window.GWTFoot)GWTFoot.data(D.built);routes=L.routes;
    document.querySelectorAll("[data-t]").forEach(el=>{const v=C[el.dataset.t];if(v!=null)el.textContent=fill(v,T)});
    $("#ld-lede").textContent=fill(C.lede,T);
    svg.setAttribute("aria-label",fill(C.map_caption,T));
    bands(C,T,L);fitBars();reveal();draw();monteCarlo(L);
    new ResizeObserver(fitBars).observe($("#ld-bands"));
  },failed).catch(e=>console.error(e));
  GWTData.fetch("world-110m.json").then(r=>r.json()).then(t=>{world=t;draw()},failed).catch(e=>console.error(e));
  new ResizeObserver(()=>draw()).observe(stage);
})();
