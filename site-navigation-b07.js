
(() => {
 const menu=document.getElementById('eis-site-menu');
 if(!menu)return;
 const trigger=menu.querySelector('summary');
 menu.addEventListener('click',e=>{if(e.target.closest('a[href]'))menu.open=false;});
 document.addEventListener('pointerdown',e=>{if(menu.open&&!menu.contains(e.target))menu.open=false;});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){menu.open=false;trigger.focus({preventScroll:true});e.preventDefault();}});
 window.addEventListener('hashchange',()=>{menu.open=false;});
 window.addEventListener('pagehide',()=>{menu.open=false;});
})();
