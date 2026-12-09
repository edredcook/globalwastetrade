// Page text editor (/admin/text.html). Edits the text fields of site/content/*.json with citations
// shown as numbers, as on the site. Each citation is kept as one block in the text: its source and
// note open in a pop-out. Saves commit the changed fields straight to main through the GitHub API,
// on top of the latest copy of the file, so edits made elsewhere since loading are kept.
(function(){
  const $=s=>document.querySelector(s);
  const TOKEN_KEY="gwt-gh-token";
  const CITE=/\[\[(\w+)(?:\|([^\]]+))?\]\]/g;
  const HS=/<span class='hs'[^>]*?data-tip='([^']*)'[^>]*>([^<]*)<\/span>/g;
  const TOKEN=new RegExp(CITE.source+"|"+HS.source,"g");
  let CFG=null, SRC=[], REF={}, HARVARD=null, cur=null; // cur: {meta, data, sha, nl, boxes:[]}
  const files={};  // name -> {data, sha, nl, base:{path:value}}
  const token=()=>localStorage.getItem(TOKEN_KEY)||"";

  // ---------- GitHub ----------
  async function gh(path,opt={}){
    const r=await fetch("https://api.github.com"+path,{...opt,headers:{Accept:"application/vnd.github+json",Authorization:"Bearer "+token(),...(opt.headers||{})}});
    if(!r.ok){const e=new Error((await r.json().catch(()=>({}))).message||r.statusText);e.status=r.status;throw e}
    return r.json();
  }
  const b64dec=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g,"")),c=>c.charCodeAt(0)));
  const b64enc=s=>{const b=new TextEncoder().encode(s);let o="";for(let i=0;i<b.length;i+=0x8000)o+=String.fromCharCode.apply(null,b.subarray(i,i+0x8000));return btoa(o)};
  async function readFile(path){
    if(token()){
      const r=await gh(`/repos/${CFG.repo}/contents/${path}?ref=${CFG.branch}&t=${Date.now()}`);
      const raw=b64dec(r.content);
      return {data:JSON.parse(raw),sha:r.sha,nl:raw.endsWith("\n")};
    }
    const r=await fetch("/"+path.replace(/^site\//,""),{cache:"no-cache"});
    return {data:await r.json(),sha:null,nl:true};
  }

  // ---------- helpers ----------
  const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const pick=(o,p)=>p.reduce((v,k)=>v==null?v:v[k],o);
  function put(o,p,v){const q=p.slice(0,-1).reduce((x,k)=>x[k],o);q[p[p.length-1]]=v}
  const short=k=>{const t=(REF[k]||"").match(/^(.*?)\s*\((\d{4}[a-z]?|n\.d\.)\)/);return t?t[1].split(/,|\set al\./)[0]+" "+t[2]:k};

  // ---------- citation and HS-code blocks ----------
  function chip(raw){
    const el=document.createElement("span");
    el.contentEditable="false";el.dataset.raw=raw;
    let m;
    if((m=raw.match(/^\[\[(\w+)(?:\|([^\]]+))?\]\]$/))){el.className="chip cite";el.dataset.key=m[1];el.dataset.note=m[2]||"";el.textContent="?"}
    else{m=raw.match(new RegExp("^"+HS.source+"$"));el.className="chip hs";el.dataset.tip=m[1];el.textContent=m[2]}
    el.tabIndex=0;el.setAttribute("role","button");
    return el;
  }
  function rebuild(el){
    if(el.classList.contains("cite")){const n=el.dataset.note.replace(/[\[\]]/g,"").replace(/\s+/g," ").trim();el.dataset.raw=`[[${el.dataset.key}${n?"|"+n:""}]]`}
    else el.dataset.raw=`<span class='hs' tabindex='0' role='button' data-tip='${el.dataset.tip.replace(/'/g,"’").replace(/\s+/g," ").trim()}'>${el.textContent}</span>`;
  }
  function fillBox(box,text){
    box.textContent="";
    let i=0;
    for(const m of text.matchAll(TOKEN)){
      if(m.index>i)box.append(text.slice(i,m.index));
      box.append(chip(m[0]));i=m.index+m[0].length;
    }
    if(i<text.length)box.append(text.slice(i));
  }
  // box -> stored text: chips give back their markup, line breaks become "\n"
  function serialise(box){
    let out="";
    (function walk(n,top){
      n.childNodes.forEach(c=>{
        if(c.nodeType===3)out+=c.nodeValue.replace(/\u00a0/g," ");
        else if(c.dataset&&c.dataset.raw!=null)out+=c.dataset.raw;
        else if(c.nodeName==="BR"){if(top||c!==n.lastChild)out+="\n"}
        else if(/^(DIV|P)$/.test(c.nodeName)){if(out&&!out.endsWith("\n"))out+="\n";walk(c,false);out+="\n"}
        else walk(c,false);
      });
    })(box,true);
    return out.replace(/\n+$/,"");
  }

  // numbers in order of first use on the page, as stories.js counts them: the page's text slots in page order, then the rest
  function renumber(){
    if(!cur)return;
    const order=cur.meta.order, rank=b=>{const i=order.indexOf(b.dataset.path.replace(/\.\d+\./g,".").replace(/\.\d+$/,""));return i<0?order.length:i};
    const boxes=[...cur.boxes].sort((a,b)=>rank(a)-rank(b));
    const seen=[];
    boxes.forEach(b=>{
      let t=serialise(b); if(HARVARD)t=HARVARD(t);
      for(const m of t.matchAll(CITE))if(!seen.includes(m[1]))seen.push(m[1]);
    });
    cur.boxes.forEach(b=>{
      b.querySelectorAll(".chip.cite").forEach(c=>{
        const n=seen.indexOf(c.dataset.key)+1;c.textContent=n||"?";
        c.title=short(c.dataset.key)+(c.dataset.note?" · "+c.dataset.note:"");
        c.classList.toggle("bad",!REF[c.dataset.key]);
      });
      sortRuns(b);
    });
  }
  // side-by-side citations go in number order, as on the site, and are saved that way
  function sortRuns(box){
    const num=c=>+c.textContent||1e9, isCite=n=>n&&n.nodeType===1&&n.classList.contains("cite");
    let moved=false;
    box.querySelectorAll(".chip.cite").forEach(c=>{
      if(isCite(c.previousSibling))return; // start of a run only
      const run=[c];let n=c.nextSibling;
      while(isCite(n)){run.push(n);n=n.nextSibling}
      if(run.length<2)return;
      const sorted=run.slice().sort((a,b)=>num(a)-num(b));
      if(sorted.every((x,i)=>x===run[i]))return;
      sorted.forEach(x=>c.parentNode.insertBefore(x,n));moved=true;
    });
    if(moved&&box.classList.contains("dirty"))changed(box); // an untouched box keeps its stored text until edited
  }

  // ---------- page ----------
  function summary(tpl,item,i){const s=(tpl||"").replace(/\{(\w+)\}/g,(m,k)=>item&&item[k]!=null?String(item[k]).replace(/<[^>]+>|\[\[[^\]]*\]\]/g,"").slice(0,80):"");return s.trim()||"Item "+(i+1)}
  function field(f,val,path,host){
    if(f.type==="object"){
      const items=f.list?val||[]:[val];
      items.forEach((item,i)=>{
        const sec=document.createElement(f.list?"details":"section");sec.className="group";
        const h=document.createElement(f.list?"summary":"h2");h.textContent=f.list?f.label+": "+summary(f.list.summary,item,i):f.label;
        sec.append(h);host.append(sec);
        f.fields.forEach(g=>field(g,item?item[g.name]:"",[...path,...(f.list?[i]:[]),g.name],sec));
      });
      return;
    }
    if(typeof val!=="string"){return}
    const row=document.createElement("div");row.className="field";
    const lab=document.createElement("label");lab.textContent=f.label;
    const box=document.createElement("div");box.className="box"+(f.type==="text"?" multi":"");
    box.contentEditable="true";box.spellcheck=true;box.dataset.path=path.join(".");
    if(f.type==="text")box.dataset.multi="1";
    box.setAttribute("role","textbox");box.setAttribute("aria-label",f.label);if(f.type==="text")box.setAttribute("aria-multiline","true");
    const id="f-"+path.join("-");box.id=id;lab.htmlFor=id;lab.addEventListener("click",()=>box.focus());
    if(f.type==="select"){box.contentEditable="false";box.classList.add("ro")}
    fillBox(box,val);box._orig=serialise(box);box._path=path;
    row.append(lab,box);host.append(row);cur.boxes.push(box);
  }
  async function open(name){
    const meta=CFG.files.find(f=>f.name===name)||CFG.files[0];
    if(!files[meta.name]){files[meta.name]=await readFile(meta.path)}
    const F=files[meta.name];
    cur={meta,F,boxes:[]};
    const doc=$("#doc");doc.textContent="";
    const h=document.createElement("h1");h.textContent=meta.label;doc.append(h);
    if(meta.page){const a=document.createElement("a");a.href="/"+meta.page;a.target="_blank";a.rel="noopener";a.className="view";a.textContent="Open the page";doc.append(a)}
    meta.fields.forEach(f=>field(f,F.data[f.name],[f.name],doc));
    // keep edits made before switching pages
    cur.boxes.forEach(b=>{const e=F.edits&&F.edits[b.dataset.path];if(e!=null){fillBox(b,e);b.classList.add("dirty")}});
    renumber();status();
    if(location.hash.slice(1)!==meta.name)history.replaceState(null,"","#"+meta.name);
    $("#file").value=meta.name;
  }
  function changed(box){
    const F=cur.F;F.edits=F.edits||{};
    const v=serialise(box);
    if(v===box._orig)delete F.edits[box.dataset.path];else F.edits[box.dataset.path]=v;
    box.classList.toggle("dirty",v!==box._orig);
    status();
  }
  function pending(){return Object.entries(files).reduce((n,[k,F])=>n+Object.keys(F.edits||{}).length,0)}
  function status(msg){
    const n=pending();
    $("#status").textContent=msg||(n?`${n} unsaved change${n>1?"s":""}`:"");
    $("#save").disabled=!n||!token();
    $("#signin").textContent=token()?"Sign out":"Sign in";
  }

  // ---------- pop-out ----------
  const pop=$("#pop");let popFor=null;
  function place(el){const r=el.getBoundingClientRect(),w=pop.offsetWidth;pop.style.left=Math.max(12,Math.min(scrollX+r.left-20,scrollX+document.documentElement.clientWidth-w-12))+"px";pop.style.top=(scrollY+r.bottom+8)+"px"}
  function openPop(el){
    popFor=el;
    if(el.classList.contains("cite")){
      const opts=SRC.map(s=>`<option value="${esc(s.key)}"${s.key===el.dataset.key?" selected":""}>${esc(short(s.key))} · ${esc((s.reference||"").replace(/^.*?\(\d{4}[a-z]?\)\s*/,"").slice(0,70))}</option>`).join("");
      pop.innerHTML=`<div class="n">${esc(el.textContent)}</div>
        <label>Source<select id="p-src">${REF[el.dataset.key]?"":`<option selected value="${esc(el.dataset.key)}">${esc(el.dataset.key)} (not in the sources)</option>`}${opts}</select></label>
        <div class="ref" id="p-ref"></div>
        <label>Note<textarea id="p-note" rows="3">${esc(el.dataset.note)}</textarea></label>
        <menu><button type="button" class="btn quiet" id="p-del">Remove</button><button type="button" class="btn primary" id="p-ok">Done</button></menu>`;
      const showRef=()=>{$("#p-ref").textContent=REF[$("#p-src").value]||""};showRef();
      $("#p-src").onchange=()=>{el.dataset.key=$("#p-src").value;showRef();commit(el)};
      $("#p-note").oninput=()=>{el.dataset.note=$("#p-note").value;commit(el)};
    }else{
      pop.innerHTML=`<div class="n">Pop-out</div>
        <label>Text<input id="p-txt" value="${esc(el.textContent)}"></label>
        <label>Pop-out text<textarea id="p-note" rows="4">${esc(el.dataset.tip)}</textarea></label>
        <menu><button type="button" class="btn quiet" id="p-del">Remove</button><button type="button" class="btn primary" id="p-ok">Done</button></menu>`;
      $("#p-txt").oninput=()=>{el.textContent=$("#p-txt").value.replace(/[<>]/g,"");commit(el)};
      $("#p-note").oninput=()=>{el.dataset.tip=$("#p-note").value;commit(el)};
    }
    $("#p-ok").onclick=closePop;
    $("#p-del").onclick=()=>{const box=el.closest(".box"),t=el.classList.contains("hs")?document.createTextNode(el.textContent):null;t?el.replaceWith(t):el.remove();closePop();changed(box);renumber()};
    pop.hidden=false;place(el);
    const f=pop.querySelector("select,input");if(f)f.focus();
  }
  function commit(el){rebuild(el);changed(el.closest(".box"));renumber();el.classList.add("on")}
  function closePop(){if(popFor)popFor.classList.remove("on");pop.hidden=true;popFor=null}

  // ---------- events ----------
  let last=null; // last caret inside a box, for Add citation
  document.addEventListener("selectionchange",()=>{
    const s=getSelection();if(!s.rangeCount)return;
    const n=s.anchorNode,box=n&&(n.nodeType===1?n:n.parentNode).closest&&(n.nodeType===1?n:n.parentNode).closest(".box");
    if(box&&!box.classList.contains("ro")){last={box,range:s.getRangeAt(0).cloneRange()};$("#cite").disabled=false}
  });
  $("#cite").addEventListener("mousedown",e=>e.preventDefault());
  $("#cite").addEventListener("click",()=>{
    if(!last)return;
    const r=last.range,el=chip("[[gwt]]");
    r.collapse(false);r.insertNode(el);
    const s=getSelection();s.removeAllRanges();const a=document.createRange();a.setStartAfter(el);a.collapse(true);s.addRange(a);
    changed(last.box);renumber();openPop(el);
  });
  $("#doc").addEventListener("input",e=>{const b=e.target.closest(".box");if(b){changed(b);renumber()}});
  $("#doc").addEventListener("keydown",e=>{
    const b=e.target.closest(".box");if(!b)return;
    if(e.key==="Enter"&&!b.dataset.multi)e.preventDefault();
    if((e.key==="Enter"||e.key===" ")&&e.target.classList.contains("chip")){e.preventDefault();openPop(e.target)}
  });
  $("#doc").addEventListener("paste",e=>{const b=e.target.closest(".box");if(!b)return;e.preventDefault();let t=(e.clipboardData||window.clipboardData).getData("text/plain");if(!b.dataset.multi)t=t.replace(/\s*\n\s*/g," ");document.execCommand("insertText",false,t)});
  $("#doc").addEventListener("click",e=>{const c=e.target.closest(".chip");if(c){e.preventDefault();openPop(c)}});
  document.addEventListener("mousedown",e=>{if(!pop.hidden&&!e.target.closest("#pop")&&!e.target.closest(".chip"))closePop()});
  addEventListener("keydown",e=>{if(e.key==="Escape")closePop()});
  addEventListener("beforeunload",e=>{if(pending()){e.preventDefault();e.returnValue=""}});
  $("#file").addEventListener("change",()=>{closePop();open($("#file").value)});
  addEventListener("hashchange",()=>{if(cur&&location.hash.slice(1)!==cur.meta.name){closePop();open(location.hash.slice(1))}});

  // ---------- sign in and save ----------
  $("#mktoken").href="https://github.com/settings/personal-access-tokens/new?"+new URLSearchParams({name:"globalwastetrade text editor",description:"Saves page text from globalwastetrade.org/admin/text.html",expires_in:"366",contents:"write"});
  $("#signin").addEventListener("click",()=>{
    if(token()){if(pending()&&!confirm("Sign out and lose unsaved changes?"))return;localStorage.removeItem(TOKEN_KEY);for(const k in files)delete files[k];open(cur.meta.name);return}
    $("#loginmsg").textContent="";$("#token").value="";$("#login").showModal();
  });
  function signinError(err){
    if(err.status===401)return "GitHub didn't accept this token. Copy it again from GitHub and paste the whole of it.";
    if(err.status===404)return "This token can't see "+CFG.repo+". Make a new token with Only select repositories and pick globalwastetrade.";
    if(err.status===403)return "GitHub refused this token ("+err.message+"). Give it Contents: Read and write.";
    if(err.status)return "GitHub said: "+err.message+" ("+err.status+").";
    return "Couldn't reach GitHub ("+err.message+"). Check the connection and try again.";
  }
  $("#tokenok").addEventListener("click",async e=>{
    e.preventDefault();
    const t=$("#token").value.replace(/\s+/g,"");if(!t)return;
    localStorage.setItem(TOKEN_KEY,t);
    try{
      const r=await gh(`/repos/${CFG.repo}`);
      if(!r.permissions||!r.permissions.push)throw new Error("This token can't change "+CFG.repo+".");
      $("#login").close();
      const keep={};for(const k in files){if(files[k].edits)keep[k]=files[k].edits;delete files[k]}
      await loadSources();await open(cur.meta.name);
      for(const k in keep){if(!files[k])files[k]=await readFile(CFG.files.find(f=>f.name===k).path);files[k].edits=keep[k]}
      await open(cur.meta.name);
    }catch(err){localStorage.removeItem(TOKEN_KEY);$("#loginmsg").textContent=signinError(err)}
  });
  $("#save").addEventListener("click",async()=>{
    closePop();$("#save").disabled=true;status("Saving…");
    const clashes=[];let saved=0;
    for(const [name,F] of Object.entries(files)){
      const E=F.edits||{};if(!Object.keys(E).length)continue;
      const meta=CFG.files.find(f=>f.name===name);
      try{
        const L=await readFile(meta.path);
        const mine={};
        for(const [p,v] of Object.entries(E)){
          const path=p.split(".").map(k=>/^\d+$/.test(k)?+k:k), was=pick(F.data,path), now=pick(L.data,path);
          if(now!==was&&now!==v){clashes.push(meta.label+": "+p);continue}
          put(L.data,path,v);mine[p]=v;
        }
        if(!Object.keys(mine).length)continue;
        const body=JSON.stringify(L.data,null,2)+(L.nl?"\n":"");
        const r=await gh(`/repos/${CFG.repo}/contents/${meta.path}`,{method:"PUT",body:JSON.stringify({message:`Edit page text: ${meta.path} (via admin)`,content:b64enc(body),sha:L.sha,branch:CFG.branch})});
        F.data=L.data;F.sha=r.content.sha;F.nl=L.nl;
        for(const p in mine)delete F.edits[p];
        saved+=Object.keys(mine).length;
      }catch(err){status("Not saved: "+err.message);return}
    }
    await open(cur.meta.name);
    status(clashes.length?`Not saved, changed elsewhere since you opened it: ${clashes.join("; ")}. Copy your text, reload and edit again.`:saved?"Saved. The site updates in about a minute.":"");
  });

  // ---------- start ----------
  async function loadSources(){
    files.sources=files.sources||await readFile(CFG.files.find(f=>f.name==="sources").path);
    SRC=(files.sources.data.sources||[]).filter(s=>s.key).slice().sort((a,b)=>short(a.key).localeCompare(short(b.key)));
    REF={};files.sources.data.sources.forEach(s=>{if(s.key)REF[s.key]=s.reference||""});
    SRC.sort((a,b)=>short(a.key).localeCompare(short(b.key)));
    HARVARD=window.GWTText&&GWTText.harvard?GWTText.harvard(files.sources.data.sources):null;
  }
  (async function(){
    CFG=await (await fetch("fields.json",{cache:"no-cache"})).json();
    $("#file").innerHTML=CFG.files.map(f=>`<option value="${f.name}">${esc(f.label)}</option>`).join("");
    await loadSources();
    await open(location.hash.slice(1)||"plastics");
  })();
  window.GWTEditor={serialise,fillBox,files:()=>files};
})();
