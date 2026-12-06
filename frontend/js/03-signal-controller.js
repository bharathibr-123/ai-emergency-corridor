'use strict';
/* ================= 3. SIGNAL CONTROLLER (simulated; real = ITMS / NTCIP-style API) ================= */
const PH_DUR=[40,3,2,40,3,2];
const MODE_LBL=['NORMAL','EMERGENCY PRIORITY','CLEARING','GREEN CORRIDOR ACTIVE','PASSED','RETURNING TO NORMAL','LOCAL SAFE MODE'];
const MODE_COL=['#8a96a3','#1f6feb','#d98a00','#12a150','#64748b','#0e9f9a','#d92d20'];
const PRIO={Critical:3,Serious:2,Stable:1};
const lightOf=(ph,axis)=>axis==='V'?(ph===0?'G':ph===1?'Y':'R'):(ph===3?'G':ph===4?'Y':'R');
let conflicts=[];
class Ctrl{
 constructor(j){this.j=j;this.n=nodes[j];let off=(j*17)%62,p=0;while(off>=PH_DUR[p]){off-=PH_DUR[p];p=(p+1)%6}this.phase=p;this.t=PH_DUR[p]-off;this.mode=0;this.modeT=0;this.req=[];this.cur=null;this.hold=0;this.safe=false;this.conf=null;this.forced=null;this.natEnd=null;this.lastCost=0;this.failed=false;this.pedExt=false;this.arExt=false}
 light(axis){return this.failed?'F':lightOf(this.phase,axis)}
 setMode(m){if(this.mode!==m){this.mode=m;this.modeT=0}}
 winner(){if(!this.req.length)return null;const top=Math.max(...this.req.map(r=>r.score||0));if(this.cur){const c=this.req.find(r=>r.amb===this.cur);if(c&&(c.score||0)>=top-8)return c}return this.req.slice().sort((a,b)=>(b.score||0)-(a.score||0)||a.eta-b.eta)[0]}
 dueIn(){return this.req.length?Math.min(...this.req.map(r=>r.eta-r.lead)):Infinity}
 due(){return this.dueIn()<=0}
 receive(m){
  if(this.safe||this.failed)return;const code=this.n.code;
  if(m.type==='REQ'){
   const r0=this.req.find(x=>x.amb===m.amb);if(r0){r0.eta=m.eta;r0.prio=m.prio;r0.lead=m.lead;r0.score=m.score;return}
   this.req.push({amb:m.amb,axis:m.axis,eta:m.eta,prio:m.prio,lead:m.lead,kind:m.kind,score:m.score||0,t0:simT});
   log('sig',`${code} signal controller acknowledged ${m.kind==='SOFT'?'green-extension':'priority'} request (Ambulance ${m.amb})`);pipe(3,`${code} acknowledged · green ≈${Math.round(m.lead)} s before arrival`,'act');
   if(this.mode===0||this.mode>=4){this.setMode(1);log('sig',`${code}: ambulance detected → just-in-time green scheduled in ≈${Math.round(Math.max(0,m.eta-m.lead))} s (not immediately)`)}
   this.checkConflict();
   if(this.mode===2||this.mode===3)this.evaluate();
  }else if(m.type==='PASS')this.passed(m.amb,false);
  else if(m.type==='CANCEL')this.passed(m.amb,true);
 }
 checkConflict(){
  const axes=new Set(this.req.map(r=>r.axis));if(axes.size<2||this.conf)return;
  const w=this.winner(),l=this.req.find(r=>r.axis!==w.axis);this.cur=w.amb;
  const why=PRIO[w.prio]>PRIO[l.prio]?'higher emergency severity':(w.score||0)>(l.score||0)?'higher priority score':'earlier ETA';
  const est=Math.max(0,Math.round(w.eta+7-l.eta));
  this.conf={w:w.amb,l:l.amb,t0:simT,est,resolved:false};
  const c={j:this.j,code:this.n.code,w:{...w},l:{...l},est,why,resolved:false,t:simT};conflicts.push(c);this.confRec=c;
  const dn=a=>a==='V'?'N–S':'E–W';
  log('conf',`${this.n.code}: conflict detected: Ambulance ${w.amb} (${w.prio}, score ${w.score}, ETA ${Math.round(w.eta)} s, ${dn(w.axis)}) vs Ambulance ${l.amb} (${l.prio}, score ${l.score}, ETA ${Math.round(l.eta)} s, ${dn(l.axis)})`);
  log('conf',`Priority assigned to Ambulance ${w.amb} (${why})`);
  log('conf',`Ambulance ${l.amb} delayed by ~${est} s, held at red until ${w.amb} clears`);onConflictXAI(this,w,l,why,est);
 }
 evaluate(){
  const w=this.winner();if(!w){this.toRestore();return}
  this.cur=w.amb;const gp=w.axis==='V'?0:3,op=gp===0?3:0;
  if(this.phase===gp){if(this.mode!==3){this.setMode(3);this.hold=0;if(this.natEnd==null&&!this.forced)this.natEnd=simT+Math.max(0,this.t);this.onGreen(w,true)}}
  else{if(this.phase===op){this.phase=op+1;this.t=PH_DUR[op+1];if(!this.forced)this.forced={t:simT}}
   if(this.mode!==2){this.setMode(2);log('sig',`${this.n.code}: clearing conflicting traffic (cross street yellow → all-red)`);pipe(4,`${this.n.code}: clearing conflicting traffic`,'act')}}
 }
 onGreen(w,already){
  log('sig',`${this.n.code}: emergency GREEN activated for Ambulance ${w.amb}${already?' (was already green, now held)':''}`);pipe(4,`${this.n.code}: GREEN for Ambulance ${w.amb}`,'grn');Flush.start(this,w);
  if(this.conf&&this.conf.l===w.amb&&!this.conf.resolved){this.conf.resolved=true;if(this.confRec)this.confRec.resolved=true;log('conf',`${this.n.code}: junction conflict resolved safely, no conflicting greens`)}
 }
 update(dt){
  this.modeT+=dt;
  if(this.mode===1&&this.due())this.evaluate();
  if(this.mode===4&&this.modeT>=1.5){this.setMode(5);log('sig',`${this.n.code}: returning to normal signal operation${this.lastCost>1?` · cross-traffic delay caused ≈${Math.round(this.lastCost)} vehicle-seconds`:' · no extra cross-traffic delay'}`)}
  const w=this.winner();
  if(this.mode===3&&w&&this.light(w.axis)==='G'){this.hold+=dt;if(this.hold>60){log('sig',`${this.n.code}: priority held 60 s without passage, safety timeout, reverting`);this.req=[];this.cur=null;this.toRestore()}return}
  this.t-=dt;if(this.t<=0)this.advance();
 }
 advance(){
  let next=(this.phase+1)%6;const w=this.winner();const live=w&&!this.safe&&this.mode>=1&&this.mode<=3;
  if(live){const gp=w.axis==='V'?0:3;const go=this.mode!==1||this.dueIn()<13;
   if(this.phase===gp&&go){if(this.natEnd==null&&!this.forced)this.natEnd=simT;this.t=2;return}
   if((this.phase===2||this.phase===5)&&(this.mode!==1||this.due()))next=gp}
  if((this.phase===2||this.phase===5)&&(next===0||next===3)&&pedsOn(this.j,next===0?'V':'H')){this.t=.5;if(!this.pedExt){this.pedExt=true;if(this.mode>=1&&this.mode<=3)log('sig',`${this.n.code}: all-red extended, pedestrian still on the crossing`)}return}this.pedExt=false;
  if((this.phase===2||this.phase===5)&&ambs.some(a=>a.state==='enroute'&&a.mode==='turn'&&a.route.nodes[a.ei+1]===this.j)){this.t=.5;if(!this.arExt){this.arExt=true;log('sig',`${this.n.code}: all-red extended, ambulance still clearing the junction box`)}return}
  this.arExt=false;
  this.phase=next;this.t=PH_DUR[next];
  if(this.pay&&!live&&next===(this.pay.axis==='V'?0:3)){this.t+=this.pay.extra;Flush.pay+=this.pay.extra;this.payShow={t:simT,extra:this.pay.extra,H:this.pay.H};log('sig',`${this.n.code}: 🔁 payback green: cross street gets +${this.pay.extra} s extra green for the vehicles held ${Math.round(this.pay.H)} s by the ambulance (fairness)`);this.pay=null}
  if(live&&(this.mode!==1||this.due())&&next===(w.axis==='V'?0:3)&&this.mode!==3){this.setMode(3);this.hold=0;this.onGreen(w,false)}
  if(this.mode===5&&(next===0||next===3)){this.setMode(0);log('sig',`${this.n.code}: signal restored to normal`);pipe(4,`${this.n.code}: back to normal cycle`)}
 }
 settle(axis){const r=.08+.45*crossCong(this.j,axis);let H=0;if(this.forced)H=simT-this.forced.t;else if(this.natEnd!=null)H=Math.max(0,simT-this.natEnd);this.forced=null;this.natEnd=null;return r*H*H}
 passed(amb,cancel){
  const had=this.req.find(r=>r.amb===amb);this.req=this.req.filter(r=>r.amb!==amb);if(this.cur===amb)this.cur=null;if(!had)return;
  if(this.conf&&this.conf.l===amb&&!this.conf.resolved){this.conf.resolved=true;if(this.confRec)this.confRec.resolved=true;log('conf',`${this.n.code}: Ambulance ${amb} cleared on its own phase before ${this.conf.w}'s priority window. Conflict resolved safely, no conflicting greens`)}
  const Hh=this.forced?simT-this.forced.t:this.natEnd!=null?Math.max(0,simT-this.natEnd):0;
  const C=this.settle(had.axis);this.lastCost=C;if(!cancel&&Hh>6)this.pay={axis:had.axis==='V'?'H':'V',extra:Math.min(14,Math.round(Hh*.5)),H:Hh};stats.city+=C;const A=ambs.find(x=>x.id===amb);if(A)A.cityCost=(A.cityCost||0)+C;
  if(cancel)log('sig',`${this.n.code}: priority request cancelled (route changed)`);
  if(this.req.length){this.evaluate()}
  else{this.conf=null;this.confRec=null;this.t=clamp(this.t,2,6);if(cancel)this.setMode(5);else this.setMode(4)}
 }
 toRestore(){this.setMode(5);this.t=clamp(this.t,2,6);this.forced=null;this.natEnd=null}
 goSafe(){this.safe=true;this.pay=null;if(this.mode>=1&&this.mode<=5){log('net',`${this.n.code}: link lost → finishing current phase, then local fixed timing`);this.setMode(6)}this.req=[];this.cur=null;this.conf=null;this.forced=null;this.natEnd=null;if(this.phase===0||this.phase===3)this.t=Math.min(this.t,5)}
 goOnline(){this.safe=false;if(this.mode===6)this.setMode(0)}
}
function crossCong(j,axis){const es=adj[j].filter(o=>o.e.axis!==axis).map(o=>o.e.cong);return es.length?es.reduce((a,b)=>a+b,0)/es.length:.3}
let ctrls=[];
