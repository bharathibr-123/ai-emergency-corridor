'use strict';
/* ================= 12. SNAPSHOT / REPLAY ================= */
function buildTags(){const tags=[];const seen=new Set();
 for(const a of ambs){if(a.state!=='enroute')continue;for(const u of (a.ups||[]).slice(0,3)){if(seen.has(u.node))continue;seen.add(u.node);const c=ctrls[u.node],r=a.jrec[u.node];let text,col,md=c.mode;
  if(c.mode!==0){const held=c.conf&&c.conf.l===a.id&&c.cur!==a.id;text=`${nodes[u.node].code} · ${held?'HELD (CONFLICT)':c.mode===1?'JIT GREEN IN '+Math.max(0,Math.round(c.dueIn()+5))+' s':MODE_LBL[c.mode]} · ${Math.round(u.eta)} s`;col=held?'#d92d20':MODE_COL[c.mode]}
  else if(r&&r.dec&&r.st==='MONITOR'){text=`${nodes[u.node].code} · ${DLBL[r.dec.kind]}`;col=DCOL[r.dec.kind]}
  else{text=`${nodes[u.node].code} · prepares at ${r&&r.act?r.act.d:'–'} m`;col='#64748b'}
  tags.push({j:u.node,text,col,md})}}
 for(let j=0;j<NJ;j++)if(!seen.has(j)&&ctrls[j].mode!==0)tags.push({j,text:`${nodes[j].code} · ${MODE_LBL[ctrls[j].mode]}`,col:MODE_COL[ctrls[j].mode],md:ctrls[j].mode});
 return tags}
function metricsFor(a){
 const n=a.route.nodes,en=a.state==='enroute';const e=en?edgeBetween(n[a.ei],n[a.ei+1]):null;const rem=emRemaining(a);const el=(a.state==='arrived'?a.tArr:simT)-a.t0;const normal=normalTime(a);const f=GPS.read(a);
 const ups=a.ups||[];const crossing=en&&a.mode==='turn'?n[a.ei+1]:null;const nu=ups.find(u=>u.node!==crossing);const nr=nu&&a.jrec[nu.node];
 const jl=[];if(a.lastPassed!=null)jl.push({code:nodes[a.lastPassed].code,name:nodes[a.lastPassed].name,st:'PASSED',col:'#64748b',sub:'Ambulance passed, junction returning to normal'});
 for(const u of ups.slice(0,5)){const c=ctrls[u.node],r=a.jrec[u.node];let st,col;if(r&&r.st==='REQUESTED'){const held=c.conf&&c.conf.l===a.id&&c.cur!==a.id;st=held?'HELD (CONFLICT)':c.mode===0?'REQUEST SENT':c.mode===1?'JIT GREEN IN '+Math.max(0,Math.round(c.dueIn()+5))+' s':MODE_LBL[c.mode];col=held?'#d92d20':MODE_COL[c.mode]}else if(r&&r.dec&&r.st==='MONITOR'){st=DLBL[r.dec.kind];col=DCOL[r.dec.kind]}else{st='NOT YET DECIDED';col='#94a3b8'}
  jl.push({code:nodes[u.node].code,name:nodes[u.node].name,st,col,sub:`${(u.dm/1000).toFixed(2)} km · ETA ${Math.round(u.eta)} s · prepares at ${r&&r.act?r.act.d:activation(a,u.k).d} m`})}
 return{id:a.id,vid:a.vid,prio:a.prio,color:a.color,state:a.state,kmh:Math.round(a.v*M*3.6/(a.mode==='turn'?2.4:1)),lat:f.lat,lon:f.lon,brg:f.brg,dir:f.dir,road:e?`${e.road} (${nodes[n[a.ei]].code||'edge'} → ${nodes[n[a.ei+1]].code||'edge'})`:HOSP[a.hosp].name,
  cur:crossing!=null?`Crossing ${nodes[crossing].code} ${nodes[crossing].name}`:a.lastPassed!=null?`${nodes[a.lastPassed].code} ${nodes[a.lastPassed].name} (passed)`:'–',
  next:nu?`${nodes[nu.node].code} ${nodes[nu.node].name}`:'Hospital approach',nextSub:nu?`${(nu.dm/1000).toFixed(2)} km · ETA ${Math.round(nu.eta)} s`:'',act:nr&&nr.act?nr.act:(nu?activation(a,nu.k):null),
  dest:HOSP[a.hosp].name,rem,normal,emTotal:el+rem,saved:normal-(el+rem),el,traffic:e?`${lvlName(e.cong)} (${Math.round(e.cong*100)}%)`:'–',trafCol:e?LVLCOL[lvlName(e.cong)]:'#64748b',
  comm:Net.state,gpsAge:a.lastFix!=null?simT-a.lastFix:null,auth:a.auth?a.auth.ok:null,jl,waiting:a.waiting,reroutes:a.reroutes.length,final:a.final||null,
  pat:a.pat?{hr:a.pat.hr,spo2:a.pat.spo2,sbp:a.pat.sbp,rr:a.pat.rr,acuity:a.pat.acuity,cls:clsOf(a.pat.acuity),gEl:goldenEl(a),w:urgencyW(a),hist:a.pat.hist,cond:a.pat.cond}:null,
  dec:(()=>{const u=ups.find(x=>a.jrec[x.node]&&a.jrec[x.node].dec&&a.jrec[x.node].st!=='PASSED');return u?{code:nodes[u.node].code,...a.jrec[u.node].dec}:null})(),decs:(a.decs||[]).map(x=>({...x})),cityCost:a.cityCost||0,...extraMetrics(a,ups)}}
