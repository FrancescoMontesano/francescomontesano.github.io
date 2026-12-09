/* EIS K9.7 SAS mouse controls. No new speech engine or network calls. */
(() => {
  'use strict';
  const api=window.MontesanoPortalAudio;
  if (!api) return;
  let saved='', menu=null;
  const labels=[
    ['read','🔊 Read selection'],['pause','Pause'],['resume','Resume'],
    ['stop','Stop'],['copy','Copy'],['browser','Browser menu'],['close','×']
  ];
  menu=document.createElement('div');
  menu.id='sas-mouse-menu';
  menu.setAttribute('role','toolbar');
  menu.setAttribute('aria-label','SAS text selection controls');
  menu.hidden=true;
  for(const [action,label] of labels){
    const b=document.createElement('button');
    b.type='button';b.dataset.sasAction=action;b.textContent=label;
    menu.append(b);
  }
  document.body.append(menu);
  function hide(){menu.hidden=true;}
  function editable(target){
    return !!target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]');
  }
  function update(){
    const st=api.state();
    menu.querySelector('[data-sas-action="read"]').disabled=!st.supported;
    menu.querySelector('[data-sas-action="pause"]').disabled=!st.speaking||st.paused;
    menu.querySelector('[data-sas-action="resume"]').disabled=!st.speaking||!st.paused;
    menu.querySelector('[data-sas-action="stop"]').disabled=!st.speaking;
  }
  function show(x,y){
    update();menu.hidden=false;
    const bounds=menu.getBoundingClientRect();
    menu.style.left=Math.max(8,Math.min(x,innerWidth-bounds.width-8))+'px';
    menu.style.top=Math.max(8,Math.min(y,innerHeight-bounds.height-8))+'px';
  }
  document.addEventListener('contextmenu',e=>{
    if(e.shiftKey || editable(e.target) || e.target.closest('#sas-mouse-menu'))return;
    const selected=window.getSelection()?.toString().trim();
    if(!selected)return;
    saved=selected.slice(0,20000);
    e.preventDefault();show(e.clientX,e.clientY);
  });
  menu.addEventListener('pointerdown',e=>e.preventDefault());
  menu.addEventListener('click',async e=>{
    const action=e.target.closest('button')?.dataset.sasAction;
    if(!action)return;
    if(action==='read')api.readSelection(saved);
    if(action==='pause')api.pause();
    if(action==='resume')api.resume();
    if(action==='stop')api.stop();
    if(action==='copy'){
      try{await navigator.clipboard.writeText(saved);}
      catch{
        // Never attempt to copy private text using an external service.
        const area=document.createElement('textarea');
        area.value=saved;area.style.position='fixed';area.style.left='-9999px';
        document.body.append(area);area.select();
        try{document.execCommand('copy');}finally{area.remove();}
      }
    }
    if(action==='browser'){
      hide();
      // Browsers do not permit scripts to summon their native context menu.
      // Show clear instructions instead of pretending it opened.
      const msg=document.getElementById('audio-status');
      if(msg)msg.textContent='Hold Shift and right-click the selection for Chrome’s normal menu.';
      return;
    }
    hide();
  });
  document.addEventListener('pointerdown',e=>{
    if(!menu.hidden && !menu.contains(e.target))hide();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
  document.addEventListener('montesano:session-ended',hide);
  document.addEventListener('montesano:view-changed',hide);
})();
