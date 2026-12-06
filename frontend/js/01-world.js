'use strict';
/* ================= 1. SIMULATED WORLD (replaceable by real GIS / OSM data) ================= */
const M=4,WW=1100,WH=750,R=30,STOP=46;
const COLS=[80,320,560,790,1020],ROWS=[90,290,470,660];
const JN=['Hebbal Circle','Metagalli Jn','Yadavagiri Jn','Kalyanagiri Jn','Bannimantap Jn',
'Vijayanagar Jn','Gokulam Jn','Railway Station Jn','Gandhi Square','Tilaknagar Jn',
'Bogadi Jn','Jayalakshmipuram Jn','Lakshmipuram Jn','Hardinge Circle','Nazarbad Jn',
'Kuvempunagar Jn','Saraswathipuram Jn','Ramaswamy Circle','Chamundi Hill Rd Jn','Siddharthanagar Jn'];
const ROW_RD=['Hunsur Road','Kalidasa Road','Ashoka Road','Chamundi Hill Road'];
const COL_RD=['Outer Ring Road','Vani Vilas Road','Sayyaji Rao Road','JLB Road','Bannur Road'];
const nodes=[],edges=[],adj=[],EM=new Map(),GM=new Map();
const ek=(a,b)=>a*1000+b, jid=(r,c)=>r*5+c;
function addNode(o){o.id=nodes.length;nodes.push(o);adj.push([]);return o.id}
function addEdge(a,b,axis,road){const len=Math.hypot(nodes[b].x-nodes[a].x,nodes[b].y-nodes[a].y);const e={id:edges.length,a,b,len,axis,road,cong:.3,base:.3,jam:false,closed:false,acc:null,ev:[],hist:[],ph:0,per:300,visAdj:0};edges.push(e);adj[a].push({to:b,e});adj[b].push({to:a,e});EM.set(ek(a,b),e);EM.set(ek(b,a),e);return e}
for(let r=0;r<4;r++)for(let c=0;c<5;c++){const name=JN[r*5+c];addNode({x:COLS[c],y:ROWS[r],type:'J',r,c,name,code:'J'+(r*5+c+1),complex:/Circle|Square/.test(name)?1.4:1})}
for(let r=0;r<4;r++)for(let c=0;c<4;c++)addEdge(jid(r,c),jid(r,c+1),'H',ROW_RD[r]);
for(let c=0;c<5;c++)for(let r=0;r<3;r++)addEdge(jid(r,c),jid(r+1,c),'V',COL_RD[c]);
for(let r=0;r<4;r++){addEdge(jid(r,0),addNode({x:0,y:ROWS[r],type:'P'}),'H',ROW_RD[r]);addEdge(jid(r,4),addNode({x:WW,y:ROWS[r],type:'P'}),'H',ROW_RD[r])}
for(let c=0;c<5;c++){addEdge(jid(0,c),addNode({x:COLS[c],y:0,type:'P'}),'V',COL_RD[c]);addEdge(jid(3,c),addNode({x:COLS[c],y:WH,type:'P'}),'V',COL_RD[c])}
const PORTALS=nodes.filter(n=>n.type==='P').map(n=>n.id);
const NJ=20;
const edgeBetween=(a,b)=>EM.get(ek(a,b));
function geomOf(f,t){const k=ek(f,t);let g=GM.get(k);if(g)return g;const A=nodes[f],B=nodes[t],L=Math.hypot(B.x-A.x,B.y-A.y),dx=(B.x-A.x)/L,dy=(B.y-A.y)/L;g={ax:A.x,ay:A.y,dx,dy,nx:dy,ny:-dx,L,ang:Math.atan2(dy,dx)};GM.set(k,g);return g}
const lanePt=(g,s,off)=>({x:g.ax+g.dx*s+g.nx*off,y:g.ay+g.dy*s+g.ny*off});
function mkTurn(g1,g2,o1,o2){const p0=lanePt(g1,g1.L-R,o1),p2=lanePt(g2,R,o2);const dot=g1.dx*g2.dx+g1.dy*g2.dy;let p1;if(dot>.9)p1={x:(p0.x+p2.x)/2,y:(p0.y+p2.y)/2};else if(Math.abs(g1.dx)>.5)p1={x:p2.x,y:p0.y};else p1={x:p0.x,y:p2.y};const len=dot>.9?Math.hypot(p2.x-p0.x,p2.y-p0.y):(Math.hypot(p1.x-p0.x,p1.y-p0.y)+Math.hypot(p2.x-p1.x,p2.y-p1.y))*.85;return{p0,p1,p2,u:0,len:Math.max(len,4)}}
function bez(t,u){const a=(1-u)*(1-u),b=2*(1-u)*u,c=u*u;return{x:a*t.p0.x+b*t.p1.x+c*t.p2.x,y:a*t.p0.y+b*t.p1.y+c*t.p2.y,a:Math.atan2(2*(1-u)*(t.p1.y-t.p0.y)+2*u*(t.p2.y-t.p1.y),2*(1-u)*(t.p1.x-t.p0.x)+2*u*(t.p2.x-t.p1.x))}}

const HOSP=[
 {name:'K.R. Hospital',a:jid(2,1),b:jid(2,2),f:.5,side:[0,-1],caps:['Trauma','General'],beds:6,note:'Govt. district hospital, trauma centre'},
 {name:'JSS Hospital',a:jid(2,2),b:jid(3,2),f:.5,side:[1,0],caps:['Trauma','Cardiac','Stroke','General'],beds:3,note:'Stroke unit, cath lab, trauma'},
 {name:'Apollo BGS Hospital',a:jid(2,0),b:jid(3,0),f:.5,side:[1,0],caps:['Cardiac','Stroke','General'],beds:4,note:'Stroke unit, cath lab'},
 {name:'Columbia Asia Hospital',a:jid(0,1),b:jid(0,2),f:.5,side:[0,1],caps:['Trauma','Cardiac','General'],beds:2,note:'Emergency & trauma, cath lab'},
 {name:'Narayana Hospital',a:jid(1,4),b:jid(2,4),f:.5,side:[-1,0],caps:['Cardiac','General'],beds:5,note:'Cardiac care'}];
HOSP.forEach(h=>{const A=nodes[h.a],B=nodes[h.b];h.e=edgeBetween(h.a,h.b);h.ex=A.x+(B.x-A.x)*h.f;h.ey=A.y+(B.y-A.y)*h.f;h.bx=h.ex+h.side[0]*62;h.by=h.ey+h.side[1]*62;h.bw=h.side[0]?56:96;h.bh=h.side[0]?96:56;h.door={x:h.ex+h.side[0]*36,y:h.ey+h.side[1]*36}});
const CC={x:905,y:565};
