'use strict';
const $=id=>document.getElementById(id);
let page='dashboard',state={profiles:[],apps:[],language:'fa',theme:'dark',mode:'apps',connection:{status:'disconnected',upload:0,download:0},encryption:false};
const api=window.azadi;
const appIcons=new Map();let runningApps=null,iconRequest=false;
const isUnix=()=>['darwin','linux'].includes(state.platform);
const basename=file=>file.split(isUnix()?'/':'\\').pop();
const sameApp=(a,b)=>isUnix()?a===b:a.toLowerCase()===b.toLowerCase();
const hasApp=filename=>chosenFiles().some(p=>sameApp(p,filename));
const appMatches=filename=>filename.toLocaleLowerCase().includes($('app-search').value.trim().toLocaleLowerCase());
function rememberIcons(items){for(const item of items||[]){if(item.path)appIcons.set(item.path.toLowerCase(),item.icon||null);}}
function appAvatar(filename){
 const avatar=el('span','app-avatar'),src=appIcons.get(filename.toLowerCase());
 avatar.textContent=basename(filename).slice(0,1).toUpperCase();
 if(typeof src==='string'&&/^data:image\/png;base64,/.test(src)){const img=el('img');img.src=src;img.alt='';img.width=32;img.height=32;img.addEventListener('error',()=>img.remove());avatar.append(img);}
 return avatar;
}
async function loadAppIcons(){
 if(iconRequest||!api?.appIcons||!chosenFiles().some(p=>!appIcons.has(p.toLowerCase())))return;
 iconRequest=true;
 try{const result=await api.appIcons();if(result?.ok){rememberIcons(result.data);quickApps();appRows($('apps-list'));}}catch{}finally{iconRequest=false;}
}

