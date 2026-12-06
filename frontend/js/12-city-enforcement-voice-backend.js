'use strict';
/* ================= 9c. CITY CONDITIONS · ENFORCEMENT · TIME-LOSS MAP · DRIVER PHONE · VOICE ================= */
let RAINF=1,HEAT=false;

function reportExtra(){const top=Loss.top(6);const cs=Enf.cases;const cm={normal:'Normal day',dasara:'🐘 Dasara event',rain:'🌧 Heavy rain'}[City.mode];
 HEAT=true;const th=$('tHeat');if(th)th.checked=true;
 let h=`<h3 style="margin:14px 0 6px;font-size:14px">Where ambulances lost time <span class="simtag">TIME-LOSS MAP</span></h3><div class="fine" style="margin:0 0 6px">City condition: <b>${cm}</b>. Total time lost below free-flow speed across the fleet: <b>${Math.round(Loss.total)} s</b>. The heatmap is now switched on in the map behind this report.</div>`;
 if(top.length)h+=`<table class="losstbl"><thead><tr><th>#</th><th>Place</th><th>Time lost</th><th>Main cause</th><th>Suggestion for the city</th></tr></thead><tbody>${top.map((r,i)=>`<tr><td>${i+1}</td><td><b>${r.place}</b><br><span style="color:#64748b">Ambulance ${[...r.amb].join(', ')}</span></td><td><b style="color:#b42318">${Math.round(r.lost)} s</b></td><td>${LCAUSE[r.main]}</td><td>${r.rec}</td></tr>`).join('')}</tbody></table>`;
 h+=`<h3 style="margin:14px 0 6px;font-size:14px">Enforcement camera <span class="simtag">SIMULATED EVIDENCE · NO CHALLAN ISSUED</span></h3><div class="fine" style="margin:0">${cs.length?`<b>${cs.length}</b> driver${cs.length>1?'s':''} did not give way (${cs.map(c=>c.plate).join(', ')}), delaying ambulances by <b>${cs.reduce((t,c)=>t+c.delay,0).toFixed(1)} s</b> in total. All moved aside after the phone + camera warning. ${Clear.issued.size} drivers received a phone alert during the mission.`:`No violations recorded. ${Clear.issued.size} drivers received a phone alert during the mission.`}</div>`;
 return h}
