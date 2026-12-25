// Writes each page's link preview: the picture LinkedIn, WhatsApp, X, Facebook and the rest show when someone shares the
// page's own address (og:image), 1200 x 630 drawn at twice that size. Home, About and Terms show the Home page's living map; story pages show
// their opening view or their signature chart; the Explorer shows its opening map.
//
// Each picture is saved as site/img/preview/<name>-<hash>.jpg, the hash taken from the picture itself, and the page's
// og:image is pointed at it. Networks keep a picture for weeks under its address, so a redrawn picture needs a new one.
// Pictures no page uses any more are deleted.
//
// Run from the repository root after pipeline/social_cards.js (the chart cards some pages reuse):
//   node pipeline/page_previews.js
// The monthly data refresh (.github/workflows/refresh-data.yml) runs both.
"use strict";
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const {chromium}=require("playwright");

const ROOT=path.join(__dirname,"..","site");
const SITE="https://globalwastetrade.org";
const W=1200,H=630,S=2;   // drawn at twice the size (2400 x 1260), so previews stay sharp on high-resolution screens
const QUALITY=88;         // saved as JPEG: a quarter the size of PNG, and WhatsApp skips large pictures
const MIME={html:"text/html",js:"application/javascript",css:"text/css",json:"application/json",svg:"image/svg+xml",png:"image/png",csv:"text/csv",jpg:"image/jpeg",webp:"image/webp",woff2:"font/woff2"};

// What each page's preview shows.
//   shot: the top of a page, without the menu bar, as a screen 1200 x 630 shows it
//   story: a story page's title and main numbers, without the opening text and controls
//   el: one block of a page (a CSS selector), centred in the picture
//   card: a chart card written by social_cards.js (site/img/share/<card>.jpg)
const PREVIEWS={
  home:{shot:"index.html",alt:"Map of the largest waste trade routes between countries"},
  ewaste:{story:"ewaste.html",alt:"E-waste traded between countries: the main numbers"},
  textiles:{story:"textiles.html",alt:"Used and waste textiles traded between countries: the main numbers"},
  slag:{story:"slag.html",alt:"Slag and ash traded between countries: the main numbers"},
  overview:{card:"waste-traded-by-material",alt:"Waste traded between countries, by material"},
  plastics:{card:"high-income-plastic-exports",alt:"Plastic exported by high-income countries, by exporter, material and the recipient's income group"},
  tyres:{card:"tyres-shipped-to-india-map",alt:"Map of used tyres and rubber shipped to India"},
  explorer:{el:"explorer.html",sel:".mapwrap",vw:1290,vh:880,css:"#sideopen,.zhint,.zoomctl,.mapmain .bar{visibility:hidden!important}",alt:"Map of waste trade routes between countries"},
  validation:{card:"validation-world-trade",alt:"World trade in plastic waste on this site, against published studies"}
};
const PAGES={"index.html":"home","about.html":"home","methods.html":"home","ai.html":"home","terms.html":"home","overview.html":"overview","plastics.html":"plastics",
  "tyres.html":"tyres","ewaste.html":"ewaste","textiles.html":"textiles","slag.html":"slag","explorer.html":"explorer","validation.html":"validation","packaging.html":"explorer"};

// Hides the menu bar and anything that floats over the page, and gives the Home map the whole picture.
const CLEAN=`header.mast,.gwt-note,.swipe-dots,.sw-dots{display:none!important}
.ld-stage{height:${H}px!important;min-height:0!important}.ld-lede{font-size:30px!important;max-width:none!important}`;
// A story page keeps its title and main numbers, under the site's name.
const STORY=`header.mast{display:block!important}header.mast nav,header.mast .betab,.p-intro,.p-hero .ctl,main>section:not(.p-hero),footer,.gwt-pageshare{display:none!important}
main{min-height:calc(100vh - 52px);display:flex;align-items:center}main>.p-hero{width:100%;align-items:center}`;

const version=buf=>crypto.createHash("sha256").update(buf).digest("hex").slice(0,10);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

