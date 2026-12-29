'use strict';
const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const os = require('node:os');
const crypto = require('node:crypto');
const {rank,tag}=require('./smart.cjs');
const {authorization}=require('./unix.cjs');
const { buildConfig } = require('./config.cjs');
const { AppError } = require('./errors.cjs');
const { lockDirectory } = require('./vault.cjs');
const { inspectNetwork } = require('./network.cjs');
const HEALTH_TARGETS=Object.freeze([
  {name:'cloudflare-ipv4',url:'https://1.1.1.1/cdn-cgi/trace'},
  {name:'google-204',url:'https://www.gstatic.com/generate_204'}
]);
const pause = ms => new Promise(r => setTimeout(r, ms));
async function freePort() {
  const server = net.createServer(); await new Promise((resolve,reject) => server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port = server.address().port; await new Promise(r => server.close(r)); return port;
}
function scrub(line, secrets = []) {
  let s = String(line).replace(/\x1b\[[0-9;]*m/g,'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'');
  for (const secret of [...secrets].filter(s=>typeof s==='string'&&s.length>0).sort((a,b)=>b.length-a.length)) s=s.split(secret).join('[redacted]');
  return s.replace(/(?:[A-Za-z0-9+/]{40,}={0,2})/g,'[redacted]').slice(-4000);
}
function profileSecrets(value,key='',result=[]) {
  if(typeof value==='string' && /private|password|username|uuid|secret|token|certificate|client_key|pre_shared|public_key/i.test(key)) {
    result.push(value);
    if(value.includes('\n'))result.push(...value.split(/\r?\n/).filter(s=>s && !s.startsWith('-----')));
  } else if(Array.isArray(value))for(const item of value)profileSecrets(item,key,result);
  else if(value && typeof value==='object')for(const [k,v]of Object.entries(value))profileSecrets(v,k,result);
  return result;
}
class Engine extends EventEmitter {
  constructor(coreDirectory, runtimeDirectory, services = {}) {
    super(); this.spawn=services.spawn||spawn; this.request=services.fetch||fetch; this.pause=services.pause||pause; this.networkLock=services.networkLock;
    this.inspectNetwork=services.inspectNetwork||inspectNetwork;
    this.canRetry=services.canRetry||(()=>true);
    this.unix=services.unix;
    this.lookupExit=services.lookupExit;
    this.healthTargets=services.healthTargets||HEALTH_TARGETS;
    this.coreDirectory = coreDirectory; this.runtimeDirectory = runtimeDirectory;
    this.state = { status: 'disconnected', upload: 0, download: 0, latency: null, startedAt: null }; this.stopping = false; this.busy = false;
  }
  update(changes) {
    if(changes.status&&changes.status!=='connected'){
      this.exitRequest?.abort();
      changes.exit=null;changes.checking=false;changes.degraded=false;
    }
    Object.assign(this.state,changes); this.emit('state',{...this.state}); }
  async initialize() { await lockDirectory(this.runtimeDirectory); await this.clean(); }
  async clean() { for (const n of await fs.readdir(this.runtimeDirectory)) if (/^(session-[a-f0-9]+\.json|lock-[a-f0-9]+\.policy)$/.test(n)) await fs.unlink(path.join(this.runtimeDirectory,n)).catch(()=>{}); }
  async verifyCore() {
    const executable = path.join(this.coreDirectory, process.platform === 'win32' ? 'sing-box.exe' : 'sing-box');
    let meta, bytes; try { meta = JSON.parse(await fs.readFile(path.join(this.coreDirectory,'integrity.json'),'utf8')); bytes = await fs.readFile(executable); } catch { throw new AppError('coreMissing'); }
    if (crypto.createHash('sha256').update(bytes).digest('hex') !== meta.sha256) throw new AppError('coreIntegrity');
    if(process.platform==='win32'||this.unix) {
      this.guardian = path.join(this.coreDirectory,this.unix?'azadi-guardian':'guardian.exe');
      const guardianBytes=await fs.readFile(this.guardian).catch(()=>{throw new AppError('coreMissing');});
      if(!meta.guardianSha256 || crypto.createHash('sha256').update(guardianBytes).digest('hex')!==meta.guardianSha256)throw new AppError('coreIntegrity');
    }
    this.executable = executable; return meta.version;
  }
  async api(route, timeout = 3000) {
    const response = await this.request(`http://127.0.0.1:${this.controller.port}${route}`, { headers: { Authorization: `Bearer ${this.controller.secret}` }, signal: AbortSignal.timeout(timeout) });
    if (!response.ok) {
      let reason='';
      try{const body=await response.json();if(typeof body?.message==='string')reason=body.message.slice(0,1000);}catch{}
      throw new Error('engine-api HTTP '+response.status+(reason?' · '+reason:''));
    }
    return response.json();
  }
  async connect(profile,options) {
    if(this.busy||this.child)throw new AppError('connectionBusy');
    this.busy=true;
    try {
      this.update({status:'connecting',retrying:false,switches:0,degraded:false,checking:false,rates:[],vpnFlows:null,upload:0,download:0,latency:null,startedAt:null,error:null,detail:null,profileId:profile.id});
      for(let attempt=1;attempt<=2;attempt++) {
        try {
          this.stopping=false;
          this.state.profileId=profile.id;
          await this.startAttempt(profile,options);
          return {...this.state};
        } catch(error) {
          // Wait for the guardian and the old session to finish before a fresh
          // controller/config is allocated. Never disarm WFP during a retry.
          await this.stop(false);
          if(attempt===1 && error.retryable && this.canRetry()) {
            this.update({retrying:true});
            await this.pause(2500);
            if(this.canRetry())continue;
          }
          throw error;
        }
      }
    } catch(error) {
      const failure=error instanceof AppError?error:new AppError('coreFailed');
      this.update({status:'error',retrying:false,error:failure.code,detail:failure.message,latency:null,startedAt:null});
      throw failure;
    } finally { this.busy=false; }
  }
  async startAttempt(profile,options) {
    let stage='integrity',secrets=profileSecrets([profile,...(options.pool||[])]),lastError='',termination='';
    const capture=b=>{lastError=scrub(lastError+String(b),secrets);};
    // Preserve the reason and stage even when unrelated app errors fill logs.
    const detail=e=>scrub('stage='+stage+'\n'+(termination?termination+'\n':'')+(e?.message&&e.message!==e.code?e.message:'') ,secrets).slice(0,1200)+(lastError?'\n'+scrub(lastError,secrets).slice(-2700):'');
    try {
      await this.verifyCore();
      this.controller={port:await freePort(),secret:crypto.randomBytes(32).toString('hex')};
      if(this.lookupExit){
        let port;
        do{port=await freePort();}while(port===this.controller.port);
        this.controller.exit={port,password:crypto.randomBytes(24).toString('hex')};
        secrets.push(this.controller.exit.password);
      }
      stage='bootstrap';
      const network=await this.inspectNetwork();
      const config=buildConfig(profile,{...options,nativeIPv6:network.ipv6},this.controller);
      this.update({ipv4Compatibility:network.ipv6===false});
      this.configFile=path.join(this.runtimeDirectory,'session-'+crypto.randomBytes(16).toString('hex')+'.json');
      secrets.push(this.controller.secret,this.configFile,os.homedir());
      const serialized=JSON.stringify(config);
      stage='configuration';await fs.writeFile(this.configFile,serialized,{mode:0o600,flag:'wx'});
      const check=this.spawn(this.executable,['check','-c',this.configFile],{windowsHide:true,stdio:['ignore','pipe','pipe']});
      check.stdout?.on('data',capture);check.stderr.on('data',capture);
      const exit=await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{check.kill();reject(new AppError('engineTimeout'));},15000);
        check.once('error',e=>{clearTimeout(timer);reject(new AppError('coreFailed','spawn='+e.code));});
        check.once('close',code=>{clearTimeout(timer);resolve(code);});
      });
      if(exit!==0)throw new AppError('coreConfig','check-exit='+exit);
      lastError='';
      if(options.killSwitch) {
        stage='network-lock';
        if(!this.networkLock)throw new AppError('killSwitchFailed');
        await this.networkLock.arm(options);this.emit('network-lock');
      }
      stage='startup';
      const [program,args]=this.unix?
        authorization(this.unix,this.guardian,this.executable,this.configFile,crypto.createHash('sha256').update(serialized).digest('hex')):
        process.platform==='win32'?[this.guardian,[this.executable,this.configFile]]:[this.executable,['run','-c',this.configFile]];
      const child=this.child=this.spawn(program,args,
        {windowsHide:true,stdio:['pipe','pipe','pipe']});
      let ended=false;
      child.stdout.on('data',capture);child.stderr.on('data',capture);
      child.stdin.on('error',()=>{});
      child.once('error',e=>{ended=true;termination='spawn='+e.code;});
      child.once('close',(code,signal)=>{
        ended=true;termination=termination||'exit='+code+(signal?'; signal='+signal:'');
        if(this.child!==child)return;
        this.child=null;
        clearInterval(this.poll);clearInterval(this.watch);
        if(!this.stopping && !this.busy) {
          this.update({status:'error',error:'coreFailed',detail:detail(),latency:null,startedAt:null});
          fs.unlink(this.configFile).catch(()=>{});
        }
      });
      let ready=false;
      for(let i=0;i<(this.unix?360:60);i++) {
        if(ended)break;
        try { await this.api('/version',500);ready=true;break; } catch {}
        await this.pause(250);
      }
      if(this.unix&&!ready&&ended)throw new AppError('authorizationFailed');
      if(!ready||ended)throw new AppError('coreFailed',ended?'':'controller readiness timed out');
      if(options.killSwitch) {
        stage='network-lock';await this.networkLock.arm(options);this.emit('network-lock');
      }
      stage='probe';
      const pool=options.pool?.length>1?options.pool:null;
      const session={child,pool,index:0,failover:options.failover,failures:0};
      if(pool&&(options.smart||options.failover)){
        if(options.smart)await this.choose(session,false);
        else if(!await this.healthy(child))await this.choose(session,true);
      }
      let health;const failures=[];
      for(const target of this.healthTargets) {
        if(ended)throw new AppError('coreFailed');
        try {
          const result=await this.api('/proxies/vpn/delay?timeout=8000&url='+encodeURIComponent(target.url),10000);
          if(ended||this.child!==child)throw new AppError('coreFailed');
          if(!Number.isFinite(result?.delay)||result.delay<0)throw Error('VPN probe returned no delay');
          health=result;break;
        }catch(e){if(ended)throw new AppError('coreFailed');failures.push(target.name+': '+e.message);}
      }
      if(!health)throw new AppError('healthFailed',failures.join('\n'));
      if(ended||this.child!==child)throw new AppError('coreFailed');
      if(!health||!Number.isFinite(health.delay))throw new AppError('healthFailed','VPN probe returned no delay');
      stage='running';this.update({status:'connected',retrying:false,latency:health.delay,startedAt:Date.now(),detail:null});
      this.refreshExit(child);
      if(pool&&options.failover){
        this.watch=setInterval(()=>this.monitor(session),25000);
        this.watch.unref?.();
      }
      this.sampleTime=performance.now();
      this.poll=setInterval(()=>this.readTraffic(child),1500);
    } catch(e) {
      const error=e instanceof AppError?e:new AppError('coreFailed',e.code?'system='+e.code:'Engine operation failed');
      const failure=new AppError(error.code,detail(error));
      failure.retryable=!this.unix&&(stage==='startup'||stage==='probe') &&
        ['coreFailed','healthFailed'].includes(error.code);
      throw failure;
    }
  }
  refreshExit(child) {
    if(!this.lookupExit)return;
    this.exitRequest?.abort();
    const request=this.exitRequest=new AbortController();
    this.lookupExit(this.controller.exit,request.signal).then(exit=>{
      if(!request.signal.aborted&&this.child===child&&this.state.status==='connected')this.update({exit});
    }).catch(()=>{});
  }
  async measure(child,name,round) {
    if(this.child!==child||this.stopping)return;
    const target=this.healthTargets[round%this.healthTargets.length];
    const result=await this.api('/proxies/'+name+'/delay?timeout=4000&url='+encodeURIComponent(target.url),5000);
    return result?.delay;
  }
  async healthy(child) {
    for(let i=0;i<this.healthTargets.length;i++){
      try {
        const ms=await this.measure(child,'vpn',i);
        if(Number.isFinite(ms)&&ms>=0)return {delay:ms};
      }catch{}
    }
  }
  async choose(session,recovery) {
    const {child,pool,index}=session;
    const best=await rank(pool,(name,r)=>this.measure(child,name,r),recovery?index:-1);
    if(!best||this.child!==child||this.stopping)return false;
    if(best.i!==index){
      const response=await this.request('http://127.0.0.1:'+this.controller.port+'/proxies/vpn',{
        method:'PUT',headers:{Authorization:'Bearer '+this.controller.secret,'Content-Type':'application/json'},
        body:JSON.stringify({name:tag(best.i)}),signal:AbortSignal.timeout(4000)
      });
      if(!response.ok||this.child!==child||this.stopping)return false;
    }
    session.index=best.i;
    this.update({profileId:pool[best.i].id,latency:best.delay,exit:null,
      switches:(this.state.switches||0)+(recovery?1:0)});
    return true;
  }
  async monitor(session) {
    const {child}=session;
    const current=()=>this.child===child&&!this.stopping&&this.state.status==='connected';
    if(session.checking||!current())return;
    session.checking=true;
    try{
      const healthy=await this.healthy(child);
      if(!current())return;
      if(healthy){
        session.failures=0;
        this.update({latency:healthy.delay,degraded:false});
        return;
      }
      this.update({latency:null,degraded:true});
      if(++session.failures<2)return;
      this.update({checking:true});
      // Switch inside the existing TUN. Never release the network lock or
      // restart the disconnect timer when a provider stops responding.
      if(await this.choose(session,true)&&current()){
        session.failures=0;
        this.refreshExit(child);
        this.update({degraded:false});
      }
    } catch { if(current())this.update({degraded:true}); }
    finally {session.checking=false;if(this.child===child&&this.state.checking)this.update({checking:false});}
  }
  async readTraffic(child, timeout=1800) {
    if (!child || this.child!==child || this.reading) return;
    this.reading=(async()=>{
      try {
        const {uploadTotal:upload,downloadTotal:download,connections}=await this.api('/connections',timeout);
        if (this.child!==child || ![upload,download].every(n=>Number.isSafeInteger(n)&&n>=0)) return;
        // The private usage collector consumes this sample synchronously.
        // Never put connection metadata in state sent to the renderer.
        this.emit('traffic',{download,upload},connections);
        const vpnFlows=Array.isArray(connections)
          ? connections.filter(c=>Array.isArray(c?.chains)&&c.chains.includes('vpn')).length
          : null;
        const now=performance.now(), elapsed=now-this.sampleTime;
        const rates=this.state.rates||[];
        this.sampleTime=now;
        if(elapsed>0){
          const rate=key=>Math.round(1000*Math.max(0,({upload,download})[key]-this.state[key])/elapsed);
          rates.push({upload:rate('upload'),download:rate('download')});
        }
        this.update({upload,download,vpnFlows,rates:rates.slice(-40)});
      } catch {} // Keep the last good sample on transient controller errors.
    })();
    try { await this.reading; } finally { this.reading=null; }
  }
  async stop(reset = true) {
    this.exitRequest?.abort();
    this.stopping = true; clearInterval(this.poll);clearInterval(this.watch);
    const child = this.child;
    if (child && this.state.status==='connected') {
      await this.reading;
      await this.readTraffic(child,500);
    }
    if (child && child===this.child) {
      // Closing stdin stops the guardian on Windows, which first sends a
      // console CTRL_BREAK to sing-box for orderly adapter/route cleanup.
      const closed=new Promise(resolve=>child.once('close',resolve));
      if(this.unix)await fs.rm(this.configFile,{force:true});
      else if(process.platform==='win32')child.stdin.end('stop');else child.kill('SIGINT');
      await Promise.race([closed,pause(5500)]);
      if(this.child===child){
        child.kill('SIGKILL');
        await Promise.race([closed,pause(1000)]);
      }
      if(this.child===child)throw new AppError('engineTimeout');
    }
    await this.clean();
    if(reset) this.update({ status:'disconnected',error:null,detail:null,latency:null,startedAt:null });
  }
}
module.exports = { Engine, scrub, freePort, profileSecrets };
