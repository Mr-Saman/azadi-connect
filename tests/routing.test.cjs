'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {routing,connectionOptions}=require('../app/lib/routing.cjs');
const {buildConfig}=require('../app/lib/config.cjs');
const {encodePolicy}=require('../app/lib/network-lock.cjs');
const {validatePreferences}=require('../app/lib/preferences.cjs');
const path=String.raw`C:\Program Files (x86)\برنامه [1]+\App.exe`;
const data={mode:'single',singleApp:path,apps:['C:\\Other\\App.exe'],killSwitch:true};
const config=options=>buildConfig({endpoint:{type:'socks',server:'example.invalid',server_port:1080}},options,{port:9191,secret:'synthetic'});
test('one app gets one escaped case-insensitive path in the tunnel and one WFP policy entry',async()=>{
  validatePreferences({mode:'single'});
  const options=await connectionOptions(data,async p=>p);
  const {route,inbounds}=config(options);
  assert.equal(route.final,'direct');
  assert.equal(inbounds[0].dns_mode,'disabled');
  const [rule]=route.rules;
  assert.equal(rule.outbound,'vpn');
  assert.equal(rule.process_path_regex.length,1);
  assert.ok(rule.process_path_regex[0].startsWith('(?i)'));
  const match=new RegExp(rule.process_path_regex[0].slice(4),'i');
  assert.ok(match.test(path.toUpperCase()));
  for(const other of [...data.apps,path+'2',path.replace('.exe','Xexe'),'prefix'+path])assert.ok(!match.test(other));
  const policy=encodePolicy(options.mode,options.apps);
  assert.equal(policy.readUInt32LE(12),1);
  assert.equal(policy.subarray(20).toString('utf16le'),path);
  assert.deepEqual(routing(data),options);
  assert.deepEqual(routing({...data,mode:'apps'}).apps,data.apps);
});
test('missing or redirected single app never falls back to saved list or system',async()=>{
  await assert.rejects(connectionOptions({...data,singleApp:null}),{code:'selectSingle'});
  await assert.rejects(connectionOptions(data,async()=>data.apps[0]),{code:'invalidApp'});
  assert.throws(()=>config({...routing(data),apps:[path,...data.apps]}),{code:'selectSingle'});
  assert.throws(()=>routing({...data,mode:'wrong'}),{code:'invalidMode'});
});

test('site routes and resolver use only the selected dedicated suffixes',async()=>{
 const options=await connectionOptions({...data,mode:'sites',sites:['openai','radiojavan']});
 assert.deepEqual(options.apps,[]);
 const {route,dns,inbounds}=config(options);
 assert.equal(route.final,'direct');
 assert.equal(inbounds[0].strict_route,true);
 assert.equal(dns.final,'bootstrap');
 assert.equal(dns.rules[0].server,'secure-dns');
 assert.equal(dns.servers[1].detour,'vpn');
 const [hijack,sniff,service]=route.rules;
 assert.equal(hijack.action,'hijack-dns');
 assert.deepEqual(sniff.sniffer,['http','tls','quic']);
 assert.equal(service.outbound,'vpn');
 assert.deepEqual(service.domain_suffix,dns.rules[0].domain_suffix);
 for(const d of ['openai.com','chatgpt.com','radiojavan.com'])assert.ok(service.domain_suffix.includes(d));
 for(const d of ['google.com','youtube.com','claude.ai','telegram.org','spotify.com','rj.com'])assert.ok(!service.domain_suffix.includes(d));
 for(const [id,d] of Object.entries({gemini:'gemini.google.com',claude:'claude.ai',spotify:'scdn.co',youtube:'googlevideo.com',telegram:'telegram.org'})){
  const c=config({...options,sites:[id]});
  assert.ok(c.dns.rules[0].domain_suffix.includes(d));
  assert.equal(!!c.route.rules.find(r=>r.ip_cidr?.includes('149.154.160.0/20')),id==='telegram');
 }
});
test('invalid preferences cannot inject routes or enable an empty site scope',async()=>{
 for(const sites of [['__proto__'],['constructor'],['openai','openai'],'telegram',null,[1],['*']]){
  assert.throws(()=>validatePreferences({sites}),{code:'selectSites'});
  assert.throws(()=>config({mode:'sites',sites}),{code:'selectSites'});
 }
 validatePreferences({mode:'sites',sites:[],iranDirect:false});
 assert.throws(()=>validatePreferences({iranDirect:1}));
 await assert.rejects(connectionOptions({mode:'sites'}),{code:'selectSites'});
 assert.throws(()=>config({mode:'sites',sites:[]}),{code:'selectSites'});
});
test('only explicit Iran opt-in inserts dual-stack direct rules before VPN selection',()=>{
 const snapshot=require('../app/data/iran.json');
 assert.ok(snapshot.ipv4.length>1000&&snapshot.ipv6.length>300);
 for(const mode of ['system','single','apps','sites']){
  const options=routing({...data,mode,sites:['openai']});
  assert.ok(!config(options).route.rules.some(r=>r.outbound==='direct'));
  const {route}=config({...options,iranDirect:true});
  const first=route.rules.find(r=>r.outbound);
  assert.equal(first.outbound,'direct');
  assert.deepEqual(first.ip_cidr,[...snapshot.ipv4,...snapshot.ipv6]);
  assert.equal(route.final,mode==='system'?'vpn':'direct');
 }
});
