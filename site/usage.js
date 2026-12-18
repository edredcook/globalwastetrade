// Visit counting with GoatCounter: no cookies, no personal data. The numbers are read on /admin/usage.html.
// Counting is off while SITE is empty, on any host other than globalwastetrade.org, on /admin/ pages,
// when the browser asks not to be tracked (Do Not Track or Global Privacy Control), and on a device
// where the "Don't count my visits" switch (Privacy section of terms.html, or the usage page) is on.
// Events: chart saves ("save:<chart>:<format>"), shares ("share:<chart>:<network>"), data downloads
// ("data:<format>") and clicks to other sites ("out:<host>").
(function(){
  var SITE="globalwastetrade";  // GoatCounter site code: SITE.goatcounter.com
  window.GWTUsage={site:SITE,endpoint:SITE?"https://"+SITE+".goatcounter.com/count":""};
  var live=/(^|\.)globalwastetrade\.org$/.test(location.hostname);
  var nav=window.navigator||{};
  var dnt=nav.doNotTrack==="1"||window.doNotTrack==="1"||nav.globalPrivacyControl===true;
  var skip=false;try{skip=localStorage.getItem("skipgc")==="t"}catch(e){}
  // The Privacy section's "Don't count my visits on this device" switch: the reader's own way to object,
  // stored as the same skipgc flag GoatCounter's script reads. With Do Not Track or GPC on, counting is already off.
  var opt=document.getElementById("gcoptout");
  if(opt){opt.checked=skip||dnt;opt.disabled=dnt;
    opt.addEventListener("change",function(){try{opt.checked?localStorage.setItem("skipgc","t"):localStorage.removeItem("skipgc")}catch(e){}});}
  // dlw=1: a hidden copy of the Explorer building one year of a Get the data file, not a visit
  if(!SITE||!live||dnt||skip||/^\/admin(\/|$)/.test(location.pathname)||/[?&]dlw=1/.test(location.search))return;

  // One path per page, whatever view the link carries: "/", "/explorer", "/plastics"…
  var path=function(){var p=location.pathname.replace(/\.html$/,"").replace(/\/index$/,"/");return p||"/"};
  window.goatcounter={path:path,no_events:true};
  var s=document.createElement("script");s.async=true;s.src="/vendor/goatcounter-count-2026-12.js";
  s.setAttribute("data-goatcounter",window.GWTUsage.endpoint);
  document.head.appendChild(s);

  var clean=function(v){return String(v||"").toLowerCase().replace(/[^a-z0-9._-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60)||"x"};
  var send=function(p){var gc=window.goatcounter;if(gc&&gc.count)gc.count({path:p,title:p,event:true})};
  var last="page";
  document.addEventListener("click",function(e){
    var t=e.target;if(!t||!t.closest)return;var el;
    if((el=t.closest("[data-gsave]")))return send("save:"+clean(el.dataset.gsave)+":"+clean(el.dataset.fmt));
    if((el=t.closest(".gwt-share .gs-net")))return send("share:"+clean(last)+":"+clean(el.dataset.net));
    if((el=t.closest(".gwt-share .gs-copy")))return send("share:"+clean(last)+":link");
    if((el=t.closest(".gwt-share .gs-more")))return send("share:"+clean(last)+":apps");
    if((el=t.closest(".gwt-pageshare .gps-copy")))return send("share:page:link");
    if((el=t.closest(".gwt-pageshare a.gps-net")))return send("share:page:"+clean(el.dataset.net));
    if((el=t.closest("[data-share]"))){last=el.dataset.share||"page";return}
    if((el=t.closest("#dlgo"))){var f=document.querySelector('#dlfmt [aria-pressed="true"]');return send("data:"+clean(f?f.dataset.f:"csv"))}
    if((el=t.closest("a[download]"))){if(/^(blob|data):/.test(el.getAttribute("href")||""))return;return send("data:"+clean((el.getAttribute("href")||"").split("/").pop()))}
    if((el=t.closest("a[href]"))&&el.host&&el.host!==location.host&&/^https?:$/.test(el.protocol)&&!el.closest(".gwt-share,.gwt-pageshare"))
      return send("out:"+clean(el.hostname.replace(/^www\./,"")));
  },true);
})();
