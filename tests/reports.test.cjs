'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {report,Reports,validReport}=require('../app/lib/reports.cjs');
const {createRelay}=require('../relay/server.cjs');
const error={code:'coreFailed',message:'stage=startup\ncreate adapter: already exists alice https://example.invalid/secret'};
const data=report('connection',error,'1.2.0');
test('reports require opt-in and HTTPS, remove sensitive strings and suppress duplicates',async()=>{
 let count=0;
 const request=async(url,o)=>{count++;assert.equal(o.redirect,'error');assert.deepEqual(JSON.parse(o.body),{version:'1.2.0',stage:'startup',area:'connection',cause:'adapter-conflict',code:'coreFailed'});return {ok:true};};
 const client=new Reports('1.2.0','https://relay.example/v1/errors',request);
 assert.equal(await client.capture('connection',error),false);client.setConsent(true);
 assert.ok(await client.capture('connection',error));assert.equal(await client.capture('connection',error),false);
 client.setConsent(false);assert.equal(await client.capture('connection',error),false);
 for(const url of [null,'http://relay.example/v1/errors','https://a:b@relay.example/v1/errors']){
  const denied=new Reports('1.2.0',url,request);denied.setConsent(true);assert.equal(await denied.capture('connection',error),false);
 }
 assert.equal(count,1);assert.ok(!validReport({...data,code:'raw'}));
});
test('relay rejects extra fields and public repositories and only creates one sanitized private issue',async t=>{
 let privateRepo=false,issues=0;
 const server=createRelay({repo:'test/private',token:'fake',request:async(url,options)=>{
  if(!url.endsWith('/issues'))return Response.json({private:privateRepo});
  assert.equal(options.headers.Authorization,'Bearer fake');assert.doesNotMatch(options.body,/secret|alice/);issues++;return new Response(null,{status:201});
 }});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const post=async body=>(await fetch('http://127.0.0.1:'+server.address().port+'/v1/errors',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).status;
 assert.equal(await post({...data,url:'https://example.invalid'}),422);
 assert.equal(await post(data),503);assert.equal(issues,0);
 privateRepo=true;assert.equal(await post(data),201);assert.equal(await post(data),204);assert.equal(issues,1);
});
