'use strict';
/* ================= 6. STATE ================= */
let simT=0,paused=false,mult=6,ambs=[],events=[],evVer=0,scen=null,baseClock=new Date(),mission={state:'STANDBY'};
let commFx=[],spoofFx=null,demo=null,narr=null,selAmb=0,congArr=null,recInfo=null,lastRec=null;
let stats={net:0,spoof:0,viol:0,city:0};
let SIREN=true,GHOSTS=true,KSENS=1,ghosts=[],waveMap=new Map(),vmsLit=new Set(),vmsLogged=new Set(),waveSegs=[],alerted=new Set();
const rec={frames:[],on:false,last:-1,stopAt:Infinity};
const clockStr=t=>new Date(baseClock.getTime()+t*1000).toLocaleTimeString('en-GB');
function log(cat,text){events.push({t:simT,cat,text});evVer++}
function refreshCong(){congArr=Float32Array.from(edges.map(e=>e.cong))}

const hsh=(i,s)=>{const x=Math.sin(i*12.9898+s*78.233)*43758.5453;return x-Math.floor(x)};
const SCN={
 demo:{name:'Demo · Morning rush (repeatable)',seed:11,veh:86,site:4,etype:'Stroke',sev:'Serious',onset:14,beds:{},hosp:{1:{load:.93,icu:0},3:{load:.81}},cong:e=>{const mx=(nodes[e.a].x+nodes[e.b].x)/2,my=(nodes[e.a].y+nodes[e.b].y)/2;const d=Math.hypot((mx-560)/560,(my-375)/375);return clamp(.2+.4*Math.max(0,1-d)+.18*hsh(e.id,11),.08,.85)}},
 noon:{name:'Afternoon · moderate traffic',seed:23,veh:66,site:0,etype:'Cardiac',sev:'Critical',onset:9,beds:{},cong:e=>.18+.32*hsh(e.id,23)},
 night:{name:'Night · light traffic',seed:5,veh:34,site:15,etype:'Trauma',sev:'Serious',onset:22,beds:{},cong:e=>.06+.14*hsh(e.id,5)}};
