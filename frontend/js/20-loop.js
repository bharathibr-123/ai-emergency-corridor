'use strict';
/* ================= 15. LOOP ================= */
function step(dt){simT+=dt;TrafficEngine.update(dt);Net.update();Net.tick();for(const c of ctrls)c.update(dt);computeWave();Peds.update(dt);updWalkers(dt);if(simT-(Clear.lt||-9)>=.25){Clear.lt=simT;Clear.tick()}updVehicles(dt);
 for(const a of ambs)if(a.state==='enroute'||a.state==='arrived')updAmb(a,dt);
 for(const a of ambs){if(a.state==='enroute')a.odo=(a.odo||0)+a.v*dt;if(a.pat&&a.state!=='ready')vitalsTick(a,dt)}for(const G of ghosts)ghostStep(G,dt);waveLog();
 for(const a of ambs)if(a.state==='enroute'){corridorTick(a);gpsTick(a);if(simT-a.lastRR>1.5){a.lastRR=simT;if(a.pendingDest!==undefined){const nd=a.pendingDest;const r=rerouteCheck(a,true,nd);if(r){delete a.pendingDest;log('route',`Destination changed to ${HOSP[nd].name}: new route ${routeCodes(r.alt.nodes)}, ETA ${fmt(r.eta)}`);showBanner('ok','🏥 NEW HOSPITAL ROUTE',[`${HOSP[nd].name} · ETA ${fmt(r.eta)}`,'New green wave created'],5)}}else rerouteCheck(a)}prealert(a)}
 Vision.tick();PredWatch.tick();WhatIf.tick();Fleet.tick();Flush.tick();Loss.tick(dt);
 if(mission.extra&&mission.extra.left>0&&simT>=mission.extra.next&&enr()){const ex=mission.extra;let r=null;if(ex.left===1&&!ambs.some(x=>x.id==='B'))r=addSecond();if(!r)r=dispatchAmb();ex.left--;ex.next=simT+14;if(r)focusTab('fleet');updButtons()}
 for(const c of ctrls)if(c.light('V')==='G'&&c.light('H')==='G')stats.viol++}
let lastNow=performance.now(),uiT=0;
function frame(now){
 const rdt=Math.min(.1,(now-lastNow)/1000);lastNow=now;
 if(replay){if(replay.playing){replay.f=Math.min(rec.frames.length-1,replay.f+rdt*mult*(+$('rSpd').value)/2/.25);if(replay.f>=rec.frames.length-1)replay.playing=false;$('rPlay').textContent=replay.playing?'Pause':'Play'}const S=rec.frames[Math.floor(replay.f)];render(S);drawLens(S);if(now-uiT>150){uiT=now;updateUI(S,true)}}
 else{if(!paused){let sdt=rdt*mult;while(sdt>1e-6){const h=Math.min(.05,sdt);step(h);sdt-=h}}demoTick();refreshCong();
  const S=snapshot();lastSnap=S;render(S);drawLens(S);Enf.capture();
  if(rec.on&&!paused&&simT-rec.last>=.25){rec.frames.push(S);rec.last=simT;if(simT>rec.stopAt){rec.on=false;updButtons()}}
  if(now-uiT>220){uiT=now;updateUI(S,false)}}
 requestAnimationFrame(frame)}
