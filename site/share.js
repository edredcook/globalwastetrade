// Save and share, the same on every page.
// A page sets GWTShare.page = {title(k), link(k), file(k, fmt)} where file resolves to [filename, data].
// Buttons: [data-share="k"] opens the share menu; [data-gsave="k"][data-fmt] saves through page.file.
// GWTShare.bar(k) builds the standard bar (Save chart PNG SVG CSV, Share) for pages without their own.
window.GWTShare=(function(){
  "use strict";
  const SITE="Global Waste Trade Data Hub";
  const enc=encodeURIComponent;
  const NETS=[
    ["LinkedIn",(u)=>`https://www.linkedin.com/sharing/share-offsite/?url=${enc(u)}`],
    ["X",(u,t)=>`https://x.com/intent/post?text=${enc(t)}&url=${enc(u)}`],
    ["Bluesky",(u,t)=>`https://bsky.app/intent/compose?text=${enc(t+" "+u)}`],
    ["Facebook",(u)=>`https://www.facebook.com/sharer/sharer.php?u=${enc(u)}`],
    ["Threads",(u,t)=>`https://www.threads.com/intent/post?text=${enc(t+" "+u)}`],
    ["Reddit",(u,t)=>`https://www.reddit.com/submit?url=${enc(u)}&title=${enc(t)}`],
    ["WhatsApp",(u,t)=>`https://wa.me/?text=${enc(t+" "+u)}`],
    ["Telegram",(u,t)=>`https://t.me/share/url?url=${enc(u)}&text=${enc(t)}`],
    ["Mastodon",null],
    ["Email",(u,t)=>`mailto:?subject=${enc(t)}&body=${enc(t+"\n\n"+u)}`]
  ];
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
  const api={page:null};

  // ---------- files ----------
  const TYPES={json:"application/json",csv:"text/csv",svg:"image/svg+xml",png:"image/png"};
  function download(name,data){
    const ext=name.split(".").pop(),blob=data instanceof Blob?data:new Blob([data],{type:(TYPES[ext]||"application/octet-stream")+";charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);note(`Saved ${name}`)}
  function svgToPNG(str,scale=2){return new Promise((res,rej)=>{const img=new Image();img.onload=()=>{const c=document.createElement("canvas");c.width=img.width*scale;c.height=img.height*scale;const x=c.getContext("2d");x.scale(scale,scale);x.drawImage(img,0,0);c.toBlob(b=>b?res(b):rej(new Error("png")),"image/png")};img.onerror=rej;img.src="data:image/svg+xml;charset=utf-8,"+enc(str)})}
  const cell=v=>{const t=v==null?"":String(v);return /[",\n]/.test(t)?`"${t.replace(/"/g,'""')}"`:t};
  const csv=(keys,rows,foot)=>[keys.map(cell).join(","),...rows.map(r=>keys.map(k=>cell(r[k])).join(",")),...(foot&&foot.length?["",...foot.map(cell)]:[])].join("\n");
  const slug=t=>String(t).toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,60).replace(/^-|-$/g,"");
  function wrap(t,n){const out=[];let line="";for(const w of String(t||"").split(" ")){if(line&&(line+" "+w).length>n){out.push(line);line=w}else line=line?line+" "+w:w}if(line)out.push(line);return out}

  // ---------- any block of the page as one SVG ----------
  // Boxes, borders, text and inner SVGs are redrawn from their on-screen layout, so the picture matches the page.
  function domSVG(el,o={}){
    const skip=o.skip||"button,input,select,.gwt-bar,.save";
    // controls named in o.collapse are taken out of the layout while the picture is made, so no gaps are left
    const hid=o.collapse?[...el.querySelectorAll(o.collapse)]:[],was=hid.map(e=>e.style.display);hid.forEach(e=>e.style.display="none");
    try{return draw()}finally{hid.forEach((e,i)=>e.style.display=was[i])}
    function draw(){
    const R=el.getBoundingClientRect(),W=Math.ceil(R.width),out=[],pics=[],txt=[],X=v=>(v-R.left).toFixed(1),Y=v=>(v-R.top).toFixed(1);
    const col=c=>{if(!c)return "none";const m=/^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)$/.exec(c);if(m)return `rgba(${Math.round(m[1]*255)},${Math.round(m[2]*255)},${Math.round(m[3]*255)},${m[4]??1})`;return c};
    const clear=c=>!c||c==="transparent"||/rgba\(.*,\s*0\)$/.test(c);
    const fam=f=>esc(f.replace(/"/g,"'"));
    const props=["fill","stroke","stroke-width","stroke-opacity","fill-opacity","opacity","font-size","font-weight","font-family","stroke-dasharray","text-anchor","dominant-baseline","paint-order","stroke-linejoin","stroke-linecap","display","visibility"];
    const walk=(node,clipR)=>{
      if(node.nodeType===3){const t=node.textContent;if(!t.trim())return;const pe=node.parentElement,cs=getComputedStyle(pe);if(cs.visibility==="hidden"||+cs.opacity===0)return;
        const up=cs.textTransform==="uppercase",fs=parseFloat(cs.fontSize),ls=parseFloat(cs.letterSpacing)||0,rg=document.createRange(),re=/[^\s-]+-?|-/g;let m,run=null,cut=false;
        const emit=r=>txt.push(`<text x="${X(r.x)}" y="${Y(r.top+r.h*.79)}" textLength="${(r.r-r.x).toFixed(1)}" lengthAdjust="spacingAndGlyphs" font-family="${fam(cs.fontFamily)}" font-size="${fs}" font-weight="${cs.fontWeight}"${cs.fontStyle==="italic"?' font-style="italic"':""}${ls?` letter-spacing="${ls}"`:""} fill="${col(cs.color)}">${esc(up?r.t.toUpperCase():r.t)}</text>`);
        while(!cut&&(m=re.exec(t))){rg.setStart(node,m.index);rg.setEnd(node,m.index+m[0].length);const r=rg.getClientRects()[0];if(!r||!r.width)continue;
          if(clipR!=null&&r.right>clipR+1){if(run){run.t+="…";run.r=Math.min(clipR,run.r+fs*.6)}else run={t:"…",x:r.left,r:r.left+fs*.6,top:r.top,h:r.height};cut=true;break}
          if(run&&Math.abs(r.top-run.top)<2){run.t+=(run.t.endsWith("-")||r.left-run.r<1?"":" ")+m[0];run.r=r.right}else{if(run)emit(run);run={t:m[0],x:r.left,r:r.right,top:r.top,h:r.height}}}
        if(run)emit(run);return}
      if(node.nodeType!==1)return;
      const cs=getComputedStyle(node);if(cs.display==="none"||cs.visibility==="hidden"||node.hidden||node.matches(skip))return;
      const r=node.getBoundingClientRect();if(!r.width&&!r.height)return;
      if(node.tagName.toLowerCase()==="svg"){const cl=node.cloneNode(true),src=node.querySelectorAll("*"),c=cl.querySelectorAll("*");
        src.forEach((e,i)=>{const s2=getComputedStyle(e);for(const p of props){const v=s2.getPropertyValue(p);if(v&&!(p==="display"&&v!=="none")&&!(p==="visibility"&&v!=="hidden"))c[i].setAttribute(p,p==="fill"||p==="stroke"?col(v):p==="font-family"?v.replace(/"/g,"'"):v)}c[i].removeAttribute("class");c[i].removeAttribute("style")});
        cl.setAttribute("x",X(r.left));cl.setAttribute("y",Y(r.top));cl.setAttribute("width",r.width);cl.setAttribute("height",r.height);
        if(!cl.getAttribute("viewBox"))cl.setAttribute("viewBox",`0 0 ${r.width} ${r.height}`);
        ["class","style","id","role","aria-label"].forEach(a=>cl.removeAttribute(a));cl.setAttribute("overflow","visible");
        pics.push(new XMLSerializer().serializeToString(cl).replace(/ xmlns="[^"]*"/,""));return}
      const bg=cs.backgroundColor,rad=parseFloat(cs.borderTopLeftRadius)||0,bw=parseFloat(cs.borderTopWidth)||0,bc=cs.borderTopColor,bs=cs.borderTopStyle;
      const sameB=["Right","Bottom","Left"].every(k=>parseFloat(cs["border"+k+"Width"])===bw&&cs["border"+k+"Style"]===bs);
      const rx=Math.min(rad,r.height/2,r.width/2);
      if(!clear(bg)||(sameB&&bw&&bs!=="none")){const h=sameB&&bw&&bs!=="none"?bw/2:0;
        out.push(`<rect x="${X(r.left+h)}" y="${Y(r.top+h)}" width="${Math.max(0,r.width-2*h).toFixed(1)}" height="${Math.max(0,r.height-2*h).toFixed(1)}" rx="${rx}" fill="${clear(bg)?"none":col(bg)}"${cs.opacity!=="1"?` opacity="${cs.opacity}"`:""}${h?` stroke="${col(bc)}" stroke-width="${bw}"${bs==="dashed"?' stroke-dasharray="4 3"':""}`:""}/>`)}
      else if(!sameB)for(const [k,x1,y1,x2,y2] of [["Top",r.left,r.top,r.right,r.top],["Bottom",r.left,r.bottom,r.right,r.bottom],["Left",r.left,r.top,r.left,r.bottom],["Right",r.right,r.top,r.right,r.bottom]]){const w=parseFloat(cs["border"+k+"Width"]);if(w&&cs["border"+k+"Style"]!=="none")out.push(`<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" stroke="${col(cs["border"+k+"Color"])}" stroke-width="${w}"/>`)}
      const clip=cs.overflow==="hidden"||cs.textOverflow==="ellipsis"?r.right-(parseFloat(cs.paddingRight)||0):clipR;
      for(const ch of node.childNodes)walk(ch,clip)};
    walk(el,null);
    // bottom: the caption (what is counted, source, licence), the site's name and address
    const cs=getComputedStyle(el),bg=clear(cs.backgroundColor)?(o.bg||"#ffffff"):col(cs.backgroundColor),mut=col(cs.getPropertyValue(o.mutedVar||"--muted").trim()||"#5a6b74");
    const ink=col(cs.getPropertyValue(o.inkVar||"--ink").trim()||"#13212a"),tl=o.title?wrap(o.title,Math.max(30,Math.floor((W-32)/11))):[],top=tl.length?16+tl.length*26:0;
    const H=Math.ceil(R.height),cap=wrap(o.note||"",Math.max(60,Math.floor((W-32)/6.2))),bot=cap.length?14+cap.length*15:0,TH=top+H+bot;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${TH}" viewBox="0 0 ${W} ${TH}"><rect width="${W}" height="${TH}" fill="${bg}"/>${tl.map((l,i)=>`<text x="16" y="${30+i*26}" font-family="Archivo, Arial Narrow, Arial, sans-serif" font-size="21" font-weight="800" fill="${ink}">${esc(l)}</text>`).join("")}<g transform="translate(0,${top})">${out.join("")}${pics.join("")}${txt.join("")}</g>${cap.map((l,i)=>`<text x="16" y="${top+H+12+i*15}" font-family="IBM Plex Sans, Arial, sans-serif" font-size="11" fill="${mut}">${esc(l)}</text>`).join("")}</svg>`}}

  // ---------- the standard bar ----------
  const ICON='<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="3.5" r="2"/><circle cx="4" cy="8" r="2"/><circle cx="12" cy="12.5" r="2"/><path d="M5.8 7l4.4-2.5M5.8 9l4.4 2.5"/></svg>';
  function shareButton(k){return `<button type="button" class="gwt-sharebtn" data-share="${esc(k)}" aria-haspopup="dialog">${ICON}<span>Share</span></button>`}
  function bar(k,o={}){const d=document.createElement("div");d.className="gwt-bar";
    const f=o.formats||["png","svg","csv"];
    d.innerHTML=`<span class="save"><span class="lab">${esc(o.label||"Save chart")}</span>${f.map(x=>`<button type="button" data-gsave="${esc(k)}" data-fmt="${x}">${x.toUpperCase()}</button>`).join("")}</span>${shareButton(k)}`;
    return d}
  // existing save bars on the Explorer and Trends get the Share button next to them
  function upgrade(root=document){root.querySelectorAll("[data-share]:not(.gwt-sharebtn)").forEach(b=>{b.classList.add("gwt-sharebtn");b.setAttribute("aria-haspopup","dialog");if(!b.querySelector("svg"))b.innerHTML=ICON+`<span>${esc(b.textContent.trim()||"Share")}</span>`})}

  // ---------- the share menu ----------
  let menu=null,opener=null,pngP=null,cur=null;
  function note(msg){let t=document.getElementById("gwt-note");if(!t){t=document.createElement("div");t.id="gwt-note";t.className="gwt-note";t.setAttribute("role","status");document.body.appendChild(t)}
    t.textContent=msg;t.hidden=false;clearTimeout(note.t);note.t=setTimeout(()=>t.hidden=true,3000)}
  function close(){if(!menu||menu.hidden)return;menu.hidden=true;if(opener){opener.setAttribute("aria-expanded","false");opener.focus({preventScroll:true})}opener=null;pngP=null;cur=null}
  function place(btn){
    const r=btn.getBoundingClientRect(),vw=innerWidth,vh=innerHeight;
    if(vw<560){menu.classList.add("sheet");menu.style.left=menu.style.top="";return}
    menu.classList.remove("sheet");const mw=menu.offsetWidth,mh=menu.offsetHeight;
    let x=Math.min(Math.max(8,r.right-mw),vw-mw-8),y=r.bottom+6;if(y+mh>vh-8)y=Math.max(8,r.top-mh-6);
    menu.style.left=x+"px";menu.style.top=y+"px"}
  function build(){
    menu=document.createElement("div");menu.className="gwt-share";menu.hidden=true;menu.setAttribute("role","dialog");menu.setAttribute("aria-label","Share");
    menu.innerHTML=`<div class="gs-hd"><b>Share</b><button type="button" class="gs-x" aria-label="Close">×</button></div>
      <div class="gs-link"><input type="text" readonly aria-label="Link to this view"><button type="button" class="gs-copy">Copy link</button></div>
      <div class="gs-nets">${NETS.map(([n,f])=>f?`<a class="gs-net" data-net="${n}" target="_blank" rel="noopener noreferrer">${n}</a>`:`<button type="button" class="gs-net" data-net="${n}" aria-expanded="false">${n}</button>`).join("")}</div>
      <form class="gs-masto" hidden><label><span>Mastodon server</span><input type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="mastodon.social"></label><button type="submit">Post</button></form>
      <button type="button" class="gs-more" hidden>More apps</button>`;
    document.body.appendChild(menu);
    menu.querySelector(".gs-x").onclick=close;
    const inp=menu.querySelector(".gs-link input");inp.addEventListener("focus",()=>inp.select());
    menu.querySelector(".gs-copy").onclick=async e=>{const b=e.currentTarget,u=inp.value;let ok=false;
      try{await navigator.clipboard.writeText(u);ok=true}catch(err){inp.focus();inp.select();try{ok=document.execCommand("copy")}catch(e2){}}
      b.textContent=ok?"Copied":"Press Ctrl+C";clearTimeout(b.t);b.t=setTimeout(()=>b.textContent="Copy link",2200)};
    const mf=menu.querySelector(".gs-masto"),mb=menu.querySelector('[data-net="Mastodon"]');
    mb.onclick=()=>{const o=mf.hidden;mf.hidden=!o;mb.setAttribute("aria-expanded",String(o));if(o){const i=mf.querySelector("input");i.value=store.get("gwt-masto")||"";i.focus()}place(opener)};
    mf.onsubmit=e=>{e.preventDefault();let s=mf.querySelector("input").value.trim().replace(/^https?:\/\//,"").replace(/\/.*$/,"").replace(/^@?[^@]*@/,"");
      if(!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(s)){mf.querySelector("input").focus();return}
      store.set("gwt-masto",s);window.open(`https://${s}/share?text=${enc(cur.text+" "+cur.url)}`,"_blank","noopener")};
    menu.querySelector(".gs-more").onclick=async()=>{const d={title:cur.title,text:cur.text,url:cur.url};
      try{const f=cur.file;if(f&&navigator.canShare&&navigator.canShare({files:[f]}))d.files=[f];await navigator.share(d)}
      catch(err){if(err&&err.name==="AbortError")return;try{await navigator.share({title:cur.title,text:cur.text,url:cur.url})}catch(e2){}}};
    menu.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();close()}
      if(e.key==="Tab"){const f=[...menu.querySelectorAll("a,button,input")].filter(x=>!x.closest("[hidden]")&&x.offsetParent);const a=f[0],z=f[f.length-1];
        if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}});
    document.addEventListener("pointerdown",e=>{if(menu&&!menu.hidden&&!menu.contains(e.target)&&!e.target.closest("[data-share]"))close()},true);
    addEventListener("resize",()=>{if(menu&&!menu.hidden&&opener)place(opener)});
    addEventListener("scroll",()=>{if(menu&&!menu.hidden&&opener&&!menu.classList.contains("sheet"))place(opener)},{passive:true})}
  function open(btn,k){
    if(!menu)build();
    if(opener===btn&&!menu.hidden){close();return}
    if(opener)opener.setAttribute("aria-expanded","false");
    const P=api.page||{};let title="",url=location.href;
    try{title=(P.title&&P.title(k,btn))||""}catch(e){}
    try{url=(P.link&&P.link(k,btn))||location.href}catch(e){}
    title=(title||document.title).replace(/\s+/g," ").trim();
    const text=/Global Waste Trade/i.test(title)?title:`${title} | ${SITE}`;
    cur={k,title,text,url,file:null};
    menu.querySelector(".gs-link input").value=url;
    menu.querySelectorAll("a.gs-net").forEach(a=>{const f=NETS.find(n=>n[0]===a.dataset.net)[1];a.href=f(url,text)});
    menu.querySelector(".gs-masto").hidden=true;menu.querySelector('[data-net="Mastodon"]').setAttribute("aria-expanded","false");
    const more=menu.querySelector(".gs-more");more.hidden=!navigator.share;
    // the picture is made now, so the phone's share sheet can open straight from the tap
    if(navigator.share&&P.file){const c=cur;pngP=Promise.resolve().then(()=>P.file(k,"png")).then(([n,d])=>{if(cur===c&&d instanceof Blob)c.file=new File([d],n,{type:"image/png"})}).catch(()=>{})}
    opener=btn;btn.setAttribute("aria-expanded","true");menu.hidden=false;place(btn);
    menu.querySelector(".gs-copy").focus({preventScroll:true})}

  document.addEventListener("click",async e=>{
    const s=e.target.closest("[data-share]");if(s){e.preventDefault();open(s,s.dataset.share);return}
    const b=e.target.closest("[data-gsave]");if(!b)return;const P=api.page;if(!P||!P.file)return;
    try{const [n,d]=await P.file(b.dataset.gsave,b.dataset.fmt);download(n,d)}catch(err){console.error(err);note("Couldn't build that file. Try another format.")}});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")close()});

  // a shared link with #id scrolls to that chart's card once the page has drawn
  function arrive(){const h=location.hash.slice(1);if(!h)return;const t=document.getElementById(h);if(!t)return;const c=t.closest(".card,.ty-card,section,.p-sec")||t;requestAnimationFrame(()=>c.scrollIntoView({block:"start"}))}

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>upgrade());else upgrade();
  return Object.assign(api,{download,svgToPNG,domSVG,csv,slug,wrap,bar,shareButton,upgrade,arrive,note,open});
})();
