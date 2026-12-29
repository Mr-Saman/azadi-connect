'use strict';
// Keep custom DNS, peer routes and subscription trust boundaries intact.
const eligible = p => p && !['wireguard','openvpn-client'].includes(p.endpoint.type) && !p.dns?.length;
function candidates(selected, profiles) {
  if (!eligible(selected)) return [];
  return [selected,...profiles.filter(p=>p.id!==selected.id && (p.groupId||'')===(selected.groupId||'') && eligible(p))].slice(0,6);
}
const tag = i => 'azadi-'+i;
function selector(pool) {
  const members=pool.map((p,i)=>({...structuredClone(p.endpoint),tag:tag(i)}));
  return [...members,{type:'selector',tag:'vpn',outbounds:members.map(p=>p.tag),default:tag(0),interrupt_exist_connections:true}];
}
// Prefer two successful samples to a faster, unreliable route. Stable ties keep
// the preferred profile. A failed request never counts as zero milliseconds.
async function rank(pool, probe, skip=-1) {
  const results=await Promise.all(pool.map(async (p,i)=>{
    if (i===skip) return null;
    const samples=[];
    for (let round=0; round<2; round++) {
      try {
        const ms=await probe(tag(i),round);
        if(Number.isFinite(ms)&&ms>=0)samples.push(ms);
      } catch {}
    }
    if(!samples.length)return null;
    return {i, successes:samples.length, delay:Math.round(samples.reduce((a,b)=>a+b)/samples.length)};
  }));
  return results.filter(Boolean).sort((a,b)=>b.successes-a.successes||a.delay-b.delay||a.i-b.i)[0];
}
module.exports={candidates,selector,rank,tag};
