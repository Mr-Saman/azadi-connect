'use strict';
const fs = require('node:fs/promises');
const {unixPath,resolveExecutable}=require('./unix.cjs');
const {normalizeApp} = require('./config.cjs');
const {AppError} = require('./errors.cjs');

// The engine and the persistent WFP policy must always see the same scope.
// Keep the multi-app selection separate, including across restart and upgrade.
function routing({mode,apps,singleApp,killSwitch,sites=[],iranDirect=false},platform='win32') {
  if (!['system','apps','single','sites'].includes(mode)) throw new AppError('invalidMode');
  const single=mode==='single', normalize=platform==='win32'?normalizeApp:unixPath;
  return {
    mode:single?'apps':mode, single, killSwitch:!!killSwitch, iranDirect:iranDirect===true, sites:mode==='sites'?sites:[],
    apps:single ? (singleApp ? [normalize(singleApp)] : []) : mode==='apps'?apps:[]
  };
}
async function executable(filename,platform='win32') {
  if(platform!=='win32')return resolveExecutable(filename,platform);
  filename=normalizeApp(filename);
  try {
    if ((await fs.stat(filename)).isFile()) return normalizeApp(await fs.realpath(filename));
  } catch {}
  throw new AppError('invalidApp');
}
async function connectionOptions(data,resolve=executable,platform='win32') {
  const options=routing(data,platform);
  if(platform!=='win32'){
    if(options.killSwitch)throw new AppError('invalidMode');
    options.platform=platform;
    if(options.mode==='apps'&&!options.apps.length)throw new AppError(options.single?'selectSingle':'selectApps');
    for(const file of options.apps)if(await resolve(file,platform)!==file)throw new AppError('invalidApp');
  }
  if(options.mode==='sites'&&!options.sites.length)throw new AppError('selectSites');
  if (options.single&&platform==='win32') {
    if (!options.apps.length) throw new AppError('selectSingle');
    const target=await resolve(options.apps[0]);
    // Do not silently follow a changed link or substitute a namesake.
    if (target.toLowerCase()!==options.apps[0].toLowerCase()) throw new AppError('invalidApp');
    options.apps=[target];
  }
  return options;
}
module.exports={routing,connectionOptions,executable};
