// Writes the link previews for shared charts: one picture (site/img/share/<card>.jpg, 1200 x 630, drawn at twice that size) and one small page
// (site/s/<card>.html) per chart, so LinkedIn, X, Facebook and the rest show that chart when someone shares it.
// The cards are listed in site/share.js (CARDS). Each picture is the chart's own saved image in the page's default view.
//
// Run from the repository root after the site data is built:  node pipeline/social_cards.js
// The monthly data refresh (.github/workflows/refresh-data.yml) runs it too.
// Needs Node and Playwright with Chromium. The site is read from disk; nothing is served.
"use strict";
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const {chromium}=require("playwright");

const ROOT=path.join(__dirname,"..","site");
const SITE="https://globalwastetrade.org";
const W=1200,H=630,S=2;   // drawn at twice the size, so previews stay sharp on high-resolution screens
const MIME={html:"text/html",js:"application/javascript",css:"text/css",json:"application/json",svg:"image/svg+xml",png:"image/png",csv:"text/csv",jpg:"image/jpeg",webp:"image/webp"};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

// Charts that sit on another tab of their page, by the tab's address.
const TAB={"explorer.html":{T:"time-series",E:"year-by-year",F:"at-a-glance",G:"compare-two-years",W:"reporting-coverage"}};
// Titles for cards whose chart title leans on its page for meaning.
const TITLE={"explorer.html":{T:"Plastics traded worldwide since 2008",E:"Countries importing plastics, year by year",F:"Countries exporting plastics, at a glance"}};
// Pages that animate through the years are stopped on the last full year before their pictures are taken.
const PREP={
  "tyres.html":()=>{const y=Math.max(...D.years)-1;tyAuto=true;tyStop();setTyYear(y,true)},
  "plastics.html":()=>{const y=Math.max(...D.years)-1;skStop();setSankeyYear(y,true);rcStop();setRaceYear(y)}
};

async function main(){
  const browser=await chromium.launch();
  const ctx=await browser.newContext({viewport:{width:1100,height:900},deviceScaleFactor:1,colorScheme:"light",reducedMotion:"reduce"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))return r.continue();if(u.hostname!=="gwt.local")return r.abort();
    let p=decodeURIComponent(u.pathname);if(p.endsWith("/"))p+="index.html";const f=path.join(ROOT,p);
    if(!f.startsWith(ROOT)||!fs.existsSync(f))return r.fulfill({status:404,body:"not found"});
    r.fulfill({status:200,contentType:MIME[f.split(".").pop()]||"application/octet-stream",body:fs.readFileSync(f)})});
  const out=path.join(ROOT,"img","share"),pages=path.join(ROOT,"s");
  fs.mkdirSync(out,{recursive:true});fs.mkdirSync(pages,{recursive:true});

  let cards=null;const made=[];
  const open=async name=>{const pg=await ctx.newPage();const errs=[];pg.on("pageerror",e=>errs.push(String(e)));
    await pg.goto("http://gwt.local/"+name,{waitUntil:"networkidle"});
    await pg.waitForFunction(()=>window.GWTShare&&GWTShare.page&&document.querySelector(".gwt-bar,[data-share]"),null,{timeout:30000});
    await pg.waitForTimeout(2500);if(errs.length)throw new Error(name+": "+errs.join("; "));return pg};
  const picture=async(pg,k)=>{const b64=await pg.evaluate(async([k,W,H,S])=>{
      const [,svg]=await GWTShare.page.file(k,"svg");
      const img=new Image();await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)});
      const c=document.createElement("canvas");c.width=W*S;c.height=H*S;const x=c.getContext("2d");x.scale(S,S);
      // the frame takes the chart's own background colour, read from its top-left corner
      x.drawImage(img,0,0);const [r,g,b]=x.getImageData(4,4,1,1).data,bg=`rgb(${r},${g},${b})`;x.fillStyle=bg;x.fillRect(0,0,W,H);
      // a tall chart is drawn no smaller than 80% of its own size and cut at the foot, so its title and top rows stay readable
      const pad=28,fw=(W-2*pad)/img.width,s=Math.min(fw,Math.max((H-2*pad)/img.height,.8)),w=img.width*s,h=img.height*s;
      const cut=h>H-2*pad,y=cut?pad:(H-h)/2;x.drawImage(img,(W-w)/2,y,w,h);
      if(cut){const f=x.createLinearGradient(0,H-90,0,H);f.addColorStop(0,`rgba(${r},${g},${b},0)`);f.addColorStop(.75,bg);x.fillStyle=f;x.fillRect(0,H-90,W,90)}
      return c.toDataURL("image/jpeg",.88).split(",")[1]},[k,W,H,S]);
    return Buffer.from(b64,"base64")};

  // the list of cards is the same on every page; the Home page has no chart of its own, so it is read from the Overview
  const first=await open("overview.html");cards=await first.evaluate(()=>GWTShare.cards);await first.close();
  for(const [name,list] of Object.entries(cards)){
    const pg=await open(name);
    if(PREP[name]){await pg.evaluate(PREP[name]);await pg.waitForTimeout(1500)}
    const desc=await pg.evaluate(()=>(document.querySelector('meta[property="og:description"]')||{}).content||"");
    for(const [k,card] of Object.entries(list)){
      if(TAB[name]&&TAB[name][k]){await pg.evaluate(h=>{location.hash=h},TAB[name][k]);await pg.waitForTimeout(5000)}
      const [title,link]=await pg.evaluate(k=>[GWTShare.page.title(k),GWTShare.page.link(k)],k);
      const hash=new URL(link).hash.slice(1);
      const jpg=await picture(pg,k);fs.writeFileSync(path.join(out,card+".jpg"),jpg);
      fs.writeFileSync(path.join(pages,card+".html"),cardPage({card,v:version(jpg),title:((TITLE[name]||{})[k]||title).replace(/\s+/g," ").trim(),desc,target:"/"+(name==="index.html"?"":name),hash}));
      made.push(card)}
    await pg.close()}

  // the Explorer's own preview: its opening map
  const ex=await open("explorer.html");fs.writeFileSync(path.join(out,"explorer-map.jpg"),await picture(ex,"map"));made.push("explorer-map");await ex.close();
  await browser.close();
  console.log(`Wrote ${made.length} pictures to site/img/share and ${made.length-1} card pages to site/s`)}

// LinkedIn, Facebook, WhatsApp and the rest keep a picture for weeks under its address, so the address carries the
// picture's own short hash: a redrawn picture gets a new address and is fetched afresh.
const version=buf=>crypto.createHash("sha256").update(buf).digest("hex").slice(0,10);

// A card page carries the chart's preview tags and forwards people to the chart, with any view settings in the query.
// It has no og:url or canonical link, so each shared link keeps its own settings when the network opens it.
function cardPage({card,v,title,desc,target,hash}){
  const img=`${SITE}/img/share/${card}.jpg?v=${v}`,href=`${target}#${hash}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Global Waste Trade Data Observatory</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="noindex,follow">
<meta property="og:site_name" content="Global Waste Trade Data Observatory">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="${W*S}">
<meta property="og:image:height" content="${H*S}">
<meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<script>location.replace(${JSON.stringify(target)}+location.search+${JSON.stringify("#"+hash)})</script>
</head>
<body>
<p><a href="${esc(href)}">${esc(title)}</a></p>
</body>
</html>
`}

main().catch(e=>{console.error(e);process.exit(1)});
