'use strict';
// Local calendar dates avoid UTC rollover and fixed-length DST assumptions.
const {win32}=require('node:path');
const {AppError}=require('./errors.cjs');
function application(value){
  if(typeof value!=='string')return null;
  if(value.startsWith('/')){
    const name=value.replace(/ \([^/()]*\)$/,'').split('/').pop();
    return name&&!['.','..','__proto__','constructor','prototype'].includes(name)&&name.length<=255&&!/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name)?name:null;
  }
  // sing-box may suffix processPath with " (DOMAIN\username)".
  const exe=value.match(/^(.+?\.exe)(?: \([^)]*\))?$/i)?.[1];
  if(!exe)return null;
  const name=win32.basename(exe).toLowerCase();
  return name.length<=255&&!/[\x00-\x1f<>:"|?*\u202a-\u202e\u2066-\u2069]/.test(name)?name:null;
}
function dateKey(date) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
function offset(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()+days, 12);
}
const empty = () => ({download:0, upload:0});
const valid = n => Number.isSafeInteger(n) && n >= 0;
const counters = d => valid(d?.download) && valid(d?.upload);
class Usage {
  constructor(store, now = () => new Date()) {
    this.store=store;
    this.now=now;
    this.days={};
    this.start();
    this.pending=Promise.resolve();
    this.dirty=false;
  }
  async load() {
    try {
      const {days={}}=await this.store.read();
      for (const [date,d] of Object.entries(days)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !counters(d)) throw Error('Invalid usage');
        const day=this.days[date]={download:d.download,upload:d.upload};
        for(const [name,n] of Object.entries(d.apps||{})){
          if((application(name)!==name&&application('/'+name)!==name)||!counters(n))throw Error('Invalid application counter');
          (day.apps??=Object.create(null))[name]={download:n.download,upload:n.upload};
        }
      }
      this.prune(this.now());
    } catch {
      // Preserve an unreadable vault. Connecting must still be possible.
      this.unreadable=true;
      this.days={};
    }
  }
  prune(now) {
    const cutoff=dateKey(offset(now,-364));
    for (const day of Object.keys(this.days)) {
      if (day<cutoff) { delete this.days[day]; this.dirty=true; }
    }
  }
  start() { this.previous=empty(); this.flows=new Map(); }
  sample(current,connections=[]) {
    if (!counters(current)) return;
    const now=this.now(), key=dateKey(now);
    const total=this.days[key] || empty();
    const remaining=empty(),next=new Map();
    if(current.download<this.previous.download||current.upload<this.previous.upload)this.flows.clear();
    for (const field of ['download','upload']) {
      const value=current[field];
      const delta=value>=this.previous[field] ? value-this.previous[field] : value;
      remaining[field]=delta;
      this.previous[field]=value;
      if (delta) {
        total[field]+=delta;
        this.days[key]=total;
        this.dirty=true;
      }
    }
    // The global totals include closed flows. Cap each attribution against
    // them because the core reads totals and live flows at different instants.
    for(const c of Array.isArray(connections)?connections:[]){
      if(!counters(c)||typeof c.id!=='string'||!c.id||next.has(c.id))continue;
      const before=this.flows.get(c.id)||empty();
      next.set(c.id,{download:c.download,upload:c.upload});
      const name=application(c.metadata?.processPath);
      if(!name||(!total.apps?.[name]&&Object.keys(total.apps||{}).length>=256))continue;
      for(const field of ['download','upload']){
        const delta=Math.min(remaining[field],Math.max(0,c[field]-before[field]));
        if(!delta)continue;
        remaining[field]-=delta;
        const row=((total.apps??=Object.create(null))[name]??=empty());
        row[field]+=delta;
      }
    }
    this.flows=next;
  }
  report(period,anchor=dateKey(this.now())){
    const date=new Date(anchor+'T12:00:00');
    if(!['day','week','month'].includes(period)||dateKey(date)!==anchor||anchor>dateKey(this.now())||anchor<dateKey(offset(this.now(),-364)))throw new AppError('operationFailed');
    const start=period==='day'?anchor:period==='week'?dateKey(offset(date,-((date.getDay()+1)%7))):anchor.slice(0,7)+'-01';
    const end=period==='day'?anchor:period==='week'?dateKey(offset(new Date(start+'T12:00:00'),6)):dateKey(new Date(date.getFullYear(),date.getMonth()+1,0,12));
    const apps=new Map(),unassigned=empty();
    for(const [day,total] of Object.entries(this.days)){
      if(day<start||day>end)continue;
      const rest={download:total.download,upload:total.upload};
      for(const [name,bytes] of Object.entries(total.apps||{})){
        const row=apps.get(name)||{name,...empty()};
        for(const key of ['download','upload']){
          const n=Math.min(rest[key],bytes[key]);
          row[key]+=n;rest[key]-=n;
        }
        apps.set(name,row);
      }
      unassigned.download+=rest.download;unassigned.upload+=rest.upload;
    }
    const rows=[...apps.values()].sort((a,b)=>(b.download+b.upload)-(a.download+a.upload));
    if(unassigned.download||unassigned.upload)rows.push({name:null,...unassigned});
    return {start,end,rows};
  }
  summary() {
    const now=this.now(), today=dateKey(now);
    const startOfWeek=dateKey(offset(now,-((now.getDay()+1)%7)));
    const month=today.slice(0,7);
    const periods={day:empty(),week:empty(),month:empty()};
    const recent=[];
    for (let i=0;i<31;i++) {
      const date=dateKey(offset(now,-i)), d=this.days[date] || empty();
      recent.push({date,download:d.download,upload:d.upload});
      for (const [key,include] of [['day',i===0],['week',date>=startOfWeek],['month',date.startsWith(month)]]) {
        if (include) {
          periods[key].download+=d.download;
          periods[key].upload+=d.upload;
        }
      }
    }
    return {...periods,recent,error:!!(this.unreadable || this.failed)};
  }
  flush() {
    this.pending=this.pending.then(async()=>{
      if (this.unreadable || !this.dirty) return;
      this.prune(this.now());
      this.dirty=false;
      try {
        await this.store.write({days:structuredClone(this.days)});
        this.failed=false;
      } catch {
        this.dirty=true;
        this.failed=true;
      }
    });
    return this.pending;
  }
}
module.exports={Usage,dateKey};
