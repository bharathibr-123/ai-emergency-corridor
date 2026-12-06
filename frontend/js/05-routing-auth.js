'use strict';
/* ================= 5. CORE: routing, ETA, auth, hospitals ================= */
const VA_MS=15.3,VN_MS=13.9,VA=VA_MS/M,JC_EM=1;
// junction boxes are drawn large; vehicles cross them 2.4× faster, so effective length = road between boxes + box/2.4
const effLen=e=>e.len-(nodes[e.a].type==='J'?R*(1-1/2.4):0)-(nodes[e.b].type==='J'?R*(1-1/2.4):0);
const ck=()=>SIREN?.30:.45;
function edgeTime(e,mode,vf=1){const L=effLen(e);return mode==='em'?L*M/(VA_MS*vf*RAINF*(1-ck()*e.cong)):mode==='tr'?L*M/(VA_MS*RAINF*(1-.45*e.cong)):L*M/(VN_MS*RAINF*(1-.7*e.cong))}
const jDelay=(e,mode)=>mode==='nm'?JC_EM+9+22*e.cong:JC_EM;
function pathTime(ns,endS,startS,mode,vf=1){let t=0;const last=ns.length-2;for(let i=0;i<=last;i++){const e=edgeBetween(ns[i],ns[i+1]);const from=i===0?startS:0,to=i===last?endS:e.len;t+=Math.max(0,to-from)/e.len*edgeTime(e,mode,vf);if(i<last)t+=jDelay(e,mode)}return t}
function pathLen(ns,endS,startS){let d=0;const last=ns.length-2;for(let i=0;i<=last;i++){const e=edgeBetween(ns[i],ns[i+1]);d+=Math.max(0,(i===last?endS:e.len)-(i===0?startS:0))}return d}
function bestRoute(start,hi,opt={}){
 const h=HOSP[hi],N=nodes.length,dist=new Float64Array(N).fill(Infinity),prev=new Int32Array(N).fill(-1),done=new Uint8Array(N);dist[start]=0;const h0=opt.h0||0;if(h.e.closed)return null;
 for(;;){let u=-1,b=Infinity;for(let i=0;i<N;i++)if(!done[i]&&dist[i]<b){b=dist[i];u=i}if(u<0)break;done[u]=1;
  for(const o of adj[u]){const v=o.to;if(nodes[v].type!=='J'||o.e.closed||(opt.ban&&opt.ban.has(v)))continue;if(u===start&&opt.noBack===v)continue;const pf=opt.pen?(opt.pen.get(o.e.id)||1):1;const c=dist[u]+(opt.len?o.e.len:(edgeTimeAt(o.e,dist[u]+h0)+JC_EM+failPen(v))*pf);if(c<dist[v]){dist[v]=c;prev[v]=u}}}
 let best=null;
 const tryEnd=(x,y,frac)=>{if(dist[x]===Infinity||prev[x]===y)return;if(x===start&&opt.noBack===y)return;const c=dist[x]+frac*(opt.len?h.e.len:edgeTimeAt(h.e,dist[x]+h0));if(!best||c<best.cost){const p=[x];while(p[0]!==start)p.unshift(prev[p[0]]);p.push(y);best={nodes:p,endS:frac*h.e.len,cost:c,hosp:hi}}};
 tryEnd(h.a,h.b,h.f);tryEnd(h.b,h.a,1-h.f);return best}
const bedsOf=i=>(scen.beds&&scen.beds[i]!==undefined)?scen.beds[i]:HOSP[i].beds;
const REG={'KA-09-AMB-001':{unit:'Ambulance A · ALS',key:'mysuru-ems-a'},'KA-09-AMB-014':{unit:'Ambulance B · BLS',key:'mysuru-ems-b'},'KA-09-AMB-022':{unit:'Ambulance C · ALS',key:'mysuru-ems-c'},'KA-09-AMB-031':{unit:'Ambulance D · BLS',key:'mysuru-ems-d'},'KA-09-AMB-047':{unit:'Ambulance E · ALS',key:'mysuru-ems-e'}};
const AMB_COL={A:'#d92d20',B:'#7c3aed',C:'#0891b2',D:'#ea580c',E:'#db2777'},AMB_VID={A:'KA-09-AMB-001',B:'KA-09-AMB-014',C:'KA-09-AMB-022',D:'KA-09-AMB-031',E:'KA-09-AMB-047'};let DENS=6;
function sign(v,ts,k){let h=2166136261;const s=v+'|'+ts+'|'+k;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(16)}
const Auth={verify(q){const reg=REG[q.vid];const checks=[['Vehicle ID in emergency registry',!!reg],['Signed request token valid',!!reg&&q.sig===sign(q.vid,q.ts,reg.key)],['GPS consistent (on road, plausible speed)',q.gpsOk],['Active dispatch / emergency status',q.dispatch]];return{ok:checks.every(c=>c[1]),checks,vid:q.vid,note:q.note||'',t:simT}}};
let authLog=[];
const GPS={read(a){const lat=12.345-a.y/WH*.07+Math.sin(simT*3.1+a.x)*.000012,lon=76.595+a.x/WW*.11+Math.cos(simT*2.7+a.y)*.000012;const b=((a.ang*180/Math.PI+90)%360+360)%360;return{lat,lon,brg:b,dir:['N','NE','E','SE','S','SW','W','NW'][Math.round(b/45)%8],kmh:a.v*M*3.6}}};
