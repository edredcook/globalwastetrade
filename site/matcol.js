// One colour per material group, used wherever materials sit side by side, on every page.
// DARK suits the dark chart cards and the dark theme; LIGHT is the same hue, deepened for light backgrounds.
(function(){
  const DARK={"Plastic scrap":"#ff7a3d","Paper and card":"#6fa8e6","Metals":"#8fa3ad","Textiles":"#e08ab0","E-waste":"#7fbca7",
    "Glass":"#5cc3c6","Wood":"#b9804f","Slag and ash":"#b9a98f","Hazardous":"#f0b955","Animal and organic":"#8fc25c",
    "Ships for breaking":"#b79ae0","Refuse-derived fuel":"#c9be62","Rubber and tyres":"#c9d3d8","Batteries":"#d98c8c"};
  const LIGHT={"Plastic scrap":"#e0531f","Paper and card":"#3d7fc4","Metals":"#6b7f8a","Textiles":"#c2588f","E-waste":"#3f8f76",
    "Glass":"#24979a","Wood":"#8c5a2b","Slag and ash":"#93825f","Hazardous":"#c98a12","Animal and organic":"#5a9a2e",
    "Ships for breaking":"#7b5cb8","Refuse-derived fuel":"#9a8f2a","Rubber and tyres":"#46525a","Batteries":"#b05050"};
  // Short keys used by the Explorer and Trends
  const ALIAS={plastic:"Plastic scrap",plastics:"Plastic scrap",Plastics:"Plastic scrap",paper:"Paper and card",metals:"Metals",
    textiles:"Textiles",ewaste:"E-waste",batteries:"Batteries",glass:"Glass",wood:"Wood",slag:"Slag and ash",hazardous:"Hazardous",
    organic:"Animal and organic",ships:"Ships for breaking",rdf:"Refuse-derived fuel",rubber:"Rubber and tyres",tyres:"Rubber and tyres"};
  const isDark=()=>{const t=document.documentElement.dataset.theme;
    return t?t==="dark":!!(window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches)};
  // matCol(key, mode): key is a group name or short key; mode "dark" or "light", else follows the page theme
  window.matCol=(k,mode)=>{const n=ALIAS[k]||k,set=mode==="dark"||(mode!=="light"&&isDark())?DARK:LIGHT;return set[n]||"#9aa7ad"};
  window.MATCOLS={dark:DARK,light:LIGHT,alias:ALIAS};
})();
