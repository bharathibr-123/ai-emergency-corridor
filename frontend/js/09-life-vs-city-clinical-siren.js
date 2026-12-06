'use strict';
/* ================= 8b. NEW CONCEPTS: Life-vs-City engine · clinical clock · virtual siren · ghost race ================= */
const KBASE={Critical:60,Serious:25,Stable:8};
function predictLight(c,axis,eta){let p=c.phase,t=Math.max(0,c.t),time=0,g=0;while(time+t<eta&&g++<60){time+=t;p=(p+1)%6;t=PH_DUR[p]}const st=lightOf(p,axis),rem=time+t-eta;if(st==='G')return{st,greenLeft:rem,wait:0};let w=rem,q=p;g=0;while(g++<8){q=(q+1)%6;if(lightOf(q,axis)==='G')break;w+=PH_DUR[q]}return{st,greenLeft:0,wait:w}}
function goldenEl(a){return a.pat?a.pat.onset*60+(simT-a.tReq):0}
function urgencyW(a){const p=a.pat;if(!p)return 1;return 1+p.acuity/10+.6*clamp(goldenEl(a)/3600,0,1)}
function decide(a,u){
 const n=a.route.nodes,e=edgeBetween(n[u.k-1],u.node),axis=e.axis,c=ctrls[u.node];
 if(c.failed)return{kind:'DEFER',pr:{st:'F',greenLeft:0,wait:0},B:0,C:0,V:0,K:KBASE[a.prio],w:urgencyW(a),lead:0,r:0,why:'Signal offline (failure): cannot preempt. Cautious crossing, traffic-police assist requested (simulated)',q:0,eta:u.eta};
 const pr=c.mode===3&&c.cur===a.id?{st:'G',greenLeft:99,wait:0}:predictLight(c,axis,u.eta);
 const rival=c.req.find(r=>r.amb!==a.id&&r.axis!==axis);
 const cp=Math.max(e.cong,Pred.predict(e,Math.min(u.eta,120)));const lq=approachQ(a,u.node).st;const q=Math.max(lq,Math.round(cp*6),(a.visQ&&a.visQ.e===e.id)?a.visQ.q:0),flush=(2+q*Flush.hd(u.node))*(SIREN?.85:1),lead=5+flush+4;
 const r=.08+.45*crossCong(u.node,axis),K=Math.round(KBASE[a.prio]*KSENS),w=urgencyW(a);
 let kind,B,C,why;
 if(rival){const H=lead+4;B=Math.max(pr.wait,10)+flush;C=r*H*H;kind='FULL';why=`Ambulance ${rival.amb} has requested priority on the cross street → request arbitration at the controller`}
 else if(pr.st==='G'&&pr.greenLeft>=6){kind='NATURAL';B=0;C=0;why=`Signal predicted GREEN on arrival (${Math.round(Math.min(pr.greenLeft,99))} s spare), so no intervention needed`}
 else if(pr.st==='G'){const H=Math.max(1,10-pr.greenLeft);B=(6-pr.greenLeft)/6*(31+flush);C=r*H*H;kind='SOFT';why=`Green ends ${Math.round(pr.greenLeft)} s after arrival → extend it ≈${Math.round(H)} s`}
 else{B=pr.wait+flush;const H=lead+4;C=r*H*H;kind='FULL';why=`Predicted RED on arrival: ${Math.round(pr.wait)} s wait + ${Math.round(flush)} s queue → green just in time, ${Math.round(lead)} s before arrival`}
 const V=B*K*w;
 if(kind!=='NATURAL'&&V<C){kind='DEFER';why+=`. But patient value ${Math.round(V)} < city cost ${Math.round(C)}, so the wait is accepted`}
 return{kind,pr,B,C,V,K,w,lead,r,why,q,eta:u.eta}}
const PBASE={Critical:{hr:118,spo2:90,sbp:98,rr:24},Serious:{hr:100,spo2:93,sbp:118,rr:22},Stable:{hr:88,spo2:97,sbp:126,rr:16}};
function makePatient(cond,sev,onset){const b=PBASE[sev];const p={cond,onset,hr:b.hr,spo2:b.spo2,sbp:b.sbp,rr:b.rr,tg:{...b},acuity:0,hist:[],acc:1,det:false};p.acuity=news(p);return p}
function news(p){const hr=Math.round(p.hr),s=Math.round(p.spo2),b=Math.round(p.sbp),r=Math.round(p.rr);let x=0;x+=s<=91?3:s<=93?2:s<=95?1:0;x+=hr>=131?3:hr>=111?2:hr>=91?1:hr<=50?1:0;x+=b<=90?3:b<=100?2:b<=110?1:0;x+=r>=25?3:r>=21?2:r<=8?3:0;return x}
const clsOf=s=>s>=7?'Critical':s>=5?'Serious':'Stable';
function vitalsTick(a,dt){const p=a.pat;p.acc+=dt;if(p.acc<1)return;p.acc=0;
 for(const k of['hr','spo2','sbp','rr'])p[k]+=(p.tg[k]-p[k])*.07+(rnd()-.5)*(k==='hr'?1.4:k==='sbp'?1.2:.35);
 p.spo2=Math.min(100,p.spo2);p.acuity=news(p);p.hist.push([simT,p.hr,p.spo2]);if(p.hist.length>400)p.hist.shift();
 const cls=clsOf(p.acuity);if(a.state==='enroute'&&PRIO[cls]>PRIO[a.prio]){const old=a.prio;a.prio=cls;onUpgrade(a,old)}}