function hstr(t){let h=7;for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;return Math.abs(h)}
const PAL=[7,8,12,13];// J8 Railway Station · J9 Gandhi Square · J13 Lakshmipuram · J14 Hardinge Circle (around the Palace grounds)
const City={mode:'normal',closed:[],water:[],crowdJ:[],evs:[],
 reset(){this.mode='normal';this.closed=[];this.water=[];this.crowdJ=[];this.evs=[];RAINF=1},
 set(m,live){if(m===this.mode)return;if(this.mode!=='normal')this.clear(live);this.mode=m;if(m==='dasara')this.dasara(live);else if(m==='rain')this.rain(live);
  if(live){for(const a of ambs)a.lastRR=-9;WhatIf.ghostDetour()}},
 clear(live){for(const id of this.closed)edges[id].closed=false;for(const ev of this.evs)ev.dur=Math.max(0,simT-ev.t0);peds=peds.filter(p=>!p.crowd);walkers=walkers.filter(w=>!w.crowd);RAINF=1;this.closed=[];this.water=[];this.crowdJ=[];this.evs=[];if(live){log('traffic','City condition back to a normal day');Voice.say('City condition back to normal.',2)}},
 ev(e,peak,kind,live){TrafficEngine.addEvent(e,{peak,rise:live?25:1,kind});this.evs.push(e.ev[e.ev.length-1])},
 dasara(live){this.crowdJ=PAL.slice();const hospE=new Set(HOSP.map(h=>h.e&&h.e.id));
  for(const[a,b]of[[7,8],[8,13]]){const e=edgeBetween(a,b);if(e&&!hospE.has(e.id)){e.closed=true;this.closed.push(e.id)}}
  const seen=new Set();for(const j of PAL)for(const o of adj[j]){if(o.e.closed||seen.has(o.e.id))continue;seen.add(o.e.id);this.ev(o.e,.2,'dasara',live)}
  for(const j of PAL)for(let i=0;i<16;i++){const o=adj[j][i%adj[j].length];peds.push({j,from:o.to,axis:o.e.axis,side:rnd()<.5?-1:1,u:-1.3,st:'wait',wait:1+rnd()*14,spd:2.4+rnd()*.8,x:0,y:0,crowd:true})}
  const ce=[...seen].map(id=>edges[id]).concat(this.closed.map(id=>edges[id]));for(let i=0;i<150;i++){const e=ce[i%ce.length];const d=rnd()<.5;const f=d?e.a:e.b,t=d?e.b:e.a;const g=geomOf(f,t);walkers.push({f,t,s:R+rnd()*Math.max(1,g.L-2*R),spd:.9+rnd()*.8,side:rnd()<.5?1:-1,c:i%7,x:0,y:0,crowd:true})}
  Peds.pos();
  log('traffic',`🐘 Dasara event mode: procession route ${this.closed.map(id=>nodes[edges[id].a].code+'–'+nodes[edges[id].b].code).join(', ')} closed around the Palace, crowds at ${PAL.map(j=>nodes[j].code).join(', ')}, diverted traffic on nearby roads`);
  xai({icon:'🐘',title:'DASARA EVENT MODE',tone:'#b45309',cause:'Jamboo Savari procession: Palace-side roads barricaded, heavy pedestrian crowds',decision:'Treat closed roads as impassable; add crowd crossing time at Palace junctions',action:'Ambulance routes re-planned around the procession; crowd junctions get longer all-red checks',result:'Ambulances avoid the Palace area unless it is the only way'});
  showBanner('warn','🐘 DASARA EVENT MODE',['Procession roads around the Palace closed','Pedestrian crowds at J8, J9, J13, J14','Ambulances re-planned around the event'],7);
  Voice.say('Dasara event mode. Palace procession roads are closed. Ambulances are being routed around the crowds.',2)},
 rain(live){RAINF=.82;for(const[a,b]of[[10,15],[16,17],[3,8]]){const e=edgeBetween(a,b);if(!e)continue;this.water.push(e.id);this.ev(e,.42,'water',live)}
  log('traffic',`🌧 Heavy rain: all speeds −18%, waterlogging on ${this.water.map(id=>edges[id].road+' '+nodes[edges[id].a].code+'–'+nodes[edges[id].b].code).join(', ')}`);
  xai({icon:'🌧',title:'HEAVY RAIN MODE',tone:'#1d4ed8',cause:'Rain reduces safe speed; 3 low-lying roads waterlogged',decision:'Use rain speeds in every ETA; treat waterlogged roads as very slow',action:'Routes and green timings recomputed with rain-adjusted travel times',result:'ETAs stay honest; ambulances avoid flooded roads'});
  showBanner('warn','🌧 HEAVY RAIN ALERT',['All vehicle speeds −18%','Waterlogged: '+this.water.map(id=>nodes[edges[id].a].code+'–'+nodes[edges[id].b].code).join(', '),'ETAs and green timings use rain speeds'],7);
  Voice.say('Heavy rain alert. Waterlogged roads ahead. Vehicle speeds reduced. Drive carefully.',2)}};
function drawCity(now){
 if(City.mode==='dasara'){const A=nodes[7],B=nodes[13];const x0=A.x+R+10,y0=A.y+R+10,x1=B.x-R-10+(nodes[8].x-nodes[7].x),y1=B.y-R-10;
  const per=[];for(let x=x0;x<=x1;x+=13){per.push([x,y0],[x,y1])}for(let y=y0;y<=y1;y+=13){per.push([x0,y],[x1,y])}
  per.forEach(([x,y],i)=>{const on=((Math.floor(now/350)+i)%3)!==0;ctx.fillStyle=on?(i%2?'#ffb703':'#fb8500'):'rgba(251,133,0,.25)';ctx.beginPath();ctx.arc(x,y,2.3,0,7);ctx.fill()});
  for(const id of City.closed){const e=edges[id],a=nodes[e.a],b=nodes[e.b];const L=Math.hypot(b.x-a.x,b.y-a.y),ux=(b.x-a.x)/L,uy=(b.y-a.y)/L;for(let d=R+6;d<L-R-6;d+=11)for(const sd of[-33,33]){const k=Math.floor(d/11);ctx.fillStyle=((Math.floor(now/300)+k)%2)?['#ef4444','#f59e0b','#22c55e','#3b82f6'][k%4]:'rgba(0,0,0,.08)';ctx.beginPath();ctx.arc(a.x+ux*d-uy*sd,a.y+uy*d+ux*sd,2,0,7);ctx.fill()}
   label(ctx,'🐘 DASARA PROCESSION · CLOSED',(a.x+b.x)/2,(a.y+b.y)/2-(e.axis==='H'?44:0),'#b45309',9,true)}
  label(ctx,'✨ PALACE ILLUMINATED · CROWDS',(x0+x1)/2,y0+12,'#b45309',9,true)}
 if(City.mode==='rain'){for(const id of City.water){const e=edges[id],a=nodes[e.a],b=nodes[e.b];const L=Math.hypot(b.x-a.x,b.y-a.y),ux=(b.x-a.x)/L,uy=(b.y-a.y)/L;ctx.fillStyle='rgba(37,99,235,.22)';for(let d=R+12;d<L-R-8;d+=22){ctx.beginPath();ctx.ellipse(a.x+ux*d,a.y+uy*d,13+((d*7)%6),9,Math.atan2(uy,ux),0,7);ctx.fill()}label(ctx,'💧 WATERLOGGED',(a.x+b.x)/2,(a.y+b.y)/2-(e.axis==='H'?42:0),'#1d4ed8',9,true)}
  ctx.fillStyle='rgba(30,58,95,.05)';ctx.fillRect(0,0,WW,WH);ctx.strokeStyle='rgba(71,105,150,.32)';ctx.lineWidth=1;ctx.beginPath();for(let i=0;i<220;i++){const x=((hstr('r'+i)%1000)/1000*WW+now*.09*(1+i%3))%(WW+40)-20,y=((hstr('y'+i)%1000)/1000*WH+now*.35*(1+i%2))%(WH+40)-20;ctx.moveTo(x,y);ctx.lineTo(x-4,y+12)}ctx.stroke()}}
