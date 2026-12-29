'use strict';
const {AppError}=require('./errors.cjs');
const {validateSites}=require('./sites.cjs');
function validatePreferences(changes){
 if(!changes||typeof changes!=='object'||Array.isArray(changes))throw new AppError('operationFailed');
 for(const [key,allowed]of Object.entries({mode:['apps','system','single','sites'],language:['fa','en'],theme:['dark','light']})){
  if(changes[key]!==undefined&&!allowed.includes(changes[key]))throw new AppError(key==='mode'?'invalidMode':'operationFailed');
 }
 for(const key of ['smart','failover'])if(changes[key]!==undefined&&typeof changes[key]!=='boolean')throw new AppError('operationFailed');
 if(changes.sites!==undefined)validateSites(changes.sites);
 if(changes.iranDirect!==undefined&&typeof changes.iranDirect!=='boolean')throw new AppError('operationFailed');
 if(changes.killSwitch!==undefined&&typeof changes.killSwitch!=='boolean')throw new AppError('operationFailed');
}
module.exports={validatePreferences};
