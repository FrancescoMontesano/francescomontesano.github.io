/* SAS — user-initiated accessibility. No logging, clipboard polling, microphone or network calls. */
(function () {
 'use strict';
 if (document.getElementById('eis-sas-host')) return;
 // Embedded decorative artwork is not a separate workspace; keep it unobstructed.
 if (/Montesano_Ripples_Reflection\.html$/i.test(location.pathname) && window.top !== window && !document.getElementById('eis-intro-caption')) return;
 const init = () => {
  if(document.getElementById('eis-sas-host')) return;
  const doc=document, host=doc.createElement('div');host.id='eis-sas-host';
  const panel=doc.createElement('section');panel.id='eis-sas-panel';panel.hidden=true;panel.setAttribute('aria-label','Accessibility tools');
  const toggle=doc.createElement('button');toggle.id='eis-sas-toggle';toggle.type='button';toggle.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="4.5" r="2"/><path d="M4 8.5 12 10l8-1.5M12 10v5m0 0-4.5 6m4.5-6 4.5 6"/></svg>';toggle.setAttribute('aria-label','Accessibility');toggle.title='Accessibility';toggle.style.cssText='display:grid;place-items:center;width:44px;height:44px;min-width:44px;min-height:44px;padding:0;';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',panel.id);
  const make=(tag,text,cls)=>{const el=doc.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el};
  const btn=(label,fn)=>{const el=make('button',label);el.type='button';el.addEventListener('click',fn);return el};
  const head=make('div','','sas-head');head.append(make('strong','Accessibility'),btn('Close',()=>closePanel(true)));
  panel.append(head);
  const actions=make('div','','sas-actions'),status=make('p','Select text or focus a text field first.');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const say=t=>status.textContent=t;
  const supported=!!(window.speechSynthesis&&window.SpeechSynthesisUtterance), synth=supported?window.speechSynthesis:null;
  const isPortal=!!doc.getElementById('audio-toolbar'), portalRead=()=>doc.getElementById('audio-read'), portalSelection=()=>doc.getElementById('audio-selection'), portalPause=()=>doc.getElementById('audio-pause'),portalStop=()=>doc.getElementById('audio-stop');
  let selected=null, target=null, previousFocus=null, speechRun=0, speaking=false, paused=false, currentUtterance=null;
  const elem=n=>n&&((n.nodeType===1)?n:n.parentElement);
  const blocked=n=>{const e=elem(n);return !e||!!e.closest('#eis-sas-host,input,textarea,select,[contenteditable],script,style,noscript,template,[data-sas-private]')||e.isContentEditable};
  const sensitive=e=>/password|passcode|passwd|secret|credential|token|api.?key|private.?key|(^|[-_ ])pin($|[-_ ])/i.test([e.id,e.name,e.getAttribute('aria-label'),e.autocomplete,e.placeholder].join(' '));
  const editable=e=>!!(e&&e.isConnected&&!host.contains(e)&&!e.disabled&&!e.readOnly&&!sensitive(e)&&(e.tagName==='TEXTAREA'||(e.tagName==='INPUT'&&['text','search','url','tel'].includes(e.type)))&&typeof e.selectionStart==='number');
  function capture(){const s=window.getSelection();if(!s||s.isCollapsed||!s.toString().trim()||blocked(s.anchorNode)||blocked(s.focusNode))return null;try{const ranges=[];for(let i=0;i<s.rangeCount;i++)ranges.push(s.getRangeAt(i).cloneRange());return {text:s.toString(),ranges};}catch{return null}}
  function restore(saved){if(!saved||!saved.ranges.every(r=>r.commonAncestorContainer.isConnected))return false;try{const s=window.getSelection();s.removeAllRanges();saved.ranges.forEach(r=>s.addRange(r));return s.toString()===saved.text}catch{return false}}
  function rememberField(e){if(editable(e))target=e;else if(e&&!host.contains(e))target=null}
  doc.addEventListener('focusin',e=>{if(!host.contains(e.target))rememberField(e.target)});
  toggle.addEventListener('pointerdown',()=>{if(panel.hidden){selected=capture();previousFocus=doc.activeElement;rememberField(previousFocus)}});
  toggle.addEventListener('click',()=>{if(panel.hidden)openPanel(false);else closePanel(true)});
  function openPanel(fromContext){if(panel.hidden){const active=doc.activeElement;if(!previousFocus||!previousFocus.isConnected)previousFocus=active;selected=capture()||selected;rememberField(active);panel.hidden=false;toggle.setAttribute('aria-expanded','true');refresh();readSel.focus({preventScroll:true});}else{selected=capture()||selected;refresh();}}
  function closePanel(focus){panel.hidden=true;toggle.setAttribute('aria-expanded','false');selected=null;target=null;const old=previousFocus;previousFocus=null;if(focus){try{(old&&old.isConnected&&old!==doc.body?old:toggle).focus({preventScroll:true})}catch{toggle.focus()}}}
  // No interception in form fields, or on touch. Portal retains its established menu.
  if(!isPortal){
   doc.addEventListener('contextmenu',e=>{if(e.shiftKey||e.pointerType==='touch'||host.contains(e.target)||blocked(e.target))return;const s=capture();if(!s)return;e.preventDefault();selected=s;previousFocus=doc.activeElement;openPanel(true)});
   doc.addEventListener('keydown',e=>{if(e.key!=='ContextMenu')return;if(host.contains(e.target)||blocked(e.target))return;const s=capture();if(s){e.preventDefault();selected=s;previousFocus=doc.activeElement;openPanel(true)}});
  }
  doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();closePanel(true)}});
  doc.addEventListener('selectionchange',()=>{if(!panel.hidden){const s=capture();if(s){selected=s;refresh()}else if(!host.contains(doc.activeElement)){selected=null;refresh()}}});
  doc.addEventListener('pointerdown',e=>{if(!host.contains(e.target)&&!panel.hidden){selected=capture();previousFocus=doc.activeElement;}});
  // Read current visible content only; not form values, credentials, hidden panes or nested documents.
  function pageText(){const gate=doc.querySelector('dialog#local-member-entry[open],dialog#eis-local-entry[open]');const main=gate||doc.querySelector('main')||doc.querySelector('[role=main]')||doc.body;const walker=doc.createTreeWalker(main,NodeFilter.SHOW_TEXT);const parts=[];let len=0,node;while((node=walker.nextNode())&&len<20000){const e=elem(node);if(!e||blocked(e)||e.closest('button,iframe,[hidden],[aria-hidden=true],dialog:not([open])'))continue;if(!e.getClientRects().length||getComputedStyle(e).visibility!=='visible')continue;const t=node.textContent.replace(/\s+/g,' ').trim();if(t){parts.push(t);len+=t.length+1}}return parts.join(' ').slice(0,20000)}
  const voice=doc.createElement('select');voice.id='eis-sas-voice';
  const rate=doc.createElement('select');rate.id='eis-sas-rate';
  for(const speed of [.75,1,1.25,1.5,1.75])rate.append(new Option(speed+'×',String(speed),false,speed===1));
  function localVoices(){return supported?synth.getVoices().filter(v=>v.localService):[]}
  function loadVoices(){const old=voice.value;voice.replaceChildren(new Option('Device default',''));for(const v of localVoices())voice.append(new Option(v.name+' · '+v.lang,v.voiceURI));if([...voice.options].some(x=>x.value===old))voice.value=old}
  function stopSpeech(notify=true){speechRun++;if(supported&&speaking)try{synth.cancel()}catch{}speaking=false;paused=false;currentUtterance=null;refresh();if(notify)say('Reading stopped.')}
  function start(text){if(!supported){say('Read-aloud is unavailable. Use your device screen reader.');return}
   if(!text){say('No text selected or visible.');return}
   const voices=localVoices();const lang=doc.documentElement.lang||'en-CA';
   const v=voices.find(x=>x.voiceURI===voice.value)||voices.find(x=>x.lang.toLowerCase()===lang.toLowerCase())||voices.find(x=>x.lang.slice(0,2)===lang.slice(0,2))||voices[0];
   if(!v){say('No device-local voice is available. Try device speech settings or a screen reader.');return}
   stopSpeech(false);try{synth.cancel()}catch{}const token=++speechRun;
   const normalized=text.replace(/\s+/g,' ').trim(), truncated=normalized.length>20000, chunks=normalized.slice(0,20000).match(/.{1,180}(?:\s|$)|.{1,180}/g)||[];
   let index=0;speaking=true;paused=false;say(truncated?'Reading the first 20,000 characters.':'Reading aloud.');refresh();
   function next(){if(token!==speechRun||!speaking)return;if(index===chunks.length){speaking=false;paused=false;currentUtterance=null;say(truncated?'First portion finished. Select the next passage to continue.':'Reading finished.');refresh();return}
    const u=new SpeechSynthesisUtterance(chunks[index++]);currentUtterance=u;u.voice=v;u.lang=v.lang;u.rate=Number(rate.value)||1;
    u.onend=()=>{if(token===speechRun)next()};u.onerror=()=>{if(token===speechRun){stopSpeech(false);say('Speech stopped or unavailable. Check device audio.')}};
    try{synth.speak(u)}catch{stopSpeech(false);say('Speech could not start.')}
   }next();
  }
  function usePortal(action){const el=action==='page'?portalRead():action==='selection'?portalSelection():action==='stop'?portalStop():portalPause();if(!el||el.disabled){say('Use the existing Screen audio controls in the approved member workspace.');return}
   if(action==='selection'&&!restore(selected)){say('Highlight text again before reading.');return}
   if(action==='pause'&&el.getAttribute('aria-label')==='Resume reading'||action==='resume'&&el.getAttribute('aria-label')!=='Resume reading')return;
   el.click();const msg=doc.getElementById('audio-status');say(msg?msg.textContent:'See Screen audio controls.');refresh();
  }
  const readSel=btn('Read selection',()=>{const s=capture()||selected;if(!s){say('Highlight text first.');return}selected=s;if(isPortal)usePortal('selection');else start(s.text)});
  const readPage=btn('Read page',()=>isPortal?usePortal('page'):start(pageText()));
  const pause=btn('Pause',()=>{if(isPortal){usePortal('pause');return}if(speaking&&!paused){synth.pause();paused=true;say('Paused.');refresh()}});
  const resume=btn('Resume',()=>{if(isPortal){usePortal('resume');return}if(speaking&&paused){synth.resume();paused=false;say('Resumed.');refresh()}});
  const stop=btn('Stop',()=>isPortal?usePortal('stop'):stopSpeech());
  async function copy(){const saved=capture()||selected;if(!saved){say('Highlight text first.');return}try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(saved.text);say('Selection copied.')}catch{restore(saved);say('Browser blocked copying. Use Ctrl+C or Command+C to copy the highlighted text.');}}
  async function paste(){const e=target;if(!editable(e)){say('Focus a non-sensitive text field first; use native Paste for other fields.');return}
   const original=e.value,a=e.selectionStart,b=e.selectionEnd;
   try{if(!navigator.clipboard?.readText)throw Error();const value=await navigator.clipboard.readText();if(!editable(e)||e.value!==original||e.selectionStart!==a||e.selectionEnd!==b){say('Field changed; paste cancelled.');return}
    const max=e.maxLength;const allowed=max>=0?Math.max(0,max-(original.length-(b-a))):value.length;const text=value.slice(0,allowed);
    e.focus();e.setRangeText(text,a,b,'end');e.dispatchEvent(new Event('input',{bubbles:true}));say('Pasted into the selected field.');}
   catch{e.focus();say('Browser blocked clipboard access. Use Ctrl+V, Command+V or native Paste in this field.');}
  }
  actions.append(readSel,readPage,pause,resume,stop,btn('Copy',copy),btn('Paste',paste),btn('Print',()=>{say('Opening print dialog for this page.');window.print()}),btn('Native browser menu',()=>{const s=selected;closePanel(false);restore(s);/* Shift + right-click invokes the actual browser menu. */}));

  // One assistance menu. Offline recovery is deliberately available before role
  // entry and opens independently, preserving the current page/dialog position.
  // Never advertise a private local file path on a hosted website.
  const helpURL=(()=>{
   if(location.protocol!=='file:')return null;
   const u=new URL(location.href),p=u.pathname.toLowerCase();
   const priv='/private-member-site/dist/',pub='/public-upload/';
   let at=p.lastIndexOf(priv);
   if(at>=0){if(p.slice(at+priv.length)==='help.html')return null;u.pathname=u.pathname.slice(0,at+priv.length)+'help.html';}
   else{at=p.lastIndexOf(pub);if(at<0)return null;u.pathname=u.pathname.slice(0,at)+'/private-member-site/dist/help.html';}
   u.search='?preview=1';u.hash='';
   return u;
  })();
  if(helpURL){
   const helpButton=btn('Offline Help Centre ↗',()=>{window.open(helpURL.href,'_blank','noopener,noreferrer');});
   helpButton.title='Open local Help Centre in a separate tab; keep this page open';
   actions.append(helpButton);
  }
  panel.append(actions);
  if(!isPortal){const vl=make('label','Device voice');vl.htmlFor=voice.id;const rl=make('label','Reading speed');rl.htmlFor=rate.id;panel.append(vl,voice,rl,rate);loadVoices();if(supported)synth.addEventListener('voiceschanged',loadVoices);else{voice.disabled=true;rate.disabled=true;}}
  else{const link=btn('Open screen audio settings',()=>{const a=doc.getElementById('audio-toolbar');if(a&&a.getClientRects().length){closePanel(false);a.scrollIntoView({block:'center'});portalRead()?.focus()}else say('Screen audio settings are available inside the approved member workspace.')});panel.append(link)}
  // AURA is not yet connected. Provide local guidance without sending any data.
  const assist=make('details','','sas-assist');
  assist.append(make('summary','AI Assist'),make('p','AURA is not connected in this local build. No information is sent to an AI service.','sas-note'),make('p','Use Read page or Read selection for help with text. Use the page’s Return to previous location control when available, or the browser Back button.','sas-note'));
  panel.append(assist);
  panel.append(status,make('p','Shift + right-click opens the native browser menu. Standard keyboard copy, paste and print remain available.','sas-note'));
  host.append(panel,toggle);doc.body.append(host);
  function refresh(){if(!readSel)return;readSel.disabled=!supported;readPage.disabled=!supported;const active=isPortal?!!portalStop()&&!portalStop().disabled:speaking;const p=isPortal?portalPause()?.getAttribute('aria-label')==='Resume reading':paused;pause.disabled=!active||p;resume.disabled=!active||!p;stop.disabled=!active}
  if(isPortal&&portalPause()&&portalStop()){const observer=new MutationObserver(refresh);observer.observe(portalPause(),{attributes:true,childList:true});observer.observe(portalStop(),{attributes:true});}
  const clear=()=>{if(!isPortal)stopSpeech(false);selected=null;target=null;previousFocus=null;if(!panel.hidden)closePanel(false)};
  window.addEventListener('pagehide',clear);window.addEventListener('hashchange',clear);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clear()});
  if(window.top!==window&&'IntersectionObserver'in window){const observer=new IntersectionObserver(entries=>{if(entries.some(x=>!x.isIntersecting))clear()});observer.observe(doc.documentElement);}
  refresh();
  // One visible accessibility launcher per active document chain.
  // Readiness is a local UI status only; no selection, clipboard, or user data
  // crosses frames. Keep the outer launcher as a fallback if a child is absent.
  {
   const channel='eis-sas-launcher-v1';
   const readyFrames=new WeakMap(), watchedFrames=new WeakSet();
   let queued=false, lastAdvertised=null, availableChild=false;
   const frames=()=>Array.from(doc.querySelectorAll('iframe'));
   const permittedOrigin=e=>location.protocol==='file:'?(e.origin==='null'||e.origin==='file://'):e.origin===location.origin;
   function post(target,kind,available){
    if(!target)return;
    try{target.postMessage({channel,kind,available},location.protocol==='file:'?'*':location.origin)}catch{}
   }
   function isVisible(frame){
    const r=frame.getBoundingClientRect();
    return !!frame.getClientRects().length&&r.width>0&&r.height>0&&
      r.bottom>0&&r.right>0&&r.top<window.innerHeight&&r.left<window.innerWidth&&
      getComputedStyle(frame).visibility!=='hidden';
   }
   function announce(force){
    if(window.parent===window)return;
    const own=!!toggle.getClientRects().length&&getComputedStyle(toggle).visibility!=='hidden';
    const available=availableChild||own;
    if(force||lastAdvertised!==available){lastAdvertised=available;post(window.parent,'ready',available)}
   }
   function schedule(){
    if(queued)return;queued=true;
    requestAnimationFrame(()=>{queued=false;sync()});
   }
   function query(frame){post(frame.contentWindow,'query')}
   function syncGate(){
    const gate=doc.querySelector('dialog#local-member-entry[open],dialog#eis-local-entry[open]');
    if(gate){
     const target=gate.querySelector('.eis-actions,.actions')||gate;
     if(host.parentElement!==target)target.appendChild(host);
     host.classList.add('eis-sas-modal-host');
    }else if(host.classList.contains('eis-sas-modal-host')){
     if(!panel.hidden)closePanel(false);
     doc.body.appendChild(host);
     host.classList.remove('eis-sas-modal-host');
    }
    return gate;
   }
   function sync(){
    const gate=syncGate();
    const current=frames();
    for(const frame of current){
     if(!watchedFrames.has(frame)){
      watchedFrames.add(frame);
      frame.addEventListener('load',()=>{readyFrames.delete(frame);query(frame);schedule()});
      query(frame);
     }
    }
    availableChild=!gate&&current.some(frame=>readyFrames.get(frame)===true&&isVisible(frame));
    // Keep the outer context menu and its panel intact; remove only the spare
    // persistent launch button while a visible child owns the launcher.
    toggle.hidden=availableChild;
    announce(false);
   }
   window.addEventListener('message',e=>{
    const message=e.data;
    if(!message||message.channel!==channel||!permittedOrigin(e))return;
    if(message.kind==='query'&&window.parent!==window&&e.source===window.parent){sync();announce(true);return}
    if(message.kind!=='ready'||typeof message.available!=='boolean')return;
    const source=frames().find(frame=>frame.contentWindow===e.source);
    if(!source)return;
    readyFrames.set(source,message.available);schedule();
   });
   if('MutationObserver' in window){
    const observer=new MutationObserver(records=>{
     let relevant=false;
     for(const record of records){
      if(host.contains(record.target))continue;
      if(record.type==='attributes'&&record.attributeName==='src'&&record.target.tagName==='IFRAME'){
       readyFrames.delete(record.target);
      }
      relevant=true;
     }
     if(relevant)schedule();
    });
    observer.observe(doc.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src','hidden','class','style','open']});
   }
   window.addEventListener('hashchange',schedule);
   window.addEventListener('resize',schedule);
   window.addEventListener('scroll',schedule,{passive:true});
   window.addEventListener('pageshow',schedule);
   sync();
  }
 };
 if(docReady())init();else document.addEventListener('DOMContentLoaded',init,{once:true});
 function docReady(){return document.readyState!=='loading'&&!!document.body;}
})();
