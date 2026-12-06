'use strict';
/* ================= 8c. ORCHESTRATOR ENGINES (all SIMULATED models) ================= */
/* ---- TrafficEngine: congestion dynamics = base + daily-pattern wave + incident ramps + vision correction ---- */
const TrafficEngine={lastH:-9,
 init(){for(const e of edges){e.ev=[];e.hist=[];e.ph=hsh(e.id,7)*400;e.per=240+hsh(e.id,9)*220;e.closed=false;e.acc=null;e.visAdj=0;e.predAlert=null}this.lastH=-9},
 evAdd(e,t){let s=0;for(const v of e.ev){if(t<v.t0)continue;const up=clamp((t-v.t0)/v.rise,0,1);const down=v.dur!=null&&t>v.t0+v.dur?clamp(1-(t-v.t0-v.dur)/30,0,1):1;s+=v.peak*up*down}return s},
 pattern(e,t){return .07*Math.sin(2*Math.PI*(t+e.ph)/e.per)},
 target(e,t){return clamp(e.base+this.pattern(e,t)+this.evAdd(e,t)+(e.visAdj||0),.04,.97)},
 update(dt){for(const e of edges){e.visAdj=(e.visAdj||0)*(1-dt*.02);const tg=this.target(e,simT);e.cong+=(tg-e.cong)*Math.min(1,dt*.5)}
  if(simT-this.lastH>=2){this.lastH=simT;for(const e of edges){e.hist.push(e.cong);if(e.hist.length>45)e.hist.shift()}}},
 addEvent(e,o){e.ev.push({t0:simT,rise:o.rise||20,peak:o.peak,dur:o.dur??null,kind:o.kind||'spike'});if(o.peak>.25)e.jam=true}
};
/* ---- PredictionEngine (SIMULATED AI): trend extrapolation + known daily pattern + reported incidents ---- */
const Pred={
 slope(e){const h=e.hist||[];const n=Math.min(h.length,15);if(n<4)return 0;let sx=0,sy=0,sxy=0,sxx=0;for(let i=0;i<n;i++){const x=i*2,y=h[h.length-n+i];sx+=x;sy+=y;sxy+=x*y;sxx+=x*x}const d=n*sxx-sx*sx;return d?(n*sxy-sx*sy)/d:0},
 predict(e,h){if(!(h>0))return e.cong;const tr=clamp(this.slope(e),-.006,.006)*Math.min(h,60)*.4;const inc=TrafficEngine.evAdd(e,simT+h)-TrafficEngine.evAdd(e,simT);const pat=TrafficEngine.pattern(e,simT+h)-TrafficEngine.pattern(e,simT);
  // incidents still ramping: the controlled cong lags its target; include the remaining gap
  const gap=TrafficEngine.target(e,simT)-e.cong;return clamp(e.cong+tr+inc+pat+gap*Math.min(1,h/20),.04,.98)}};
function edgeTimeAt(e,h,vf=1){return effLen(e)*M/(VA_MS*vf*RAINF*(1-ck()*Pred.predict(e,Math.min(Math.max(h,0),120))))}
function failPen(j){return ctrls[j]&&ctrls[j].failed?25:0}
function pathTimeP(ns,endS,startS,h0=0){let t=h0;const last=ns.length-2;for(let i=0;i<=last;i++){const e=edgeBetween(ns[i],ns[i+1]);if(e.closed&&!(i===0&&startS>0))return Infinity;const from=i===0?startS:0,to=i===last?endS:e.len;t+=Math.max(0,to-from)/e.len*edgeTimeAt(e,t);if(i<last)t+=JC_EM+failPen(ns[i+1])}return t-h0}

/* ---- RouteEngine: candidate routes via penalised time-dependent Dijkstra ---- */
const RCOL=['#1f6feb','#7c3aed','#0e9f9a'];
const RouteEngine={
 plan(start,hi,opt={}){const raw=[];const pen=new Map();for(let k=0;k<6&&raw.length<3;k++){const r=bestRoute(start,hi,{...opt,pen});if(!r)break;const key=r.nodes.join();if(!raw.some(o=>o.key===key))raw.push({nodes:r.nodes,endS:r.endS,key});for(let i=0;i<r.nodes.length-1;i++){const id=edgeBetween(r.nodes[i],r.nodes[i+1]).id;pen.set(id,(pen.get(id)||1)*1.7)}}
  const list=raw.map(r=>this.metrics(r,opt.h0||0,opt.startS||0)).filter(r=>isFinite(r.eta)).sort((a,b)=>a.km-b.km);list.forEach((r,i)=>{r.label='ABC'[i];r.col=RCOL[i]});
  const sel=list.slice().sort((a,b)=>a.eta-b.eta)[0]||null;const sh=list[0];let reason='No route available.';
  if(sel&&sel===sh)reason=`Route ${sel.label} is the shortest and also has the lowest predicted emergency arrival time (${fmt(sel.eta)}).`+(list[1]?` Route ${list[1].label} is ${(list[1].km-sel.km).toFixed(1)} km longer and ${fmtD(list[1].eta-sel.eta)} slower.`:'');
  else if(sel)reason=`Route ${sel.label} is ${(sel.km-sh.km).toFixed(1)} km longer than Route ${sh.label} but gives the lowest predicted emergency arrival time: ${fmt(sel.eta)} vs ${fmt(sh.eta)}${sh.peak>.7?`. Traffic on Route ${sh.label} is predicted to reach ${Math.round(sh.peak*100)}%`:''}${sh.blk?` and it has ${sh.blk} blocked/incident road(s)`:''}.`;
  if(sel)sel.sel=true;return{list,sel,reason}},
 metrics(r,h0,startS){const n=r.nodes;let tc=0,pk=0,blk=0;for(let i=0;i<n.length-1;i++){const e=edgeBetween(n[i],n[i+1]);tc+=e.cong;pk=Math.max(pk,Pred.predict(e,60));if(e.closed||e.acc||e.jam)blk++}
  const eta=pathTimeP(n,r.endS,startS,h0);const km=pathLen(n,r.endS,startS)*M/1000;const free=km*1000/VA_MS;const sig=n.slice(1,-1).filter(j=>nodes[j].type==='J').length;
  return{nodes:n,endS:r.endS,km,traffic:tc/(n.length-1),peak:pk,signals:sig,eta,delay:Math.max(0,eta-free),normal:pathTime(n,r.endS,startS,'nm'),blk,key:r.key}}};

