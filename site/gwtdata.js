// Data files. Each is fetched with its content hash from data/manifest.json ("v", written by
// pipeline/build_versions.py), so a browser keeps it for a year and still gets a new version as soon
// as the data changes. On globalwastetrade.org the hashed copies come from d/ (served from data/ with
// a one-year cache header, see render.yaml); anywhere else, and for a file with no hash, from data/.
(function(){
  let LIVE=/(^|\.)globalwastetrade\.org$/.test(location.hostname);
  let man=null;
  const manifest=()=>man||(man=fetch("data/manifest.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).catch(e=>{man=null;throw e}));
  async function url(f){let v=null;try{v=((await manifest()).v||{})[f]}catch(e){}return v?(LIVE?"d/":"data/")+f+"?v="+v:"data/"+f}
  async function get(f){const u=await url(f);
    if(u.indexOf("?v=")<0)return fetch(u,{cache:"no-cache"});
    try{const r=await fetch(u);if(r.ok||!LIVE)return r}catch(e){if(!LIVE)throw e}
    LIVE=false;return fetch("data/"+f+"?v="+u.split("?v=")[1])}
  window.GWTData={manifest,url,fetch:get};
})();
