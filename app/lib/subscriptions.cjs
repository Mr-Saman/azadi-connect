'use strict';
const {randomUUID}=require('node:crypto');
const https=require('node:https');
const dns=require('node:dns');
const {isIP,BlockList}=require('node:net');
const {AppError}=require('./errors.cjs');
const {link,MAX_IMPORT}=require('./importers.cjs');

const REFRESH_MS=6*60*60*1000;
const blocked=new BlockList();
for(const [address,bits] of [
  ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],
  ['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],
  ['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],
  ['224.0.0.0',3]
])blocked.addSubnet(address,bits);
function publicAddress(address){
  if(isIP(address)===4)return !blocked.check(address);
  return isIP(address)===6 && /^[23][0-9a-f]{3}:/i.test(address) && !/^(?:2001:(?:0{1,4}|0?db8)|2002):/i.test(address);
}
function subscriptionURL(value){
  try{
    if(typeof value==='string' && value.length<=4096 && /^https:\/\//i.test(value.trim())){
      const url=new URL(value.trim()),host=url.hostname.replace(/^\[|\]$/g,'');
      if(!url.username && !url.password && (isIP(host)?publicAddress(host):
        host.includes('.')&&!/(^|\.)(localhost|local|internal)\.?$/i.test(host))){
        url.hash='';
        return url.href;
      }
    }
  }catch{}
  throw new AppError('subscriptionURL');
}
// Filter the actual addresses passed to the socket, without a second DNS lookup.
function publicLookup(host,options,callback){
  dns.lookup(host,{all:true,family:options.family||0},(error,addresses)=>{
    const allowed=addresses?.filter(a=>publicAddress(a.address));
    if(error||!allowed?.length)return callback(new AppError('subscriptionFailed'));
    if(options.all)return callback(null,allowed);
    callback(null,allowed[0].address,allowed[0].family);
  });
}
async function readFeed(response){
  if(response.statusCode!==200 || Number(response.headers['content-length'])>MAX_IMPORT){
    response.destroy();
    throw new AppError('subscriptionFailed');
  }
  const chunks=[];
  let size=0;
  for await(const chunk of response){
    size+=chunk.length;
    if(size>MAX_IMPORT)throw new AppError('subscriptionFailed');
    chunks.push(chunk);
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
}
function download(url){
  return new Promise((resolve,reject)=>{
    const fail=()=>reject(new AppError('subscriptionFailed'));
    // No browser cookies, automatic redirects or credentials in diagnostics.
    https.get(subscriptionURL(url),{
      agent:false,lookup:publicLookup,signal:AbortSignal.timeout(15000),
      headers:{'User-Agent':'Azadi-Connect','Accept':'text/plain, */*','Accept-Encoding':'identity'}
    },response=>readFeed(response).then(resolve,fail)).on('error',fail);
  });
}
function parseFeed(raw){
  const invalid=()=>{throw new AppError('subscriptionInvalid');};
  if(typeof raw!=='string'||Buffer.byteLength(raw)>MAX_IMPORT)invalid();
  raw=raw.trim();
  if(!raw.includes('://')){
    const encoded=raw.replace(/\s/g,'');
    if(!/^[a-zA-Z0-9+/_-]+={0,2}$/.test(encoded)||encoded.length%4===1)invalid();
    try{raw=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(encoded,'base64'));}
    catch{invalid();}
  }
  const lines=raw.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#'));
  if(!lines.length||lines.length>500 || /^\s*[<{\[]/.test(raw))invalid();
  const profiles=[],seen=new Set();
  let skipped=0;
  for(const entry of lines){
    try{
      if(entry.length>32768||!/^\w+:\/\//.test(entry))invalid();
      // A subscription URL or a web page is not an HTTP proxy.
      if(/^https?:\/\//i.test(entry)&&new URL(entry).pathname!=='/')invalid();
      const p=link(entry);
      const key=JSON.stringify(p.endpoint);
      if(!seen.has(key)){seen.add(key);profiles.push(p);}
    }catch{skipped++;}
  }
  if(!profiles.length)invalid();
  return {profiles,skipped};
}
function createGroup(name,value){
  const url=subscriptionURL(value);
  if(typeof name!=='string'||name.length>80||/[\x00-\x1f]/.test(name))throw new AppError('subscriptionInvalid');
  return {id:randomUUID(),name:name.trim()||new URL(url).hostname,url};
}
function applyFeed(data,group,feed,create=false,now=Date.now()){
  const groups=data.subscriptions||[];
  const previous=groups.find(g=>g.id===group.id);
  if(!create && (!previous||previous.url!==group.url))throw new AppError('subscriptionMissing');
  if(create&&groups.some(g=>g.url===group.url))throw new AppError('subscriptionDuplicate');
  const other=data.profiles.filter(p=>p.groupId!==group.id);
  if(other.length+feed.profiles.length>500)throw new AppError('profileLimit');
  const old=data.profiles.filter(p=>p.groupId===group.id);
  // Match exact endpoints first, then unique unchanged server labels if keys rotated.
  const existing=new Map(old.map(p=>[JSON.stringify(p.endpoint),p]));
  const identity=p=>JSON.stringify([p.protocol,p.endpoint.server,p.endpoint.server_port,p.name]);
  function uniqueByServer(profiles){
    const unique=new Map();
    for(const p of profiles){
      const key=identity(p);
      unique.set(key,unique.has(key)?null:p);
    }
    return unique;
  }
  const oldNames=uniqueByServer(old),newNames=uniqueByServer(feed.profiles);
  const matches=feed.profiles.map(p=>existing.get(JSON.stringify(p.endpoint)));
  const assigned=new Set(matches);
  const next=feed.profiles.map((p,i)=>{
    const key=identity(p),candidate=oldNames.get(key);
    const match=matches[i]||(!assigned.has(candidate)&&newNames.get(key)?candidate:null);
    return {...p,id:match?.id||p.id,groupId:group.id};
  });
  const updated={id:group.id,name:group.name,url:group.url,updatedAt:now,skipped:feed.skipped};
  data.subscriptions=create?[...groups,updated]:groups.map(g=>g.id===group.id?updated:g);
  data.profiles=[...other,...next];
  if(create&&!data.selectedId)data.selectedId=next[0].id;
  if(!data.profiles.some(p=>p.id===data.selectedId))data.selectedId=null;
}
function removeGroup(data,id){
  if(!data.subscriptions?.some(g=>g.id===id))throw new AppError('subscriptionMissing');
  data.subscriptions=data.subscriptions.filter(g=>g.id!==id);
  data.profiles=data.profiles.filter(p=>p.groupId!==id);
  if(!data.profiles.some(p=>p.id===data.selectedId))data.selectedId=null;
}
function groupSummary({id,name,updatedAt,skipped}){
  return {id,name,updatedAt,skipped};
}
class Subscriptions {
  constructor({read,commit,available,notify,fetch=download,clock=Date.now,onError=()=>{}}){
    Object.assign(this,{read,commit,available,notify,fetch,clock,onError});
    this.pending=new Set();
    this.failures=new Map();
  }
  summary(){
    return (this.read().subscriptions||[]).map(g=>({...groupSummary(g),
      refreshing:this.pending.has(g.id),error:this.failures.get(g.id)?.code}));
  }
  async sync(group,create=false){
    if(!group)throw new AppError('subscriptionMissing');
    if(!this.available())throw new AppError('disconnectFirst');
    if(this.pending.has(group.id))throw new AppError('subscriptionBusy');
    if(create&&this.read().subscriptions?.some(g=>g.url===group.url))throw new AppError('subscriptionDuplicate');
    this.pending.add(group.id);
    this.notify();
    try{
      const body=await this.fetch(group.url);
      if(!this.available())throw new AppError('disconnectFirst');
      const feed=parseFeed(body);
      await this.commit(data=>applyFeed(data,group,feed,create,this.clock()));
      this.failures.delete(group.id);
    }catch(e){
      const code=e instanceof AppError?e.code:'subscriptionFailed';
      if(!create && code!=='disconnectFirst' && code!=='subscriptionMissing'){
        this.failures.set(group.id,{code,time:this.clock()});
      }
      throw new AppError(code);
    }finally{
      this.pending.delete(group.id);
      this.notify();
    }
  }
  async refreshDue(){
    if(this.checking)return;
    this.checking=true;
    try{
      for(const group of this.read().subscriptions||[]){
        if(!this.available())break;
        const now=this.clock(),failed=this.failures.get(group.id);
        if(now-group.updatedAt<REFRESH_MS || (failed&&now-failed.time<15*60000))continue;
        if(!this.read().subscriptions.some(g=>g.id===group.id&&g.updatedAt===group.updatedAt))continue;
        await this.sync(group).catch(this.onError);
      }
    }finally{this.checking=false;}
  }
}
module.exports={Subscriptions,createGroup,removeGroup,applyFeed,parseFeed,readFeed,subscriptionURL,publicAddress,REFRESH_MS};
