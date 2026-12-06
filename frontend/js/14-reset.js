'use strict';
/* ================= 10. RESET / SCENARIOS ================= */
function resetAll(key){
 if(replay)exitReplay();
 scen=SCN[key||$('scn').value];rnd=mulberry32(scen.seed);simT=0;baseClock=new Date();
 edges.forEach(e=>{e.base=nodes[e.a].type==='P'||nodes[e.b].type==='P'?.3:scen.cong(e);e.cong=e.base;e.jam=false});TrafficEngine.init();refreshCong();HOSP.forEach(h=>h.closedNow=false);vehSeq=0;
 DENS=+$('dens').value;veh=[];spawnInitial(Math.round(scen.veh*DENS));ctrls=[];for(let j=0;j<NJ;j++)ctrls.push(new Ctrl(j));seedQueues();Flush.reset();lensSel=null;Peds.spawn(Math.min(110,Math.round(36*DENS)));spawnWalkers(Math.round(80*DENS));Fleet.reset();xaiList=[];aiDecisions=0;Clear.reset();Vision.reset();bannerObj=null;WhatIf.netT=null;WhatIf.pending=null;WhatIf.result=null;
 ambs=[];events=[];evVer++;conflicts=[];authLog=[];commFx=[];spoofFx=null;mission={state:'STANDBY'};recInfo=null;
 stats={net:0,spoof:0,viol:0,city:0};ghosts=[];waveMap=new Map();vmsLit=new Set();vmsLogged=new Set();waveSegs=[];alerted=new Set();KSENS=+$('cityk').value;SIREN=$('tSiren').checked;GHOSTS=$('tGhost').checked;Net.online=true;Net.state='ONLINE';Net.q=[];rec.frames=[];rec.on=false;demo=null;narr=null;paused=false;$('bPause').textContent='PAUSE';
 commReset();
 City.reset();Enf.reset();Loss.reset();Voice.reset();if(typeof API!=='undefined')API.reset();City.set($('cityMode').value,false);
 log('sys',`Scenario loaded: ${scen.name}. Simulated traffic running on ${scen.veh} vehicles`);
 updButtons();refreshRec();
}
function refreshRec(){if(mission.state!=='STANDBY')return;recInfo=recommend(+$('site').value,$('etype').value)}