/* ---- Enforcement camera: drivers who do not give way (simulated evidence) ---- */
const Enf={cases:[],shot:[],html:'',
 reset(){this.cases=[];this.shot=[];this.html=''},
 plate(v){return 'KA-09-SIM-'+String(100+hstr(v.id)%900)},
 flag(v){if(v.case||v.stubT<2.5||this.cases.length>=14)return;const J=nodes[v.to];const c={id:v.id,plate:this.plate(v),type:({car:'Car',bus:'Bus',bike:'Two-wheeler',auto:'Auto-rickshaw',truck:'Truck',van:'Van / tempo',cycle:'Bicycle'})[STY[v.sty].type]||'Vehicle',amb:v.ambId,code:J.type==='J'?J.code:'city edge',jname:J.type==='J'?J.name:'',t:simT,delay:0,v,img:null,done:false};v.case=c;this.cases.push(c);this.shot.push(c);
  log('clear',`📸 Enforcement camera: ${c.plate} (${c.type}) not giving way to Ambulance ${c.amb} near ${c.code}. Driver warned on phone; evidence recorded (simulated)`);
  Voice.say(`Vehicle ${c.plate.replace(/-/g,' ').split('').join(' ')}, you are blocking an ambulance. Move left immediately.`,2,'enf'+c.id)},
 capture(){if(!this.shot.length)return;for(const c of this.shot){try{const oc=document.createElement('canvas');oc.width=260;oc.height=170;const o=oc.getContext('2d');const ww=120,wh=ww*17/26;o.drawImage(cvs,(c.v.x-ww/2-LV.ox)*LV.k,(c.v.y-wh/2-LV.oy)*LV.k,ww*LV.k,wh*LV.k,0,0,260,170);o.strokeStyle='#ff2d20';o.lineWidth=3;o.strokeRect(105,62,50,46);o.fillStyle='rgba(0,0,0,.65)';o.fillRect(0,148,260,22);o.fillStyle='#fff';o.font='bold 11px monospace';o.fillText(`● REC ${clockAt(c.t)}  ${c.code}  ${c.plate}`,6,163);c.img=oc.toDataURL('image/jpeg',.82)}catch(e){c.img=''}}this.shot=[]},
 ui(){const box=$('evCards');if(!box||!this.cases.length)return;for(const c of this.cases)if(!c.done&&(c.v.stubT>=7||c.v.mode!=='road'||!veh.includes(c.v)))c.done=true;
  const h=this.cases.slice().reverse().map(c=>`<div class="evc">${c.img?`<img src="${c.img}" alt="Camera snapshot of ${c.plate}">`:'<img alt="">'}<div class="b"><span class="pl">${c.plate}</span> · ${c.type}<br>Did not give way to <b>Ambulance ${c.amb}</b> near ${c.code} ${c.jname} at ${clockAt(c.t)}<br>Ambulance delayed: <b class="bad">${c.delay.toFixed(1)} s</b><br>${c.done?'<span class="ok">✓ Moved aside after phone + camera warning</span>':'<span class="bad">● Still blocking: warning on driver\'s phone</span>'}<br><span style="color:#64748b">Rule: Motor Vehicles Act s.194E, failing to give way to an emergency vehicle (fine up to ₹10,000)</span></div></div>`).join('');
  if(h!==this.html){this.html=h;box.innerHTML=h}}};
