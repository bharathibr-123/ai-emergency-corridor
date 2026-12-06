'use strict';
/* ================= 8. AMBULANCES + CORRIDOR MANAGER ================= */
function makeAmb(id,vid,prio,color){return{id,vid,prio,color,route:null,ei:0,s:R,v:0,mode:'road',tr:null,state:'ready',hosp:0,jrec:{},t0:simT,init:null,first:null,reroutes:[],waits:{},auth:null,vfac:1,lastRR:0,lastGps:-9,x:0,y:0,ang:0,ups:[],lastPassed:null,alerted:false,waiting:false,start:null}}
function placeAmb(a){const n=a.route.nodes,g=geomOf(n[a.ei],n[a.ei+1]),p=lanePt(g,a.s,8);a.x=p.x;a.y=p.y;a.ang=g.ang}
function upcoming(a){
 const n=a.route.nodes,out=[];if(a.state!=='enroute'&&a.state!=='ready')return out;
 const e0=edgeBetween(n[a.ei],n[a.ei+1]),g=geomOf(n[a.ei],n[a.ei+1]);
 let d=a.mode==='turn'?0:g.L-a.s;let t=(a.mode==='turn'?0:Math.max(0,g.L-R-a.s))*M/(VA_MS*a.vfac*(1-ck()*e0.cong));
 for(let k=a.ei+1;k<=n.length-2;k++){if(k>a.ei+1){const e=edgeBetween(n[k-1],n[k]);d+=e.len;t+=JC_EM+edgeTime(e,'em',a.vfac)}out.push({k,node:n[k],dpx:d,dm:d*M,eta:t})}
 return out}
function activation(a,k){const n=a.route.nodes,e=edgeBetween(n[k-1],n[k]),uu=(a.ups||[]).find(x=>x.k===k),c=Math.max(e.cong,Pred.predict(e,Math.min(90,uu?uu.eta:30))),J=nodes[n[k]];const lq=approachQ(a,n[k]).st,q=Math.max(Math.round(c*16),lq),qT=Math.round(q*Flush.hd(n[k])),clr=5,cx=4*J.complex,link=1,lead=link+clr+qT+cx;const d=clamp(Math.round(VA_MS*lead*2/10)*10,300,1400);const lvl=lvlName(c);
 return{d,lvl,reason:`${lvl} traffic (${Math.round(c*100)}% predicted at arrival): queue ≈${q} veh → ${qT} s + clearance ${clr} s + junction ${cx.toFixed(1)} s + link ${link} s = ${lead.toFixed(1)} s lead × 15.3 m/s × 2 safety`}}
