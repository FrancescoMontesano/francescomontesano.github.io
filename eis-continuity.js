/* B04 – same-tab public navigation only. No network, credentials, or persistent logging. */
(() => {
  'use strict';
  const bar = document.querySelector('.eis-public-crumb');
  if (!bar) return;
  const key = 'eisB04Return';
  const pendingKey = 'eis.b04.pending.v1';
  const base = new URL(/\/articles\/article-00[12]\.html$/i.test(location.pathname) ? '../' : './', location.href);
  const allowed = new Set(['index.html','insights.html','card.html','help.html','privacy.html','articles/article-001.html','articles/article-002.html'].map(p => new URL(p,base).href));
  allowed.add(base.href);
  const withoutHash = u => { const v = new URL(u); v.hash=''; return v.href; };
  const local = u => allowed.has(withoutHash(u));
  const button = document.createElement('button');
  button.type='button'; button.className='eis-return'; button.hidden=true;
  button.textContent='← Return'; button.setAttribute('aria-label','Return to previous location');
  bar.append(button);
  const state = () => history.state && typeof history.state==='object' ? history.state : {};
  const locationKey = () => location.href;
  let previous = null;
  let restoring = false;
  const snapshot = link => ({url:locationKey(), x:scrollX, y:scrollY, w:innerWidth, focus:link?.id || null});
  const write = data => { try { history.replaceState({...state(),[key]:data},''); return true; } catch { return false; } };
  const refresh = () => {
    const entry = state()[key];
    previous = entry?.from && entry.at===locationKey() && local(entry.from.url) ? entry.from : null;
    button.hidden = !previous;
  };
  const restore = snap => {
    if (!snap || snap.url!==locationKey() || restoring) return;
    restoring=true;
    const apply=()=>window.scrollTo({left:snap.x,top:snap.y,behavior:'instant'});
    requestAnimationFrame(()=>{apply();requestAnimationFrame(()=>{apply();restoring=false;});});
  };
  // A clicked cross-page link hands off a single short-lived navigation record.
  // No record is created for direct entry, external sites, new tabs or member login.
  try {
    const raw=sessionStorage.getItem(pendingKey);
    sessionStorage.removeItem(pendingKey);
    const p=raw&&JSON.parse(raw);
    if(p && Date.now()-p.time<15000 && p.to===locationKey() &&
       local(p.from.url) && (document.referrer ? withoutHash(document.referrer)===withoutHash(p.from.url) : location.protocol==='file:')){
      write({at:locationKey(),from:p.from});
    }
  } catch {}
  document.addEventListener('click', e => {
    const a=e.target.closest?.('a[href]');
    if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||
       a.hasAttribute('download')||(a.target&&a.target!=='_self'))return;
    let to;try{to=new URL(a.href)}catch{return;}
    if(!local(to.href)||to.href===locationKey())return;
    const from=snapshot(a);
    const same=withoutHash(to.href)===withoutHash(location.href);
    if(same && !/^#[\w-]+$/.test(to.hash))return;
    const prior=state()[key]||{};
    if(!write({...prior,at:from.url,restore:from}))return;
    if(same){
      const target=document.getElementById(to.hash.slice(1));
      if(!target)return;
      // Native pushState creates one explicit case-study history entry.
      try{history.pushState({...state(),[key]:{at:to.href,from}},'',to.href);}catch{return;}
      e.preventDefault();
      target.scrollIntoView({block:'start',behavior:'instant'});
      refresh();
    }else{
      try{sessionStorage.setItem(pendingKey,JSON.stringify({from,to:to.href,time:Date.now()}));}catch{}
    }
  });
  button.addEventListener('click',()=>{if(previous)history.back();});
  addEventListener('popstate',()=>{refresh();restore(state()[key]?.restore);});
  addEventListener('pageshow',e=>{refresh();if(e.persisted||performance.getEntriesByType('navigation')[0]?.type==='back_forward')restore(state()[key]?.restore);});
  addEventListener('hashchange',refresh);
  refresh();
})();