function clockAt(t){const d=new Date(baseClock.getTime()+t*1000);return d.toTimeString().slice(0,8)}
/* ---- Time-loss map: where ambulances lose seconds, and why ---- */
const LCAUSE={signal:'waiting at red signal',queue:'stuck behind a red-light queue',traffic:'slow traffic on the road',blocker:'driver not giving way',crowd:'pedestrian crowd crossing',water:'waterlogged road',junction:'slow turn through the junction'};
const Loss={m:new Map(),total:0,
 reset(){this.m=new Map();this.total=0},
 tick(dt){for(const a of ambs){if(a.state!=='enroute'||!a.route)continue;const vf=VA*a.vfac*RAINF;const lost=dt*clamp(1-a.v/Math.max(.1,vf),0,1);if(lost<=1e-4)continue;const n=a.route.nodes;let key,cause;
  if(a.mode==='turn'){const j=n[a.ei+1];key='j'+j;cause=City.crowdJ.includes(j)?'crowd':'junction'}
  else{const f=n[a.ei],t=n[a.ei+1],e=edgeBetween(f,t);const g=geomOf(f,t);const nearEnd=g.L-a.s<75;
   if(a.blkV&&a.blkV.stub&&(a.blkV.stubT||0)<7){cause='blocker';key='e'+e.id;if(a.blkV.case)a.blkV.case.delay+=lost}
   else if(a.blocked&&nodes[t].type==='J'){cause='queue';key='j'+t}
   else if(a.waiting&&nearEnd&&nodes[t].type==='J'){cause=City.crowdJ.includes(t)&&pedsOnAny(t)?'crowd':'signal';key='j'+t}
   else{cause=City.water.includes(e.id)?'water':'traffic';key='e'+e.id}}
  let r=this.m.get(key);if(!r){r={key,lost:0,c:{},amb:new Set()};this.m.set(key,r)}r.lost+=lost;r.c[cause]=(r.c[cause]||0)+lost;r.amb.add(a.id);this.total+=lost}},
 name(k){if(k[0]==='j'){const n=nodes[+k.slice(1)];return`${n.code} ${n.name}`}const e=edges[+k.slice(1)];return`${e.road} (${nodes[e.a].code}–${nodes[e.b].code})`},
 top(k=6){return[...this.m.values()].sort((a,b)=>b.lost-a.lost).slice(0,k).map(r=>{const main=Object.entries(r.c).sort((a,b)=>b[1]-a[1])[0][0];return{...r,main,place:this.name(r.key),rec:this.rec(r.key,main)}})},
 rec(k,c){const nm=this.name(k),code=nm.split(' ')[0];return({signal:`Add GPS priority receiver + longer detection at ${code} so the green opens earlier`,queue:`Queue-counting camera + early queue release at ${code}; paint a yellow box so the approach does not jam`,traffic:`No-parking enforcement + emergency/bus lane on ${nm}`,blocker:`Enforcement camera + public awareness on ${nm}: drivers not giving way`,crowd:`Event marshals and a barricaded crossing at ${code} during festivals`,water:`Fix drainage on ${nm}: waterlogging slows ambulances`,junction:`Improve turning space / box marking at ${code}`})[c]}};
function pedsOnAny(j){return peds.some(p=>p.j===j&&p.st==='cross')}
function drawHeat(){const top=[...Loss.m.values()];if(!top.length)return;const mx=Math.max(...top.map(r=>r.lost));
 for(const r of top){const f=r.lost/mx;if(f<.05)continue;const col=`rgba(${Math.round(220+35*f)},${Math.round(160-130*f)},${Math.round(40-30*f)},${.25+.5*f})`;
  if(r.key[0]==='e'){const e=edges[+r.key.slice(1)],a=nodes[e.a],b=nodes[e.b];ctx.strokeStyle=col;ctx.lineWidth=10+22*f;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.lineCap='butt'}
  else{const n=nodes[+r.key.slice(1)];ctx.fillStyle=col;ctx.beginPath();ctx.arc(n.x,n.y,18+30*f,0,7);ctx.fill()}}
 Loss.top(4).forEach((r,i)=>{let x,y;if(r.key[0]==='e'){const e=edges[+r.key.slice(1)];x=(nodes[e.a].x+nodes[e.b].x)/2;y=(nodes[e.a].y+nodes[e.b].y)/2}else{const n=nodes[+r.key.slice(1)];x=n.x;y=n.y}label(ctx,`⏱ #${i+1} −${Math.round(r.lost)} s`,x,y+4,'#b42318',10,true)})}
