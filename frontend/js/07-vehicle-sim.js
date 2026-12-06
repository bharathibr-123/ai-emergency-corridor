'use strict';
/* ================= 7. VEHICLE SIMULATION ================= */
function respawn(v,lanes){
 const P=PORTALS[Math.floor(rnd()*PORTALS.length)],J=adj[P][0].to,lane=rnd()<.5?0:1;const arr=lanes&&lanes.get(ek(P,J)*2+lane);const last=arr&&arr[arr.length-1];
 if(last&&last.s-last.t.len/2<v.t.len+6){v.mode='hidden';return}
 v.from=P;v.to=J;v.s=v.t.len/2+1;v.lane=lane;v.off=lane?20:8;v.v=v.t.v*.6;v.mode='road';v.next=null;v.tr=null}
function pickNext(v){
 const g1=geomOf(v.from,v.to);let opts=adj[v.to].filter(o=>o.to!==v.from&&!o.e.closed);if(!opts.length)opts=adj[v.to].filter(o=>o.to!==v.from);let tot=0;const w=opts.map(o=>{const g2=geomOf(v.to,o.to);const dot=g1.dx*g2.dx+g1.dy*g2.dy,cr=g1.dx*g2.dy-g1.dy*g2.dx;let p=dot>.9?.55:cr<0?.27:.18;if(nodes[o.to].type==='P')p*=.6;tot+=p;return p});
 let r=rnd()*tot;for(let i=0;i<opts.length;i++){r-=w[i];if(r<=0)return opts[i].to}return opts[0].to}