/* ---- HospitalEngine: ETA × capacity × capability × route risk ---- */
const HBASE=[[.58,3],[.62,2],[.44,2],[.73,1],[.52,2]];HOSP.forEach((h,i)=>{h.load=HBASE[i][0];h.icu=HBASE[i][1];h.closedNow=false});
function hospState(i){const h=HOSP[i],o=(scen&&scen.hosp&&scen.hosp[i])||{};return{load:o.load??h.load,icu:o.icu??h.icu,open:!h.closedNow&&bedsOf(i)>0}}
function recommend(start,etype,noBack,self){
 const needICU=['Stroke','Cardiac','Trauma'].includes(etype);
 const rows=HOSP.map((h,i)=>{const r=bestRoute(start,i,noBack!==undefined?{noBack}:{});const st=hospState(i);let risk=0;if(r){for(let k=0;k<r.nodes.length-1;k++)risk=Math.max(risk,Pred.predict(edgeBetween(r.nodes[k],r.nodes[k+1]),60))}
  const suit=h.caps.includes(etype);const eta=r?r.cost:Infinity;const inflow=ambs.filter(x=>x!==self&&x.route&&x.state!=='arrived'&&x.hosp===i).length;const score=eta+300*Math.max(0,st.load-.6)/.4+(needICU&&st.icu<=0?420:0)+risk*90+150*inflow;
  const status=!suit?'NOT SUITABLE':!st.open?'NOT AVAILABLE':(st.load>.88||(needICU&&st.icu<=0))?'NOT RECOMMENDED':'AVAILABLE';
  return{i,h,r,eta,inflow,km:r?pathLen(r.nodes,r.endS,0)*M/1000:0,suit,beds:bedsOf(i),load:st.load,icu:st.icu,open:st.open,risk,score,status,tc:risk}});
 const taken=new Map();ambs.forEach(x=>{if(x!==self&&x.route)taken.set(x.hosp,x.id)});rows.forEach(r=>{r.taken=taken.get(r.i)||null;if(r.taken&&r.status!=='NOT SUITABLE'&&r.status!=='NOT AVAILABLE')r.status='ASSIGNED TO '+r.taken});
 let ok=rows.filter(x=>x.suit&&x.open&&x.r&&!x.taken).sort((a,b)=>a.score-b.score);if(!ok.length)ok=rows.filter(x=>x.suit&&x.open&&x.r).sort((a,b)=>a.score-b.score);const best=ok[0]||null;if(best)best.status='RECOMMENDED';
 let reason='No suitable hospital available.';
 if(best){const why=rows.filter(x=>x!==best&&x.eta<best.eta).sort((a,b)=>a.eta-b.eta).map(x=>`${x.h.name} is closer (${fmt(x.eta)}) but ${x.taken&&x.suit&&x.open?`it is already assigned to Ambulance ${x.taken} (one hospital per ambulance)`:x.inflow&&x.suit&&x.open?`it is already receiving ${x.inflow} ambulance(s) (load balancing)`:!x.suit?'has no '+etype.toLowerCase()+' capability':!x.open?'its emergency unit is unavailable':x.load>.88?`its emergency load is ${Math.round(x.load*100)}%`+(needICU&&x.icu<=0?' and ICU is full':''):needICU&&x.icu<=0?'its ICU is full':'scores lower overall'}`);
  reason=`<b>${best.h.name}</b> selected because it gives the best combination of ETA (${fmt(best.eta)}) and emergency capacity (ED load ${Math.round(best.load*100)}%, ICU ${best.icu>0?best.icu+' beds free':'full'}).`+(why.length?' '+why.join('; ')+'.':'')}
 return{rows,best,reason,etype,t:simT}}

/* ---- EmergencyManager: priority score ---- */
function prioScore(a,eta){const sev={Critical:1,Serious:.7,Stable:.4}[a.prio]||.5;const acu=a.pat?clamp(a.pat.acuity/12,0,1):.5;const etaF=clamp(1-eta/240,0,1);const n=a.route.nodes;const e=edgeBetween(n[a.ei],n[Math.min(a.ei+1,n.length-1)]);const traf=e?e.cong:.3;const rem=a.state==='enroute'?remLen(a)*M:0;const prox=clamp(1-rem/6000,0,1);
 const parts={Severity:45*sev,Acuity:20*acu,'ETA urgency':15*etaF,Traffic:10*traf,Proximity:10*prox};return{score:Math.round(Object.values(parts).reduce((x,y)=>x+y,0)),parts}}

/* ---- Pedestrians (zebra crossings, protected by all-red extension) ---- */
let peds=[];
const Peds={spawn(n){peds=[];for(let i=0;i<n;i++){const j=Math.floor(rnd()*NJ);const o=adj[j][Math.floor(rnd()*adj[j].length)];peds.push({j,from:o.to,axis:o.e.axis,side:rnd()<.5?-1:1,u:-1.3,st:'wait',wait:2+rnd()*30,spd:3+rnd()*.8,x:0,y:0})}this.pos()},
 update(dt){for(const p of peds){const c=ctrls[p.j];if(p.st==='wait'){p.wait-=dt;if(p.wait<=0&&!c.failed&&c.mode===0&&c.light(p.axis)==='R'&&(p.axis==='V'?c.phase===3:c.phase===0)&&c.t>16)p.st='cross'}else{p.u+=p.spd*dt/31;if(p.u>=1.3){p.u=-1.3;p.side=-p.side;p.st='wait';p.wait=8+rnd()*35}}}this.pos()},
 pos(){for(const p of peds){const g=geomOf(p.from,p.j);const s=g.L-R-7;const lat=p.u*31*p.side;p.x=g.ax+g.dx*s+g.nx*lat;p.y=g.ay+g.dy*s+g.ny*lat}}};
function pedsOn(j,axis){return peds.some(p=>p.j===j&&p.axis===axis&&p.st==='cross'&&Math.abs(p.u)<1.05)}