/* ---- Driver phone alert (simulated connected-driver app) ---- */
const Phone={sel:null,html:''};
function phoneUI(){const box=$('phoneCol');if(!box)return;const stub=veh.find(v=>v.stub&&v.stubT>0&&v.stubT<7&&v.ambD<45&&v.mode==='road');let sel=null;
 if(stub)sel={v:stub,amb:stub.ambId,d:stub.ambD*M,cmd:'MOVE LEFT NOW',warn:true};
 else{const L=lastSnap&&lastSnap.lens;const c=Clear.list.filter(x=>x.cmd!=='HOLD POSITION'&&x.v&&(!L||x.amb===L.amb)).sort((a,b)=>a.d-b.d)[0];if(c)sel={v:c.v,amb:c.amb,d:c.d,cmd:c.cmd,warn:false}}
 Phone.sel=sel;const A=sel&&ambs.find(a=>a.id===sel.amb);const tm=clockAt(simT).slice(0,5);
 const h=`<div class="phone"><div class="pscr"><div class="pbar"><span>${tm}</span><span>4G ▮▮▮</span></div><div class="papp">🧭 Navigation · driver app</div>${sel?`<div class="pmap"><i></i><em>🚗</em></div><div class="palert ${sel.warn?'red':''}">🚑 AMBULANCE ${sel.amb} BEHIND YOU<b>${Math.round(sel.d)} m</b></div><div class="pcmd">${sel.cmd==='SLOW DOWN'?'⬇ SLOW DOWN':sel.cmd==='HOLD LEFT'?'⬅ STAY LEFT':'⬅ '+sel.cmd}</div><div class="psub">${sel.warn?'⚠ You are blocking an emergency vehicle. Camera recording.':`${A?A.prio:''} patient → ${A?HOSP[A.hosp].name:''}. Thank you for giving way.`}</div>`:'<div class="pidle">📱 No alert. When an ambulance is behind this driver, the alert appears here.</div>'}</div><div class="pfoot">Driver phone alert (simulated)<br>${Clear.issued.size} drivers alerted so far</div></div>`;
 if(h!==Phone.html){Phone.html=h;box.innerHTML=h}}
function drawPhoneMark(){const s=Phone.sel;if(!s||!s.v||s.v.mode!=='road')return;ctx.strokeStyle=s.warn?'#d92d20':'#1d4ed8';ctx.lineWidth=2;ctx.beginPath();ctx.arc(s.v.x,s.v.y,11,0,7);ctx.stroke();label(ctx,s.warn?'📱⚠':'📱',s.v.x,s.v.y-15,s.warn?'#d92d20':'#1d4ed8',9,true)}


