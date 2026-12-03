/* Swipe between the top-nav pages on touch screens, like turning the pages of a book.
   Swipe left for the next page, right for the previous one. Gestures that start on a map,
   chart, control, pop-up or anything that scrolls sideways are left alone. Loaded in <head>
   so the incoming page can finish the turn before it is first painted. */
(function(){
  "use strict";
  var KEY="gwt-turn", root=document.documentElement;
  var reduce=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  var touchy=window.matchMedia&&matchMedia("(any-pointer: coarse)").matches;

  var css=[
    ".gwt-turn{position:fixed;top:0;bottom:0;left:0;width:100vw;z-index:90;pointer-events:none;background:#13212a;color:#f2f5f6;display:flex;align-items:center;box-shadow:0 0 28px rgba(0,0,0,.35);will-change:transform;contain:strict}",
    ".gwt-turn[hidden]{display:none}",
    ".gwt-turn.next{justify-content:flex-start}.gwt-turn.prev{justify-content:flex-end}",
    ".gwt-turn b{font:800 clamp(22px,4.2vw,34px)/1.1 \"Archivo\",\"Arial Narrow\",system-ui,sans-serif;font-stretch:85%;padding:0 28px;white-space:nowrap;opacity:.95}",
    ".gwt-turn.end{background:transparent;box-shadow:none}",
    ".gwt-turn.anim{transition:transform .22s cubic-bezier(.3,.7,.3,1)}",
    "html.gwt-in::before{content:\"\";position:fixed;inset:0;z-index:91;background:#13212a}",
    ".gwt-dots{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:92;display:flex;gap:7px;padding:6px 9px;border-radius:999px;background:rgba(19,33,42,.72);pointer-events:none;opacity:0;transition:opacity .4s}",
    ".gwt-dots.on{opacity:1;transition-duration:.12s}",
    ".gwt-dots i{width:6px;height:6px;border-radius:50%;background:#f2f5f6;opacity:.4}",
    ".gwt-dots i.cur{opacity:1;transform:scale(1.25)}",
    "@media (prefers-reduced-motion:reduce){.gwt-turn.anim,.gwt-dots{transition:none}}",
    "@media print{.gwt-turn,.gwt-dots{display:none!important}}"
  ].join("");
  var st=document.createElement("style");st.textContent=css;(document.head||root).appendChild(st);

  // Arriving from a swipe: cover the page now, slide the cover away once the page is ready.
  var arriving=null;
  try{arriving=JSON.parse(sessionStorage.getItem(KEY)||"null");sessionStorage.removeItem(KEY)}catch(e){}
  if(arriving&&(Date.now()-arriving.t>8000||arriving.to!==location.pathname))arriving=null;
  if(arriving&&!reduce)root.classList.add("gwt-in");

  function ready(fn){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",fn);else fn()}

  ready(function(){
    var links=[].slice.call(document.querySelectorAll("nav.top a[href]"));
    var cur=-1;
    links.forEach(function(a,i){if(a.getAttribute("aria-current")==="page")cur=i});
    var cover=document.createElement("div");cover.className="gwt-turn";cover.hidden=true;cover.setAttribute("aria-hidden","true");
    var label=document.createElement("b");cover.appendChild(label);
    document.body.appendChild(cover);
    var W=function(){return window.innerWidth||root.clientWidth};
    var place=function(dir,frac){ // dir 1 = next (enters from the right), -1 = previous (from the left)
      cover.style.transform="translate3d("+(dir*(1-frac)*100)+"%,0,0)";
    };

    if(root.classList.contains("gwt-in")){
      cover.className="gwt-turn "+(arriving.dir>0?"next":"prev");cover.hidden=false;place(arriving.dir,1);
      if(links[cur])label.textContent=arriving.dir>0?links[cur].textContent+" \u203a":"\u2039 "+links[cur].textContent;
      root.classList.remove("gwt-in");
      var done=false,finish=function(){if(done)return;done=true;cover.hidden=true;cover.className="gwt-turn"};
      requestAnimationFrame(function(){requestAnimationFrame(function(){
        cover.classList.add("anim");cover.style.transform="translate3d("+(-arriving.dir*100)+"%,0,0)";
        cover.addEventListener("transitionend",finish,{once:true});setTimeout(finish,600);
      })});
    }
    window.addEventListener("pageshow",function(e){if(e.persisted){cover.hidden=true;cover.className="gwt-turn";root.classList.remove("gwt-in");busy=false}});

    if(cur<0||links.length<2)return;

    var dots=null,dotTimer=0;
    if(touchy){
      dots=document.createElement("div");dots.className="gwt-dots";dots.setAttribute("aria-hidden","true");
      links.forEach(function(a,i){var d=document.createElement("i");if(i===cur)d.className="cur";dots.appendChild(d)});
      document.body.appendChild(dots);
    }
    var showDots=function(ms){if(!dots)return;dots.classList.add("on");clearTimeout(dotTimer);if(ms)dotTimer=setTimeout(function(){dots.classList.remove("on")},ms)};
    if(dots)setTimeout(function(){showDots(1800)},arriving?250:600);

    var SKIP="svg,canvas,video,audio,iframe,input,select,textarea,button,label,summary,[contenteditable],[role=slider],[role=dialog],[role=menu],[data-noswipe]";
    var blocked=function(el){
      if(el&&el.nodeType!==1)el=el.parentElement;
      if(!el||!el.closest)return true;
      var hit=el.closest(SKIP);
      if(hit&&!hit.matches("svg[data-swipe]"))return true;                 // a picture-only svg can opt in
      for(var n=el;n&&n!==document.body&&n!==root;n=n.parentElement){
        var cs=getComputedStyle(n);
        if(cs.position==="fixed")return true;                              // pop-ups, menus, sheets, full-screen map
        var ta=cs.touchAction;if(ta&&ta!=="auto"&&ta!=="manipulation")return true; // element handles its own gestures
        if((cs.overflowX==="auto"||cs.overflowX==="scroll")&&n.scrollWidth>n.clientWidth+1)return true;
      }
      return false;
    };

    var g=null,busy=false,prefetched={};
    var prefetch=function(href){if(prefetched[href])return;prefetched[href]=1;var l=document.createElement("link");l.rel="prefetch";l.href=href;document.head.appendChild(l)};

    document.addEventListener("touchstart",function(e){
      g=null;
      if(busy||e.touches.length!==1)return;
      var t=e.touches[0],w=W();
      if(t.clientX<18||t.clientX>w-18)return;                              // leave the screen edges to the browser
      if(window.visualViewport&&visualViewport.scale>1.02)return;          // zoomed in: one finger pans the page
      if(root.classList.contains("fslock")||document.fullscreenElement||document.webkitFullscreenElement)return;
      var sel=window.getSelection&&getSelection();if(sel&&!sel.isCollapsed&&String(sel).trim())return;
      if(blocked(e.target))return;
      g={x:t.clientX,y:t.clientY,t:Date.now(),lock:0,dx:0};
    },{passive:true});

    document.addEventListener("touchmove",function(e){
      if(!g||g.lock<0)return;
      if(e.touches.length!==1){cancel();return}
      var t=e.touches[0],dx=t.clientX-g.x,dy=t.clientY-g.y;
      if(!g.lock){
        if(Math.abs(dx)<10&&Math.abs(dy)<10)return;
        if(Math.abs(dx)<Math.abs(dy)*1.6){g.lock=-1;return}                  // mostly vertical: a normal scroll
        g.lock=1;g.dir=dx<0?1:-1;g.to=links[cur+g.dir]||null;
        cover.className="gwt-turn "+(g.dir>0?"next":"prev")+(g.to?"":" end");
        label.textContent=g.to?(g.dir>0?g.to.textContent+" ›":"‹ "+g.to.textContent):"";
        cover.hidden=false;showDots(0);
        if(g.to)prefetch(g.to.href);
      }
      if(e.cancelable)e.preventDefault();
      if((dx<0?1:-1)!==g.dir)dx=0;                                         // dragged back past the start
      g.dx=dx;
      var frac=Math.min(1,Math.abs(dx)/(W()*.75));
      if(!g.to)frac=Math.min(.04,frac*.15);                               // first or last page: a small give
      if(reduce&&g.to)frac=.18;                                            // no motion: just show where it goes
      place(g.dir,frac);
    },{passive:false});

    var cancel=function(){
      if(!g||g.lock<1){g=null;return}
      var dir=g.dir;g=null;showDots(900);
      if(reduce){cover.hidden=true;return}
      cover.classList.add("anim");place(dir,0);
      var hide=function(){cover.hidden=true;cover.classList.remove("anim")};
      cover.addEventListener("transitionend",hide,{once:true});setTimeout(hide,400);
    };

    document.addEventListener("touchend",function(){
      if(!g||g.lock<1){g=null;return}
      var adx=Math.abs(g.dx),dt=Math.max(1,Date.now()-g.t),w=W();
      var go=g.to&&(adx>Math.min(140,w*.25)||(adx>60&&adx/dt>.45));
      if(!go){cancel();return}
      var to=g.to,dir=g.dir;g=null;busy=true;
      try{sessionStorage.setItem(KEY,JSON.stringify({dir:dir,to:new URL(to.href,location.href).pathname,t:Date.now()}))}catch(e){}
      var nav=function(){location.href=to.href};
      if(reduce){nav();return}
      cover.classList.add("anim");place(dir,1);
      var gone=false,once=function(){if(!gone){gone=true;nav()}};
      cover.addEventListener("transitionend",once,{once:true});setTimeout(once,320);
    });
    document.addEventListener("touchcancel",cancel);
  });
})();
