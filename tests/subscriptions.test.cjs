'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Readable}=require('node:stream');
const {AppError}=require('../app/lib/errors.cjs');
const {MAX_IMPORT,importProfiles}=require('../app/lib/importers.cjs');
const {Subscriptions,createGroup,removeGroup,applyFeed,parseFeed,readFeed,subscriptionURL,publicAddress,REFRESH_MS}=require('../app/lib/subscriptions.cjs');
const source='https://provider.example/sub/fake-private-value?token=example';
const first='trojan://fake-a@nl.example:443#Amsterdam';
const second='socks5://user:pass@de.example:1080#Berlin';
const lines=[first,second].join('\n');
function fixture(){
 const data={profiles:[]};
 const group=createGroup('Example',source);
 let now=1000,available=true,body=lines,requests=0;
 const service=new Subscriptions({
  read:()=>data,clock:()=>now,notify:()=>{},available:()=>available,
  fetch:async url=>{assert.equal(url,source);requests++;return typeof body==='function'?body():body;},
  commit:async fn=>{if(!available)throw new AppError('disconnectFirst');fn(data);}
 });
 return {data,service,group,requests:()=>requests,tick:ms=>{now+=ms;},setBody:value=>{body=value;},lock:()=>{available=false;},unlock:()=>{available=true;}};
}
test('only public HTTPS targets, no credentials or private addresses, fragments stripped',()=>{
 for(const bad of [null,'','http://example.org','https://user:pwd@example.com','https://localhost','https://router.local','https://127.1','https://0x7f000001','https://[::1]/','https://[::ffff:127.0.0.1]','https://169.254.169.254/','file:///c:/key']){
  assert.throws(()=>subscriptionURL(bad),{code:'subscriptionURL'});
 }
 for(const bad of ['127.0.0.1','10.2.3.4','192.168.3.2','172.31.0.1','100.64.0.1','::1','fe80::a','fc00::7','::ffff:10.0.0.1','2001:db8::1'])assert.equal(publicAddress(bad),false,bad);
 assert.equal(publicAddress('2606:4700:4700::1111'),true);
 assert.equal(publicAddress('1.1.1.1'),true);
 assert.equal(subscriptionURL(source+'#private'),source);
 assert.throws(()=>importProfiles(source),{code:'invalidProfile'});
});
test('bounded streaming, redirect rejection, UTF-8 validation and no partial responses',async()=>{
 const response=(list,statusCode=200,headers={})=>Object.assign(Readable.from(list),{headers,statusCode});
 assert.equal(await readFeed(response([Buffer.from(first),Buffer.from(second)])),first+second);
 await assert.rejects(readFeed(response([],302)),{code:'subscriptionFailed'});
 await assert.rejects(readFeed(response([],200,{'content-length':MAX_IMPORT+1})));
 await assert.rejects(readFeed(response([Buffer.alloc(MAX_IMPORT),Buffer.alloc(1)])));
 await assert.rejects(readFeed(response([Buffer.from([255])])));
});
test('share links, wrapped Base64 and URL-safe Base64 imports deduplicate and report unsupported entries',()=>{
 const list=lines+'\n'+first+'\nvless://invalid\n# comment\n';
 for(const value of [list,Buffer.from(list).toString('base64').match(/.{1,24}/g).join('\r\n'),Buffer.from(list).toString('base64url')]){
  const feed=parseFeed(value);
  assert.deepEqual(feed.profiles.map(p=>p.name),['Amsterdam','Berlin']);
  assert.equal(feed.skipped,1);
 }
 for(const value of ['','<html>login required</html>',source,'invalid','{}',first+'?'.repeat(MAX_IMPORT),Array(501).fill(first).join('\n')])assert.throws(()=>parseFeed(value),{code:'subscriptionInvalid'});
});
test('refresh preserves selection across reorder and key rotation and never exposes the feed URL',async()=>{
 const f=fixture();
 f.data.profiles=importProfiles('http://other.example:80');
 const local=f.data.profiles[0];
 await f.service.sync(f.group,true);
 const id=f.data.selectedId;
 assert.ok(id);
 assert.equal(f.service.summary()[0].name,'Example');
 assert.doesNotMatch(JSON.stringify(f.service.summary()),/provider|private-value|token/);
 f.setBody(second+'\n'+first.replace('fake-a','fake-b'));
 await f.service.sync(f.group);
 assert.equal(f.data.profiles.length,3);
 assert.equal(f.data.selectedId,id);
 assert.equal(f.data.profiles.find(p=>p.id===id).endpoint.password,'fake-b');
 assert.equal(f.data.profiles[0],local);
 f.setBody(second);await f.service.sync(f.group);
 assert.equal(f.data.selectedId,null);
 removeGroup(f.data,f.group.id);
 assert.deepEqual(f.data.profiles,[local]);assert.deepEqual(f.data.subscriptions,[]);
});
test('failed refresh keeps the last good group and redacts provider errors',async()=>{
 const f=fixture();await f.service.sync(f.group,true);
 const original=structuredClone(f.data);
 f.setBody('not a valid list');
 await assert.rejects(f.service.sync(f.group),{code:'subscriptionInvalid'});
 f.setBody(()=>{throw Error(source);});
 await assert.rejects(f.service.sync(f.group),{code:'subscriptionFailed',message:'subscriptionFailed'});
 assert.deepEqual(f.data,original);
 assert.equal(f.service.summary()[0].error,'subscriptionFailed');
 assert.doesNotMatch(JSON.stringify(f.service.summary()),/fake-private/);
});
test('scheduled refresh respects interval, session guard and failure cooldown',async()=>{
 const f=fixture();await f.service.sync(f.group,true);
 f.tick(REFRESH_MS-1);await f.service.refreshDue();assert.equal(f.requests(),1);
 f.tick(1);f.lock();await f.service.refreshDue();assert.equal(f.requests(),1);
 f.unlock();f.setBody('');await f.service.refreshDue();assert.equal(f.requests(),2);
 f.tick(14*60000);await f.service.refreshDue();assert.equal(f.requests(),2);
 f.tick(60000);f.setBody(second);await f.service.refreshDue();assert.equal(f.requests(),3);
 assert.equal(f.data.profiles.length,1);assert.equal(f.service.summary()[0].error,undefined);
});
test('concurrent refresh, delete during fetch and connecting cannot resurrect or replace profiles',async()=>{
 const f=fixture();await f.service.sync(f.group,true);
 let finish;
 f.setBody(()=>new Promise(resolve=>{finish=resolve;}));
 const pending=f.service.sync(f.group);
 assert.equal(f.service.summary()[0].refreshing,true);
 await assert.rejects(f.service.sync(f.group),{code:'subscriptionBusy'});
 f.lock();finish(second);
 await assert.rejects(pending,{code:'disconnectFirst'});
 assert.equal(f.data.profiles.length,2);
 f.unlock();
 const again=f.service.sync(f.group);removeGroup(f.data,f.group.id);finish(second);
 await assert.rejects(again,{code:'subscriptionMissing'});
 assert.deepEqual(f.data.profiles,[]);
});
test('duplicate sources and profile limits are rejected before mutations',async()=>{
 const f=fixture();await f.service.sync(f.group,true);
 await assert.rejects(f.service.sync(createGroup('copy',source),true),{code:'subscriptionDuplicate'});
 assert.equal(f.requests(),1);
 const full={profiles:Array(500).fill({id:'local'})};
 assert.throws(()=>applyFeed(full,f.group,parseFeed(lines),true),{code:'profileLimit'});
 assert.equal(full.profiles.length,500);
 assert.equal(full.subscriptions,undefined);
});
test('the HTTPS client filters the socket lookup and never follows a redirect',async t=>{
 const https=require('node:https'),dns=require('node:dns');
 const {EventEmitter}=require('node:events');
 let requests=0;
 t.mock.method(dns,'lookup',(_,opts,done)=>done(null,[{family:4,address:'127.0.0.1'},{family:4,address:'1.1.1.1'}]));
 t.mock.method(https,'get',(url,opts,done)=>{
   assert.equal(url,source);assert.equal(opts.agent,false);assert.ok(opts.signal);
   assert.equal(opts.headers.Cookie,undefined);
   opts.lookup('provider.example',{all:true},(error,result)=>{
     assert.ifError(error);
     assert.deepEqual(result,[{family:4,address:'1.1.1.1'}]);
   });
   const statusCode=++requests===1?200:302;
   done(Object.assign(Readable.from([Buffer.from(lines)]),{statusCode,headers:{location:'https://other.example/'}}));
   return new EventEmitter();
 });
 const data={profiles:[]};
 const service=new Subscriptions({read:()=>data,available:()=>true,notify:()=>{},commit:async fn=>fn(data)});
 const group=createGroup('',source);
 await service.sync(group,true);
 assert.equal(data.profiles.length,2);
 await assert.rejects(service.sync(group),{code:'subscriptionFailed'});
 assert.equal(requests,2);assert.equal(data.profiles.length,2);
});