/* ---- Backend client: uses the FastAPI command-centre API when the page is served by it; offline otherwise ---- */
const API={online:false,ws:null,mis:{},pend:{},evIdx:0,sentV:new Set(),lastWS:0,lastEv:0,lastStats:0,worldSent:false,
 async init(){if(location.protocol==='file:'){this.pill(false,'BACKEND: OFFLINE DEMO');return}
  try{const r=await fetch('api/health',{cache:'no-store'});if(!r.ok)throw 0;
   const me=await fetch('api/auth/me',{headers:this.h()});if(me.status===401){location.href='login.html?next='+encodeURIComponent(location.pathname);return}
   const u=await me.json();if(!['dispatcher','admin'].includes(u.role)){this.pill(false,'BACKEND: NEEDS DISPATCHER ROLE (you are '+u.role+')');return}
   this.online=true;this.pill(true);this.connect();log('sys','🖥 Signed in as '+u.username+' ('+u.role+'). Connected to the command-centre platform: missions, signed tokens, evidence and live stream are stored on the server')}
  catch(e){this.pill(false,'BACKEND: NOT REACHABLE')}},
 pill(on,t){const el=$('beStatus');if(!el)return;el.className='pill '+(on?'ok':'warn');el.textContent=on?'● BACKEND CONNECTED':'● '+t},
 reset(){this.mis={};this.pend={};this.evIdx=0;this.sentV=new Set();this.worldSent=false},
 nonce(){try{return crypto.randomUUID()}catch(e){return 'n'+Date.now()+Math.random().toString(36).slice(2)}},
 h(){return {'Content-Type':'application/json','Authorization':'Bearer '+(sessionStorage.getItem('emo_token')||'')}},
 async post(path,body){if(!this.online)return null;try{const r=await fetch(path,{method:'POST',headers:this.h(),body:JSON.stringify(body)});const j=await r.json();return r.ok?j:{error:j.detail||String(r.status)}}catch(e){return null}},
 connect(){try{const u=(location.protocol==='https:'?'wss://':'ws://')+location.host+location.pathname.replace(/[^/]*$/,'')+'ws/live?role=sim&token='+encodeURIComponent(sessionStorage.getItem('emo_token')||'');const w=new WebSocket(u);w.onopen=()=>{this.ws=w;this.worldSent=false};w.onclose=()=>{this.ws=null;if(this.online)setTimeout(()=>this.connect(),3000)};w.onerror=()=>{}}catch(e){}},
 tick(){if(!this.online||replay)return;const now=performance.now();
  for(const a of ambs){if(!a.route||a.state==='ready'||this.mis[a.id]||this.pend[a.id])continue;this.pend[a.id]=1;const site=nodes[a.route.nodes[0]];
   this.post('api/dispatch',{vehicle_id:a.vid,incident_type:a.pat?a.pat.cond:'General',severity:a.prio,site:site?site.code+' '+(site.name||''):'',hospital:HOSP[a.hosp].name,city_condition:City.mode}).then(r=>{this.pend[a.id]=0;
    if(r&&r.token){this.mis[a.id]={id:r.mission_id,token:r.token,req:new Set(),done:false};log('auth',`🖥 Server: mission #${r.mission_id} opened, signed emergency token (HMAC-SHA256) issued to ${a.vid}, valid ${Math.round(r.expires_in/60)} min`)}
    else{this.mis[a.id]={id:null,req:new Set(),fail:true};log('auth',`🖥 Server refused dispatch for ${a.vid}: ${r&&r.error||'no response'}`)}})}
  let sent=0;for(const a of ambs){const m=this.mis[a.id];if(!m||!m.token||a.state!=='enroute')continue;for(const k in a.jrec){const r=a.jrec[k];if(r.st!=='REQUESTED'||m.req.has(k)||sent>=3)continue;m.req.add(k);sent++;const u=(a.ups||[]).find(x=>x.node===+k);const code=nodes[+k].code;
    this.post('api/priority-request',{token:m.token,junction:code,eta_s:Math.max(0,u?u.eta:0),ts_ms:Date.now(),nonce:this.nonce()}).then(res=>{if(!res)return;if(res.accepted)log('auth',`🖥 Server verified priority request ${a.id} → ${code} ✓ (signature, expiry, registry, active mission, freshness, replay)`);else log('auth',`🖥 Server REJECTED priority request ${a.id} → ${code}: ${res.reason||res.error}`)})}}
  for(const a of ambs){const m=this.mis[a.id];if(!m||!m.id||m.done||a.state!=='arrived')continue;m.done=true;const f=a.final||{};
   this.post(`api/missions/${m.id}/complete`,{report:{ambulance:a.id,vehicle_id:a.vid,hospital:HOSP[a.hosp].name,saved_s:f.saved!=null?Math.round(f.saved):null,ai_trip_s:f.total!=null?Math.round(f.total):null,normal_s:f.normal!=null?Math.round(f.normal):null,reroutes:(a.reroutes||[]).length,blocked_s:Math.round(a.blkW||0),city_condition:City.mode}}).then(r=>{if(r&&r.ok)log('sys',`🖥 Server: mission #${m.id} (Ambulance ${a.id}) stored as COMPLETED`)})}
  for(const c of Enf.cases){if(!c.img||this.sentV.has(c)||!c.done)continue;this.sentV.add(c);this.post('api/violations',{plate:c.plate,vehicle_type:c.type,ambulance:c.amb,junction:c.code+' '+c.jname,delay_s:+c.delay.toFixed(1),sim_clock:clockAt(c.t),image_data_url:c.img}).then(r=>{if(r&&r.id)log('clear',`🖥 Server stored evidence #${r.id} for ${c.plate}`)})}
  if(now-this.lastEv>3000&&events.length>this.evIdx){this.lastEv=now;const batch=events.slice(this.evIdx,this.evIdx+250).map(e=>({t:+e.t.toFixed(1),cat:String(e.cat).slice(0,20),text:String(e.text).slice(0,600)}));this.evIdx+=batch.length;this.post('api/events',{events:batch})}
  if(this.ws&&this.ws.readyState===1&&now-this.lastWS>1000){this.lastWS=now;try{
   if(!this.worldSent){this.worldSent=true}
   this.ws.send(JSON.stringify({type:'snapshot',t:+simT.toFixed(1),clock:clockAt(simT),city:City.mode,net:Net.state,mission:mission.state,veh:veh.length,
    ambs:ambs.map(a=>{const u=(a.ups||[])[0];return{id:a.id,vid:a.vid,color:a.color,x:Math.round(a.x),y:Math.round(a.y),state:a.state,prio:a.prio,cond:a.pat?a.pat.cond:'',hosp:HOSP[a.hosp].name,eta:Math.round(a.state==='enroute'?emRemaining(a):0),kmh:Math.round(a.v/(VA)*55),next:u?nodes[u.node].code:'',blocked:!!a.blocked,saved:a.final?Math.round(a.final.saved):null,mission:this.mis[a.id]?this.mis[a.id].id:null}}),
    signals:ctrls.map(c=>({code:c.n.code,x:Math.round(c.n.x),y:Math.round(c.n.y),mode:c.mode,h:c.failed?'F':c.light('H'),v:c.failed?'F':c.light('V'),amb:c.cur||null})),
    closed:City.closed.map(id=>[nodes[edges[id].a].code,nodes[edges[id].b].code]),violations:Enf.cases.length,flushes:Flush.hist.length,lens:lastSnap&&lastSnap.lens?{amb:lastSnap.lens.amb,code:lastSnap.lens.code,st:lastSnap.lens.st,q:lastSnap.lens.q}:null}))}catch(e){}}}};
