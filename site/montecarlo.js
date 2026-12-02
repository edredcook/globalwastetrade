// Live Monte Carlo of plastic traded, for the landing Home. Each run draws a Resolve by method and every uncertain
// share of plastic from its range, then adds up the plastic (material content) in each stream. Tonnes per year, stream
// and method: data/stories_landing.json (landing.mc, pipeline/build_stories.py). Shares and their 95% ranges:
// site/controls.js (GWTC.MCFG, GWTC.NP, GWTC.RNG, GWTC.FOOT, GWTC.OTH), so the band and the Explorer use the same values.
window.GWTMC=(function(){
  "use strict";
  // Methods drawn, with equal weight. The high case and the larger report (ceiling) are one-sided, so they sit outside.
  const DRAW=["rel","mean","exp","imp"];
  const NAME={rel:"Reliability-weighted mean",mean:"Mean of export and import reports",exp:"Exporter report preferred",imp:"Importer report preferred"};
  // HS 3915 non-plastic, all polymers moving together: 95% range and most likely value, per cent of traded weight
  // (thread 'Estimate non-plastics in plastic scrap'); each polymer's own share is scaled by the same draw.
  const NP3915=[4,8.2,15];
  let seed=20261202;
  const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  const gauss=()=>{let u=0;while(!u)u=rnd();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*rnd())};
  function gamma(a){if(a<1)return gamma(a+1)*Math.pow(rnd(),1/a);const d=a-1/3,c=1/Math.sqrt(9*d);
    for(;;){let x,v;do{x=gauss();v=1+c*x}while(v<=0);v=v*v*v;const u=rnd();if(u<1-.0331*x**4||Math.log(u)<.5*x*x+d*(1-v+Math.log(v)))return d*v}}
  const beta=(a,b)=>{const x=gamma(a);return x/(x+gamma(b))};

  // A right-tailed beta curve from zero, fitted so its mode is m and its 2.5th and 97.5th percentiles come near lo and
  // hi (as beta.py in the contamination review). Returns [a, b, upper end].
  const lgam=x=>{const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,.1208650973866179e-2,-.5395239384953e-5];
    let y=x,t=x+5.5;t-=(x+.5)*Math.log(t);let s=1.000000000190015;for(const k of c)s+=k/++y;return -t+Math.log(2.5066282746310005*s/x)};
  function quant(a,b){const n=240,lb=lgam(a)+lgam(b)-lgam(a+b);let s=0,lo=null,hi=1;
    for(let i=0;i<n;i++){const x=(i+.5)/n;s+=Math.exp((a-1)*Math.log(x)+(b-1)*Math.log(1-x)-lb)/n;
      if(lo==null&&s>=.025)lo=x+.5/n;if(s>=.975){hi=x+.5/n;break}}
    return [lo,hi]}
  const memo={};
  function fit(lo,m,hi){const key=lo+"/"+m+"/"+hi;if(memo[key])return memo[key];
    const err=(a,b)=>{const U=m*(a+b-2)/(a-1),[l,h]=quant(a,b);return [Math.log(l*U/lo)**2+Math.log(h*U/hi)**2,U]};
    let best=[Infinity];
    for(let a=1.2;a<13;a+=.4)for(let b=1.2;b<31;b+=.5){const [e,U]=err(a,b);if(e<best[0])best=[e,a,b,U]}
    let [e,a,b,U]=best,st=.2;
    for(let k=0;k<30;k++){let moved=false;
      for(const [da,db] of [[st,0],[-st,0],[0,st],[0,-st]]){if(a+da<=1.01||b+db<=1.01)continue;const r=err(a+da,b+db);
        if(r[0]<e){[e,U]=r;a+=da;b+=db;moved=true}}
      if(!moved)st/=2}
    return memo[key]=[a,b,U]}
  // A PERT curve between lo and hi with mode m (what a product is made of: batteries, ships, tyres)
  const pert=([lo,m,hi])=>hi<=lo?m:lo+(hi-lo)*beta(1+4*(m-lo)/(hi-lo),1+4*(hi-m)/(hi-lo));
  // Draw a share (per cent) from its range, by the curve controls.js names for it
  function draw(r,shape){if(!r)return null;if(shape==="pert")return pert(r);const [a,b,U]=fit(r[0],r[1],r[2]);return beta(a,b)*U}

  // Share of plastic in each stream (0 to 1), as drawn in one run. Values not given a range stay at their most likely.
  function shares(C,year,d){
    const P=C.MCFG.plastic.hs,f=k=>(P[k]?P[k].f:0)/100,R=C.RNG,s={};
    const np=d?d.np/NP3915[1]:1;
    for(const p of C.PKEYS)s[p]=1-Math.min(1,C.npOf(p,year).np*np);
    for(const k of ["fibre","weee","weeeo","rdf","tyres","rubber","hardrubber","vship"])s[k]=f(k);
    const F=(d?d.foot:C.FOOT.f)/100,X=(d?d.coth:R.clothing.other[1])/100;
    s.clothing=f("clothing")*(1-F-X)+F*C.FOOT.p/100;
    s.rags=f("rags")*(1-(d?d.rags:R.rags.nh[1])/100);
    s.paper=(d?d.paper:R.pkraft.plastic[1])/100;
    // plastic inside other groups' scrap moves with that stream's whole non-home share
    for(const k of ["fe","al","cu","gcullet","wsaw"])s[k]=f(k)*(d?d[k]/R[k].nh[1]:1);
    s.bpba=(d?d.bpba:R.bpba.plastic[1])/100;
    return s}
  function drawAll(C){const R=C.RNG,o={np:draw(NP3915),foot:draw(R.clothing.footwear),coth:draw(R.clothing.other),rags:draw(R.rags.nh),
      paper:draw(R.pkraft.plastic),bpba:draw(R.bpba.plastic,R.bpba.shape)};
    for(const k of ["fe","al","cu","gcullet","wsaw"])o[k]=draw(R[k].nh,R[k].shape);
    return o}

  // n runs of plastic traded in each year: {runs:[{m, d, v:[Mt by year]}], q:[[P2.5, median, P97.5] by year]}
  function simulate(M,C,first,n){
    seed=20261202;
    const S=M.streams,ys=M.t.map((x,i)=>first+i),mi=DRAW.map(m=>M.methods.indexOf(m)),runs=[];
    for(let r=0;r<n;r++){const m=Math.floor(rnd()*DRAW.length),d=drawAll(C);
      const memo={},v=ys.map((y,i)=>{const key=C.PKEYS.map(p=>C.npOf(p,y).np).join(),s=memo[key]||(memo[key]=shares(C,y,d));let t=0;S.forEach((k,j)=>{t+=M.t[i][j][mi[m]]*(s[k]||0)});return t/1e3});
      runs.push({m:DRAW[m],d,v})}
    const q=ys.map((y,i)=>{const a=runs.map(r=>r.v[i]).sort((x,z)=>x-z),p=k=>a[Math.min(a.length-1,Math.floor(k*a.length))];return [p(.025),p(.5),p(.975)]});
    const central=ys.map((y,i)=>{const s=shares(C,y,null),k=M.methods.indexOf("rel");let t=0;S.forEach((x,j)=>{t+=M.t[i][j][k]*(s[x]||0)});return t/1e3});
    return {ys,runs,q,central}}
  return {simulate,NAME,DRAW}
})();
