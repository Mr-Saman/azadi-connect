'use strict';
// Local calendar dates avoid UTC rollover and fixed-length DST assumptions.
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
    this.previous=empty();
    this.pending=Promise.resolve();
    this.dirty=false;
  }
  async load() {
    try {
      const {days={}}=await this.store.read();
      for (const [date,d] of Object.entries(days)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !counters(d)) throw Error('Invalid usage');
        this.days[date]={download:d.download,upload:d.upload};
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
  start() { this.previous=empty(); }
  sample(current) {
    if (!counters(current)) return;
    const now=this.now(), key=dateKey(now);
    const total=this.days[key] || empty();
    for (const field of ['download','upload']) {
      const value=current[field];
      const delta=value>=this.previous[field] ? value-this.previous[field] : value;
      this.previous[field]=value;
      if (delta) {
        total[field]+=delta;
        this.days[key]=total;
        this.dirty=true;
      }
    }
  }
  summary() {
    const now=this.now(), today=dateKey(now);
    const startOfWeek=dateKey(offset(now,-((now.getDay()+1)%7)));
    const month=today.slice(0,7);
    const periods={day:empty(),week:empty(),month:empty()};
    const recent=[];
    for (let i=0;i<31;i++) {
      const date=dateKey(offset(now,-i)), d=this.days[date] || empty();
      recent.push({date,...d});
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
