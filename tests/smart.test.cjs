const test=require('node:test');
const assert=require('node:assert/strict');
const {candidates,rank,selector}=require('../app/lib/smart.cjs');
const {Engine}=require('../app/lib/engine.cjs');
const {validatePreferences}=require('../app/lib/preferences.cjs');
const profiles=Array.from({length:10},(_,i)=>({id:String(i),groupId:'g',endpoint:{type:'socks',server:'example.invalid',server_port:1000+i}}));
test('smart mode only offers compatible members of one group',()=>{
 const pool=candidates(profiles[8],[{...profiles[0],groupId:'x'},{...profiles[0],dns:['1.1.1.1']},...profiles]);
 assert.deepEqual(pool.map(p=>p.id),['8','0','1','2','3','4']);
 assert.equal(candidates({endpoint:{type:'wireguard'}},profiles).length,0);
 assert.equal(selector(pool).at(-1).outbounds.length,6);
 assert.equal(profiles[0].endpoint.tag,undefined);
 assert.throws(()=>validatePreferences({smart:'false'}));
 assert.throws(()=>validatePreferences({failover:1}));
});
test('two successful probes beat a fast but unstable path and ties keep order',async()=>{
 const pool=profiles.slice(0,3);
 const probe=(tag,round)=>tag==='azadi-0'?(round?Infinity:2):40;
 assert.equal((await rank(pool,probe)).i,1);
 assert.equal((await rank(pool,probe,1)).i,2);
 assert.equal(await rank(pool,()=>{throw Error('offline')}),undefined);
});
test('late probe cannot switch after disconnect and a single failed check is tolerated',async()=>{
 const engine=new Engine('','',{fetch:()=>{throw Error('unexpected switch')}});
 const session={child:{},pool:profiles.slice(0,2),index:0,failures:0};
 engine.child=session.child;engine.update({status:'connected'});
 engine.healthy=async()=>null;
 await engine.monitor(session);
 assert.equal(session.failures,1);
 engine.measure=async()=>{engine.stopping=true;return 20;};
 await engine.monitor(session);
 assert.equal(session.index,0);assert.equal(engine.state.checking,false);
});
test('rate history is bounded and counter resets never produce a negative speed',async()=>{
 const engine=new Engine('','');
 engine.child={};engine.state.rates=[];
 for(let n=0;n<43;n++){
  engine.api=async()=>({uploadTotal:n,downloadTotal:42-n});
  engine.sampleTime=performance.now()-1000;
  await engine.readTraffic(engine.child);
 }
 assert.equal(engine.state.rates.length,40);
 assert.deepEqual(engine.state.rates.at(-1),{upload:1,download:0});
});