const t=key=>{
 const messages=window.messages[state.language]||window.messages.en;
 if(isUnix()&&messages['unix_'+key])return messages['unix_'+key];
 return messages[key]||window.messages.en[key]||key;
};
const el=(tag,cls,content)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e;};
function iconElement(name,cls=''){const e=el('span',cls);e.innerHTML=window.icon(name);return e;}
const toastQueue=[];
function toast(message,error=false){
 if(toastQueue.some(item=>item.message===message)||toast.current===message)return;
 toastQueue.push({message,error});if(!toast.current)showToast();
}
function showToast(){
 const item=toastQueue.shift();if(!item){toast.current=null;return;}
 toast.current=item.message;const box=$('toast');const icon=iconElement(item.error?'errorCircle':'info','k-alert__icon');
 icon.setAttribute('aria-hidden','true');
 const content=el('div','k-alert__content');
 content.append(el('p','k-alert__title',item.message));
 box.classList.toggle('k-alert--error',item.error);
 box.classList.toggle('k-alert--info',!item.error);
 box.replaceChildren(icon,content);
 const dismiss=el('button','toast-dismiss k-alert__close','×');dismiss.type='button';dismiss.setAttribute('aria-label',t('dismiss'));
 let closed=false;const close=()=>{if(closed)return;closed=true;clearTimeout(toast.timer);box.classList.remove('visible');setTimeout(()=>{toast.current=null;showToast();},180);};
 dismiss.addEventListener('click',close);box.append(dismiss);box.classList.toggle('error',item.error);box.classList.add('visible');
 box.setAttribute('role',item.error?'alert':'status');box.setAttribute('aria-live',item.error?'assertive':'polite');
 toast.timer=setTimeout(close,item.error?10000:5000);
}
async function call(name,...args){
 if(!api){toast(t('preview'));return null;}
 try{
  const result=await api[name](...args);
  if(!result?.ok){const key=result?.error || 'operationFailed';let message=t(key);if(key==='invalidProfile'&&result.detail&&result.detail!==key)message+='\n'+result.detail;if($('subscription-dialog').open&&name==='addSubscription')$('subscription-error').textContent=message;else if($('import-dialog').open)$('import-error').textContent=message;else toast(message,true);return null;}
  if(result.data?.connection){state=result.data;render();}return result.data;
 }catch{if(name==='addSubscription')$('subscription-error').textContent=t('subscriptionFailed');else toast(t('operationFailed'),true);return null;}
}
function navigate(value){page=value;if(page==='usage')renderUsage();document.querySelectorAll('.view').forEach(e=>e.classList.toggle('active',e.id==='view-'+page));document.querySelectorAll('.nav-item').forEach(e=>e.classList.toggle('active',e.dataset.page===page));updateTitles();$('workspace-content').scrollTop=0;}
function updateTitles(){$('page-title').textContent=t(page+'Title');$('page-subtitle').textContent=t(page+'Sub');}
function formatBytes(bytes){if(!bytes)return '0 B';const i=Math.min(4,Math.floor(Math.log(bytes)/Math.log(1024)));return (bytes/1024**i).toFixed(i?1:0)+' '+['B','KB','MB','GB','TB'][i];}
function duration(){if($('timer-remaining'))$('timer-remaining').textContent=state.disconnectAt?Math.max(0,Math.ceil((state.disconnectAt-Date.now())/60000))+' min':'';const seconds=state.connection.startedAt?Math.max(0,Math.floor((Date.now()-state.connection.startedAt)/1000)):0;$('duration').textContent=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(s=>String(s).padStart(2,'0')).join(':');}
function empty(target,title,subtitle,action){
 const row=el('div','empty');row.append(iconElement('layers','empty-icon'));const content=el('div');content.append(el('strong','',t(title)),el('p','',t(subtitle)));row.append(content);
 if(action){const button=el('button','button secondary',t(action.label));button.disabled=controlsLocked();button.addEventListener('click',action.click);row.append(button);}target.append(row);
}
const chosenFiles=()=>state.mode==='single'?(state.singleApp?[state.singleApp]:[]):state.apps;
const controlsLocked=()=>['connected','connecting'].includes(state.connection.status)||!!state.networkLock?.active||!!state.networkLock?.unknown;
const serviceLabels={
 openai:['OpenAI','ChatGPT · API · Sora'],claude:['Claude','Anthropic · Claude Code'],
 spotify:['Spotify','Spotify · Spotify CDN'],youtube:['YouTube','Music · Googlevideo'],
 telegram:['Telegram','Telegram Web · MTProto'],gemini:['Gemini','Google AI Studio · API'],
 radiojavan:['Radio Javan','Radiojavan.com']
};
function renderSites(){
 const show=state.mode==='sites',selected=state.sites||[];
 $('site-panel').classList.toggle('hidden',!show);
 for(const id of ['app-tools','app-filter','apps-list','apps-notice'])$(id).classList.toggle('hidden',show);
 $('running-list').classList.toggle('hidden',show||runningApps===null);
 if(!show)return;
 $('site-count').textContent=selected.length.toLocaleString(state.language)+' / '+Object.keys(serviceLabels).length.toLocaleString(state.language);
 const grid=$('site-grid');
 if(!grid.children.length){
  for(const [id,[name,caption]] of Object.entries(serviceLabels)){
   const tile=el('label','site-tile'),meta=el('div','item-meta');
   const input=el('input');input.type='checkbox';input.id='site-'+id;
   input.setAttribute('aria-label',name);
   meta.dir='ltr';meta.append(el('strong','',name),el('small','',caption));
   input.addEventListener('change',async()=>{
    const sites=Object.keys(serviceLabels).filter(key=>$('site-'+key).checked);
    grid.inert=true;
    try{await call('preferences',{sites});}finally{grid.inert=false;renderSites();}
   });
   const badge=el('span','site-icon',id==='radiojavan'?'RJ':name[0]);
   tile.append(badge,meta,input);grid.append(tile);
  }
 }
 for(const id of Object.keys(serviceLabels)){
  $('site-'+id).checked=selected.includes(id);
  $('site-'+id).disabled=controlsLocked();
 }
}
async function chooseSites(){
 if(await call('preferences',{mode:'sites'}))navigate('apps');
}
function quickApps(){
 const target=$('quick-app-list'),files=chosenFiles();
 target.replaceChildren();
 if(state.mode==='system'){target.textContent=t('systemModeSub');return;}
 const button=el('button','text-button');
 if(state.mode==='sites'){
  const names=(state.sites||[]).map(id=>serviceLabels[id]?.[0]).filter(Boolean);
  button.append(iconElement('globe'),el('bdi','',names.join(' · ')||t('chooseSites')));
  button.title=names.join(' · ');
 }else if(files.length){
  const filename=files[0];
  button.append(appAvatar(filename),el('bdi','',basename(filename)));
  if(files.length>1)button.append(el('span','count','+'+(files.length-1)));
  button.title=filename;
 }else button.append(iconElement('plus'),el('span','',t(state.mode==='single'?'chooseSingle':'noApps')));
 button.addEventListener('click',()=>navigate('apps'));
 target.append(button);
}
function appRows(target){
 target.replaceChildren();
 const single=state.mode==='single';
 const files=chosenFiles().filter(appMatches);
 $('app-search-count').textContent=files.length.toLocaleString(state.language);
 renderSites();
 $('route-hint').textContent=t(state.mode==='sites'?'siteHint':single?'singleHint':state.mode==='system'?'systemHint':'listHint');
 $('add-app').querySelector('[data-i18n]').textContent=t(single?(state.singleApp?'changeApp':'chooseSingle'):'addApp');
 $('apps-mode').value=state.mode;
 if(state.mode==='sites')return;
 if(!files.length){
  if(chosenFiles().length) empty(target,'noMatches','noMatchesSub');
  else if(state.mode!=='system') empty(target,single?'chooseSingle':'noApps','noAppsSub');
 }
 for(const filename of files){
  const name=basename(filename),row=el('div','item-row'),meta=el('div','item-meta');
  meta.append(el('strong','',name),el('small','',filename));
  row.append(appAvatar(filename),meta);
  if(!single){
   const only=el('button','button secondary',t('onlyApp'));
   only.disabled=controlsLocked();
   only.onclick=()=>call('focusApp',filename);
   row.append(only);
  } else row.append(el('span','protocol-pill',t('singleMode')));
  const remove=el('button','icon-button remove');
  remove.innerHTML=window.icon('trash');
  remove.setAttribute('aria-label',t('delete')+' '+name);
  remove.disabled=controlsLocked();
  remove.addEventListener('click',()=>call('removeApp',filename));
  row.append(remove);target.append(row);
 }
}
let reportId=0;
async function renderApplications(){
 const request=++reportId,date=$('app-date'),table=$('app-usage');
 const today=state.usage?.recent?.[0]?.date;
 if(!today||!api?.usageReport)return;
 if(!date.value||date.value===date.max)date.value=today;
 date.max=today;
 const oldest=new Date(today+'T00:00:00Z');
 oldest.setUTCDate(oldest.getUTCDate()-364);
 date.min=oldest.toISOString().slice(0,10);
 if(!date.checkValidity()){date.reportValidity();return;}
 const report=await call('usageReport',$('app-period').value,date.value);
 if(request!==reportId)return;
 table.replaceChildren();
 $('app-range').textContent=report?[...new Set([report.start,report.end])].join('  –  '):'';
 if(!report?.rows.length){
  const row=el('tr'),cell=el('td','muted',t(report?'noTraffic':'usageError'));
  cell.colSpan=4;row.append(cell);table.append(row);return;
 }
 const sum=report.rows.reduce((n,r)=>n+r.download+r.upload,0);
 for(const {name,download,upload} of report.rows){
  const row=el('tr'),label=el('th');
  label.append(el('bdi','',name||t('unassigned')));row.append(label);
  for(const n of [download,upload,download+upload]){
   const cell=el('td');cell.append(el('bdi','',formatBytes(n)));row.append(cell);
  }
  const bar=el('progress');bar.max=sum||1;bar.value=download+upload;
  bar.setAttribute('aria-hidden','true');row.lastChild.append(bar);table.append(row);
 }
}
for(const id of ['app-date','app-period'])$(id).addEventListener('change',renderApplications);
function renderUsage(){
 const usage=state.usage;
 const key=JSON.stringify([state.language,usage]);
 if(renderUsage.last===key)return;
 renderUsage.last=key;
 renderApplications();
 $('usage-error').classList.toggle('hidden',!usage?.error);
 const periods=$('periods');
 periods.replaceChildren();
 for(const period of ['day','week','month']){
  const {download,upload}=usage?.[period]||{download:0,upload:0};
  const tile=el('article','period '+period);
  const values=el('div','breakdown');
  for(const [icon,value,key] of [['arrowDown',download,'download'],['arrowUp',upload,'upload']]){
   const label=el('span');
   label.append(iconElement(icon),el('bdi','',formatBytes(value)));
   label.title=t(key);
   label.setAttribute('aria-label',t(key)+' '+formatBytes(value));
   values.append(label);
  }
  tile.append(el('h3','',t(period)),el('bdi','',formatBytes(download+upload)),values);
  periods.append(tile);
 }
 const rows=usage?.recent||[],max=Math.max(1,...rows.map(d=>d.download+d.upload));
 const format=new Intl.DateTimeFormat(state.language,{calendar:'gregory',day:'numeric',month:'short',year:'numeric'});
 const table=$('history');
 table.replaceChildren();
 for(const {date,download,upload} of rows){
  const row=el('tr');
  row.append(el('th','',format.format(new Date(date+'T12:00:00'))));
  for(const value of [download,upload,download+upload]){
   const cell=el('td');
   cell.append(el('bdi','',formatBytes(value)));
   row.append(cell);
  }
  const bar=el('progress');
  bar.max=max;bar.value=download+upload;bar.setAttribute('aria-hidden','true');
  row.lastChild.append(bar);
  table.append(row);
 }
}
function renderRunningApps(){
 const target=$('running-list');if(runningApps===null||state.mode==='sites')return;
 target.classList.remove('hidden');target.replaceChildren(el('h3','',t('runningApps')));
 if(!runningApps.length){target.append(el('p','muted',t('noRunning')));return;}
 const files=runningApps.filter(appMatches);
 if(!files.length){empty(target,'noMatches','noMatchesSub');return;}
 for(const filename of files){
  const row=el('div','item-row'),meta=el('div','item-meta');meta.append(el('strong','',basename(filename)),el('small','',filename));
  const add=el('button','button secondary',t(hasApp(filename)?'added':state.mode==='single'?'onlyApp':'addApp'));
  add.disabled=hasApp(filename)||['connected','connecting'].includes(state.connection.status)||!!state.networkLock?.active||!!state.networkLock?.unknown;
  add.addEventListener('click',()=>call('chooseApp',filename));row.append(appAvatar(filename),meta,add);target.append(row);
 }
}
function profileGroups(){
 return [{id:'local',name:t('localGroup')},...(state.subscriptions||[])].map(group=>({
  ...group,items:state.profiles.filter(p=>(p.groupId||'local')===group.id)
 })).filter(g=>g.items.length);
}
function profileCard(p){
 const selected=state.selectedId===p.id;
 const card=el('article','server-card'+(selected?' chosen':''));
 const select=el('button','server-select');
 select.type='button';
 select.disabled=!!controlsLocked();
 select.setAttribute('aria-pressed',String(selected));
 select.title=p.name+' · '+p.server;
 select.onclick=()=>{if(!selected)call('selectProfile',p.id);};
 const meta=el('span','server-meta');
 const title=el('bdi','',p.name);
 const address=el('bdi','',p.server);
 address.dir='ltr';
 meta.append(title,address);
 const label=el('span','server-protocol',p.protocol.toUpperCase());
 const color=['wireguard','vless','vmess','trojan','shadowsocks','tuic','hysteria2'].indexOf(p.protocol);
 card.dataset.tone=String((color+1)%4);
 const badge=el('span','server-badge',p.protocol.slice(0,2).toUpperCase());
 select.append(badge,meta,label);
 if(selected){
  const check=iconElement('check','server-check');
  check.append(el('span','sr-only',t('selected')));
  select.append(check);
 }
 card.append(select);
 if(!p.groupId){
  const remove=iconElement('trash');
  const button=el('button','icon-button remove');
  button.append(remove);
  button.disabled=!!controlsLocked();
  button.setAttribute('aria-label',t('delete')+' '+p.name);
  button.onclick=()=>{if(window.confirm(t('confirmDelete')))call('deleteProfile',p.id);};
  card.append(button);
 }
 return card;
}
function groupHeading(group,count){
 const head=el('header','group-heading');
 head.append(iconElement(group.id==='local'?'layers':'link','group-mark'));
 const copy=el('div','group-copy');
 const name=el('h3');
 name.append(el('bdi','',group.name),el('span','count',count.toLocaleString(state.language)));
 copy.append(name);head.append(copy);
 if(group.id==='local')return head;
 const updated=new Date(group.updatedAt).toLocaleString(state.language,{dateStyle:'medium',timeStyle:'short'});
 copy.append(el('small','',t('lastSync')+' · '+updated));
 if(group.skipped)copy.append(el('small','group-warn',group.skipped.toLocaleString(state.language)+' '+t('skipped')));
 if(group.error)copy.append(el('small','group-warn',t('syncFailed')));
 const sync=el('button','button secondary sync-group');
 sync.append(iconElement('refresh'),el('span','',t(group.refreshing?'refreshing':'syncGroup')));
 sync.setAttribute('aria-busy',String(!!group.refreshing));
 sync.disabled=!!(controlsLocked()||group.refreshing);
 sync.onclick=async()=>{if(await call('refreshSubscription',group.id))toast(t('syncOK'));};
 const remove=el('button','icon-button remove');
 remove.append(iconElement('trash'));
 remove.setAttribute('aria-label',t('removeGroup')+' '+group.name);
 remove.disabled=sync.disabled;
 remove.onclick=()=>{if(window.confirm(t('confirmGroup')))call('removeSubscription',group.id);};
 head.append(sync,remove);
 return head;
}
function renderProfiles(){
 const target=$('profiles-list'),filter=$('group-filter'),search=$('profile-search');
 const groups=profileGroups();
 const selected=state.profiles.find(p=>p.id===state.selectedId);
 $('profile-headline').textContent=selected?.name||t(state.profiles.length?'chooseProfile':'createLibrary');
 $('profile-description').textContent=selected?[selected.protocol.toUpperCase(),selected.server,groups.find(g=>g.id===(selected.groupId||'local'))?.name].join('   ·   '):t('profileIntro');
 $('add-subscription').disabled=!!controlsLocked();
 $('group-filter').setAttribute('aria-label',t('allGroups'));
 const previous=filter.value;
 filter.replaceChildren(new Option(t('allGroups'),''));
 for(const group of groups)filter.append(new Option(group.name,group.id));
 if(groups.some(g=>g.id===previous))filter.value=previous;
 filter.disabled=!groups.length;
 search.disabled=!groups.length;
 const query=search.value.trim().toLowerCase();
 let count=0;
 target.replaceChildren();
 for(const group of groups){
  if(filter.value&&filter.value!==group.id)continue;
  const items=group.items.filter(p=>[p.name,p.protocol,p.server,group.name].some(v=>v?.toLowerCase().includes(query)));
  if(!items.length)continue;
  count+=items.length;
  const section=el('section','server-group'),cards=el('div','server-grid');
  for(const p of items)cards.append(profileCard(p));
  section.append(groupHeading(group,items.length),cards);
  target.append(section);
 }
 $('profile-matches').textContent=count.toLocaleString(state.language);
 if(groups.length&&!count)empty(target,'noProfileMatches','noMatchesSub');
}
$('profile-search').addEventListener('input',renderProfiles);
$('group-filter').addEventListener('change',renderProfiles);
function openSubscription(value=''){
 if(controlsLocked())return;
 $('subscription-error').textContent='';
 $('group-url').value=value;
 $('subscription-dialog').showModal();
 $(value?'group-name':'group-url').focus();
}
$('add-subscription').onclick=()=>openSubscription();
$('close-subscription').onclick=()=>$('subscription-dialog').close();
$('subscription-dialog').addEventListener('close',()=>$('subscription-form').reset());
$('subscription-dialog').addEventListener('cancel',e=>{if($('submit-subscription').disabled)e.preventDefault();});
$('subscription-form').onsubmit=async e=>{
 e.preventDefault();
 const submit=$('submit-subscription');
 if(submit.disabled)return;
 $('subscription-error').textContent='';
 submit.textContent=t('refreshing');
 const fields=[submit,$('close-subscription'),$('group-url'),$('group-name')];
 fields.forEach(field=>field.disabled=true);
 try{
  const result=await call('addSubscription',$('group-name').value.trim(),$('group-url').value.trim());
  if(result){
   $('subscription-dialog').close();
   $('profile-search').value='';
   $('group-filter').value=result.subscriptions.at(-1).id;
   renderProfiles();navigate('profiles');toast(t('groupAdded'));
  }
 }finally{
  fields.forEach(field=>field.disabled=false);
  submit.textContent=t('saveSubscription');
 }
};
function subscriptionFromImport(){
 const value=$('profile-text').value.trim();
 $('import-dialog').close();clearImport();
 openSubscription(/^https:\/\/\S+$/i.test(value)?value:'');
}
$('import-subscription').onclick=subscriptionFromImport;

