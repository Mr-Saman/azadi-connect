'use strict';
const { app, BrowserWindow, ipcMain, dialog, safeStorage, Tray, Menu, nativeImage, shell, clipboard, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { Vault, systemExe } = require('./lib/vault.cjs');
const iran=require('./data/iran.json');
const { NetworkLock } = require('./lib/network-lock.cjs');
const { Engine } = require('./lib/engine.cjs');
const { importProfiles, MAX_IMPORT } = require('./lib/importers.cjs');
const { normalizeApp } = require('./lib/config.cjs');
const { AppError } = require('./lib/errors.cjs');
const {SessionTimer}=require('./lib/session-timer.cjs');
const sessionTimer=new SessionTimer(()=>{const task=writeQueue.then(async()=>{await engine.stop();notify();});writeQueue=task.catch(()=>{engine.update({status:'error',error:'operationFailed'});});return task;},()=>{if(data)notify();});
const exec = promisify(execFile);
if(process.platform==='win32')app.setAppUserModelId('org.azadi.connect');
const {Updater,launchInstaller}=require('./lib/updater.cjs');
const {validatePreferences}=require('./lib/preferences.cjs');
const {lookupExit}=require('./lib/exit.cjs');
const {Reports}=require('./lib/reports.cjs');
const reports=new Reports(app.getVersion(),require('./reporting.json').endpoint);
function capture(area,error){void reports.capture(area,error).catch(()=>{});}
process.on('uncaughtExceptionMonitor',error=>capture('application',error));
function areaFor(name){
 if(name.includes('subscription'))return 'subscription';
 if(name.includes('profile')||name.includes('import'))return 'profiles';
 if(name.includes('app')||name==='preferences')return 'routing';
 if(name==='usage-report')return 'usage';
 if(name==='update')return 'updater';
 if(name==='restore-network')return 'networkLock';
 if(name==='connect'||name==='disconnect')return 'connection';
 return 'application';
}
const {Usage,dateKey}=require('./lib/usage.cjs');
const {routing,connectionOptions,executable}=require('./lib/routing.cjs');
const {Subscriptions,createGroup,removeGroup}=require('./lib/subscriptions.cjs');
let updater, usage, savedData, trayKey, subscriptions;
let window, tray, vault, engine, networkLock, data, quitting = false, writeQueue = Promise.resolve();
const uiPath=path.join(__dirname,'../ui/index.html');
const uiUrl=pathToFileURL(uiPath).href;
const appIconCache=new Map();
async function describeApps(filenames) {
  const results=new Array(filenames.length);let next=0;
  // Keep shell icon extraction bounded and cache it outside frequent state IPC.
  await Promise.all(Array.from({length:Math.min(6,filenames.length)},async()=>{
    while(next<filenames.length){
      const index=next++,filename=filenames[index],key=filename.toLowerCase();
      if(!appIconCache.has(key)){
        const pending=app.getFileIcon(filename,{size:'normal'}).then(image=>image.isEmpty()?null:image.toDataURL()).catch(()=>null);
        appIconCache.set(key,pending);
        if(appIconCache.size>750)appIconCache.delete(appIconCache.keys().next().value);
      }
      results[index]={path:filename,name:path.win32.basename(filename),icon:await appIconCache.get(key)};
    }
  }));
  return results;
}
const ownsInstance=app.requestSingleInstanceLock();
if(!ownsInstance)app.quit();
app.on('second-instance',(_,args)=>{
  if(args.includes('--quit-for-update')){writeQueue.then(()=>app.quit());return;}
  if(window){window.show();window.focus();} if(args.includes('--restore-network')){queueRecovery();}
});
function snapshot() {
  return { reporting:reports.enabled,relay:reports.endpoint?new URL(reports.endpoint).hostname:null,version:app.getVersion(), startupCheck:app.isPackaged&&process.platform==='win32', platform:process.platform, disconnectAt:sessionTimer.deadline, update:updater?.state,
    subscriptions:subscriptions?.summary()||[],
    profiles:data.profiles.map(p=>({id:p.id,groupId:p.groupId,name:p.name,protocol:p.protocol,notes:p.notes,server:p.endpoint.server || p.endpoint.peers?.[0]?.address || p.endpoint.servers?.[0]?.server || ''})),
    sites:data.sites||[], iranDirect:!!data.iranDirect, iranDate:iran.date, iranCount:iran.ipv4.length+iran.ipv6.length,
    apps:data.apps, singleApp:data.singleApp, usage:usage.summary(), selectedId:data.selectedId, mode:data.mode, language:data.language, theme:data.theme || 'dark',
    killSwitch:!!data.killSwitch, networkLock:{...networkLock.state}, connection:{...engine.state}, encryption:safeStorage.isEncryptionAvailable(), coreVersion:'1.14.3' };
}
function notify() { if(window && !window.isDestroyed()) window.webContents.send('state-change',snapshot()); updateTray(); }
async function save() {
  try { await vault.write(data); savedData=structuredClone(data); }
  catch(e) { capture('storage',e);data=structuredClone(savedData); notify(); throw e; }
  notify(); return snapshot();
}
function available() {
  return !quitting && !engine.child && !engine.busy && !networkLock.state.active && !networkLock.state.unknown;
}
function idle() { if(!available())throw new AppError('disconnectFirst'); }
// Only queue the vault mutation. A slow provider must never block disconnect or recovery.
function commitSubscription(change){
  const task=writeQueue.then(async()=>{
    idle();
    change(data);
    await save();
  });
  writeQueue=task.catch(()=>{});
  return task;
}
function handler(name, fn, mutation = false) {
  ipcMain.handle(name,async(event,...args)=>{
    if(event.sender !== window.webContents || event.senderFrame?.url !== uiUrl) return {ok:false,error:'untrustedWindow'};
    const execute=async()=>{try{return {ok:true,data:await fn(...args)};}catch(e){
      if(!(e instanceof AppError)||!['disconnectFirst','connectionBusy','selectApps','selectSites','selectProfile','selectSingle','updateRequired','updateBusy','timerNeedsConnection'].includes(e.code))capture(areaFor(name),e);
      return {ok:false,error:e instanceof AppError ? e.code : 'operationFailed',detail:e instanceof AppError ? e.message : undefined};}};
    if(!mutation) return execute();
    if(quitting)return {ok:false,error:'operationFailed'};
    const task=writeQueue.then(execute,execute); writeQueue=task.then(()=>{}); return task;
  });
}
let checkingLock=false;
function checkLock(){
  const required=()=>!quitting&&data.killSwitch&&engine.state.status==='connected';
  if(checkingLock||!required())return;
  checkingLock=true;
  // Serialize with connect, disconnect and explicit recovery. A delayed tick
  // must never reinstall filters after the user has restored the network.
  writeQueue=writeQueue.then(async()=>{
    if(!required())return;
    await networkLock.verify(routing(data));
  }).catch(()=>{
    // Keep the tunnel up if WFP is unavailable. Closing it could expose
    // traffic. Show an unverified state until a successful check or recovery.
    capture('networkLock',new AppError('killSwitchFailed'));
    networkLock.state={...networkLock.state,unknown:true};
  }).finally(()=>{checkingLock=false;notify();});
}
function queueRecovery() {
  const task=writeQueue.then(restoreNetwork);
  writeQueue=task.catch(e=>dialog.showErrorBox('Azadi Connect','Internet recovery failed / بازیابی انجام نشد\n'+(e instanceof AppError?e.message:'operationFailed')));
}
async function restoreNetwork() {
  await engine?.stop();
  try {await networkLock.unlock();} catch(e){if(data)notify();throw e;}
  if(data){data.killSwitch=false;notify();return save();}
}
async function importRaw(raw,name,credentials) {
  idle(); const imported=importProfiles(raw,name,credentials || {});
  if(data.profiles.length+imported.length>500) throw new AppError('profileLimit');
  data.profiles.push(...imported); data.selectedId ||= imported[0].id; return save();
}
function wireHandlers() {
  handler('renderer-failure',async()=>{capture('interface',new AppError('rendererError'));return true;});
  handler('state',async()=>snapshot());
  handler('usage-report',async (period,anchor)=>usage.report(period,anchor));
  handler('update',async action=>{
    if(process.platform!=='win32'||!app.isPackaged)throw new AppError('updatePackagedOnly');
    if(action==='install'){
      const task=writeQueue.then(async()=>{
        idle();
        const file=await updater.verifiedFile();
        idle();
        await usage.flush();
        await launchInstaller(file);
        app.quit();return true;
      });
      writeQueue=task.catch(()=>{});return task;
    }
    await updater.run(action);return snapshot();
  });
  handler('import-file',async(credentials)=>{
    idle(); const result=await dialog.showOpenDialog(window,{properties:['openFile'],filters:[{name:'VPN profiles',extensions:['conf','ovpn','txt']}]});
    if(result.canceled) return snapshot();
    const file=result.filePaths[0]; const stat=await fs.stat(file); if(stat.size>MAX_IMPORT) throw new AppError('invalidProfile','Maximum file size is 2 MiB');
    return importRaw(await fs.readFile(file,'utf8'),path.basename(file),credentials);
  },true);
  handler('import-text',async(raw,credentials)=>importRaw(raw,'',credentials),true);
  handler('add-subscription',async(name,url)=>{
    await subscriptions.sync(createGroup(name,url),true);
    return snapshot();
  });
  handler('refresh-subscription',async id=>{
    await subscriptions.sync(data.subscriptions?.find(g=>g.id===id));
    return snapshot();
  });
  handler('remove-subscription',async id=>{
    idle();
    removeGroup(data,id);
    subscriptions.failures.delete(id);
    return save();
  },true);
  handler('delete-profile',async id=>{idle();if(data.profiles.find(p=>p.id===id)?.groupId)throw new AppError('operationFailed');data.profiles=data.profiles.filter(p=>p.id!==id);if(data.selectedId===id)data.selectedId=data.profiles[0]?.id;return save();},true);
  handler('select-profile',async id=>{idle();if(!data.profiles.some(p=>p.id===id))throw new AppError('invalidProfile');data.selectedId=id;return save();},true);
  const add=async (filename,focus=false)=>{
    idle();
    filename=await executable(filename);
    if(focus || data.mode==='single'){
      data.mode='single';
      data.singleApp=filename;
    } else if(!data.apps.some(s=>s.toLowerCase()===filename.toLowerCase())){
      if(data.apps.length>=500)throw new AppError('invalidApp');
      data.apps.push(filename);
    }
    return save();
  };
  handler('focus-app',async filename=>{
    if(!data.apps.includes(filename))throw new AppError('invalidApp');
    return add(filename,true);
  },true);
  handler('add-app',async()=>{
    idle(); const result=await dialog.showOpenDialog(window,{properties:['openFile'],filters:[{name:'Windows application',extensions:['exe']}]});
    return result.canceled?snapshot():add(result.filePaths[0]);
  },true);
  handler('choose-app',filename=>add(filename),true);
  handler('remove-app',async filename=>{idle();if(data.mode==='single' && data.singleApp===filename)delete data.singleApp;else data.apps=data.apps.filter(s=>s!==filename);return save();},true);
  // Only the selected executable paths can be queried; no arbitrary file-read IPC.
  handler('app-icons',async()=>process.platform==='win32'?describeApps([...new Set([data.singleApp,...data.apps].filter(Boolean))].slice(0,501)):[]);
  handler('running-apps',async()=>{
    if(process.platform!=='win32')return [];
    const ps=path.join(process.env.SystemRoot || 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    const script='[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); Get-Process | Where-Object { $_.Path -and $_.Path.EndsWith(".exe") } | Select-Object -ExpandProperty Path -Unique | ConvertTo-Json -Compress';
    const {stdout}=await exec(ps,['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:12000,maxBuffer:2*1024*1024});
    const values=JSON.parse(stdout.trim() || '[]');
    const filenames=[...new Set((Array.isArray(values)?values:[values]).filter(p=>{try{normalizeApp(p);return true;}catch{return false;}}))].slice(0,250);
    filenames.sort((a,b)=>path.win32.basename(a).localeCompare(path.win32.basename(b)));
    return describeApps(filenames);
  });
  handler('preferences',async changes=>{
    validatePreferences(changes);
    if(changes.mode!==undefined||changes.killSwitch===true||changes.iranDirect!==undefined||changes.sites!==undefined)idle();
    if(changes.killSwitch!==undefined){if(typeof changes.killSwitch!=='boolean')throw new AppError('operationFailed');if(changes.killSwitch){idle();data.killSwitch=true;}else{await restoreNetwork();}}
    if(changes.reporting!==undefined){
      if(changes.reporting&&!reports.endpoint)throw new AppError('operationFailed');
      data.reportingEndpoint=changes.reporting?reports.endpoint:null;
      if(!changes.reporting)reports.setConsent(false);
    }
    if(changes.sites!==undefined)data.sites=changes.sites;
    if(changes.iranDirect!==undefined)data.iranDirect=changes.iranDirect;
    if(changes.mode!==undefined){idle();data.mode=changes.mode;
      if(data.mode==='single'&&!data.singleApp&&data.apps.length===1)data.singleApp=data.apps[0];}
    if(changes.language!==undefined){if(!['fa','en'].includes(changes.language))throw new AppError('operationFailed');data.language=changes.language;}
    if(changes.theme!==undefined){if(!['dark','light'].includes(changes.theme))throw new AppError('operationFailed');data.theme=changes.theme;}
    await save();
    if(changes.reporting!==undefined){reports.setConsent(changes.reporting);notify();}
    return snapshot();
  },true);
  handler('connect',async()=>{
    if(process.platform!=='win32')throw new AppError('windowsOnly');
    updater.assertConnectable();
    if(networkLock.state.unknown)throw new AppError('killSwitchFailed');
    if(!safeStorage.isEncryptionAvailable())throw new AppError('encryptionUnavailable');
    const p=data.profiles.find(p=>p.id===data.selectedId);if(!p)throw new AppError('selectProfile');
    const options=await connectionOptions(data);
    updater.assertConnectable();
    await engine.connect(p,options);return snapshot();
  },true);
  handler('disconnect',async()=>{sessionTimer.clear();await engine.stop();return snapshot();},true);
  handler('session-timer',async minutes=>{if(engine.state.status!=='connected')throw new AppError('timerNeedsConnection');sessionTimer.set(minutes);return snapshot();},true);
  handler('restore-network',restoreNetwork,true);
  handler('copy-diagnostics',async()=>{if(engine.state.detail)clipboard.writeText(engine.state.error+'\n'+engine.state.detail);return true;});
  handler('window',async action=>{
    if(action==='minimize')window.minimize();else if(action==='close')window.hide();else if(action==='maximize'){if(window.isMaximized())window.unmaximize();else window.maximize();}
  });
  handler('open-project',async()=>shell.openExternal('https://github.com/Mr-Saman/azadi-connect'));
  handler('open-shortcuts',async()=>{
    if(process.platform!=='win32')throw new AppError('windowsOnly');
    const script="[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false);[Environment]::GetFolderPath('CommonPrograms')";
    const {stdout}=await exec(systemExe('WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',script],{timeout:10000,windowsHide:true});
    const shortcut=path.join(stdout.trim(),'Azadi Connect','Azadi Connect.lnk');
    const target=await fs.access(shortcut).then(()=>shortcut,()=>process.execPath);
    shell.showItemInFolder(target);return true;
  });
}
function updateTray() {
  if(!tray || !data)return;
  const key=JSON.stringify([data.language,engine.state.status,!!engine.child,networkLock.state.active,networkLock.state.unknown]);
  if(key===trayKey)return;
  trayKey=key;
  const fa=data.language==='fa';
  tray.setToolTip(`Azadi Connect · ${engine.state.status}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    {label:fa?'باز کردن آزادی':'Open Azadi Connect',click:()=>window.show()},
    {label:fa?'قطع اتصال':'Disconnect',enabled:!!engine.child,click:()=>{
      writeQueue=writeQueue.then(()=>engine.stop()).catch(()=>engine.update({status:'error',error:'operationFailed'}));
    }},
    {label:fa?'بازیابی اینترنت مستقیم':'Restore direct Internet',enabled:!!engine.child||networkLock.state.active||networkLock.state.unknown,click:()=>{queueRecovery();}},
    {type:'separator'}, {label:fa?'خروج (حفظ قفل شبکه)':'Quit (keep network lock)',click:()=>app.quit()}
  ]));
}
app.whenReady().then(async()=>{
  if(!ownsInstance)return;
  if(process.argv.includes('--quit-for-update')){quitting=true;app.quit();return;}
  if(process.platform!=='win32' && !process.argv.includes('--ui-test')) { dialog.showErrorBox('Azadi Connect','This release supports Windows 10/11 x64.');app.quit();return; }
  if(process.platform==='win32') {
    try { await exec(systemExe('fltmc.exe'),[],{windowsHide:true,timeout:5000}); }
    catch {
      // Elevate only the browser/supervisor process through ordinary UAC.
      // An asInvoker PE manifest lets Chromium launch its restricted children.
      // No configuration-controlled text is interpolated into this command.
      if(process.argv.includes('--elevated-launch'))throw new AppError('operationFailed');
      const executable=process.execPath.replace(/'/g,"''");
      const args=[...(app.isPackaged?[]:[app.getAppPath()]),'--elevated-launch',...(process.argv.includes('--restore-network')?['--restore-network']:[])];
      const encodedArgs=args.map(value=>`'"${value.replace(/'/g,"''")}"'`).join(',');
      const script=`$ErrorActionPreference='Stop';Start-Process -FilePath '${executable}' -ArgumentList @(${encodedArgs}) -Verb RunAs`;
      // Otherwise the elevated replacement would see this launcher's lock and
      // exit before we can hand it the application (or recovery) startup flag.
      app.releaseSingleInstanceLock();quitting=true;
      const ps=path.join(process.env.SystemRoot || 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
      await exec(ps,['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{windowsHide:true});
      quitting=true;app.quit();return;
    }
  }
  const coreDirectory=app.isPackaged?path.join(process.resourcesPath,'core'):path.join(__dirname,'../resources/core');
  networkLock=new NetworkLock(coreDirectory,path.join(app.getPath('userData'),'private/runtime'));
  if(process.argv.includes('--restore-network')){await networkLock.unlock();dialog.showMessageBoxSync({type:'info',title:'Azadi Connect',message:'Direct Internet restored. / اینترنت مستقیم بازیابی شد.'});quitting=true;app.quit();return;}
  vault=new Vault(path.join(app.getPath('userData'),'private'),safeStorage);
  await vault.initialize(); data=await vault.read();
  if(!Array.isArray(data.profiles)||!Array.isArray(data.apps))throw new AppError('storageError');
  savedData=structuredClone(data);
  reports.setConsent(data.reportingEndpoint===reports.endpoint);
  usage=new Usage(new Vault(vault.directory,safeStorage,'usage.vault'));
  await usage.load();
  if(usage.unreadable)capture('usage',new AppError('storageError'));
  let day=dateKey(new Date());
  setInterval(async()=>{
    const failed=usage.failed;
    await usage.flush();
    if(!failed&&usage.failed)capture('usage',new AppError('storageError'));
    const next=dateKey(new Date());
    if(day!==next || failed!==usage.failed){day=next;notify();}
  },15000).unref();
  engine=new Engine(coreDirectory,path.join(vault.directory,'runtime'),{networkLock,lookupExit,canRetry:()=>!quitting});
  await engine.initialize();
  try{await networkLock.refreshForStartup(routing(data));if(networkLock.state.active)data.killSwitch=true;}catch(e){capture('networkLock',e);networkLock.state={...networkLock.state,unknown:true,error:'killSwitchFailed'};}
  engine.on('traffic-failed',()=>capture('usage',new AppError('trafficFailed')));
  engine.on('traffic',(totals,connections)=>usage.sample(totals,connections));
  engine.on('state',state=>{
    if(state.status==='error')capture('connection',new AppError(state.error,state.detail));
    if(state.status==='connecting')usage.start();
    if(state.status!=='connected'){
      sessionTimer.clear();
      if(state.status!=='connecting')usage.flush().then(()=>{if(usage.failed)notify();});
    }
    notify();
  });engine.on('network-lock',notify);
  window=new BrowserWindow({width:1240,height:850,minWidth:980,minHeight:740,show:false,frame:false,backgroundColor:'#0b101d',
    title:'Azadi Connect',icon:path.join(__dirname,'../ui/assets/icon.png'),
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,devTools:!app.isPackaged}});
  window.webContents.on('render-process-gone',()=>capture('interface',new AppError('rendererGone')));
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate',(event,url)=>{if(url!==uiUrl)event.preventDefault();});
  window.webContents.session.setPermissionRequestHandler((_,__,callback)=>callback(false));
  window.webContents.session.webRequest.onBeforeRequest((details,callback)=>{
    const allowed=details.url.startsWith(pathToFileURL(path.join(__dirname,'../ui/')).href) || (details.resourceType==='image' && details.url.startsWith('data:image/png;base64,'));
    callback({cancel:!allowed});
  });
  // The UI session blocks all remote URLs, including its own net.fetch calls.
  const updates=session.fromPartition('azadi-updates');
  updater=new Updater(app.getVersion(),path.join(app.getPath('userData'),'updates'),(...args)=>updates.fetch(...args),notify);
  if(app.isPackaged&&process.platform==='win32')await updater.loadPolicy();
  subscriptions=new Subscriptions({read:()=>data,commit:commitSubscription,available,notify,onError:e=>capture('subscription',e)});
  wireHandlers(); await window.loadFile(uiPath);window.show();
  if(process.platform==='win32'){
    setInterval(checkLock,15000).unref();
    setTimeout(()=>subscriptions.refreshDue(),5000).unref();
    setInterval(()=>subscriptions.refreshDue(),60000).unref();
  }
  if(app.isPackaged&&process.platform==='win32'){
    const periodicCheck=()=>{
      if(!quitting&&!updater.busy&&updater.state.status!=='downloading')updater.run('check').catch(e=>capture('updater',e));
    };
    if(updater.state.status==='idle')periodicCheck();
    setInterval(periodicCheck,6*60*60*1000).unref();
  }
  window.on('close',event=>{if(!quitting){event.preventDefault();window.hide();}});
  tray=new Tray(nativeImage.createFromPath(path.join(__dirname,'../ui/assets/tray.png')));tray.on('double-click',()=>window.show());updateTray();
}).catch(e=>{capture('startup',e);dialog.showErrorBox('Azadi Connect',e.code==='vaultLocked'?'The encrypted vault could not be opened by this Windows user.':'Secure initialization failed. '+(e.code || 'startupError'));quitting=true;app.quit();});
app.on('before-quit',event=>{if(!quitting){event.preventDefault();quitting=true;writeQueue.then(()=>engine?.stop()).finally(()=>usage?.flush()).finally(()=>app.quit());}});
app.on('window-all-closed',()=>{if(quitting)app.quit();});
