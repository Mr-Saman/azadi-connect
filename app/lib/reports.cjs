'use strict';
// This is also the relay's wire schema. No arbitrary strings, exceptions,
// filenames, app names, timestamps or request headers are forwarded.
const areas=['connection','updater','storage','profiles','subscription','networkLock','interface','startup','usage','application','routing'];
const reasons={
  coreFailed:'core-stopped',coreConfig:'configuration-rejected',healthFailed:'probe-failed',engineTimeout:'timeout',
  coreMissing:'missing-core',coreIntegrity:'file-integrity',killSwitchFailed:'filter-failure',
  subscriptionFailed:'feed-unavailable',subscriptionInvalid:'feed-format',updateIntegrity:'file-integrity',
  updateFailed:'download-failed',updateInvalid:'release-metadata',installerLaunch:'installer-start',
  vaultLocked:'decryption',storageError:'storage',encryptionUnavailable:'encryption',invalidProfile:'profile-format',
  rendererError:'javascript',rendererGone:'process-exit',operationFailed:'unknown',trafficFailed:'controller'
};
const stages=['integrity','bootstrap','configuration','network-lock','startup','probe','running','none'];
const causes=[...Object.values(reasons),'adapter-conflict','access-denied','file-busy','disk-full','timeout','dns','network'];
function validReport(d){
 return d&&typeof d==='object'&&Object.keys(d).sort().join(',')==='area,cause,code,stage,version'&&
  typeof d.version==='string'&&/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(d.version)&&areas.includes(d.area)&&
  typeof d.code==='string'&&Object.hasOwn(reasons,d.code)&&causes.includes(d.cause)&&stages.includes(d.stage);
}
function report(area,error,version){
 const code=Object.hasOwn(reasons,error?.code)?error.code:'operationFailed';
 const detail=String(error?.message||'').slice(0,5000);
 const stage=detail.match(/^stage=([a-z-]+)\b/)?.[1];
 const text=[error?.code,error?.cause?.code,detail].join(' ');
 let cause=reasons[code];
 for(const [pattern,label] of [
  [/create adapter:.*already exists|open existing adapter: Element not found/i,'adapter-conflict'],
  [/EACCES|EPERM|access denied|0x00000005/i,'access-denied'],[/EBUSY|0x00000020|sharing violation/i,'file-busy'],
  [/ENOSPC/,'disk-full'],[/timeout|timed out/i,'timeout'],[/ENOTFOUND|EAI_AGAIN/,'dns'],[/ECONNRESET|ECONNREFUSED/,'network']
 ])if(pattern.test(text)){cause=label;break;}
 return {version,area:areas.includes(area)?area:'application',code,cause,stage:stages.includes(stage)?stage:'none'};
}
function relayUrl(value){
 try{
  const url=new URL(value);
  if(url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname==='/v1/errors')return url.href;
 }catch{}
 return null;
}
class Reports{
 constructor(version,endpoint,request=fetch){
  this.version=version;this.endpoint=relayUrl(endpoint);this.request=request;
  this.enabled=false;this.recent=new Map();this.pending=new Set();
 }
 setConsent(allowed){
  this.enabled=allowed===true&&!!this.endpoint;
  if(!this.enabled){
   for(const c of this.pending)c.abort();
   this.recent.clear();
  }
 }
 async capture(area,error){
  if(!this.enabled)return false;
  const data=report(area,error,this.version);
  if(!validReport(data))return false;
  const body=JSON.stringify(data),now=Date.now();
  for(const [key,expiry] of this.recent)if(expiry<=now)this.recent.delete(key);
  if(this.recent.has(body)||this.recent.size>=20||this.pending.size>=3)return false;
  const controller=new AbortController();
  this.pending.add(controller);this.recent.set(body,now+3600000);
  try{
   const response=await this.request(this.endpoint,{method:'POST',headers:{'content-type':'application/json'},
    credentials:'omit',redirect:'error',body,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(6000)])});
   return response.ok;
  }catch{return false;}finally{this.pending.delete(controller);}
 }
}
module.exports={validReport,report,Reports};