/* ---- VehicleController: smart clearance ---- */
const CLR=220;
const Clear={list:[],cleared:new Set(),issued:new Set(),reset(){this.list=[];this.cleared=new Set();this.issued=new Set()},
 tick(){for(const v of veh)v.cmd=null;this.list=[];
  for(const amb of ambs){if(amb.state!=='enroute')continue;const n=amb.route.nodes;let i=amb.ei,s0=amb.mode==='turn'?geomOf(n[i],n[i+1]).L:amb.s,base=0,left=CLR;
   while(left>0&&i<n.length-1){const f=n[i],t=n[i+1],g=geomOf(f,t),s1=Math.min(g.L,s0+left);const ax=edgeBetween(f,t).axis;
    for(const v of veh){if(v.mode!=='road'||v.from!==f||v.to!==t||v.s<=s0||v.s>s1)continue;const d=(base+v.s-s0)*M;let cmd,st;
     const L=nodes[t].type==='J'?ctrls[t].light(ax):'G';const atLine=v.v<.15&&(g.L-STOP-v.s)<30;
     if(v.lane===0&&atLine&&L!=='G'){cmd='HOLD LEFT';st='QUEUED AT SIGNAL'}else if(v.lane===0){cmd='MOVE LEFT';st=v.off<14?'BLOCKING CORRIDOR':'CLEARING'}else if(d<480){cmd='SLOW DOWN';st='ADJACENT LANE'}else continue;
     v.cmd=cmd;this.list.push({id:v.id,amb:amb.id,lane:v.lane?1:2,d,cmd,st,moved:v.off>=14,v});this.issued.add(v.id);if((cmd==='MOVE LEFT'||cmd==='HOLD LEFT')&&v.off>=14)this.cleared.add(v.id);if(cmd==='SLOW DOWN')this.cleared.add(v.id)}
    left-=s1-s0;base+=s1-s0;i++;s0=R}
   const nx=n[amb.ei+1];const c=ctrls[nx];if(c&&c.cur===amb.id&&(c.mode===2||c.mode===3)){const ax=edgeBetween(n[amb.ei],nx).axis;for(const o of adj[nx]){if(o.e.axis===ax)continue;const g=geomOf(o.to,nx);for(const v of veh){if(v.mode==='road'&&v.from===o.to&&v.to===nx&&g.L-STOP-v.s<70&&g.L-STOP-v.s>-4){v.cmd='HOLD POSITION';this.list.push({id:v.id,amb:amb.id,lane:v.lane?1:2,d:Math.hypot(v.x-amb.x,v.y-amb.y)*M,cmd:'HOLD POSITION',st:'CROSS TRAFFIC',moved:true,v});this.issued.add(v.id)}}}}
   {const nn=amb.route.nodes;const J=nn[amb.ei+1];if(J!=null&&nodes[J].type==='J'&&amb.ei<nn.length-2){const own=nn[amb.ei];const near=amb.mode==='turn'||(geomOf(own,J).L-STOP-(amb.s+9)<48&&ctrls[J].light(edgeBetween(own,J).axis)!=='R');
    if(near)for(const o of adj[J]){if(o.to===own&&amb.mode!=='turn')continue;const g=geomOf(o.to,J);for(const v of veh){if(v.mode!=='road'||v.from!==o.to||v.to!==J||v.cmd==='HOLD POSITION')continue;const dS=g.L-STOP-v.s;if(dS<95&&dS>-3){v.cmd='HOLD POSITION';this.list.push({id:v.id,amb:amb.id,lane:v.lane?1:2,d:Math.hypot(v.x-amb.x,v.y-amb.y)*M,cmd:'HOLD POSITION',st:'JUNCTION GUARD',moved:true,v});this.issued.add(v.id)}}}}}
   // log once per road segment
   const key=amb.id+':'+amb.ei;if(amb.clrKey!==key){const mine=this.list.filter(x=>x.amb===amb.id);if(mine.length>=2){amb.clrKey=key;const c2=k=>mine.filter(x=>x.cmd===k||(k==='MOVE LEFT'&&x.cmd==='HOLD LEFT')).length;log('clear',`AI vehicle clearance for Ambulance ${amb.id}: ${mine.length} vehicles ahead → ${c2('MOVE LEFT')} move left, ${c2('SLOW DOWN')} slow down, ${c2('HOLD POSITION')} hold`);packet(4,5,'CLEARANCE CMD');
     if(amb.id==='A'&&!amb.clrXai){amb.clrXai=true;const b=mine.filter(x=>x.st==='BLOCKING CORRIDOR')[0];xai({icon:'🚘',title:'VEHICLE CLEARANCE',tone:'#0891b2',cause:b?`${b.id} in lane 2, ${Math.round(b.d)} m ahead, is blocking the emergency lane`:`${mine.length} vehicles in the ambulance's path`,decision:'Clear the inner (fast) lane ahead of the ambulance',action:`${c2('MOVE LEFT')} MOVE LEFT · ${c2('SLOW DOWN')} SLOW DOWN · ${c2('HOLD POSITION')} HOLD (via connected-vehicle app / VMS, simulated)`,result:'Emergency lane opening before the ambulance arrives'})}}}}},
 laneFree(amb){if(!amb||amb.state!=='enroute')return 1;const n=amb.route.nodes,f=n[amb.ei],t=n[amb.ei+1];const s0=amb.s,s1=Math.min(geomOf(f,t).L,s0+150);let occ=0;for(const v of veh){if(v.mode==='road'&&v.from===f&&v.to===t&&v.s>s0&&v.s<s1&&v.off<13)occ+=v.t.len+6}return clamp(1-occ/Math.max(20,s1-s0),0,1)},
 snap(){const A=ambs[0];const mine=this.list.filter(x=>A&&x.amb===A.id).sort((a,b)=>a.d-b.d);return{rows:mine.slice(0,8).map(x=>({id:x.id,lane:x.lane,d:x.d,cmd:x.cmd,st:x.moved&&x.cmd!=='HOLD POSITION'?'CLEARED ✓':x.st})),n:mine.length,blocking:mine.filter(x=>x.st==='BLOCKING CORRIDOR'&&!x.moved).length,cleared:this.cleared.size,issued:this.issued.size,lane:this.laneFree(A)}}};

/* ---- Vision (SIMULATED COMPUTER VISION): objects from the digital twin, feeds traffic estimate ---- */
const Vision={data:null,last:-9,reset(){this.data=null;this.last=-9},
 scan(a){const n=a.route.nodes;const objs=[];let left=270,i=a.ei,s0=a.mode==='turn'?geomOf(n[i],n[i+1]).L:a.s,base=0,same=0,queue=0,qEdge=null,cars=0,buses=0,bikes=0,pedsN=0,occ=0;
  while(left>0&&i<n.length-1){const f=n[i],t=n[i+1],g=geomOf(f,t),s1=Math.min(g.L,s0+left);
   for(const v of veh){if(v.mode!=='road')continue;const ty=STY[v.sty].type;
    if(v.from===f&&v.to===t&&v.s>s0&&v.s<=s1){const d=base+v.s-s0;objs.push({d,lat:v.off-8,ty,sty:v.sty,id:v.id,stop:v.v<.1});same++;if(v.v<.15&&nodes[t].type==='J'&&g.L-STOP-v.s<120){queue++;qEdge=edgeBetween(f,t).id}if(v.off<13&&d<150)occ+=v.t.len+6}
    else if(v.from===t&&v.to===f&&(g.L-v.s)>s0&&(g.L-v.s)<=s1){objs.push({d:base+(g.L-v.s)-s0,lat:-v.off-8,ty,sty:v.sty,id:v.id,opp:true})}}
   if(nodes[t].type==='J'){for(const p of peds){if(p.j===t&&p.st==='cross'){const zs=g.L-R-7;if(zs>s0&&zs<=s1){const dd=base+zs-s0;const lat=p.from===f?-p.u*31*p.side-8:p.u*31*p.side-8;objs.push({d:dd,lat:clamp(lat,-40,30),ty:'ped'})}}}}
   left-=s1-s0;base+=s1-s0;i++;s0=R}
  for(const o of objs){if(o.ty==='car'||o.ty==='auto')cars++;else if(o.ty==='bus')buses++;else if(o.ty==='bike')bikes++;else if(o.ty==='ped')pedsN++}
  const range=270;return{objs,cars,buses,bikes,peds:pedsN,density:clamp(same*15/range,0,1),queue,qEdge,lane:clamp(1-occ/150,0,1),t:simT}},
 tick(){const a=ambs.find(x=>x.id==='A'&&x.state==='enroute');if(!a)return;this.data=this.scan(a);if(simT-this.last<2)return;this.last=simT;const d=this.data;const n=a.route.nodes;const e=edgeBetween(n[a.ei],n[a.ei+1]);
  const before=e.cong;const adjT=clamp((d.density-e.cong)*.4,-.06,.16);e.visAdj=(e.visAdj||0)*.6+adjT*.4;
  a.visQ={e:d.qEdge,q:d.queue};packet(0,2,'VISION DATA');
  if(d.queue>=5&&(!a.visLog||simT-a.visLog>30)){a.visLog=simT;const est=clamp(TrafficEngine.target(e,simT),0,1);const qe=d.qEdge!=null?edges[d.qEdge]:e;
   log('vision',`Vision: queue of ${d.queue} vehicles detected on ${qe.road} → traffic estimate ${Math.round(before*100)}% → ${Math.round(est*100)}% → queue-flush time updated, signal plan adjusted`);
   xai({icon:'🎥',title:'VISION UPDATE',tone:'#0891b2',cause:`Camera detects a queue of ${d.queue} vehicles ahead (${d.cars} cars, ${d.buses} buses, ${d.bikes} two-wheelers)`,decision:`Traffic estimate ${Math.round(before*100)}% → ${Math.round(est*100)}%`,action:`Green requested ≈${Math.round(d.queue*(SIREN?.6:1))} s earlier to flush the queue; ETA re-estimated`,result:`ETA now ${fmt(emRemaining(a))}; route re-evaluated`});a.lastRR=-9}}};

