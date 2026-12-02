// Page text from site/content/*.json, which the admin editor (Pages CMS, /admin) writes.
// Text fields use a small Markdown subset: blank line = new paragraph, *italic*, **bold**,
// [link text](url), "### Heading {#anchor}", "1. " numbered and "- " bulleted lists, and
// "Term" + ": definition" lines for a definition list. [[source|note]] citations are left for
// stories.js; harvard() turns "(Author, year)" citations into that form. Plain HTML in a field is passed through as is.
window.GWTText=(function(){
  const esc=s=>String(s).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  function link(t,u){
    const ext=/^https?:/.test(u), lic=/creativecommons\.org\/licenses/.test(u);
    return `<a href="${esc(u)}"${ext?` target="_blank" rel="noopener${lic?" license":""}"`:""}>${t}</a>`;
  }
  function inline(s){
    return String(s==null?"":s)
      .replace(/\*\*([^*]+)\*\*/g,"<b>$1</b>")
      .replace(/\*([^*\s][^*]*)\*/g,"<i>$1</i>")
      .replace(/\[([^\[\]]+)\]\(([^()\s]+)\)/g,(m,t,u)=>link(t,u));
  }
  const paras=s=>String(s==null?"":s).replace(/\r/g,"").split(/\n\s*\n/).map(p=>p.trim().replace(/\s*\n\s*/g," ")).filter(Boolean);
  function blocks(s,o={}){
    const cls=k=>o[k]?` class="${o[k]}"`:"";
    return String(s==null?"":s).replace(/\r/g,"").split(/\n\s*\n/).map(b=>b.trim()).filter(Boolean).map(b=>{
      const L=b.split("\n").map(x=>x.trim());
      let m=b.match(/^(#{2,4})\s+(.*?)(?:\s*\{#([\w-]+)\})?$/);
      if(m&&L.length===1){const n=m[1].length;return `<h${n}${m[3]?` id="${m[3]}"`:""}>${inline(m[2])}</h${n}>`}
      if(L.every(x=>/^\d+\.\s/.test(x)))return `<ol${cls("ol")}>${L.map(x=>`<li>${inline(x.replace(/^\d+\.\s+/,""))}</li>`).join("")}</ol>`;
      if(L.every(x=>/^[-*]\s/.test(x)))return `<ul${cls("ul")}>${L.map(x=>`<li>${inline(x.replace(/^[-*]\s+/,""))}</li>`).join("")}</ul>`;
      if(L.length>1&&L.length%2===0&&L.every((x,i)=>(i%2===1)===/^:\s/.test(x))){
        let h="";for(let i=0;i<L.length;i+=2)h+=`<div><dt>${inline(L[i])}</dt><dd>${inline(L[i+1].replace(/^:\s+/,""))}</dd></div>`;
        return `<dl${cls("dl")}>${h}</dl>`;
      }
      return `<p>${inline(L.join(" "))}</p>`;
    }).join("");
  }
  const cache={};
  function load(name){
    return cache[name]||(cache[name]=fetch(`content/${name}.json`,{cache:"no-cache"}).then(r=>{if(!r.ok)throw new Error(name);return r.json()}));
  }
  // fill [data-t="a.b"] with plain text and [data-md="a.b"] with Markdown from one content file
  const pick=(o,k)=>k.split(".").reduce((v,p)=>v==null?v:v[p],o);
  function fill(C,root=document,o={}){
    root.querySelectorAll("[data-t]").forEach(el=>{const v=pick(C,el.dataset.t);if(v!=null)el.textContent=v});
    root.querySelectorAll("[data-md]").forEach(el=>{const v=pick(C,el.dataset.md);if(v!=null)el.innerHTML=blocks(v,o)});
  }
  // Harvard in-text citations, matched to Story sources by first author and year:
  // "(Baldé et al., 2022)", "(Baldé et al., 2022, p. 12; UNEP, 1989)" and "Baldé et al. (2022)"
  // become [[code]] or [[code|note]]. Text that matches no source, or more than one, is left as typed.
  const YR="(?:1[89]|20)\\d{2}";
  const norm=s=>String(s).replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/&/g," and ").replace(/[^a-z0-9 ]+/g," ").replace(/\s+/g," ").trim();
  function harvard(sources){
    const S=[];
    (sources||[]).forEach(r=>{
      const m=String(r.reference||"").match(new RegExp(`^(.+?)\\s*\\((${YR})[a-z]?\\)`));
      if(!r.key||!m)return;
      const etal=/,?\s*et al\.?$/.test(m[1]), A=m[1].replace(/,?\s*et al\.?$/,"").trim();
      const e={key:r.key,y:m[2]};
      const sn=[...A.matchAll(/(?:^|,\s*|\s+and\s+)([^,]+?),\s*(?:[A-Z][a-z]?\.\s*-?)+(?=,|\s+and\s|$)/g)].map(x=>x[1].trim());
      if(/^[^,]+,\s*[A-Z][a-z]?\./.test(A)&&sn.length){
        e.first=norm(sn[0]);e.second=sn[1]&&norm(sn[1]);e.n=etal?3:sn.length;
        e.cite=(e.n===1?sn[0]:e.n===2?`${sn[0]} and ${sn[1]}`:`${sn[0]} et al.`)+", "+e.y;
      }else{
        const inner=(A.match(/\(([^()]+)\)/)||[])[1], bare=A.replace(/\s*\([^()]*\)/g,"");
        e.orgs=[A,bare,inner].filter(Boolean).map(norm);
        e.cite=(inner||bare)+(etal?" et al.":"")+", "+e.y;
      }
      S.push(e);
    });
    function find(name,y){
      const raw=String(name).replace(/,?\s*\bet al\b\.?/,""), te=raw!==String(name), t=norm(raw);
      const parts=raw.split(/\s*,\s*|\s+(?:and|&|&amp;)\s+/).map(norm).filter(Boolean);
      let c=S.filter(e=>e.y===y&&(e.orgs?e.orgs.includes(t):e.first===parts[0]));
      if(c.length>1)c=c.filter(e=>!e.orgs&&(te||parts.length>2?e.n>=3:parts.length===2?e.n===2&&e.second===parts[1]:e.n===1));
      return c.length===1?c[0]:null;
    }
    const tag=(e,note)=>`[[${e.key}${note?"|"+note.trim():""}]]`;
    const PAREN=new RegExp(`\\s*\\(([^()]*?\\b${YR}[a-z]?\\b[^()]*)\\)`,"g");
    const PART=new RegExp(`^(.+?),?\\s+(${YR})(?:\\s*[,:]\\s*(.+))?$`);
    const NARR=new RegExp(`\\s\\((${YR})(?:\\s*[,:]\\s*([^()]+))?\\)`,"g");
    function convert(txt){
      txt=String(txt==null?"":txt).replace(PAREN,(m,body)=>{
        let out="";
        for(const part of body.split(/\s*;\s*/)){
          const p=part.trim().match(PART), e=p&&find(p[1],p[2]);
          if(!e)return m;
          out+=tag(e,p[3]);
        }
        return out;
      });
      return txt.replace(NARR,(m,y,note,off,all)=>{
        const w=all.slice(Math.max(0,off-200),off).replace(/<[^>]*>/g," ").split(/\s+/).filter(Boolean).slice(-10);
        for(let i=0;i<w.length;i++){
          if(!/^[A-Z\u00C0-\u00DE]/.test(w[i]))continue;
          const e=find(w.slice(i).join(" "),y);
          if(e)return tag(e,note);
        }
        return m;
      });
    }
    convert.sources=S;
    return convert;
  }
  return {inline,paras,blocks,load,fill,pick,esc,harvard};
})();
