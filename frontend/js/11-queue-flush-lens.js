'use strict';
/* ================= 9b. QUEUE FLUSH ENGINE + JUNCTION LENS ================= */
// Queue at the ambulance's approach = vehicles in front of it that are stopped or crawling (digital-twin "camera" count).
let qCache=new Map(),qCacheT=-1;
function approachQ(a,j){if(qCacheT!==simT){qCache.clear();qCacheT=simT}const key=a.id+':'+j+':'+a.ei;const hit=qCache.get(key);if(hit)return hit;
 const n=a.route?a.route.nodes:[];const k=n.indexOf(j,a.ei+1);let res={st:0,all:0,f:null};
 if(k>=1){const f=n[k-1];const s0=(a.mode==='road'&&a.ei===k-1)?a.s+9:-1e9;let st=0,all=0;for(const v of veh){if(v.mode!=='road'||v.from!==f||v.to!==j||v.s<=s0)continue;all++;if(v.v<v.t.v*.25)st++}res={st,all,f}}
 qCache.set(key,res);return res}
function seedQueues(){for(let j=0;j<NJ;j++){const c=ctrls[j];for(const o of adj[j]){const f=o.to;if(c.light(o.e.axis)==='G')continue;const g=geomOf(f,j);const n=Math.round((2+o.e.cong*8)*Math.min(1.3,DENS/6));
 for(let lane=0;lane<2;lane++){let sp=g.L-STOP-6;for(let i=0;i<n;i++){const sty=pickStyle(),t=VT[STY[sty].type];sp-=t.len/2;if(sp<R+14)break;const pos=sp;if(!veh.some(x=>x.from===f&&x.to===j&&x.lane===lane&&Math.abs(x.s-pos)<(x.t.len+t.len)/2+2)){const v=spawnVeh(sty,f,j,pos,lane);v.v=0}sp-=t.len/2+2.5}}}}}
// Self-calibrating flush: every emergency green measures how fast that junction's queue really discharges.
const Flush={h:[],hist:[],pay:0,
 reset(){this.h=Array(NJ).fill(1.6);this.hist=[];this.pay=0},
 hd(j){return this.h[j]||1.6},
 start(c,w){const A=ambs.find(x=>x.id===w.amb);if(!A||A.state!=='enroute')return;const q=approachQ(A,c.j);const u=(A.ups||[]).find(x=>x.node===c.j);c.fr={amb:A.id,t0:simT,n0:q.st,left:q.st,pred:2+q.st*this.hd(c.j),eta0:u?u.eta:0,done:false,act:null,margin:null}},
 tick(){for(const c of ctrls){const f=c.fr;if(!f||f.done)continue;const A=ambs.find(x=>x.id===f.amb);const u=A&&A.state==='enroute'?(A.ups||[]).find(x=>x.node===c.j):null;
  if(!u||(A.mode==='turn'&&A.route.nodes[A.ei+1]===c.j)){f.done=true;f.act=simT-f.t0;if(f.n0>0){f.margin=f.left>0?-1:0;this.hist.push({code:c.n.code,amb:f.amb,n0:f.n0,pred:f.pred,act:null,margin:f.margin});if(f.left>0)log('sig',`${c.n.code}: Ambulance ${f.amb} caught the last ${f.left} queued vehicles and followed them through on green`)}continue}
  const q=approachQ(A,c.j);f.left=q.st;
  if(q.st===0){f.done=true;f.act=simT-f.t0;f.margin=u.eta;
   if(f.n0>=2){const h=clamp((f.act-2)/f.n0,.6,4);this.h[c.j]=this.h[c.j]*.6+h*.4}
   if(f.n0>0){this.hist.push({code:c.n.code,amb:f.amb,n0:f.n0,pred:f.pred,act:f.act,margin:u.eta});log('sig',`${c.n.code}: red-light queue of ${f.n0} vehicles cleared in ${f.act.toFixed(1)} s (predicted ${f.pred.toFixed(1)} s) → lane empty ${Math.round(u.eta)} s before Ambulance ${f.amb}. ${c.n.code} discharge rate learned: ${this.h[c.j].toFixed(2)} s/vehicle`)}}}}};
