// AI data access: the page's text and the 'Copy AI prompt' text, from content/ai.json (edited at /admin),
// and the copy buttons here, in the AI band on Home and in the Data Explorer. data-copy holds the text to copy,
// "#prompt" for the prompt, or "#view" for the Data Explorer's prompt, which carries the selection (aiview.js).
// The Explorer sets GWTAIPage = {selection(), said(message)}.
(function(){
  if(/[?&]dlw=1(&|$)/.test(location.search))return;  // the hidden copies behind Get the data
  let A={};
  window.GWTAI=GWTText.load("ai").then(C=>{
    A={...C,prompt:C.prompt.replace("{terms}",()=>C.prompt_terms)};
    if(document.body.dataset.page==="ai"){
      GWTText.fill(A);
      if(location.hash){const t=document.getElementById(location.hash.slice(1));if(t)t.scrollIntoView()}
    }
    return A;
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
    const view=b.dataset.copy==="#view",prompt=b.dataset.copy==="#prompt";
    let text=prompt?A.prompt:b.dataset.copy;
    if(view)try{text=GWTAIV.text(A,GWTAIPage.selection())}catch(x){console.error(x);text=""}
    if(!text&&!view)return;
    const ok=!!text&&await copy(text),said=prompt&&b.parentNode.querySelector("[role=status]"),l=b.querySelector("span")||b;
    if(!b.dataset.label)b.dataset.label=l.textContent;
    l.textContent=ok?"Copied":"Not copied";b.classList.toggle("ok",ok);
    if(said)said.textContent=ok?A.prompt_done:"";
    if(view&&ok)GWTAIPage.said(A.prompt_done);
    clearTimeout(b._t);b._t=setTimeout(()=>{l.textContent=b.dataset.label;b.classList.remove("ok")},2500);
  });
})();
