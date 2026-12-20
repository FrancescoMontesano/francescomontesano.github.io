/* B08.6 — same-tab public navigation, exact return location. No network or persistent logging. */
(() => {
  'use strict';
  const bar = document.querySelector('.eis-public-crumb');
  if (!bar) return;
  const key = 'eisB04Return', pendingKey = 'eis.b04.pending.v1';
  const base = new URL('.', document.currentScript?.src || new URL(/\/articles\//i.test(location.pathname) ? '../' : './', location.href));
  const home = new URL('index.html', base);
  const pages = new Set(['index.html','insights.html','professional-background.html','card.html','help.html','privacy.html',
    'article-001.html','article-002.html','articles/article-001.html','articles/article-002.html'].map(p=>new URL(p,base).href));
  const page = value => { try {
    const u = new URL(value, location.href); u.hash=''; u.search='';
    return u.href===base.href ? home.href : u.href;
  } catch { return ''; } };
  const local = value => pages.has(page(value));
  const locationKey = () => location.href;
  const equivalent = (a,b) => { try {
    const x=new URL(a), y=new URL(b);
    return page(x.href)===page(y.href) && x.search===y.search && x.hash===y.hash;
  } catch { return false; } };
  const state = () => history.state && typeof history.state==='object' ? history.state : {};
  const write = data => { try { history.replaceState({...state(),[key]:data},''); return true; } catch { return false; } };
  const validSnap = s => s && local(s.url) && Number.isFinite(s.x) && Number.isFinite(s.y);
  const button = document.createElement('button');
  button.type='button'; button.className='eis-return'; button.textContent='← Return';
  button.setAttribute('aria-label','Return to previous location');
  button.style.minHeight='44px'; button.style.flexShrink='0';
  bar.append(button);
  let previous=null, restoreGeneration=0, goingBack=false;
  const refresh = () => {
    const entry=state()[key];
    previous=entry && equivalent(entry.at,locationKey()) && validSnap(entry.from) ? entry.from : null;
    button.disabled=!previous;
    button.title=previous?'Return to previous location':'No previous website location';
    button.style.opacity=previous?'1':'.55';
    button.style.cursor=previous?'pointer':'default';
    button.setAttribute('aria-disabled',String(!previous));
    goingBack=false;
  };
  const snapshot = link => {
    const s={url:locationKey(),x:scrollX,y:scrollY};
    if(link && !bar.contains(link) && link.getClientRects().length) {
      const matches=[...document.querySelectorAll('a[href]')].filter(a=>a.href===link.href);
      s.anchor={href:link.href,index:matches.indexOf(link),top:link.getBoundingClientRect().top};
    }
    return s;
  };
  function restore(snap) {
    if(!validSnap(snap)||!equivalent(snap.url,locationKey()))return;
    const generation=++restoreGeneration;
    const apply=()=>{
      if(generation!==restoreGeneration)return;
      let y=snap.y;
      if(snap.anchor) {
        const a=[...document.querySelectorAll('a[href]')].filter(a=>a.href===snap.anchor.href)[snap.anchor.index];
        if(a?.getClientRects().length)y=scrollY+a.getBoundingClientRect().top-snap.anchor.top;
      }
      window.scrollTo({left:snap.x,top:Math.max(0,y),behavior:'instant'});
    };
    requestAnimationFrame(()=>{apply();requestAnimationFrame(apply);});
    // The intro iframe and web font can adjust the layout after the history traversal.
    for(const delay of [100,350,850])setTimeout(apply,delay);
  }
  for(const event of ['pointerdown','touchstart','wheel','keydown'])addEventListener(event,()=>{restoreGeneration++;},{capture:true,passive:true});
  const measure=()=>document.documentElement.style.setProperty('--eis-return-bar-height',Math.ceil(bar.getBoundingClientRect().height)+'px');
  const style=document.createElement('style');
  style.textContent='body.eis-public-navigation [id]{scroll-margin-top:calc(var(--eis-return-bar-height,60px) + 12px)} .eis-public-crumb .eis-return:disabled{color:#315b55;background:transparent;border-color:transparent}';
  document.head.append(style);
  measure(); if('ResizeObserver' in window)new ResizeObserver(measure).observe(bar);
  addEventListener('resize',measure,{passive:true});
  // Cross-document handoff, restricted to the same tab and public page allowlist.
  try {
    const raw=sessionStorage.getItem(pendingKey), p=raw&&JSON.parse(raw);
    if(p && Date.now()-p.time<60000 && equivalent(p.to,locationKey()) && validSnap(p.from)) {
      const nav=performance.getEntriesByType('navigation')[0];
      if(nav?.type!=='back_forward' && nav?.type!=='reload' && (!document.referrer || page(document.referrer)===page(p.from.url) || new URL(document.referrer).href===base.href))
        write({at:locationKey(),from:p.from});
      sessionStorage.removeItem(pendingKey);
    } else if(p && Date.now()-p.time>=60000)sessionStorage.removeItem(pendingKey);
  } catch {}
  // Preserve the same entry when a user clicks a link to their current location.
  document.addEventListener('click',e=>{
    const a=e.target.closest?.('a[href]');
    if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||
       a.hasAttribute('download')||(a.target&&a.target.toLowerCase()!=='_self'))return;
    let to;try{to=new URL(a.href,location.href)}catch{return;}
    if(!local(to.href))return;
    const from=snapshot(a);
    const same=page(to.href)===page(location.href) && to.search===location.search;
    if(same){
      let id;try{id=decodeURIComponent(to.hash.slice(1))}catch{return;}
      const target=id?document.getElementById(id):document.documentElement;
      if(!target)return;
      const destination=id ? Math.max(0,scrollY+target.getBoundingClientRect().top-bar.getBoundingClientRect().height-12):0;
      if(equivalent(to.href,from.url)&&Math.abs(destination-scrollY)<4){e.preventDefault();return;}
      const prior=state()[key]||{};
      if(!write({...prior,at:from.url,restore:from}))return;
      try{history.pushState({...state(),[key]:{at:to.href,from}},'',to.href);}catch{return;}
      e.preventDefault();
      for(let p=target;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
      target.scrollIntoView({block:'start',behavior:'instant'});
      if(!id)window.scrollTo({left:0,top:0,behavior:'instant'});
      refresh();
    }else{
      const prior=state()[key]||{};
      if(!write({...prior,at:from.url,restore:from}))return;
      try{sessionStorage.setItem(pendingKey,JSON.stringify({from,to:to.href,time:Date.now()}));}catch{}
    }
  });
  button.addEventListener('click',()=>{if(previous&&!goingBack){goingBack=true;history.back();}});
  addEventListener('popstate',()=>{refresh();restore(state()[key]?.restore);});
  addEventListener('pageshow',e=>{
    refresh();
    const type=performance.getEntriesByType('navigation')[0]?.type;
    if(e.persisted||type==='back_forward'){restore(state()[key]?.restore);return;}
    if(type==='reload'||!location.hash)return;
    let target;try{target=document.getElementById(decodeURIComponent(location.hash.slice(1)));}catch{return;}
    if(target){
      for(let p=target;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
      requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'instant'}));
    }
  });
  addEventListener('hashchange',refresh);
  refresh();
})();