/* ---- Prediction watcher: acts before congestion peaks ---- */
const PredWatch={last:-9,tick(){if(simT-this.last<2)return;this.last=simT;const a=ambs[0];if(!a||a.state!=='enroute')return;const n=a.route.nodes;
 for(let i=a.ei;i<Math.min(n.length-1,a.ei+3);i++){const e=edgeBetween(n[i],n[i+1]);const p=Pred.predict(e,60);if(p-e.cong>.16&&p>.6&&(e.predAlert==null||simT-e.predAlert>90)){e.predAlert=simT;
  log('ai',`Prediction: ${e.road} (${nodes[n[i]].code||'—'} → ${nodes[n[i+1]].code||'—'}) ${Math.round(e.cong*100)}% now → ${Math.round(p*100)}% in 60 s (${lvlName(p)}) → prepare clearance early, re-evaluate route`);
  xai({icon:'📈',title:'PREDICTED CONGESTION',tone:'#c97f00',cause:`${e.road}: traffic ${Math.round(e.cong*100)}% now, predicted ${Math.round(p*100)}% in 60 s`,decision:'Act before the congestion peaks',action:'Activation distance increased, clearance alerts sent early, route re-evaluated with predicted costs',result:'Green wave and route updated ahead of time'});a.lastRR=-9;focusTab('pred')}}}};

/* ---- Green-wave planner ---- */
function wavePlan(a){if(!a||!a.route||a.state!=='enroute')return null;const ups=a.ups&&a.ups.length?a.ups:upcoming(a);const items=[];
 for(const u of ups){const r=a.jrec[u.node];const c=ctrls[u.node];const d=r&&r.dec?r.dec:decide(a,u);let st;
  if(c.failed)st='SIGNAL OFFLINE';else if(r&&r.st==='REQUESTED'){st=c.mode===3&&c.cur===a.id?'EMERGENCY GREEN':c.mode===2?'CLEARING':c.mode===1?'CLEAR NOW':'REQUESTED'}else if(d.kind==='NATURAL')st='NATURAL GREEN';else if(d.kind==='DEFER')st='DEFERRED';else{const ad=(r&&r.act?r.act.d:activation(a,u.k).d);st=u.dm<=ad*1.7?'PREPARE':'PLANNED'}
  const lead=d.kind==='NATURAL'?0:(d.lead||10);const ws=d.kind==='NATURAL'?u.eta-8:u.eta-lead;const we=d.kind==='NATURAL'?u.eta+Math.min(d.pr.greenLeft||0,20):u.eta+5;
  items.push({node:u.node,code:nodes[u.node].code,name:nodes[u.node].name,eta:u.eta,dm:u.dm,st,kind:d.kind,ws:Math.max(0,ws),we})}
 return{items,active:items.some(x=>x.kind==='FULL'||x.kind==='SOFT'||x.kind==='NATURAL'),hosp:HOSP[a.hosp].name}}

/* ---- Prediction rows for the panel ---- */
function predRows(a){const rows=[];const H=[0,30,60,90,120];
 const push=(e,label,code)=>{const v=H.map(h=>Pred.predict(e,h));const d60=v[2]-v[0];const lv=lvlName(v[2]);const action=v[2]>.75&&d60>.1?'AI ACTION: prepare emergency clearance early + evaluate alternative route':d60>.12?'AI ACTION: prepare emergency clearance early':v[2]>.7?'AI ACTION: extend activation distance':'Monitor';rows.push({code,label,road:e.road,v,lv,action,hot:action!=='Monitor'})};
 if(a&&a.route&&a.state==='enroute'){const n=a.route.nodes;for(const u of (a.ups||[]).slice(0,4)){const e=edgeBetween(n[u.k-1],u.node);push(e,`${nodes[u.node].code} approach`,nodes[u.node].code)}}
 else{const es=edges.filter(e=>nodes[e.a].type==='J'&&nodes[e.b].type==='J').sort((x,y)=>Pred.predict(y,60)-Pred.predict(x,60)).slice(0,4);for(const e of es)push(e,`${nodes[e.a].code} ↔ ${nodes[e.b].code}`,nodes[e.b].code)}
 const jj=edges.filter(e=>nodes[e.a].type==='J'&&nodes[e.b].type==='J');const city=[0,60].map(h=>jj.reduce((s,e)=>s+Pred.predict(e,h),0)/jj.length);
 return{rows,city}}

/* ---- XAI ---- */
let xaiList=[],aiDecisions=0;
function xai(o){o.t=simT;xaiList.push(o);aiDecisions++;if(xaiList.length>120)xaiList.shift()}
function xaiDecision(a,J,d,upg){if(a.id!=='A')return;const map={NATURAL:['🟢','NATURAL GREEN: NO INTERVENTION','#0e9f9a','No signal change: zero disruption to cross traffic'],SOFT:['⏱','GREEN EXTENDED','#1f6feb',`Emergency green extended ≈${Math.max(1,Math.round(10-(d.pr.greenLeft||0)))} s`],FULL:['🚦','JUST-IN-TIME PREEMPTION','#12a150',`Green ${Math.round(d.lead)} s before arrival (yellow → all-red → green)`],DEFER:['⏸','PREEMPTION DEFERRED','#64748b','Accept a short wait (low patient value vs city cost)']}[d.kind];
 xai({icon:map[0],title:`${map[1]} · ${J.code}${upg?' (UPGRADED)':''}`,tone:map[2],cause:`Ambulance ETA ${Math.round(d.eta||0)} s · signal predicted ${d.pr.st==='G'?'GREEN':d.pr.st==='F'?'OFFLINE':'RED'} on arrival${d.pr.st==='G'?` (${Math.round(Math.min(d.pr.greenLeft,99))} s left)`:d.pr.wait?` (${Math.round(d.pr.wait)} s wait)`:''}`,decision:DLBL[d.kind],action:map[3],result:`Patient value ${Math.round(d.V)} vs city cost ${Math.round(d.C)} vehicle-seconds`})}
function onConflictXAI(c,w,l,why,est){xai({icon:'⚖',title:`AI PRIORITY DECISION · ${c.n.code}`,tone:'#d92d20',cause:`Ambulance ${w.amb} score ${w.score} (${w.prio}) vs Ambulance ${l.amb} score ${l.score} (${l.prio}) on crossing approaches`,decision:`Ambulance ${w.amb} receives priority (${why})`,action:`${l.amb} held at red ≈${est} s; yellow + all-red between the two greens`,result:'No conflicting emergency greens'});focusTab('prio')}

/* ---- Banners on the map ---- */
let bannerObj=null;
function showBanner(kind,title,lines,secs){bannerObj={kind,title,lines,t:simT,until:simT+((secs||6)+3)*Math.max(2,mult)}}

