'use strict';
/* ================= 2. VEHICLES ================= */
const VT={car:{len:11,wid:5.6,v:2.78},bus:{len:21,wid:6.6,v:2.2},bike:{len:5.6,wid:2.4,v:3.1},auto:{len:8,wid:5,v:2.4},truck:{len:18,wid:6.6,v:2.0},van:{len:13,wid:6,v:2.5},cycle:{len:5,wid:2,v:1.5}};
const STY=[];['#ffffff','#c9ced5','#2e3741','#b3262b','#1d4f9e','#7b8794','#e7dfcf','#3a6b4a','#9aa4af'].forEach(c=>STY.push({type:'car',body:c}));
STY.push({type:'bus',body:'#c23b2f'},{type:'bus',body:'#2f6db5'},{type:'bike',body:'#2b2f35'},{type:'bike',body:'#5a2d82'},{type:'auto',body:'#2f9e44'});
STY.push({type:'truck',body:'#8d6e3f',cab:'#d97706'},{type:'truck',body:'#4a6fa5',cab:'#1e3a8a'},{type:'van',body:'#f8fafc',stripe:'#2563eb'},{type:'cycle',body:'#0f766e'},{type:'bus',body:'#f2b705'},{type:'truck',body:'#1e88e5',cab:'#0f172a',tank:true},{type:'van',body:'#fde68a',stripe:'#b45309'},{type:'bike',body:'#be123c'});
function pickStyle(){const r=rnd();if(r<.07)return[9,10,18][Math.floor(rnd()*3)];if(r<.25)return[11,12,21][Math.floor(rnd()*3)];if(r<.35)return 13;if(r<.41)return[14,15,19][Math.floor(rnd()*3)];if(r<.47)return[16,20][Math.floor(rnd()*2)];if(r<.50)return 17;return Math.floor(rnd()*9)}
let veh=[],vehSeq=0;
function spawnVeh(sty,from,to,s,lane,jam){const t=VT[STY[sty].type];const v={id:'V'+(++vehSeq),cmd:null,sty,t,from,to,s,lane,off:lane?20:8,v:t.v*.5,mode:'road',tr:null,next:null,jam:!!jam,app:rnd()<.6,alerted:false,pers:.85+rnd()*.25,x:0,y:0,ang:0,yield:false,dead:false};const g=geomOf(from,to),p=lanePt(g,s,v.off);v.x=p.x;v.y=p.y;v.ang=g.ang;veh.push(v);return v}
