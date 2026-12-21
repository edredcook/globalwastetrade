// Save and share, the same on every page.
// A page sets GWTShare.page = {title(k), link(k), file(k, fmt)} where file resolves to [filename, data].
// Buttons: [data-share="k"] opens the share menu; [data-gsave="k"][data-fmt] saves through page.file.
// GWTShare.bar(k) builds the standard bar (Save chart PNG SVG CSV Excel, Share) for pages without their own.
// Data files (CSV, Excel, JSON) are built by GWTDown (download.js).
window.GWTShare=(function(){
  "use strict";
  const SITE="Global Waste Trade Data Observatory";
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
  // Each network's own mark, from Simple Icons (CC0; LinkedIn from v9, before it was withdrawn there), drawn unaltered in its brand colour.
  // X and Threads are black marks, so they take the page's ink colour to stay visible in dark mode.
  const ICONS={
    "LinkedIn":["#0A66C2","M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"],
    "X":["var(--ink,#000)","M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"],
    "Bluesky":["#1185FE","M5.202 2.857C7.954 4.922 10.913 9.11 12 11.358c1.087-2.247 4.046-6.436 6.798-8.501C20.783 1.366 24 .213 24 3.883c0 .732-.42 6.156-.667 7.037-.856 3.061-3.978 3.842-6.755 3.37 4.854.826 6.089 3.562 3.422 6.299-5.065 5.196-7.28-1.304-7.847-2.97-.104-.305-.152-.448-.153-.327 0-.121-.05.022-.153.327-.568 1.666-2.782 8.166-7.847 2.97-2.667-2.737-1.432-5.473 3.422-6.3-2.777.473-5.899-.308-6.755-3.369C.42 10.04 0 4.615 0 3.883c0-3.67 3.217-2.517 5.202-1.026"],
    "Facebook":["#0866FF","M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"],
    "Threads":["var(--ink,#000)","M18.263 11.097c-.03-3.486-1.92-5.586-5.111-5.586-2.13 0-3.922.963-4.863 2.499l2.062 1.438c.535-.843 1.272-1.543 2.628-1.543 1.528 0 2.318.85 2.544 2.431a15 15 0 0 0-2.236-.173c-4.125 0-6.068 1.867-6.068 4.336s1.943 3.99 4.804 3.99c3.139 0 5.013-2.115 5.781-4.735.798.361 1.348 1.204 1.348 2.47 0 3.387-3.907 5.232-7.22 5.232-4.885 0-8.077-3.207-8.077-8.424 0-6.392 4.223-10.487 9.9-10.487 3.808 0 5.69 1.671 6.97 3.914l2.108-1.475C21.44 2.078 18.331 0 13.663 0 6.227 0 1.168 5.277 1.168 12.934c0 7 4.953 11.066 10.856 11.066 4.878 0 9.809-2.846 9.809-7.716 0-2.545-1.46-4.231-3.569-5.187m-6.33 4.855c-1.077 0-2.026-.512-2.026-1.453 0-1.483 1.822-1.934 3.606-1.934.678 0 1.34.045 1.927.173-.422 1.927-1.671 3.215-3.508 3.214Z"],
    "Reddit":["#FF4500","M12 0C5.373 0 0 5.373 0 12c0 3.314 1.343 6.314 3.515 8.485l-2.286 2.286C.775 23.225 1.097 24 1.738 24H12c6.627 0 12-5.373 12-12S18.627 0 12 0Zm4.388 3.199c1.104 0 1.999.895 1.999 1.999 0 1.105-.895 2-1.999 2-.946 0-1.739-.657-1.947-1.539v.002c-1.147.162-2.032 1.15-2.032 2.341v.007c1.776.067 3.4.567 4.686 1.363.473-.363 1.064-.58 1.707-.58 1.547 0 2.802 1.254 2.802 2.802 0 1.117-.655 2.081-1.601 2.531-.088 3.256-3.637 5.876-7.997 5.876-4.361 0-7.905-2.617-7.998-5.87-.954-.447-1.614-1.415-1.614-2.538 0-1.548 1.255-2.802 2.803-2.802.645 0 1.239.218 1.712.585 1.275-.79 2.881-1.291 4.64-1.365v-.01c0-1.663 1.263-3.034 2.88-3.207.188-.911.993-1.595 1.959-1.595Zm-8.085 8.376c-.784 0-1.459.78-1.506 1.797-.047 1.016.64 1.429 1.426 1.429.786 0 1.371-.369 1.418-1.385.047-1.017-.553-1.841-1.338-1.841Zm7.406 0c-.786 0-1.385.824-1.338 1.841.047 1.017.634 1.385 1.418 1.385.785 0 1.473-.413 1.426-1.429-.046-1.017-.721-1.797-1.506-1.797Zm-3.703 4.013c-.974 0-1.907.048-2.77.135-.147.015-.241.168-.183.305.483 1.154 1.622 1.964 2.953 1.964 1.33 0 2.47-.81 2.953-1.964.057-.137-.037-.29-.184-.305-.863-.087-1.795-.135-2.769-.135Z"],
    "WhatsApp":["#25D366","M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"],
    "Telegram":["#26A5E4","M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"],
    "Mastodon":["#6364FF","M23.268 5.313c-.35-2.578-2.617-4.61-5.304-5.004C17.51.242 15.792 0 11.813 0h-.03c-3.98 0-4.835.242-5.288.309C3.882.692 1.496 2.518.917 5.127.64 6.412.61 7.837.661 9.143c.074 1.874.088 3.745.26 5.611.118 1.24.325 2.47.62 3.68.55 2.237 2.777 4.098 4.96 4.857 2.336.792 4.849.923 7.256.38.265-.061.527-.132.786-.213.585-.184 1.27-.39 1.774-.753a.057.057 0 0 0 .023-.043v-1.809a.052.052 0 0 0-.02-.041.053.053 0 0 0-.046-.01 20.282 20.282 0 0 1-4.709.545c-2.73 0-3.463-1.284-3.674-1.818a5.593 5.593 0 0 1-.319-1.433.053.053 0 0 1 .066-.054c1.517.363 3.072.546 4.632.546.376 0 .75 0 1.125-.01 1.57-.044 3.224-.124 4.768-.422.038-.008.077-.015.11-.024 2.435-.464 4.753-1.92 4.989-5.604.008-.145.03-1.52.03-1.67.002-.512.167-3.63-.024-5.545zm-3.748 9.195h-2.561V8.29c0-1.309-.55-1.976-1.67-1.976-1.23 0-1.846.79-1.846 2.35v3.403h-2.546V8.663c0-1.56-.617-2.35-1.848-2.35-1.112 0-1.668.668-1.67 1.977v6.218H4.822V8.102c0-1.31.337-2.35 1.011-3.12.696-.77 1.608-1.164 2.74-1.164 1.311 0 2.302.5 2.962 1.498l.638 1.06.638-1.06c.66-.999 1.65-1.498 2.96-1.498 1.13 0 2.043.395 2.74 1.164.675.77 1.012 1.81 1.012 3.12z"],
    "Email":["var(--muted,#5a6b74)","M2 5.5A1.5 1.5 0 0 1 3.5 4h17A1.5 1.5 0 0 1 22 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 18.5v-13Zm2 .9V18h16V6.4l-7.4 5.9a1 1 0 0 1-1.2 0L4 6.4ZM5.9 6l6.1 4.8L18.1 6H5.9Z"]
  };
  const LINK_ICON='<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13.5a4.5 4.5 0 0 0 6.4.4l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.7 1.7"/><path d="M14 10.5a4.5 4.5 0 0 0-6.4-.4l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7"/></svg>';
  const netIcon=n=>{const i=ICONS[n];return i?`<svg class="gs-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style="fill:${i[0]}"><path d="${i[1]}"/></svg>`:""};
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
  const api={page:null};

  // ---------- share cards ----------
  // Social sites read a link's preview from the page's tags and never run its scripts, so each chart has a small page
  // under /s/ with its own title and picture (pipeline/social_cards.js writes both) that forwards people to the chart.
  const CARDS={
    "overview.html":{"h-mb":"waste-traded-by-material","h-paper":"paper-imports-china-india","h-steel":"steel-scrap-imports-turkey-india","h-pl":"home-plastic-by-destination"},
    "plastics.html":{"p-mat":"plastic-traded-by-material","p-dest":"plastic-traded-by-destination","p-hic":"high-income-plastic-exports","p-recv":"largest-plastic-receivers","p-cards":"largest-plastic-receivers-by-material"},
    "tyres.html":{"ty-box":"tyres-shipped-to-india-map","t-share":"india-share-of-tyre-trade","t-from":"india-tyre-suppliers"},
    "explorer.html":{"T":"trends-total","E":"trends-receivers","F":"trends-senders","G":"trends-compare-years","W":"trends-who-reported"},
    "validation.html":{"world":"validation-world-trade"}
  };
  const pageName=()=>location.pathname.split("/").pop()||"index.html";
  // the chart's link, sent through its card page; the card page passes the query on and adds the chart's anchor
  function viaCard(url,k){const c=(CARDS[pageName()]||{})[k];if(!c)return url;
    try{const u=new URL(url,location.href);return `${u.origin}/s/${c}.html${u.search}`}catch(e){return url}}
  api.cards=CARDS;

  // ---------- files ----------
  const TYPES={json:"application/json",csv:"text/csv",svg:"image/svg+xml",png:"image/png",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"};
  function download(name,data){
    const ext=name.split(".").pop(),blob=data instanceof Blob?data:new Blob([data],{type:(TYPES[ext]||"application/octet-stream")+";charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);note(`Saved ${name}`)}
  function svgToPNG(str,scale=2){return new Promise((res,rej)=>{const img=new Image();img.onload=()=>{const c=document.createElement("canvas");c.width=img.width*scale;c.height=img.height*scale;const x=c.getContext("2d");x.scale(scale,scale);x.drawImage(img,0,0);c.toBlob(b=>b?res(pngMeta(b)):rej(new Error("png")),"image/png")};img.onerror=rej;img.src="data:image/svg+xml;charset=utf-8,"+enc(str)})}
  const cell=v=>{const t=v==null?"":String(v);return /[",\n]/.test(t)?`"${t.replace(/"/g,'""')}"`:t};
  const csv=(keys,rows,foot)=>[keys.map(cell).join(","),...rows.map(r=>keys.map(k=>cell(r[k])).join(",")),...(foot&&foot.length?["",...foot.map(cell)]:[])].join("\n");
  const slug=t=>String(t).toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,60).replace(/^-|-$/g,"");
  function wrap(t,n){const out=[];let line="";for(const w of String(t||"").split(" ")){if(line&&(line+" "+w).length>n){out.push(line);line=w}else line=line?line+" "+w:w}if(line)out.push(line);return out}

  // ---------- credit on maps and charts: 'globalwastetrade.org · CC BY 4.0' ----------
  // On screen and in saved pictures: inside the map's bottom-left corner, in a line under each chart on the right.
  // The Watermark switch in every save bar turns it off for this visit, after a card that shows the citation.
  // Saved files carry the citation in their own details either way (PNG text fields, SVG metadata).
  const CITE="Cook, E. (2026) Global Waste Trade Data Observatory. Available at: https://globalwastetrade.org. Licence: CC BY 4.0";
  const CREDIT="globalwastetrade.org \u00b7 CC BY 4.0",CW=CREDIT.length*5.55;
  let WM=true;
  const LOGO=(x,y,s)=>`<g transform="translate(${x},${y}) scale(${s})"><rect x="1.5" y="1.5" width="25" height="15" rx="2" fill="none" stroke="#ff7a3d" stroke-width="3"/><path d="M9.5 4.5v9M18.5 4.5v9" stroke="#ff7a3d" stroke-width="2.2"/></g>`;
  // the credit as SVG: its box is 18 high, its top at y, its left (side "left") or right edge at x; back = a box behind it
  function creditSVG(x,y,o={}){if(!WM)return "";const w=CW+22+(o.back?10:0),x0=o.side==="left"?x:x-w,p=o.back?5:0;
    return `<g class="gwt-credit">${o.back?`<rect x="${x0}" y="${y}" width="${w}" height="18" rx="4" fill="${o.back}" fill-opacity=".78"/>`:""}${LOGO(x0+p,y+4.6,.4)}<text x="${x0+p+17}" y="${y+12.6}" font-family="IBM Plex Sans, Arial, sans-serif" font-size="10.5" fill="${o.ink||"#5a6b74"}" textLength="${CW.toFixed(1)}" lengthAdjust="spacingAndGlyphs">${esc(CREDIT)}</text></g>`}
  // the citation in an SVG file's own details
  const svgMeta=str=>str.replace(/^(<svg\b[^>]*>)/,`$1<metadata>${esc(CITE)} (https://creativecommons.org/licenses/by/4.0/)</metadata>`);
  // and in a PNG's: text fields after the header
  const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
  const crc=b=>{let c=0xffffffff;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return (c^0xffffffff)>>>0};
  const PNGTXT=[["Author","Cook, E."],["Source","https://globalwastetrade.org"],["Copyright","CC BY 4.0, https://creativecommons.org/licenses/by/4.0/"],["Description",CITE]];
  function chunk(k,v){const d=new TextEncoder().encode(k+"\0"+v),o=new Uint8Array(12+d.length),dv=new DataView(o.buffer);
    dv.setUint32(0,d.length);o.set([116,69,88,116],4);o.set(d,8);dv.setUint32(8+d.length,crc(o.subarray(4,8+d.length)));return o}
  async function pngMeta(blob){try{const b=new Uint8Array(await blob.arrayBuffer());if(b[12]!==73||b[13]!==72)return blob;// IHDR first, as always
    return new Blob([b.subarray(0,33),...PNGTXT.map(([k,v])=>chunk(k,v)),b.subarray(33)],{type:"image/png"})}catch(e){return blob}}

  // on screen: maps get the credit in a corner, charts a line under them; a chart drawn again gets a new one
  const TARGETS=[["#map","map"],["#chart",".chartbox"],["#tsview .chart > svg","parent"],["svg.chart[id]:not([id^=pc])","self"],["#worldchart > svg","parent"]];
  function creditHTML(){return `<svg viewBox="0 0 28 18" width="12" height="8" aria-hidden="true"><rect x="1.5" y="1.5" width="25" height="15" rx="2" fill="none" stroke="#ff7a3d" stroke-width="3"/><path d="M9.5 4.5v9M18.5 4.5v9" stroke="#ff7a3d" stroke-width="2.2"/></svg><span>${esc(CREDIT)}</span>`}
  function credits(){
    document.querySelectorAll(".gwt-credit[data-for]").forEach(c=>{if(!c._for||!c._for.isConnected)c.remove()});
    for(const [sel,how] of TARGETS)document.querySelectorAll(sel).forEach(svg=>{
      const a=how==="self"||how==="map"?svg:how==="parent"?svg.parentElement:svg.closest(how)||svg;if(a._credit&&a._credit.isConnected)return;
      const c=document.createElement("div");c.className="gwt-credit";c.dataset.for=how;c.setAttribute("aria-hidden","true");c.innerHTML=creditHTML();c._for=a;a._credit=c;
      if(how==="map"){c.classList.add("onmap");const p=svg.parentElement;if(getComputedStyle(p).position==="static")p.style.position="relative";p.appendChild(c)}
      else a.insertAdjacentElement("afterend",c)})}
  let cq=0;const creditsSoon=()=>{if(!cq)cq=requestAnimationFrame(()=>{cq=0;credits();wmAdd()})};

  // the Watermark switch, in every save bar that saves pictures
  const BOX_ON='<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3 3 7-7"/></svg>';
  const BOX_OFF='<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2.5" y="2.5" width="11" height="11" rx="2"/></svg>';
  function wmPaint(b){b.setAttribute("aria-pressed",String(WM));b.innerHTML=(WM?BOX_ON:BOX_OFF)+"<span>Watermark</span>"}
  function wmAdd(){document.querySelectorAll(".save").forEach(sv=>{if(!sv.querySelector('[data-fmt="png"]'))return;let b=sv.querySelector(".gwt-wm");
    if(!b){b=document.createElement("button");b.type="button";b.className="gwt-wm";b.title="Credit on saved pictures";wmPaint(b)}
    const at=sv.querySelector("select.savebg")||sv.querySelector("[data-fmt]");if(at&&b.nextElementSibling!==at)sv.insertBefore(b,at)})}
  function wmSet(v){WM=v;document.documentElement.classList.toggle("gwt-nowm",!v);document.querySelectorAll(".gwt-wm").forEach(wmPaint)}
  let card=null,cardFor=null;
  function cardClose(){if(!card||card.hidden)return;card.hidden=true;if(cardFor){cardFor.setAttribute("aria-expanded","false");cardFor.focus({preventScroll:true})}cardFor=null}
  function cardOpen(btn){
    if(!card){card=document.createElement("div");card.className="gwt-wmcard";card.hidden=true;card.setAttribute("role","dialog");card.setAttribute("aria-label","Saving without the watermark");
      card.innerHTML=`<b>Saving without the watermark</b><p>Credit needed wherever it is used (CC BY 4.0):</p><div class="gw-cite">${esc(CITE)}</div>
        <div class="gw-btns"><button type="button" class="gw-copy">Copy citation</button><button type="button" class="gw-off">Turn off</button><button type="button" class="gw-keep">Keep it</button></div>`;
      document.body.appendChild(card);
      card.querySelector(".gw-copy").onclick=async e=>{const l=e.currentTarget;let ok=false;try{await navigator.clipboard.writeText(CITE);ok=true}catch(err){}
        if(!ok){const r=document.createRange();r.selectNodeContents(card.querySelector(".gw-cite"));const s=getSelection();s.removeAllRanges();s.addRange(r);try{ok=document.execCommand("copy")}catch(e2){}}
        l.textContent=ok?"Copied":"Press Ctrl+C";clearTimeout(l.t);l.t=setTimeout(()=>l.textContent="Copy citation",2200)};
      card.querySelector(".gw-off").onclick=()=>{wmSet(false);cardClose()};
      card.querySelector(".gw-keep").onclick=cardClose;
      card.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();cardClose()}});
      document.addEventListener("pointerdown",e=>{if(card&&!card.hidden&&!card.contains(e.target)&&!e.target.closest(".gwt-wm"))cardClose()},true);
      addEventListener("resize",()=>{if(card&&!card.hidden&&cardFor)cardPlace(cardFor)});
      addEventListener("scroll",()=>{if(card&&!card.hidden&&cardFor&&!card.classList.contains("sheet"))cardPlace(cardFor)},{passive:true})}
    cardFor=btn;btn.setAttribute("aria-expanded","true");card.hidden=false;cardPlace(btn);card.querySelector(".gw-keep").focus({preventScroll:true})}
  function cardPlace(btn){const r=btn.getBoundingClientRect(),vw=innerWidth,vh=innerHeight;
    if(vw<560){card.classList.add("sheet");card.style.left=card.style.top="";return}
    card.classList.remove("sheet");const w=card.offsetWidth,h=card.offsetHeight;
    let x=Math.min(Math.max(8,r.left+r.width/2-w/2),vw-w-8),y=r.top-h-8;if(y<8)y=Math.min(vh-h-8,r.bottom+8);
    card.style.left=x+"px";card.style.top=y+"px"}
  document.addEventListener("click",e=>{const b=e.target.closest(".gwt-wm");if(!b)return;e.preventDefault();
    if(WM){if(cardFor===b&&card&&!card.hidden)cardClose();else cardOpen(b)}else wmSet(true)});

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
    const props=["fill","stroke","stroke-width","stroke-opacity","fill-opacity","opacity","font-size","font-weight","font-family","stroke-dasharray","text-anchor","dominant-baseline","paint-order","stroke-linejoin","stroke-linecap","display","visibility","shape-rendering"];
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
    const H0=Math.ceil(R.height),cr=WM&&![...el.querySelectorAll(".gwt-credit")].some(c=>c.getClientRects().length)?22:0,H=H0+cr,cap=wrap(o.note||"",Math.max(60,Math.floor((W-32)/6.2))),bot=cap.length?14+cap.length*15:0,TH=top+H+bot;
    return svgMeta(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${TH}" viewBox="0 0 ${W} ${TH}"><rect width="${W}" height="${TH}" fill="${bg}"/>${tl.map((l,i)=>`<text x="16" y="${30+i*26}" font-family="Archivo, Arial Narrow, Arial, sans-serif" font-size="21" font-weight="800" fill="${ink}">${esc(l)}</text>`).join("")}<g transform="translate(0,${top})">${out.join("")}${pics.join("")}${txt.join("")}</g>${cr?creditSVG(W-12,top+H0+2,{ink:mut}):""}${cap.map((l,i)=>`<text x="16" y="${top+H+12+i*15}" font-family="IBM Plex Sans, Arial, sans-serif" font-size="11" fill="${mut}">${esc(l)}</text>`).join("")}</svg>`)}}

  // ---------- the standard bar ----------
  const ICON='<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="3.5" r="2"/><circle cx="4" cy="8" r="2"/><circle cx="12" cy="12.5" r="2"/><path d="M5.8 7l4.4-2.5M5.8 9l4.4 2.5"/></svg>';
  function shareButton(k){return `<button type="button" class="gwt-sharebtn" data-share="${esc(k)}" aria-haspopup="dialog">${ICON}<span>Share</span></button>`}
  function bar(k,o={}){const d=document.createElement("div");d.className="gwt-bar";
    const f=o.formats||["png","svg","csv","xlsx"];
    d.innerHTML=`<span class="save"><span class="lab">${esc(o.label||"Save chart")}</span>${f.map(x=>`<button type="button" data-gsave="${esc(k)}" data-fmt="${x}">${x==="xlsx"?"Excel":x.toUpperCase()}</button>`).join("")}</span>${shareButton(k)}`;
    return d}
  // existing save bars on the Explorer and Trends get the Share button next to them
  function upgrade(root=document){root.querySelectorAll("[data-share]:not(.gwt-sharebtn):not(.gps-net):not(.gps-more)").forEach(b=>{b.classList.add("gwt-sharebtn");b.setAttribute("aria-haspopup","dialog");if(!b.querySelector("svg"))b.innerHTML=ICON+`<span>${esc(b.textContent.trim()||"Share")}</span>`})}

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
      <div class="gs-link"><input type="text" readonly aria-label="Link to this view"><button type="button" class="gs-copy">${LINK_ICON}<span>Copy link</span></button></div>
      <div class="gs-nets">${NETS.map(([n,f])=>f?`<a class="gs-net" data-net="${n}" target="_blank" rel="noopener noreferrer">${netIcon(n)}<span>${n}</span></a>`:`<button type="button" class="gs-net" data-net="${n}" aria-expanded="false">${netIcon(n)}<span>${n}</span></button>`).join("")}</div>
      <form class="gs-masto" hidden><label><span>Mastodon server</span><input type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="mastodon.social"></label><button type="submit">Post</button></form>
      <button type="button" class="gs-more" hidden>${ICON}<span>More apps</span></button>`;
    document.body.appendChild(menu);
    menu.querySelector(".gs-x").onclick=close;
    const inp=menu.querySelector(".gs-link input");inp.addEventListener("focus",()=>inp.select());
    menu.querySelector(".gs-copy").onclick=async e=>{const b=e.currentTarget,u=inp.value;let ok=false;
      try{await navigator.clipboard.writeText(u);ok=true}catch(err){inp.focus();inp.select();try{ok=document.execCommand("copy")}catch(e2){}}
      const l=b.querySelector("span");l.textContent=ok?"Copied":"Press Ctrl+C";clearTimeout(b.t);b.t=setTimeout(()=>l.textContent="Copy link",2200)};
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
    const P=k==="page"?{}:(api.page||{});let title="",url=pageURL();
    try{title=(P.title&&P.title(k,btn))||""}catch(e){}
    try{url=(P.link&&P.link(k,btn))||url}catch(e){}
    try{if(k!=="page"&&!(P.plain&&P.plain(k)))url=viaCard(url,k)}catch(e){}
    title=(title||document.title).replace(/\s+/g," ").trim();
    const text=shareText(title);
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
    const s=e.target.closest("[data-share]");if(s){e.preventDefault();open(s,s.dataset.share);if(s.dataset.net==="Mastodon"&&menu&&!menu.hidden)menu.querySelector('[data-net="Mastodon"]').click();return}
    const b=e.target.closest("[data-gsave]");if(!b)return;const P=api.page;if(!P||!P.file)return;
    try{const [n,d]=await P.file(b.dataset.gsave,b.dataset.fmt);download(n,d)}catch(err){console.error(err);note("Couldn't build that file. Try another format.")}});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")close()});

  // ---------- share this page: a row in the site footer (footer.js) ----------
  const pageURL=()=>{const u=new URL(location.href);u.hash="";return u.toString()};
  const shareText=t=>{t=(t||document.title).replace(/\s+/g," ").trim();return /Global Waste Trade/i.test(t)?t:`${t} | ${SITE}`};
  function pageBand(){
    const d=document.querySelector("footer.gf .gwt-pageshare");if(!d||d.querySelector(".gps-row"))return;
    d.insertAdjacentHTML("beforeend",`<div class="gps-row">
      <button type="button" class="gps-copy">${LINK_ICON}<span>Copy link</span></button>
      ${NETS.map(([n,f])=>f?`<a class="gps-net" data-net="${n}" href="#" target="_blank" rel="noopener noreferrer" aria-label="${n}" title="${n}">${netIcon(n)}</a>`:`<button type="button" class="gps-net" data-net="${n}" data-share="page" aria-label="${n}" title="${n}">${netIcon(n)}</button>`).join("")}
      <button type="button" class="gps-more" data-share="page" aria-label="More ways to share" title="More">${ICON}</button></div>`);
    // links are built when used, so they carry the view as it is then
    d.addEventListener("click",e=>{const a=e.target.closest("a.gps-net");if(!a)return;const f=NETS.find(n=>n[0]===a.dataset.net)[1];a.href=f(pageURL(),shareText(document.title))},true);
    d.querySelector(".gps-copy").onclick=async e=>{const b=e.currentTarget,l=b.querySelector("span"),u=pageURL();let ok=false;
      try{await navigator.clipboard.writeText(u);ok=true}catch(err){}
      if(!ok){open(b,"page");return}
      l.textContent="Copied";clearTimeout(b.t);b.t=setTimeout(()=>l.textContent="Copy link",2200)}}

  // a shared link with #id scrolls to that chart's card once the page has drawn
  function arrive(){const h=location.hash.slice(1);if(!h)return;const t=document.getElementById(h);if(!t)return;const c=t.closest(".card,.ty-card,section,.p-sec")||t;requestAnimationFrame(()=>c.scrollIntoView({block:"start"}))}

  // A box in the chart's background colour behind a value label, so gridlines and lines don't run through it.
  // Call again after a label changes: the box is reused. fill defaults to the card colour (--panel).
  function labelBg(sel,fill,px=3,py=1){
    sel.each(function(){
      let r=this.previousSibling;const has=r&&r.classList&&r.classList.contains("lbg");
      if(!this.textContent){if(has)r.remove();return}
      let b;try{b=this.getBBox()}catch(e){b=null}
      if(!b||!b.width){// not laid out (hidden): estimate from the font size, exact for the monospaced labels
        const cs=getComputedStyle(this),fs=parseFloat(cs.fontSize)||12,w=this.textContent.length*fs*.6,a=this.getAttribute("text-anchor")||cs.textAnchor;
        const x=+this.getAttribute("x")||0,y=(+this.getAttribute("y")||0)+(/0\.35em/.test(this.getAttribute("dy")||"")?.35*fs:0);
        b={x:a==="middle"?x-w/2:a==="end"?x-w:x,y:y-fs*.8,width:w,height:fs}}
      if(!has){r=document.createElementNS("http://www.w3.org/2000/svg","rect");r.setAttribute("class","lbg");r.setAttribute("pointer-events","none");r.setAttribute("rx",2);this.parentNode.insertBefore(r,this)}
      r.setAttribute("x",b.x-px);r.setAttribute("y",b.y-py);r.setAttribute("width",b.width+2*px);r.setAttribute("height",b.height+2*py);r.style.fill=fill||"var(--panel)"});
    return sel}
  const ready=()=>{upgrade();pageBand();credits();wmAdd();new MutationObserver(creditsSoon).observe(document.body,{childList:true,subtree:true})};
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",ready);else ready();
  return Object.assign(api,{labelBg,download,svgToPNG,domSVG,creditSVG,svgMeta,cite:CITE,wm:()=>WM,csv,slug,wrap,bar,shareButton,upgrade,arrive,note,open});
})();
