'use strict';
/* ================= 11. RENDERING ================= */
const cvs=$('map'),ctx=cvs.getContext('2d');const SR=2;const off=document.createElement('canvas');off.width=WW*SR;off.height=WH*SR;
function rr(c,x,y,w,h,r){c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h)}
function drawStatic(){
 const c=off.getContext('2d');c.setTransform(SR,0,0,SR,0,0);const br=mulberry32(99);
 c.fillStyle='#d9dde1';c.fillRect(0,0,WW,WH);
 const xs=[-60,...COLS,WW+60],ys=[-60,...ROWS,WH+60];
 const reserved=HOSP.map(h=>({x:h.bx-h.bw/2-4,y:h.by-h.bh/2-4,w:h.bw+8,h:h.bh+8})).concat(HOSP.map(h=>({x:Math.min(h.ex,h.door.x)-10,y:Math.min(h.ey,h.door.y)-10,w:Math.abs(h.door.x-h.ex)+20,h:Math.abs(h.door.y-h.ey)+20})),[{x:CC.x-56,y:CC.y-34,w:112,h:68}]);
 const ov=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
 const BCOL=['#d3d8de','#dcd6cc','#cfd6dd','#e1dcd2','#d6d2cb','#cdd3d9'];
 for(let bi=0;bi<xs.length-1;bi++)for(let bj=0;bj<ys.length-1;bj++){
  const x0=xs[bi]+34,x1=xs[bi+1]-34,y0=ys[bj]+34,y1=ys[bj+1]-34;if(x1<=x0||y1<=y0)continue;const bc=bi-1,bR=bj-1;
  const kind=bc===2&&bR===1?'palace':bc===1&&bR===2?'lake':bc===2&&bR===0?'park':'city';
  c.fillStyle=kind==='city'?'#eceee8':'#cfe6c4';rr(c,x0,y0,x1-x0,y1-y0,6);c.fill();
  if(kind==='city'){let y=y0+4;while(y<y1-10){const hh=16+br()*16;let x=x0+4;while(x<x1-10){const ww=16+br()*22;const bw=Math.min(ww,x1-4-x),bh=Math.min(hh,y1-4-y);const R1={x,y,w:bw,h:bh};
    if(bw>9&&bh>9&&br()>.12&&!reserved.some(r=>ov(r,R1))){c.fillStyle='rgba(40,50,60,.12)';c.fillRect(x+2,y+2,bw,bh);c.fillStyle=BCOL[Math.floor(br()*BCOL.length)];c.fillRect(x,y,bw,bh);c.strokeStyle='rgba(90,100,112,.35)';c.lineWidth=.6;c.strokeRect(x+.3,y+.3,bw-.6,bh-.6);if(br()>.5){c.strokeStyle='rgba(255,255,255,.5)';c.beginPath();c.moveTo(x+3,y+bh/2);c.lineTo(x+bw-3,y+bh/2);c.stroke()}}
    x+=ww+4}y+=hh+4}}
  if(kind==='park'||kind==='lake'||kind==='palace'){for(let i=0;i<46;i++){const tx=x0+8+br()*(x1-x0-16),ty=y0+8+br()*(y1-y0-16);if(kind==='lake'&&((tx-(x0+x1)/2)**2/((x1-x0)/2.4)**2+(ty-(y0+y1)/2)**2/((y1-y0)/2.6)**2<1))continue;if(kind==='palace'&&Math.abs(tx-(x0+x1)/2)<70&&Math.abs(ty-(y0+y1)/2)<45)continue;c.fillStyle='rgba(60,120,60,.18)';c.beginPath();c.arc(tx+1.5,ty+1.5,5+br()*3,0,7);c.fill();c.fillStyle=br()>.5?'#9dcb8b':'#8fc07c';c.beginPath();c.arc(tx,ty,4+br()*3,0,7);c.fill()}}
  if(kind==='lake'){c.fillStyle='#a9d3ea';c.strokeStyle='#7fb6d6';c.lineWidth=2;c.beginPath();c.ellipse((x0+x1)/2,(y0+y1)/2,(x1-x0)/2.6,(y1-y0)/2.8,0,0,7);c.fill();c.stroke();label(c,'Kukkarahalli Lake',(x0+x1)/2,(y0+y1)/2+4,'#2c6d92',11,true)}
  if(kind==='palace'){const cx=(x0+x1)/2,cy=(y0+y1)/2;c.strokeStyle='#e9e2cc';c.lineWidth=6;c.beginPath();c.moveTo(cx,y0);c.lineTo(cx,y1);c.moveTo(x0,cy);c.lineTo(x1,cy);c.stroke();c.fillStyle='rgba(60,50,30,.15)';c.fillRect(cx-55+3,cy-28+3,110,56);c.fillStyle='#f1e3c2';c.strokeStyle='#c9a96e';c.lineWidth=1.5;c.fillRect(cx-55,cy-28,110,56);c.strokeRect(cx-55,cy-28,110,56);c.fillStyle='#d8b878';[-36,0,36].forEach(d=>{c.beginPath();c.arc(cx+d,cy,d?8:12,0,7);c.fill();c.stroke()});label(c,'Mysuru Palace grounds',cx,cy+44,'#7a5a1e',10.5,true)}
  if(kind==='park')label(c,'Kalyanagiri Park',(x0+x1)/2,(y0+y1)/2,'#3d6b33',10.5,true);
 }
 // roads
 c.lineCap='butt';c.strokeStyle='#5d646c';c.lineWidth=56;
 for(const e of edges){c.beginPath();c.moveTo(nodes[e.a].x,nodes[e.a].y);c.lineTo(nodes[e.b].x,nodes[e.b].y);c.stroke()}
 c.fillStyle='#5d646c';for(let j=0;j<NJ;j++)c.fillRect(nodes[j].x-30,nodes[j].y-30,60,60);
 c.fillStyle='rgba(255,255,255,.04)';for(let j=0;j<NJ;j++){c.beginPath();c.arc(nodes[j].x,nodes[j].y,24,0,7);c.fill()}
 // markings per directed edge
 for(const e of edges)for(const[f,t]of[[e.a,e.b],[e.b,e.a]]){
  const g=geomOf(f,t),fJ=nodes[f].type==='J',tJ=nodes[t].type==='J';const s0=fJ?R:0,s1=tJ?g.L-R:g.L;
  c.save();c.translate(g.ax,g.ay);c.rotate(g.ang);
  // kerb edge line (left side only per direction to avoid double)
  c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=1;c.beginPath();c.moveTo(s0,-26.5);c.lineTo(s1,-26.5);c.stroke();
  // lane divider
  c.setLineDash([7,7]);c.strokeStyle='rgba(255,255,255,.8)';c.lineWidth=1.1;c.beginPath();c.moveTo(s0+(fJ?16:0),-14);c.lineTo(s1-(tJ?16:0),-14);c.stroke();c.setLineDash([]);
  if(tJ){
   // zebra
   c.fillStyle='rgba(255,255,255,.85)';for(let w=-25;w<=25;w+=5)c.fillRect(g.L-R-12,w-1.25,10,2.5);
   // stop line on left half
   c.fillStyle='#fff';c.fillRect(g.L-STOP-1,-27,2,27);
   // lane arrows
   arrowMark(c,g.L-STOP-20,-20,'L');arrowMark(c,g.L-STOP-20,-8,'R');
  }
  c.restore()}
 // medians
 for(const e of edges){const g=geomOf(e.a,e.b),aJ=nodes[e.a].type==='J',bJ=nodes[e.b].type==='J';c.save();c.translate(g.ax,g.ay);c.rotate(g.ang);const s0=aJ?R+16:0,s1=bJ?g.L-R-16:g.L;c.fillStyle='#cfd2c4';c.fillRect(s0,-2.2,s1-s0,4.4);c.fillStyle='#e7c64a';c.fillRect(s0,-2.2,s1-s0,.9);c.fillRect(s0,1.3,s1-s0,.9);c.restore()}
 // hospitals
 for(const h of HOSP){c.fillStyle='#c4c9cf';c.save();if(h.side[0]){c.fillRect(Math.min(h.ex,h.door.x),h.ey-7,Math.abs(h.door.x-h.ex)+(h.side[0]>0?0:0),14)}else{c.fillRect(h.ex-7,Math.min(h.ey,h.door.y),14,Math.abs(h.door.y-h.ey))}c.restore();
  c.fillStyle='rgba(120,20,20,.12)';c.fillRect(h.bx-h.bw/2+3,h.by-h.bh/2+3,h.bw,h.bh);c.fillStyle='#fff';c.strokeStyle='#e11d48';c.lineWidth=2;c.fillRect(h.bx-h.bw/2,h.by-h.bh/2,h.bw,h.bh);c.strokeRect(h.bx-h.bw/2,h.by-h.bh/2,h.bw,h.bh);
  c.fillStyle='#e11d48';c.fillRect(h.bx-3.5,h.by-11,7,22);c.fillRect(h.bx-11,h.by-3.5,22,7);
  const ly=h.side[1]>0?h.by+h.bh/2+12:h.by-h.bh/2-6;label(c,h.name,h.bx,h.side[1]?ly:h.by-h.bh/2-6,'#b42318',10.5,true)}
 // command centre
 c.fillStyle='rgba(20,60,140,.12)';c.fillRect(CC.x-48,CC.y-26,96,52);c.fillStyle='#e9f1fe';c.strokeStyle='#1f6feb';c.lineWidth=1.5;c.fillRect(CC.x-50,CC.y-28,96,52);c.strokeRect(CC.x-50,CC.y-28,96,52);
 c.strokeStyle='#1f6feb';c.lineWidth=1.6;c.beginPath();c.moveTo(CC.x-2,CC.y+4);c.lineTo(CC.x-2,CC.y-16);c.stroke();[6,11].forEach(r=>{c.beginPath();c.arc(CC.x-2,CC.y-16,r,-2.4,-.7);c.stroke()});
 label(c,'Emergency Command Centre',CC.x-2,CC.y+38,'#1550b8',10,true);label(c,'(simulated server)',CC.x-2,CC.y+50,'#1550b8',9,false);
 // road names
 ROW_RD.forEach((n,r)=>roadLabel(c,n,(COLS[1]+COLS[2])/2,ROWS[r],0));COL_RD.forEach((n,ci)=>roadLabel(c,n,COLS[ci],(ROWS[1]+ROWS[2])/2+(ci===2?0:0),-Math.PI/2));
 // junction labels
 for(let j=0;j<NJ;j++){const n=nodes[j];label(c,n.code+' '+n.name,n.x+34,n.y-36,'#34414e',9.5,true,'left')}
}
function arrowMark(c,x,y,kind){c.save();c.translate(x,y);c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=1.3;c.beginPath();c.moveTo(-7,0);c.lineTo(6,0);c.moveTo(6,0);c.lineTo(3,-2.5);c.moveTo(6,0);c.lineTo(3,2.5);const s=kind==='L'?-1:1;c.moveTo(-1,0);c.quadraticCurveTo(2,0,2.5,5*s);c.moveTo(2.5,5*s);c.lineTo(.5,3*s);c.moveTo(2.5,5*s);c.lineTo(4.3,3.2*s);c.stroke();c.restore()}
function label(c,t,x,y,col,sz,bold,align){c.font=`${bold?'700 ':''}${sz}px -apple-system,Segoe UI,Roboto,sans-serif`;c.textAlign=align||'center';c.textBaseline='middle';c.lineWidth=3;c.strokeStyle='rgba(255,255,255,.9)';c.lineJoin='round';c.strokeText(t,x,y);c.fillStyle=col;c.fillText(t,x,y)}
function roadLabel(c,t,x,y,rot){c.save();c.translate(x,y);c.rotate(rot);c.font='700 8.5px -apple-system,Segoe UI,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle='rgba(255,255,255,.55)';const s=t.toUpperCase().split('').join(' ');c.fillText(s,0,-20);c.restore()}

let view={cx:WW/2,cy:WH/2,z:1},follow=false,showTraffic=true,cssW=800,dpr=1;
function resize(){const w=$('mapwrap').clientWidth;cssW=w;dpr=Math.min(2,window.devicePixelRatio||1);cvs.style.height=(w*WH/WW)+'px';cvs.width=Math.round(w*dpr);cvs.height=Math.round(w*WH/WW*dpr)}
function drawVeh(x,y,ang,sty){const s=STY[sty],t=VT[s.type],L=t.len,W=t.wid;ctx.save();ctx.translate(x,y);ctx.rotate(ang);
 ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(-L/2+1,-W/2+1,L,W);
 if(s.type==='bike'){ctx.fillStyle='#1f2328';ctx.fillRect(-L/2,-.7,L,1.4);ctx.fillStyle=s.body;ctx.beginPath();ctx.arc(0,0,1.5,0,7);ctx.fill();ctx.restore();return}
 if(s.type==='cycle'){ctx.strokeStyle='#334155';ctx.lineWidth=.8;ctx.beginPath();ctx.arc(-L/2+1,0,1,0,7);ctx.arc(L/2-1,0,1,0,7);ctx.stroke();ctx.fillStyle=s.body;ctx.fillRect(-1.6,-.5,3.2,1);ctx.beginPath();ctx.arc(0,0,1.2,0,7);ctx.fill();ctx.restore();return}
 if(s.type==='truck'){ctx.fillStyle=s.cab;rr(ctx,L/2-4.5,-W/2,4.5,W,1.2);ctx.fill();ctx.fillStyle='rgba(30,40,55,.75)';ctx.fillRect(L/2-1.8,-W/2+.8,1.1,W-1.6);ctx.fillStyle=s.body;if(s.tank){ctx.beginPath();ctx.ellipse(-2.3,0,(L-5)/2,W/2-.3,0,0,7);ctx.fill();ctx.fillStyle='rgba(255,255,255,.45)';ctx.fillRect(-L/2+2,-.6,L-8,1.2)}else{ctx.fillRect(-L/2,-W/2,L-5.2,W);ctx.strokeStyle='rgba(0,0,0,.3)';ctx.lineWidth=.4;for(let k=-L/2+3;k<L/2-6;k+=3){ctx.beginPath();ctx.moveTo(k,-W/2);ctx.lineTo(k,W/2);ctx.stroke()}}ctx.restore();return}
 ctx.fillStyle=s.body;rr(ctx,-L/2,-W/2,L,W,s.type==='bus'?1.2:1.8);ctx.fill();ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=.4;ctx.stroke();
 if(s.type==='car'){ctx.fillStyle='rgba(30,40,55,.75)';ctx.fillRect(L/2-4,-W/2+.8,1.7,W-1.6);ctx.fillRect(-L/2+1.3,-W/2+.9,1.2,W-1.8)}
 else if(s.type==='bus'){ctx.fillStyle='rgba(255,255,255,.35)';ctx.fillRect(-L/2+2,-W/2+1.2,L-4,W-2.4);ctx.fillStyle='rgba(30,40,55,.7)';ctx.fillRect(L/2-2,-W/2+.8,1.3,W-1.6)}
 else if(s.type==='auto'){ctx.fillStyle='#f2c200';rr(ctx,-L/2+1,-W/2+.5,L-3,W-1,1.5);ctx.fill();ctx.fillStyle='#1d1f22';ctx.fillRect(L/2-2,-W/2+1,1,W-2)}
 else if(s.type==='van'){ctx.fillStyle=s.stripe;ctx.fillRect(-L/2+1,-.7,L-2,1.4);ctx.fillStyle='rgba(30,40,55,.75)';ctx.fillRect(L/2-3,-W/2+.8,1.5,W-1.6)}
 ctx.restore()}
function drawAmb(a,now){ctx.save();ctx.translate(a.x,a.y);ctx.rotate(a.ang);const L=19,W=9;
 if(a.state!=='arrived'){const ph=(now%1000)/1000;ctx.strokeStyle=a.color;ctx.globalAlpha=(1-ph)*.55;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(0,0,10+ph*22,0,7);ctx.stroke();ctx.globalAlpha=1}
 ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(-L/2+1.5,-W/2+1.5,L,W);ctx.fillStyle='#fff';rr(ctx,-L/2,-W/2,L,W,2);ctx.fill();ctx.strokeStyle='#8a1c14';ctx.lineWidth=.6;ctx.stroke();
 ctx.fillStyle=a.color;ctx.fillRect(-L/2+1,-1.3,L-5,2.6);ctx.fillStyle='rgba(30,40,55,.8)';ctx.fillRect(L/2-3.6,-W/2+1,1.8,W-2);
 const fl=Math.floor(now/180)%2;ctx.fillStyle=fl?'#ff2b2b':'#2b6bff';ctx.fillRect(L/2-6.5,-W/2+.6,2,3.2);ctx.fillStyle=fl?'#2b6bff':'#ff2b2b';ctx.fillRect(L/2-6.5,W/2-3.8,2,3.2);
 ctx.fillStyle='#e11d48';ctx.fillRect(-3.5,-.6,5,1.2);ctx.fillRect(-1.6,-2.5,1.2,5);
 ctx.restore();
 ctx.fillStyle=a.color;ctx.beginPath();ctx.arc(a.x,a.y-17,7,0,7);ctx.fill();ctx.fillStyle='#fff';ctx.font='800 9px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(a.id,a.x,a.y-16.5);
 if(a.waiting){label(ctx,'WAITING AT RED',a.x,a.y+18,'#b42318',8.5,true)}}
function drawGhost(G){ctx.save();ctx.globalAlpha=.7;ctx.translate(G.x,G.y);ctx.rotate(G.ang);ctx.fillStyle='#fff';rr(ctx,-9.5,-4.5,19,9,2);ctx.fill();ctx.strokeStyle=G.color;ctx.lineWidth=1.3;ctx.setLineDash([2,1.5]);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle=G.color;ctx.fillRect(-8.5,-1.3,14,2.6);ctx.restore();ctx.fillStyle=G.color;ctx.globalAlpha=.9;ctx.beginPath();ctx.arc(G.x,G.y-15,6,0,7);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle='#fff';ctx.font='800 8px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(G.label,G.x,G.y-14.5)}
function routePts(r){const n=r.nodes,pts=[];if(r.state==='arrived')return pts;pts.push([r.x,r.y]);for(let k=r.ei+1;k<=n.length-2;k++)pts.push([nodes[n[k]].x,nodes[n[k]].y]);const a=nodes[n[n.length-2]],b=nodes[n[n.length-1]],L=Math.hypot(b.x-a.x,b.y-a.y);pts.push([a.x+(b.x-a.x)*r.endS/L,a.y+(b.y-a.y)*r.endS/L]);return pts}
function poly(pts){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]))}
function render(S){
 const now=performance.now();
 if(follow&&S.amb[0]){view.z+=(2-view.z)*.08;view.cx+=(S.amb[0].x-view.cx)*.1;view.cy+=(S.amb[0].y-view.cy)*.1}else{view.z+=(1-view.z)*.12;view.cx+=(WW/2-view.cx)*.12;view.cy+=(WH/2-view.cy)*.12}
 const vw=WW/view.z,vh=WH/view.z,ox=clamp(view.cx-vw/2,0,WW-vw),oy=clamp(view.cy-vh/2,0,WH-vh),k=cvs.width/vw;LV={ox,oy,k};
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cvs.width,cvs.height);ctx.drawImage(off,ox*SR,oy*SR,vw*SR,vh*SR,0,0,cvs.width,cvs.height);
 ctx.setTransform(k,0,0,k,-ox*k,-oy*k);
 if(showTraffic){ctx.lineCap='butt';for(const e of edges){const c=S.cong[e.id],g=geomOf(e.a,e.b);const s0=nodes[e.a].type==='J'?R:0,s1=nodes[e.b].type==='J'?g.L-R:g.L;ctx.strokeStyle=LVLCOL[lvlName(c)];ctx.globalAlpha=.85;ctx.lineWidth=3.2;for(const o of[29.5,-29.5]){const p=lanePt(g,s0,o),q=lanePt(g,s1,o);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke()}ctx.globalAlpha=1}}
 for(const w of S.wave||[]){const g=geomOf(w.f,w.t);const p=lanePt(g,w.s0,14),q=lanePt(g,w.s1,14);const grd=ctx.createLinearGradient(p.x,p.y,q.x,q.y);grd.addColorStop(0,`rgba(6,182,212,${.4*(1-w.c0/WAVE)})`);grd.addColorStop(1,`rgba(6,182,212,${.4*(1-w.c1/WAVE)})`);ctx.strokeStyle=grd;ctx.lineWidth=26;ctx.lineCap='butt';ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.setLineDash([3,13]);ctx.lineDashOffset=-(now/22)%16;ctx.strokeStyle=`rgba(8,145,178,${.85*(1-w.c0/WAVE)})`;ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.setLineDash([])}
 // routes
 ctx.lineJoin='round';ctx.lineCap='round';
 for(const G of S.g||[]){const pts=routePts(G);if(pts.length<2)continue;ctx.setLineDash([3,5]);ctx.strokeStyle=G.color;ctx.globalAlpha=.6;ctx.lineWidth=1.8;ctx.save();ctx.translate(G.kind==='trad'?-4:4,G.kind==='trad'?-4:4);poly(pts);ctx.stroke();ctx.restore();ctx.globalAlpha=1;ctx.setLineDash([])}
 for(const r of S.routes){if(r.first&&r.rerouted){const pts=r.first.map(i=>[nodes[i].x,nodes[i].y]);ctx.setLineDash([9,7]);ctx.strokeStyle='rgba(71,85,105,.75)';ctx.lineWidth=3;poly(pts);ctx.stroke();ctx.setLineDash([]);const mid=pts[Math.min(pts.length-1,Math.floor(pts.length/2))];label(ctx,'initial route',mid[0]+4,mid[1]+38,'#475569',9,true)}
  const pts=routePts(r);if(pts.length<2)continue;ctx.strokeStyle=r.color;ctx.globalAlpha=.22;ctx.lineWidth=16;poly(pts);ctx.stroke();ctx.globalAlpha=1;ctx.setLineDash([2,9]);ctx.lineDashOffset=-(now/35)%11;ctx.strokeStyle=r.color;ctx.lineWidth=3;poly(pts);ctx.stroke();ctx.setLineDash([]);
  const e=pts[pts.length-1];ctx.fillStyle=r.color;ctx.beginPath();ctx.moveTo(e[0],e[1]);ctx.lineTo(e[0],e[1]-18);ctx.lineTo(e[0]+11,e[1]-14);ctx.lineTo(e[0],e[1]-10);ctx.fill();ctx.strokeStyle=r.color;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(e[0],e[1]);ctx.lineTo(e[0],e[1]-18);ctx.stroke()}
 // vehicles
 drawUnder(S,now);
 const V=S.V;for(let i=0;i<V.length;i+=5){drawVeh(V[i],V[i+1],V[i+2],V[i+3]);const c=V[i+4];if(c)vehMark(V[i],V[i+1],V[i+2],c,now)}
 drawOver(S,now);
 for(const k of S.vms||[]){const[j,f]=k.split(':').map(Number);const n=nodes[j],g=geomOf(f,j);const x=n.x-g.dx*(R+24)+g.nx*47,y=n.y-g.dy*(R+24)+g.ny*47;const on=Math.floor(now/450)%2;ctx.fillStyle='#1d2329';rr(ctx,x-19,y-7.5,38,15,2);ctx.fill();ctx.fillStyle=on?'#ffb020':'#ffd98a';ctx.font='800 5.8px -apple-system,Segoe UI,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('AMBULANCE',x,y-2.6);ctx.fillText('MAKE WAY ◀',x,y+3.4)}
 for(const G of S.g||[]){if(G.done)continue;drawGhost(G)}
 if(S.spoof){ctx.strokeStyle='#d92d20';ctx.lineWidth=2;ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(S.spoof.x,S.spoof.y,14,0,7);ctx.stroke();ctx.setLineDash([]);label(ctx,'✕ KA-09-MX-4471 REJECTED',S.spoof.x,S.spoof.y-22,'#b42318',9.5,true)}
 // signals
 for(let j=0;j<NJ;j++){const n=nodes[j];for(const o of adj[j]){const g=geomOf(o.to,j);const L=S.fl&&S.fl[j]?'F':lightOf(S.ph[j],o.e.axis);const px=n.x-g.dx*(R+5)+g.nx*33,py=n.y-g.dy*(R+5)+g.ny*33;ctx.fillStyle='#1d2329';ctx.beginPath();ctx.arc(px,py,5.2,0,7);ctx.fill();ctx.fillStyle=L==='F'?(Math.floor(now/400)%2?'#ffc21a':'#5a4a12'):L==='G'?'#2ee26f':L==='Y'?'#ffc21a':'#ff3b30';ctx.beginPath();ctx.arc(px,py,3.7,0,7);ctx.fill();if(S.md[j]===3&&L==='G'){ctx.strokeStyle='rgba(46,226,111,.6)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(px,py,6.5,0,7);ctx.stroke()}}}
 // junction rings + tags
 for(const t of S.tags){const n=nodes[t.j];const col=t.col;ctx.strokeStyle=col;ctx.lineWidth=t.md===3?3.5:2.5;if(t.md===3){ctx.globalAlpha=.55+.45*Math.sin(now/180)}if(t.md===6)ctx.setLineDash([5,4]);ctx.beginPath();ctx.arc(n.x,n.y,40,0,7);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
  ctx.font='800 9.5px -apple-system,Segoe UI,sans-serif';const w=ctx.measureText(t.text).width+12;let tx=n.x+33;if(tx+w>WW-4)tx=n.x-33-w;const ty=n.y+34;ctx.fillStyle=col;rr(ctx,tx,ty,w,16,4);ctx.fill();ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(t.text,tx+w/2,ty+8.5)}
 // comms
 for(const c of S.comm){const n=nodes[c.j];const pts=c.ok?[[c.x,c.y],[CC.x,CC.y],[n.x,n.y]]:[[c.x,c.y],[CC.x,CC.y]];ctx.setLineDash([6,5]);ctx.lineDashOffset=-(now/30)%11;ctx.strokeStyle=c.ok?(c.col||'#1f6feb'):'#d92d20';ctx.globalAlpha=(1-c.p*.6)*.7;ctx.lineWidth=1.6;poly(pts);ctx.stroke();ctx.setLineDash([]);
  if(c.ok){const d1=Math.hypot(CC.x-c.x,CC.y-c.y),d2=Math.hypot(n.x-CC.x,n.y-CC.y),d=c.p*(d1+d2);let px,py;if(d<d1){px=c.x+(CC.x-c.x)*d/d1;py=c.y+(CC.y-c.y)*d/d1}else{const f=(d-d1)/d2;px=CC.x+(n.x-CC.x)*f;py=CC.y+(n.y-CC.y)*f}ctx.globalAlpha=1;ctx.fillStyle=c.col||'#1f6feb';ctx.beginPath();ctx.arc(px,py,4.5,0,7);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();ctx.font='800 9px -apple-system,Segoe UI,sans-serif';const lt=`📡 ${c.id||''} → ${n.code} PRIORITY REQUEST`;const lw=ctx.measureText(lt).width+10;let lx=px+8,ly=py-20;if(lx+lw>WW-4)lx=px-8-lw;ctx.fillStyle='rgba(255,255,255,.95)';rr(ctx,lx,ly,lw,14,4);ctx.fill();ctx.strokeStyle=c.col||'#1f6feb';ctx.lineWidth=1;ctx.stroke();ctx.fillStyle=c.col||'#1f6feb';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(lt,lx+5,ly+7.5)}
  else{label(ctx,'✕ NO LINK',(c.x+CC.x)/2,(c.y+CC.y)/2,'#b42318',10,true)}ctx.globalAlpha=1}
 // command centre status
 const nc=S.net==='ONLINE'||S.net==='SYSTEM SYNCHRONIZED'?'#12a150':S.net==='NETWORK RESTORED'?'#1f6feb':S.net==='LOCAL SAFE MODE'?'#d98a00':'#d92d20';
 ctx.fillStyle=nc;ctx.beginPath();ctx.arc(CC.x+40,CC.y-24,6,0,7);ctx.fill();if(S.net!=='ONLINE'){label(ctx,S.net,CC.x-2,CC.y-38,nc,9.5,true)}
 drawCity(now);if(HEAT)drawHeat();drawLensMarks(S,now);drawPhoneMark();Voice.drawSpk(now);
 for(const a of S.amb)drawAmb(a,now);
}
