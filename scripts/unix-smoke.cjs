'use strict';
// Exercise the shipped guardian, not a mock. --tun is limited to disposable
// GitHub runners. It creates no default route and makes no external requests.
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {setTimeout:pause}=require('node:timers/promises');
const {freePort}=require('../app/lib/engine.cjs');
const {buildConfig}=require('../app/lib/config.cjs');
const tun=process.argv.includes('--tun');
const mac=process.platform==='darwin';
const directory=path.resolve(process.env.AZADI_CORE_DIR||'resources/unix');
const core=path.join(directory,'sing-box'),guard=path.join(directory,'azadi-guardian');
const sha=value=>createHash('sha256').update(value).digest('hex');
(async()=>{
 if(tun&&!(process.env.GITHUB_ACTIONS&&process.env.RUNNER_TEMP))throw Error('Requires disposable runner');
 const meta=JSON.parse(await fs.readFile(path.join(directory,'integrity.json')));
 assert.equal(meta.target,process.platform+'-'+(process.arch==='x64'?'amd64':process.arch));
 for(const [name,hash] of [[core,meta.sha256],[guard,meta.guardianSha256]]){
  assert.equal(sha(await fs.readFile(name)),hash);
  if(mac)execFileSync('codesign',['--verify','--strict',name]);
 }
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'azadi-unix-'));
 const file=path.join(tmp,'session.json');
 const controller={port:await freePort(),secret:'test-only'};
 const profile={endpoint:{type:'socks',server:'127.0.0.1',server_port:1}};
 let child;
 try{
  for(const mode of ['apps','sites','system']){
   const cfg=buildConfig(profile,{platform:process.platform,mode,sites:['openai'],apps:[process.execPath],iranDirect:true},controller);
   await fs.writeFile(file,JSON.stringify(cfg),{mode:0o600});
   execFileSync(core,['check','-c',file]);
  }
  const cfg=buildConfig(profile,{platform:process.platform,mode:'apps',apps:[process.execPath]},controller);
  cfg.route.auto_detect_interface=false;
  if(tun)cfg.inbounds[0].auto_route=false;else cfg.inbounds=[];
  const raw=JSON.stringify(cfg);
  await fs.writeFile(file,raw,{mode:0o600});
  const args=[core,file,sha(raw),String(process.pid)];
  child=tun?spawn('/usr/bin/sudo',['-n',guard,...args],{stdio:'inherit'}):spawn(guard,args,{stdio:'inherit'});
  const closed=new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);});
  let ready=false;
  for(let n=0;n<150&&child.exitCode===null;n++){
   try{
    const response=await fetch('http://127.0.0.1:'+controller.port+'/version',{headers:{authorization:'Bearer '+controller.secret},signal:AbortSignal.timeout(600)});
    if(response.ok&&(await response.json()).version){ready=true;break;}
   }catch{}
   await pause(100);
  }
  assert.ok(ready,'controller did not start, exit '+child.exitCode);
  await fs.unlink(file);
  assert.equal(await Promise.race([closed,pause(8000,-1,{ref:false})]),0);
  console.log('PASS native guardian, controller, conditional TUN and graceful shutdown',meta.target,tun);
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1;});