function deteriorate(a){if(!a||!a.pat||a.state!=='enroute'||a.pat.det)return false;a.pat.tg={hr:128,spo2:87,sbp:92,rr:27};a.pat.det=true;log('pat',`Patient monitor (Ambulance ${a.id}): SpO₂ falling, heart rate rising. Watching the acuity score`);pipe(0,`Vitals: SpO₂ falling (Ambulance ${a.id})`,'bad');return true}
function onUpgrade(a,old){const p=a.pat;log('pat',`Patient in Ambulance ${a.id} deteriorating: SpO₂ ${Math.round(p.spo2)}%, HR ${Math.round(p.hr)}, BP ${Math.round(p.sbp)}, acuity ${p.acuity} → priority upgraded ${old} → ${a.prio}`);
 log('dec',`Decision engine retuned for Ambulance ${a.id}: patient weight K ${KBASE[old]} → ${KBASE[a.prio]}, so the corridor becomes more aggressive`);
 const n=a.route.nodes;if(a.ei<n.length-2){const rc=recommend(n[a.ei+1],p.cond,n[a.ei],a);if(rc.best&&rc.best.i!==a.hosp){a.pendingDest=rc.best.i;a.lastRR=-9;log('hosp',`Hospital re-check after deterioration: switching to ${rc.best.h.name} (faster suitable option)`)}else log('hosp',`Hospital re-check after deterioration: ${HOSP[a.hosp].name} remains the fastest suitable; ${p.cond.toLowerCase()} team activated with live vitals`)}
 pipe(1,`Ambulance ${a.id} upgraded to ${a.prio}`,'bad')}
const WAVE=650;
function computeWave(){waveMap=new Map();vmsLit=new Set();waveSegs=[];if(!SIREN)return;
 for(const a of ambs){if(a.state!=='enroute')continue;const n=a.route.nodes;let i=a.ei,cum=0,jc=0,s0=a.mode==='turn'?geomOf(n[i],n[i+1]).L:a.s;
  while(cum<WAVE&&i<n.length-1){const g=geomOf(n[i],n[i+1]);const s1=Math.min(i===n.length-2?a.route.endS:g.L,s0+(WAVE-cum));if(s1>s0){waveMap.set(ek(n[i],n[i+1]),{s0,s1,a});waveSegs.push({f:n[i],t:n[i+1],s0,s1,c0:cum,c1:cum+s1-s0})}cum+=Math.max(0,s1-s0);
   if(s1>=g.L-1&&i+1<n.length-1&&nodes[n[i+1]].type==='J'&&jc++<2)vmsLit.add(n[i+1]+':'+n[i]);i++;s0=R}}}
