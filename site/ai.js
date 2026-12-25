// AI data access: the page's text and the 'Copy AI prompt' text, from content/ai.json (edited at /admin),
// and the copy buttons here and in the AI band on Home. data-copy holds the text to copy, or "#prompt" for the prompt.
(function(){
  let A={};
  window.GWTAI=GWTText.load("ai").then(C=>{
    A=C;
    if(document.body.dataset.page!=="landing"){
      GWTText.fill(C);
      if(location.hash){const t=document.getElementById(location.hash.slice(1));if(t)t.scrollIntoView()}
    }
    return C;
  });
  // browsers without the clipboard (or that refuse it) copy from a text box instead
  async function copy(s){
    try{await navigator.clipboard.writeText(s);return true}catch(e){}
    const t=document.createElement("textarea");t.value=s;t.readOnly=true;t.style.cssText="position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(t);t.select();t.setSelectionRange(0,s.length);
    let ok=false;try{ok=document.execCommand("copy")}catch(e){}
    t.remove();return ok;
  }
  document.addEventListener("click",async e=>{
    const b=e.target.closest&&e.target.closest("[data-copy]");if(!b)return;
    const prompt=b.dataset.copy==="#prompt",text=prompt?A.prompt:b.dataset.copy;if(!text)return;
    const ok=await copy(text),said=prompt&&b.parentNode.querySelector("[role=status]");
    if(!b.dataset.label)b.dataset.label=b.textContent;
    b.textContent=ok?"Copied":"Not copied";b.classList.toggle("ok",ok);
    if(said)said.textContent=ok?A.prompt_done:"";
    clearTimeout(b._t);b._t=setTimeout(()=>{b.textContent=b.dataset.label;b.classList.remove("ok")},2500);
  });
})();
