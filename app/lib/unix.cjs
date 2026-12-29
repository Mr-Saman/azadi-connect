'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {promisify}=require('node:util');
const exec=promisify(require('node:child_process').execFile);
const {AppError}=require('./errors.cjs');

function unixPath(value){
 if(typeof value!=='string'||value.length>4096||!value.startsWith('/')||/[\x00-\x1f]/.test(value))throw new AppError('invalidApp');
 return path.posix.normalize(value);
}
async function resolveExecutable(filename,platform,run=exec){
 try{
  let resolved=await fs.realpath(unixPath(filename));
  if(platform==='darwin'&&resolved.endsWith('.app')){
   const mac=path.join(resolved,'Contents/MacOS');
   const {stdout}=await run('/usr/bin/plutil',['-extract','CFBundleExecutable','raw','-o','-',path.join(resolved,'Contents/Info.plist')],{timeout:5000,maxBuffer:8192});
   const name=stdout.trim();
   if(!name||name!==path.basename(name))throw Error();
   resolved=await fs.realpath(path.join(mac,name));
   if(!resolved.startsWith(mac+'/'))throw Error();
  }
  if(!(await fs.stat(resolved)).isFile())throw Error();
  await fs.access(resolved,fs.constants.X_OK);
  return unixPath(resolved);
 }catch{throw new AppError('invalidApp');}
}
function keyring(storage,platform){
 return {
  isEncryptionAvailable(){
   if(!storage.isEncryptionAvailable())return false;
   return platform!=='linux'||['gnome_libsecret','kwallet','kwallet5','kwallet6'].includes(storage.getSelectedStorageBackend?.());
  },
  encryptString:text=>storage.encryptString(text),
  decryptString:bytes=>storage.decryptString(bytes)
 };
}
// osascript receives arguments separately. Only the fixed AppleScript below
// is interpreted. Profile contents never enter argv or the command string.
function authorization(platform,guard,core,config,hash,parent=process.pid){
 const args=[guard,core,config,hash,String(parent)];
 if(platform==='linux')return ['/usr/bin/pkexec',args];
 if(platform!=='darwin')throw new AppError('operationFailed');
 const script=`on run argv
 set commandText to ""
 repeat with part in argv
  set commandText to commandText & " " & quoted form of (contents of part)
 end repeat
 do shell script commandText with administrator privileges
end run`;
 return ['/usr/bin/osascript',['-e',script,...args]];
}
module.exports={unixPath,resolveExecutable,keyring,authorization};