async function main(){
  const browser=await chromium.launch();
  const route=r=>{const u=new URL(r.request().url());if(u.hostname!=="gwt.local")return r.abort();
    let p=decodeURIComponent(u.pathname);if(p.endsWith("/"))p+="index.html";const f=path.join(ROOT,p);
    if(!f.startsWith(ROOT)||!fs.existsSync(f))return r.fulfill({status:404,body:"not found"});
    r.fulfill({status:200,contentType:MIME[f.split(".").pop()]||"application/octet-stream",body:fs.readFileSync(f)})};
  // zoom: the page is drawn on a screen 1/zoom the size and enlarged, so text and numbers read well in a small preview.
  // sel: the picture is centred on that block, or starts at its top if it is taller than the picture.
  // vw, vh: the screen's size, for pages whose layout follows it.
  const shot=async(name,{css="",sel=null,zoom=1,vw=W,vh=H}={})=>{
    const w=Math.round(W/zoom),h=Math.round(H/zoom);
    const ctx=await browser.newContext({viewport:{width:sel?vw:w,height:sel?vh:h},deviceScaleFactor:zoom*S,colorScheme:"light",reducedMotion:"reduce"});
    await ctx.route("**/*",route);
    const pg=await ctx.newPage();const errs=[];pg.on("pageerror",e=>errs.push(String(e)));
    await pg.goto("http://gwt.local/"+name,{waitUntil:"networkidle"});
    await pg.addStyleTag({content:CLEAN+css});
    await pg.evaluate(()=>document.fonts.ready);await pg.waitForTimeout(sel?8000:4000);
    if(errs.length)throw new Error(name+": "+errs.join("; "));
    const clip={x:0,y:0,width:w,height:h};
    if(sel){const el=pg.locator(sel).first();
      // the block is scrolled to the top of the screen, so the screen keeps its size and the page its layout
      await el.evaluate(e=>window.scrollBy(0,e.getBoundingClientRect().top));await pg.waitForTimeout(1500);
      const b=await el.boundingBox();if(!b)throw new Error(name+": no "+sel);
      clip.x=Math.round(b.x+b.width/2-w/2);clip.y=Math.max(0,Math.round(b.height>h?b.y:b.y+b.height/2-h/2))}
    const jpg=await pg.screenshot({clip,type:"jpeg",quality:QUALITY});await ctx.close();return jpg};
  const card=name=>fs.readFileSync(path.join(ROOT,"img","share",name+".jpg"));

  const dir=path.join(ROOT,"img","preview");fs.mkdirSync(dir,{recursive:true});
  const files={};
  for(const [name,p] of Object.entries(PREVIEWS)){
    const png=p.shot?await shot(p.shot):p.story?await shot(p.story,{css:STORY,zoom:1.25}):p.el?await shot(p.el,{css:p.css,sel:p.sel,vw:p.vw,vh:p.vh}):await card(p.card);
    const file=`${name}-${version(png)}.jpg`;fs.writeFileSync(path.join(dir,file),png);files[name]=file}
  await browser.close();
  for(const f of fs.readdirSync(dir))if(!Object.values(files).includes(f))fs.unlinkSync(path.join(dir,f));

  for(const [page,name] of Object.entries(PAGES)){
    const f=path.join(ROOT,page);let html=fs.readFileSync(f,"utf8");
    const img=`${SITE}/img/preview/${files[name]}`,alt=esc(PREVIEWS[name].alt);
    html=html.replace(/<meta property="og:image" content="[^"]*">/,`<meta property="og:image" content="${img}">`)
      .replace(/<meta property="og:image:alt" content="[^"]*">/,`<meta property="og:image:alt" content="${alt}">`)
      .replace(/<meta name="twitter:image" content="[^"]*">/,`<meta name="twitter:image" content="${img}">`)
      .replace(/<meta property="og:image:width" content="\d+">/,`<meta property="og:image:width" content="${W*S}">`)
      .replace(/<meta property="og:image:height" content="\d+">/,`<meta property="og:image:height" content="${H*S}">`);
    if(!html.includes('name="twitter:image"'))html=html.replace(/(<meta name="twitter:card" content="[^"]*">)/,`$1\n<meta name="twitter:image" content="${img}">`);
    fs.writeFileSync(f,html)}
  console.log(`Wrote ${Object.keys(files).length} preview pictures to site/img/preview for ${Object.keys(PAGES).length} pages`)}

main().catch(e=>{console.error(e);process.exit(1)});
