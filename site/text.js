// Page text from site/content/*.json, which the admin editor (Pages CMS, /admin) writes.
// Text fields use a small Markdown subset: blank line = new paragraph, *italic*, **bold**,
// [link text](url), "### Heading {#anchor}", "1. " numbered and "- " bulleted lists, and
// "Term" + ": definition" lines for a definition list. [[source|note]] citations are left for
// stories.js. Plain HTML in a field is passed through as is.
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
  return {inline,paras,blocks,load,fill,pick,esc};
})();
