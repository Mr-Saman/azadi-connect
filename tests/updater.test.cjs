const {test}=require('node:test'),assert=require('node:assert/strict');
const {Updater,newer,releaseInfo,checksum}=require('../app/lib/updater.cjs');
const crypto=require('node:crypto'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const bytes=Buffer.from('synthetic installer'),hash=crypto.createHash('sha256').update(bytes).digest('hex');
function release(){const v='0.5.0';return{tag_name:'v'+v,assets:[{name:'Azadi-Connect-'+v+'-Windows-x64-Setup.exe',size:bytes.length},{name:'SHA256SUMS.txt',size:150}].map(a=>({...a,browser_download_url:'https://github.com/Mr-Saman/azadi-connect/releases/download/v'+v+'/'+a.name}))};}
test('release selection rejects external assets and compares versions numerically',()=>{
 assert.ok(newer('0.10.0','0.9.0'));assert.equal(newer('0.4.1','0.4.1'),false);
 const r=release();assert.equal(releaseInfo(r,'0.4.1').version,'0.5.0');
 r.assets[0].browser_download_url='https://example.com/setup.exe';assert.throws(()=>releaseInfo(r,'0.4.1'));
 assert.throws(()=>checksum(hash+'  a.exe\n'+hash+'  a.exe','a.exe'));
});
test('download verifies exact bytes and rechecks before execution',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'azadi-update-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const r=release();const updater=new Updater('0.4.1',dir,async url=>new Response(url.endsWith('/latest')?JSON.stringify(r):url.endsWith('.txt')?hash+'  '+r.assets[0].name:bytes));
 await updater.run('check');await updater.run('download');const file=await updater.verifiedFile();assert.deepEqual(await fs.readFile(file),bytes);
 await fs.writeFile(file,'tampered');await assert.rejects(updater.verifiedFile(),{code:'updateIntegrity'});
});
test('checksum mismatch removes partial installer and never marks update ready',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'azadi-update-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const r=release();const updater=new Updater('0.4.1',dir,async url=>new Response(url.endsWith('/latest')?JSON.stringify(r):url.endsWith('.txt')?'0'.repeat(64)+'  '+r.assets[0].name:bytes));
 await updater.run('check');await assert.rejects(updater.run('download'),{code:'updateIntegrity'});assert.deepEqual(await fs.readdir(dir),[]);
});
test('a verified release policy gates new connections offline and expires on upgrade',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'azadi-policy-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const r=release();r.body='<!-- azadi-min-version: 0.4.3 -->';
 const u=new Updater('0.4.1',dir,async()=>Response.json(r));
 const checking=u.run('check');
 assert.throws(()=>u.assertConnectable(),{code:'updateBusy'});await checking;
 assert.throws(()=>u.assertConnectable(),{code:'updateRequired'});
 const v=new Updater('0.4.2',dir,async()=>{throw Error('offline');});
 await v.loadPolicy();await assert.rejects(v.run('check'));assert.throws(()=>v.assertConnectable(),{code:'updateRequired'});
 const ok=new Updater('0.4.3',dir,async()=>Response.json(r));await ok.loadPolicy();await ok.run('check');ok.assertConnectable();
 assert.equal(ok.state.status,'available');
});
test('policy rejects invalid and duplicate markers, and never requires a missing asset',async()=>{
 const {minimumVersion}=require('../app/lib/updater.cjs');
 const marker='<!-- azadi-min-version: 0.5.0 -->';
 assert.throws(()=>minimumVersion(marker,'0.4.9'));assert.throws(()=>minimumVersion(marker+marker,'0.5.0'));
 assert.equal(minimumVersion('optional','0.5.0'),null);
 const u=new Updater('0.4.1','unused',async()=>Response.json({...release(),body:marker,assets:[]}));
 await assert.rejects(u.run('check'));u.assertConnectable();
});
test('installer is detached without inherited handles and failure to spawn is visible',async()=>{
 const {launchInstaller}=require('../app/lib/updater.cjs');
 const {EventEmitter}=require('node:events');
 let detached=false;
 const file=path.resolve('example folder','installer.exe');
 await launchInstaller(file,(exe,args,options)=>{
  assert.equal(exe,file);assert.deepEqual(args,[]);assert.deepEqual(options,{cwd:path.dirname(file),shell:false,stdio:'ignore',detached:true});
  const child=new EventEmitter();child.unref=()=>{detached=true;};setImmediate(()=>child.emit('spawn'));return child;
 });
 assert.ok(detached);
 await assert.rejects(launchInstaller(file,()=>{throw Error('denied');}),{code:'installerLaunch'});
});
test('transfer metrics reflect the downloaded bytes before verification',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'azadi-metrics-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const r=release(), snapshots=[];
 const updater=new Updater('0.4.1',dir,async url=>{
  if(url.endsWith('/latest'))return new Response(JSON.stringify(r));
  if(url.endsWith('.txt'))return new Response(hash+'  '+r.assets[0].name);
  return {ok:true,body:(async function*(){
   await new Promise(resolve=>setTimeout(resolve,270));
   yield bytes.subarray(0,5);
   yield bytes.subarray(5);
  })()};
 },()=>snapshots.push({...updater.state}));
 await updater.run('check');
 await updater.run('download');
 const first=snapshots.find(s=>s.received===5);
 assert.equal(first.total,bytes.length);
 assert.ok(first.rate>0);
 assert.equal(first.eta,Math.ceil((bytes.length-5)/first.rate));
 assert.equal(snapshots.at(-1).status,'ready');
});
