'use strict';
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
function mulberry32(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
let rnd=mulberry32(1);
const fmt=s=>{if(!isFinite(s))return'--:--';s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const fmtD=s=>{const neg=s<0;s=Math.round(Math.abs(s));const t=s>=60?Math.floor(s/60)+' min '+(s%60)+' s':s+' s';return(neg?'−':'')+t};
const lvlName=c=>c<.3?'LOW':c<.55?'MEDIUM':c<.8?'HIGH':'HEAVY';
const LVLCOL={LOW:'#22a559',MEDIUM:'#e0a100',HIGH:'#ef6c00',HEAVY:'#d32f2f'};
