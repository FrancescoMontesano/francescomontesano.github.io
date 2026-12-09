/* Montesano K9.7: Supabase-backed adult pilot. The backend, NOT this file, enforces access. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const pilotGroup='pilot-testing';
  let comGeneration=0, comLoaded=50, comCache=null;
  let directGeneration=0,directContacts=[],directRecipient="",directCache=null,directUnread=0,groupUnread=0,directSending=false;
  const directDrafts=new Map();
  const allowedCategories = ['general','operations','research','training'];
  let groupsCache=[];
  const labelFor = c => c==='all'?'All groups':(groupsCache.find(g=>g.slug===c)?.name || ({general:'General',operations:'Operations',research:'Research',training:'Training','pilot-testing':'Pilot testing'})[c] || c);
  let api=null, user=null, profile=null, activeView=(location.hash==='#pilot'?'pilot':'overview'), activeAdminSubsection=null;
  const status=(message,kind='')=>{ const el=$('global-status');el.textContent=message;el.className='status '+kind; };
  const msgError=(error)=> error && (error.message || String(error)) || 'An unexpected error occurred.';
  const dateTime=(value)=> value ? new Date(value).toLocaleString() : '';
  const node=(tag,text,cls)=>{ const e=document.createElement(tag);if(text!==undefined && text!==null)e.textContent=String(text);if(cls)e.className=cls;return e; };
  const clear = id => { const e=$(id); e.replaceChildren(); return e; };
  function addItem(parent,title,body,meta){
    const item=node('article',null,'item');item.append(node('strong',title));
    if(meta)item.append(node('div',meta,'meta'));
    if(body)item.append(node('p',body));parent.append(item);return item;
  }
  const volatilePrefs={};
  const readPref=(key)=>{try{return localStorage.getItem(key)??volatilePrefs[key]??null}catch{return volatilePrefs[key]??null}};
  const writePref=(key,val)=>{volatilePrefs[key]=val;try{localStorage.setItem(key,val)}catch{}};
  const enabled = Boolean(window.MONTESANO_PORTAL_CONFIG?.SUPABASE_URL && window.MONTESANO_PORTAL_CONFIG?.SUPABASE_PUBLISHABLE_KEY);
  function applyPrefs(){
    const big=readPref('montesano_large_text')==='1', contrast=readPref('montesano_contrast')==='1';
    document.body.classList.toggle('big',big);document.body.classList.toggle('contrast',contrast);
    for(const id of ['large-toggle','large-toggle-2'])if($(id))$(id).setAttribute('aria-pressed',String(big));
    for(const id of ['contrast-toggle','contrast-toggle-2'])if($(id))$(id).setAttribute('aria-pressed',String(contrast));
  }
  function preference(type){
    const key=type==='big'?'montesano_large_text':'montesano_contrast';
    writePref(key,readPref(key)==='1'?'0':'1');applyPrefs();
  }
  ['large-toggle','large-toggle-2'].forEach(id=>$(id)?.addEventListener('click',()=>preference('big')));
  ['contrast-toggle','contrast-toggle-2'].forEach(id=>$(id)?.addEventListener('click',()=>preference('contrast')));
  applyPrefs();
  if(new URLSearchParams(location.search).get('register')==='1'){
    requestAnimationFrame(()=>{$('signup-title').scrollIntoView({block:'start'});$('signup-name').focus({preventScroll:true});});
  }
  function setSignedOut(){
    document.dispatchEvent(new Event('montesano:session-ended'));
    comGeneration++;comCache=null;comLoaded=50;resetDirect();
    $('com-refresh').disabled=false;
    ['announcements-list','messages-list','submissions-list','admin-submissions','admin-members','admin-pending','admin-audit','directory-results','schedule-events','schedule-history','releases-list'].forEach(id=>$(id)?.replaceChildren());
    $('message-body').value='';$('com-search').value='';$('com-unreviewed').checked=false;
    $('com-nav-count').hidden=true;
    $('signed-out').hidden=false;$('signed-in').hidden=true;$('pending').hidden=true;$('approved').hidden=true;user=null;profile=null;activeAdminSubsection=null;activeView=(location.hash==='#pilot'?'pilot':'overview');
  }
  function showView(view){
    if(!profile?.is_approved)return;
    if(view==='pilot' && profile.role!=='admin' && !profile.groups?.some(g=>g.slug===pilotGroup)){status('The administrator must approve Pilot testing membership before this page opens.','error');return;}
    if(view==='admin' && profile?.role!=='admin')return;
    if(!$('view-'+view))return;
    if(activeView!==view)document.dispatchEvent(new Event('montesano:view-changed'));
    activeView=view;
    document.querySelectorAll('.view').forEach(el=>{el.hidden=el.id!=='view-'+view;});
    if(view!=='admin')activeAdminSubsection=null;
    document.querySelectorAll('.sidebtn').forEach(el=>{
      const selected=el.dataset.view===view && !(view==='admin' && activeAdminSubsection);
      if(selected)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
    });
    const current=document.querySelector('.sidebtn[data-view="'+view+'"]');
    if(current){const branch=current.closest('.portal-tree-group');if(branch)branch.open=true;}
    document.querySelectorAll('.portal-tree-jump').forEach(el=>{
      if(view==='admin' && el.dataset.adminTarget===activeAdminSubsection)
        el.setAttribute('aria-current','location');
      else el.removeAttribute('aria-current');
    });
    const labels={overview:'Workspace / Overview',com:'Communication & records / COM & notifications',
      submissions:'Communication & records / Submissions & feedback',
      pilot:'Research & operations / Research pilot',resources:'Research & operations / Updates & learning',questioning:'Research & operations / Questioning & alignment',
      gis:'Research & operations / Operational GIS (under construction)',
      accessibility:'Accessibility & support / SAS accessibility',admin:'Administration / Overview'};
    const currentLabel=(view==='admin' && activeAdminSubsection) ?
      'Administration / '+(adminJumpNames[activeAdminSubsection]||'Overview') : (labels[view]||view);
    $('portal-breadcrumb').textContent='Member portal / '+currentLabel;
    if(view==='com')loadActiveCOM();if(view==='submissions')loadSubmissions();if(view==='resources')loadReleases();if(view==='admin')loadAdmin();
  }
  document.querySelectorAll('[data-open-view]').forEach(btn=>btn.addEventListener('click',()=>showView(btn.dataset.openView)));
  document.querySelectorAll('.sidebtn').forEach(btn=>btn.addEventListener('click',()=>{
    if(btn.dataset.view==='admin')activeAdminSubsection=null; // Explicitly open Administration Overview.
    showView(btn.dataset.view);
  }));
  const adminJumpNames={
    'admin-explorer-section':'Group & member explorer',
    'admin-groups-section':'Group management',
    'admin-members-section':'Member management',
    'admin-schedule-section':'Scheduled events',
    'admin-audit-section':'Activity history'
  };
  document.querySelectorAll('.portal-tree-jump').forEach(btn=>btn.addEventListener('click',()=>{
    if(profile?.role!=='admin' || !profile.is_approved)return;
    const dest=document.getElementById(btn.dataset.adminTarget);
    if(!dest)return;
    activeAdminSubsection=btn.dataset.adminTarget;
    showView('admin'); // Applies one and only one current navigation item + breadcrumb.
    requestAnimationFrame(()=>{dest.scrollIntoView({block:'start',behavior:'auto'});});
  }));
  function requireReady(){ if(!api || !user || !profile?.is_approved)throw new Error('Your account is not approved for this activity.'); }
  async function refresh(){
    if(!api){setSignedOut();return;}
    const {data:{user:current},error}=await api.auth.getUser();if(error || !current){setSignedOut();return;}
    user=current;
    const [profileResult, accessResult]=await Promise.all([
      api.from('portal_profiles').select('user_id,display_name,requested_category').eq('user_id',user.id).maybeSingle(),
      api.rpc('portal_my_status')
    ]);
    const verifyError=profileResult.error || accessResult.error;
    if(verifyError){setSignedOut();status('Unable to verify access: '+msgError(verifyError),'error');return;}
    const p=profileResult.data, a=accessResult.data?.[0];
    if(!p || !a){setSignedOut();status('Account records are incomplete. Contact the portal administrator.','error');return;}
    profile={...p,id:p.user_id,role:a.role,assigned_category:a.assigned_category,state:a.state,is_approved:a.state==='active'};
    $('signed-out').hidden=true;$('signed-in').hidden=false;
    $('welcome').textContent='Welcome, '+(profile.display_name || user.email || 'member');
    $('member-role').textContent=profile.is_approved ? `${profile.role==='admin'?'Administrator':'Pilot member'} · ${labelFor(profile.assigned_category)}` : (profile.state==='suspended' ? 'Account suspended — contact administrator' : 'Registration awaiting review');
    $('pending').hidden=Boolean(profile.is_approved);
    $('approved').hidden=!profile.is_approved;
    $('admin-nav').hidden=!(profile.is_approved && profile.role==='admin');
    $('admin-nav-group').hidden=!(profile.is_approved && profile.role==='admin');
    if(profile.is_approved){
      const myGroups=await api.rpc('portal_my_groups');
      if(myGroups.error){setSignedOut();status('Unable to verify groups: '+msgError(myGroups.error),'error');return;}
      profile.groups=myGroups.data||[];
      const testing=profile.groups.some(g=>g.slug===pilotGroup);
      $('member-role').textContent=(profile.role==='admin'?'Administrator':(testing?'Pilot member':'Member'))+' · '+labelFor(profile.assigned_category);
      const level=profile.role==='admin'?'Administrator · full portal administration':(testing?'Pilot member · COM, testing and your own feedback':'Member · approved groups and your own feedback');
      $('workspace-access-level').textContent='Your access: '+level;
      $('pilot-access-level').textContent=profile.role==='admin'?'Administrator: approve each participant and assign the Pilot testing group.':(testing?'Your Pilot member access is active. Use the Pilot testing group in COM.':'Your member account is active. Ask the administrator to assign Pilot testing before joining the shared pilot conversation.');
      if(activeView==='admin'&&profile.role!=='admin')activeView='overview';
      if(activeView==='pilot' && profile.role!=='admin' && !testing){activeView='overview';status('Your account needs Pilot testing approval before the pilot page can open.','error');}
      showView(activeView); }
  }
  if(!enabled){$('setup-warning').textContent='Secure login is not connected yet. Preview the public website, questioning lab and emergency assistance. Do not submit real account details until the administrator completes the secure setup.';setSignedOut();return;}
  if(location.protocol==='file:'){
    $('setup-warning').textContent='Local file preview only. For sign-in testing, publish the updated portal on HTTPS or serve this folder with a local HTTP server and configure the allowed redirect URL in Supabase.';
    setSignedOut();return;
  }
  if(!/^https:\/\//i.test(window.MONTESANO_PORTAL_CONFIG.SUPABASE_URL) || !window.supabase?.createClient){$('setup-warning').textContent='Configuration is invalid or the authentication library could not load. Login is disabled.';return;}
  api=window.supabase.createClient(window.MONTESANO_PORTAL_CONFIG.SUPABASE_URL,window.MONTESANO_PORTAL_CONFIG.SUPABASE_PUBLISHABLE_KEY,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
  $('setup-warning').textContent='Pilot: approved adult participants only. Accounts remain pending until an administrator approves access. No sensitive information or real client records.';
  $('signin-submit').disabled=false;$('signup-submit').disabled=false;
  $('signin-form').addEventListener('submit',async e=>{
    e.preventDefault();status('Checking account…');
    const {error}=await api.auth.signInWithPassword({email:$('signin-email').value.trim(),password:$('signin-password').value});
    $('signin-password').value=''; if(error){status(msgError(error),'error');return;}
    await refresh();status('Signed in.');
  });
  $('signup-form').addEventListener('submit',async e=>{
    e.preventDefault();
    if(!$('signup-adult').checked||!$('signup-pilot').checked){status('Please confirm the adult pilot conditions.','error');return;}
    const email=$('signup-email').value.trim(), password=$('signup-password').value, name=$('signup-name').value.trim(), category=$('signup-category').value;
    if(!allowedCategories.includes(category)||!name||password.length<10){status('Check all registration fields.','error');return;}
    status('Submitting access request…');
    const {error}=await api.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname,data:{display_name:name,requested_category:category}}});
    $('signup-password').value='';
    if(error){status(msgError(error),'error');return;}
    status('Request received. Check your email to verify your account if prompted. Approval is required before portal access.','ok');
    await refresh();
  });
  $('signout').addEventListener('click',async()=>{await api.auth.signOut();setSignedOut();status('Signed out.');});
  $('refresh-status').addEventListener('click',async()=>{await refresh();status(profile?.is_approved?'Access approved.':profile?.state==='suspended'?'Account suspended.':'Approval is still pending.');});
  api.auth.onAuthStateChange(()=>{setTimeout(()=>refresh().catch(e=>status(msgError(e),'error')),0);});
  refresh().catch(e=>status(msgError(e),'error'));
  function fillGroupSelect(select,groups,preferred,includeAll=false){
    select.replaceChildren();
    if(includeAll){const opt=node('option','All approved members');opt.value='all';select.append(opt);}
    for(const g of groups){const opt=node('option',g.name);opt.value=g.slug;select.append(opt);}
    if([...select.options].some(o=>o.value===preferred)) select.value=preferred;
  }
  function comStatus(message,error=false){
    $('com-status').textContent=message;
    $('com-status').className='hint'+(error?' status error':'');
  }
  function reviewed(item,type){
    return (type==='message'?item.sender_id:item.created_by)===user?.id || comCache.reads.has(type+':'+item.id);
  }
  function renderCOM(){
    if(!comCache || comCache.userId!==user?.id || !profile?.is_approved)return;
    const search=$('com-search').value.trim().toLocaleLowerCase();
    const onlyNew=$('com-unreviewed').checked;
    const unreviewed=comCache.announcements.filter(x=>!reviewed(x,'announcement')).length+comCache.messages.filter(x=>!reviewed(x,'message')).length;
    $('com-review-summary').textContent=unreviewed+' item'+(unreviewed===1?'':'s')+' awaiting your review in the '+(comCache.announcements.length+comCache.messages.length)+' loaded items. Select Mark reviewed after reading.';
    groupUnread=unreviewed;updateCOMBadge();
    for(const [type,items,areaId] of [['announcement',comCache.announcements,'announcements-list'],['message',[...comCache.messages].reverse(),'messages-list']]){
      const area=clear(areaId);let shown=0;
      for(const item of items){
        const authorId=type==='message'?item.sender_id:item.created_by;
        const author=authorId===user.id?'You':(comCache.authors.get(authorId)||('Member '+authorId.slice(0,8)));
        const group=type==='message'?item.group_category:item.audience;
        const read=reviewed(item,type);
        if(onlyNew && read)continue;
        if(search && ![item.title,item.body,author,labelFor(group)].filter(Boolean).join(' ').toLocaleLowerCase().includes(search))continue;
        shown++;
        const card=node('article',null,'item com-item');card.id='com-'+type+'-'+item.id;
        const heading=node('div',null,'com-item-head');
        heading.append(node('strong',type==='announcement'?item.title:author));
        heading.append(node('span',read?'Reviewed':'Awaiting your review','com-review-label'));card.append(heading);
        card.append(node('div',labelFor(group)+' · '+dateTime(item.created_at)+(type==='announcement'?' · '+author:''),'meta'));
        card.append(node('p',item.body));
        if(!read){
          const button=node('button','Mark reviewed','btn secondary');button.type='button';
          button.setAttribute('aria-label','Mark '+(item.title||author+' message')+' reviewed');
          button.addEventListener('click',async()=>{
            const who=user?.id;button.disabled=true;
            try{
              requireReady();
              const {error}=await api.from('portal_com_reads').insert({item_type:type,item_id:item.id});
              if(error && error.code!=='23505')throw error;
              if(user?.id!==who || comCache?.userId!==who)return;
              comCache.reads.add(type+':'+item.id);renderCOM();
              comStatus('Marked reviewed for your account.');
              $('com-review-summary').tabIndex=-1;$('com-review-summary').focus({preventScroll:true});
            }catch(e){comStatus('Could not save review: '+msgError(e),true);button.disabled=false;}
          });card.append(button);
        }
        area.append(card);
      }
      if(!shown)area.append(node('p',search||onlyNew?'No matching items in the loaded history.':(type==='announcement'?'No announcements for this group yet.':'No messages in this group yet. Post the first update below.'),'muted'));
    }
    $('com-more').hidden=!comCache.more;
  }
  async function loadCOM(){
    const generation=++comGeneration,who=user?.id;
    const stillCurrent=()=>generation===comGeneration && who===user?.id && profile?.is_approved;
    const refreshButton=$('com-refresh');refreshButton.disabled=true;
    $('message-submit').disabled=true;
    comStatus('Checking your groups and COM history…');
    try{
      requireReady();
      const [groups,membership]=await Promise.all([
        api.from('portal_groups').select('slug,name,is_active,is_core').order('name'),
        api.rpc('portal_my_groups')
      ]);
      if(groups.error||membership.error)throw groups.error||membership.error;
      if(!stillCurrent())return;
      groupsCache=groups.data||[];profile.groups=membership.data||[];
      const viewGroups=profile.role==='admin'?groupsCache:profile.groups;
      const postingGroups=profile.role==='admin'?groupsCache.filter(g=>g.is_active):profile.groups;
      const filter=$('com-group-filter');const prior=filter.value;
      filter.replaceChildren();const all=node('option',profile.role==='admin'?'All groups':'All my groups');all.value='all';filter.append(all);
      for(const g of viewGroups){const opt=node('option',g.name+(g.is_active===false?' · archived':''));opt.value=g.slug;filter.append(opt);}
      filter.value=viewGroups.some(g=>g.slug===prior)?prior:'all';
      const selected=filter.value;
      const previousPost=$('message-category').value;
      fillGroupSelect($('message-category'),postingGroups,postingGroups.some(g=>g.slug===selected)?selected:(previousPost|| (postingGroups.some(g=>g.slug===pilotGroup)?pilotGroup:profile.assigned_category)));
      $('message-submit').disabled=!postingGroups.length;
      $('message-category').disabled=!postingGroups.length;
      $('com-announcement-tools').hidden=profile.role!=='admin';
      if(profile.role==='admin')fillGroupSelect($('announcement-audience'),postingGroups,selected==='all'?pilotGroup:selected,true);
      let announcementQuery=api.from('announcements').select('id,title,body,audience,created_by,created_at').order('created_at',{ascending:false}).order('id',{ascending:false});
      let messageQuery=api.from('group_messages').select('id,body,group_category,created_at,sender_id').order('created_at',{ascending:false}).order('id',{ascending:false});
      if(selected!=='all'){
        announcementQuery=announcementQuery.in('audience',['all',selected]);
        messageQuery=messageQuery.eq('group_category',selected);
      }
      const [announcements,messages]=await Promise.all([announcementQuery.limit(comLoaded+1),messageQuery.limit(comLoaded+1)]);
      if(announcements.error||messages.error)throw announcements.error||messages.error;
      if(!stillCurrent())return;
      const a=(announcements.data||[]).slice(0,comLoaded),m=(messages.data||[]).slice(0,comLoaded);
      const ids=[...new Set([...a,...m].map(x=>x.id))];
      const authorIds=[...new Set([...a.map(x=>x.created_by),...m.map(x=>x.sender_id)].filter(Boolean))];
      const requests=[ids.length?api.from('portal_com_reads').select('item_type,item_id').in('item_id',ids):Promise.resolve({data:[],error:null})];
      for(let i=0;i<authorIds.length;i+=200)requests.push(api.rpc('portal_com_authors',{p_ids:authorIds.slice(i,i+200)}));
      const details=await Promise.all(requests);const error=details.find(x=>x.error)?.error;if(error)throw error;
      if(!stillCurrent())return;
      comCache={userId:who,announcements:a,messages:m,reads:new Set(details[0].data.map(x=>x.item_type+':'+x.item_id)),authors:new Map(details.slice(1).flatMap(x=>x.data||[]).map(x=>[x.user_id,x.display_name])),more:(announcements.data||[]).length>comLoaded || (messages.data||[]).length>comLoaded};
      renderCOM();comStatus('Updated '+new Date().toLocaleTimeString()+'. Review markers are saved to your account.');
    }catch(e){
      if(generation!==comGeneration||who!==user?.id)return;
      comCache=null;clear('announcements-list');clear('messages-list');$('com-nav-count').hidden=true;
      $('com-review-summary').textContent='COM could not be refreshed. Your message draft has been kept.';
      comStatus(msgError(e),true);
    }finally{if(generation===comGeneration)refreshButton.disabled=false;}
  }
  $('com-refresh').addEventListener('click',()=>loadActiveCOM());
  $('com-group-filter').addEventListener('change',()=>{comLoaded=50;loadCOM();});
  $('com-search').addEventListener('input',renderCOM);
  $('com-unreviewed').addEventListener('change',renderCOM);
  $('com-more').addEventListener('click',()=>{comLoaded+=50;loadCOM();});
  $('message-body').addEventListener('input',()=>{$('message-count').textContent=$('message-body').value.length+' / 1800 characters';});
  $('message-form').addEventListener('submit',async e=>{
    e.preventDefault();const button=$('message-submit');if(button.disabled)return;
    const who=user?.id;button.disabled=true;
    try{
      requireReady();const body=$('message-body').value.trim();if(!body)throw Error('Write a message before posting.');
      const group_category=$('message-category').value;if(!group_category)throw Error('Choose an assigned group.');
      const {error}=await api.from('group_messages').insert({body,group_category});if(error)throw error;
      if(user?.id!==who)return;
      $('message-body').value='';$('message-count').textContent='0 / 1800 characters';
      await loadCOM();comStatus('Message posted to '+labelFor(group_category)+'.');
    }catch(e){if(user?.id===who)comStatus('Message was not posted: '+msgError(e),true);}
    finally{if(user?.id===who)button.disabled=false;}
  });

  function updateCOMBadge(){
    const count=groupUnread+directUnread, badge=$('com-nav-count');
    badge.textContent=String(count);badge.hidden=!count;
    badge.setAttribute('aria-label',count+' items awaiting your review');
  }
  function directStatus(message,error=false){$('direct-status').textContent=message;$('direct-status').className=error?'status error':'hint';}
  function directContact(){return directContacts.find(x=>x.user_id===directRecipient);}
  function resetDirect(){
    directGeneration++;directContacts=[];directRecipient='';directCache=null;directUnread=0;groupUnread=0;directSending=false;directDrafts.clear();
    $('direct-search').value='';$('direct-body').value='';$('direct-recipient').replaceChildren();$('direct-messages').replaceChildren();
    $('direct-form').hidden=true;$('direct-more').hidden=true;
    $('direct-title').textContent='Choose an individual';$('direct-status').textContent='Select an approved member to open a conversation.';
    $('com-mode').value='group';$('com-group-workspace').hidden=false;$('com-direct-workspace').hidden=true;
  }
  function renderDirectContacts(){
    const search=$('direct-search').value.trim().toLocaleLowerCase(),select=$('direct-recipient');
    select.replaceChildren();const placeholder=node('option','Select an individual');placeholder.value='';select.append(placeholder);
    const current=directContact();
    const matches=directContacts.filter(x=>[x.display_name,x.role].join(' ').toLocaleLowerCase().includes(search));
    const visible=current && !matches.some(x=>x.user_id===current.user_id)?[current,...matches]:matches;
    for(const person of visible){
      const unread=Number(person.unreviewed_count)||0;
      const label=person.display_name+' · '+(person.role==='admin'?'Administrator':'Member')+(person.can_send?'':' · History only')+(unread?' · '+unread+' awaiting review':'');
      const opt=node('option',label);opt.value=person.user_id;select.append(opt);
    }
    select.value=directRecipient;
    $('direct-contact-count').textContent=matches.length+' matching contact'+(matches.length===1?'':'s')+'. Approved contacts and your existing conversations are listed.';
    directUnread=directContacts.reduce((sum,x)=>sum+(Number(x.unreviewed_count)||0),0);updateCOMBadge();
  }
  function renderDirectMessages(){
    const list=clear('direct-messages'),person=directContact();
    $('direct-form').hidden=!person;
    $('direct-send').disabled=!person?.can_send || directSending;
    if(!person){$('direct-title').textContent='Choose an individual';$('direct-more').hidden=true;return;}
    $('direct-title').textContent='Conversation with '+person.display_name;
    $('direct-recipient-label').textContent='To: '+person.display_name;
    $('direct-permission-note').textContent=person.can_send?'Only you and this person can read these individual messages.':'Your existing conversation is available to read. New messages require both accounts to be active and currently permitted to contact one another.';
    if(!directCache || directCache.owner!==user?.id || directCache.target!==directRecipient){$('direct-more').hidden=true;return;}
    for(const item of [...directCache.items].reverse()){
      const own=item.sender_id===user.id,read=own || directCache.reads.has(item.id);
      const card=addItem(list,own?'You':person.display_name,item.body,dateTime(item.created_at));card.classList.add('direct-item');
      card.append(node('p',own?'Sent':read?'Reviewed':'Awaiting your review','meta'));
      if(!read){
        const b=node('button','Mark reviewed','btn secondary');b.type='button';
        b.addEventListener('click',async()=>{
          const owner=user?.id,target=directRecipient;b.disabled=true;
          try{
            requireReady();const {error}=await api.from('portal_direct_message_reads').insert({message_id:item.id});
            if(error && error.code!=='23505')throw error;
            if(user?.id!==owner || directCache?.target!==target)return;
            directCache.reads.add(item.id);person.unreviewed_count=Math.max(0,Number(person.unreviewed_count)-1);
            renderDirectMessages();renderDirectContacts();directStatus('Review saved for your account.');
            $('direct-status').tabIndex=-1;$('direct-status').focus({preventScroll:true});
          }catch(e){if(user?.id===owner)directStatus('Could not save review: '+msgError(e),true);b.disabled=false;}
        });card.append(b);
      }
    }
    if(!directCache.items.length)list.append(node('p','No messages with this person yet.','muted'));
    $('direct-more').hidden=!directCache.more;
  }
  async function loadDirectConversation(append=false){
    const generation=++directGeneration,owner=user?.id,target=directRecipient;
    if(!target){renderDirectMessages();directStatus('Choose an individual to open a conversation.');return;}
    const valid=()=>generation===directGeneration && owner===user?.id && target===directRecipient && profile?.is_approved;
    const offset=append && directCache?.target===target?directCache.nextOffset:0;
    $('direct-more').disabled=true;directStatus('Loading the individual conversation…');
    try{
      requireReady();
      const result=await api.from('portal_direct_messages').select('id,sender_id,recipient_id,body,created_at')
        .or('sender_id.eq.'+target+',recipient_id.eq.'+target).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+50);
      if(result.error)throw result.error;if(!valid())return;
      const page=(result.data||[]).slice(0,50);
      const prior=append && directCache?.target===target?directCache.items:[];
      const items=[...new Map([...prior,...page].map(x=>[x.id,x])).values()].sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));
      const readIds=items.filter(x=>x.recipient_id===owner).map(x=>x.id),requests=[];
      for(let i=0;i<readIds.length;i+=200)requests.push(api.from('portal_direct_message_reads').select('message_id').in('message_id',readIds.slice(i,i+200)));
      const receipts=await Promise.all(requests);const error=receipts.find(x=>x.error)?.error;if(error)throw error;if(!valid())return;
      directCache={owner,target,items,reads:new Set(receipts.flatMap(x=>x.data||[]).map(x=>x.message_id)),nextOffset:offset+page.length,more:(result.data||[]).length>50};
      renderDirectMessages();directStatus('Individual conversation updated '+new Date().toLocaleTimeString()+'.');
    }catch(e){
      if(!valid())return;directCache=null;clear('direct-messages');$('direct-more').hidden=true;directStatus(msgError(e),true);
    }finally{if(valid())$('direct-more').disabled=false;}
  }
  async function loadDirectContacts(){
    const generation=++directGeneration,owner=user?.id;
    $('com-refresh').disabled=true;directStatus('Checking the people you can contact…');
    try{
      requireReady();const {data,error}=await api.rpc('portal_direct_contacts');if(error)throw error;
      if(generation!==directGeneration || owner!==user?.id)return;
      directContacts=data||[];
      if(directRecipient && !directContact()){directRecipient='';directCache=null;$('direct-body').value='';}
      renderDirectContacts();renderDirectMessages();
      if(directRecipient)await loadDirectConversation();
      else directStatus(directContacts.length?'Choose an individual to open your private conversation.':'No individual contacts are available for your current access.');
    }catch(e){
      if(owner!==user?.id || generation!==directGeneration)return;
      directContacts=[];directCache=null;directRecipient='';renderDirectContacts();renderDirectMessages();directStatus(msgError(e),true);
    }finally{if(owner===user?.id && $('com-mode').value==='individual')$('com-refresh').disabled=false;}
  }
  function loadActiveCOM(){return $('com-mode').value==='individual'?loadDirectContacts():loadCOM();}
  $('com-mode').addEventListener('change',()=>{
    comGeneration++;directGeneration++;
    const individual=$('com-mode').value==='individual';
    $('com-group-workspace').hidden=individual;$('com-direct-workspace').hidden=!individual;
    loadActiveCOM();
  });
  $('direct-search').addEventListener('input',renderDirectContacts);
  $('direct-recipient').addEventListener('change',()=>{
    if(directRecipient)directDrafts.set(directRecipient,$('direct-body').value);
    directRecipient=$('direct-recipient').value;directCache=null;
    $('direct-body').value=directDrafts.get(directRecipient)||'';
    $('direct-count').textContent=$('direct-body').value.length+' / 1800 characters';
    renderDirectMessages();loadDirectConversation();
  });
  $('direct-body').addEventListener('input',()=>{
    if(directRecipient)directDrafts.set(directRecipient,$('direct-body').value);
    $('direct-count').textContent=$('direct-body').value.length+' / 1800 characters';
  });
  $('direct-more').addEventListener('click',()=>loadDirectConversation(true));
  $('direct-form').addEventListener('submit',async e=>{
    e.preventDefault();if(directSending)return;
    const owner=user?.id,target=directRecipient,person=directContact(),draft=$('direct-body').value;
    try{
      requireReady();if(!person?.can_send)throw Error('Choose a person you are permitted to contact.');
      const body=draft.trim();if(!body)throw Error('Write a message before sending.');
      directSending=true;$('direct-send').disabled=true;
      const {error}=await api.from('portal_direct_messages').insert({recipient_id:target,body});if(error)throw error;
      if(user?.id!==owner)return;
      if(directDrafts.get(target)===draft)directDrafts.delete(target);
      if(directRecipient===target){
        if($('direct-body').value===draft){$('direct-body').value='';$('direct-count').textContent='0 / 1800 characters';}
        await loadDirectConversation();directStatus('Individual message sent to '+person.display_name+'.');
      }
    }catch(e){if(owner===user?.id)directStatus('Message was not sent: '+msgError(e),true);}
    finally{if(owner===user?.id){directSending=false;renderDirectMessages();}}
  });

  async function loadSubmissions(){
    try{requireReady();const {data,error}=await api.from('submissions').select('id,title,body,feedback,reviewed_at,acknowledged_at,created_at').order('created_at',{ascending:false}).limit(50);if(error)throw error;
      const list=clear('submissions-list');
      if(!data.length)list.append(node('p','No submissions yet.','muted'));
      for(const x of data){const el=addItem(list,x.title,x.body,dateTime(x.created_at));
        el.append(node('p',x.reviewed_at?'Status: reviewed':'Status: awaiting review','meta'));
        if(x.feedback){el.append(node('strong','Feedback'));el.append(node('p',x.feedback));
          if(x.acknowledged_at)el.append(node('p','Acknowledged '+dateTime(x.acknowledged_at),'meta'));
          else {const b=node('button','Acknowledge feedback','btn secondary');b.type='button';b.addEventListener('click',async()=>{
            const {error}=await api.rpc('acknowledge_submission',{submission_id:x.id});if(error)status(msgError(error),'error');else{status('Feedback acknowledged.','ok');await loadSubmissions();}
          });el.append(b);}}
      }
    }catch(e){status(msgError(e),'error');}
  }
  $('submission-form').addEventListener('submit',async e=>{
    e.preventDefault();try{requireReady();const title=$('submission-title').value.trim(),body=$('submission-body').value.trim();if(!title||!body)return;
      const {error}=await api.from('submissions').insert({title,body});if(error)throw error;
      e.target.reset();status('Submission recorded for review.','ok');await loadSubmissions();
    }catch(e){status(msgError(e),'error');}
  });
  async function loadReleases(){
    try{requireReady();const {data,error}=await api.from('releases').select('title,version,notes,download_url,created_at').order('created_at',{ascending:false}).limit(30);if(error)throw error;
      const list=clear('releases-list');if(!data.length)list.append(node('p','No approved updates have been published.','muted'));
      for(const r of data){const item=addItem(list,`${r.title} · ${r.version}`,r.notes,dateTime(r.created_at));
        if(r.download_url && /^https:\/\//i.test(r.download_url)){const link=node('a','Download approved release');link.href=r.download_url;link.target='_blank';link.rel='noopener noreferrer';item.append(link);}
      }
    }catch(e){status(msgError(e),'error');}
  }
  // Administrative control center: database permissions are authoritative.
  function ctlButton(parent,label,handler,secondary=true){
    const b=node('button',label,'btn'+(secondary?' secondary':''));
    b.type='button';b.addEventListener('click',handler);parent.append(b);return b;
  }
  function makeGroupSelector(groups,preferred,label){
    const select=node('select');select.setAttribute('aria-label',label);
    fillGroupSelect(select,groups,preferred);return select;
  }
  async function performGroupAction(action,slug,name=null){
    if(['archive','delete'].includes(action) && !window.confirm(
        action==='delete'?'Permanently delete this unused group? This cannot be undone.':'Archive this group? Members will lose access to its records until restored.'))return;
    const {error}=await api.rpc('portal_group_action',{p_action:action,p_slug:slug,p_name:name});
    if(error){status(msgError(error),'error');return;}
    status('Group '+action+' operation completed.','ok');await loadAdmin();
  }
  async function performMemberAction(member,action,slug=null,value=null){
    const critical=['transfer','remove_group','suspend','reactivate','promote','demote'];
    const label={transfer:'Transfer primary group',remove_group:'Remove group access',suspend:'Suspend account',reactivate:'Reactivate account',promote:'Grant administrator privileges',demote:'Remove administrator privileges'}[action] || action;
    if(critical.includes(action) && !window.confirm(label+' for '+member.display_name+'?'))return;
    let reason='';
    if(critical.includes(action)){
      const entered=window.prompt('Reason for audit history (optional). Cancel to stop:','');
      if(entered===null)return;
      reason=entered.trim();
    }
    const {error}=await api.rpc('portal_member_action',{
      p_member_id:member.id,p_action:action,p_group_slug:slug,p_value:value,p_reason:reason
    });
    if(error){status(msgError(error),'error');return;}
    status('Member '+action+' operation completed.','ok');await loadAdmin();
  }
  function renderGroups(groups){
    const holder=clear('admin-groups');
    for(const g of groups){
      const card=node('article',null,'admin-item');holder.append(card);
      card.append(node('strong',g.name+(g.is_active?'':' · Archived')));
      card.append(node('p','Identifier: '+g.slug+(g.is_core?' · Core group':''),'meta'));
      const row=node('div',null,'admin-controls');card.append(row);
      const name=node('input');name.value=g.name;name.maxLength=80;name.setAttribute('aria-label','New name for '+g.name);
      row.append(name);
      ctlButton(row,'Save name',()=>performGroupAction('rename',g.slug,name.value));
      if(!g.is_core){
        ctlButton(row,g.is_active?'Archive':'Restore',()=>performGroupAction(g.is_active?'archive':'restore',g.slug));
        if(!g.is_active)ctlButton(row,'Delete if unused',()=>performGroupAction('delete',g.slug));
      }
    }
  }
  function renderMembers(members,memberships,groups){
    const holder=clear('admin-members');
    const activeGroups=groups.filter(g=>g.is_active);
    for(const m of members){
      const card=node('article',null,'admin-item');holder.append(card);
      card.append(node('strong',m.display_name||'Member'));
      const assigned=memberships.filter(x=>x.user_id===m.id);
      const names=assigned.map(x=>x.group_name).join(', ')||'No active assignments';
      card.append(node('p',`Role: ${m.role} · State: ${m.state} · Primary: ${labelFor(m.assigned_category)}`,'meta'));
      card.append(node('p','Group memberships: '+names,'admin-small'));
      if(m.id===user.id){card.append(node('p','Your own administrator privileges and assignments are protected from changes here.','hint'));continue;}
      const editing=node('div',null,'admin-controls');card.append(editing);
      const name=node('input');name.maxLength=120;name.value=m.display_name||'';
      name.setAttribute('aria-label','Member display name');editing.append(name);
      ctlButton(editing,'Save name',()=>performMemberAction(m,'rename',null,name.value));
      if(m.state==='pending'){
        card.append(node('p','Awaiting administrator approval below.','hint'));
        continue;
      }
      const lifecycle=node('div',null,'admin-controls');card.append(lifecycle);
      if(m.state==='active')ctlButton(lifecycle,'Suspend',()=>performMemberAction(m,'suspend'));
      if(m.state==='suspended')ctlButton(lifecycle,'Reactivate',()=>performMemberAction(m,'reactivate'));
      if(m.state==='active')ctlButton(lifecycle,m.role==='admin'?'Demote to member':'Promote to administrator',()=>performMemberAction(m,m.role==='admin'?'demote':'promote'));
      if(m.role==='member'&&m.state==='active'&&activeGroups.length){
        const transfer=node('div',null,'admin-controls');card.append(transfer);
        const choices=makeGroupSelector(activeGroups,m.assigned_category,'Destination group for '+m.display_name);
        transfer.append(choices);
        ctlButton(transfer,'Transfer primary group',()=>performMemberAction(m,'transfer',choices.value));
        ctlButton(transfer,'Add membership',()=>performMemberAction(m,'add_group',choices.value));
        const secondary=assigned.filter(x=>x.group_slug!==m.assigned_category);
        if(secondary.length){
          const removal=node('div',null,'admin-controls');card.append(removal);
          const removeSelect=makeGroupSelector(secondary.map(x=>({slug:x.group_slug,name:x.group_name})),null,'Additional group to remove');
          removal.append(removeSelect);
          ctlButton(removal,'Remove additional membership',()=>performMemberAction(m,'remove_group',removeSelect.value));
        }
      }
    }
    if(!members.length)holder.append(node('p','No member records.','muted'));
  }
  // K9.7: accessible two-pane file-manager-style group/member explorer.
  // The server remains authoritative. Browsing never mutates permissions.
  let directoryData={members:[],memberships:[],groups:[]};
  const directorySelection=new Set();
  const directoryGroupAll='__all_members__'; // UI sentinel; never sent to Supabase.
  function chosenDirectoryMembers(){
    return directoryData.members.filter(m=>directorySelection.has(m.id) && m.id!==user?.id && m.role==='member' && m.state==='active');
  }
  function eligibleDirectoryMember(m){return m.id!==user?.id && m.role==='member' && m.state==='active';}
  const searchInput=$('directory-search'),suggestions=$('directory-suggestions');
  let directoryMatches=[], directorySuggestionIndex=-1;
  function directorySearchText(m){
    return ((m.display_name||'')+' '+m.role+' '+m.state+' '+labelFor(m.assigned_category)+' '+
      directoryData.memberships.filter(x=>x.user_id===m.id).map(x=>x.group_name).join(' ')).toLocaleLowerCase();
  }
  function matchedDirectoryMembers(){
    const q=searchInput.value.trim().toLocaleLowerCase();
    if(!q)return [];
    return directoryData.members.filter(m=>directorySearchText(m).includes(q))
      .sort((a,b)=>{
        // Names beginning with what was typed appear first; all matches remain accessible.
        const ap=(a.display_name||'').toLocaleLowerCase().startsWith(q)?0:1;
        const bp=(b.display_name||'').toLocaleLowerCase().startsWith(q)?0:1;
        return ap-bp||(a.display_name||'').localeCompare(b.display_name||'');
      });
  }
  function closeDirectorySuggestions(){
    suggestions.hidden=true;directorySuggestionIndex=-1;directoryMatches=[];
    searchInput.setAttribute('aria-expanded','false');
    searchInput.removeAttribute('aria-activedescendant');
  }
  function highlightDirectoryMatch(parent,displayName,q){
    const i=displayName.toLocaleLowerCase().indexOf(q);
    if(i<0){parent.textContent=displayName;return;}
    parent.append(document.createTextNode(displayName.slice(0,i)));
    parent.append(node('mark',displayName.slice(i,i+q.length)));
    parent.append(document.createTextNode(displayName.slice(i+q.length)));
  }
  function chooseDirectorySuggestion(m){
    // Selecting a suggestion only opens that person's record; it never assigns permissions.
    $('directory-view').value='member';
    $('directory-member').value=m.id;
    searchInput.value='';
    directorySelection.clear();
    closeDirectorySuggestions();renderDirectory();
    $('directory-member').focus();
  }
  function setDirectorySuggestionIndex(index){
    directorySuggestionIndex=index;
    suggestions.querySelectorAll('[role="option"]').forEach((el,i)=>{
      el.setAttribute('aria-selected',String(i===index));
      if(i===index)el.scrollIntoView({block:'nearest'});
    });
    if(index>=0)searchInput.setAttribute('aria-activedescendant','directory-suggestion-'+index);
    else searchInput.removeAttribute('aria-activedescendant');
  }
  function updateDirectorySuggestions(){
    const q=searchInput.value.trim().toLocaleLowerCase();
    suggestions.replaceChildren();directorySuggestionIndex=-1;
    searchInput.removeAttribute('aria-activedescendant');
    if(!q){closeDirectorySuggestions();return;}
    directoryMatches=matchedDirectoryMembers();
    const shown=directoryMatches.slice(0,8);
    suggestions.hidden=false;searchInput.setAttribute('aria-expanded','true');
    if(!shown.length){
      suggestions.append(node('div','No member names match your search.','member-search-message'));
      return;
    }
    for(const [i,m] of shown.entries()){
      const opt=node('button',null,'member-suggestion');opt.type='button';
      opt.id='directory-suggestion-'+i;opt.setAttribute('role','option');
      opt.setAttribute('aria-selected','false');
      const name=node('strong');highlightDirectoryMatch(name,m.display_name||'Member',q);
      opt.append(name,node('small',m.role+' · '+m.state+' · Primary: '+labelFor(m.assigned_category)));
      opt.addEventListener('click',()=>chooseDirectorySuggestion(m));
      suggestions.append(opt);
    }
    if(directoryMatches.length>shown.length){
      suggestions.append(node('div','Showing '+shown.length+' of '+directoryMatches.length+' matches. Refine the name to narrow results.','member-search-message'));
    }
  }
  function directoryRows(){
    const mode=$('directory-view').value;
    const group=$('directory-group').value;
    const selectedMember=$('directory-member').value;
    let subset;
    if(mode==='member')subset=directoryData.members.filter(m=>m.id===selectedMember);
    else if(group===directoryGroupAll)subset=directoryData.members;
    else {
      const ids=new Set(directoryData.memberships.filter(m=>m.group_slug===group).map(m=>m.user_id));
      subset=directoryData.members.filter(m=>ids.has(m.id));
    }
    const q=$('directory-search').value.trim().toLocaleLowerCase();
    // Explicit search is global, even while an empty/archived group is open.
    if(q)subset=directoryData.members.filter(m=>directorySearchText(m).includes(q));
    return subset.sort((a,b)=>(a.display_name||'').localeCompare(b.display_name||''));
  }
  function updateDirectorySelected(){
    const count=chosenDirectoryMembers().length;
    $('directory-selected-count').textContent=count+' member'+(count===1?'':'s')+' selected';
    $('directory-apply').disabled=!count;
    $('directory-clear').disabled=!count;
    $('directory-select-all').disabled=!directoryRows().some(eligibleDirectoryMember);
  }
  function renderDirectory(){
    const {members,memberships,groups}=directoryData;
    const mode=$('directory-view').value;
    const group=$('directory-group').value||directoryGroupAll;
    $('directory-group-wrap').hidden=true; // Folder selection happens in the left pane.
    $('directory-member-wrap').hidden=mode!=='member';
    const summaries=clear('directory-summary');
    const folder=(name,slug,count,archived=false)=>{
      const b=node('button');b.type='button';
      b.setAttribute('aria-current',String(mode==='group' && group===slug));
      b.setAttribute('aria-label','Open '+name+' folder, '+count+' member'+(count===1?'':'s')+(archived?', archived':''));
      b.append(node('span',(archived?'🗃️ ':'📁 ')+name,'explorer-folder-name'));
      b.append(node('span',String(count),'explorer-folder-count'));
      b.addEventListener('click',()=>{
        $('directory-view').value='group';$('directory-group').value=slug;
        // Keep chosen members across folders, as in a multi-selection file manager.
        renderDirectory();
      });
      summaries.append(b);
    };
    folder('All members',directoryGroupAll,members.length);
    for(const g of groups){
      const count=new Set(memberships.filter(m=>m.group_slug===g.slug).map(m=>m.user_id)).size;
      folder(g.name,g.slug,count,!g.is_active);
    }
    const groupRecord=groups.find(g=>g.slug===group);
    const selectedRecord=members.find(m=>m.id===$('directory-member').value);
    const isSearching=Boolean($('directory-search').value.trim());
    $('directory-path').textContent=isSearching ? 'Search results / All members' : (mode==='member' ?
      'Members / '+(selectedRecord?.display_name||'Select a member') :
      'Groups / '+(groupRecord?.name||'All members')+(groupRecord && !groupRecord.is_active?' · Archived':''));
    const target=clear('directory-results');
    const rows=directoryRows();
    $('directory-visible-count').textContent=rows.length+' shown';
    if(!rows.length)target.append(node('p',mode==='group'?'No matching members in this folder.':'No matching member.','muted'));
    for(const m of rows){
      const item=node('label',null,'directory-member');target.append(item);
      const cb=node('input');cb.type='checkbox';cb.value=m.id;
      cb.checked=directorySelection.has(m.id);
      cb.disabled=!eligibleDirectoryMember(m);
      cb.setAttribute('aria-label','Select '+(m.display_name||'member'));
      cb.addEventListener('change',()=>{
        if(cb.checked)directorySelection.add(m.id);else directorySelection.delete(m.id);
        updateDirectorySelected();
      });
      item.append(cb);
      const detail=node('div');item.append(detail);
      const nameLine=node('div',null,'directory-name-line');
      const memberName=m.display_name||'Member';
      nameLine.append(node('strong','👤 '+memberName));
      const copyName=node('button','Copy name','btn secondary copy-member-name');
      copyName.type='button';
      copyName.setAttribute('aria-label','Copy '+memberName+' to clipboard');
      copyName.title='Copy member name to clipboard';
      // A button is needed because native <select> options cannot be highlighted/copied.
      // Keep copying independent from the member-selection checkbox.
      copyName.addEventListener('click',async e=>{
        e.preventDefault();e.stopPropagation();
        let didCopy=false;
        try{
          if(navigator.clipboard?.writeText){
            await navigator.clipboard.writeText(memberName);
            didCopy=true;
          }
        }catch{}
        if(!didCopy){
          const input=node('textarea');
          input.value=memberName;
          input.setAttribute('aria-hidden','true');
          input.setAttribute('tabindex','-1');
          input.style.cssText='position:fixed;left:-10000px;top:0;opacity:0';
          document.body.append(input);
          input.focus();input.select();
          try{didCopy=document.execCommand('copy');}catch{}
          input.remove();copyName.focus();
        }
        copyName.textContent=didCopy?'Copied ✓':'Copy unavailable';
        if(!didCopy)status('Clipboard access was blocked. Try highlighting the member name in the card and right-clicking Copy.','error');
      });
      nameLine.append(copyName);
      detail.append(nameLine);
      const groupsForMember=memberships.filter(x=>x.user_id===m.id).map(x=>x.group_name);
      detail.append(node('div',`${m.role} · ${m.state} · Primary: ${labelFor(m.assigned_category)}`,'directory-secondary'));
      detail.append(node('div','Memberships: '+(groupsForMember.join(', ')||'None'),'directory-secondary'));
      if(cb.disabled)detail.append(node('div',m.id===user?.id?
        'Your own administrator account is protected.':'This account is not an active member.','hint'));
    }
    const activeGroups=groups.filter(g=>g.is_active);
    const select=$('directory-target');const prior=select.value;
    fillGroupSelect(select,activeGroups,prior || (activeGroups[0]?.slug||''));
    $('directory-target-wrap').hidden=$('directory-action').value==='suspend';
    updateDirectorySelected();
  }
  function setupDirectory(members,memberships,groups){
    directoryData={members,memberships,groups};
    directorySelection.clear();
    const groupInput=$('directory-group'), memberInput=$('directory-member');
    const gWas=groupInput.value, mWas=memberInput.value;
    groupInput.replaceChildren();
    const all=node('option','All members');all.value=directoryGroupAll;groupInput.append(all);
    for(const g of groups){const option=node('option',g.name);option.value=g.slug;groupInput.append(option);}
    groupInput.value=(gWas===directoryGroupAll||groups.some(g=>g.slug===gWas))?gWas:directoryGroupAll;
    memberInput.replaceChildren();
    for(const m of [...members].sort((a,b)=>(a.display_name||'').localeCompare(b.display_name||''))){
      const option=node('option',m.display_name||'Member');option.value=m.id;memberInput.append(option);
    }
    if(members.some(m=>m.id===mWas))memberInput.value=mWas;
    renderDirectory();
    if(searchInput.value.trim() && !suggestions.hidden)updateDirectorySuggestions();
  }
  async function applyDirectoryAction(){
    const targets=chosenDirectoryMembers();const action=$('directory-action').value;
    const group=$('directory-target').value;
    if(!targets.length){status('Select an active member first.','error');return;}
    if(targets.length>20){status('Limit a bulk change to 20 members.','error');return;}
    if(action!=='suspend' && !directoryData.groups.some(g=>g.slug===group && g.is_active)){
      status('Select an active destination group.','error');return;
    }
    const label={transfer:'transfer the primary group to',add_group:'add membership in',remove_group:'remove additional membership in',suspend:'suspend'}[action];
    const detail=action==='suspend'?'':(' '+labelFor(group));
    if(!window.confirm('Apply '+label+detail+' for '+targets.length+' selected member(s)? Each change will be audited.'))return;
    const reason=window.prompt('Audit reason for this action (Cancel to stop):','');
    if(reason===null)return;
    const errors=[];let count=0;
    for(const m of targets){
      const {error}=await api.rpc('portal_member_action',{
        p_member_id:m.id,p_action:action,p_group_slug:action==='suspend'?null:group,p_value:null,p_reason:reason.trim()
      });
      if(error)errors.push((m.display_name||'Member')+': '+msgError(error));
      else count++;
    }
    status(`${count} of ${targets.length} action(s) completed.`+(errors.length?' '+errors.join(' | '):''),errors.length?'error':'ok');
    await loadAdmin();
  }
  $('directory-view').addEventListener('change',()=>{directorySelection.clear();renderDirectory();});
  $('directory-group').addEventListener('change',renderDirectory);
  $('directory-member').addEventListener('change',()=>{directorySelection.clear();renderDirectory();});
  searchInput.addEventListener('input',()=>{renderDirectory();updateDirectorySuggestions();});
  searchInput.addEventListener('focus',()=>{if(searchInput.value.trim())updateDirectorySuggestions();});
  searchInput.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !suggestions.hidden){e.preventDefault();closeDirectorySuggestions();return;}
    const shown=directoryMatches.slice(0,8);
    if(suggestions.hidden || !shown.length)return;
    if(e.key==='ArrowDown' || e.key==='ArrowUp'){
      e.preventDefault();
      const next=e.key==='ArrowDown'?(directorySuggestionIndex+1)%shown.length:
        (directorySuggestionIndex+shown.length-1)%shown.length;
      setDirectorySuggestionIndex(next);
    }else if(e.key==='Enter'){
      e.preventDefault();
      chooseDirectorySuggestion(shown[directorySuggestionIndex<0?0:directorySuggestionIndex]);
    }
  });
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('.member-search-wrap'))closeDirectorySuggestions();
  });
  document.addEventListener('montesano:view-changed',closeDirectorySuggestions);
  $('directory-select-all').addEventListener('click',()=>{
    const visible=directoryRows().filter(eligibleDirectoryMember);
    if(directorySelection.size+visible.length>20){status('Bulk actions are limited to 20 members at a time.','error');return;}
    for(const m of visible)directorySelection.add(m.id);
    renderDirectory();
  });
  $('directory-clear').addEventListener('click',()=>{directorySelection.clear();renderDirectory();});
  $('directory-action').addEventListener('change',renderDirectory);
  $('directory-apply').addEventListener('click',()=>applyDirectoryAction().catch(e=>status(msgError(e),'error')));

  // Scheduled events are manual records only. No automatic backup is executed here.
  function renderSchedule(events,runs,members){
    const holder=clear('schedule-events');
    const byId=new Map(members.map(m=>[m.id,m.display_name||'Member']));
    if(!events.length)holder.append(node('p','No scheduled events yet.','muted'));
    const active=events.filter(e=>e.state==='scheduled').sort((a,b)=>new Date(a.due_at)-new Date(b.due_at));
    const inactive=events.filter(e=>e.state!=='scheduled');
    for(const event of [...active,...inactive]){
      const item=node('article',null,'admin-item');holder.append(item);
      item.append(node('strong',event.title));
      let state=event.state.charAt(0).toUpperCase()+event.state.slice(1);
      if(event.state==='scheduled' && Date.parse(event.due_at)<Date.now())state='Overdue';
      item.append(node('p',`${state} · ${event.kind} · ${event.recurrence} · Due: ${dateTime(event.due_at)}`,'meta'));
      item.append(node('p','Assigned: '+(byId.get(event.assigned_to)||'Unassigned')+' · Manually completed: '+event.completion_count,'admin-small'));
      if(event.notes)item.append(node('p',event.notes));
      if(event.kind==='backup')item.append(node('p','Backup task: scheduling/completing this entry does NOT create or verify a backup.','hint'));
      const buttons=node('div',null,'schedule-actions');item.append(buttons);
      if(event.state==='scheduled'){
        ctlButton(buttons,'Record manual completion',async()=>{
          const note=window.prompt('Completion note (manual record only). For backup tasks, describe the actual export and independent verification. Cancel to stop:','');
          if(note===null)return;
          if(!window.confirm('Record manual completion? This DOES NOT execute or verify a backup.'))return;
          const {error}=await api.rpc('portal_event_action',{p_event_id:event.id,p_action:'complete',p_note:note.trim()});
          if(error)status(msgError(error),'error');else{status('Manual event completion recorded.','ok');await loadAdmin();}
        });
        ctlButton(buttons,'Cancel event',async()=>{
          if(!window.confirm('Cancel this planned event?'))return;
          const {error}=await api.rpc('portal_event_action',{p_event_id:event.id,p_action:'cancel',p_note:''});
          if(error)status(msgError(error),'error');else{status('Event cancelled.','ok');await loadAdmin();}
        });
      } else if(event.state==='cancelled'){
        ctlButton(buttons,'Restore schedule',async()=>{
          const {error}=await api.rpc('portal_event_action',{p_event_id:event.id,p_action:'restore',p_note:''});
          if(error)status(msgError(error),'error');else{status('Schedule restored.','ok');await loadAdmin();}
        });
      }
    }
    const history=clear('schedule-history');
    if(!runs.length)history.append(node('p','No recorded completions.','muted'));
    for(const run of runs){
      const match=events.find(e=>e.id===run.event_id);
      const title=match?.title||'Event';
      addItem(history,title,(run.completion_note||'No completion notes')+' · Not independently backup-verified',`Due ${dateTime(run.due_at)} · Manually recorded ${dateTime(run.completed_at)}`);
    }
  }
  $('schedule-create-form').addEventListener('submit',async e=>{
    e.preventDefault();
    const due=new Date($('schedule-due').value);
    if(!Number.isFinite(due.getTime())){status('Choose a valid due date and time.','error');return;}
    const {error}=await api.rpc('portal_event_create',{
      p_title:$('schedule-title').value.trim(),p_kind:$('schedule-kind').value,
      p_due_at:due.toISOString(),p_recurrence:$('schedule-recurrence').value,
      p_assigned_to:$('schedule-assignee').value||null,p_notes:$('schedule-notes').value.trim()
    });
    if(error){status(msgError(error),'error');return;}
    e.target.reset();status('Event scheduled in the register; no background job has been started.','ok');await loadAdmin();
  });
  async function loadAdmin(){
    if(profile?.role!=='admin'||!profile?.is_approved)return;
    try{
      const [memberships,members,groups,submissions,audit,events,runs]=await Promise.all([
        api.rpc('portal_admin_memberships'),
        api.rpc('portal_admin_members'),
        api.from('portal_groups').select('slug,name,is_active,is_core,created_at').order('name'),
        api.from('submissions').select('id,title,body,feedback,reviewed_at,acknowledged_at,created_at,submitted_by').order('created_at',{ascending:false}).limit(80),
        api.rpc('portal_recent_audit'),
        api.from('portal_scheduled_events').select('id,title,kind,due_at,recurrence,assigned_to,notes,state,completion_count,last_completed_at').order('due_at',{ascending:true}).limit(100),
        api.rpc('portal_event_run_history')
      ]);
      const error=memberships.error||members.error||groups.error||submissions.error||audit.error||events.error||runs.error;
      if(error)throw error;
      groupsCache=groups.data||[];
      renderGroups(groupsCache);
      renderMembers(members.data||[],memberships.data||[],groupsCache);
      setupDirectory(members.data||[],memberships.data||[],groupsCache);
      renderSchedule(events.data||[],runs.data||[],members.data||[]);
      const assignee=$('schedule-assignee');const was=assignee.value;
      assignee.replaceChildren();const none=node('option','Unassigned');none.value='';assignee.append(none);
      for(const m of (members.data||[]).filter(x=>x.state==='active')){
        const option=node('option',m.display_name||'Member');option.value=m.id;assignee.append(option);
      }
      assignee.value=[...assignee.options].some(x=>x.value===was)?was:'';
      const activeGroups=groupsCache.filter(g=>g.is_active);
      const pending=clear('admin-pending');
      for(const m of (members.data||[]).filter(x=>x.state==='pending')){
        const item=addItem(pending,m.display_name||'Member','Requested group: '+labelFor(m.requested_category),dateTime(m.created_at));
        const row=node('div',null,'admin-controls');item.append(row);
        const chooser=makeGroupSelector(activeGroups,pilotGroup,'Assign initial approved group');row.append(chooser);
        ctlButton(row,'Approve member',async()=>{
          if(!window.confirm('Approve '+(m.display_name||'this account')+' into '+labelFor(chooser.value)+'?'))return;
          const {error}=await api.rpc('approve_member',{member_id:m.id,member_category:chooser.value});
          if(error)status(msgError(error),'error');else{status('Member access approved.','ok');await loadAdmin();}
        },false);
      }
      if(!(members.data||[]).some(x=>x.state==='pending'))pending.append(node('p','No pending access requests.','muted'));
      const list=clear('admin-submissions');
      if(!submissions.data.length)list.append(node('p','No pilot submissions.','muted'));
      for(const x of submissions.data){const item=addItem(list,x.title,x.body,`${dateTime(x.created_at)} · ${x.reviewed_at?'Reviewed':'Awaiting review'}${x.acknowledged_at?' · Acknowledged':''}`);
        const field=node('textarea');field.value=x.feedback||'';field.maxLength=4000;field.setAttribute('aria-label','Assessment feedback for '+x.title);
        const b=node('button',x.reviewed_at?'Update feedback':'Submit feedback','btn');b.type='button';b.addEventListener('click',async()=>{
          const {error}=await api.rpc('review_submission',{submission_id:x.id,review_text:field.value.trim()});if(error)status(msgError(error),'error');else{status('Feedback saved.','ok');await loadAdmin();}
        });item.append(field,b);
      }
      const log=clear('admin-audit');
      if(!audit.data.length)log.append(node('p','No administrative changes recorded yet.','muted'));
      for(const event of audit.data)addItem(log,event.action,event.details||'Recorded',dateTime(event.occurred_at)+(event.target_group?' · '+event.target_group:''));
      fillGroupSelect($('announcement-audience'),activeGroups,$('announcement-audience').value,true);
    }catch(e){status(msgError(e),'error');}
  }
  $('group-create-form').addEventListener('submit',async e=>{
    e.preventDefault();
    const name=$('group-new-name').value.trim();
    let slug=name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
    if(!/^[a-z][a-z0-9-]{1,47}$/.test(slug)){status('Use a group name that produces a 2-48 character identifier beginning with a letter.','error');return;}
    await performGroupAction('create',slug,name);
    if($('group-new-name'))$('group-new-name').value='';
  });
  $('announcement-form').addEventListener('submit',async e=>{
    e.preventDefault();try{if(profile?.role!=='admin')throw Error('Administrator access required.');
      const {error}=await api.from('announcements').insert({title:$('announcement-title').value.trim(),body:$('announcement-body').value.trim(),audience:$('announcement-audience').value});
      if(error)throw error;e.target.reset();status('Announcement published.','ok');await loadCOM();
    }catch(err){status(msgError(err),'error');}
  });
  $('release-form').addEventListener('submit',async e=>{
    e.preventDefault();try{if(profile?.role!=='admin')throw Error('Administrator access required.');
      const download_url=$('release-url').value.trim();if(download_url&&!/^https:\/\//i.test(download_url))throw Error('Use an HTTPS link only.');
      const {error}=await api.from('releases').insert({title:$('release-title').value.trim(),version:$('release-version').value.trim(),notes:$('release-notes').value.trim(),download_url:download_url||null});
      if(error)throw error;e.target.reset();status('Approved update notice published.','ok');
    }catch(err){status(msgError(err),'error');}
  });
})();
