// About page text, from content/about.json (edited at /admin).
GWTText.load("about").then(C=>{
  GWTText.fill(C);
  if(location.hash){const t=document.getElementById(location.hash.slice(1));if(t)t.scrollIntoView()}
});
