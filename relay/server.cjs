'use strict';
// Bind only to loopback. A TLS proxy must enforce rate and body limits.
const {createServer}=require('node:http');
const {validReport}=require('../app/lib/reports.cjs');
function createRelay({repo,token,request=fetch,now=Date.now}){
 if(typeof repo!=='string'||repo.endsWith('/..')||repo.endsWith('/.')||!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repo)||!token)throw Error('Missing private GitHub repository or issue token');
 const url='https://api.github.com/repos/'+repo;
 const seen=new Map();
 let until=0,count=0;
 const send=(suffix,opts={})=>request(url+suffix,{...opts,headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json','User-Agent':'Azadi-Error-Relay'},redirect:'error',signal:AbortSignal.timeout(8000)});
 return createServer({requestTimeout:10000,headersTimeout:8000},async(req,res)=>{
  const finish=status=>{res.writeHead(status,{'Cache-Control':'no-store'});res.end();};
  if(req.method!=='POST'||req.url!=='/v1/errors')return finish(404);
  if(req.headers['content-type']!=='application/json')return finish(415);
  if(!req.headers['content-length']||Number(req.headers['content-length'])>512)return finish(413);
  let d;
  try{
   let raw='';
   for await(const part of req){raw+=part;if(raw.length>512)return finish(413);}
   d=JSON.parse(raw);
  }catch{return finish(400);}
  if(!validReport(d))return finish(422);
  const title='[Desktop '+d.version+'] '+d.area+' / '+d.code+' / '+d.cause+' / '+d.stage;
  const time=now();
  for(const [key,expiry]of seen)if(expiry<=time)seen.delete(key);
  if(seen.has(title))return finish(204);
  if(time>=until){until=time+3600000;count=0;}
  if(++count>20)return finish(429);
  seen.set(title,time+86400000);
  try{
   const check=await send('');
   if(!check.ok||(await check.json()).private!==true)throw Error('Private destination required');
   const issue=await send('/issues',{method:'POST',body:JSON.stringify({title,body:[
    'Opt-in desktop error report','','Version: '+d.version,'Component: '+d.area,'Code: '+d.code,'Cause category: '+d.cause,'Stage: '+d.stage
   ].join('\n')})});
   if(issue.status!==201)throw Error('Issue creation failed');
   finish(201);
  }catch{seen.delete(title);finish(503);}
 });
}
if(require.main===module)createRelay({repo:process.env.REPORT_REPOSITORY,token:process.env.REPORT_TOKEN}).listen(8787,'127.0.0.1');
module.exports={createRelay};
