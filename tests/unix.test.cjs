'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {authorization,keyring,resolveExecutable}=require('../app/lib/unix.cjs');
const {buildConfig}=require('../app/lib/config.cjs');
const {connectionOptions,executable}=require('../app/lib/routing.cjs');
const {Usage}=require('../app/lib/usage.cjs');
test('Linux rejects basic_text storage and accepts secure backends',()=>{
 const secure={isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=> 'basic_text'};
 const ring=keyring(secure,'linux');
 assert.equal(ring.isEncryptionAvailable(),false);
 for(const backend of ['gnome_libsecret','kwallet6']){
  secure.getSelectedStorageBackend=()=>backend;
  assert.ok(ring.isEncryptionAvailable());
 }
 secure.isEncryptionAvailable=()=>false;
 assert.equal(ring.isEncryptionAvailable(),false);
});
test('authorization passes paths as arguments and never embeds them in scripts',()=>{
 const values=["/Applications/Azadi's App","/test core",'/tmp/user file','abc',123];
 const [file,args]=authorization('darwin',...values);
 assert.equal(file,'/usr/bin/osascript');assert.match(args[1],/quoted form/);
 assert.ok(!args[1].includes(values[0]));assert.deepEqual(args.slice(2),values.map(String));
 assert.deepEqual(authorization('linux',...values),['/usr/bin/pkexec',values.map(String)]);
});
test('macOS and Linux select native executables and preserve exact case', {skip:process.platform==='win32'},async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'azadi-app-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const app=path.join(dir,'Demo App.app'),bin=path.join(app,'Contents/MacOS/Demo');
 await fs.mkdir(path.dirname(bin),{recursive:true});await fs.writeFile(bin,'test',{mode:0o700});
 const real=await fs.realpath(bin);
 assert.equal(await resolveExecutable(app,'darwin',async()=>({stdout:'Demo'})),real);
 await assert.rejects(resolveExecutable(app,'darwin',async()=>({stdout:'../../other'})));
 for(const platform of ['darwin','linux']){
  const opts=await connectionOptions({mode:'single',singleApp:real},executable,platform);
  const c=buildConfig({endpoint:{type:'socks'}},opts,{port:2,secret:'test'});
  assert.deepEqual(c.route.rules[0].process_path,[real]);assert.equal(c.route.final,'direct');
  assert.equal(c.inbounds[0].interface_name,platform==='linux'?'azadi0':undefined);
  await assert.rejects(connectionOptions({mode:'system',killSwitch:true},executable,platform));
 }
});
test('Unix counters persist executable basenames and strip home folders and users',async()=>{
 let saved;
 const vault={read:async()=>saved,write:async data=>{saved=data;}};
 const u=new Usage(vault);
 u.sample({download:50,upload:10},[{id:'1',metadata:{processPath:'/home/alice/bin/Browser (alice)'},download:50,upload:10}]);
 await u.flush();assert.doesNotMatch(JSON.stringify(saved),/alice|home/);
 const n=new Usage(vault);await n.load();assert.deepEqual(n.report('day').rows,[{name:'Browser',download:50,upload:10}]);
});
