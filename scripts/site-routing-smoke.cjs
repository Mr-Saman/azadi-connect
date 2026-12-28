'use strict';
// Exercise the production matcher against synthetic destinations. Both exits
// terminate on loopback. Nothing is sent to the services or Iran networks.
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const http=require('node:http');
const net=require('node:net');
const tls=require('node:tls');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {setTimeout:pause}=require('node:timers/promises');
const {buildConfig}=require('../app/lib/config.cjs');
const {freePort}=require('../app/lib/engine.cjs');
const host='127.0.0.1';
const executable=process.env.AZADI_TEST_CORE||path.join(__dirname,'../resources/core',process.platform==='win32'?'sing-box.exe':'sing-box');
const exits=[],received=[];
async function proxy(tag){
 const server=http.createServer();
 exits.push(server);
 server.on('connect',(_req,socket)=>{
  received.push(tag);
  socket.on('error',()=>{});
  socket.end('HTTP/1.1 200 OK\r\n\r\n');
 });
 server.listen(0,host);
 await once(server,'listening');
 return {type:'http',tag,server:host,server_port:server.address().port};
}
async function check(port,name,expected,https=false){
 const socket=https?tls.connect({host,port,servername:name}):net.connect(port,host);
 socket.on('error',()=>{}); // The synthetic proxy never completes TLS.
 if(!https)socket.write('GET / HTTP/1.1\r\nHost: '+name+'\r\nConnection: close\r\n\r\n');
 try{
  for(let n=0;n<100&&!received.length;n++)await pause(30);
  assert.equal(received.shift(),expected,name);
  console.log('PASS',https?'TLS':'HTTP',name,expected);
 }finally{socket.destroy();}
}
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'azadi-services-'));
 let child,closed,logs='';
 try{
  const vpn=await proxy('vpn'),direct=await proxy('direct');
  const config=buildConfig({endpoint:vpn},{mode:'sites',iranDirect:true,sites:['openai','radiojavan','telegram']},{port:1,secret:'synthetic'});
  delete config.experimental;
  config.route.auto_detect_interface=false;
  config.log.level='debug';
  config.outbounds=[direct,vpn];
  config.inbounds=[];
  for(const ip of ['192.0.2.1','2.144.0.1','149.154.167.51']){
   let port;
   do{port=await freePort();}while(config.inbounds.some(i=>i.listen_port===port));
   config.inbounds.push({type:'direct',tag:'in-'+ip,listen:host,listen_port:port,network:'tcp',override_address:ip,override_port:443});
  }
  const [outside,iran,telegram]=config.inbounds.map(i=>i.listen_port);
  const filename=path.join(dir,'config.json');
  await fs.writeFile(filename,JSON.stringify(config));
  child=spawn(executable,['run','-c',filename],{windowsHide:true,stdio:['ignore','pipe','pipe']});
  closed=once(child,'close');
  for(const stream of [child.stdout,child.stderr])stream.on('data',b=>{logs=(logs+b).slice(-12000);});
  for(let n=0;n<100&&!logs.includes('sing-box started')&&child.exitCode===null;n++)await pause(50);
  assert.match(logs,/sing-box started/);
  await check(outside,'api.openai.com','vpn',true);
  await check(outside,'chatgpt.com','vpn');
  await check(outside,'www.radiojavan.com','vpn');
  await check(outside,'music.youtube.com','direct',true);
  await check(outside,'notopenai.com','direct');
  await check(outside,'chatgpt.com.example.org','direct');
  await check(iran,'api.openai.com','direct',true);
  await check(telegram,'unlisted.invalid','vpn');
 }catch(e){console.error(logs);throw e;}
 finally{
  if(child){child.kill();await closed;}
  for(const s of exits)s.close();
  await fs.rm(dir,{recursive:true,force:true});
 }
})().catch(err=>{console.error(err);process.exitCode=1;});
