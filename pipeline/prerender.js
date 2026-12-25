// Writes the text that the pages' scripts fill in (site/content/*.json, edited at /admin, and the Validation tables)
// into the HTML itself, so search engines and AI tools that do not run scripts can read it. Also dates the sitemap and
// the dataset record. Runs when the site is deployed (render.yaml), so none of its output is kept in the repository.
//
//   node pipeline/prerender.js --in-place     write into site/ (the deploy; a local run changes tracked files)
//   node pipeline/prerender.js <folder>       write the changed pages into another folder, to look at
//
// Each page's own scripts do the work, run here with a stand-in for the browser's page that only records what they
// write, so the text always matches what a reader's browser shows. The scripts then write the same text again in the
// browser. A page that fails is left as it is.
"use strict";
const fs=require("fs"),path=require("path"),vm=require("vm"),{execFileSync}=require("child_process");
const ROOT=path.join(__dirname,".."),SITE=path.join(ROOT,"site");
const read=f=>fs.readFileSync(path.join(SITE,f),"utf8");
const json=f=>JSON.parse(read(f));
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const BASE="https://globalwastetrade.org/";

// Story pages (stories.js): the content file, and where its source list goes.
const STORY={"overview.html":["home","#h-refs"],"plastics.html":["plastics","#p-refs"],"tyres.html":["tyres","#t-refs"]};

// Something that accepts any use and does nothing: stands in for the parts of a browser the text does not need.
function nothing(){
  const p=new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>"":k===Symbol.iterator?function*(){}:k==="then"?undefined:k==="length"?0:p,set:()=>true,apply:()=>p,construct:()=>p});
  return p;
}
// An element that keeps what is written to it.
function recorder(dataset){
  const own={dataset:dataset||{},html:null,hidden:null};
  return new Proxy(own,{
    get:(t,k)=>k in t?t[k]:k==="querySelectorAll"?()=>[]:k==="then"?undefined:nothing(),
    set:(t,k,v)=>{if(k==="innerHTML")t.html=String(v);else if(k==="textContent")t.html=esc(v);else if(k==="hidden")t.hidden=v;return true}});
}

// Runs scripts from site/ for one page; gives the elements they wrote to, by selector, and by slot (data-t, data-text, data-md).
async function run(html,page,scripts,after){
  const by={},slots=[];
  const el=s=>by[s]||(by[s]=recorder());
  const all=attr=>{const out=[];for(const m of html.matchAll(new RegExp(`\\sdata-${attr}="([^"]+)"`,"g"))){
    let e=slots.find(x=>x.attr===attr&&x.key===m[1]);if(!e){e={attr,key:m[1],el:recorder({[attr]:m[1]})};slots.push(e)}out.push(e.el)}return out};
  const document={body:{dataset:{page},appendChild(){}},head:nothing(),documentElement:nothing(),currentScript:null,prerendering:false,
    getElementById:id=>el("#"+id),querySelector:el,createElement:()=>nothing(),addEventListener(){},
    querySelectorAll:s=>{const m=s.match(/^\[data-(t|text|md)\]$/);return m?all(m[1]):[]}};
  const get=async f=>{f=String(f).replace(/\?.*$/,"").replace(BASE,"");const t=read(f);return {ok:true,json:async()=>JSON.parse(t),text:async()=>t}};
  const none=nothing(),w={document,location:{href:BASE,hash:"",search:"",hostname:"localhost",pathname:"/"},fetch:get,URL,URLSearchParams,setTimeout,clearTimeout,
    console:{log(){},warn(){},error(){}},addEventListener(){},matchMedia:()=>({matches:false,addEventListener(){}}),getComputedStyle:()=>none,ResizeObserver:none,
    IntersectionObserver:none,requestAnimationFrame(){},history:none,localStorage:none,sessionStorage:none,d3:none,innerWidth:1200,innerHeight:800};
  // data files the text needs come from site/data; a story page's chart data never arrive, so nothing is drawn
  w.GWTData={fetch:f=>after?new Promise(()=>{}):get("data/"+f)};
  w.window=w;w.self=w;
  const cx=vm.createContext(w);
  for(const s of scripts){try{vm.runInContext(read(s),cx,{filename:s})}catch(e){if(!after)throw e}}// a story page's chart code may stop here: its text is already on its way
  for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));
  if(after)vm.runInContext(after,cx);
  return {by,slots};
}

