'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {AppError}=require('./errors.cjs');
const {createReadStream}=require('node:fs');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const API='https://api.github.com/repos/Mr-Saman/azadi-connect/releases/latest';
function version(value){if(!/^\d+\.\d+\.\d+$/.test(value))throw new AppError('updateInvalid');return value.split('.').map(Number);}
function newer(a,b){const x=version(a),y=version(b);for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i];}return false;}
function releaseInfo(release,current){
 if(release.draft||release.prerelease||typeof release.tag_name!=='string')throw new AppError('updateInvalid');
 const v=release.tag_name.replace(/^v/,'');if(!newer(v,current))return null;
 const name='Azadi-Connect-'+v+'-Windows-x64-Setup.exe';
 const asset=release.assets?.find(a=>a.name===name),sums=release.assets?.find(a=>a.name==='SHA256SUMS.txt');
 const prefix='https://github.com/Mr-Saman/azadi-connect/releases/download/v'+v+'/';
 for(const a of [asset,sums])if(!a||a.browser_download_url!==prefix+a.name||!Number.isSafeInteger(a.size)||a.size<=0)throw new AppError('updateInvalid');
 if(asset.size>512*1024*1024||sums.size>65536)throw new AppError('updateInvalid');
 return {version:v,asset,sums};
}
// Only release maintainers can set this marker, and only on a stable release
// whose installer and checksum URLs already passed releaseInfo.
function minimumVersion(body,latest){
 const markers=String(body||'').match(/<!--\s*azadi-min-version:\s*[^>]*-->/g)||[];
 if(!markers.length)return null;
 const value=markers[0].match(/^<!--\s*azadi-min-version:\s*(\d{1,5}\.\d{1,5}\.\d{1,5})\s*-->$/)?.[1];
 if(markers.length!==1||!value||newer(value,latest))throw new AppError('updateInvalid');
 return value;
}
async function launchInstaller(file,launch=spawn){
 // Do not inherit Electron's pipes, working directory or lifetime. The
 // installer checks that the old binaries are released before overwriting.
 try{
  const child=launch(file,[],{cwd:path.dirname(file),detached:true,stdio:'ignore',shell:false});
  await once(child,'spawn');
  child.unref();
 }catch(e){throw new AppError('installerLaunch',e.code==='EACCES'?'EACCES':'installerLaunch');}
}
function checksum(text,name){
 const matches=text.split(/\r?\n/).map(line=>line.match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/)).filter(m=>m&&m[2]===name);
 if(matches.length!==1)throw new AppError('updateInvalid');return matches[0][1].toLowerCase();
}
class Updater{
 constructor(current,directory,request,notify=()=>{}){this.current=current;this.directory=directory;this.request=request;this.notify=notify;this.state={status:'idle'};}
 async loadPolicy(){
  try{
   const value=(await fs.readFile(path.join(this.directory,'minimum-version'),'utf8')).trim();
   if(/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(value)&&newer(value,this.current))Object.assign(this.state,{required:true,minimum:value});
  }catch(e){if(e.code!=='ENOENT')throw new AppError('storageError');}
 }
 async policy(release){
  const minimum=minimumVersion(release.body,this.release.version);
  if(!minimum||!newer(minimum,this.current))return;
  if(this.state.minimum&&newer(this.state.minimum,minimum))return;
  this.update({required:true,minimum});
  await fs.mkdir(this.directory,{recursive:true,mode:0o700});
  const file=path.join(this.directory,'minimum-version');
  await fs.writeFile(file+'.new',minimum,{mode:0o600});
  await fs.rename(file+'.new',file);
 }
 assertConnectable(){
  if(this.state.required)throw new AppError('updateRequired');
  if(this.state.status==='checking')throw new AppError('updateBusy');
 }
 update(changes){Object.assign(this.state,changes);this.notify();}
 async response(url){const r=await this.request(url,{headers:{Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(url===API?12000:180000)});if(!r.ok)throw new AppError('updateFailed');return r;}
 async run(action){
 if(this.busy)throw new AppError('updateBusy');this.busy=true;
 try{
 if(action==='check'){
 const ready=this.state.status==='ready'?this.release:null;
 this.update({status:'checking',error:null});
 const r=await this.response(API);const text=await r.text();if(text.length>2*1024*1024)throw new AppError('updateInvalid');
 const release=JSON.parse(text);
 this.release=releaseInfo(release,this.current);
 const sameInstaller=ready&&this.release?.version===ready.version&&this.release.asset.size===ready.asset.size;
 if(!sameInstaller)this.file=null;
 if(this.release)await this.policy(release);
 if(this.state.required&&(!this.release||newer(this.state.minimum,this.release.version)))throw new AppError('updateInvalid');
 if(sameInstaller){this.update({status:'ready'});return;}
 this.update({status:this.release?'available':'current',version:this.release?.version,total:this.release?.asset.size,received:0,progress:0});return;
 }
 if(action!=='download'||!this.release)throw new AppError('updateInvalid');
 this.update({status:'downloading',error:null,progress:0,received:0,rate:0,eta:null});const {asset,sums}=this.release;
 const sumResponse=await this.response(sums.browser_download_url),sumText=await sumResponse.text();
 if(Buffer.byteLength(sumText)>65536)throw new AppError('updateInvalid');
 const expected=checksum(sumText,asset.name);
 await fs.mkdir(this.directory,{recursive:true,mode:0o700});
 const target=path.join(this.directory,asset.name),temporary=target+'.partial';
 await fs.rm(temporary,{force:true});
 try{
 const response=await this.response(asset.browser_download_url),hash=crypto.createHash('sha256');
 const handle=await fs.open(temporary,'wx',0o600);let size=0;
 const started=performance.now();
 let last=started;
 try{
  for await(const chunk of response.body){
   size+=chunk.length;
   if(size>asset.size)throw new AppError('updateInvalid');
   hash.update(chunk);
   await handle.writeFile(chunk);
   const now=performance.now();
   if(now-last<250&&size<asset.size)continue;
   last=now;
   const rate=Math.max(1,Math.round(size*1000/Math.max(1,now-started)));
   this.update({progress:Math.floor(size/asset.size*100),received:size,rate,eta:Math.ceil((asset.size-size)/rate)});
  }
 }finally{await handle.close();}
 if(size!==asset.size||hash.digest('hex')!==expected)throw new AppError('updateIntegrity');
 await fs.rename(temporary,target);this.file=target;this.expected=expected;this.update({status:'ready',progress:100});
 }finally{await fs.rm(temporary,{force:true});}
 }catch(e){this.update({status:'error',error:e instanceof AppError?e.code:'updateFailed'});throw new AppError(this.state.error);}
 finally{this.busy=false;}
 }
 async verifiedFile(){if(this.state.status!=='ready'||!this.file)throw new AppError('updateInvalid');
  try{
   const hash=crypto.createHash('sha256');
   for await(const chunk of createReadStream(this.file))hash.update(chunk);
   if(hash.digest('hex')!==this.expected)throw new AppError('updateIntegrity');
   return this.file;
  }catch{
   this.update({status:'error',error:'updateIntegrity'});
   throw new AppError('updateIntegrity');
  }
 }
}
module.exports={Updater,newer,releaseInfo,checksum,launchInstaller,minimumVersion};