/* ---- Communication simulator (UI packets) ---- */
const CNODES=[['🚑','AMBULANCE GPS'],['📡','EMERGENCY REQUEST'],['🧠','AI DECISION ENGINE'],['🗺','ROUTE / ETA ENGINE'],['🚦','SIGNAL CONTROLLER'],['🚗','TRAFFIC RESPONSE'],['🏥','HOSPITAL']];
let pkLast={};
function packet(from,to,label,cls){if(typeof replay!=='undefined'&&replay)return;const k=from+'-'+to;const now=performance.now();if(pkLast[k]&&now-pkLast[k]<450)return;pkLast[k]=now;
 if(!Net.online&&from<=1&&to>=1)cls='bad';
 const box=$('comm'),A=$('cn'+from),B=$('cn'+to);if(!box||!A||!B||box.offsetParent===null)return;const bb=box.getBoundingClientRect(),ra=A.getBoundingClientRect(),rb=B.getBoundingClientRect();
 const p=document.createElement('div');p.className='pk '+(cls||'');p.textContent=(cls==='bad'&&!Net.online?'✕ ':'')+label;p.style.top=(ra.top-bb.top+ra.height-8)+'px';p.style.left=(ra.left-bb.left+ra.width/2)+'px';box.appendChild(p);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{p.style.left=(cls==='bad'&&!Net.online?(ra.left-bb.left+ra.width+4):(rb.left-bb.left+rb.width/2))+'px';p.style.opacity='1'}));setTimeout(()=>{p.style.opacity='0'},950);setTimeout(()=>p.remove(),1400);
 A.classList.add('tx');B.classList.add('rx');setTimeout(()=>{A.classList.remove('tx');B.classList.remove('rx')},900)}
function cnMsg(i,msg,cls){const el=$('cnm'+i);if(el)el.textContent=msg;const n=$('cn'+i);if(n&&cls){n.classList.remove('grn','bad');n.classList.add(cls);setTimeout(()=>n.classList.remove(cls),1600)}}
const OLD2NEW=[0,2,3,4,5];
function pipe(i,msg,cls){const ni=OLD2NEW[i];cnMsg(ni,msg,cls==='bad'?'bad':cls==='grn'?'grn':null);if(!cls)return;
 const lab=i===0?'GPS UPDATE':i===1?(/auth/i.test(msg)?'AUTH TOKEN':/request|accept|reject/i.test(msg)?'EMERGENCY REQUEST':'ETA UPDATE'):i===2?'ROUTE UPDATE':i===3?'SIGNAL REQUEST':'PHASE CHANGE';
 if(i===0)packet(0,1,lab,cls==='bad'?'bad':'');else if(i===1){packet(0,1,lab,cls==='bad'?'bad':'');setTimeout(()=>packet(1,2,lab,cls==='bad'?'bad':''),350)}else packet(ni-1,ni,lab,cls==='bad'?'bad':cls==='grn'?'grn':'')}
function commReset(){const box=$('comm');box.innerHTML=CNODES.map((c,i)=>`<div class="cn" id="cn${i}"><div class="ic">${c[0]}</div><b>${c[1]}</b><div id="cnm${i}">${['Waiting for emergency','Listening (authenticated)','Idle','Idle','Normal timing','Normal flow','Standby'][i]}</div></div>`).join('')+'<div class="commcap">Emergency communication chain: simulated data packets (GPS UPDATE, AUTH TOKEN, ROUTE UPDATE, SIGNAL REQUEST, CLEARANCE CMD, PRE-ALERT…). In a real deployment each arrow is a secure link (telematics, city traffic-management network or V2X).</div>'}

/* ---- Network failure / restore visual hooks ---- */
{const nf=Net.fail.bind(Net),nr=Net.restore.bind(Net);
 Net.fail=function(){if(!this.online)return;nf();showBanner('bad','⚠ COMMUNICATION LOST',['AMBULANCE → GPS ✕ CENTRAL SERVER','✓ Last valid route retained','✓ Current signal phase completed safely','✓ Unsafe remote commands blocked','✓ Local signal timing restored'],9);cnMsg(1,'COMMUNICATION LOST','bad');
  xai({icon:'⚠',title:'COMMUNICATION LOST · SAFE FALLBACK',tone:'#b42318',cause:'No heartbeat from the central server (simulated link failure)',decision:'Enter safe fallback, never hold emergency greens blindly',action:'Ambulance keeps last valid route; controllers finish current phase, block remote commands, run local timing',result:'Safe operation without the network'})};
 Net.restore=function(){if(this.online)return;nr();showBanner('ok','NETWORK RESTORED ✓',['Route synchronization restored','Signal coordination resumed','Green-wave requests re-sent'],6);cnMsg(1,'Link restored','grn');
  xai({icon:'📡',title:'NETWORK RESTORED',tone:'#12a150',cause:'Heartbeat back from the central server',decision:'Resynchronize route and signal plans',action:'Priority requests for upcoming junctions re-sent',result:'Green-wave coordination resumed'})}}

