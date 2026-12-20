/* Montesano public B05 — on-demand reading only. No clipboard, tracking, or external AI. */
(() => {
 'use strict';
 function init(){
  if(document.getElementById('eis-sas-host'))return;
  const bar=document.querySelector('.eis-public-crumb');
  if(!bar)return;
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  const button=(text,fn)=>{const n=make('button',text);n.type='button';n.addEventListener('click',fn);return n;};
  const host=make('div');host.id='eis-sas-host';
  const panel=make('section');panel.id='eis-sas-panel';panel.hidden=true;panel.setAttribute('aria-label','Accessibility');
  const toggle=button('',()=>panel.hidden?open():close());toggle.id='eis-sas-toggle';
  toggle.setAttribute('aria-label','Accessibility');toggle.setAttribute('aria-controls',panel.id);toggle.setAttribute('aria-expanded','false');toggle.title='Accessibility';
  toggle.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="4.5" r="2"/><path d="M4 8.5 12 10l8-1.5M12 10v5m0 0-4.5 6m4.5-6 4.5 6"/></svg>';
  const head=make('div','','sas-head');const dismiss=button('Close',close);head.append(make('strong','Accessibility'),dismiss);
  const actions=make('div','','sas-actions'), playback=make('div','','sas-playback');playback.hidden=true;
  const status=make('p','','sas-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const settings=make('details');settings.append(make('summary','Reading settings'));
  const voice=make('select');voice.id='eis-sas-voice';const vl=make('label','Device voice');vl.htmlFor=voice.id;
  const rate=make('select');rate.id='eis-sas-rate';const rl=make('label','Reading speed');rl.htmlFor=rate.id;
  for(const n of [.75,1,1.25,1.5,1.75])rate.append(new Option(n+'×',String(n),false,n===1));
  settings.append(vl,voice,rl,rate);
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
   dismiss.title=active?'Close and stop reading':'Close';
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
  panel.append(head,actions,playback,settings,status);host.append(toggle,panel);bar.append(host);
  function position(){
   if(panel.hidden)return;
   const h=panel.getBoundingClientRect().height;
   const r=toggle.getBoundingClientRect();
   const y=Math.max(8,Math.min(r.bottom+4,window.innerHeight-h-8));
   panel.style.setProperty('--sas-panel-top',y+'px');
  }
  function open(){
   selected=capture()||selected;panel.hidden=false;toggle.setAttribute('aria-expanded','true');loadVoices();refresh();
   if(!supported)say('Use device accessibility tools; browser read-aloud is unavailable.');
   position();(supported?readSelection:dismiss).focus({preventScroll:true});
  }
  function close(){
   if(active)stop(false);
   panel.hidden=true;toggle.setAttribute('aria-expanded','false');settings.open=false;selected='';say('');
   toggle.focus({preventScroll:true});
  }
  toggle.addEventListener('pointerdown',()=>{if(panel.hidden)selected=capture();});
  readSelection.addEventListener('pointerdown',()=>{const s=capture();if(s)selected=s;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();close();}});
  // Native browser context menus remain untouched.
  window.addEventListener('scroll',position,{passive:true});window.addEventListener('resize',position);
  if('ResizeObserver'in window)new ResizeObserver(position).observe(panel);
  settings.addEventListener('toggle',position);
  if(supported){loadVoices();synth.addEventListener?.('voiceschanged',loadVoices);}
  else {readSelection.disabled=readPage.disabled=voice.disabled=rate.disabled=true;}
  window.addEventListener('pagehide',()=>{stop(false);panel.hidden=true;toggle.setAttribute('aria-expanded','false');selected='';});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stop(false);});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
