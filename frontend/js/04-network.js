'use strict';
/* ================= 4. NETWORK (simulated link with latency + failure) ================= */
const Net={online:true,state:'ONLINE',stT:0,q:[],
 send(j,msg,lat){if(!this.online)return false;this.q.push({at:simT+(lat??.6),j,msg});return true},
 tick(){if(!this.q.length)return;const due=[],rest=[];for(const m of this.q)(m.at<=simT?due:rest).push(m);this.q=rest;for(const m of due)if(this.online)ctrls[m.j].receive(m.msg)},
 fail(){if(!this.online)return;this.online=false;this.q=[];this.state='NETWORK FAILURE';this.stT=simT;stats.net++;log('net','Communication link lost (simulated network failure)');log('net','Ambulances continue on last valid route using onboard navigation')},
 restore(){if(this.online)return;this.online=true;this.state='NETWORK RESTORED';this.stT=simT;ctrls.forEach(c=>c.goOnline());log('net','Network restored, controllers accepting authenticated commands again')},
 update(){
  if(this.state==='NETWORK FAILURE'&&simT-this.stT>2){this.state='LOCAL SAFE MODE';this.stT=simT;log('net','No heartbeat for 2 s → signal controllers enter LOCAL SAFE MODE');ctrls.forEach(c=>c.goSafe())}
  else if(this.state==='NETWORK RESTORED'&&simT-this.stT>2){this.state='SYSTEM SYNCHRONIZED';this.stT=simT;log('net','System synchronized, resending priority requests for upcoming junctions');for(const a of ambs){for(const k in a.jrec){const r=a.jrec[k];if(r.st==='REQUESTED')r.st='MONITOR';r.lost=false}}}
  else if(this.state==='SYSTEM SYNCHRONIZED'&&simT-this.stT>6){this.state='ONLINE'}
 }};