// The updater lives in the main process. Leaving the intro never cancels it
// or starts another check. Keep recovery and window controls reachable.
const intro={started:0,done:false};
function closeIntro(){
 if(intro.done)return;
 intro.done=true;
 clearTimeout(intro.deadline);
 clearTimeout(intro.finish);
 $('splash').classList.add('hidden');
 document.querySelector('.shell').inert=false;
}
function showUpdates(){
 closeIntro();
 navigate('updates');
 $('update-action').scrollIntoView({block:'center'});
 $('update-action').focus();
}
function renderIntro(update){
 const available=update.status==='available';
 $('update-badge').classList.toggle('hidden',!available);
 $('update-badge').title=t('update_available');
 if(intro.done)return;
 if(!state.startupCheck || state.networkLock?.active || state.networkLock?.unknown || state.connection.status!=='disconnected'){
  closeIntro();return;
 }
 if(!intro.started){
  intro.started=performance.now();
  intro.deadline=setTimeout(closeIntro,4800);
  $('skip-launch').focus({preventScroll:true});
 }
 const pending=['idle','checking'].includes(update.status);
 const label=pending?'launchCheck':update.status==='error'?'launchFailure':'update_'+update.status;
 $('launch-status').textContent=t(label)+(available?' · v'+update.version:'');
 $('review-update').classList.toggle('hidden',!available);
 $('splash').dataset.stage=pending?'checking':update.status;
 if(!pending && !intro.finish){
  const stay=available?4000:update.status==='error'?2000:900;
  intro.finish=setTimeout(closeIntro,Math.max(stay,1750-(performance.now()-intro.started)));
 }
}
$('skip-launch').addEventListener('click',closeIntro);
$('review-update').addEventListener('click',showUpdates);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!intro.done)closeIntro();});
function render(){
 document.querySelector('.version').textContent='v'+state.version;document.querySelector('.about strong span').textContent=state.version;
 const language=state.language==='en'?'en':'fa';document.documentElement.lang=language;document.documentElement.dir=language==='fa'?'rtl':'ltr';document.documentElement.dataset.theme=state.theme;
 if(render.language!==language||render.platform!==state.platform){
 render.platform=state.platform;
 const unix=isUnix();
 document.querySelector('[data-page=updates]').classList.toggle('hidden',unix);
 for(const id of ['kill-switch','open-shortcuts'])$(id).closest('.setting-row').classList.toggle('hidden',unix);
 document.querySelector('[data-i18n=killNotice]').closest('.k-alert').classList.toggle('hidden',unix);
 $('running-apps').classList.toggle('hidden',unix);
 $('unix-note').classList.toggle('hidden',!unix);
 render.language=language;document.querySelectorAll('[data-i18n]').forEach(e=>{e.textContent=t(e.dataset.i18n);});document.querySelectorAll('[data-i18n-placeholder]').forEach(e=>e.placeholder=t(e.dataset.i18nPlaceholder));}updateTitles();
 $('language').textContent=language==='fa'?'EN ⇄':'فا ⇄';$('profile-count').textContent=state.profiles.length.toLocaleString(language==='fa'?'fa-IR':'en-US');
 const status=state.connection.status;const active=status==='connected';const busy=status==='connecting';const locked=active||busy||state.networkLock?.active||state.networkLock?.unknown;
 $('orbital').className='connection-card '+status;
 for(const [id,key] of Object.entries({'apps-mode':'routing',language:'languageToggle',theme:'toggleTheme','close-import':'close','close-subscription':'close','win-close':'hideTray','win-max':'toggleMax','win-min':'minimize','kill-switch':'killSwitch','iran-direct':'iranDirect','direct-help':'helpDirect','close-direct':'close'})){
  $(id).setAttribute('aria-label',t(key));
 }
 $('status-title').textContent=t(status);$('status-caption').textContent=t(status+'Caption');$('connect-label').textContent=t(active?'disconnect':busy?'connecting':'connect');
 if(state.mode==='sites'&&state.killSwitch&&!busy&&!active)$('status-caption').textContent=t('siteLockShort');
 const retrying=busy&&state.connection.retrying;
 if(retrying&&!render.retrying){
  $('retry-message').classList.remove('hidden');
  render.retryTimer=setTimeout(()=>$('retry-message').classList.add('hidden'),4200);
 }else if(!retrying){
  clearTimeout(render.retryTimer);
  $('retry-message').classList.add('hidden');
 }
 render.retrying=retrying;
 if(retrying)$('status-title').textContent=t('retryTitle');
 if(active&&state.mode==='single'&&state.connection.vpnFlows!=null){
  const n=state.connection.vpnFlows;
  $('status-caption').textContent=n?t('vpnFlows')+' · '+n.toLocaleString(language):t('waitingFlow');
 }
 for(const key of ['smart','failover']) {
  $(key).checked=!!state[key];$(key).disabled=!!locked;
 }
 $('pool-size').textContent=t('pool')+' · '+(state.poolSize||0);
 if(active&&state.connection.degraded)$('status-caption').textContent=t(state.connection.checking?'findingRoute':'unhealthy');
 if(busy&&state.smart&&state.poolSize>1)$('status-caption').textContent=t('findingRoute');
 window.drawNetwork(state.connection,formatBytes);
 $('route-map').setAttribute('aria-label',t('mapHint'));
 $('route-map').title=t('mapHint');
 const exit=active&&state.connection.exit;
 $('exit-row').classList.toggle('hidden',!active);
 const country=exit?.country;
 const known=/^[A-Z]{2}$/.test(country);
 $('exit-flag').hidden=!known;
 if(known){
  const src='assets/flags/'+country.toLowerCase()+'.svg';
  if($('exit-flag').getAttribute('src')!==src)$('exit-flag').src=src;
  $('exit-country').textContent=new Intl.DisplayNames([language],{type:'region'}).of(country);
 }else $('exit-country').textContent=active?t('unknownExit'):'';
 $('exit-ip').textContent=exit?.ip||'';
 $('connect').disabled=busy||(!active&&(!!state.networkLock?.unknown||!!state.update?.required||state.update?.status==='checking'));$('connect').classList.toggle('secondary',active);
 $('download').textContent=formatBytes(state.connection.download);$('upload').textContent=formatBytes(state.connection.upload);$('latency').textContent=(state.connection.latency??'—')+' ms';duration();
 $('session-timer').disabled=!active; if(!state.disconnectAt)$('session-timer').value='0';
 const update=state.update||{status:'idle'};
 renderIntro(update);
 $('mandatory').classList.toggle('hidden',!update.required);
 $('minimum').textContent=update.required?t('minimumVersion')+' '+update.minimum:'';
 $('quick-direct').checked=!!state.iranDirect;
 $('quick-direct').disabled=!!locked;
 $('update-status').textContent=t('update_'+update.status)+(update.version?' · '+update.version:'')+(update.status==='downloading'?' · '+update.progress+'%':'');
 const downloading=update.status==='downloading', ready=update.status==='ready';
 const percent=ready?100:downloading?update.progress||0:0;
 const total=['available','ready','downloading'].includes(update.status)?update.total:0;
 $('local-version').textContent='v'+state.version;
 $('transfer-bar').value=percent;
 $('transfer-percent').textContent=percent+'%';
 $('transfer-size').textContent=total?formatBytes(ready?total:update.received||0)+' / '+formatBytes(total):'—';
 $('transfer-rate').textContent=downloading&&update.rate?formatBytes(update.rate)+'/s':'—';
 const eta=update.eta;
 $('transfer-time').textContent=downloading&&Number.isFinite(eta)?Math.floor(eta/60)+':'+String(eta%60).padStart(2,'0'):'—';
 $('update-note').textContent=t(update.error||'updateNote');
 $('update-action').textContent=t(downloading?'update_downloading':update.status==='checking'?'update_checking':update.status==='available'?'downloadUpdate':update.status==='ready'?'installUpdate':'checkUpdate');
 $('update-action').disabled=['checking','downloading'].includes(update.status);
 const lock=state.networkLock||{},protectedNetwork=!!lock.active;
 $('network-lock-banner').classList.toggle('hidden',!protectedNetwork&&!lock.unknown);
 $('lock-banner-title').textContent=t(lock.unknown?'lockUnknown':lock.complete===false?'lockIncomplete':'lockArmed');
 $('restore-network').disabled=busy;$('kill-switch').checked=!!state.killSwitch;$('kill-switch').disabled=busy||active;
 $('iran-direct').checked=!!state.iranDirect;
 $('iran-direct').disabled=$('choose-sites').disabled=!!locked;
 $('iran-source').textContent=state.iranDate?'IPverse · '+state.iranDate+' · '+state.iranCount.toLocaleString('en')+' CIDR':'';
 $('site-warning').classList.toggle('hidden',!state.killSwitch);
 $('lock-state').textContent=lock.unknown||lock.complete===false?t('lockUnknown'):lock.active?
   [t(lock.mode==='system'?'lockedSystem':'lockedApps'),lock.filters+' WFP',lock.repaired?t('repaired'):''].filter(Boolean).join(' · '):
   t(state.killSwitch?'lockPending':'lockOff');
 $('connection-error').classList.toggle('hidden',!state.connection.error);
 $('error-message').textContent=t(state.connection.error||'error');$('error-detail').textContent=state.connection.detail||t('operationFailed');
 const stage=/^stage=([a-z-]+)/m.exec(state.connection.detail||'')?.[1];
 const advice={integrity:'fixCore',bootstrap:'fixNetwork',configuration:'fixProfile','network-lock':'fixLock',startup:'fixStartup',probe:'fixProbe',running:'fixRunning'};
 $('doctor-advice').textContent=t(advice[stage]||'diagnosticHint');
 $('copy-diagnostics').disabled=!state.connection.detail;
 $('footer-status').textContent=t(lock.unknown||lock.complete===false?'lockUnknown':active?'connected':protectedNetwork?(lock.mode==='system'?'lockedSystem':'lockedApps'):status==='error'?'error':'direct');$('vault-state').textContent=state.encryption?({darwin:'Keychain',linux:'Keyring'}[state.platform]||'DPAPI'):'—';
 const select=$('profile-select');
 const profileKey=JSON.stringify([language,state.platform,state.profiles,state.selectedId,state.subscriptions]);
 if(render.profileKey!==profileKey){
 render.profileKey=profileKey;
 select.replaceChildren();const placeholder=el('option','',t('emptySelect'));placeholder.disabled=true;placeholder.value='';select.append(placeholder);for(const group of profileGroups()){
  const section=el('optgroup');section.label=group.name;
  for(const p of group.items)section.append(new Option(p.name+' · '+p.protocol,p.id));
  select.append(section);
 }
 select.value=state.selectedId||'';
 }
 select.disabled=locked;
 const selected=state.profiles.find(p=>p.id===state.selectedId);$('profile-info').textContent=selected?.server||'WireGuard · VLESS · Shadowsocks · OpenVPN';
 if(active&&state.connection.profileId){
  const current=state.profiles.find(p=>p.id===state.connection.profileId);
  if(current&&state.poolSize>1&&(state.smart||state.failover))$('profile-info').textContent=t('liveRoute')+' · '+current.name+(state.connection.switches?' ↻ '+state.connection.switches:'');
 }
 $('profile-info').title=selected?.protocol==='wireguard'?(state.language==='fa'?'محدودهٔ AllowedIPs حفظ می‌شود؛ دسترسی کامل اینترنت به سرور بستگی دارد.':'AllowedIPs are preserved; full internet access depends on your server.'):(selected?.notes||[]).join('\n');
 for(const mode of ['single','apps','sites','system']){
  const button=$('mode-'+mode);
  button.classList.toggle('selected',state.mode===mode);
  button.setAttribute('aria-pressed',String(state.mode===mode));
  button.disabled=!!locked;
 }
 $('apps-mode').disabled=!!locked;
 $('add-app').disabled=!!locked;
 $('running-apps').disabled=!!locked||$('running-apps').hasAttribute('aria-busy');
 document.querySelectorAll('.import-trigger').forEach(e=>e.disabled=!!locked);
 const listKey=JSON.stringify([state.apps,state.singleApp,state.mode,state.sites,profileKey,!!locked]);
 if(render.listKey!==listKey){
  render.listKey=listKey;
  quickApps();appRows($('apps-list'));renderRunningApps();renderProfiles();loadAppIcons();
 }
 if(page==='usage')renderUsage();
 if(intro.done&&state.update?.error&&render.lastUpdateError!==state.update.error)toast(t(state.update.error),true);render.lastUpdateError=state.update?.error;
 if(render.lastStatus&&render.lastStatus!==status&&['connected','disconnected'].includes(status))toast(t(status));
 render.lastStatus=status;
 if(state.connection.error && render.lastError!==state.connection.error){toast(t(state.connection.error),true);}render.lastError=state.connection.error;
}
function openImport(){if(controlsLocked())return;$('import-error').textContent='';$('import-dialog').showModal();$('profile-text').focus();}
function finishImport(){
 $('import-dialog').close();
 clearImport();
 $('profile-search').value='';
 $('group-filter').value='';
 renderProfiles();
}
function credentials(){return{username:$('vpn-username').value,password:$('vpn-password').value};}
function clearImport(){$('profile-text').value='';$('vpn-username').value='';$('vpn-password').value='';}
async function connect(){
 if(state.connection.status==='connected')await call('disconnect');
 else if(state.mode==='sites'&&!state.sites?.length){navigate('apps');toast(t('selectSites'),true);}
 else if(state.mode==='single'&&!state.singleApp){navigate('apps');toast(t('selectSingle'),true);}
 else await call('connect');
}
document.querySelectorAll('.nav-item').forEach(e=>e.addEventListener('click',()=>navigate(e.dataset.page)));
document.querySelectorAll('.import-trigger').forEach(e=>e.addEventListener('click',openImport));
$('close-import').addEventListener('click',()=>{$('import-dialog').close();clearImport();});
$('import-dialog').addEventListener('cancel',clearImport);
$('file-import').addEventListener('click',async()=>{const result=await call('importFile',credentials());if(result)finishImport();});
$('import-form').addEventListener('submit',async event=>{event.preventDefault();
 const raw=$('profile-text').value.trim();
 if(/^https:\/\/\S+$/i.test(raw)){
  try{const u=new URL(raw);if(u.pathname!=='/'||(!u.username&&u.search))return subscriptionFromImport();}catch{}
 }
 $('paste-import').disabled=true;try{const result=await call('importText',$('profile-text').value,credentials());if(result)finishImport();}finally{$('paste-import').disabled=false;}});
