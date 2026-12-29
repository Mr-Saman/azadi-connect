'use strict';
const http=require('node:http');
const https=require('node:https');
const tls=require('node:tls');
const {isIP}=require('node:net');
const {once}=require('node:events');

function parseTrace(text){
 const ip=/^ip=([a-fA-F0-9:.]+)$/m.exec(text)?.[1];
 const country=/^loc=([A-Z]{2})$/m.exec(text)?.[1];
 if(!isIP(ip)||!country||['XX','ZZ'].includes(country))throw Error('Invalid exit response');
 return {ip,country};
}
// CONNECT through the authenticated loopback listener even in split mode.
// Never query a public address service through the OS default route.
async function lookupExit({port,password},cancel){
 const signal=AbortSignal.any([cancel,AbortSignal.timeout(7000)]);
 const auth=Buffer.from('azadi:'+password).toString('base64');
 const tunnel=http.request({host:'127.0.0.1',port,method:'CONNECT',path:'1.1.1.1:443',
  headers:{Host:'1.1.1.1:443','Proxy-Authorization':'Basic '+auth},agent:false,signal});
 const ready=once(tunnel,'connect',{signal});
 tunnel.end();
 const [reply,socket,head]=await ready;
 const agent=new https.Agent();
 try{
  if(reply.statusCode!==200||head.length)throw Error('Tunnel rejected');
  agent.createConnection=()=>tls.connect({socket,host:'1.1.1.1',rejectUnauthorized:true,signal});
  const get=https.request('https://1.1.1.1/cdn-cgi/trace',{agent,signal});
  const result=once(get,'response',{signal});
  get.end();
  const [response]=await result;
  if(response.statusCode!==200)throw Error('Trace unavailable');
  let body='';
  for await(const part of response){body+=part;if(body.length>4096)throw Error('Oversized trace');}
  return parseTrace(body);
 }finally{agent.destroy();socket.destroy();}
}
module.exports={lookupExit,parseTrace};