const DLBL={NATURAL:'NATURAL GREEN',SOFT:'GREEN EXTENSION',FULL:'JIT PREEMPTION',DEFER:'DEFERRED'};
const DCOL={NATURAL:'#0e9f9a',SOFT:'#1f6feb',FULL:'#12a150',DEFER:'#94a3b8'};
function corridorTick(a){
 if(a.state!=='enroute'||!a.auth||!a.auth.ok)return;
 const ups=upcoming(a);a.ups=ups;
 for(const u of ups.slice(0,3)){
  let r=a.jrec[u.node];if(!r)r=a.jrec[u.node]={node:u.node,st:'PENDING',firstEta:u.eta,firstGap:u.k-a.ei-1};
  const act=activation(a,u.k);r.act=act;r.dm=u.dm;r.eta=u.eta;const J=nodes[u.node];
  if(r.st==='PASSED'||u.dm>act.d)continue;
  const d=decide(a,u);r.dec=d;const wants=d.kind==='FULL'||d.kind==='SOFT';
  if(r.st==='PENDING'){r.st='MONITOR';recordDecision(a,J,d,false);
   log('dec',`${J.code} decision for Ambulance ${a.id}: ${DLBL[d.kind]}. ${d.why}. Patient ${Math.round(d.B)} s × K ${d.K} × w ${d.w.toFixed(2)} = ${Math.round(d.V)} vs city cost ${Math.round(d.C)} vehicle-seconds`);
   pipe(2,`${J.code}: ${DLBL[d.kind]} (${Math.round(d.V)} vs ${Math.round(d.C)})`,'act')}
  else if(r.st==='MONITOR'&&wants&&r.lastKind&&r.lastKind!==d.kind&&!r.upLogged){r.upLogged=true;recordDecision(a,J,d,true);log('dec',`${J.code}: prediction changed → upgraded to ${DLBL[d.kind]} (${d.why})`)}
  r.lastKind=r.lastKind||d.kind;
  if(r.st==='MONITOR'&&wants){
   if(Net.online){const axis=edgeBetween(a.route.nodes[u.k-1],u.node).axis;r.st='REQUESTED';r.axis=axis;r.lost=false;
    Net.send(u.node,{type:'REQ',amb:a.id,axis,eta:u.eta,prio:a.prio,lead:d.lead,kind:d.kind,score:prioScore(a,u.eta).score});
    log('comm',`Priority request sent → ${J.code} signal controller (green wanted ${Math.round(d.lead)} s before arrival)`);
    commFx.push({amb:a.id,j:u.node,t0:performance.now(),ok:true});pipeSeq(a,J,u,act);
   }else if(!r.lost){r.lost=true;log('net',`${J.code}: priority request not sent, link down. Ambulance ${a.id} continues on last valid route`);commFx.push({amb:a.id,j:u.node,t0:performance.now(),ok:false})}
  }else if(r.st==='REQUESTED'&&Net.online){const q=ctrls[u.node].req.find(x=>x.amb===a.id);if(q){q.eta=u.eta;q.prio=a.prio;q.lead=d.lead;q.score=prioScore(a,u.eta).score}}
 }}
function recordDecision(a,J,d,upg){a.decs=a.decs||[];const ex=a.decs.find(x=>x.code===J.code);const rec={code:J.code,name:J.name,kind:d.kind,B:d.B,V:d.V,C:d.C,K:d.K,w:d.w,why:d.why,upg};if(ex)Object.assign(ex,rec);else a.decs.push(rec);xaiDecision(a,J,d,upg)}
function startTurn(a){const n=a.route.nodes;a.tr=mkTurn(geomOf(n[a.ei],n[a.ei+1]),geomOf(n[a.ei+1],n[a.ei+2]),8,8);a.mode='turn'}
function onPassed(a,node){
 const J=nodes[node];if(J.type!=='J')return;const r=a.jrec[node];
 if(r){r.st='PASSED';if(Net.online)Net.send(node,{type:'PASS',amb:a.id},.3)}
 a.lastPassed=node;if(a.lockJ===node)a.lockJ=null;log('sig',`Ambulance ${a.id} passed ${J.code} ${J.name}`);
 const w=a.waits[node];if(w>.8){const cf=conflicts.find(c=>c.j===node&&c.l.amb===a.id);log(cf?'conf':Net.online?'sig':'net',`Ambulance ${a.id} waited ${Math.round(w)} s at ${J.code}${cf?` (conflict hold: Ambulance ${cf.w.amb} had priority, then safe clearance)`:Net.online?'':' (local fixed timing while link was down)'}`)}
}
// does any vehicle still turning through junction `to` have a remaining path that crosses the ambulance's planned path?
function boxConflict(a,from,to,next){if(next==null)return false;const key=from+'>'+to+'>'+next;if(a.bcKey!==key){a.bcKey=key;const tr=mkTurn(geomOf(from,to),geomOf(to,next),8,8);a.bcPts=[];for(let u=0;u<=1.001;u+=.125)a.bcPts.push(bez(tr,u))}
 for(const v of veh){if(v.mode!=='turn'||v.to!==to||!v.tr)continue;if(v.from===from&&v.next===next)continue;for(let u=Math.max(0,v.tr.u-.05);u<=1.001;u+=.125){const q=bez(v.tr,Math.min(1,u));for(const p of a.bcPts)if(Math.abs(p.x-q.x)<9.5&&Math.abs(p.y-q.y)<9.5)return true}}return false}