function good(name,h){
  if(typeof h!=="string"||!h.trim())throw new Error(`nothing written to ${name}`);
  if(/\bundefined\b|\bNaN\b|\[object /.test(h.replace(/<[^>]*>/g," ")))throw new Error(`unfinished text in ${name}`);
  return h;
}
// Puts text into <tag ... data-text="key"></tag>, or into the element with an id. Only an element with no tags inside is filled.
function put(html,open,inner,name){
  let n=0;
  const out=html.replace(new RegExp(`(<([a-z][a-z0-9]*)\\b[^>]*${open}[^>]*>)([^<]*)(</\\2>)`,"g"),(m,a,t,old,z)=>{n++;return a+inner+z});
  if(!n)throw new Error(`no empty slot for ${name}`);
  return out;
}
const attr=(k,v)=>`\\s${k}="${v.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}"`;
function fillSlots(html,slots){
  for(const s of slots){if(s.el.html===null||s.el.html==="")continue;// optional text not written yet
    html=put(html,attr("data-"+s.attr,s.key),good(s.key,s.el.html),s.key)}
  return html;
}
const byId=(html,by,id)=>put(html,attr("id",id),good("#"+id,by["#"+id]&&by["#"+id].html),"#"+id);

async function story(page,html){
  const [name,refs]=STORY[page];
  const {by,slots}=await run(html,name,["glossary.js","matcol.js","text.js","stories.js"],`refList(${JSON.stringify(name)},${JSON.stringify(refs)})`);
  html=fillSlots(html,slots);
  const list=good(refs,by[refs+" ol"]&&by[refs+" ol"].html);
  if(/Missing source/.test(list))throw new Error("a citation names no source");
  const at=html.indexOf(`id="${refs.slice(1)}"`),ol=html.indexOf("<ol></ol>",at);
  if(at<0||ol<0)throw new Error("no source list");
  return html.slice(0,ol)+"<ol>"+list+"</ol>"+html.slice(ol+9);
}
async function about(html){
  return fillSlots(html,(await run(html,"about",["text.js","about.js"])).slots);
}
async function ai(html){
  return fillSlots(html,(await run(html,"ai",["text.js","ai.js"])).slots);
}
async function methods(html){
  const {by,slots}=await run(html,"methods",["text.js","controls.js","methods.js"]);
  html=fillSlots(html,slots);
  return byId(byId(html,by,"method-sources"),by,"emb-rows");
}
async function validation(html){
  const {by}=await run(html,"validation",["matcol.js","validation.js"]);
  for(const id of ["checktable","streamtable","corrtable"]){
    const rows=good(id,by[`#${id} tbody`]&&by[`#${id} tbody`].html),at=html.indexOf(`id="${id}"`),b=html.indexOf("<tbody></tbody>",at);
    if(at<0||b<0)throw new Error(`no table ${id}`);
    html=html.slice(0,b)+"<tbody>"+rows+"</tbody>"+html.slice(b+15);
  }
  for(const id of ["summary","streamyear","findings","refs"])html=byId(html,by,id);
  // the parts a script would show once filled
  return html.replace(/(<section [^>]*id="(?:summary|corrections)"[^>]*) hidden>/g,"$1>").replace('<li id="jumpcorr" hidden>','<li id="jumpcorr">');
}
// Home draws its numbers with charts that play as the reader scrolls, so its text goes in <noscript>.
async function home(html){
  const {by}=await run(html,"landing",["glossary.js","matcol.js","text.js","ai.js","controls.js","landing.js"]);
  html=byId(html,by,"ld-lede");
  const strip=s=>s.replace(/<[^>]*>/g,""),bands=good("#ld-bands",by["#ld-bands"]&&by["#ld-bands"].html).split('<section class="ld-band"').slice(1).map(b=>{
    const n=b.match(/data-n="[^"]*">([^<]*)<small[^>]*>([^<]*)<\/small>/),t=b.match(/<h2>([\s\S]*?)<\/h2>/),a=b.match(/<a class="more" href="([^"]*)">([^<]*)<\/a>/);
    // the AI band also gives its addresses
    const w=[...b.matchAll(/<div><b>([^<]*)<\/b>.*?data-copy="(https:[^"]*)"/g)].map(m=>` ${m[1]}: <a href="${m[2]}">${m[2]}</a>.`).join("");
    return `<li>${n[1]} ${n[2]} ${strip(t[1])}${w?"."+w:""}${a?` <a href="${a[1]}">${a[2]}</a>`:""}</li>`.replace(/ {2,}/g," ")});
  const at=html.indexOf('<div class="ld-bands"'),end=html.indexOf("</div></div>",at);
  if(at<0||end<0||!bands.length)throw new Error("no bands");
  return html.slice(0,end+6)+`<noscript><ul class="wrap">${bands.join("")}</ul></noscript>`+html.slice(end+6);
}

// The day a file last changed, or "" where the deploy's copy of the repository has no history to tell.
function changed(f){
  try{
    const git=a=>execFileSync("git",a,{cwd:ROOT,encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();
    if(git(["rev-parse","--is-shallow-repository"])!=="false")return "";
    return git(["log","-1","--format=%cs","--",f]);
  }catch(e){return ""}
}
const CONTENT={"":"landing","overview.html":"home","plastics.html":"plastics","tyres.html":"tyres","methods.html":"methods","about.html":"about","ai.html":"ai"};
// A page's date is the later of its last text edit and the dataset's last build. Terms has neither, so it gets none.
function sitemap(xml,updated){
  return xml.replace(/<loc>([^<]+)<\/loc>(?!<lastmod>)/g,(m,loc)=>{
    const p=loc.replace(BASE,"");if(p==="terms.html"||!updated)return m;
    const d=[updated,CONTENT[p]?changed(`site/content/${CONTENT[p]}.json`):""].sort().pop();
    return `${m}<lastmod>${d}</lastmod>`});
}

async function main(out){
  const updated=json("data/manifest.json").updated||"",jobs={"index.html":home,"about.html":about,"ai.html":ai,"methods.html":methods,"validation.html":validation};
  for(const p in STORY)jobs[p]=h=>story(p,h);
  jobs["explorer.html"]=async h=>{if(!updated)return h;const n=h.replace(/("@type":"Dataset",(?:(?!<\/script>)[\s\S])*?"datePublished":"[^"]*")(?:,"dateModified":"[^"]*")?/,`$1,"dateModified":"${updated}"`);if(n===h)throw new Error("no dataset record");return n};
  jobs["sitemap.xml"]=async x=>sitemap(x,updated);
  let bad=0;
  for(const f of Object.keys(jobs)){
    try{
      const was=read(f);
      if(was.includes("<!--prerendered-->")){console.log(`${f}: already done`);continue}
      let now=await jobs[f](was);
      if(f.endsWith(".html"))now=now.replace("</head>","<!--prerendered--></head>");
      fs.writeFileSync(path.join(out,f),now);
      console.log(`${f}: ${was.length} to ${now.length} characters`);
    }catch(e){bad++;console.error(`${f}: left as it is, ${e.message}`)}
  }
  return bad;
}
const to=process.argv[2];
if(!to){console.error("Give --in-place or a folder to write to");process.exit(2)}
const out=to==="--in-place"?SITE:path.resolve(to);
fs.mkdirSync(out,{recursive:true});
main(out).then(bad=>process.exit(bad?1:0));
