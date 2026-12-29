'use strict';
// Two local HTTP exits emulate a slowdown and a lost route. No external traffic.
const http=require('node:http'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {setTimeout:pause}=require('node:timers/promises');
const {buildConfig}=require('../app/lib/config.cjs');
const {Engine,freePort}=require('../app/lib/engine.cjs');
async function run(){
 const servers=[],pool=[];
 const fs=require('node:fs'),path=require('node:path');
 const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'azadi-test-'));
 const cert=path.join(tmp,'tls.crt'),key=path.join(tmp,'tls.key');
 require('node:child_process').execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=local.invalid','-addext','subjectAltName=DNS:local.invalid','-keyout',key,'-out',cert],{stdio:'ignore'});
 let child;
 try{
  for(const ms of [125,15]){
   const target=require('node:https').createServer({cert:fs.readFileSync(cert),key:fs.readFileSync(key)},(req,res)=>setTimeout(()=>{res.writeHead(204);res.end()},ms));
   const server=http.createServer();
   server.on('connect',(req,socket)=>{
    assert.equal(req.url,'local.invalid:443');
    socket.on('error',()=>{});
    socket.write('HTTP/1.1 200 Connection established\r\n\r\n');
    target.emit('connection',socket);
   });
   servers.push(server);server.listen(0,'127.0.0.1');await once(server,'listening');
   pool.push({id:String(ms),endpoint:{type:'http',server:'127.0.0.1',server_port:server.address().port}});
  }
  const engine=new Engine('','',{healthTargets:[{url:'https://local.invalid/test'}]});
  engine.controller={port:await freePort(),secret:require('node:crypto').randomUUID()};
  const cfg=buildConfig(pool[0],{mode:'system',pool},engine.controller);
  cfg.inbounds=[];cfg.route.rules=[];cfg.route.auto_detect_interface=false;
  child=engine.child=spawn(process.env.AZADI_TEST_CORE||'resources/unix/sing-box',['run','-c','stdin'],{env:{...process.env,SSL_CERT_FILE:cert},stdio:['pipe','ignore','inherit']});
  child.stdin.end(JSON.stringify(cfg));
  for(let n=0;n<40;n++){try{await engine.api('/version',400);break;}catch{await pause(100);}}

  const session={child,pool,index:0,failures:0};
  assert.ok(await engine.choose(session,false));
  assert.equal((await engine.api('/proxies/vpn')).now,'azadi-1');
  engine.update({status:'connected'});
  servers[1].close();servers[1].closeAllConnections();
  await engine.monitor(session);assert.equal(session.index,1);
  await engine.monitor(session);assert.equal(session.index,0);
  assert.equal((await engine.api('/proxies/vpn')).now,'azadi-0');
  assert.equal(engine.state.switches,1);
  console.log('Selected faster route and recovered through the same selector');
 }finally{child?.kill();fs.rmSync(tmp,{recursive:true});for(const s of servers){s.close();s.closeAllConnections();}}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