function updAmb(a,dt){
 if(a.state==='arrived'){a.arrT+=dt;const h=HOSP[a.hosp],p=Math.min(1,a.arrT/2);a.x=a.ax0+(h.door.x-a.ax0)*p;a.y=a.ay0+(h.door.y-a.ay0)*p;a.v=0;return}
 const n=a.route.nodes;
 if(a.mode==='turn'){const e2=edgeBetween(n[a.ei+1],n[a.ei+2]);const vt=VA*a.vfac*(1-ck()*e2.cong)*2.4;a.v=Math.max(vt*.6,Math.min(vt,a.v+3*dt));a.tr.u+=a.v*dt/a.tr.len;
  if(a.tr.u>=1){a.ei++;a.mode='road';a.s=R;a.tr=null;onPassed(a,n[a.ei])}else{const p=bez(a.tr,a.tr.u);a.x=p.x;a.y=p.y;a.ang=p.a;return}}
 const from=n[a.ei],to=n[a.ei+1],e=edgeBetween(from,to),g=geomOf(from,to),last=a.ei===n.length-2;
 if(!a.spawnClr){a.spawnClr=true;if(a.s<R+14&&g.L>R*2+40)a.s=R+14;for(const v of veh)if(v.mode==='road'&&((v.from===from&&v.to===to&&Math.abs(v.s-a.s)<24)||(v.from===to&&v.to===from&&Math.abs(g.L-v.s-a.s)<24))){v.off=v.lane?28:22;v.v=0;v.yT=simT+3}}
 const vNom=VA*a.vfac*RAINF*(1-ck()*e.cong);let target=vNom,stopD=Infinity,hard=false;
 if(last)stopD=a.route.endS-a.s;
 else if(nodes[to].type==='J'){const L=ctrls[to].light(e.axis);const dS=(g.L-STOP)-(a.s+9);if(L==='F'){if(dS<45&&dS>-30)target=Math.min(target,vNom*.4)}else if(L!=='G'&&dS>-4&&!(L==='Y'&&dS<a.v*1.3)){stopD=Math.max(0,dS);hard=dS>=0}}
 a.boxWait=false;if(!last&&nodes[to].type==='J'&&ctrls[to].light(e.axis)!=='R'){const dB=(g.L-STOP)-(a.s+9);const w1=dB>-17&&dB<55?boxConflict(a,from,to,n[a.ei+2]):false,w2=dB>-17&&dB<55&&!w1?veh.some(v=>v.mode==='turn'&&v.to===to&&v.from===from&&v.tr.u<.8):false,w3=dB>-17&&dB<55&&!w1&&!w2&&n[a.ei+2]!=null?veh.some(v=>v.mode==='road'&&v.from===to&&v.to===n[a.ei+2]&&v.lane===0&&v.off<13&&v.s<R+24):false;if(w1||w2||w3){if(a.v<.4){a.bwhy=a.bwhy||[0,0,0];a.bwhy[w1?0:w2?1:2]+=dt}stopD=Math.min(stopD,Math.max(0,dB-1));a.boxWait=true;if(a.v<.4)a.boxW=(a.boxW||0)+dt}}
 if(stopD<Infinity)target=Math.min(target,Math.sqrt(2*1.6*Math.max(0,stopD)));
 let blk=null,bd=1e9;for(const v of veh){if(v.mode!=='road'||v.from!==from||v.to!==to||v.lane!==0||v.off>13||v.s<=a.s)continue;const d=v.s-v.t.len/2-(a.s+9.5);if(d<bd){bd=d;blk=v}}
 a.blkV=blk&&bd<25?blk:null;a.blocked=false;if(blk&&bd<45){target=Math.min(target,Math.max(blk.v*.95,Math.sqrt(2*1.6*Math.max(0,bd-3))));if(bd<7&&blk.v<.6){a.blocked=true;a.blkT=(a.blkT||0)+dt;a.blkW=(a.blkW||0)+dt;if(a.blkT>12&&!blk.forceY){blk.forceY=true;log('sig',`Ambulance ${a.id} stuck behind a stopped queue for 12 s, vehicles squeezing aside`)}}else a.blkT=0}else a.blkT=0;
 a.v=target<a.v?Math.max(target,a.v-4*dt):Math.min(target,a.v+.9*dt);
 const sPrev=a.s;a.s+=a.v*dt;if(blk){const lim=blk.s-blk.t.len/2-12.5;if(a.s>lim){a.s=Math.max(sPrev,lim);a.v=Math.min(a.v,blk.v)}}
 if(hard&&a.s+9>g.L-STOP){a.s=g.L-STOP-9;a.v=0}
 a.waiting=(!last&&stopD<Infinity&&a.v<.05)||(a.blocked&&a.v<.1);if(a.waiting)a.waits[to]=(a.waits[to]||0)+dt;
 if(last&&a.s>=a.route.endS-.3){arrive(a);return}
 if(!last&&a.s>=g.L-R){startTurn(a);const p=bez(a.tr,0);a.x=p.x;a.y=p.y;a.ang=p.a;return}
 const p=lanePt(g,a.s,8);a.x=p.x;a.y=p.y;a.ang=g.ang;
}
function emRemaining(a){if(a.state==='arrived')return 0;const n=a.route.nodes,g=geomOf(n[a.ei],n[a.ei+1]);const st=a.mode==='turn'?g.L-R:a.s;return pathTime(n.slice(a.ei),a.route.endS,Math.min(st,a.ei===n.length-2?a.route.endS:g.L),'em',a.vfac)+(a.waiting?4:0)}
const normalTime=a=>pathTime(a.init.nodes,a.init.endS,a.init.startS,'nm');
function arrive(a){
 a.state='arrived';a.ax0=a.x;a.ay0=a.y;a.arrT=0;a.tArr=simT;const total=simT-a.t0,normal=normalTime(a);a.final={total,normal,saved:normal-total};
 log('hosp',`Ambulance ${a.id} arrived at ${HOSP[a.hosp].name}: trip ${fmt(total)} (normal-signal estimate ${fmt(normal)}, saved ${fmtD(normal-total)})`);
 pipe(1,`Ambulance ${a.id} arrived`,'grn');
 if(ambs.every(x=>x.state==='arrived'))missionDone();
}
function prealert(a){if(a.alerted)return;const r=emRemaining(a);if(r<70){a.alerted=true;packet(2,6,'PRE-ALERT');const p=a.pat;log('hosp',`🏥 Pre-alert sent to ${HOSP[a.hosp].name}: ER team on standby (Ambulance ${a.id}, ETA ${fmt(r)})${p?` with live vitals HR ${Math.round(p.hr)}, SpO₂ ${Math.round(p.spo2)}%, acuity ${p.acuity}`:''}`)}}
function gpsTick(a){if(simT-a.lastGps<1)return;a.lastGps=simT;if(!Net.online){a.gpsStale=true;return}a.gpsStale=false;a.lastFix=simT;if(ambs[selAmb]===a){const f=GPS.read(a);pipe(0,`GPS fix ${f.lat.toFixed(5)}, ${f.lon.toFixed(5)} · ${Math.round(f.kmh)} km/h ${f.dir}`);pipe(1,`Tracking Ambulance ${a.id} · ETA ${fmt(emRemaining(a))}`);if(Math.floor(simT)%8===0){cnMsg(6,`${HOSP[a.hosp].name}: ETA ${fmt(emRemaining(a))}`);setTimeout(()=>packet(3,6,'ETA UPDATE'),500)}}}
const routeCodes=ns=>ns.filter(i=>nodes[i].type==='J').map(i=>nodes[i].code).join(' → ');
function rerouteCheck(a,force,newH){
 if(a.state!=='enroute'||a.mode==='turn')return false;const n=a.route.nodes;
 if(!force&&a.ei>=n.length-2)return false;
 const N=n[a.ei+1],P=n[a.ei];if(nodes[N].type!=='J')return false;
 const hi=newH!==undefined?newH:a.hosp;
 const g=geomOf(P,N),toN=Math.max(0,g.L-R-a.s)*M/(VA_MS*a.vfac*(1-ck()*edgeBetween(P,N).cong));
 const plan=RouteEngine.plan(N,hi,{noBack:P,h0:toN});const alt=plan.sel;if(!alt)return false;
 const curFromN=force?Infinity:pathTimeP(n.slice(a.ei+1),a.route.endS,0,toN);
 if(!force&&(alt.eta>=curFromN-10||alt.nodes.join()===n.slice(a.ei+1).join()))return false;
 if(!force&&a.lockJ!=null&&n.slice(a.ei+1).includes(a.lockJ)&&!alt.nodes.includes(a.lockJ)&&isFinite(curFromN))return false;
 const el=simT-a.t0;const oldNodes=n.slice();
 const newNodes=n.slice(0,a.ei+1).concat(alt.nodes),newSet=new Set(newNodes.slice(a.ei+1));const cancelled=[];
 for(const j of n.slice(a.ei+2)){if(!newSet.has(j)&&a.jrec[j]){if(a.jrec[j].st==='REQUESTED'){Net.send(j,{type:'CANCEL',amb:a.id},.3);cancelled.push(nodes[j].code)}delete a.jrec[j]}}
 a.route={nodes:newNodes,endS:alt.endS};
 if(a.id==='A')mission.cands={t:simT,list:plan.list,sel:alt,reason:plan.reason,from:N,re:true};
 if(force){a.hosp=hi;a.init={nodes:newNodes.slice(),endS:alt.endS,startS:a.init.startS};a.alerted=false;return{alt,eta:el+toN+alt.eta}}
 let worst=null;for(let i=a.ei+1;i<n.length-1;i++){const e=edgeBetween(n[i],n[i+1]);const p=e.closed?1:Pred.predict(e,60);if(!worst||p>worst.p)worst={e,a:n[i],b:n[i+1],p,now:e.cong}}
 const oldEta=el+toN+curFromN,newEta=el+toN+alt.eta,saved=curFromN-alt.eta;
 const reason=worst?(worst.e.closed?`${worst.e.road} (${nodes[worst.a].code} → ${nodes[worst.b].code}) is CLOSED`:ctrls[worst.b]&&ctrls[worst.b].failed?`Signal at ${nodes[worst.b].code} offline`:`Traffic on ${worst.e.road} (${nodes[worst.a].code} → ${nodes[worst.b].code}) ${Math.round(worst.now*100)}% now → predicted ${Math.round(worst.p*100)}% in 60 s`):'Lower predicted travel time';
 log('ai',`[AI] Route recalculation started for Ambulance ${a.id}: ${reason}`);
 log('route',`Current route ETA ${isFinite(oldEta)?fmt(oldEta):'BLOCKED'} · alternative ETA ${fmt(newEta)}`);
 log('ai',`[AI] New route selected: ${routeCodes(alt.nodes)}${isFinite(saved)?` (${fmtD(saved)} saved)`:''}`);
 if(cancelled.length)log('ai',`[AI] Old signal requests cancelled: ${cancelled.join(', ')}`);
 log('ai',`[AI] New green wave created: ${routeCodes(alt.nodes)}`);
 a.reroutes.push({t:simT,from:oldNodes,to:newNodes.slice(),reason,saved,oldEta,newEta,cancelled});
 if(a.id==='A'){showBanner('ok','🧠 AI REROUTING COMPLETE',[`OLD ROUTE · ETA ${isFinite(oldEta)?fmt(oldEta):'BLOCKED'}`,`NEW ROUTE · ETA ${fmt(newEta)}`,isFinite(saved)?`TIME SAVED ${fmt(saved)}`:'Blocked road avoided','Old green-wave requests cancelled · new green wave created'],8);focusTab('routes')}
 xai({icon:'🧠',title:'ROUTE CHANGED',tone:'#1f6feb',cause:reason,impact:isFinite(saved)?`Predicted delay on old route +${fmtD(saved)}`:'Old route impassable',decision:`Switch Ambulance ${a.id} to ${routeCodes(alt.nodes)}`,action:`${cancelled.length} old signal request(s) cancelled; new green wave planned`,result:`ETA ${isFinite(oldEta)?fmt(oldEta):'—'} → ${fmt(newEta)}`});
 packet(2,3,'ROUTE UPDATE');pipe(2,`Re-routed${isFinite(saved)?': '+fmtD(saved)+' faster':''}`,'act');
 return true}