let lensSel=null,lensPin=null,LV={ox:0,oy:0,k:1},lensHTML='',lensPinHTML='';
function lensPick(){
 let best=null,bs=1e9;for(const a of ambs){if(a.state!=='enroute'||!a.ups||!a.ups.length)continue;if(lensPin&&a.id!==lensPin)continue;const u=a.ups[0];const r=a.jrec[u.node];const q=approachQ(a,u.node).st;let sc=u.eta-q*6;if(r&&r.dec&&(r.dec.kind==='NATURAL'||r.dec.kind==='DEFER'))sc+=45;if(u.eta>150)sc+=200;if(sc<bs){bs=sc;best={amb:a.id,j:u.node,until:null,q}}}
 if(lensSel){const a=ambs.find(x=>x.id===lensSel.amb);const still=a&&a.state==='enroute'&&(a.ups||[]).some(u=>u.node===lensSel.j);const okPin=!lensPin||lensPin===lensSel.amb;
  if(still&&okPin){const c=ctrls[lensSel.j];const locked=(c.cur===a.id&&(c.mode===2||c.mode===3))||a.mode==='turn'||simT-(lensSel.t0||0)<12;const q=approachQ(a,lensSel.j).st;
   if(locked||!best||best.amb===lensSel.amb||q>0||best.q<4){lensSel.until=null;return lensSel}}
  else if(!still&&okPin){if(lensSel.until==null)lensSel.until=simT+5;if(simT<lensSel.until)return lensSel}}
 if(best)best.t0=simT;lensSel=best;return best}
function lensInfo(){const L=lensPick();if(!L)return null;const a=ambs.find(x=>x.id===L.amb);if(!a||!a.route)return null;const j=L.j,c=ctrls[j],J=nodes[j],n=a.route.nodes,k=n.indexOf(j);if(k<1)return null;const f=n[k-1];const axis=edgeBetween(f,j).axis;
 const u=(a.ups||[]).find(x=>x.node===j);const r=a.jrec[j]||{};const turning=a.mode==='turn'&&n[a.ei+1]===j;const passed=!u||turning;
 const q=passed?{st:0,all:0}:approachQ(a,j);const hdw=Flush.hd(j),flushT=2+q.st*hdw;
 const light=c.failed?'F':c.light(axis),mine=c.cur===a.id,held=!!(c.conf&&c.conf.l===a.id&&c.cur!==a.id),dec=r.dec?r.dec.kind:null;
 let st;if(passed)st=6;else if(mine&&c.mode===3)st=q.st>0?4:5;else if(mine&&c.mode===2)st=3;else if(r.st==='REQUESTED'||dec)st=2;else st=1;
 if(st===2&&light==='G')st=q.st>0?4:5;
 const path=c.failed||c.safe?'safe':held?'held':dec==='NATURAL'?'natural':dec==='DEFER'?'defer':'jit';
 const rq=c.req.find(x=>x.amb===a.id);const gIn=c.mode===1&&rq?Math.max(0,rq.eta-rq.lead):null;
 const fr=c.fr&&c.fr.amb===a.id?{n0:c.fr.n0,left:c.fr.left,el:c.fr.done?(c.fr.act||0):simT-c.fr.t0,pred:c.fr.pred,done:c.fr.done,margin:c.fr.margin}:null;
 const ids=[];if(!passed){const s0=(a.mode==='road'&&a.ei===k-1)?a.s+9:-1e9;for(const v of veh){if(v.mode==='road'&&v.from===f&&v.to===j&&v.s>s0&&v.v<v.t.v*.25)ids.push(v.x,v.y,v.ang,v.t.len,v.t.wid)}}
 const pay=c.payShow&&simT-c.payShow.t<25?{extra:c.payShow.extra,H:c.payShow.H}:null;
 return{amb:a.id,col:a.color,prio:a.prio,et:a.pat?a.pat.cond:'',j,code:J.code,name:J.name,fcode:nodes[f].type==='J'?nodes[f].code:'city edge',fx:nodes[f].x,fy:nodes[f].y,jx:J.x,jy:J.y,ax:a.x,ay:a.y,eta:u?u.eta:0,dm:u?u.dm:0,st,path,light,q:q.st,qa:q.all,hdw,flushT,lead:r.dec?r.dec.lead:5+flushT+4,gIn,fr,wait:r.dec&&r.dec.pr?(r.dec.pr.wait||0):0,firstGap:r.firstGap,firstEta:r.firstEta,ids,pay,blocked:!!a.blocked,hold:held&&c.conf?c.conf.w:null,ac:!passed&&!!u&&u.dm<700,camA:!passed&&!!u&&u.dm<300}}
