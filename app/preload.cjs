'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const invoke = (channel,...args) => ipcRenderer.invoke(channel,...args);
// Never forward browser event text, URLs, source files or stacks.
for(const type of ['error','unhandledrejection']){
 window.addEventListener(type,()=>{invoke('renderer-failure').catch(()=>{});});
}
contextBridge.exposeInMainWorld('azadi',Object.freeze({
  usageReport:(period,anchor)=>invoke('usage-report',period,anchor),
  update:action=>invoke('update',action), setTimer:minutes=>invoke('session-timer',minutes), state:()=>invoke('state'), importFile:credentials=>invoke('import-file',credentials),
  importText:(raw,credentials)=>invoke('import-text',raw,credentials),
  addSubscription:(name,url)=>invoke('add-subscription',name,url),
  refreshSubscription:id=>invoke('refresh-subscription',id),
  removeSubscription:id=>invoke('remove-subscription',id),
  deleteProfile:id=>invoke('delete-profile',id), selectProfile:id=>invoke('select-profile',id),
  focusApp:filename=>invoke('focus-app',filename), addApp:()=>invoke('add-app'), removeApp:filename=>invoke('remove-app',filename),
  runningApps:()=>invoke('running-apps'), appIcons:()=>invoke('app-icons'), chooseApp:filename=>invoke('choose-app',filename),
  preferences:changes=>invoke('preferences',changes), connect:()=>invoke('connect'), disconnect:()=>invoke('disconnect'),
  restoreNetwork:()=>invoke('restore-network'), copyDiagnostics:()=>invoke('copy-diagnostics'),
  window:action=>invoke('window',action), openProject:()=>invoke('open-project'), openShortcuts:()=>invoke('open-shortcuts'),
  onState:callback=>{ const listener=(_,state)=>callback(state); ipcRenderer.on('state-change',listener); return ()=>ipcRenderer.removeListener('state-change',listener); }
}));
