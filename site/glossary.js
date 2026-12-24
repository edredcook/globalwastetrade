// What 'resolved', 'embedded plastic' and the stream tags mean, the same on every page. Any element with data-def="res"
// or data-def="emb" gets a pop-out (other terms a page registers with GWTDef.add get the same pop-out,
// under their own data-def) on hover or keyboard focus with a mouse, on tap with a touch screen. Each links
// to the fuller account on the Methods page (methods.html#resolved, methods.html#embedded-materials).
// data-def="emb" with data-noun="paper" (or metal, textiles, wood) defines embedded paper and so on.
// GWTDef.wrap(html) marks each 'resolved' and 'embedded plastic' in page text, so text edited at /admin
// needs no markup. A page with a Resolve by menu sets GWTDef.method to return its choice.
window.GWTDef=(function(){
  const LINK="methods.html#resolved",EMB="methods.html#embedded-materials",IMP="methods.html#imputation";
  // The Resolved pop-out's words: content/terms.json, edited at /admin. {method} and {how} in
  // resolved_chosen are filled from resolved_methods for the Resolve by choice.
  let T=null;
  try{fetch(new URL("content/terms.json",document.currentScript&&document.currentScript.src||location.href),{cache:"no-cache"})
    .then(r=>r.ok?r.json():null).then(j=>{if(!j)return;T=j;if(on&&pop&&!pop.hidden)show(on)}).catch(()=>{})}catch(e){}
  // Other terms: GWTDef.add("key", () => html) and data-def="key" on the element.
  const DEFS={imp:impHtml,emb:embHtml,used:()=>TAGS.used,product:()=>TAGS.product,byproduct:()=>TAGS.byproduct};
  // Tags after stream names (Ed, 16 Dec 2026): '(used goods)', '(product)', '(by-product)'.
  // GWTDef.tag("(used goods)") gives the data-def key for a tag, or "" for any other bracket.
  const TAGS={
    used:"<b>Used goods</b><p>Goods traded mainly for reuse, such as part-worn tyres and second-hand clothing, which are not always waste. The customs code also covers goods that cannot be reused, and customs records do not show the proportion of each.</p>",
    product:"<b>Product</b><p>Wood pellets (HS 4401.31) are a manufactured fuel. The customs code does not describe them as waste, unlike sawdust and wood waste and scrap (HS 4401.41, 4401.49).</p>",
    byproduct:"<b>By-product</b><p>Granulated slag (HS 2618) is a by-product of iron and steel making, used mainly to make cement. The customs code does not describe it as waste, unlike slag, dross and scale (HS 2619).</p>"};
  const TAGKEY={"(used goods)":"used","(product)":"product","(by-product)":"byproduct"};
  // Embedded plastic (Ed, 11 Dec 2026: one term everywhere, defined in the same words as Methods#embedded-materials)
  function embHtml(t){
    const n=(t&&t.dataset&&t.dataset.noun)||"plastic";
    if(n==="plastic")return `<b>Embedded plastic</b><p>Plastic traded inside wastes of other materials, such as used clothing, e-waste, refuse-derived fuel and bales of paper. The quantity of embedded plastic was estimated by multiplying each waste's traded quantity by the percentage of plastic in that waste, for example 27.4% for electronic assemblies and boards (HS 8549.31, 8549.39).</p><p>Plastic scrap (HS 3915), used tyres (HS 4012.20) and rubber waste (HS 4004) are not embedded plastic, because they are traded under their own codes for plastic and rubber.</p><a href="${EMB}">Percentages and sources</a>`;
    const N=n[0].toUpperCase()+n.slice(1);
    return `<b>Embedded ${n}</b><p>${N} traded inside wastes recorded under other codes, such as ${n==="metal"?"metal in e-waste":n==="paper"?"paper in refuse-derived fuel":n==="textiles"?"textiles in refuse-derived fuel":n==="wood"?"wood in refuse-derived fuel":"plastic in used clothing or metal in e-waste"}. Its quantity was estimated by multiplying each waste's traded quantity by the percentage of ${n} in that waste.</p><a href="${EMB}">Percentages and sources</a>`;
  }
  const api={method:()=>"rel",wrap,html,add:(k,f)=>{DEFS[k]=f},tag:t=>TAGKEY[String(t||"").trim()]||""};
  function htmlFor(t){const k=t&&t.dataset?t.dataset.def:"res";if(k!=="res"&&DEFS[k]){try{return DEFS[k](t)}catch(e){}}return html()}
  const esc=v=>String(v==null?"":v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const paras=s=>window.GWTText&&GWTText.blocks?GWTText.blocks(s):String(s||"").split(/\n\s*\n/).filter(x=>x.trim()).map(x=>`<p>${esc(x.trim())}</p>`).join("");
  function html(){
    const t=T||{};
    let m="rel";try{m=api.method()||"rel"}catch(e){}
    const how=(t.resolved_methods||[]).find(x=>x.key===m);
    const text=how?String(t.resolved_chosen||"").replace(/\{method\}/g,how.name||"").replace(/\{how\}/g,how.how||""):t.resolved_default;
    return `<b>${esc(t.resolved_title||"Resolved")}</b>${paras(text)}<a href="${LINK}">${esc(t.resolved_link||"How reports are resolved")}</a>`;
  }
  // Imputed (Ed, 21 Dec 2026): the Imputed column of the Data Explorer's key, in content/terms.json (edited at /admin)
  function impHtml(){
    const t=T||{};
    return `<b>${esc(t.imputed_title||"Imputed")}</b>${paras(t.imputed_text||"")}<a href="${IMP}">${esc(t.imputed_link||"How data were imputed")}</a>`;
  }
  // 'resolved' and 'embedded plastic' in HTML text (not in tags or link text) become terms with the pop-out
  function wrap(s){
    let inA=false;
    return String(s==null?"":s).replace(/(<\/?a\b[^>]*>)|(<[^>]*>)|\b(resolved|embedded plastics?)\b/gi,(m,a,tag,w)=>{
      if(a){inA=a[1]!=="/";return a}
      if(tag||inA)return m;
      return `<span class="gdef" data-def="${/^r/i.test(w)?"res":"emb"}" tabindex="0">${w}</span>`;
    });
  }
  const css=`[data-def]{text-decoration:underline dotted;text-decoration-thickness:1px;text-underline-offset:3px;cursor:help}
.gdef{text-decoration-color:currentColor}
button[data-def],label[data-def],th[data-def]{cursor:pointer}
#gdef{position:fixed;z-index:1000;width:max-content;max-width:min(320px,calc(100vw - 24px));background:var(--panel,#fff);color:var(--ink,#1a1a1a);border:1px solid var(--border,var(--line,#ccc));border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.18);padding:10px 12px;font:400 14px/1.45 var(--body,system-ui,sans-serif);letter-spacing:0;text-transform:none;text-align:left;white-space:normal}
#gdef[hidden]{display:none}
#gdef b{display:block;font-weight:600;margin-bottom:4px}
#gdef p,#gdef ul{margin:0 0 8px}
#gdef ul{padding-left:18px}
#gdef li{margin:2px 0}
#gdef>:last-child{margin-bottom:0}
#gdef a{font-weight:600;color:var(--res,#6b4fb3)}`;
  {const st=document.createElement("style");st.textContent=css;document.head.appendChild(st)}
  let pop=null,on=null,timer=null,touch=false;
  function el(){
    if(pop)return pop;
    pop=document.createElement("div");pop.id="gdef";pop.setAttribute("role","tooltip");pop.hidden=true;document.body.appendChild(pop);
    pop.addEventListener("pointerenter",()=>clearTimeout(timer));
    pop.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")later()});
    pop.addEventListener("focusout",e=>{if(!pop.contains(e.relatedTarget)&&e.relatedTarget!==on)hide()});
    return pop;
  }
  function show(t){
    const p=el();clearTimeout(timer);
    if(on&&on!==t)on.removeAttribute("aria-describedby");
    on=t;p.innerHTML=htmlFor(t);p.hidden=false;t.setAttribute("aria-describedby","gdef");
    const r=t.getBoundingClientRect(),w=p.offsetWidth,h=p.offsetHeight,vw=document.documentElement.clientWidth;
    p.style.left=Math.max(12,Math.min(r.left,vw-w-12))+"px";
    p.style.top=(r.bottom+8+h>innerHeight-8&&r.top-8-h>8?r.top-8-h:r.bottom+8)+"px";
  }
  function hide(){clearTimeout(timer);if(pop)pop.hidden=true;if(on)on.removeAttribute("aria-describedby");on=null}
  function later(){clearTimeout(timer);timer=setTimeout(hide,250)}
  const def=t=>t&&t.closest?t.closest("[data-def]"):null;
  document.addEventListener("pointerdown",e=>{touch=e.pointerType!=="mouse"},true);
  document.addEventListener("pointerover",e=>{if(e.pointerType!=="mouse")return;const t=def(e.target);if(t){if(t!==on||pop.hidden)show(t);else clearTimeout(timer)}});
  document.addEventListener("pointerout",e=>{if(e.pointerType!=="mouse"||!on)return;const t=def(e.target);if(t&&!t.contains(e.relatedTarget)&&!(pop&&pop.contains(e.relatedTarget)))later()});
  document.addEventListener("focusin",e=>{if(touch)return;const t=def(e.target);if(t&&e.target===t)show(t)});
  document.addEventListener("focusout",e=>{if(on&&e.target===on&&!(pop&&pop.contains(e.relatedTarget)))later()});
  document.addEventListener("click",e=>{
    const t=def(e.target);
    if(t&&touch){if(t===on&&!pop.hidden&&!t.matches("button,label,input,select"))hide();else show(t);return}
    if(t&&t.classList.contains("gdef")){show(t);return}
    if(on&&!(pop&&pop.contains(e.target)))hide();
  });
  document.addEventListener("keydown",e=>{
    touch=false;
    if(e.key==="Escape"&&on&&!pop.hidden){const t=on;hide();if(document.activeElement!==t&&t.focus)t.focus({preventScroll:true})}
    else if((e.key==="Enter"||e.key===" ")&&e.target.classList&&e.target.classList.contains("gdef")){e.preventDefault();show(e.target)}
  });
  addEventListener("scroll",()=>{if(on&&!(pop&&pop.contains(document.activeElement)))hide()},true);
  addEventListener("resize",hide);
  return api;
})();
