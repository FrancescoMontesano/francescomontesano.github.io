/* Montesano public B06 — on-demand reading only. No clipboard, tracking, or external AI. */
(() => {
 'use strict';
 function init(){
  if(document.getElementById('eis-sas-host'))return;
  const bar=document.querySelector('.eis-public-crumb');
  const navigation=document.getElementById('eis-site-menu');
  if(!bar)return;
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  const button=(text,fn)=>{const n=make('button',text);n.type='button';n.addEventListener('click',fn);return n;};
  const host=make('div');host.id='eis-sas-host';
  const panel=make('section');panel.id='eis-sas-panel';panel.hidden=true;panel.setAttribute('aria-label','Accessibility');
  const toggle=button('',()=>panel.hidden?open():close());toggle.id='eis-sas-toggle';
  toggle.setAttribute('aria-label','Accessibility');toggle.setAttribute('aria-controls',panel.id);toggle.setAttribute('aria-expanded','false');toggle.title='Accessibility';
  toggle.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="4.5" r="2"/><path d="M4 8.5 12 10l8-1.5M12 10v5m0 0-4.5 6m4.5-6 4.5 6"/></svg>';
  const head=make('div','','sas-head');head.append(make('strong','Accessibility'));
  const actions=make('div','','sas-actions'), playback=make('div','','sas-playback');playback.hidden=true;
  const status=make('p','','sas-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const settings=make('details');settings.append(make('summary','Reading settings'));
  const voice=make('select');voice.id='eis-sas-voice';const vl=make('label','Device voice');vl.htmlFor=voice.id;
  const rate=make('select');rate.id='eis-sas-rate';const rl=make('label','Reading speed');rl.htmlFor=rate.id;
  for(const n of [.75,1,1.25,1.5,1.75])rate.append(new Option(n+'×',String(n),false,n===1));
  const size=make('select');size.id='eis-text-size';const sl=make('label','Text size');sl.htmlFor=size.id;
  const scales=[75,85,100,125,150,175,200];
  for(const n of scales)size.append(new Option(n===100?'100% — Default':n+'%',String(n),false,n===100));
  // Session-only local preference; no tracking or transmission.
  const sizeKey='montesano.public.text-size';
  try{const saved=Number(sessionStorage.getItem(sizeKey));if(scales.includes(saved))size.value=String(saved);}catch{}
  settings.append(sl,size,vl,voice,rl,rate);
  const synth=window.speechSynthesis;
  const supported=!!(synth&&window.SpeechSynthesisUtterance);
  let selected='',run=0,active=false,paused=false,current=null;
  const say=t=>status.textContent=t;
  const element=n=>n?.nodeType===1?n:n?.parentElement;
  const excluded=n=>{const e=element(n);return !e||!!e.closest('#eis-sas-host,input,textarea,select,[contenteditable],script,style,noscript,template,[data-sas-private]');};
  function selectionIn(d){
   try{const s=d.getSelection();if(!s||s.isCollapsed||excluded(s.anchorNode)||excluded(s.focusNode))return '';
    return s.toString().trim();}catch{return '';}
  }
  function capture(){
   // The intro is same-origin and decorative. No child UI or messages are needed.
   const own=selectionIn(document);
   if(own)return own;
   try{const frame=document.getElementById('montesano-ripple-frame');if(frame&&document.activeElement===frame&&frame.contentDocument)return selectionIn(frame.contentDocument);}catch{}
   return '';
  }
  function pageText(){
   const main=document.querySelector('main')||document.body;
   const walk=document.createTreeWalker(main,NodeFilter.SHOW_TEXT);let n;const parts=[];
   while((n=walk.nextNode())){
    const e=element(n);
    if(excluded(n)||e.closest('button,nav,header,footer,[hidden],[aria-hidden=true],dialog:not([open])'))continue;
    if(!e.getClientRects().length||getComputedStyle(e).visibility!=='visible')continue;
    const t=n.textContent.replace(/\s+/g,' ').trim();if(t)parts.push(t);
   }
   return parts.join(' ');
  }
  const voices=()=>supported?synth.getVoices().filter(v=>v.localService):[];
  function loadVoices(){
   const old=voice.value;voice.replaceChildren(new Option('Device default',''));
   for(const v of voices())voice.append(new Option(v.name+' · '+v.lang,v.voiceURI));
   if([...voice.options].some(v=>v.value===old))voice.value=old;
  }
  function refresh(){
   if(!active && playback.contains(document.activeElement) && !panel.hidden)readPage.focus({preventScroll:true});
   playback.hidden=!active;pause.textContent=paused?'Resume':'Pause';
   const description=panel.hidden?'Accessibility':(active?'Close accessibility and stop reading':'Close accessibility');
   toggle.title=description;toggle.setAttribute('aria-label',description);
  }
  function stop(notify=true){
   run++;if(active&&supported){try{synth.cancel();}catch{}}
   active=false;paused=false;current=null;refresh();if(notify)say('Reading stopped.');
  }
  function start(text){
   if(!supported){say('Read-aloud is unavailable in this browser. Device accessibility tools remain available.');return;}
   if(!text){say('Select text first, or choose Read page.');return;}
   const list=voices(), lang=document.documentElement.lang||'en-CA';
   const v=list.find(v=>v.voiceURI===voice.value)||list.find(v=>v.lang.toLowerCase()===lang.toLowerCase())||list.find(v=>v.lang.slice(0,2)===lang.slice(0,2))||list[0];
   if(!v){say('No device-local voice is available. Check device speech settings.');return;}
   stop(false);const token=++run;
   const textClean=text.replace(/\s+/g,' ').trim(), limited=textClean.length>20000;
   const chunks=textClean.slice(0,20000).match(/.{1,180}(?:\s|$)|.{1,180}/g)||[];
   let i=0;active=true;paused=false;say(limited?'Reading first 20,000 characters.':'Reading aloud.');refresh();
   function next(){
    if(token!==run||!active)return;
    if(i===chunks.length){active=false;paused=false;current=null;say(limited?'First portion finished. Select the next passage.':'Reading finished.');refresh();return;}
    const u=new SpeechSynthesisUtterance(chunks[i++]);current=u;u.voice=v;u.lang=v.lang;u.rate=Number(rate.value)||1;
    u.onend=next;u.onerror=()=>{if(token===run){stop(false);say('Speech unavailable or interrupted.');}};
    try{synth.speak(u);}catch{stop(false);say('Speech could not start.');}
   }
   next();
  }
  const readSelection=button('Read selection',()=>start(capture()||selected));
  const readPage=button('Read page',()=>start(pageText()));
  const pause=button('Pause',()=>{if(!active)return;try{if(paused){synth.resume();paused=false;say('Reading aloud.');}else{synth.pause();paused=true;say('Paused.');}refresh();}catch{stop(false);say('Speech interrupted.');}});
  const stopButton=button('Stop',()=>stop());
  actions.append(readSelection,readPage);playback.append(pause,stopButton);
  panel.append(head,actions,playback,settings,status);host.append(toggle,panel);
  // Keep the two right-side controls together even when the breadcrumb wraps.
  const navActions=make('div','','eis-public-actions');
  bar.append(navActions);
  // Help is a separate navigation option, never an accessibility-menu command.
  if(!/\/help\.html$/i.test(location.pathname)){
   const help=make('a','Help','eis-public-help-link');
   help.href=new URL(/\/articles\//i.test(location.pathname)?'../help.html':'help.html',location.href).href;
   help.setAttribute('aria-label','Help');
   navActions.append(help);
  }
  navActions.append(host);
  function position(){
   if(panel.hidden)return;
   const vv=window.visualViewport;
   const layoutWidth=document.documentElement.clientWidth||window.innerWidth;
   const viewLeft=vv?.offsetLeft||0,viewTop=vv?.offsetTop||0;
   const viewWidth=vv?.width||layoutWidth,viewHeight=vv?.height||window.innerHeight;
   const viewRight=viewLeft+viewWidth,viewBottom=viewTop+viewHeight;
   const gap=8, width=Math.min(272,Math.max(0,viewWidth-gap*2));
   const r=toggle.getBoundingClientRect(), b=bar.getBoundingClientRect();
   // Clamp the complete panel to the visible viewport, even if a control wraps.
   const rightEdge=Math.min(viewRight-gap,Math.max(viewLeft+gap+width,r.right));
   panel.style.width=width+'px';
   panel.style.maxWidth=width+'px';
   panel.style.setProperty('--sas-panel-right',Math.max(0,layoutWidth-rightEdge)+'px');
   const belowStart=Math.max(viewTop+gap,b.bottom+4);
   const below=Math.max(0,viewBottom-gap-belowStart);
   const above=Math.max(0,b.top-4-viewTop-gap);
   const preferred=Math.min(370,Math.round(viewHeight*.65));
   const useBelow=below>=Math.min(180,preferred)||below>=above;
   const available=useBelow?below:above;
   const maxHeight=Math.min(preferred,available);
   panel.style.maxHeight=maxHeight+'px';
   const h=panel.getBoundingClientRect().height;
   const y=useBelow?belowStart:b.top-h-4;
   panel.style.setProperty('--sas-panel-top',Math.max(viewTop+gap,Math.min(y,viewBottom-gap-h))+'px');
  }
  function applyTextSize(){
   // Compute unmodified sizes first, then scale text rather than artwork or layout.
   const previous=document.querySelectorAll('[data-montesano-text-size]');
   for(const n of previous){n.removeAttribute('data-montesano-text-size');n.style.removeProperty('--montesano-original-font');}
   const factor=Number(size.value)/100;
   if(factor===1){position();return;}
   const nodes=[...document.querySelectorAll('main *,footer *,.eis-public-crumb *')].filter(n=>{
    if(n.closest('svg,script,style,template,canvas,[aria-hidden="true"],.film-sr-only'))return false;
    if(n.matches('button,label,select,input,textarea,p,h1,h2,h3,h4,h5,h6,summary,li,a,figcaption'))return true;
    return [...n.childNodes].some(c=>c.nodeType===Node.TEXT_NODE&&c.textContent.trim());
   });
   const bases=nodes.map(n=>parseFloat(getComputedStyle(n).fontSize));
   for(let i=0;i<nodes.length;i++){
    const n=nodes[i],base=bases[i];
    if(!Number.isFinite(base)||base<=0)continue;
    n.style.setProperty('--montesano-original-font',(base*factor)+'px');
    n.setAttribute('data-montesano-text-size','');
   }
   position();
  }
  size.addEventListener('change',()=>{
   try{sessionStorage.setItem(sizeKey,size.value);}catch{}
   applyTextSize();
  });
  let textSizeQueued=false;
  function scheduleTextSize(){if(!textSizeQueued){textSizeQueued=true;requestAnimationFrame(()=>{textSizeQueued=false;applyTextSize();});}}
  window.addEventListener('resize',scheduleTextSize,{passive:true});
  applyTextSize();
  function open(){
   if(navigation?.open)navigation.open=false;
   selected=capture()||selected;panel.hidden=false;toggle.setAttribute('aria-expanded','true');loadVoices();refresh();
   if(!supported)say('Use device accessibility tools; browser read-aloud is unavailable.');
   position();(supported?readSelection:toggle).focus({preventScroll:true});
  }
  function close(focus=true){
   if(active)stop(false);
   panel.hidden=true;toggle.setAttribute('aria-expanded','false');settings.open=false;selected='';say('');refresh();
   if(focus!==false)toggle.focus({preventScroll:true});
  }
  navigation?.addEventListener('toggle',()=>{if(navigation.open&&!panel.hidden)close(false);});
  toggle.addEventListener('pointerdown',()=>{if(panel.hidden)selected=capture();});
  readSelection.addEventListener('pointerdown',()=>{const s=capture();if(s)selected=s;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();close();}});
  // Native browser context menus remain untouched.
  window.addEventListener('scroll',position,{passive:true});window.addEventListener('resize',position);
  if('ResizeObserver'in window){const observer=new ResizeObserver(position);observer.observe(panel);observer.observe(bar);}
  window.visualViewport?.addEventListener('resize',position);
  window.visualViewport?.addEventListener('scroll',position);
  settings.addEventListener('toggle',position);
  if(supported){loadVoices();synth.addEventListener?.('voiceschanged',loadVoices);}
  else {readSelection.disabled=readPage.disabled=voice.disabled=rate.disabled=true;}
  window.addEventListener('pagehide',()=>{stop(false);panel.hidden=true;toggle.setAttribute('aria-expanded','false');selected='';refresh();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stop(false);});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