for(const key of ['smart','failover'])$(key).addEventListener('change',e=>call('preferences',{[key]:e.target.checked}));
$('profile-select').addEventListener('change',e=>{if(e.target.value)call('selectProfile',e.target.value);});
$('mode-sites').addEventListener('click',chooseSites);
$('choose-sites').addEventListener('click',chooseSites);
$('review-required').addEventListener('click',showUpdates);
$('direct-help').addEventListener('click',()=>$('direct-guide').showModal());
$('close-direct').addEventListener('click',()=>$('direct-guide').close());
for(const id of ['iran-direct','quick-direct'])$(id).addEventListener('change',async e=>{if(!await call('preferences',{iranDirect:e.target.checked}))render();});
$('mode-single').addEventListener('click',()=>call('preferences',{mode:'single'}));
$('apps-mode').addEventListener('change',async event=>{if(!await call('preferences',{mode:event.target.value}))event.target.value=state.mode;});
$('mode-apps').addEventListener('click',()=>call('preferences',{mode:'apps'}));$('mode-system').addEventListener('click',()=>call('preferences',{mode:'system'}));
$('connect').addEventListener('click',connect);
$('manage-apps').addEventListener('click',()=>navigate('apps'));$('add-app').addEventListener('click',()=>call('addApp'));
$('app-search').addEventListener('input',()=>{appRows($('apps-list'));renderRunningApps();});
$('running-apps').addEventListener('click',async()=>{
 const button=$('running-apps');button.disabled=true;button.setAttribute('aria-busy','true');
 try{
  const items=await call('runningApps');if(!items)return;
  rememberIcons(items);runningApps=items.map(item=>typeof item==='string'?item:item.path).filter(Boolean);renderRunningApps();
 }finally{button.disabled=['connected','connecting'].includes(state.connection.status)||!!state.networkLock?.active||!!state.networkLock?.unknown;button.removeAttribute('aria-busy');}
});
const setLanguage=language=>call('preferences',{language});const setTheme=()=>call('preferences',{theme:state.theme==='dark'?'light':'dark'});
$('language').addEventListener('click',()=>setLanguage(state.language==='fa'?'en':'fa'));$('set-fa').addEventListener('click',()=>setLanguage('fa'));$('set-en').addEventListener('click',()=>setLanguage('en'));$('theme').addEventListener('click',setTheme);$('set-theme').addEventListener('click',setTheme);
$('kill-switch').addEventListener('change',async e=>{if(!await call('preferences',{killSwitch:e.target.checked}))render();});
$('open-shortcuts').addEventListener('click',async()=>{if(await call('openShortcuts'))toast(t('pinHint'));});
$('restore-network').addEventListener('click',()=>call('restoreNetwork'));
$('copy-diagnostics').addEventListener('click',async()=>{if(await call('copyDiagnostics'))toast(t('diagnosticsCopied'));});
$('win-min').addEventListener('click',()=>call('window','minimize'));$('win-max').addEventListener('click',()=>call('window','maximize'));$('win-close').addEventListener('click',()=>call('window','close'));$('project-link').addEventListener('click',()=>call('openProject'));$('star-project').addEventListener('click',()=>call('openProject'));
if(api){api.onState(value=>{state=value;render();});call('state').then(value=>{if(!value)render();});}else render();
setInterval(duration,1000);

$('session-timer').addEventListener('change',async e=>{if(await call('setTimer',Number(e.target.value)))toast(t('timerSaved'));});

$('update-action').addEventListener('click',()=>{const status=state.update?.status;const action=status==='available'?'download':status==='ready'?'install':'check';if(action==='install'&&!window.confirm(t('installConfirm')))return;call('update',action);});