const LSTAGE={1:'AMBULANCE PREDICTED',2:'GREEN PLANNED',3:'CLEARING CROSS TRAFFIC',4:'GREEN · QUEUE FLUSHING',5:'LANE CLEAR',6:'AMBULANCE PASSED'};
function lensStageText(L){if(L.path==='held'&&L.st<6)return[`HELD · ${L.hold} HAS PRIORITY`,'#d92d20'];if(L.path==='safe'&&L.st<6)return['LOCAL SAFE MODE','#d98a00'];
 if(L.st===1)return[`PREDICTED · ETA ${Math.round(L.eta)} s`,'#1f6feb'];if(L.st===2)return L.path==='natural'?['NATURAL GREEN EXPECTED','#0e9f9a']:L.path==='defer'?['WAIT ACCEPTED (LOW CITY VALUE)','#64748b']:[L.gIn!=null?`EARLY GREEN IN ${Math.round(L.gIn)} s`:'GREEN PLANNED','#1f6feb'];
 if(L.st===3)return['CLEARING CROSS TRAFFIC','#d98a00'];if(L.st===4)return[`GREEN · QUEUE FLUSHING (${L.q} left)`,'#12a150'];if(L.st===5)return[`LANE CLEAR · ETA ${Math.round(L.eta)} s`,'#12a150'];return['AMBULANCE PASSED','#0e9f9a']}
function drawLensMarks(S,now){const L=S.lens;if(!L)return;
 ctx.lineWidth=1.6;ctx.strokeStyle=L.st>=4?'#12a150':'#ff3b30';for(let i=0;i<L.ids.length;i+=5){ctx.save();ctx.translate(L.ids[i],L.ids[i+1]);ctx.rotate(L.ids[i+2]);ctx.strokeRect(-L.ids[i+3]/2-1.5,-L.ids[i+4]/2-1.5,L.ids[i+3]+3,L.ids[i+4]+3);ctx.restore()}
 if(L.ac){for(let i=0;i<3;i++){const p=((now/1500)+i/3)%1;ctx.strokeStyle=`rgba(217,138,0,${.6*(1-p)})`;ctx.lineWidth=2;ctx.beginPath();ctx.arc(L.ax,L.ay,14+p*70,0,7);ctx.stroke()}}
 if(L.st<6){ctx.setLineDash([4,5]);ctx.lineDashOffset=-(now/45)%9;ctx.strokeStyle=L.col;ctx.globalAlpha=.9;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(L.ax,L.ay);ctx.lineTo(L.jx,L.jy);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
  const mx=(L.ax+L.jx)/2,my=(L.ay+L.jy)/2;if(Math.hypot(L.ax-L.jx,L.ay-L.jy)>90)label(ctx,`🔮 ${L.code} in ${Math.round(L.eta)} s`,mx,my-8,L.col,9,true)}
 ctx.strokeStyle=L.col;ctx.lineWidth=2.2;ctx.setLineDash([10,6]);rr(ctx,L.jx-56,L.jy-56,112,112,16);ctx.stroke();ctx.setLineDash([]);label(ctx,`🔍 LENS · ${L.amb}`,L.jx,L.jy-63,L.col,9,true)}