function waveLog(){if(!SIREN)return;for(const k of vmsLit){if(vmsLogged.has(k))continue;vmsLogged.add(k);const[j,f]=k.split(':').map(Number);const e=edgeBetween(f,j);const cnt=veh.filter(v=>v.from===f&&v.to===j&&v.app).length;const w=waveMap.get(ek(f,j));log('wave',`Virtual siren for Ambulance ${w?w.a.id:''}: VMS at ${nodes[j].code} lit ("AMBULANCE APPROACHING, MAKE WAY")${cnt?` · ${cnt} drivers on ${e.road} alerted via navigation app`:''}`)}}
function shadowLight(j,axis,t){let e=((j*17)+t)%62,p=0;while(e>=PH_DUR[p]){e-=PH_DUR[p];p=(p+1)%6}return{st:lightOf(p,axis),left:PH_DUR[p]-e}}
function makeGhost(kind,route){const G={kind,route,ei:0,s:R,v:0,mode:'road',tr:null,done:false,t0:simT,tArr:null,cost:0,forced:0,waits:0,qd:{},req:{},odo:0,x:0,y:0,ang:0,color:kind==='trad'?'#a16207':'#64748b',lane:kind==='trad'?14:20,label:kind==='trad'?'T':'N'};const g=geomOf(route.nodes[0],route.nodes[1]),p=lanePt(g,R,G.lane);G.x=p.x;G.y=p.y;G.ang=g.ang;return G}
const gSpeed=(G,e)=>G.kind==='trad'?VA*(1-.45*e.cong):(VN_MS/M)*(1-.7*e.cong);
function ghostStep(G,dt){if(G.done)return;const n=G.route.nodes;G.odo+=G.v*dt;
 if(G.mode==='turn'){const e2=edgeBetween(n[G.ei+1],n[G.ei+2]);const vt=gSpeed(G,e2)*2.4;G.v=Math.max(vt*.6,Math.min(vt,G.v+3*dt));G.tr.u+=G.v*dt/G.tr.len;if(G.tr.u>=1){G.ei++;G.mode='road';G.s=R;G.tr=null;ghostPassed(G,n[G.ei])}else{const p=bez(G.tr,G.tr.u);G.x=p.x;G.y=p.y;G.ang=p.a;return}}
 const from=n[G.ei],to=n[G.ei+1],e=edgeBetween(from,to),g=geomOf(from,to),last=G.ei===n.length-2;
 let target=gSpeed(G,e),stopD=Infinity,hard=false;
 if(last)stopD=G.route.endS-G.s;
 else if(nodes[to].type==='J'){const dS=(g.L-STOP)-(G.s+9);
  if(G.kind==='trad'){if(!G.req[to]&&g.L-G.s<=190){G.req[to]={t:simT,sh:shadowLight(to,e.axis,simT),axis:e.axis};G.forced++}}
  else{const L=shadowLight(to,e.axis,simT).st;
   if(L==='G'&&G.v<.05&&dS<8&&dS>-4&&G.qd[to]==null)G.qd[to]=simT+Math.round(e.cong*16);
   const queued=G.qd[to]!=null&&simT<G.qd[to];
   if(((L!=='G'&&!(L==='Y'&&dS<G.v*1.3))||queued)&&dS>-4){stopD=Math.max(0,dS);hard=dS>=0}}}
 if(stopD<Infinity)target=Math.min(target,Math.sqrt(2*1.6*Math.max(0,stopD)));
 G.v=target<G.v?Math.max(target,G.v-4*dt):Math.min(target,G.v+.9*dt);G.s+=G.v*dt;
 if(hard&&G.s+9>g.L-STOP){G.s=g.L-STOP-9;G.v=0}
 if(!last&&stopD<Infinity&&G.v<.05)G.waits+=dt;
 if(last&&G.s>=G.route.endS-.3){G.done=true;G.tArr=simT-G.t0;G.v=0;log('ghost',`Ghost ${G.kind==='trad'?'TRADITIONAL preemption':'NORMAL signals'} arrived: ${fmt(G.tArr)}${G.kind==='trad'?` · ${G.forced} junctions forced green · city delay ≈${(G.cost/60).toFixed(1)} vehicle-min`:` · waited ${Math.round(G.waits)} s at red`}`);return}
 if(!last&&G.s>=g.L-R){G.tr=mkTurn(g,geomOf(to,n[G.ei+2]),G.lane,G.lane);G.mode='turn';return}
 const p=lanePt(g,G.s,G.lane);G.x=p.x;G.y=p.y;G.ang=g.ang}
function ghostPassed(G,j){if(G.kind!=='trad'||!G.req[j])return;const q=G.req[j],el=simT-q.t;const H=q.sh.st==='G'?Math.max(0,el-q.sh.left):el;G.cost+=(.08+.45*crossCong(j,q.axis))*H*H}
function remLen(o){const n=o.route.nodes,g=geomOf(n[o.ei],n[o.ei+1]);const st=o.mode==='turn'?g.L-R:o.s;return pathLen(n.slice(o.ei),o.route.endS,Math.min(st,o.ei===n.length-2?o.route.endS:g.L))}
function ghostRemain(G){if(G.done)return 0;const n=G.route.nodes,g=geomOf(n[G.ei],n[G.ei+1]);const st=G.mode==='turn'?g.L-R:G.s;return pathTime(n.slice(G.ei),G.route.endS,Math.min(st,G.ei===n.length-2?G.route.endS:g.L),G.kind==='trad'?'tr':'nm')}
function ghostMetrics(){const A=ambs[0];if(!A||!A.route||A.state==='ready'||!ghosts.length)return null;
 const fin=A.state==='arrived';const aiT=fin?A.final.total:simT-A.t0;const rl=fin?0:remLen(A);
 const rows=[{name:'AI Orchestrator',sub:'selective JIT corridor · re-routing · virtual siren',color:'#d92d20',done:fin,t:aiT,proj:fin?aiT:aiT+emRemaining(A),frac:fin?1:clamp((A.odo||0)/Math.max(1,(A.odo||0)+rl),0,1),cost:A.cityCost||0,forced:(A.decs||[]).filter(d=>d.kind==='FULL'||d.kind==='SOFT').length,waits:Object.values(A.waits).reduce((x,y)=>x+y,0)}];
 for(const G of ghosts){const gl=G.done?0:remLen(G);rows.push({name:G.kind==='trad'?'Traditional preemption':'Normal signals',sub:G.kind==='trad'?'every junction forced green at 760 m · static route':'no corridor · fixed-time signals',color:G.color,done:G.done,t:G.done?G.tArr:simT-G.t0,proj:G.done?G.tArr:simT-G.t0+ghostRemain(G),frac:G.done?1:clamp(G.odo/Math.max(1,G.odo+gl),0,1),cost:G.cost,forced:G.forced,waits:G.waits})}
 return rows}
