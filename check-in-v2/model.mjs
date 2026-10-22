export const LADDER = [
  ['240p', .4, .7], ['360p', .8, 1.3], ['480p', 1.4, 2.2],
  ['720p', 2.5, 4], ['1080p', 5, 8], ['1440p', 10, 15], ['2160p', 18, 24]
];
export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const n = (sorted.length - 1) * q, i = Math.floor(n);
  return sorted[i] + (sorted[Math.min(i + 1, sorted.length - 1)] - sorted[i]) * (n - i);
}
export function stats(values) {
  const a = values.filter(v => typeof v === 'number' && Number.isFinite(v) && v >= 0).sort((a,b) => a-b);
  if (!a.length) return null;
  const avg = a.reduce((s,v)=>s+v,0)/a.length;
  return {count:a.length,min:a[0],max:a.at(-1),avg,median:quantile(a,.5),p25:quantile(a,.25),p75:quantile(a,.75),p90:quantile(a,.9),cv:avg ? Math.sqrt(a.reduce((s,v)=>s+(v-avg)**2,0)/a.length)/avg : 0};
}
export function grade(idle, load) {
  if (!Number.isFinite(idle) || !Number.isFinite(load)) return null;
  const d = Math.max(0,load-idle);
  return d<20?'A':d<50?'B':d<100?'C':d<200?'D':'F';
}
export function assess(r) {
  const down = Number.isFinite(r.down) ? r.down : 0;
  const rungs = LADDER.map(([label,avg,peak])=>({label,avg,peak,status:down>=peak*1.5?'good':down>=avg?'mid':'bad'}));
  const vod = rungs.filter(x=>x.status==='good').at(-1)?.label ?? null;
  const pingOK = Number.isFinite(r.idle) && r.idle < 100;
  const jitterOK = Number.isFinite(r.jitter) && r.jitter < 30;
  const loadedOK = Number.isFinite(r.load) && r.load < 200;
  const stable = pingOK && jitterOK && loadedOK && (r.httpLoss ?? 100) === 0;
  const live = down >= 12 && stable ? '1080p60' : down >= 6 && stable ? '720p' : null;
  return {rungs,vod,live,stable,headroom:vod?down/rungs.find(x=>x.label===vod).peak:0,grade:grade(r.idle,r.load)};
}
export function speed(v) {
  if (!Number.isFinite(v)) return ['—','Mbps'];
  return v>=1000 ? [(v/1000).toFixed(2),'Gbps'] : [v.toFixed(v<10?2:1),'Mbps'];
}
export function safeURL(value) {
  try { const u = new URL(value); return ['http:','https:'].includes(u.protocol) ? u.href : null; } catch {return null;}
}
export function snapshot(result) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({v:2,result}))));
}
export function restore(hash) {
  if (hash.length>90000) throw new Error('Snapshot is too large');
  const x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(hash),x=>x.charCodeAt(0))));
  const r=x.result;
  if(x.v!==2 || !r || !Number.isFinite(r.down) || r.down<=0 || !Number.isFinite(r.up) || r.up<0 || !Number.isFinite(r.ts)) throw new Error('Invalid snapshot');
  for(const k of ['idle','load','jitter','httpLoss']) if(r[k]!==null && (!Number.isFinite(r[k])||r[k]<0)) throw new Error('Invalid metric');
  for(const k of ['dlSamples','ulSamples','pingSamples']) if(!Array.isArray(r[k]) || r[k].length>1000 || r[k].some(v=>!Number.isFinite(v)||v<0)) throw new Error('Invalid series');
  if(!r.device || !Array.isArray(r.device.codecs) || !Array.isArray(r.device.drm) || r.device.codecs.length>20 || r.device.drm.length>10) throw new Error('Invalid device');
  for(const c of r.device.codecs) if(!c || typeof c.name!=='string' || typeof c.supported!=='boolean' || ![true,false,null,undefined].includes(c.efficient)) throw new Error('Invalid codec');
  for(const d of r.device.drm) if(!d || typeof d.name!=='string' || !['supported','unsupported','unknown'].includes(d.status) || ![true,false,null].includes(d.cbcs)) throw new Error('Invalid DRM');
  if(r.geo!==undefined && (!r.geo || typeof r.geo!=='object' || Array.isArray(r.geo)))throw new Error('Invalid geo');
  r.signedURL=null; r.serverResult=null; r.restored=true;
  return r;
}