function drawLens(S){const lc=$('lens');if(!lc)return;const L=S.lens;const bb=lc.getBoundingClientRect();if(!bb.width)return;const dp=Math.min(2,window.devicePixelRatio||1);const W=Math.round(bb.width*dp),H=Math.round(bb.height*dp);if(lc.width!==W||lc.height!==H){lc.width=W;lc.height=H}
 const lx=lc.getContext('2d');lx.setTransform(1,0,0,1,0,0);lx.fillStyle='#eef2f6';lx.fillRect(0,0,W,H);
 if(!L){lx.fillStyle='#64748b';lx.font=`600 ${13*dp}px -apple-system,Segoe UI,sans-serif`;lx.textAlign='center';lx.textBaseline='middle';lx.fillText('🔍 The lens zooms on the next junction an ambulance approaches',W/2,H/2);return}
 const dx=L.fx-L.jx,dy=L.fy-L.jy,dl=Math.hypot(dx,dy)||1;const hz=Math.abs(dx)>Math.abs(dy);const ww=hz?330:430,wh=ww*H/W;const back=hz?95:Math.max(30,wh/2-72);const cx=clamp(L.jx+dx/dl*back,ww/2,WW-ww/2),cy=clamp(L.jy+dy/dl*back,wh/2,WH-wh/2);
 try{lx.drawImage(cvs,(cx-ww/2-LV.ox)*LV.k,(cy-wh/2-LV.oy)*LV.k,ww*LV.k,wh*LV.k,0,0,W,H)}catch(e){}
 const[t,col]=lensStageText(L);lx.font=`800 ${12*dp}px -apple-system,Segoe UI,sans-serif`;const tw=lx.measureText(t).width+16*dp;lx.fillStyle=col;rr(lx,8*dp,8*dp,tw,22*dp,6*dp);lx.fill();lx.fillStyle='#fff';lx.textAlign='left';lx.textBaseline='middle';lx.fillText(t,16*dp,19.5*dp);
 const q=`Queue in front: ${L.st>=6?0:L.q} vehicle${L.q===1?'':'s'}`;lx.font=`800 ${11*dp}px -apple-system,Segoe UI,sans-serif`;const qw=lx.measureText(q).width+14*dp;lx.fillStyle='rgba(15,23,42,.82)';rr(lx,8*dp,H-30*dp,qw,22*dp,6*dp);lx.fill();lx.fillStyle=L.q>0&&L.st<4?'#ffb4ad':'#86efac';lx.fillText(q,15*dp,H-19*dp);
 const lc2=L.light==='G'?'#2ee26f':L.light==='Y'?'#ffc21a':L.light==='F'?'#ffc21a':'#ff3b30';const lt=`${L.code} signal for Ambulance ${L.amb}: ${L.light==='G'?'GREEN':L.light==='Y'?'YELLOW':L.light==='F'?'FLASHING':'RED'}`;const lw=lx.measureText(lt).width+30*dp;lx.fillStyle='rgba(15,23,42,.82)';rr(lx,W-lw-8*dp,8*dp,lw,22*dp,6*dp);lx.fill();lx.fillStyle=lc2;lx.beginPath();lx.arc(W-lw+4*dp,19*dp,5*dp,0,7);lx.fill();lx.fillStyle='#fff';lx.fillText(lt,W-lw+13*dp,19.5*dp);
 if(L.blocked&&L.st<6){const bt='🚑 AMBULANCE BLOCKED BY QUEUE';const bw=lx.measureText(bt).width+16*dp;lx.fillStyle='#d92d20';rr(lx,W-bw-8*dp,H-30*dp,bw,22*dp,6*dp);lx.fill();lx.fillStyle='#fff';lx.fillText(bt,W-bw,H-19*dp)}}