/* ---- Siren sound: synthesised two-tone wail/yelp, louder as the ambulance nears the watched junction ---- */
const Siren={C:null,o:null,g:null,l:null,lg:null,on:true,vol:0,mode:'',
 start(){if(this.C){if(this.C.state==='suspended')this.C.resume();return}try{const C=new(window.AudioContext||window.webkitAudioContext)();const o=C.createOscillator();o.type='sawtooth';o.frequency.value=950;const o2=C.createOscillator();o2.type='square';o2.frequency.value=475;const f=C.createBiquadFilter();f.type='lowpass';f.frequency.value=2200;const g=C.createGain();g.gain.value=0;const l=C.createOscillator();l.type='triangle';l.frequency.value=.32;const lg=C.createGain();lg.gain.value=330;const lg2=C.createGain();lg2.gain.value=165;l.connect(lg);lg.connect(o.frequency);l.connect(lg2);lg2.connect(o2.frequency);const m2=C.createGain();m2.gain.value=.25;o.connect(f);o2.connect(m2);m2.connect(f);f.connect(g);g.connect(C.destination);o.start();o2.start();l.start();Object.assign(this,{C,o,o2,g,l,lg,lg2})}catch(e){this.C=null}},
 update(){if(!this.C)return;let target=0,yelp=false,pitch=1;
  if(this.on&&!paused&&!replay&&mission.state!=='STANDBY'){const L=lastSnap&&lastSnap.lens;let best=1e9,bestA=null;
   const lx=L?L.jx:view.cx,ly=L?L.jy:view.cy;for(const a of ambs){if(a.state!=='enroute')continue;const d=Math.hypot(a.x-lx,a.y-ly);if(d<best){best=d;bestA=a}}
   if(bestA){target=Math.pow(clamp(1-best/520,0,1),1.4)*.11+.012;yelp=best<130;const u=(bestA.ups||[])[0];pitch=L&&L.amb===bestA.id&&L.st<6?1.035:.97}}
  if(window.speechSynthesis&&speechSynthesis.speaking)target*=.3;
  const t=this.C.currentTime;this.g.gain.setTargetAtTime(target,t,.25);const md=yelp?'yelp':'wail';if(md!==this.mode){this.mode=md;this.l.frequency.setTargetAtTime(yelp?3.4:.32,t,.1);this.lg.gain.setTargetAtTime(yelp?260:330,t,.1)}
  this.o.frequency.setTargetAtTime(950*pitch,t,.3);this.o2.frequency.setTargetAtTime(475*pitch,t,.3);this.vol=target}};