function updVehicles(dt){
 const lanes=new Map();
 for(const v of veh){if(v.mode!=='road')continue;const k=ek(v.from,v.to)*2+v.lane;let a=lanes.get(k);if(!a)lanes.set(k,a=[]);a.push(v)}
 for(const a of lanes.values())a.sort((x,y)=>y.s-x.s);
 const ambOn=new Map();for(const a of ambs){if(a.state==='enroute'&&a.mode==='road'){const n=a.route.nodes,k=ek(n[a.ei],n[a.ei+1]);(ambOn.get(k)||ambOn.set(k,[]).get(k)).push(a)}}
 for(const arr of lanes.values())for(let i=0;i<arr.length;i++){const v=arr[i];stepVeh(v,i>0?arr[i-1]:null,dt,lanes,ambOn)}
 for(const v of veh){if(v.mode==='turn')stepTurn(v,dt);else if(v.mode==='hidden')respawn(v,lanes)}
 if(veh.some(v=>v.dead))veh=veh.filter(v=>!v.dead);
}
function stepVeh(v,lead,dt,lanes,ambOn){
 const e=edgeBetween(v.from,v.to),g=geomOf(v.from,v.to),half=v.t.len/2;
 let gap=lead?(lead.s-lead.t.len/2)-(v.s+half):1e9;
 const al=ambOn.get(ek(v.from,v.to));v.yield=false;v.ambD=1e9;v.opp=false;
 const ar=ambOn.get(ek(v.to,v.from));if(ar)for(const a of ar){if(Math.abs(a.s-(g.L-v.s))<80){v.opp=true;break}}
 if(al)for(const a of al){const d=a.s-v.s;if(d<40&&d>-200){v.yield=true;if(-d<v.ambD){v.ambD=-d;v.ambId=a.id}}else if(d>0&&d<60&&v.lane===0&&!v.yield)gap=Math.min(gap,d-12-half)}
 const wv=waveMap.get(ek(v.from,v.to));v.alerted=false;if(wv&&v.s>=wv.s0-4&&v.s<=wv.s1&&(v.app||(g.L-v.s<170&&vmsLit.has(v.to+':'+v.from)))){v.alerted=true;v.yield=true;alerted.add(v)}
 const toN=nodes[v.to];
 let slowF=false;if(v.cmd==='MOVE LEFT'||v.cmd==='HOLD LEFT'||v.cmd==='SLOW DOWN')v.yield=true;
 if(v.yield&&v.lane===0&&v.ambD<1e9){if(v.stub===undefined)v.stub=hstr(v.id)%19===0;if(v.stub&&!v.forceY&&(v.stubT||0)<7){if(v.ambD<45){v.stubT=(v.stubT||0)+dt;Enf.flag(v)}v.yield=false}}
 if(toN.type==='J'){const L=ctrls[v.to].light(e.axis);const dS=(g.L-STOP)-(v.s+half);if(L==='F'){slowF=dS<45&&dS>-30}else if(L!=='G'&&dS>-3&&!(L==='Y'&&dS<v.v*1.3))gap=Math.min(gap,dS);if(v.cmd==='HOLD POSITION'&&dS>-3)gap=Math.min(gap,dS)}
 let vmax=v.t.v*(1-.85*e.cong)*v.pers*RAINF;if(v.yield)vmax*=.7;if(v.opp)vmax*=.35;if(v.yield&&v.ambD<45&&(v.lane?v.off>26:v.off>20))vmax*=.12;if(slowF)vmax*=.35;if(v.cmd==='SLOW DOWN')vmax*=.6;
 const tgt=gap<=1?0:vmax*Math.min(1,(gap-1)/16);
 v.v=tgt<v.v?tgt:Math.min(tgt,v.v+1.7*dt);
 v.s+=v.v*dt;if(lead)v.s=Math.min(v.s,Math.max(v.s-v.v*dt,lead.s-lead.t.len/2-half-1));
 const sh=v.lane?(v.off>21):(v.off>10);const redQ=toN.type==='J'&&ctrls[v.to].light(e.axis)!=='G';const packed=redQ&&!sh&&v.v<.4&&gap<9&&!v.forceY;if(v.yield||v.opp)v.yT=simT;const yHold=simT-(v.yT??-99)<2.5;const tOff=(v.yield||v.opp||yHold)&&!(packed&&!yHold)?(v.lane?28:22):(v.lane?20:8);v.off+=(tOff-v.off)*Math.min(1,dt*3.2);
 if(v.s>=g.L-R){
  if(toN.type==='P'||v.jam){if(v.jam){v.dead=true;return}respawn(v,lanes);return}
  if(v.next==null)v.next=pickNext(v);
  const arr2=lanes.get(ek(v.to,v.next)*2+v.lane);const lv=arr2&&arr2[arr2.length-1];
  if(lv&&lv.s-lv.t.len/2<R+v.t.len+3){v.s=g.L-R;v.v=0}
  else{v.tr=mkTurn(g,geomOf(v.to,v.next),v.off,v.lane?20:8);v.mode='turn';return}
 }
 const p=lanePt(g,v.s,v.off);v.x=p.x;v.y=p.y;v.ang=g.ang;
}
function stepTurn(v,dt){const vt=v.t.v*2*v.pers;v.v=Math.max(1.5,Math.min(vt,v.v+2*dt));v.tr.u+=v.v*dt/v.tr.len;
 if(v.tr.u>=1){v.from=v.to;v.to=v.next;v.next=null;v.s=R;v.mode='road';v.tr=null;v.off=v.lane?20:8;v.forceY=false;const g=geomOf(v.from,v.to),p=lanePt(g,R,v.off);v.x=p.x;v.y=p.y;v.ang=g.ang}
 else{const p=bez(v.tr,v.tr.u);v.x=p.x;v.y=p.y;v.ang=p.a}}
function spawnInitial(n){for(let i=0;i<n;i++)for(let tr=0;tr<10;tr++){const e=edges[Math.floor(rnd()*edges.length)];if(rnd()>e.cong+.35)continue;const d=rnd()<.5,from=d?e.a:e.b,to=d?e.b:e.a,lane=rnd()<.5?0:1,g=geomOf(from,to);const s=R+8+rnd()*(g.L-2*R-16);if(veh.some(o=>o.from===from&&o.to===to&&o.lane===lane&&Math.abs(o.s-s)<16))continue;spawnVeh(pickStyle(),from,to,s,lane);break}}
function spawnJam(e,from,to){const g=geomOf(from,to);for(const[f,t,per]of[[from,to,8],[to,from,4]])for(let lane=0;lane<2;lane++){let c=0;for(let s=g.L-STOP-8;s>R+8&&c<per;s-=15){if(veh.some(o=>o.from===f&&o.to===t&&o.lane===lane&&Math.abs(o.s-s)<13))continue;if(rnd()<.85){spawnVeh(pickStyle(),f,t,s,lane,true);c++}}}}
