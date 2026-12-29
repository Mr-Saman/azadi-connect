'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {PassThrough}=require('node:stream');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {Engine,profileSecrets,scrub}=require('../app/lib/engine.cjs');
const {NetworkLock,encodePolicy}=require('../app/lib/network-lock.cjs');
const profile={id:'test',endpoint:{type:'socks',server:'example.invalid',server_port:1080,password:'secret-test-123'}};
function processFixture() {
 const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.stdin=new PassThrough();
 child.stdin.once('finish',()=>child.emit('close',0,null));
 child.kill=()=>{setImmediate(()=>child.emit('close',0,null));};return child;
}
async function fixture(t,{onRun=()=>{},fetch}={}) {
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'azadi-engine-test-'));
 let child;
 const lock={calls:0,async arm(){this.calls++;}};
 const engine=new Engine(directory,directory,{networkLock:lock,inspectNetwork:async()=>({ipv6:true}),spawn:(_,args)=>{
   const p=processFixture();
   if(args[0]==='check')setImmediate(()=>p.emit('close',0,null));
   else {child=p;setImmediate(()=>onRun(p));}return p;
 },fetch:fetch|| (async()=>({ok:true,json:async()=>({delay:12})})),pause:()=>new Promise(r=>setImmediate(r))});
 engine.verifyCore=async()=>{engine.executable='fixture';};
 t.after(async()=>{await engine.stop();await fs.rm(directory,{recursive:true,force:true});});
 return {engine,lock,child:()=>child};
}
test('startup failure preserves the stage, exit code and sanitized engine output',async t=>{
 const {engine}=await fixture(t,{onRun:p=>{p.stderr.write('FATAL TUN unavailable secret-test-123');p.emit('close',23,null);},fetch:async()=>{throw Error('not ready');}});
 await assert.rejects(engine.connect(profile,{mode:'system'}),{code:'coreFailed'});
 assert.equal(engine.state.status,'error');assert.match(engine.state.detail,/stage=startup/);
 assert.match(engine.state.detail,/exit=23/);assert.match(engine.state.detail,/TUN unavailable/);
 assert.ok(!engine.state.detail.includes('secret-test-123'));
});
test('engine exit during a successful probe must never become connected',async t=>{
 let fixtureChild;
 const {engine}=await fixture(t,{onRun:p=>{fixtureChild=p;},fetch:async url=>{
   if(url.includes('/delay')) {await new Promise(r=>setImmediate(r));fixtureChild.emit('close',9,null);}
   return {ok:true,json:async()=>({delay:1})};
 }});
 const statuses=[];engine.on('state',s=>statuses.push(s.status));
 await assert.rejects(engine.connect(profile,{mode:'system'}),{code:'coreFailed'});
 assert.ok(!statuses.includes('connected'));assert.match(engine.state.detail,/exit=9/);
});
test('a failed VPN probe keeps an already armed network lock and reports its own error',async t=>{
 const {engine,lock}=await fixture(t,{fetch:async url=>({ok:!url.includes('/delay'),status:504,json:async()=>({})})});
 await assert.rejects(engine.connect(profile,{mode:'system',killSwitch:true}),{code:'healthFailed'});
 assert.equal(lock.calls,4);assert.equal(engine.child,null);
 assert.match(engine.state.detail,/stage=probe/);assert.match(engine.state.detail,/504/);
});
test('an unavailable probe target falls back through the VPN and needs a real valid delay',async t=>{
 const probes=[];
 const {engine}=await fixture(t,{fetch:async url=>{
   if(!url.includes('/delay'))return {ok:true,json:async()=>({})};
   probes.push(url);
   return probes.length===1?{ok:false,status:504}:{ok:true,json:async()=>({delay:18})};
 }});
 await engine.connect(profile,{mode:'system'});
 assert.equal(engine.state.status,'connected');assert.equal(engine.state.latency,18);
 assert.equal(probes.length,2);assert.ok(probes.every(url=>url.includes('/proxies/vpn/delay')));
 assert.match(decodeURIComponent(probes[0]),/https:\/\/1\.1\.1\.1\//);
});
test('invalid delay values from every target cannot become a connected VPN',async t=>{
 const {engine}=await fixture(t,{fetch:async url=>({ok:true,json:async()=>url.includes('/delay')?{delay:-1}:{}})});
 await assert.rejects(engine.connect(profile,{mode:'system'}),{code:'healthFailed'});
 assert.equal(engine.state.status,'error');assert.equal(engine.child,null);
});
test('a 504 retains the core error reason and stage despite a full log buffer',async t=>{
 const {engine}=await fixture(t,{onRun:p=>p.stderr.write('background connection failure\n'.repeat(200)),fetch:async url=>url.includes('/delay')?{ok:false,status:504,json:async()=>({message:'x509: certificate validation failed secret-test-123'})}:{ok:true,json:async()=>({})}});
 await assert.rejects(engine.connect(profile,{mode:'system'}),{code:'healthFailed'});
 assert.match(engine.state.detail,/^stage=probe/);assert.match(engine.state.detail,/x509: certificate validation failed/);
 assert.ok(!engine.state.detail.includes('secret-test-123'));
});

test('redaction covers nested credentials and certificate body lines',()=>{
 const credentials={password:'abc',nested:{uuid:'test-uuid',client_key:['-----BEGIN KEY-----\nline-of-secret\n-----END KEY-----']}};
 const output=scrub('abc test-uuid line-of-secret',profileSecrets(credentials));
 assert.ok(!output.includes('abc'));assert.ok(!output.includes('test-uuid'));assert.ok(!output.includes('line-of-secret'));
});
test('network policy accepts Unicode executable paths and rejects invalid or empty scope',()=>{
 const p=encodePolicy('apps',['C:\\آزادی\\browser.exe']);
 assert.equal(p.subarray(0,8).toString(),'AZADIKS1');assert.equal(p.readUInt32LE(8),2);
 assert.equal(p.readUInt32LE(12),1);assert.equal(p.subarray(20).toString('utf16le'),'C:\\آزادی\\browser.exe');
 assert.throws(()=>encodePolicy('apps',[]),{code:'selectApps'});
 assert.throws(()=>encodePolicy('apps',['\\\\host\\bad.exe']),{code:'invalidApp'});
 assert.equal(encodePolicy('system').length,16);
});
test('startup migrates an existing app policy atomically without unlocking it',async()=>{
 const lock=new NetworkLock('unused','unused'),calls=[];
 lock.refresh=async()=>{lock.state={active:true,mode:'apps',complete:true};return lock.state;};
 lock.arm=async options=>{calls.push(options);return lock.state;};
 lock.unlock=async()=>assert.fail('Migration must not unlock');
 await lock.refreshForStartup({mode:'apps',apps:['C:\\Apps\\selected.exe']});
 assert.deepEqual(calls,[{mode:'apps',apps:['C:\\Apps\\selected.exe']}]);
});
test('startup leaves inactive and system-wide policies untouched',async()=>{
 for(const state of [{active:false},{active:true,mode:'system',complete:true}]){
  const lock=new NetworkLock('unused','unused');lock.refresh=async()=>{lock.state=state;return state;};
  lock.arm=async()=>assert.fail('Unexpected policy replacement');
  assert.equal(await lock.refreshForStartup({mode:'system',apps:[]}),state);
 }
});
test('scope mismatch does not silently release an existing app policy',async()=>{
 const lock=new NetworkLock('unused','unused');lock.refresh=async()=>{lock.state={active:true,mode:'apps'};};
 lock.arm=async()=>assert.fail('Unexpected scope change');
 await assert.rejects(lock.refreshForStartup({mode:'system',apps:[]}),{code:'killSwitchFailed'});
 assert.equal(lock.state.active,true);
});

test('disconnect samples short sessions and transient controller errors never reset counters',async t=>{
 const counters=[{uploadTotal:20,downloadTotal:7,connections:[{chains:['direct']},{chains:['vpn'],host:'private.invalid'}]},{},{uploadTotal:22,downloadTotal:100}];
 const {engine,child}=await fixture(t,{fetch:async url=>({ok:true,json:async()=>url.endsWith('/connections')?counters.shift():{delay:12}})});
 await engine.connect(profile,{mode:'system'});
 await engine.readTraffic(child());
 await engine.readTraffic(child());
 assert.equal(engine.state.download,7);
 assert.equal(engine.state.vpnFlows,1);
 assert.ok(!JSON.stringify(engine.state).includes('private.invalid'));
 await engine.stop();
 assert.equal(engine.state.download,100);
 assert.equal(engine.state.upload,22);
});

test('temporary TUN conflict retries once with a fresh controller and no premature error',async t=>{
 let attempts=0,controller;
 const {engine,lock}=await fixture(t,{onRun:child=>{
   if(++attempts===1){
     controller=engine.controller;
     child.stderr.write('FATAL start inbound/tun[azadi-tun]: configure tun interface: create adapter: Cannot create a file when that file already exists.');
     child.emit('close',1,null);
   }
 },fetch:async()=>{
   await new Promise(resolve=>setImmediate(resolve));
   return {ok:true,json:async()=>({delay:19})};
 }});
 const states=[];engine.on('state',s=>states.push(s));
 const result=await engine.connect(profile,{mode:'system',killSwitch:true});
 assert.equal(attempts,2);assert.equal(result.status,'connected');assert.equal(result.retrying,false);
 assert.notEqual(engine.controller.secret,controller.secret);
 assert.equal(lock.calls,3);
 assert.ok(states.some(s=>s.retrying&&s.status==='connecting'));
 assert.ok(states.every(s=>!s.error&&!s.detail));
});
test('a repeated startup failure reports only the last redacted diagnostic',async t=>{
 let runs=0;
 const {engine}=await fixture(t,{onRun:child=>{
   child.stderr.write('adapter failed secret-test-123');child.emit('close',++runs,null);
 },fetch:async()=>{throw Error('offline');}});
 const errors=[];engine.on('state',s=>{if(s.error)errors.push(s);});
 await assert.rejects(engine.connect(profile,{mode:'system'}),{code:'coreFailed'});
 assert.equal(runs,2);assert.equal(errors.length,1);
 assert.match(errors[0].detail,/stage=startup\nexit=2/);
 assert.doesNotMatch(errors[0].detail,/secret-test/);
 assert.equal(engine.child,null);assert.equal(engine.busy,false);
});
test('integrity and invalid routing failures never retry',async t=>{
 const {engine}=await fixture(t);
 const states=[];engine.on('state',s=>states.push(s));
 await assert.rejects(engine.connect(profile,{mode:'apps',apps:[]}),{code:'selectApps'});
 assert.ok(!states.some(s=>s.retrying));
});

test('site lock uses system WFP and repairs missing filters without unlocking',async()=>{
 assert.deepEqual(encodePolicy('sites'),encodePolicy('system'));
 const lock=new NetworkLock('unused','unused'),requested={mode:'sites',apps:[]};
 const good={active:true,complete:true,mode:'system',filters:28};
 lock.state={...good};
 const calls=[];
 lock.arm=async options=>{calls.push(options);lock.state={...good};};
 for(const status of [good,{...good,complete:false},{...good,filters:24},{active:false,filters:0}]){
  lock.invoke=async cmd=>{assert.equal(cmd,'status');return status;};
  await lock.verify(requested);
 }
 assert.deepEqual(calls,[requested,requested,requested]);
 assert.equal(lock.state.repaired,true);
 lock.invoke=async()=>{throw Error('service failed');};
 await assert.rejects(lock.verify(requested),{code:'killSwitchFailed'});
 assert.ok(lock.state.unknown);
 lock.invoke=async()=>good;
 assert.ok(!(await lock.verify(requested)).unknown);
});
test('a different active scope is never silently weakened, and recovery verifies removal',async()=>{
 const lock=new NetworkLock('unused','unused');
 lock.refresh=async()=>lock.state={active:true,complete:true,mode:'system',filters:28};
 lock.invoke=async()=>lock.refresh();
 lock.arm=async()=>assert.fail('wrong scope');
 await assert.rejects(lock.refreshForStartup({mode:'apps'}),{code:'killSwitchFailed'});
 await assert.rejects(lock.verify({mode:'apps'}),{code:'killSwitchFailed'});
 await assert.rejects(lock.unlock(),{code:'killSwitchFailed'});
 assert.ok(lock.state.unknown);
});
test('exit probe is authenticated, routed only via VPN and discarded on disconnect',async t=>{
 const {buildConfig}=require('../app/lib/config.cjs');
 const {parseTrace}=require('../app/lib/exit.cjs');
 const result=parseTrace('ip=203.0.113.1\nloc=NL\ncolo=AMS\n');
 assert.deepEqual(result,{ip:'203.0.113.1',country:'NL'});
 assert.throws(()=>parseTrace('ip=unknown\nloc=NL'));assert.throws(()=>parseTrace('ip=::1\nloc=../'));
 const {engine}=await fixture(t);engine.lookupExit=async()=>result;
 await engine.connect(profile,{mode:'sites',sites:['openai']});
 const config=buildConfig(profile,{mode:'sites',sites:['openai']},engine.controller);
 assert.equal(config.inbounds[1].listen,'127.0.0.1');assert.ok(config.inbounds[1].users[0].password);
 assert.deepEqual(config.route.rules[0],{inbound:'exit-probe',ip_cidr:['1.1.1.1/32'],port:443,action:'route',outbound:'vpn'});
 assert.deepEqual(config.route.rules[1],{inbound:'exit-probe',action:'reject'});
 assert.deepEqual(engine.state.exit,result);await engine.stop();assert.equal(engine.state.exit,null);
});
