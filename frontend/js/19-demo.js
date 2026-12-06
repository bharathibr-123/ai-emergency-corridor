'use strict';
/* ================= 14. DEMO (28 steps) ================= */
function anyReq(a){return Object.values(a.jrec).find(r=>r.st==='REQUESTED'||r.st==='PASSED')}
const A0=()=>ambs[0];const enr=()=>A0()&&A0().state==='enroute';
const DEMO=[
 {tab:'track',when:a=>a>1.5,go:()=>'City in normal state: live digital twin of Mysuru traffic, signals and pedestrians'},
 {when:a=>a>2.6,go:()=>{msRequest();return`🚨 Emergency occurs: ${mission.etype} patient at ${nodes[mission.site].code} ${nodes[mission.site].name}`}},
 {when:a=>a>2.2,go:()=>{packet(0,1,'EMERGENCY REQUEST');setTimeout(()=>packet(1,2,'AUTH TOKEN'),450);return'Ambulance request appears: KA-09-AMB-001 sends a signed emergency request to the AI engine'}},
 {tab:'auth',when:a=>a>2,go:()=>{msAuth();return'Authentication: vehicle ID, emergency token and GPS consistency verified → GREEN CORRIDOR AUTHORIZED'}},
 {tab:'hosp',when:a=>a>4.2,go:()=>{msPatient();recInfo=recommend(mission.site,mission.etype);return`Hospital options appear: ${HOSP.length} hospitals scored on ETA, emergency load, ICU, capability and route risk`}},
 {tab:'hosp',when:a=>a>4,go:()=>{msDest();return`AI selects ${HOSP[A0().hosp].name}: best combination of ETA and emergency capacity`}},
 {tab:'pred',when:a=>a>4,go:()=>'Traffic prediction begins: congestion forecast 30–120 s ahead for every road (simulated AI prediction)'},
 {tab:'routes',when:a=>a>4,go:()=>{demo.plan=msRoute();return`Candidate routes appear: ${demo.plan.list.map(c=>'Route '+c.label).join(', ')}, compared on distance, traffic, signals and predicted delay`}},
 {tab:'routes',when:a=>a>3.8,go:()=>{const s=demo.plan.sel;return`AI chooses Route ${s.label}: lowest predicted emergency arrival time (${fmt(s.eta)})`}},
 {tab:'wave',when:a=>a>3.5,go:()=>{msGo();return`Green wave calculated across ${A0().route.nodes.length-2} junctions: each green opens just in time; natural greens are left alone`}},
 {tab:'track',when:a=>a>3.5,go:()=>'Ambulance starts moving: GPS, speed and ETA stream to the command centre every second'},
 {tab:'fleet',when:a=>a>3,go:()=>{const c=dispatchAmb(19,'Trauma','Serious',11);return c?`Second emergency: Ambulance C dispatched (trauma at ${nodes[19].code}) → ${HOSP[c.hosp].name}. Each ambulance gets its own hospital`:null}},
 {tab:'fleet',when:a=>a>3.5,go:()=>{const d=dispatchAmb(15,'Cardiac','Serious',9);return d?`Third emergency: Ambulance D dispatched (cardiac at ${nodes[15].code}) → ${HOSP[d.hosp].name}. A, C and D are tracked at the same time`:null}},
 {tab:'fleet',when:a=>a>3.5,go:()=>{const e=dispatchAmb(0,'General','Serious',12);return e?`Fourth emergency: Ambulance E dispatched (${nodes[0].code}) → ${HOSP[e.hosp].name}. Five ambulances will share the city: A, C, D, E and B`:null}},
 {tab:'sig',when:a=>a>4,go:()=>'🔍 Junction Lens (below the map): the red-light queue in front of the ambulance is counted, the green opens early so the queue drives away, and the lane is empty before the ambulance arrives'},
 {tab:'clear',when:a=>(Clear.issued.size>=2&&a>2.5)||a>12||!enr(),go:()=>'Vehicles create emergency space: blockers in lane 2 move left, the adjacent lane slows down'},
 {tab:'sig',when:a=>!enr()||ctrls.some(c=>(c.mode===2||c.mode===3)&&c.cur==='A')||a>40,go:()=>{const c=ctrls.find(c=>(c.mode===2||c.mode===3)&&c.cur==='A');demo.j1=c?c.j:(A0().decs&&A0().decs[0]?nodes.findIndex(n=>n.code===A0().decs[0].code):null);return c?`${c.n.code} clears: yellow → all-red → emergency green, safety checklist passed`:'First junction: signal predicted green on arrival, so no intervention needed'}},
 {tab:'sig',when:a=>!enr()||(demo.j1!=null&&A0().jrec[demo.j1]&&A0().jrec[demo.j1].st==='PASSED')||a>40,go:()=>`Ambulance passes ${demo.j1!=null?nodes[demo.j1].code:'the junction'} without stopping`},
 {tab:'wave',when:a=>a>3.5,go:()=>`${demo.j1!=null?nodes[demo.j1].code:'Junction'} returns to normal operation; the green wave moves ahead`},
 {need:1,tab:'pred',when:a=>a>3,go:()=>{const f=trafficJam();demo.spike=f;return f?`Traffic suddenly increases on ${f.e.road} (${nodes[f.a].code} → ${nodes[f.b].code})`:null}},
 {need:1,tab:'pred',when:a=>a>2,go:()=>{const f=demo.spike;return f?`AI detects the problem: ${f.e.road} predicted to reach ${Math.round(Pred.predict(f.e,60)*100)}% in 60 s on the current route`:'AI keeps monitoring predicted congestion'}},
 {need:1,tab:'routes',when:a=>A0().reroutes.length>0||a>7,go:()=>{const r=A0().reroutes[0];return r?`Route recalculated: ${routeCodes(r.to.slice(A0().ei))} (${isFinite(r.saved)?fmtD(r.saved)+' faster':'blocked road avoided'})`:'Alternatives compared: current route still fastest'}},
 {need:1,tab:'wave',when:a=>a>3,go:()=>{const r=A0().reroutes[0];return r&&r.cancelled&&r.cancelled.length?`Old green-wave plan cancelled at ${r.cancelled.join(', ')}`:'Old green-wave plan cancelled for junctions no longer on the route'}},
 {need:1,tab:'wave',when:a=>a>3,go:()=>{deteriorate(A0());return'New green wave created on the new route. Meanwhile the patient monitor shows SpO₂ falling'}},
 {need:1,tab:'prio',when:a=>a>4,go:()=>{const res=addSecond();if(!res)return null;demo.cj=res.J;return`Fifth ambulance: ${res.B.id} (Serious) approaching ${nodes[res.J].code} from a cross street → ${HOSP[res.B.hosp].name}. ${ambs.length} ambulances in the fleet`}},
 {need:1,tab:'prio',when:a=>demo.cj==null||conflicts.some(c=>c.resolved)||(ambs.find(x=>x.id==='B')&&ambs.find(x=>x.id==='B').jrec[demo.cj]&&ambs.find(x=>x.id==='B').jrec[demo.cj].st==='PASSED')||a>22,go:()=>{const c=conflicts[0];const fl=Fleet.log[Fleet.log.length-1];return c?`Priority decision at ${c.code}: Ambulance ${c.w.amb} (score ${c.w.score}) before ${c.l.amb} (score ${c.l.score}). No conflicting greens`:fl?`Fleet coordination at ${fl.code}: ${fl.how}`:'Both ambulances served without a junction conflict'}},
 {tab:'fleet',when:a=>a>3.5,go:()=>`Fleet view: ${ambs.length} ambulances to ${new Set(ambs.map(x=>x.hosp)).size} different hospitals · ${Fleet.log.length} predicted conflict(s) coordinated · see live status above and below the map`},
 {need:1,tab:'track',when:a=>a>3,go:()=>{Net.fail();demo.netT=simT;updButtons();return'Simulated network failure: GPS → central server link lost'}},
 {tab:'sig',when:a=>Net.state==='LOCAL SAFE MODE'||a>5||!enr(),go:()=>'Safe fallback: last valid route kept, current phase completed, remote commands blocked, local timing restored'},
 {tab:'wave',when:()=>simT-demo.netT>14||!enr(),go:()=>{Net.restore();updButtons();return'Network recovers: route synchronization and signal coordination resumed'}},
 {tab:'track',when:()=>A0().state==='arrived',go:()=>`Ambulance reaches ${HOSP[A0().hosp].name}: ER team pre-alerted with live vitals`},
 {when:a=>a>3&&ambs.every(x=>x.state==='arrived'),go:()=>{showSummary();const tot=ambs.reduce((s2,x)=>s2+(x.final?Math.max(0,x.final.saved):0),0);return`Mission report: ${ambs.length} ambulances arrived · fleet time saved ${fmtD(tot)} · per-ambulance results in the report`}},
 {when:a=>a>2.5,go:()=>{updButtons();return'Replay available: ▶ Replay mission (play / pause / restart, 1× / 2× / 4×)'}}];
function startDemo(){closeModal();$('wimodal').classList.add('hide');$('scn').value='demo';const s=SCN.demo;$('site').value=s.site;$('etype').value=s.etype;$('dest').value='auto';$('dens').value='9';resetAll('demo');mult=4;$('spd').value='4';follow=false;$('tFollow').checked=false;setTab('track');demo={i:0,stepT:performance.now()};setNarr(0,DEMO.length,'Full demo: a scripted, repeatable scenario (seeded simulation)');updButtons()}
function demoTick(){if(!demo)return;const st=DEMO[demo.i];if(!st){demo=null;updButtons();return}
 if(st.need&&!enr()){demo.i++;demo.stepT=performance.now();return}
 if(paused){demo.stepT+=16;return}const age=(performance.now()-demo.stepT)/1000;
 if(st.when(age)){const t=st.go();demo.i++;demo.stepT=performance.now();if(st.tab)focusTab(st.tab);if(t)setNarr(demo.i,DEMO.length,t)}}