let lastSnap=null;
function snapshot(){
 const V=new Float32Array(veh.length*5);let i=0;for(const v of veh){if(v.mode==='hidden')continue;V[i++]=v.x;V[i++]=v.y;V[i++]=v.ang;V[i++]=v.sty;V[i++]=(v.cmd==='MOVE LEFT'||v.cmd==='HOLD LEFT')?(v.off<14?5:2):v.cmd==='SLOW DOWN'?3:v.cmd==='HOLD POSITION'?4:v.alerted?1:0}
 const ph=new Int8Array(NJ),md=new Int8Array(NJ);ctrls.forEach((c,j)=>{ph[j]=c.phase;md[j]=c.mode});
 const now=performance.now();commFx=commFx.filter(c=>now-c.t0<2600);
 const comm=commFx.map(c=>{const a=ambs.find(x=>x.id===c.amb);return{x:a?a.x:CC.x,y:a?a.y:CC.y,j:c.j,p:(now-c.t0)/2600,ok:c.ok,col:a?a.color:'#1f6feb',id:c.amb}});
 let sp=null;if(spoofFx&&now<spoofFx.until)sp={x:spoofFx.v.x,y:spoofFx.v.y};
 return{t:simT,lens:lensInfo(),V:V.subarray(0,i),ph,md,cong:congArr,amb:ambs.map(a=>({id:a.id,x:a.x,y:a.y,ang:a.ang,state:a.state,color:a.color,waiting:a.waiting})),
  routes:ambs.filter(a=>a.route).map(a=>({nodes:a.route.nodes,endS:a.route.endS,ei:a.ei,x:a.x,y:a.y,color:a.color,state:a.state,first:a.first,rerouted:a.reroutes.length>0})),
  tags:buildTags(),comm,net:Net.state,spoof:sp,narr,m:ambs.filter(a=>a.route).map(metricsFor),mission:mission.state,corr:ctrls.some(c=>c.mode===3),
  g:ghosts.map(G=>({x:G.x,y:G.y,ang:G.ang,color:G.color,label:G.label,kind:G.kind,done:G.done,nodes:G.route.nodes,ei:G.ei,endS:G.route.endS,state:G.done?'arrived':'enroute'})),gm:ghostMetrics(),wave:waveSegs,vms:[...vmsLit],alerts:alerted.size,city:stats.city,
  ped:Float32Array.from(peds.flatMap(p=>[p.x,p.y,p.st==='cross'?1:0]).concat(walkers.flatMap(w=>[w.x,w.y,2+w.c]))),fleet:Fleet.marks.map(m=>({...m})),fl:Uint8Array.from(ctrls.map(c=>c.failed?1:0)),closed:edges.filter(e=>e.closed).map(e=>e.id),acc:edges.filter(e=>e.acc).map(e=>({id:e.id,from:e.acc.from,to:e.acc.to})),
  cands:mission.cands?{t:mission.cands.t,re:!!mission.cands.re,list:mission.cands.list.map(c=>({nodes:c.nodes,endS:c.endS,col:c.col,label:c.label,km:c.km,eta:c.eta,sel:c===mission.cands.sel}))}:null,
  plan:wavePlan(ambs[0]),pred:predRows(ambs[0]),clr:Clear.snap(),vis:Vision.data,banner:(bannerObj&&simT<bannerObj.until)?bannerObj:null,ai:aiDecisions,hospRec:recInfo}}
let replay=null;
function startReplay(){if(!rec.frames.length)return;closeModal();replay={f:0,playing:true};$('rbar').classList.remove('hide');$('rSeek').max=rec.frames.length-1;$('narr').classList.add('hide')}
function exitReplay(){replay=null;$('rbar').classList.add('hide')}
