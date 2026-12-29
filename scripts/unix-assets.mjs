import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync as run} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);
const pins={
 'darwin-amd64':'6d002b74d03b478547349cc10af89e007868596e5aa931816d45da9f544715a9',
 'darwin-arm64':'0360ce634a04c26a6b4fd957517987bb4f6c8950f63435ce3c5af2fcae5860c5',
 'linux-amd64':'e2bdf179c15a3652955dc44867e33ca0965c9c9b91b34267dcc5a5d639a5feee'
};
const version='1.14.3',platform=process.platform,arch=process.arch==='x64'?'amd64':process.arch;
const target=platform+'-'+arch;
if(!pins[target])throw Error('Unsupported build machine '+target);
const name='sing-box-'+version+'-'+target,archive=name+'.tar.gz',file=path.resolve('.cache',archive);
const sha=async f=>createHash('sha256').update(await fs.readFile(f)).digest('hex');
await fs.mkdir('.cache',{recursive:true});
if(await sha(file).catch(()=>null)!==pins[target]){
 run('curl',['--fail','--silent','--show-error','--location','--retry','3','--proto','=https','--output',file,'https://github.com/SagerNet/sing-box/releases/download/v'+version+'/'+archive],{stdio:'inherit'});
}
if(await sha(file)!==pins[target])throw Error('Unexpected upstream archive hash');
const dir='resources/unix',core=dir+'/sing-box',guard=dir+'/azadi-guardian';
await fs.mkdir(dir,{recursive:true});
run('tar',['-xzf',file,'-C',dir,'--strip-components=1',name+'/sing-box',name+'/LICENSE']);
await fs.chmod(core,0o755);
const sign=f=>{if(platform==='darwin')run('/usr/bin/codesign',['--force','--sign','-',f],{stdio:'inherit'});};
sign(core);
const sha256=await sha(core);
run('cc',['-O2','-Wall','-Wextra','-Werror','-DCORE_SHA256="'+sha256+'"','native/unix-guardian.c','-o',guard,...(platform==='linux'?['-lcrypto']:[])],{stdio:'inherit'});
sign(guard);
await fs.writeFile(dir+'/integrity.json',JSON.stringify({version,sha256,guardianSha256:await sha(guard),target}));
console.log('Verified',target,run(core,['version'],{encoding:'utf8'}).split('\n')[0]);