/* ---- What-if simulator ---- */
const WI=[['closure','🚧','Road closure','Close the road after the next junction'],['heavy','🚗','Heavy traffic','Congestion builds around the next junction'],['accident','💥','Accident','Accident blocks a lane ahead'],['signal','🚦','Signal failure','Upcoming signal goes offline'],['network','📡','Network failure','Central link lost for ~14 s'],['hospital','🏥','Hospital unavailable','Destination ED becomes unavailable'],['second','🚑','Second ambulance','Another emergency crosses the route'],['spike','⚠','Sudden traffic spike','Traffic ahead ramps 48% → 91%']];
const WhatIf={netT:null,pending:null,result:null,
 run(kind){const a=ambs[0];const act=a&&a.state==='enroute';if(!act){log('sys','What-if needs an active mission: create an emergency first');showBanner('info','Create an emergency first',['What-if events act on a live mission'],4);return null}
  const n=a.route.nodes;const before=n.slice(a.ei);let res=null;
  const pickEdge=()=>{for(let i=a.ei+1;i<=n.length-3;i++){const e=edgeBetween(n[i],n[i+1]);if(!e.closed&&nodes[n[i]].type==='J'&&nodes[n[i+1]].type==='J')return{e,a:n[i],b:n[i+1]}}return null};
  switch(kind){
   case 'closure':{const f=pickEdge();if(!f)return this.none(kind);f.e.closed=true;log('traffic',`🚧 Road closure: ${f.e.road} ${nodes[f.a].code} ↔ ${nodes[f.b].code} closed (simulated barricade)`);this.ghostDetour();a.lastRR=-9;res={title:'ROAD CLOSURE',ev:`${nodes[f.a].code} → ${nodes[f.b].code} CLOSED`};
    xai({icon:'🚧',title:'ROAD CLOSED',tone:'#b42318',cause:`${f.e.road} ${nodes[f.a].code} ↔ ${nodes[f.b].code} closed`,decision:'Current route becomes impassable',action:'Route recalculated without the closed road',result:'See ROUTE CHANGED'});break}
   case 'heavy':{const J=nodes[n[a.ei+1]];let cnt=0;for(const e of edges){if(nodes[e.a].type!=='J'||nodes[e.b].type!=='J')continue;const mx=(nodes[e.a].x+nodes[e.b].x)/2,my=(nodes[e.a].y+nodes[e.b].y)/2;if(Math.hypot(mx-J.x,my-J.y)<330&&e!==edgeBetween(n[a.ei],n[a.ei+1])){TrafficEngine.addEvent(e,{peak:.38,rise:25});cnt++}}
    log('traffic',`Heavy traffic building around ${J.code}: ${cnt} roads ramping up (simulated)`);a.lastRR=-9;res={title:'HEAVY TRAFFIC',ev:`${cnt} roads around ${J.code} congested`};break}
   case 'accident':{const f=pickEdge();if(!f)return this.none(kind);f.e.acc={t:simT,from:f.a,to:f.b};TrafficEngine.addEvent(f.e,{peak:.6,rise:8});spawnJam(f.e,f.a,f.b);log('traffic',`💥 Accident reported on ${f.e.road} (${nodes[f.a].code} → ${nodes[f.b].code}): lane blocked, queue forming`);a.lastRR=-9;res={title:'ACCIDENT',ev:`Accident on ${f.e.road} ${nodes[f.a].code} → ${nodes[f.b].code}`};break}
   case 'signal':{let j=null;for(let k=a.ei+2;k<=n.length-2;k++){if(nodes[n[k]].type==='J'){j=n[k];break}}if(j==null&&a.ei+1<=n.length-2)j=n[a.ei+1];if(j==null)return this.none(kind);const c=ctrls[j];c.failed=true;c.req=[];c.cur=null;c.conf=null;c.setMode(0);delete a.jrec[j];
    log('sig',`🚦 Signal failure at ${nodes[j].code}: controller offline, lights flashing amber (simulated)`);a.lastRR=-9;res={title:'SIGNAL FAILURE',ev:`${nodes[j].code} signal offline`};
    xai({icon:'🚦',title:`SIGNAL FAILURE · ${nodes[j].code}`,tone:'#c97f00',cause:`${nodes[j].code} controller offline (flashing amber)`,decision:'Cannot preempt there: add a 25 s crossing penalty in routing',action:'Route re-evaluated; if kept, cautious crossing + traffic-police assist (simulated)',result:'Avoid or cross safely'});break}
   case 'network':{Net.fail();this.netT=simT;res={title:'NETWORK FAILURE',ev:'Central link lost'};break}
   case 'hospital':{const h=HOSP[a.hosp];h.closedNow=true;log('hosp',`🏥 ${h.name}: emergency department temporarily unavailable (simulated)`);const N=n[Math.min(a.ei+1,n.length-1)];const rc=recommend(N,mission.etype,n[a.ei],a);recInfo=rc;
    if(rc.best){a.pendingDest=rc.best.i;a.lastRR=-9;xai({icon:'🏥',title:'HOSPITAL CHANGED',tone:'#db2777',cause:`${h.name}: emergency capacity became unavailable`,decision:`Divert to ${rc.best.h.name}`,action:'Route recalculated; new hospital pre-alerted with live vitals',result:`New ETA ≈ ${fmt(rc.best.eta)} from ${nodes[N].code||'here'}`});packet(2,6,'PRE-ALERT');showBanner('warn','🏥 HOSPITAL CHANGED',[`${h.name} unavailable`,`AI diverts to ${rc.best.h.name}`],6);focusTab('hosp')}
    res={title:'HOSPITAL UNAVAILABLE',ev:`${h.name} unavailable`};break}
   case 'second':{const r=addSecond();if(!r)return this.none(kind);res={title:'SECOND AMBULANCE',ev:`Ambulance ${r.B.id} approaching ${nodes[r.J].code}`,J:r.J};focusTab('fleet');break}
   case 'spike':{const f=pickEdge();if(!f)return this.none(kind);const now=f.e.cong;const oldEta=simT-a.t0+emRemaining(a);TrafficEngine.addEvent(f.e,{peak:Math.max(.25,.93-f.e.base),rise:30});const ib=n.indexOf(f.b);if(ib+1<=n.length-2){const e2=edgeBetween(f.b,n[ib+1]);TrafficEngine.addEvent(e2,{peak:Math.max(.2,.8-e2.base),rise:40})}spawnJam(f.e,f.a,f.b);refreshCong();
    const g=geomOf(n[a.ei],n[a.ei+1]);const toN=Math.max(0,g.L-R-a.s)*M/(VA_MS*(1-ck()*edgeBetween(n[a.ei],n[a.ei+1]).cong));const predEta=simT-a.t0+toN+pathTimeP(n.slice(a.ei+1),a.route.endS,0,toN);const p60=Pred.predict(f.e,60);
    log('traffic',`⚠ Traffic spike detected at ${nodes[f.b].code}: ${f.e.road} ${Math.round(now*100)}% → predicted ${Math.round(p60*100)}% in 60 s`);log('ai',`Current route ETA ${fmt(oldEta)} → ${fmt(predEta)} if unchanged`);
    showBanner('warn','⚠ TRAFFIC SPIKE DETECTED',[`${nodes[f.a].code} → ${nodes[f.b].code} (${f.e.road}): traffic ${Math.round(now*100)}% → ${Math.round(p60*100)}% predicted`,`Current route ETA: ${fmt(oldEta)} → ${fmt(predEta)}`,'🧠 AI REROUTING…'],5);
    xai({icon:'⚠',title:'TRAFFIC SPIKE DETECTED',tone:'#c97f00',cause:`${f.e.road}: ${Math.round(now*100)}% now → ${Math.round(p60*100)}% predicted in 60 s`,decision:'Recalculate route with predicted costs',action:'Compare current route with alternatives',result:`Unchanged route ETA would be ${fmt(predEta)} (was ${fmt(oldEta)})`});
    a.lastRR=-9;res={title:'TRAFFIC SPIKE',ev:`${f.e.road} ${Math.round(now*100)}% → ${Math.round(p60*100)}%`,e:f.e,a:f.a,b:f.b};focusTab('pred');break}}
  if(res){this.pending={t:simT+3.5,kind,before,res};this.result=null;packet(2,3,'ROUTE UPDATE')}return res},
 tick(){if(this.netT!=null&&simT-this.netT>14){Net.restore();this.netT=null;updButtons()}
  if(this.pending&&simT>=this.pending.t){const a=ambs[0];const p=this.pending;this.pending=null;if(!a||!a.route)return;const after=a.route.nodes.slice(a.ei);const changed=after.filter(j=>nodes[j].type==='J').join()!==p.before.filter(j=>nodes[j].type==='J').join();
   showBanner('ok','✓ AI ADAPTATION COMPLETE',[`${p.res.title}: ${p.res.ev}`,`Before: ${routeCodes(p.before)}`,`After:  ${routeCodes(after)}${changed?'':'  (no route change needed)'}`],7);log('ai',`AI adaptation complete (${p.res.title.toLowerCase()}): ${changed?'route updated':'route unchanged'}`);this.result={...p,after,changed}}},
 ghostDetour(){for(const G of ghosts){if(G.done)continue;const n=G.route.nodes;let bad=false;for(let i=G.ei+1;i<n.length-1;i++)if(edgeBetween(n[i],n[i+1]).closed)bad=true;if(!bad||G.ei+1>n.length-2)continue;const N=n[G.ei+1];const r=bestRoute(N,G.hosp,{len:true,noBack:n[G.ei]});if(r)G.route={nodes:n.slice(0,G.ei+1).concat(r.nodes),endS:r.endS}}},
 none(k){log('sys',`What-if "${k}" skipped: not enough route left ahead`);showBanner('info','What-if skipped',['Not enough route left ahead of the ambulance'],4);return null}};


