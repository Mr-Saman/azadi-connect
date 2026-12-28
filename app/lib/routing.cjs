'use strict';
const fs = require('node:fs/promises');
const {normalizeApp} = require('./config.cjs');
const {AppError} = require('./errors.cjs');

// The engine and the persistent WFP policy must always see the same scope.
// Keep the multi-app selection separate, including across restart and upgrade.
function routing({mode,apps,singleApp,killSwitch,sites=[],iranDirect=false}) {
  if (!['system','apps','single','sites'].includes(mode)) throw new AppError('invalidMode');
  const single=mode==='single';
  return {
    mode:single?'apps':mode, single, killSwitch:!!killSwitch, iranDirect:iranDirect===true, sites:mode==='sites'?sites:[],
    apps:single ? (singleApp ? [normalizeApp(singleApp)] : []) : mode==='apps'?apps:[]
  };
}
async function executable(filename) {
  filename=normalizeApp(filename);
  try {
    if ((await fs.stat(filename)).isFile()) return normalizeApp(await fs.realpath(filename));
  } catch {}
  throw new AppError('invalidApp');
}
async function connectionOptions(data, resolve=executable) {
  const options=routing(data);
  if(options.mode==='sites'&&!options.sites.length)throw new AppError('selectSites');
  if (options.single) {
    if (!options.apps.length) throw new AppError('selectSingle');
    const target=await resolve(options.apps[0]);
    // Do not silently follow a changed link or substitute a namesake.
    if (target.toLowerCase()!==options.apps[0].toLowerCase()) throw new AppError('invalidApp');
    options.apps=[target];
  }
  return options;
}
module.exports={routing,connectionOptions,executable};
