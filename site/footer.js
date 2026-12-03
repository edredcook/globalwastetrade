// The site footer, the same on every page: share this page (row added by share.js), cite this page, data, licence, contact, built with, site links.
// Each page holds the footer's HTML; this fills in the citation and the last-updated date.
// <footer class="gf" data-name="Plastics" data-updated="2026-11-27">: data-name is the page title in the citation (none for Home).
// A page whose data carry a build date calls GWTFoot.data("YYYY-MM-DD"); the later of the two dates is shown.
window.GWTFoot=(function(){
  "use strict";
  const f=document.querySelector("footer.gf");if(!f)return{data(){}};
  const M=["January","February","March","April","May","June","July","August","September","October","November","December"];
  const fmt=d=>`${d.getUTCDate()} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  const url="https://globalwastetrade.org"+location.pathname.replace(/\/index\.html$/,"/").replace(/^(?!\/)/,"/");
  const cite=f.querySelector(".gf-cite p"),upd=f.querySelector(".gf-upd"),btn=f.querySelector(".gf-copy");
  let latest=f.dataset.updated||"";
  function draw(){
    const d=latest?new Date(latest+"T00:00:00Z"):new Date(),yr=d.getUTCFullYear(),n=f.dataset.name;
    cite.innerHTML=`Cook, E. (${yr}) ${n?`'${n}', `:""}<i>Global Waste Trade Data Observatory</i>. Available at: ${url} (Accessed: ${fmt(new Date())}).`;
    upd.innerHTML=latest?`Last updated <time datetime="${latest}">${fmt(d)}</time>`:"";
  }
  draw();
  btn.onclick=async()=>{
    try{await navigator.clipboard.writeText(cite.textContent);btn.textContent="Copied"}
    catch(e){const r=document.createRange();r.selectNodeContents(cite);const s=getSelection();s.removeAllRanges();s.addRange(r);btn.textContent="Selected, press Ctrl+C"}
    clearTimeout(btn.t);btn.t=setTimeout(()=>btn.textContent="Copy citation",2000)};
  const more=f.querySelector(".gf-more>button"),pop=f.querySelector(".gf-pop");
  more.onclick=()=>{pop.hidden=!pop.hidden;more.setAttribute("aria-expanded",String(!pop.hidden))};
  return{data(d){if(/^\d{4}-\d\d-\d\d$/.test(d||"")&&d>latest){latest=d;draw()}}};
})();
