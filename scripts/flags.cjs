'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
async function flags(){
 const src=path.resolve(__dirname,'../node_modules/flag-icons/flags/4x3');
 const dst=path.resolve(__dirname,'../ui/assets/flags');
 await fs.mkdir(dst,{recursive:true});
 for(const name of await fs.readdir(src)){
  if(/^[a-z]{2}\.svg$/.test(name))await fs.copyFile(path.join(src,name),path.join(dst,name));
 }
}
if(require.main===module)flags().catch(error=>{console.error(error);process.exitCode=1;});
module.exports=flags;