/* ---- FleetCoordinator: several ambulances tracked & deconflicted ---- */
let walkers=[];
function spawnWalkers(m){walkers=[];const COLS=['#475569','#7c3aed','#0f766e','#b45309','#be123c','#1d4ed8','#334155'];for(let i=0;i<m;i++){const e=edges[Math.floor(rnd()*edges.length)];const d=rnd()<.5;const f=d?e.a:e.b,t=d?e.b:e.a;const g=geomOf(f,t);walkers.push({f,t,s:R+rnd()*Math.max(1,g.L-2*R),spd:1.5+rnd()*1.3,side:rnd()<.5?1:-1,c:i%COLS.length,x:0,y:0})}}
function updWalkers(dt){for(const w of walkers){let g=geomOf(w.f,w.t);w.s+=w.spd*dt;if(w.s>g.L-R-4){const nx=nodes[w.t].type==='J'?adj[w.t].filter(o=>o.to!==w.f):[];if(!nx.length){const e=edges[Math.floor(rnd()*edges.length)];w.f=e.a;w.t=e.b;w.s=R+4}else{const o=nx[Math.floor(rnd()*nx.length)];w.f=w.t;w.t=o.to;w.s=R+4}g=geomOf(w.f,w.t)}const p=lanePt(g,w.s,31*w.side);w.x=p.x;w.y=p.y}}
function applyAlt(a,alt,reason){const n=a.route.nodes;const newNodes=n.slice(0,a.ei+1).concat(alt.nodes),newSet=new Set(newNodes.slice(a.ei+1));const cancelled=[];
 for(const j of n.slice(a.ei+2)){if(!newSet.has(j)&&a.jrec[j]){if(a.jrec[j].st==='REQUESTED'){Net.send(j,{type:'CANCEL',amb:a.id},.3);cancelled.push(nodes[j].code)}delete a.jrec[j]}}
 const old=n.slice();a.route={nodes:newNodes,endS:alt.endS};a.reroutes.push({t:simT,from:old,to:newNodes.slice(),reason,saved:0,oldEta:NaN,newEta:simT-a.t0+emRemaining(a),cancelled});return cancelled}
const Fleet={log:[],marks:[],done:new Set(),last:-9,reset(){this.log=[];this.marks=[];this.done=new Set();this.last=-9},
 tick(){if(simT-this.last<1)return;this.last=simT;this.marks=[];const act=ambs.filter(a=>a.state==='enroute'&&a.ups);
  for(let i=0;i<act.length;i++)for(let k=i+1;k<act.length;k++){const a=act[i],b=act[k];
   for(const x of a.ups.slice(0,4))for(const y of b.ups.slice(0,4)){if(x.node!==y.node)continue;const ax=edgeBetween(a.route.nodes[x.k-1],x.node).axis,bx=edgeBetween(b.route.nodes[y.k-1],y.node).axis;
    if(ax===bx||Math.abs(x.eta-y.eta)>18||Math.min(x.eta,y.eta)>150)continue;
    const sa=prioScore(a,x.eta).score,sb=prioScore(b,y.eta).score;const W=sa>=sb?[a,x,sa]:[b,y,sb],L=sa>=sb?[b,y,sb]:[a,x,sa];
    this.marks.push({j:x.node,w:W[0].id,l:L[0].id,ws:W[2],ls:L[2],wc:W[0].color,lc:L[0].color,wx:W[0].x,wy:W[0].y,lx:L[0].x,ly:L[0].y,eta:Math.min(x.eta,y.eta)});
    const key=[a.id,b.id].sort().join('')+':'+x.node;if(this.done.has(key))continue;this.done.add(key);this.resolve(W,L,x.node)}}},
 resolve(W,L,j){const [w,wu,ws]=W,[l,lu,ls]=L;const J=nodes[j];const n=l.route.nodes;let how,rer=false;
  if(l.mode!=='turn'&&n.indexOf(j)>l.ei+1){const N=n[l.ei+1],P=n[l.ei];const g=geomOf(P,N),toN=Math.max(0,g.L-R-l.s)*M/(VA_MS*l.vfac*(1-ck()*edgeBetween(P,N).cong));const cur=pathTimeP(n.slice(l.ei+1),l.route.endS,0,toN);const alt=bestRoute(N,l.hosp,{noBack:P,h0:toN,ban:new Set([j])});
   if(alt&&isFinite(cur)&&alt.cost<=cur+12){const c=applyAlt(l,alt,`Fleet deconfliction: avoid ${J.code} (Ambulance ${w.id} has priority there)`);rer=true;how=`Ambulance ${l.id} rerouted around ${J.code} via ${routeCodes(alt.nodes)} (${alt.cost>cur?'+'+Math.round(alt.cost-cur)+' s':'no time lost'})${c.length?'; old requests cancelled at '+c.join(', '):''}`}}
  const hold=Math.max(0,Math.round(wu.eta+7-lu.eta));if(!rer)how=`Sequenced crossing at ${J.code}: Ambulance ${w.id} first, ${l.id} held ≈${hold} s with yellow + all-red between the greens`;
  log('fleet',`🚑 Fleet coordination: predicted conflict at ${J.code} in ${Math.round(Math.min(wu.eta,lu.eta))} s, ${w.id} (score ${ws}) vs ${l.id} (score ${ls}) → ${how}`);
  xai({icon:'🚑',title:`FLEET COORDINATION · ${J.code}`,tone:'#0891b2',cause:`Ambulances ${w.id} and ${l.id} predicted to reach ${J.code} within ${Math.round(Math.abs(wu.eta-lu.eta))} s of each other on crossing roads`,decision:`${w.id} keeps priority (score ${ws} vs ${ls})`,action:how,result:rer?'Conflict avoided before it happens':'Both served safely, never conflicting greens'});
  showBanner('info','🚑 FLEET COORDINATION',[`Predicted conflict at ${J.code} in ${Math.round(Math.min(wu.eta,lu.eta))} s`,`Ambulance ${w.id} (score ${ws}) vs ${l.id} (score ${ls})`,how],6);
  this.log.unshift({t:simT,code:J.code,w:w.id,l:l.id,ws,ls,how,rer,wc:w.color,lc:l.color});packet(2,4,'FLEET PLAN');focusTab('fleet')}};