document.addEventListener('pointerdown',()=>{if($('tSirenSnd')&&$('tSirenSnd').checked)Siren.start()},{passive:true});
/* ---- Voice assistant: junction PA-style announcements (browser speech synthesis) ---- */
const Voice={mode:'alerts',q:[],said:new Set(),voice:null,spk:null,st:{arr:{},fl:0,net:'',narr:'',lens:''},
 init(){this.mode=$('voiceSel').value;if(!('speechSynthesis' in window))return;const pick=()=>{const vs=speechSynthesis.getVoices();this.voice=vs.find(v=>/en[-_]IN/i.test(v.lang))||vs.find(v=>/^en[-_](GB|US)/i.test(v.lang))||vs.find(v=>/^en/i.test(v.lang))||null};pick();speechSynthesis.onvoiceschanged=pick},
 reset(){this.q=[];this.said=new Set();this.spk=null;this.st={arr:{},fl:0,net:'',narr:'',lens:''};try{speechSynthesis.cancel()}catch(e){}},
 say(text,pri=1,key){if(key){if(this.said.has(key))return;this.said.add(key)}if(this.mode==='off')return;$('vTick').classList.remove('hide');$('vText').textContent='“'+text+'”';
  if(!('speechSynthesis' in window))return;if(pri>=3){try{speechSynthesis.cancel()}catch(e){}this.q=[]}if(this.q.length>=2&&pri<2)return;if(this.q.length>=3)this.q.shift();this.q.push(text);this.pump()},
 pump(){if(!('speechSynthesis' in window)||speechSynthesis.speaking||speechSynthesis.pending||!this.q.length)return;const t=this.q.shift();const u=new SpeechSynthesisUtterance(t);if(this.voice){u.voice=this.voice;u.lang=this.voice.lang}else u.lang='en-IN';u.rate=1.04;u.onend=()=>setTimeout(()=>this.pump(),220);u.onerror=()=>setTimeout(()=>this.pump(),220);try{speechSynthesis.speak(u)}catch(e){}},
 tick(){if(this.mode==='off'||replay)return;this.pump();
  for(const a of ambs){if(a.route&&a.state!=='ready')this.say(`Emergency alert. Ambulance ${a.id} dispatched with a ${a.prio.toLowerCase()} ${a.pat?a.pat.cond.toLowerCase():''} patient, heading to ${HOSP[a.hosp].name}.`,1,'dis'+a.id);
   if(a.state==='arrived')this.say(`Ambulance ${a.id} has reached ${HOSP[a.hosp].name}.${a.final&&a.final.saved>20?` Time saved, ${a.final.saved>=60?Math.floor(a.final.saved/60)+(a.final.saved>=120?' minutes ':' minute ')+Math.round(a.final.saved%60)+' seconds':Math.round(a.final.saved)+' seconds'}.`:''}`,1,'arr'+a.id)}
  const L=lastSnap&&lastSnap.lens;if(L&&L.st>=2&&L.st<=4&&L.path!=='natural'){const k='pa'+L.amb+L.j;if(!this.said.has(k)){this.spk={j:L.j,t:performance.now()};this.say(`Attention, ${L.name}. Ambulance approaching in ${Math.max(5,Math.round(L.eta/5)*5)} seconds. Please clear the lane.`,2,k)}}
  if(Fleet.log.length>this.st.fl){const l=Fleet.log[0];this.st.fl=Fleet.log.length;this.say(`Two ambulances approaching junction ${l.code}. Ambulance ${l.w} goes first. Ambulance ${l.l} ${l.rer?'is rerouted':'waits briefly'}.`,2)}
  if(Net.state!==this.st.net){const was=this.st.net;this.st.net=Net.state;if(Net.state==='LOCAL SAFE MODE')this.say('Network connection lost. Signals switched to local safe mode.',3);else if(was==='LOCAL SAFE MODE'||was==='RESTORING')this.say('Network restored. Signal coordination resumed.',2)}
  if(this.mode==='all'&&demo){const n=($('narrT')||{}).textContent||'';if(n&&n!==this.st.narr){this.st.narr=n;this.say(n.replace(/[🔍🚑🎬🐘🌧📡⚠✓→·]/g,' ').replace(/\s+/g,' '),1)}}},
 drawSpk(now){const s=this.spk;if(!s||performance.now()-s.t>5000)return;const n=nodes[s.j];const x=n.x+R+4,y=n.y-R-4;ctx.fillStyle='#0f172a';rr(ctx,x-9,y-7,14,14,3);ctx.fill();label(ctx,'📢',x-2,y+4,'#fff',10,false);for(let i=0;i<3;i++){const p=((now/600)+i/3)%1;ctx.strokeStyle=`rgba(251,191,36,${1-p})`;ctx.lineWidth=2;ctx.beginPath();ctx.arc(x+4,y,8+p*22,-.8,.8);ctx.stroke()}}};
