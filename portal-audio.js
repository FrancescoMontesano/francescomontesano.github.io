/* K9.4 — optional browser-based speech synthesis for visible portal content.
   No speech is initiated automatically. No microphone, network call or audio storage is added by this script. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const readButton=$('audio-read'), selectButton=$('audio-selection');
  const pauseButton=$('audio-pause'), stopButton=$('audio-stop');
  const rateSelect=$('audio-rate'), voiceSelect=$('audio-voice');
  const focusButton=$('audio-focus'), status=$('audio-status');
  if(!readButton || !status) return;
  const supported=('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window);
  const synth=supported?window.speechSynthesis:null;
  let session=0, speaking=false, paused=false, voices=[], selectedText='';
  let queue=[], position=0, wasTruncated=false;

  function readPref(key) {try{return localStorage.getItem(key)}catch{return null;}}
  function writePref(key,value) {try{localStorage.setItem(key,value)}catch{}}
  const setStatus=message=>{status.textContent=message;};
  function updateControls(){
    pauseButton.disabled=!supported || !speaking;
    stopButton.disabled=!supported || !speaking;
    pauseButton.textContent=paused?'Resume':'Pause';
    pauseButton.setAttribute('aria-label',paused?'Resume reading':'Pause reading');
  }
  function stopAudio(notify=true){
    session++;
    speaking=false;paused=false;queue=[];position=0;
    if(supported) try{synth.cancel();}catch{};
    updateControls();
    if(notify)setStatus('Reading stopped.');
  }
  function reloadVoices(){
    if(!supported)return;
    const preferred=voiceSelect.value || readPref('montesano_voice') || '';
    voices=synth.getVoices();
    voiceSelect.replaceChildren(new Option('System default',''));
    for(const v of voices)voiceSelect.append(new Option(v.name+' · '+v.lang+(v.localService?' · Device':'') ,v.voiceURI));
    if([...voiceSelect.options].some(x=>x.value===preferred))voiceSelect.value=preferred;
  }
  if(supported){
    const saved=readPref('montesano_speech_rate');
    if([...rateSelect.options].some(x=>x.value===saved))rateSelect.value=saved;
    reloadVoices();
    if(typeof synth.addEventListener==='function')synth.addEventListener('voiceschanged',reloadVoices);
  } else {
    readButton.disabled=true;selectButton.disabled=true;pauseButton.disabled=true;stopButton.disabled=true;
    voiceSelect.disabled=true;rateSelect.disabled=true;
    setStatus('Read-aloud is unavailable in this browser. You can use a device screen reader such as Windows Narrator or NVDA.');
  }
  updateControls();
  voiceSelect.addEventListener('change',()=>writePref('montesano_voice',voiceSelect.value));
  rateSelect.addEventListener('change',()=>writePref('montesano_speech_rate',rateSelect.value));

  function splitText(input){
    let remaining=String(input).replace(/\s+/g,' ').trim();
    const result=[];
    while(remaining.length>180){
      let cut=remaining.lastIndexOf('. ',180);
      if(cut<65)cut=remaining.lastIndexOf(' ',180);
      if(cut<65)cut=180;
      else if(remaining.slice(cut,cut+2)==='. ')cut++;
      result.push(remaining.slice(0,cut).trim());
      remaining=remaining.slice(cut).trim();
    }
    if(remaining)result.push(remaining);
    return result.filter(Boolean);
  }
  function currentSection(){
    if(!$('approved')?.hidden){
      const pane=document.querySelector('#view-area .view:not([hidden])');
      if(pane)return pane;
    }
    if(!$('pending')?.hidden)return $('pending');
    if(!$('signed-out')?.hidden)return $('signed-out');
    return null;
  }
  function textToRead(element){
    // innerText reflects the text actually visible on screen. Form values (including passwords)
    // are deliberately excluded; only labels and visible content are read.
    if(!element)return '';
    return (element.innerText||'').replace(/\n\s*\n/g,'. ').trim();
  }
  function finished(token){
    if(token!==session)return;
    const truncated=wasTruncated;
    stopAudio(false);
    setStatus(truncated?'Finished the first part of this long section. Select Read current section to replay it.':'Reading finished.');
  }
  function speakNext(token){
    if(token!==session || !speaking || paused)return;
    if(position>=queue.length){finished(token);return;}
    const phrase=queue[position++];
    const utterance=new SpeechSynthesisUtterance(phrase);
    utterance.lang=document.documentElement.lang || navigator.language || 'en';
    utterance.rate=Number(rateSelect.value)||1;
    const chosen=voices.find(v=>v.voiceURI===voiceSelect.value);
    if(chosen){utterance.voice=chosen;utterance.lang=chosen.lang;}
    utterance.onend=()=>speakNext(token);
    utterance.onerror=e=>{
      if(token!==session)return;
      if(e.error==='canceled' || e.error==='interrupted')return;
      stopAudio(false);
      setStatus('Audio could not continue. Check the selected voice or device audio settings.');
    };
    try{synth.speak(utterance);}catch{
      stopAudio(false);
      setStatus('Audio could not start. Check your browser and device speech settings.');
    }
  }
  function startAudio(text,source){
    if(!supported)return;
    const normalized=String(text||'').trim();
    if(!normalized){setStatus('No visible text found to read.');return;}
    stopAudio(false);
    wasTruncated=normalized.length>20000;
    queue=splitText(normalized.slice(0,20000));position=0;
    speaking=true;paused=false;
    updateControls();
    setStatus('Reading '+source+(wasTruncated?' (first portion of long content)':'')+'.');
    speakNext(session);
  }
  readButton.addEventListener('click',()=>{
    const section=currentSection();
    startAudio(textToRead(section),'current section');
  });
  selectButton.addEventListener('pointerdown',()=>{
    selectedText=window.getSelection()?.toString().trim() || '';
  });
  selectButton.addEventListener('click',()=>{
    const text=window.getSelection()?.toString().trim() || selectedText;
    selectedText='';
    if(!text){setStatus('First highlight text on the page, then select Read selected text.');return;}
    startAudio(text,'selected text');
  });
  pauseButton.addEventListener('click',()=>{
    if(!supported || !speaking)return;
    try{
      if(paused){synth.resume();paused=false;setStatus('Reading resumed.');}
      else{synth.pause();paused=true;setStatus('Reading paused.');}
      updateControls();
    }catch{setStatus('Could not change playback. Try Stop and Read current section.');}
  });
  stopButton.addEventListener('click',()=>stopAudio());
  focusButton?.addEventListener('click',()=>readButton.focus());
  document.addEventListener('montesano:view-changed',()=>{if(speaking)stopAudio();});
  document.addEventListener('montesano:session-ended',()=>{if(speaking)stopAudio();});
  // SAS mouse controls reuse this same validated speech engine.
  window.MontesanoPortalAudio = Object.freeze({
    readSelection(text){ startAudio(text,'selected text'); },
    pause(){ if(speaking && !paused) pauseButton.click(); },
    resume(){ if(speaking && paused) pauseButton.click(); },
    stop(){ stopAudio(); },
    state(){ return {supported,speaking,paused}; }
  });
  window.addEventListener('pagehide',()=>{if(speaking)stopAudio(false);});
})();