const DSITES=[19,15,9,16,14,0];
function dispatchAmb(site,etype,sev,onset){const id=['C','D','E','B'].find(x=>!ambs.some(a=>a.id===x));if(!id||!ambs.length)return null;
 if(site==null){const busy=new Set(ambs.map(a=>a.route?a.route.nodes[a.ei]:-1));const opts=DSITES.filter(j=>!busy.has(j));site=opts[Math.floor(rnd()*opts.length)]??DSITES[0]}
 if(!etype)etype=['Trauma','Cardiac','General','Stroke'][Math.floor(rnd()*4)];if(!sev)sev=rnd()<.3?'Critical':rnd()<.7?'Serious':'Stable';
 const a=makeAmb(id,AMB_VID[id],sev,AMB_COL[id]);a.pat=makePatient(etype,sev,onset||8+Math.floor(rnd()*15));a.prio=clsOf(a.pat.acuity);a.tReq=simT;
 const rc=recommend(site,etype,undefined,a);if(!rc.best)return null;a.hosp=rc.best.i;const plan=RouteEngine.plan(site,a.hosp,{startS:R});const r=plan.sel;if(!r)return null;
 a.route={nodes:r.nodes.slice(),endS:r.endS};a.ei=0;a.s=R;placeAmb(a);a.init={nodes:r.nodes.slice(),endS:r.endS,startS:R};a.first=a.init.nodes.slice();a.state='enroute';a.t0=simT;ambs.push(a);authenticate(a,'');
 log('sys',`🚨 New emergency: Ambulance ${id} (${a.vid}) dispatched to a ${etype} case (${a.prio}) at ${nodes[site].code} ${nodes[site].name}`);
 log('hosp',`Ambulance ${id} → ${rc.best.h.name} (ETA ${fmt(r.eta)}): ${rc.reason.replace(/<[^>]+>/g,'')}`);
 xai({icon:'🏥',title:`AI HOSPITAL DECISION · AMBULANCE ${id}`,tone:'#db2777',cause:`${etype} case (${a.prio}); ${ambs.filter(x=>x!==a&&x.state!=='arrived').length} other ambulance(s) already heading to hospitals`,decision:rc.best.h.name,action:`Route ${r.label} ${routeCodes(r.nodes)}; green wave planned`,result:rc.best.inflow?'':`Load balanced across hospitals · ETA ${fmt(r.eta)}`});
 showBanner('bad',`🚨 AMBULANCE ${id} DISPATCHED`,[`${etype} · ${a.prio} at ${nodes[site].code} ${nodes[site].name}`,`AI hospital: ${rc.best.h.name} · ETA ${fmt(r.eta)}`,`${ambs.filter(x=>x.state==='enroute').length} ambulances now tracked simultaneously`],6);packet(0,1,'EMERGENCY REQUEST');
 return a}


function motionOf(a,ups){if(a.state==='arrived')return{motion:'ARRIVED',mcol:'#12a150',issue:`At ${HOSP[a.hosp].name}`};if(a.state!=='enroute')return{motion:'READY',mcol:'#64748b',issue:''};
 const n=a.route.nodes;const e=edgeBetween(n[a.ei],n[a.ei+1]);const vn=VA*a.vfac;const r=a.v/vn;let motion,mcol;const nx=ups.find(u=>!(a.mode==='turn'&&u.node===n[a.ei+1]));const c=nx?ctrls[nx.node]:null;const code=nx?nodes[nx.node].code:'';
 if(a.blocked&&a.v<.3){motion='BLOCKED · QUEUE AHEAD';mcol='#d92d20'}else if(a.waiting){const held=c&&c.conf&&c.conf.l===a.id&&c.cur!==a.id;motion=held?`HELD · ${c.conf.w} HAS PRIORITY`:!Net.online?'STOPPED · LOCAL TIMING':'STOPPED AT SIGNAL';mcol='#d92d20'}
 else if(a.mode==='turn'){motion=`CROSSING ${nodes[n[a.ei+1]].code}`;mcol='#12a150'}
 else if(r>.78){motion='MOVING FAST';mcol='#12a150'}else if(r>.45){motion='MOVING';mcol='#1f6feb'}else{motion='SLOWING';mcol='#c97f00'}
 const iss=[];const fm=Fleet.marks.find(m=>m.w===a.id||m.l===a.id);
 if(fm)iss.push(`⚠ predicted conflict at ${nodes[fm.j].code} (${fm.w===a.id?'priority':'yields to '+fm.w})`);
 if(!Net.online)iss.push('📡 network lost, last route kept');
 if(c&&c.failed)iss.push(`🚦 signal ${code} offline ahead`);
 if(c&&c.mode===3&&c.cur===a.id)iss.push(`🟢 emergency green at ${code}`);else if(c&&c.mode===2&&c.cur===a.id)iss.push(`🟡 ${code} clearing for ${a.id}`);else if(c&&c.mode===1&&c.req.some(q=>q.amb===a.id))iss.push(`⏱ green at ${code} in ~${Math.max(0,Math.round(c.dueIn()+5))} s`);
 else if(nx&&a.jrec[nx.node]&&a.jrec[nx.node].dec&&a.jrec[nx.node].dec.kind==='NATURAL')iss.push(`🟢 natural green at ${code}`);
 if(e&&e.cong>.7)iss.push(`🚗 heavy traffic (${Math.round(e.cong*100)}%)`);else if(e&&e.cong>.5&&r<=.6)iss.push(`🚗 busy road (${Math.round(e.cong*100)}%)`);
 if(a.reroutes.length&&simT-a.reroutes[a.reroutes.length-1].t<25)iss.push('🔀 just rerouted');
 if(a.visQ&&a.visQ.q>=5)iss.push(`🎥 queue of ${a.visQ.q} ahead`);
 return{motion,mcol,issue:iss.slice(0,2).join(' · ')||(nx?`next ${code} in ${Math.round(nx.eta)} s`:'final approach')}}
/* ---- extra per-ambulance metrics (snapshot-safe) ---- */
const DIRF={N:'North',NE:'North-East',E:'East',SE:'South-East',S:'South',SW:'South-West',W:'West',NW:'North-West'};
function extraMetrics(a,ups){const n=a.route.nodes;const en=a.state==='enroute';
 const rstat=a.state==='arrived'?'ARRIVED':a.state==='ready'?'PLANNED':a.waiting?(Net.online?'HELD AT SIGNAL':'WAITING (LOCAL TIMING)'):a.reroutes.length&&simT-a.reroutes[a.reroutes.length-1].t<40?'REROUTED · NEW GREEN WAVE':'ON OPTIMAL ROUTE';
 const ps=en?prioScore(a,(ups[0]||{eta:60}).eta):{score:0,parts:{}};
 const u=en?(ups.find(x=>{const c=ctrls[x.node];return c.cur===a.id||c.req.some(r=>r.amb===a.id)})||ups[0]):null;let sm=null;
 if(u){const c=ctrls[u.node];const axis=edgeBetween(n[u.k-1],u.node).axis;const cross=axis==='V'?'H':'V';const gp=axis==='V'?0:3;let stage=0;
  if(c.failed)stage=-1;else if(c.mode===1)stage=1;else if(c.mode===2)stage=(c.phase===1||c.phase===4)?2:(c.phase===2||c.phase===5)?3:1;else if(c.mode===3&&c.cur===a.id)stage=4;else if(c.mode===4)stage=5;else if(c.mode===5)stage=6;
  const rival=!!(c.conf&&c.conf.w!==a.id&&!c.conf.resolved);const arBefore=gp===0?5:2;
  const checks=[['Conflicting traffic stopped',c.light(cross)==='R'&&(c.phase===arBefore||c.phase===gp)],['Pedestrian crossing checked',!pedsOn(u.node,axis)],['Opposing direction cleared',c.phase===gp||(c.phase===arBefore&&c.t<1)],['Emergency request authenticated',!!(a.auth&&a.auth.ok)],['No conflicting emergency priority',!rival]];
  sm={code:nodes[u.node].code,name:nodes[u.node].name,stage,failed:c.failed,checks,safe:checks.every(x=>x[1]),eta:u.eta,requested:!!c.req.find(r=>r.amb===a.id),dueIn:c.mode===1?Math.max(0,c.dueIn()):null,dec:a.jrec[u.node]&&a.jrec[u.node].dec?a.jrec[u.node].dec.kind:null,light:c.light(axis)}}
 return{rstat,score:ps.score,sparts:ps.parts,sm,dirFull:DIRF[GPS.read(a).dir]||'',...motionOf(a,ups),prog:a.state==='arrived'?1:en?clamp((a.odo||0)/Math.max(1,(a.odo||0)+remLen(a)),0,1):0,etype:a.pat?a.pat.cond:''}}
