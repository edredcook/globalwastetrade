// About page text and sources, from content/about.json (edited at /admin).
GWTText.load("about").then(C=>{
  const T=GWTText;
  T.fill(C,document,{ol:"steps",dl:"rules"});
  document.getElementById("about-sources").innerHTML=(C.sources||[]).map(s=>{
    const u=s.link?` Available at: <a href="${T.esc(s.link)}" target="_blank" rel="noopener">${T.esc(s.link)}</a>${s.accessed?` (Accessed: ${T.esc(s.accessed)})`:""}.`:"";
    return `<li${s.anchor?` id="${T.esc(s.anchor)}"`:""}>${T.inline(s.reference)}${u}${s.used_for?`<span class="use">Used for: ${T.inline(s.used_for)}</span>`:""}</li>`;
  }).join("");
  if(location.hash){const t=document.getElementById(location.hash.slice(1));if(t)t.scrollIntoView()}
});