function lensUI(S){const box=$('lensSteps');if(!box)return;const L=S.lens;
 const ids=S.m.filter(m=>m.state==='enroute').map(m=>m.id);const ph=`<span>Watch:</span><button data-id="" class="${!lensPin?'on':''}">Auto</button>`+ids.map(id=>`<button data-id="${id}" class="${lensPin===id?'on':''}" style="${lensPin===id?'':'color:'+(AMB_COL[id]||'#334155')}">${id}</button>`).join('');if(ph!==lensPinHTML){lensPinHTML=ph;$('lensPins').innerHTML=ph}
 if(!L){$('lensHd').innerHTML='🔍 JUNCTION LENS <small>· zoomed live view of the next junction an ambulance approaches</small>';$('lensSens').innerHTML='';const h='<div class="fine" style="margin:0">Start an emergency. The lens follows each ambulance\'s next junction and shows, step by step, how the red-light queue in front of it is counted, released early and cleared, so the ambulance never has to stop behind it.</div>';if(h!==lensHTML){lensHTML=h;box.innerHTML=h}return}
 $('lensHd').innerHTML=`🔍 JUNCTION LENS · ${L.code} ${L.name} <small>· Ambulance <b style="color:${L.col}">${L.amb}</b> (${L.et} · ${L.prio}) from ${L.fcode} · ${L.st<6?`ETA ${Math.round(L.eta)} s · ${Math.round(L.dm)} m`:'passed'}</small>`;
 $('lensSens').innerHTML=`<span class="on">📍 GPS track ✓</span><span class="${L.ac?'on':''}">🔊 Siren acoustic sensor ${L.ac?'✓ siren heard':'· out of range'}</span><span class="on">📷 Junction camera ✓ queue count</span><span class="${L.camA?'on':''}">📷 Ambulance seen ${L.camA?'✓':'·'}</span><span class="simtag">SIMULATED SENSORS</span>`;
 const nat=L.path==='natural',st=L.st;
 const rows=[[1,'🔴','Red-light queue counted',`${L.light==='G'?'Signal green now':'Signal red for this approach'} · <b>${L.st>=6?'—':L.q}</b> vehicles stopped or crawling in front of the ambulance (camera count, ${L.qa} on the road)`],
  [1,'🔮','Ambulance predicted early',L.firstEta!=null?`Flagged <b>${L.firstGap>0?L.firstGap+' junction'+(L.firstGap>1?'s':'')+' before':'one road before'}</b> it arrives, at ETA ${Math.round(L.firstEta)} s, from the GPS track + route plan${L.ac?'; siren now heard by the roadside sensor':''}`:'From the GPS track and planned route']];
 if(nat)rows.push([2,'🟢','Natural green predicted','Signal will already be green on arrival, so no override and no cost to the cross street'],[5,'✅','Ambulance keeps full speed',`Lane ${L.q?'still has '+L.q+' slow vehicles':'clear'}`]);
 else rows.push([2,'🧮','Early-green time calculated',`${L.q} veh × ${L.hdw.toFixed(2)} s (discharge rate learned at ${L.code}) + 2 s start-up = <b>${Math.round(L.flushT)} s</b> to empty the queue. Lead = 5 s clearance + flush + 4 s safety = <b>${Math.round(L.lead)} s</b> before arrival${L.gIn!=null&&L.light!=='G'?` → green opens in <b>${Math.round(L.gIn)} s</b>`:L.light==='G'?' → green already on, held until the ambulance passes':''}`],
  [3,'🟡','Cross traffic stopped safely','Cross street: yellow → all-red; box checked empty (pedestrians and vehicles)'],
  [4,'🟢','Green opens early: queue drives away',L.fr?`${L.fr.n0} queued → <b>${L.fr.left}</b> still in front · ${Math.round(L.fr.el)} s elapsed (predicted ${Math.round(L.fr.pred)} s)`:'Queued vehicles start moving before the ambulance gets there'],
  [5,'✅','Lane empty before the ambulance',L.fr&&L.fr.done&&L.fr.margin>0?`Cleared <b>${Math.round(L.fr.margin)} s</b> before Ambulance ${L.amb} arrived`:L.fr&&L.fr.done&&L.fr.margin<0?'Ambulance reached the last queued vehicles and followed them through on green':'Ambulance keeps full speed through the junction']);
 rows.push([6,'🚑','Ambulance passes → normal + payback',L.pay?`Cross street gets <b>+${L.pay.extra} s payback green</b> for the ${Math.round(L.pay.H)} s it was held`:'Signal returns to its normal cycle; the starved cross street gets payback green']);
 let h=rows.map(([tr,ic,t,d])=>`<div class="lstep ${st>tr?'done':st===tr?'act':''}${st===tr&&L.blocked?' warn':''}"><span>${ic}</span><div><div class="t">${t}</div>${d}</div></div>`).join('');
 if(L.path==='jit'&&st<=4&&(L.wait>0||L.q>0))h+=`<div class="lnote">Without the early green: Ambulance ${L.amb} would stop ≈${Math.round(L.wait)} s at red, then wait ≈${Math.round(L.flushT)} s behind ${L.q} vehicles as they start up.</div>`;
 if(L.path==='held')h+=`<div class="lnote">Ambulance ${L.hold} has priority here; ${L.amb} holds briefly and gets the next green.</div>`;
 if(h!==lensHTML){lensHTML=h;box.innerHTML=h}}
