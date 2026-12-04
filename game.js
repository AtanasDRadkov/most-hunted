const $=id=>document.getElementById(id);
const THREE_URL='https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
import(THREE_URL).then(init).catch(e=>{$('error').textContent='Could not start the 3D engine. Check your internet connection and WebGL support, then reload.';console.error(e)});
// Race rules, independent of rendering.
const RACE_LAPS=2;
const DIFFICULTY={easy:{speed:27,accel:7,mult:1},medium:{speed:35,accel:9,mult:1.5},hard:{speed:44,accel:11,mult:2}};
const RIVALS=[{name:'Viper',color:0xbd3e36,hex:'#ff776a',pace:1.03},{name:'Ghost',color:0x30383f,hex:'#d1d5db',pace:.97},{name:'Blaze',color:0xe2a331,hex:'#ffc45e',pace:1}];
const mod=(x,n)=>((x%n)+n)%n;
function signedDelta(next,previous,length){return mod(next-previous+length/2,length)-length/2}
function raceRank(entries){return [...entries].sort((a,b)=>{
 if(a.finish!==null&&b.finish!==null)return a.finish-b.finish||a.id-b.id;
 if(a.finish!==null)return -1;if(b.finish!==null)return 1;
 return b.distance-a.distance||a.id-b.id;
})}
function rewardFor(rank,difficulty){return Math.round(([500,300,150,75][rank-1]||0)*DIFFICULTY[difficulty].mult)}
function crossFinish(previous,next,total,clock,dt){return previous<total&&next>=total?clock-dt+dt*(total-previous)/(next-previous):null}
function trackPose(samples,length,distance,lane=0){const n=samples.length,q=mod(distance,length)/length*n,i=Math.floor(q),t=q-i,a=samples[i],b=samples[(i+1)%n];let tx=a.tx+(b.tx-a.tx)*t,tz=a.tz+(b.tz-a.tz)*t;const k=Math.hypot(tx,tz)||1;tx/=k;tz/=k;return{x:a.x+(b.x-a.x)*t+tz*lane,z:a.z+(b.z-a.z)*t-tx*lane,heading:Math.atan2(tx,tz)}}
function trackDistance(samples,length,x,z,index){const n=samples.length,p=samples[index],q=(x-p.x)*p.tx+(z-p.z)*p.tz;return mod(index*length/n+Math.max(-length/n,Math.min(length/n,q)),length)}
function targetPace(samples,length,distance,base){const a=trackPose(samples,length,distance),b=trackPose(samples,length,distance+17);const bend=Math.abs(Math.atan2(Math.sin(b.heading-a.heading),Math.cos(b.heading-a.heading)));return base*Math.max(.57,1-bend*.64)}

// Arcade pursuit state machine, independent of rendering.
const HEAT_COUNTS=[1,2,3,4,6],HEAT_TIMES=[0,25,50,80,110];
function heatAt(t){let h=1;for(let i=1;i<HEAT_TIMES.length;i++)if(t>=HEAT_TIMES[i])h=i+1;return h}
function pursuitMeters(p,dt,near,speed){
 if(p.clock>4&&near<12&&speed<4)p.bust=Math.min(1,p.bust+dt/4);
 else p.bust=Math.max(0,p.bust-dt/2);
 if(p.bust>=1-1e-9)return 'busted';
 if(p.clock>=12&&near>65){p.evade=Math.min(1,p.evade+dt/6);if(p.evade>=1-1e-9){p.phase='cooldown';p.cooldown=Math.min(1,p.cooldown+dt/8);if(p.cooldown>=1-1e-9)return 'escaped'}}
 else{p.evade=Math.max(0,p.evade-dt/2);p.cooldown=0;p.phase='chase'}
 return null
}
function pursuitReward(bounty,escaped){return escaped?Math.floor(bounty/5):0}

// Garage economy and performance (all speeds in game m/s).
const CARS=[
 {id:'coupe',name:'Raven GT',price:0,top:61,accel:13.5,grip:1,boost:17,paint:0xc2cbd1,stripe:0x204d79,scale:[1,1,1],style:0},
 {id:'sport',name:'Vortex RS',price:1200,top:65,accel:15,grip:1.07,boost:18,paint:0xc24b36,stripe:0x252b33,scale:[1.04,.88,.94],style:1},
 {id:'muscle',name:'Titan V8',price:2400,top:69,accel:17,grip:.96,boost:19,paint:0xe4aa38,stripe:0x292c30,scale:[1.08,1.06,1.06],style:2},
 {id:'super',name:'Spectre R',price:4500,top:75,accel:19,grip:1.14,boost:20,paint:0x324e83,stripe:0xc4c9d1,scale:[1.09,.78,1.03],style:3},
 {id:'venom',name:'Venom X',price:3200,top:77,accel:19.5,grip:1.12,boost:21,paint:0x337c62,stripe:0x242a31,scale:[1.05,.84,1.04],style:1,unlock:3},
 {id:'tempest',name:'Tempest R',price:5500,top:82,accel:21,grip:1.17,boost:22,paint:0xe8e9e5,stripe:0x324e83,scale:[1.11,.80,1.05],style:3,unlock:8},
 {id:'sovereign',name:'Sovereign',price:0,top:87,accel:23,grip:1.21,boost:24,paint:0x242a31,stripe:0xe4aa38,scale:[1.13,.79,1.08],style:3,unlock:15}
];
const UPGRADES=[{id:'engine',label:'Engine',cost:350,desc:'+10% acceleration'},{id:'transmission',label:'Transmission',cost:400,desc:'+5% top speed'},{id:'tires',label:'Tires',cost:300,desc:'+8% steering & braking'},{id:'nitro',label:'Nitrous',cost:300,desc:'+25% boost duration'}];
const PAINTS=[{name:'Silver',color:0xc2cbd1},{name:'Red',color:0xc24b36},{name:'Blue',color:0x324e83},{name:'Gold',color:0xe4aa38},{name:'Black',color:0x242a31},{name:'White',color:0xe8e9e5},{name:'Green',color:0x337c62}];
const carById=id=>CARS.find(c=>c.id===id);
const newCarRecord=c=>({paint:c.paint,engine:0,transmission:0,tires:0,nitro:0});
function normalizeGarage(raw,oldCash){
 const money=x=>Number.isFinite(x)&&x>=0?Math.floor(x):0;
 const out={cash:money(raw?.cash??oldCash),selected:'coupe',owned:{coupe:newCarRecord(CARS[0])}};
 for(const c of CARS){const a=raw?.owned?.[c.id];if(!a||typeof a!=='object')continue;
  const r=newCarRecord(c);if(PAINTS.some(p=>p.color===a.paint))r.paint=a.paint;
  for(const u of UPGRADES)if(Number.isInteger(a[u.id]))r[u.id]=Math.max(0,Math.min(3,a[u.id]));
  out.owned[c.id]=r;
 }
 if(typeof raw?.selected==='string'&&carById(raw.selected)&&out.owned[raw.selected])out.selected=raw.selected;
 return out
}
function upgradePrice(u,level){return u.cost*(level+1)}
function buyCar(g,id){const c=carById(id);if(!c||g.owned[id]||g.cash<c.price)return false;g.cash-=c.price;g.owned[id]=newCarRecord(c);g.selected=id;return true}
function buyUpgrade(g,id,key){const r=g.owned[id],u=UPGRADES.find(a=>a.id===key);if(!r||!u||r[key]>=3)return false;const cost=upgradePrice(u,r[key]);if(g.cash<cost)return false;g.cash-=cost;r[key]++;return true}
function performanceFor(c,r){return{top:c.top*(1+.05*r.transmission),accel:c.accel*(1+.10*r.engine),grip:c.grip*(1+.08*r.tires),boost:c.boost,boostTime:1+.25*r.nitro,boostAccel:7*(1+.08*r.nitro)}}

// Original 15-rival career. Requirements are cumulative, not spent.
const LADDER=['Switch','Torque','Rook','Frost','Wraith','Jinx','Mantis','Riot','Cipher','Havoc','Phantom','Reaper','Vandal','Apex','Overlord'].map((name,i)=>({name,rank:15-i,wins:i+1,escapes:1+Math.floor(i/3),bounty:350+i*450,heat:1+Math.floor(i/4),speed:26+i*1.65,accel:7+i*.36,prize:650+i*150,color:[0x993c32,0x396a92,0x839347,0x976ba5,0xe4aa38][i%5]}));
function normalizeCareer(raw){return {cleared:Math.max(0,Math.min(LADDER.length,Number.isInteger(raw?.cleared)?raw.cleared:0))}}
function careerReady(r,s){return !!r&&s.wins>=r.wins&&s.escapes>=r.escapes&&s.bounty>=r.bounty&&s.highest>=r.heat}
function carUnlocked(c,career){return !c.unlock||career.cleared>=c.unlock}
function bossWin(career,index){if(index!==career.cleared||index>=LADDER.length)return false;career.cleared++;return true}

// Connected city: separate from the original race circuit.
// Rockridge 2.0: the same graph drives road rendering, navigation, traffic and events.
const CITY_LIMIT=550,CITY_SIZE=1100,CITY_LAYOUT=2;
const CITY_NODES={
 NW:[-370,-350],N:[-40,-405],NE:[330,-350],E:[445,-60],SE:[340,320],S:[0,405],SW:[-350,320],W:[-450,0],
 H:[-295,-195],H2:[-195,-275],D1:[-70,-185],D2:[115,-165],D3:[-65,-25],D4:[125,-10],D5:[-45,125],D6:[135,130],
 W1:[-300,-5],W2:[-265,150],P:[-175,300],I1:[40,275],I2:[235,260],F:[320,-65],F2:[305,125]
};
const CITY_DISTRICTS=[{name:'Hillside',x:-265,z:-235},{name:'Downtown',x:30,z:-75},{name:'West End',x:-300,z:45},{name:'Parkland',x:-190,z:275},{name:'Industrial South',x:115,z:280},{name:'Waterfront',x:345,z:40}];
// [from,to,half width,intermediate control points]. Curves share exact endpoints.
const CITY_LINKS=[
 ['NW','N',14,[[-230,-402],[-130,-410]]],['N','NE',14,[[105,-418],[245,-395]]],
 ['NE','E',14,[[405,-275],[448,-155]]],['E','SE',14,[[456,65],[425,220]]],
 ['SE','S',14,[[240,385],[110,408]]],['S','SW',14,[[-125,404],[-245,377]]],
 ['SW','W',14,[[-416,250],[-465,120]]],['W','NW',14,[[-458,-145],[-418,-270]]],
 ['NW','H2',9,[[-300,-322],[-245,-330],[-225,-292]]],
 ['H2','H',9,[[-150,-230],[-190,-165],[-251,-156]]],
 ['H','W',10,[[-360,-165],[-400,-65]]],['H','W1',9,[[-335,-115],[-320,-60]]],
 ['H2','D1',10,[[-115,-280],[-85,-230]]],['N','D1',11,[[-30,-310],[-45,-245]]],
 ['D1','D2',10,[[20,-180]]],['D1','D3',10,[[-69,-100]]],
 ['D2','D4',10,[[121,-85]]],['D2','NE',10,[[208,-223],[270,-286]]],
 ['D3','D4',11,[[30,-19]]],['D3','D5',10,[[-55,50]]],
 ['D4','D6',10,[[130,62]]],['D5','D6',10,[[45,128]]],
 ['W','W1',10,[[-372,-5]]],['W1','D3',10,[[-182,-8],[-118,-18]]],
 ['W1','W2',9,[[-308,78]]],['W2','D5',10,[[-173,142],[-105,132]]],
 ['W2','SW',10,[[-286,230],[-321,285]]],['W2','P',9,[[-218,220],[-203,265]]],
 ['P','SW',10,[[-245,315]]],['P','I1',10,[[-106,265],[-40,252]]],
 ['D5','I1',11,[[-23,202]]],['I1','S',11,[[16,345]]],
 ['D6','I2',11,[[194,181],[216,219]]],['I1','I2',12,[[140,268]]],
 ['I2','SE',12,[[290,287]]],['D4','F',11,[[224,-35]]],
 ['F','E',11,[[385,-66]]],['F','F2',10,[[342,12],[333,75]]],
 ['F2','SE',10,[[325,205],[325,266]]],['D6','F2',10,[[220,118]]],
 ['D2','F',9,[[211,-150],[286,-115]]]
];
function sampleCurve(controls){
 const out=[];
 for(let i=0;i<controls.length-1;i++){
  const a=controls[Math.max(0,i-1)],b=controls[i],c=controls[i+1],d=controls[Math.min(controls.length-1,i+2)];
  const n=Math.max(2,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/4));
  for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t;
   const f=k=>.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3);
   out.push([f(0),f(1)])
  }
 }
 out.push(controls.at(-1).slice());return out
}
function cityPath(points,closed=false){
 const segments=[],cum=[0];let length=0;
 for(let i=1;i<points.length+(closed?1:0);i++){
  const a=points[i-1],b=points[i%points.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  if(len>.00001){segments.push({a,dx,dz,len,start:length});length+=len}cum.push(length)
 }
 return{points,segments,length,cum}
}
const CITY_EDGES=CITY_LINKS.map(([a,b,w,via],id)=>({id,a,b,w,...cityPath(sampleCurve([CITY_NODES[a],...via,CITY_NODES[b]]))}));
const CITY_ADJ=Object.fromEntries(Object.keys(CITY_NODES).map(k=>[k,[]]));
for(const e of CITY_EDGES){CITY_ADJ[e.a].push({to:e.b,e,rev:false});CITY_ADJ[e.b].push({to:e.a,e,rev:true})}
function edgeBetween(a,b){const q=CITY_ADJ[a].find(q=>q.to===b);if(!q)throw Error('Missing road '+a+' '+b);return q}
function cityPose(path,d,lane=0,wrap=true){
 d=wrap?mod(d,path.length):Math.max(0,Math.min(path.length,d));
 let lo=0,hi=path.segments.length-1;
 while(lo<hi){const mid=(lo+hi)>>1;if(d<path.segments[mid].start+path.segments[mid].len)hi=mid;else lo=mid+1}
 const s=path.segments[lo],t=Math.max(0,Math.min(1,(d-s.start)/s.len)),fx=s.dx/s.len,fz=s.dz/s.len;
 return{x:s.a[0]+s.dx*t+fz*lane,z:s.a[1]+s.dz*t-fx*lane,heading:Math.atan2(fx,fz)}
}
function cityTrafficPose(path,d,lane){return cityPose(path,d,lane)}
// Spatially index centerline segments for fast road tests and placement.
const CITY_CELL=48,CITY_CELLS=new Map();
for(const e of CITY_EDGES)for(const q of e.segments){
 const s={...q,e},bx=s.a[0]+s.dx,bz=s.a[1]+s.dz,pad=e.w+14;
 for(let i=Math.floor((Math.min(s.a[0],bx)-pad)/CITY_CELL);i<=Math.floor((Math.max(s.a[0],bx)+pad)/CITY_CELL);i++)
 for(let j=Math.floor((Math.min(s.a[1],bz)-pad)/CITY_CELL);j<=Math.floor((Math.max(s.a[1],bz)+pad)/CITY_CELL);j++){
  const key=i+','+j;if(!CITY_CELLS.has(key))CITY_CELLS.set(key,[]);CITY_CELLS.get(key).push(s)
 }
}
function segmentProjection(x,z,s){const t=Math.max(0,Math.min(1,((x-s.a[0])*s.dx+(z-s.a[1])*s.dz)/(s.len*s.len))),px=s.a[0]+s.dx*t,pz=s.a[1]+s.dz*t;return{x:px,z:pz,d:s.start+t*s.len,dist:Math.hypot(x-px,z-pz),heading:Math.atan2(s.dx,s.dz),e:s.e}}
const CITY_JUNCTIONS=Object.values(CITY_NODES).map(([x,z])=>({x,z}));
function junctionField(x,z,local,junction){
 const byEdge=new Map();
 for(const s of local){
  const t=Math.max(0,Math.min(1,((x-s.a[0])*s.dx+(z-s.a[1])*s.dz)/(s.len*s.len)));
  const d=Math.hypot(x-s.a[0]-s.dx*t,z-s.a[1]-s.dz*t)-s.e.w;
  if(d<(byEdge.get(s.e.id)??Infinity))byEdge.set(s.e.id,d)
 }
 const values=[...byEdge.values()].sort((a,b)=>a-b);
 if(!values.length)return 100;
 const radius=Math.hypot(x-junction.x,z-junction.z),k=10*Math.max(0,Math.min(1,(35-radius)/10));
 let d=values[0];if(k>0)for(let i=1;i<values.length;i++){const h=Math.max(k-Math.abs(d-values[i]),0)/k;d=Math.min(d,values[i])-h*h*k*.25}
 return d
}
function cityJunctionField(x,z,j){return junctionField(x,z,CITY_CELLS.get(Math.floor(x/CITY_CELL)+','+Math.floor(z/CITY_CELL))||[],j)}
function cityRoad(x,z){
 const local=CITY_CELLS.get(Math.floor(x/CITY_CELL)+','+Math.floor(z/CITY_CELL))||[];
 if(local.some(s=>segmentProjection(x,z,s).dist<=s.e.w))return true;
 const j=CITY_JUNCTIONS.find(p=>Math.hypot(x-p.x,z-p.z)<35);
 return !!j&&junctionField(x,z,local,j)<=0
}
function streetProjection(x,z){
 let best=null;
 for(const e of CITY_EDGES)for(const s of e.segments){const p=segmentProjection(x,z,{...s,e});if(!best||p.dist<best.dist)best=p}
 return best
}
function cityDistrict(x,z){return CITY_DISTRICTS.reduce((a,b)=>Math.hypot(x-a.x,z-a.z)<=Math.hypot(x-b.x,z-b.z)?a:b).name}
function nodeRoute(a,b){
 const dist=Object.fromEntries(Object.keys(CITY_NODES).map(k=>[k,Infinity])),prev={},todo=new Set(Object.keys(CITY_NODES));dist[a]=0;
 while(todo.size){let n=null;for(const k of todo)if(n===null||dist[k]<dist[n])n=k;if(!Number.isFinite(dist[n]))break;todo.delete(n);if(n===b)break;
 for(const q of CITY_ADJ[n])if(dist[n]+q.e.length<dist[q.to]){dist[q.to]=dist[n]+q.e.length;prev[q.to]=[n,q]}}
 if(!Number.isFinite(dist[b]))return null;const edges=[];for(let k=b;k!==a;){const [n,q]=prev[k];edges.unshift(q);k=n}return{distance:dist[b],edges}
}
function edgeSlice(e,a,b){
 const first=cityPose(e,a,0,false),last=cityPose(e,b,0,false),lo=Math.min(a,b),hi=Math.max(a,b),middle=e.points.filter((p,i)=>e.cum[i]>lo+.001&&e.cum[i]<hi-.001);
 if(a>b)middle.reverse();return[[first.x,first.z],...middle,[last.x,last.z]]
}
function hubGPS(x,z,dest){
 if(!dest)return{points:[],distance:0};
 const s=streetProjection(x,z),t=streetProjection(dest.x,dest.z);let best=null;
 function consider(points,cost){if(!best||cost<best.distance)best={points:points.map(p=>({x:p[0],z:p[1]})),distance:cost}}
 if(s.e===t.e)consider([[x,z],...edgeSlice(s.e,s.d,t.d),[dest.x,dest.z]],s.dist+Math.abs(t.d-s.d)+t.dist);
 for(const a of [[s.e.a,0],[s.e.b,s.e.length]])for(const b of [[t.e.a,0],[t.e.b,t.e.length]]){
  const r=nodeRoute(a[0],b[0]);if(!r)continue;
  const points=[[x,z],...edgeSlice(s.e,s.d,a[1])];
  for(const q of r.edges)points.push(...(q.rev?[...q.e.points].reverse():q.e.points));
  points.push(...edgeSlice(t.e,b[1],t.d),[dest.x,dest.z]);consider(points,s.dist+Math.abs(s.d-a[1])+r.distance+Math.abs(t.d-b[1])+t.dist)
 }
 return best
}
// Replace hard edge-to-edge transitions with tangent quadratic curves.
// Preserve the original sampled road away from the junction. Choose the
// largest bend that stays on the drivable asphalt for both traffic lanes.
function smoothGraphPath(parts,closed){
 const n=parts.length,paths=parts.map(p=>cityPath(p)),turns=[];
 const sample=(path,d)=>{const p=cityPose(path,d,0,false);return[p.x,p.z]};
 for(let i=0;i<n;i++){
  if(i===n-1&&!closed){turns.push(null);continue}
  const a=paths[i],b=paths[(i+1)%n],joint=a.points.at(-1);
  let chosen=null;
  for(const radius of [28,24,20,16,12,8,4]){
   const d=Math.min(radius,a.length*.22,b.length*.22),p=sample(a,a.length-d),q=sample(b,d),curve=[];
   for(let k=0;k<=24;k++){const t=k/24,u=1-t;curve.push([u*u*p[0]+2*u*t*joint[0]+t*t*q[0],u*u*p[1]+2*u*t*joint[1]+t*t*q[1]])}
   const test=cityPath(curve);let ok=true;
   for(let k=0;k<=test.length;k+=.75)for(const lane of [-3.2,0,3.2]){const v=cityPose(test,k,lane,false);if(!cityRoad(v.x,v.z))ok=false}
   if(ok){chosen={d,curve};break}
  }
  if(!chosen)throw Error('No drivable rounded turn');
  turns.push(chosen)
 }
 const out=[];
 function append(points){for(const p of points)if(!out.length||Math.hypot(p[0]-out.at(-1)[0],p[1]-out.at(-1)[1])>.00001)out.push(p)}
 for(let i=0;i<n;i++){
  const prev=i===0?(closed?turns[n-1]:null):turns[i-1],next=turns[i],p=paths[i];
  append(edgeSlice(p,prev?.d||0,p.length-(next?.d||0)));
  if(next)append(next.curve)
 }
 if(closed&&Math.hypot(out[0][0]-out.at(-1)[0],out[0][1]-out.at(-1)[1])>.00001)out.push(out[0].slice());
 return cityPath(out)
}
function graphPath(nodes,closed=false){
 closed=closed||nodes[0]===nodes.at(-1);
 const list=nodes.slice();if(closed&&list[0]!==list.at(-1))list.push(list[0]);
 const parts=[];for(let i=1;i<list.length;i++){const q=edgeBetween(list[i-1],list[i]);parts.push(q.rev?[...q.e.points].reverse():q.e.points)}
 return smoothGraphPath(parts,closed)
}
// Start and finish on actual road segments, not junctions. Closed paths
// are rotated onto a straight-ish section with matching start/end tangent.
function lineStraightness(path,d){
 const a=cityPose(path,d-12,0,false),b=cityPose(path,d+12,0,false);
 return Math.abs(Math.atan2(Math.sin(a.heading-b.heading),Math.cos(a.heading-b.heading)))
}
function selectLineDistance(path,lo,hi){
 let best=lo,score=Infinity;
 for(let d=lo;d<=hi;d+=2){const p=cityPose(path,d,0,false);if(CITY_JUNCTIONS.some(j=>Math.hypot(p.x-j.x,p.z-j.z)<29))continue;
  const s=lineStraightness(path,d)+Math.abs(d-(lo+hi)/2)*.0005;if(s<score){score=s;best=d}}
 return best
}
function cityEventPath(nodes){
 const closed=nodes[0]===nodes.at(-1),raw=graphPath(nodes,closed);
 const a=selectLineDistance(raw,36,Math.min(90,raw.length/5));
 if(closed){
  const points=[...edgeSlice(raw,a,raw.length),...edgeSlice(raw,0,a).slice(1)];
  return cityPath(points)
 }
 const b=selectLineDistance(raw,Math.max(raw.length-90,raw.length*.8),raw.length-36);
 return cityPath(edgeSlice(raw,a,b))
}
function routeChecks(path,spacing,laps=1){
 const perLap=Math.ceil(path.length/laps/spacing),count=perLap*laps,points=[];
 for(let i=0;i<=count;i++){const p=cityPose(path,path.length*i/count,0,false);points.push([p.x,p.z])}
 return points
}
// Race checkpoints at regular intervals along each actual curved road.
function makeCityRoute(id,name,nodes,prize){
 const path=cityEventPath(nodes),points=routeChecks(path,42);
 return{id,name,nodes,path,points,target:Math.ceil((path.length/20+10)/5)*5,prize}
}
const CITY_ROUTES=[
 makeCityRoute('downtown','Downtown Sprint',['D1','D2','D4','D6','D5','D3','D4','F'],550),
 makeCityRoute('highway','Highway Run',['N','NE','E','SE','S'],1000),
 makeCityRoute('industrial','Industrial Dash',['I2','I1','P','W2','D5','I1','S'],650),
 makeCityRoute('hills','Hillside Run',['H2','H','W','NW','H2','D1'],700),
 makeCityRoute('waterfront','Waterfront Sprint',['F2','F','E','SE','I2'],750),
 makeCityRoute('parkland','Parkland Circuit',['P','SW','W','W1','W2','P'],700)
];
// Competitive routes share the road graph and sequential checkpoint rules.
const CITY_RACE_CONFIG={easy:{speed:24,accel:7,mult:1},medium:{speed:31,accel:9,mult:1.5},hard:{speed:39,accel:11,mult:2}};
function makeCompetitiveRoute(base){
 const laps=base.id==='parkland'?2:1,points=base.path.points.slice();
 if(laps===2)points.push(...base.path.points.slice(1));
 const path=cityPath(points),checks=routeChecks(path,42,laps);
 return{...base,id:base.id,path,points:checks,laps,competitive:true}
}
const CITY_COMPETITIVE=CITY_ROUTES.map(makeCompetitiveRoute);
// Distinct, continuous city routes for the 15 Blacklist rivals.
const BOSS_COURSES=[
 ['West End Run',['W1','D3','D5','W2','SW']],
 ['Downtown Duel',['D3','D4','D6','I2','SE']],
 ['Industrial Charge',['I1','I2','SE','S','SW']],
 ['Waterfront Chase',['F','F2','D6','D5','I1']],
 ['Hill Country',['H','W1','W2','P','SW','W']],
 ['Northbound',['D2','NE','N','NW','H2','H']],
 ['Parkland Ring',['W2','P','I1','D5','W2']],
 ['East Market Rush',['D6','F2','F','E','NE','D2']],
 ['South Circuit',['S','I1','I2','SE','S']],
 ['City Crossfire',['W','H','H2','D1','D2','F','E']],
 ['Coastal Circuit',['E','SE','F2','F','E']],
 ['Hillside Circuit',['NW','H2','H','W','NW']],
 ['Midtown Ring',['D1','D3','D5','D6','D4','D2','D1']],
 ['Highway Attack',['NE','E','SE','S','SW','W','NW']],
 ['Rockridge Grand Loop',['N','NW','W','SW','S','SE','E','NE','N']]
];
const CITY_BOSSES=BOSS_COURSES.map(([title,nodes],i)=>{
 const boss=LADDER[i],base=makeCityRoute('boss:'+i,'#'+boss.rank+' '+boss.name,nodes,boss.prize);
 const closed=nodes[0]===nodes.at(-1),laps=closed?2:1,points=base.path.points.slice();
 if(laps===2)points.push(...base.path.points.slice(1));
 const path=cityPath(points);
 return {...base,title,path,points:routeChecks(path,42,laps),laps,competitive:true,boss,bossIndex:i}
});
function bossRouteAllowed(route,career,stats){return !route?.boss||(route.bossIndex===career.cleared&&careerReady(route.boss,stats))}

function eventRoute(token){if(typeof token==='string'&&token.startsWith('boss:'))return CITY_BOSSES.find(r=>r.id===token)||null;const race=typeof token==='string'&&token.startsWith('race:');return (race?CITY_COMPETITIVE:CITY_ROUTES).find(r=>r.id===(race?token.slice(5):token))||null}
function eventToken(route){return route?(route.boss?route.id:(route.competitive?'race:':'')+route.id):null}
function cityRacePay(route,place,difficulty){return Math.round(route.prize*CITY_RACE_CONFIG[difficulty].mult*[1,.55,.25,.1][Math.max(0,Math.min(3,place-1))])}
function cityRaceOrder(entries){return [...entries].sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish-b.finish||a.id-b.id:a.finish!==null?-1:b.finish!==null?1:b.distance-a.distance||b.id-a.id)}
// Constrain progress to the current checkpoint interval, so crossing another
// part of a loop cannot advance race position or award a shortcut.
function cityPlayerProgress(route,index,x,z){
 const lo=(index-1)*route.path.length/(route.points.length-1),hi=index*route.path.length/(route.points.length-1);
 let best=Infinity,progress=lo;
 for(const s of route.path.segments){
  if(s.start+s.len<lo)continue;if(s.start>hi)break;
  const t=Math.max(Math.max(0,(lo-s.start)/s.len),Math.min(Math.min(1,(hi-s.start)/s.len),((x-s.a[0])*s.dx+(z-s.a[1])*s.dz)/(s.len*s.len)));
  const d=Math.hypot(x-s.a[0]-s.dx*t,z-s.a[1]-s.dz*t);if(d<best){best=d;progress=s.start+t*s.len}
 }
 return progress
}
function cityBotPace(path,d,cap){
 let target=cap;const now=cityPose(path,d,0,false);
 for(const ahead of [8,18,30,50,70]){
  const q=cityPose(path,d+ahead,0,false),delta=Math.abs(Math.atan2(Math.sin(q.heading-now.heading),Math.cos(q.heading-now.heading)));
  if(delta>.16)target=Math.min(target,Math.sqrt(Math.max(8,7.5*7.5+2*7.5*Math.max(0,ahead-7)))*(delta>.85?1:1.25))
 }
 return target
}

// Ordinary races and time trials use the same clean start/finish presentation.
function isClosedCityRoute(r){const a=r.points[0],b=r.points.at(-1);return Math.hypot(a[0]-b[0],a[1]-b[1])<.01}
function citySplitNumber(route,index){const n=route.points.length-1;for(let k=1;k<=3;k++)if(index===Math.round(n*k/4))return k;return 0}

function cityLine(path,d){
 const p=cityPose(path,d,0,false);return{x:p.x,z:p.z,heading:p.heading,half:streetProjection(p.x,p.z).e.w}
}
function crossedCityLine(line,ax,az,bx,bz){
 const fx=Math.sin(line.heading),fz=Math.cos(line.heading),a=(ax-line.x)*fx+(az-line.z)*fz,b=(bx-line.x)*fx+(bz-line.z)*fz;
 if(a>=0||b<0||b===a)return false;
 const t=-a/(b-a),px=ax+(bx-ax)*t,pz=az+(bz-az)*t;
 return Math.abs((px-line.x)*fz-(pz-line.z)*fx)<=line.half+.25
}

function cityCheckpoint(route,index,x,z){const p=route.points[index];return !!p&&Math.hypot(x-p[0],z-p[1])<=15}
function cityReward(route,seconds,already){return already||seconds>route.target?0:route.prize}
function cityRouteStart(route){return cityPose(route.path,0,0,false)}
const CITY_SAFE=[{x:CITY_NODES.W1[0],z:CITY_NODES.W1[1],name:'West Garage'},{x:CITY_NODES.I1[0],z:CITY_NODES.I1[1],name:'East Garage'}];
const HUB_DEFAULT={...CITY_SAFE[0],heading:Math.PI/2};
const HUB_POINTS=[...CITY_SAFE.map((p,i)=>({...p,id:i?'east':'west',kind:'garage'})),...CITY_ROUTES.map(r=>({id:r.id,kind:'event',name:r.name,x:r.points[0][0],z:r.points[0][1]})),...CITY_BOSSES.map(r=>({id:r.id,kind:'boss',bossIndex:r.bossIndex,name:r.name,x:r.points[0][0],z:r.points[0][1]}))];
const hubPoint=id=>HUB_POINTS.find(p=>p.id===id);
function validHubPose(p){return !!p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Number.isFinite(p.heading)&&cityRoad(p.x,p.z)}
function normalizeHub(raw){return{layout:CITY_LAYOUT,pose:raw?.layout===CITY_LAYOUT&&validHubPose(raw.pose)?{x:raw.pose.x,z:raw.pose.z,heading:raw.pose.heading}:{...HUB_DEFAULT},destination:hubPoint(raw?.destination)?raw.destination:null}}
function nearestHubPoint(x,z){return HUB_POINTS.reduce((best,p)=>!best||Math.hypot(x-p.x,z-p.z)<Math.hypot(x-best.x,z-best.z)?p:best,null)}

// City police follow the same road graph as navigation and race traffic.
const CITY_POLICE_SPEEDS=[27,32,37,43,49],CITY_PATROL_LIMIT=20,CITY_DETECT=48;
function cityPoliceRoute(from,target){
 const t=streetProjection(target.x,target.z),r=hubGPS(from.x,from.z,t),points=[];
 for(const p of r.points){if(!points.length||Math.hypot(p.x-points.at(-1)[0],p.z-points.at(-1)[1])>.001)points.push([p.x,p.z])}
 return points.length>1?cityPath(points):null
}
function cityPoliceSpawn(px,pz,h,id){
 const candidates=[];
 for(const e of CITY_EDGES)for(let d=16;d<e.length-15;d+=18){
  const p=cityPose(e,d,0,false),dx=p.x-px,dz=p.z-pz,dist=Math.hypot(dx,dz);
  if(dist<58||dist>145)continue;
  const forward=dx*Math.sin(h)+dz*Math.cos(h);
  candidates.push({p,score:Math.abs(dist-(85+id*7))+Math.max(0,forward)*.8})
 }
 candidates.sort((a,b)=>a.score-b.score);
 return candidates[Math.min(id*2,Math.max(0,candidates.length-1))]?.p||null
}
function cityRoadblockPose(px,pz,h){
 const p=streetProjection(px,pz),e=p.e,dir=Math.cos(h-p.heading)>=0?1:-1;
 // Place only on the current road ahead, leaving the other lane open.
 const d=p.d+dir*90;
 if(d<12||d>e.length-12)return null;
 const q=cityPose(e,d,dir*e.w*.45,false);if(dir<0)q.heading+=Math.PI;
 return cityRoad(q.x,q.z)?q:null
}
function cityPoliceDetection(seconds,dt,distance,speed,grace){
 return grace>0?0:distance<CITY_DETECT&&Math.abs(speed)>CITY_PATROL_LIMIT?seconds+dt:Math.max(0,seconds-dt*2)
}

function nextDriveSpeed(v,dt,braking,gas,max,accel,grip,off,limit){
 if(braking){v=v>0?Math.max(0,v-dt*24*grip):Math.max(-11,v-dt*5.5)}
 else if(gas){v=v<0?Math.min(0,v+dt*18*grip):v+accel*dt}
 else v*=Math.exp(-dt*.26);
 if(off)v*=Math.exp(-dt*1.5);
 if(v>max)v=Math.max(max,v-dt*8);
 return Math.max(-11,Math.min(limit,v))
}
function steeringDirection(v){return v<0?-1:1}
function headingUpAngle(heading){return heading+Math.PI}


function init(T){
const scene=new T.Scene();scene.background=new T.Color(0xb6c6cb);scene.fog=new T.Fog(0xb6c6cb,130,420);
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(innerWidth,innerHeight,false);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;$('world').appendChild(renderer.domElement);
const camera=new T.PerspectiveCamera(65,innerWidth/innerHeight,.2,650);
scene.add(new T.HemisphereLight(0xe0edff,0x867652,2.05));const sun=new T.DirectionalLight(0xffe2b1,2.25);sun.position.set(-90,130,45);scene.add(sun);
const mat=(c,rough=.85)=>new T.MeshStandardMaterial({color:c,roughness:rough});
const grass=mat(0x777b61), asphalt=mat(0x3b4147), shoulder=mat(0x9a9487), white=mat(0xf2f0df), yellow=mat(0xddb55c), concrete=mat(0xa6aaa5), dark=mat(0x232c32);
function box(w,h,d,m,x=0,y=0,z=0,parent=scene){const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);parent.add(o);return o}
const ground=new T.Mesh(new T.PlaneGeometry(1600,1600),grass);ground.rotation.x=-Math.PI/2;ground.position.y=-.045;scene.add(ground);
const pts=[[-90,-100],[20,-135],[112,-96],[155,-20],[106,36],[130,105],[35,150],[-64,125],[-135,55],[-153,-23],[-115,-65]];
const curve=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],0,p[1])),true,'centripetal');
const N=480,W=7.5;const samples=[];for(let i=0;i<N;i++){const p=curve.getPointAt(i/N),t=curve.getTangentAt(i/N).normalize();samples.push({x:p.x,z:p.z,tx:t.x,tz:t.z,nx:t.z,nz:-t.x})}
function ribbon(l,r,y,m){const pos=[],idx=[];for(let i=0;i<=N;i++){const p=samples[i%N];pos.push(p.x+p.nx*l,y,p.z+p.nz*l,p.x+p.nx*r,y,p.z+p.nz*r);if(i<N){const k=i*2;idx.push(k,k+2,k+1,k+1,k+2,k+3)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();const mesh=new T.Mesh(g,m);mesh.material.side=T.DoubleSide;scene.add(mesh)}
ribbon(-W-1.7,W+1.7,.004,shoulder);ribbon(-W,W,.016,asphalt);ribbon(-W+.4,-W+.53,.024,white);ribbon(W-.53,W-.4,.024,white);
const roadLength=curve.getLength();
function stripe(i,offset,w,d,m){const p=samples[i%N];const o=box(w,.014,d,m,p.x+p.nx*offset,.03,p.z+p.nz*offset);o.rotation.y=Math.atan2(p.tx,p.tz)}
for(let i=0;i<N;i+=5)stripe(i,0,.15,3.8,yellow);
for(let i=0;i<12;i++)for(let j=0;j<2;j++)if((i+j)%2===0)stripe(j,-6.6+i*1.2,1.18,roadLength/N*.96,white);
function nearest(x,z){let best=Infinity,index=0;for(let i=0;i<N;i++){let p=samples[i],dx=x-p.x,dz=z-p.z,d=dx*dx+dz*dz;if(d<best){best=d;index=i}}const p=samples[index];return{index,offset:(x-p.x)*p.nx+(z-p.z)*p.nz,distance:Math.sqrt(best),p}}
let seed=9231;function rnd(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
const buildingMats=[mat(0x828a8a),mat(0x9e9b8e),mat(0xa5a9a4),mat(0x86776a),mat(0x647479)];const windowMat=mat(0x4b626c,.5),roofMat=mat(0x515c5c),doorMat=mat(0x46505a);
for(let i=0;i<135;i++){const x=(rnd()-.5)*465,z=(rnd()-.5)*465,w=9+rnd()*13,d=8+rnd()*18,h=5+rnd()*19;const dist=nearest(x,z).distance;if(dist<32+Math.hypot(w+.4,d+.4)/2)continue;const b=buildingMats[Math.floor(rnd()*buildingMats.length)];box(w,h,d,b,x,h/2,z);box(w+.4,.35,d+.4,roofMat,x,h+.175,z);for(let floor=1;floor<h-1;floor+=3.6){for(let xx=-w/2+2;xx<w/2-1;xx+=3.7){box(1.7,1.2,.06,windowMat,x+xx,floor+1,z+d/2+.04)}}box(Math.min(w*.4,4),2.8,.08,doorMat,x,1.4,z-d/2-.04)}
const trunk=mat(0x66503b),leaves=[mat(0x506347),mat(0x617348),mat(0x435e49)];const treeGeo=new T.IcosahedronGeometry(2.6,0);for(let i=0;i<150;i++){const x=(rnd()-.5)*560,z=(rnd()-.5)*560;if(nearest(x,z).distance<32||Math.abs(x)<190&&Math.abs(z)<175)continue;box(.45,3,.45,trunk,x,1.5,z);const t=new T.Mesh(treeGeo,leaves[i%3]);t.position.set(x,4,z);t.scale.set(1,1.25+rnd()*.5,1);scene.add(t)}
const poleMat=mat(0x626c70),lampMat=new T.MeshBasicMaterial({color:0xf5e7bd});
for(let i=12;i<N;i+=20){const p=samples[i];for(const side of [-1,1]){const x=p.x+p.nx*29*side,z=p.z+p.nz*29*side;box(.16,6,.16,poleMat,x,3,z);const arm=box(.12,.14,2.5,poleMat,x-p.nx*side*1.1,6,z-p.nz*side*1.1);arm.rotation.y=Math.atan2(p.nx,p.nz);box(.55,.17,.5,lampMat,x-p.nx*side*2.1,5.9,z-p.nz*side*2.1)}}
// Batch static scenery into instanced meshes to keep mobile draw calls low.
const groups=new Map();for(const o of [...scene.children]){if(!o.isMesh||o.geometry.type!=='BoxGeometry')continue;const p=o.geometry.parameters;o.updateMatrix();const m=o.matrix.clone().scale(new T.Vector3(p.width,p.height,p.depth));if(!groups.has(o.material))groups.set(o.material,[]);groups.get(o.material).push(m);scene.remove(o);o.geometry.dispose()}
const unit=new T.BoxGeometry(1,1,1);for(const [m,matrices] of groups){const batch=new T.InstancedMesh(unit,m,matrices.length);matrices.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();scene.add(batch)}
// Preserve the circuit scenery exactly. City assets have their own visibility group.
const circuitMeshes=scene.children.filter(o=>o.isMesh&&o!==ground);
const cityGroup=new T.Group();scene.add(cityGroup);cityGroup.visible=false;
const cityConcrete=mat(0x858b8d),cityBuilding=[mat(0x77838c),mat(0xaaa49b),mat(0x727e78),mat(0x9c8577)],cityGlass=mat(0x425867);
const cityObstacles=[];
function cityBox(w,h,d,m,x,y,z){return box(w,h,d,m,x,y,z,cityGroup)}
// Crisp, batched road geometry. All asphalt pieces share one height,
// opaque material and identical normals; overlaps have identical shading.
// Separate elevation layers prevent shoulder/asphalt/marking depth fighting.
function citySurfaceBuilder(y){
 const pos=[],idx=[];
 function vertex(x,z){const i=pos.length/3;pos.push(x,y,z);return i}
 function tri(a,b,c){
  const ax=pos[3*a],az=pos[3*a+2],bx=pos[3*b],bz=pos[3*b+2],cx=pos[3*c],cz=pos[3*c+2];
  const cross=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
  if(Math.abs(cross)<1e-9)return;
  if(cross>0)idx.push(a,c,b);else idx.push(a,b,c)
 }
 function quad(ax,az,bx,bz,cx,cz,dx,dz){
  const a=vertex(ax,az),b=vertex(bx,bz),c=vertex(cx,cz),d=vertex(dx,dz);tri(a,b,c);tri(a,c,d)
 }
 function strip(a,b,r){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<1e-8)return;
  const nx=dz/len*r,nz=-dx/len*r;
  quad(a[0]+nx,a[1]+nz,b[0]+nx,b[1]+nz,b[0]-nx,b[1]-nz,a[0]-nx,a[1]-nz)
 }
 function disc(x,z,r){
  const center=vertex(x,z),ring=[];
  for(let i=0;i<24;i++){const a=i*Math.PI/12;ring.push(vertex(x+Math.cos(a)*r,z+Math.sin(a)*r))}
  for(let i=0;i<24;i++)tri(center,ring[i],ring[(i+1)%24])
 }
 function road(e,r){for(let i=1;i<e.points.length;i++)strip(e.points[i-1],e.points[i],r);for(const p of e.points)disc(p[0],p[1],r)}
 return{pos,idx,quad,strip,disc,road,vertex,tri}
}
function roundedJunctionPatch(surface,j,offset){
 const r=36,step=1.5,n=Math.ceil(r*2/step),grid=[];
 for(let z=0;z<=n;z++){const row=[];for(let x=0;x<=n;x++){
  const px=j.x-r+x*step,pz=j.z-r+z*step;
  row.push([px,pz,cityJunctionField(px,pz,j)-offset])
 }grid.push(row)}
 function clip(a,b,c){
  const p=[a,b,c],out=[];
  for(let k=0;k<3;k++){const u=p[k],v=p[(k+1)%3];
   if(u[2]<=0)out.push(u);
   if((u[2]<=0)!==(v[2]<=0)){const t=u[2]/(u[2]-v[2]);out.push([u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t,0])}
  }
  if(out.length>=3){const ids=out.map(p=>surface.vertex(p[0],p[1]));for(let k=1;k<ids.length-1;k++)surface.tri(ids[0],ids[k],ids[k+1])}
 }
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  const a=grid[z][x],b=grid[z][x+1],c=grid[z+1][x+1],d=grid[z+1][x];clip(a,b,c);clip(a,c,d)
 }
}

function buildCitySurfaces(edges,pose){
 const shoulder=citySurfaceBuilder(.015),asphalt=citySurfaceBuilder(.045),marks=citySurfaceBuilder(.075);
 for(const e of edges){
  shoulder.road(e,e.w+1.5);asphalt.road(e,e.w);
  // Flat, solid yellow dashes follow the actual centerline.
  for(let d=18;d<e.length-22;d+=13){
   const end=Math.min(d+5,e.length-18),count=Math.max(1,Math.ceil((end-d)/1.5));
   for(let j=0;j<count;j++){
    const a=pose(e,d+(end-d)*j/count,0,false),b=pose(e,d+(end-d)*(j+1)/count,0,false);
    marks.strip([a.x,a.z],[b.x,b.z],.24)
   }
   for(let j=1;j<count;j++){const p=pose(e,d+(end-d)*j/count,0,false);marks.disc(p.x,p.z,.24)}
  }
 }
 for(const j of CITY_JUNCTIONS){roundedJunctionPatch(shoulder,j,1.5);roundedJunctionPatch(asphalt,j,0)}
 return{shoulder,asphalt,marks}
}
// Ground remains continuous; only the water and shoreline need a base plane.
const cityWater=new T.Mesh(new T.PlaneGeometry(CITY_LIMIT-485,CITY_SIZE),mat(0x456b7e,1));cityWater.rotation.x=-Math.PI/2;cityWater.position.set((485+CITY_LIMIT)/2,-.025,0);cityGroup.add(cityWater);
const cityShore=new T.Mesh(new T.PlaneGeometry(7,CITY_SIZE),mat(0x9b9986));cityShore.rotation.x=-Math.PI/2;cityShore.position.set(481.5,-.02,0);cityGroup.add(cityShore);
function addCitySurface(data,material){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(data.pos,3));
 const normals=new Float32Array(data.pos.length);for(let i=1;i<normals.length;i+=3)normals[i]=1;
 g.setAttribute('normal',new T.BufferAttribute(normals,3));g.setIndex(data.idx);g.computeBoundingSphere();
 const mesh=new T.Mesh(g,material);cityGroup.add(mesh)
}
const citySurfaces=buildCitySurfaces(CITY_EDGES,cityPose);
addCitySurface(citySurfaces.shoulder,shoulder);
addCitySurface(citySurfaces.asphalt,asphalt);
addCitySurface(citySurfaces.marks,mat(0xddbb70,1));
// Buildings and roadside vegetation are generated only where they clear roads.
let citySeed=8237;function crnd(){citySeed=(Math.imul(citySeed,1664525)+1013904223)>>>0;return citySeed/4294967296}
function clearBuilding(x,z,w,d){
 const radius=Math.hypot(w,d)/2;
 if(Math.abs(x)+radius>475||Math.abs(z)+radius>510)return false;
 if(streetProjection(x,z).dist<radius+19)return false;
 return !cityObstacles.some(b=>Math.abs(x-b.x)<w/2+b.w+4&&Math.abs(z-b.z)<d/2+b.d+4)
}
for(let i=0;i<360;i++){
 const x=(crnd()-.5)*900,z=(crnd()-.5)*880,area=cityDistrict(x,z),green=area==='Hillside'||area==='Parkland';
 if(green)continue;
 const industrial=area==='Industrial South',downtown=area==='Downtown';
 const w=industrial?30+crnd()*28:12+crnd()*17,d=industrial?24+crnd()*25:12+crnd()*18,h=downtown?18+crnd()*32:industrial?7+crnd()*8:7+crnd()*13;
 if(!clearBuilding(x,z,w,d)||streetProjection(x,z).dist>95)continue;
 cityBox(w,h,d,cityBuilding[i%4],x,h/2+.05,z);cityBox(w+.6,.35,d+.6,roofMat,x,h+.225,z);
 for(let k=0;k<(downtown?4:2);k++)cityBox(w*.72,1,.1,cityGlass,x,2+k*Math.min(5,h/4),z+d/2+.06);
 cityBox(Math.min(w*.35,5),3,.1,doorMat,x,1.55,z-d/2-.07);
 cityObstacles.push({x,z,w:w/2+1.4,d:d/2+1.4})
}
for(let i=0;i<220;i++){
 const x=(crnd()-.5)*920,z=(crnd()-.5)*900,area=cityDistrict(x,z);
 if(area!=='Parkland'&&area!=='Hillside'&&crnd()>.22)continue;
 if(!clearBuilding(x,z,4,4))continue;
 cityBox(.55,3,.55,trunk,x,1.55,z);const t=new T.Mesh(treeGeo,leaves[i%3]);t.position.set(x,4.2,z);t.scale.set(1,1.2+crnd()*.7,1);cityGroup.add(t);
 cityObstacles.push({x,z,w:1.2,d:1.2})
}
// Waterfront barrier: keep vehicles on land.
cityObstacles.push({x:518,z:0,w:33,d:550});
const safeMat=new T.MeshBasicMaterial({color:0x61d9ac}),gateMat=new T.MeshBasicMaterial({color:0xf6b34e});
for(const s of CITY_SAFE){const marker=new T.Mesh(new T.RingGeometry(4.2,4.8,24),safeMat);marker.rotation.x=-Math.PI/2;marker.position.set(s.x,.09,s.z);cityGroup.add(marker)}
// Batch static city boxes by material for mobile frame rate.
const cityBatches=new Map();
for(const o of [...cityGroup.children]){if(!o.isMesh||o.geometry.type!=='BoxGeometry')continue;const p=o.geometry.parameters;o.updateMatrix();const m=o.matrix.clone().scale(new T.Vector3(p.width,p.height,p.depth));if(!cityBatches.has(o.material))cityBatches.set(o.material,[]);cityBatches.get(o.material).push(m);cityGroup.remove(o);o.geometry.dispose()}
for(const [m,matrices] of cityBatches){const batch=new T.InstancedMesh(unit,m,matrices.length);matrices.forEach((a,i)=>batch.setMatrixAt(i,a));batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();cityGroup.add(batch)}
const hubMarkers=[],bossGateMat=new T.MeshBasicMaterial({color:0xb48aef});
for(const p of HUB_POINTS){
 const m=p.kind==='garage'?safeMat:p.kind==='boss'?bossGateMat:gateMat,group=new T.Group();group.position.set(p.x,0,p.z);cityGroup.add(group);
 const ring=new T.Mesh(new T.RingGeometry(5.5,6.2,28),m);ring.rotation.x=-Math.PI/2;ring.position.y=.12;group.add(ring);
 const arrow=new T.Mesh(new T.ConeGeometry(1.1,2.5,8),m);arrow.rotation.z=Math.PI;arrow.position.y=4.7;group.add(arrow);hubMarkers.push(group);group.visible=p.kind!=='boss'
}
// Start/finish markings are flat geometry above asphalt and center dashes.
// A circuit uses one common start/finish line.
const lineWhite=new T.MeshBasicMaterial({color:0xe8eced}),lineBlack=new T.MeshBasicMaterial({color:0x25292e});
function raceLineMesh(){
 const g=new T.Group();cityGroup.add(g);g.visible=false;
 for(let row=0;row<2;row++)for(let i=0;i<20;i++){
  const tile=new T.Mesh(new T.PlaneGeometry(1, .65),(i+row)%2?lineWhite:lineBlack);
  tile.rotation.x=-Math.PI/2;tile.position.set(i-9.5,.102,(row-.5)*.65);g.add(tile)
 }
 return g
}
const cityStartLine=raceLineMesh(),cityFinishLine=raceLineMesh();
function positionRaceLine(g,line){
 g.position.set(line.x,0,line.z);g.rotation.y=line.heading;g.scale.x=line.half/10;g.visible=true
}
function hideRaceLines(){cityStartLine.visible=false;cityFinishLine.visible=false}
function showRaceLines(route){
 hideRaceLines();if(!route)return;
 const start=cityLine(route.path,0),finish=cityLine(route.path,route.path.length);
 if(isClosedCityRoute(route)){positionRaceLine(cityFinishLine,finish)}
 else{positionRaceLine(cityStartLine,start);positionRaceLine(cityFinishLine,finish)}
}

// Route validation is invisible in both event types.
const checkpointMarker={visible:false};
const car=new T.Group();scene.add(car);const paint=mat(0xc2cbd1,.27),blue=mat(0x204d79,.38),glass=mat(0x263d4a,.24),rubber=mat(0x171b20),metal=mat(0x969fa3,.32),red=new T.MeshBasicMaterial({color:0xff3025}),head=new T.MeshBasicMaterial({color:0xfff5d8});
box(1.94,.42,4.3,paint,0,.57,0,car);box(1.86,.2,4.1,paint,0,.83,0,car);box(1.95,.22,.43,dark,0,.47,-1.99,car);box(1.95,.22,.38,dark,0,.47,2.02,car);
function wedge(m){const v=[-.82,.89,-1.27,.82,.89,-1.27,-.82,.89,1.04,.82,.89,1.04,-.66,1.43,-.72,.66,1.43,-.72,-.66,1.43,.35,.66,1.43,.35];const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex([0,4,5,0,5,1,2,3,7,2,7,6,0,2,6,0,6,4,1,5,7,1,7,3,4,6,7,4,7,5]);g.computeVertexNormals();const o=new T.Mesh(g,m);m.side=T.DoubleSide;car.add(o)}wedge(glass);box(1.36,.07,1.1,paint,0,1.45,-.185,car);
for(const x of [-.36,.36]){box(.17,.012,1.2,blue,x,.938,1.52,car);box(.17,.012,.76,blue,x,.938,-1.76,car);box(.17,.012,1.05,blue,x,1.491,-.185,car)}
for(const x of [-.72,.72]){box(.41,.14,.05,red,x,.79,-2.17,car);box(.42,.13,.05,head,x,.79,2.17,car);box(.1,.28,.13,dark,x,1.02,-1.8,car)}box(1.87,.10,.39,blue,0,1.24,-1.83,car);box(.45,.16,.03,white,0,.68,-2.176,car);
const frontWheels=[],wheels=[];for(const x of [-.96,.96])for(const z of [-1.36,1.37]){const holder=new T.Group();holder.position.set(x,.35,z);car.add(holder);if(z>0)frontWheels.push(holder);const spin=new T.Group();holder.add(spin);const tire=new T.Mesh(new T.CylinderGeometry(.36,.36,.25,16),rubber);tire.rotation.z=Math.PI/2;spin.add(tire);const rim=new T.Mesh(new T.CylinderGeometry(.22,.22,.263,10),metal);rim.rotation.z=Math.PI/2;spin.add(rim);wheels.push(spin)}
// Elevated oval contact shadow prevents depth fighting with the road and curbs.
const shadow=new T.Mesh(new T.CircleGeometry(1,32),new T.MeshBasicMaterial({color:0x111111,transparent:true,opacity:.22,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.15;shadow.scale.set(1.4,2.55,1);shadow.renderOrder=1;car.add(shadow);
const boostFlames=[];for(const x of [-.65,.65]){const f=new T.Mesh(new T.ConeGeometry(.13,.85,8),new T.MeshBasicMaterial({color:0x65cfff,transparent:true,opacity:.85}));f.rotation.x=-Math.PI/2;f.position.set(x,.38,-2.55);f.visible=false;car.add(f);boostFlames.push(f)}
const bots=RIVALS.map((r,i)=>{const model=car.clone(true),body=mat(r.color,.28),stripeMat=mat(i===1?0xabb6be:0x242b32,.4);
 model.traverse(o=>{if(o.isMesh){if(o.material===paint)o.material=body;else if(o.material===blue)o.material=stripeMat;}});
 scene.add(model);model.visible=false;return {...r,id:i+1,model,bodyMat:body,distance:0,lane:0,targetLane:0,speed:0,finish:null,pose:null,cooldown:0};});
// Traffic follows connected rectangular street loops in both directions.
const trafficPaths=[
 graphPath(['NW','N','NE','E','SE','S','SW','W','NW'],true),
 graphPath(['D1','D2','D4','D6','D5','D3','D1'],true),
 graphPath(['W','W1','W2','SW','W'],true),
 graphPath(['D4','F','F2','D6','D4'],true),
 graphPath(['I1','I2','SE','S','I1'],true),
 graphPath(['NW','H2','H','W','NW'],true)
];
const traffic=Array.from({length:12},(_,i)=>{
 const model=bots[i%3].model.clone(true),body=mat([0x8f9eae,0xddd7c6,0x49766e,0x965b4e][i%4],.45);
 model.traverse(o=>{if(o.isMesh&&o.material===bots[i%3].bodyMat)o.material=body});
 model.scale.set(.91,.95,.92);scene.add(model);model.visible=false;
 return{model,path:trafficPaths[i%6],distance:0,speed:12+i%4*2,dir:i<6?1:-1,pose:null}
});
// Original police cruiser models, pooled for mobile performance.
const policePaint=mat(0x1d2735,.35),policeWhite=mat(0xe7e8e5,.4);
const lightRed=new T.MeshBasicMaterial({color:0xff2525}),lightBlue=new T.MeshBasicMaterial({color:0x278aff}),lightOff=new T.MeshBasicMaterial({color:0x37404a});
const cops=Array.from({length:6},(_,i)=>{
 const model=car.clone(true);
 model.traverse(o=>{if(o.isMesh){if(o.material===paint)o.material=policePaint;else if(o.material===blue)o.material=policeWhite}});
 for(const side of [-1,1])box(.055,.31,1.35,policeWhite,side*.98,.63,0,model);
 box(1.40,.09,.35,dark,0,1.55,-.1,model);
 const r=box(.64,.17,.32,lightRed,-.34,1.67,-.1,model),b=box(.64,.17,.32,lightBlue,.34,1.67,-.1,model);
 scene.add(model);model.visible=false;return{id:i,model,r,b,active:false,distance:0,lane:0,speed:0,pose:null}
});
const barrier=new T.Group();scene.add(barrier);barrier.visible=false;
const orange=mat(0xe98235),barrierWhite=mat(0xece9db);
box(4.7,.65,.65,orange,0,.49,0,barrier);
for(let j=0;j<5;j++)box(.42,.45,.68,barrierWhite,-1.9+j*.95,.5,0,barrier);
for(const a of [-1.8,1.8])box(.65,.16,1.5,dark,a,.08,0,barrier);
// Player-only body kits. Rival and police models were cloned before these.
const kits=[null,new T.Group(),new T.Group(),new T.Group()];
for(let i=1;i<kits.length;i++){car.add(kits[i]);kits[i].visible=false}
box(1.94,.12,.47,dark,0,.32,2.06,kits[1]);box(1.98,.10,.55,blue,0,1.31,-1.88,kits[1]);
box(1.20,.16,.85,dark,0,1.01,1.25,kits[2]);box(.74,.14,.62,metal,0,1.15,1.25,kits[2]);
for(const side of [-1,1]){box(.18,.20,2.4,dark,side*.98,.34,0,kits[3]);box(.36,.19,.45,dark,side*.70,.97,1.50,kits[3])}
box(2.02,.10,.62,blue,0,1.42,-1.87,kits[3]);
const playerScene=new T.Scene();
const playerCamera=new T.PerspectiveCamera(62,innerWidth/innerHeight,.2,650);
playerScene.add(new T.HemisphereLight(0xe0edff,0x867652,2.05));
const playerSun=new T.DirectionalLight(0xffe2b1,2.25);playerSun.position.set(-90,130,45);playerScene.add(playerSun);
// Keep the player's shadow in the world, not in the foreground pass.
scene.add(shadow);playerScene.add(car);
renderer.autoClear=false;
const input={left:false,right:false,gas:false,brake:false,boost:false};
const keys=new Set(),pointer=new Map(),touchBank=new Map(),touchTools=new Map();
const buttons=[...document.querySelectorAll('[data-control]')];
const mapping={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',Space:'brake',ShiftLeft:'boost',ShiftRight:'boost'};
function refresh(){for(const k of Object.keys(input))input[k]=[...keys].some(c=>mapping[c]===k)||[...pointer.values()].includes(k);for(const b of buttons)b.classList.toggle('active',input[b.dataset.control])}
function clear(){keys.clear();pointer.clear();touchBank.clear();touchTools.clear();refresh()}
const bank=k=>k==='left'||k==='right'?'steer':'pedals';
const controlAt=(x,y)=>document.elementFromPoint(x,y)?.closest('[data-control]');
const toolAt=(x,y)=>document.elementFromPoint(x,y)?.closest('#reset,#pause,#safehouse,#map-open');
const touchId=t=>'touch:'+t.identifier;
const opts={capture:true,passive:false};
// Explicit non-passive touch events on iOS prevent long-press selection,
// double-tap zoom and browser pinch gestures while retaining each finger.
document.addEventListener('touchstart',e=>{
 if(!running)return;
 if(e.cancelable)e.preventDefault();
 for(const t of e.changedTouches){
  const id=touchId(t),b=controlAt(t.clientX,t.clientY),tool=toolAt(t.clientX,t.clientY);
  if(b){const k=b.dataset.control;pointer.set(id,k);touchBank.set(id,bank(k))}
  else if(tool)touchTools.set(id,tool);
 }
 refresh();
},opts);
document.addEventListener('touchmove',e=>{
 if(!running)return;if(e.cancelable)e.preventDefault();
 for(const t of e.changedTouches){
  const id=touchId(t),b=controlAt(t.clientX,t.clientY);
  if(touchBank.has(id)&&b&&bank(b.dataset.control)===touchBank.get(id))pointer.set(id,b.dataset.control);
 }
 refresh();
},opts);
function finishTouch(e){
 if(!running&&!touchBank.size&&!touchTools.size)return;
 if(e.cancelable)e.preventDefault();
 const actions=[];
 for(const t of e.changedTouches){
  const id=touchId(t),tool=touchTools.get(id);
  if(e.type==='touchend'&&tool&&toolAt(t.clientX,t.clientY)===tool)actions.push(tool);
  pointer.delete(id);touchBank.delete(id);touchTools.delete(id);
 }
 refresh();for(const tool of actions)if(running)tool.click();
}
document.addEventListener('touchend',finishTouch,opts);
document.addEventListener('touchcancel',finishTouch,opts);
for(const ev of ['gesturestart','gesturechange','gestureend'])document.addEventListener(ev,e=>{if(running&&e.cancelable)e.preventDefault()},opts);
for(const ev of ['contextmenu','selectstart','dragstart','dblclick'])document.addEventListener(ev,e=>{if(running&&e.cancelable)e.preventDefault()},opts);
// Touch input is handled above; pointer events remain for mouse and pen.
for(const b of buttons){
 b.addEventListener('pointerdown',e=>{if(!running||e.pointerType==='touch'||e.button!==0)return;e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch{}pointer.set('ptr:'+e.pointerId,b.dataset.control);refresh()});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,e=>{if(e.pointerType==='touch')return;pointer.delete('ptr:'+e.pointerId);refresh()});
}
addEventListener('keydown',e=>{if(mapping[e.code]&&running){e.preventDefault();keys.add(e.code);refresh()}if(e.code==='Escape'&&!e.repeat)pause();if(e.code==='KeyR'&&running&&!e.repeat&&!(mode==='city'&&pursuit))startMode(mode,race?.bossIndex??null,eventToken(city?.route))});
addEventListener('keyup',e=>{keys.delete(e.code);refresh()});
addEventListener('blur',()=>{if(running)pause()});
addEventListener('pagehide',()=>saveCityPosition());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)pause()});
function read(key,fallback){try{return localStorage.getItem(key)??fallback}catch{return fallback}}
function save(key,val){try{localStorage.setItem(key,String(val))}catch{}}
$('auto').checked=read('mh-auto','0')==='1';$('auto').onchange=()=>save('mh-auto',$('auto').checked?'1':'0');
let mode='trial',race=null,pursuit=null,city=null,screen='menu',difficulty=read('mh-difficulty','easy');
if(!DIFFICULTY[difficulty])difficulty='easy';
let garageRaw=null;try{garageRaw=JSON.parse(read('mh-garage','null'))}catch{}
let garage=normalizeGarage(garageRaw,Number(read('mh-cash','0'))||0);
let careerRaw=null;try{careerRaw=JSON.parse(read('mh-career','null'))}catch{}
let career=normalizeCareer(careerRaw),careerView=career.cleared;
function saveCareer(){save('mh-career',JSON.stringify(career))}
let cash=garage.cash,garageView=garage.selected,driveSpec=performanceFor(carById(garage.selected),garage.owned[garage.selected]);
function persistGarage(){garage.cash=cash;save('mh-garage',JSON.stringify(garage));save('mh-cash',cash)}
function applyCar(){const c=carById(garage.selected),r=garage.owned[c.id];driveSpec=performanceFor(c,r);paint.color.setHex(r.paint);blue.color.setHex(c.stripe);car.scale.set(...c.scale);for(let i=1;i<kits.length;i++)kits[i].visible=i===c.style;shadow.scale.set(1.4*c.scale[0],2.55*c.scale[2],1)}

$('difficulty').value=difficulty;$('difficulty').onchange=()=>{difficulty=$('difficulty').value;save('mh-difficulty',difficulty)};
const statsDefaults={wins:0,bounty:0,escapes:0,busted:0,longest:0,highest:0};
let stats={...statsDefaults};
try{const raw=JSON.parse(read('mh-stats','{}'));for(const k of Object.keys(statsDefaults))if(Number.isFinite(raw[k])&&raw[k]>=0)stats[k]=raw[k]}catch{}
function saveStats(){save('mh-stats',JSON.stringify(stats))}
function showStats(){$('profile-stats').textContent=stats.wins+' wins · '+stats.escapes+' escapes · '+Math.floor(stats.bounty).toLocaleString('en-US')+' bounty';$('profile-record').textContent='Best chase '+format(stats.longest)+' · Heat '+stats.highest+' · '+stats.busted+' busted'}
let hubRaw=null;try{hubRaw=JSON.parse(read('mh-city-hub','null'))}catch{}
let hub=normalizeHub(hubRaw),gps={points:[],distance:0},gpsTick=0,hubSaveTick=0,garageFromCity=false;
function availableHubPoints(){return HUB_POINTS.filter(p=>p.kind!=='boss'||p.bossIndex===career.cleared)}
function nearestActivePoint(px,pz){return availableHubPoints().reduce((a,b)=>!a||Math.hypot(px-b.x,pz-b.z)<Math.hypot(px-a.x,pz-a.z)?b:a,null)}
function syncHubMarkers(){for(let i=0;i<HUB_POINTS.length;i++){const p=HUB_POINTS[i];hubMarkers[i].visible=!!city&&!city.route&&(p.kind!=='boss'||p.bossIndex===career.cleared)}}
function validDestination(id){return availableHubPoints().some(p=>p.id===id)}
function persistHub(){save('mh-city-hub',JSON.stringify(hub))}
function saveCityPosition(){if(mode!=='city'||!city||city.route||pursuit)return;const p={x,z,heading};if(validHubPose(p)){hub.pose=p;persistHub()}}
function selectDestination(id){hub.destination=validDestination(id)?id:null;persistHub();refreshGPS()}
function refreshGPS(){if(hub.destination&&!validDestination(hub.destination)){hub.destination=null;persistHub()}gps=hubGPS(x,z,hubPoint(hub.destination));gpsTick=0}
let cityRecords={};try{const r=JSON.parse(read('mh-city-records-v3','{}'));for(const a of CITY_ROUTES)if(Number.isFinite(r[a.id])&&r[a.id]>0)cityRecords[a.id]=r[a.id]}catch{}
// Portable saves contain only this game's allowlisted persistent state.
const SAVE_KEYS=['mh-auto','mh-difficulty','mh-garage','mh-cash','mh-career','mh-stats','mh-city-hub','mh-city-records','mh-city-records-v2','mh-city-records-v3','mh-best'];
const SAVE_BACKUP='mh-save-backup-v1',SAVE_PREFIX='MH1:';
function saveObject(value){return !!value&&typeof value==='object'&&!Array.isArray(value)}
function saveNumber(value,max=Number.MAX_SAFE_INTEGER){return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=max}
function encodeSave(data){return SAVE_PREFIX+JSON.stringify({game:'most-hunted',schema:1,data})}
function parseSave(code){
 if(typeof code!=='string'||code.length>100000||!code.trim().startsWith(SAVE_PREFIX))throw Error('Not a Most Hunted save code.');
 let raw;try{raw=JSON.parse(code.trim().slice(SAVE_PREFIX.length))}catch{throw Error('Incomplete or invalid save code. Copy the entire code.')}
 if(!saveObject(raw)||raw.game!=='most-hunted'||raw.schema!==1||!saveObject(raw.data))throw Error('Unsupported save version.');
 const d=raw.data;
 for(const k of Object.keys(d))if(!SAVE_KEYS.includes(k)||typeof d[k]!=='string')throw Error('Unexpected save field.');
 function obj(k){let v;try{v=JSON.parse(d[k])}catch{throw Error('Invalid '+k.slice(3)+' data.')}if(!saveObject(v))throw Error('Invalid '+k.slice(3)+' data.');return v}
 for(const k of ['mh-garage','mh-career','mh-stats','mh-city-hub','mh-city-records-v3','mh-best','mh-cash','mh-auto','mh-difficulty'])if(!Object.hasOwn(d,k))throw Error('Save is missing '+k.slice(3)+'.');
 const g=obj('mh-garage'),c=obj('mh-career'),s=obj('mh-stats'),h=obj('mh-city-hub');
 if(!saveNumber(g.cash)||!Number.isInteger(g.cash)||!saveObject(g.owned)||!Object.hasOwn(g.owned,'coupe')||!Object.hasOwn(g.owned,g.selected))throw Error('Invalid garage data.');
 for(const [id,r] of Object.entries(g.owned)){
  if(!carById(id)||!saveObject(r)||!Number.isInteger(r.paint)||!saveNumber(r.paint,0xffffff)||UPGRADES.some(u=>!Number.isInteger(r[u.id])||!saveNumber(r[u.id],3)))throw Error('Invalid vehicle or upgrade data.');
 }
 if(!Number.isInteger(c.cleared)||!saveNumber(c.cleared,LADDER.length))throw Error('Invalid Blacklist progress.');
 for(const k of Object.keys(statsDefaults))if(!saveNumber(s[k]))throw Error('Invalid career statistics.');
 if(!Number.isInteger(s.highest)||s.highest>5)throw Error('Invalid heat level.');
 if(!Number.isInteger(h.layout)||!saveObject(h.pose)||!['x','z','heading'].every(k=>Number.isFinite(h.pose[k]))||!(h.destination===null||typeof h.destination==='string'))throw Error('Invalid city location.');
 for(const k of ['mh-city-records','mh-city-records-v2','mh-city-records-v3'])if(Object.hasOwn(d,k)){const r=obj(k);if(Object.values(r).some(v=>!saveNumber(v)||v===0))throw Error('Invalid city records.')}
 if(!saveNumber(Number(d['mh-best']))||Number(d['mh-cash'])!==g.cash||!['0','1'].includes(d['mh-auto'])||!Object.hasOwn(DIFFICULTY,d['mh-difficulty']))throw Error('Invalid settings or balance.');
 return {data:Object.fromEntries(SAVE_KEYS.filter(k=>Object.hasOwn(d,k)).map(k=>[k,d[k]])),garage:g,career:c,stats:s}
}
function transferSave(storage,next,backupCode){
 // Roll back the write if storage is unavailable or full. Never clear
 // unrelated browser data. Preserve the previous save before replacement.
 const keys=[...SAVE_KEYS,SAVE_BACKUP],before=Object.fromEntries(keys.map(k=>[k,storage.getItem(k)]));
 try{
  storage.setItem(SAVE_BACKUP,backupCode);
  for(const k of SAVE_KEYS){if(Object.hasOwn(next,k))storage.setItem(k,next[k]);else storage.removeItem(k)}
  for(const k of SAVE_KEYS)if(storage.getItem(k)!==(Object.hasOwn(next,k)?next[k]:null))throw Error('Storage verification failed.');
 }catch(e){
  for(const k of keys)try{if(before[k]===null)storage.removeItem(k);else storage.setItem(k,before[k])}catch{}
  throw Error('Could not save to this device. Existing progress was not intentionally replaced; keep your exported code.')
 }
}

function showCash(){$('cash').textContent='$'+cash.toLocaleString('en-US');$('active-car').textContent=carById(garage.selected).name;$('career-rank').textContent=career.cleared===15?'BLACKLIST COMPLETE':'NEXT · #'+LADDER[career.cleared].rank+' '+LADDER[career.cleared].name}
let x=0,z=0,heading=0,v=0,steer=0,nitro=1,running=false,started=false,lap=1,elapsed=0,best=Number(read('mh-best','0'))||0,progress=0,lastIndex=0,noticeTime=0,boosting=false,lapValid=true,off=false;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function format(t){const cs=Math.floor(t*100);return String(Math.floor(cs/6000)).padStart(2,'0')+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0')}
function message(s,t=2){$('notice').textContent=s;noticeTime=t}
function setPlayerPose(p){x=p.x;z=p.z;heading=p.heading;v=0;steer=0;nitro=1;off=false;boosting=false;clear();car.position.set(x,.025,z);car.rotation.y=heading;for(const f of boostFlames)f.visible=false;camera.position.set(x-Math.sin(heading)*9.5,4.8,z-Math.cos(heading)*9.5);camera.lookAt(x+Math.sin(heading)*4,1.2,z+Math.cos(heading)*4)}
function resetCar(full){const n=full?0:nearest(x,z).index,p=samples[n];setPlayerPose({x:p.x,z:p.z,heading:Math.atan2(p.tx,p.tz)});lastIndex=n;if(full){lap=1;elapsed=0;progress=0;lapValid=true;message('DRIVE!',1.5)}else{lapValid=false;message('CAR RESET · LAP INVALID',2)}$('lap').textContent=lap}
function putBot(b){b.pose=trackPose(samples,roadLength,b.distance,b.lane);b.model.position.set(b.pose.x,.025,b.pose.z);b.model.rotation.y=b.pose.heading}
function hudMode(){const racing=mode==='race',roaming=mode==='city',chasing=mode==='pursuit'||roaming&&!!pursuit;$('city-hud').hidden=!roaming;$('safehouse').hidden=!roaming;$('map-open').disabled=!roaming;$('track-label').textContent=roaming?'ROCKRIDGE CITY':'INDUSTRIAL LOOP';$('pursuit-hud').hidden=!chasing;$('lap-line').hidden=chasing||roaming;$('trial-best').hidden=mode!=='trial';$('reset').hidden=chasing;$('restart').disabled=roaming&&!!pursuit;$('race-position').hidden=!(racing||roaming&&city?.competition);$('rank-max').textContent=(racing&&race?.boss||roaming&&city?.route?.boss)?' / 2':' / 4';$('boss-hud').hidden=!(racing&&race?.boss);$('boss-hud').textContent=racing&&race?.boss?'#'+race.boss.rank+' '+race.boss.name:'';$('lap-max').textContent=racing?' / 2':'';$('clock-label').hidden=mode==='trial';$('clock-label').textContent=chasing?'PURSUIT TIME':roaming&&!city?.route?'DRIVE TIME':'RACE TIME'}
function currentSaveData(){
 // Use the live normalized profile, including defaults not written yet.
 const d={};
 for(const k of ['mh-city-records','mh-city-records-v2']){const raw=read(k,null);if(raw!==null){try{const obj=JSON.parse(raw);if(saveObject(obj)&&Object.values(obj).every(v=>saveNumber(v)&&v>0))d[k]=raw}catch{}}}
 return {...d,'mh-auto':$('auto').checked?'1':'0','mh-difficulty':difficulty,'mh-garage':JSON.stringify({...garage,cash}),'mh-cash':String(cash),'mh-career':JSON.stringify(career),'mh-stats':JSON.stringify(stats),'mh-city-hub':JSON.stringify(hub),'mh-city-records-v3':JSON.stringify(cityRecords),'mh-best':String(best)}
}
function saveSummary(p){return money(p.garage.cash)+' · '+Object.keys(p.garage.owned).length+' cars · '+p.career.cleared+'/15 rivals defeated · '+p.stats.wins+' race wins · '+p.stats.escapes+' escapes'}
let pendingSave=null;
function saveFeedback(message){$('save-status').textContent=message}
function resetSavePreview(){pendingSave=null;$('save-preview').hidden=true;$('save-confirm').disabled=true}
function openSaveMenu(){
 if(running||screen!=='menu')return;
 screen='save';$('menu').classList.add('hidden');$('save-menu').classList.remove('hidden');
 $('save-export').value=encodeSave(currentSaveData());$('save-import').value='';
 $('save-current').textContent=saveSummary(parseSave($('save-export').value));
 $('save-restore').hidden=!read(SAVE_BACKUP,null);resetSavePreview();saveFeedback('');$('save-menu').scrollTop=0
}
function previewSave(code){
 resetSavePreview();
 try{
  pendingSave=parseSave(code);$('save-preview').textContent='Imported save: '+saveSummary(pendingSave)+'. This will replace your current progress.';$('save-preview').hidden=false;$('save-confirm').disabled=false;saveFeedback('Review the imported progress, then confirm.')
 }catch(e){saveFeedback(e.message)}
}
$('save-open').onclick=openSaveMenu;
$('save-back').onclick=()=>{if(screen==='save'){resetSavePreview();showMenu()}};
$('save-copy').onclick=async()=>{
 const field=$('save-export');field.focus();field.select();field.setSelectionRange(0,field.value.length);
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(field.value);saveFeedback('Save copied. Paste it into Import Save on the other device.');return}}catch{}
 try{if(document.execCommand('copy')){saveFeedback('Save copied.');return}}catch{}
 saveFeedback('Code selected. Use the Copy command on your device.')
};
$('save-import').oninput=()=>{resetSavePreview();saveFeedback('')};
$('save-check').onclick=()=>previewSave($('save-import').value);
$('save-restore').onclick=()=>{const backup=read(SAVE_BACKUP,'');$('save-import').value=backup;previewSave(backup)};
$('save-confirm').onclick=()=>{
 if(screen!=='save'||!pendingSave)return;
 try{
  const next=parseSave($('save-import').value),backup=encodeSave(currentSaveData());
  // Revalidate the previewed content before writing.
  if(encodeSave(next.data)!==encodeSave(pendingSave.data))throw Error('Code changed. Preview it again.');
  transferSave(localStorage,next.data,backup);resetSavePreview();saveFeedback('Save imported. Reloading your game…');
  location.reload()
 }catch(e){saveFeedback(e.message)}
};

function showMenu(){saveCityPosition();$('save-menu').classList.add('hidden');garageFromCity=false;$('city-map').classList.add('hidden');$('city-event').classList.add('hidden');setCityVisible(false);city=null;$('city-menu').classList.add('hidden');$('city-results').classList.add('hidden');$('career').classList.add('hidden');document.body.classList.remove('garage-open');$('garage').classList.add('hidden');applyCar();running=false;clear();screen='menu';race=null;pursuit=null;hidePolice();mode='trial';for(const b of bots)b.model.visible=false;resetCar(true);$('notice').textContent='';hudMode();showCash();showStats();$('pursuit-results').classList.add('hidden');$('main-options').hidden=false;$('pause-options').hidden=true;$('subtitle').textContent='Rockridge City · Your career starts here';$('menu').classList.remove('hidden');$('results').classList.add('hidden')}
function startMode(next,bossIndex=null,routeId=null){if(next==='city'&&!bossRouteAllowed(eventRoute(routeId),career,stats))return;if(bossIndex!==null&&(bossIndex!==career.cleared||!careerReady(LADDER[bossIndex],stats)))return;saveCityPosition();garageFromCity=false;document.body.classList.remove('garage-open');$('city-map').classList.add('hidden');$('city-event').classList.add('hidden');$('garage').classList.add('hidden');$('career').classList.add('hidden');$('city-menu').classList.add('hidden');$('city-results').classList.add('hidden');setCityVisible(next==='city');city=null;applyCar();mode=next;screen='playing';race=null;pursuit=null;hidePolice();$('pursuit-results').classList.add('hidden');started=true;elapsed=0;lap=1;progress=0;lapValid=true;noticeTime=0;for(const b of bots)b.model.visible=next==='race';
 if(next==='race'){
  const boss=bossIndex===null?null:LADDER[bossIndex];
  const start=boss?-12:-13;race={clock:0,countdown:3,player:{id:0,name:'YOU',distance:start,finish:null},lastTrack:mod(start,roadLength),difficulty,boss,bossIndex,settled:false,collision:0,penalty:0,resetHold:0,place:boss?2:4,reward:0};
  setPlayerPose(trackPose(samples,roadLength,start,3.1));
  bots.forEach((b,i)=>{b.name=boss&&i===0?boss.name:RIVALS[i].name;b.pace=boss?1:RIVALS[i].pace;b.model.visible=!boss||i===0;
 b.model.traverse(o=>{if(o.isMesh&&o.material===b.bodyMat)o.material.color.setHex(boss&&i===0?boss.color:RIVALS[i].color)});
 b.distance=[-5,-5,-12][i];b.lane=[-3.1,3.1,-3.1][i];b.targetLane=b.lane;b.speed=0;b.finish=null;b.cooldown=0;putBot(b)});
  $('notice').textContent='3';$('rank').textContent=boss?'2':'4';
 }else if(next==='pursuit'){startPursuit()}else if(next==='city'){startCity(routeId)}else resetCar(true);
 hudMode();$('lap').textContent='1';$('menu').classList.add('hidden');$('results').classList.add('hidden');running=true;lastFrame=performance.now()
}
function pause(){if(!running)return;saveCityPosition();running=false;clear();screen='paused';$('subtitle').textContent='Paused · '+(mode==='race'?'Quick Race':mode==='pursuit'?'Pursuit':mode==='city'?'Free Roam':'Time Trial');$('main-options').hidden=true;$('pause-options').hidden=false;$('menu').classList.remove('hidden')}
function resume(){screen='playing';$('menu').classList.add('hidden');running=true;clear();lastFrame=performance.now()}
function resetDuringRace(){const n=nearest(x,z),d=trackDistance(samples,roadLength,x,z,n.index);setPlayerPose(trackPose(samples,roadLength,d,0));race.lastTrack=d;race.collision=1;message('RESET · TIME PENALTY',1.6);race.resetHold=3}
$('pause').onclick=pause;$('reset').onclick=()=>{if(running&&mode!=='pursuit'&&!pursuit){if(mode==='race'){if(race.countdown<=0)resetDuringRace()}else if(mode==='city')resetCity();else resetCar(false)}};
$('start').onclick=()=>startMode('race');$('continue-game').onclick=()=>startMode('city');$('trial').onclick=()=>startMode('trial');$('pursuit-start').onclick=()=>startMode('city',null,'police');$('pursuit-again').onclick=()=>{if(mode==='city')continueCityPursuit();else startMode('pursuit')};$('pursuit-menu').onclick=showMenu;$('resume').onclick=resume;$('restart').onclick=()=>startMode(mode,race?.bossIndex??null,eventToken(city?.route));$('quit').onclick=showMenu;$('again').onclick=()=>{if(race?.boss&&race.place===1){showMenu();openCareer()}else startMode('race',race?.bossIndex??null)};$('back-menu').onclick=showMenu;
function activeRivals(){return race?.boss?bots.slice(0,1):bots}
function raceEntries(){return [race.player,...activeRivals()]}
function updateBots(dt,playerPresent=true){
 const cfg=race.boss?{speed:race.boss.speed,accel:race.boss.accel}:DIFFICULTY[race.difficulty],total=roadLength*RACE_LAPS;
 const playerLane=playerPresent?nearest(x,z).offset:0;
 for(const b of activeRivals()){
  if(b.finish!==null&&b.distance>total+160){b.model.visible=false;continue}
  b.cooldown=Math.max(0,b.cooldown-dt);
  const obstacles=bots.filter(o=>o!==b&&o.model.visible).map(o=>({distance:o.distance,lane:o.lane,speed:o.speed}));
  if(playerPresent)obstacles.push({distance:race.player.distance,lane:playerLane,speed:v});
  const ahead=obstacles.filter(o=>o.distance-b.distance>0&&o.distance-b.distance<24&&Math.abs(o.lane-b.lane)<2.7).sort((a,c)=>a.distance-c.distance)[0];
  let target=targetPace(samples,roadLength,b.distance,cfg.speed*b.pace*(1+.025*Math.sin(b.distance*.023+b.id)));
  if(ahead){
   const alternative=b.lane<0?3.1:-3.1;
   if(obstacles.every(o=>Math.abs(o.distance-b.distance)>13||Math.abs(o.lane-alternative)>2.7))b.targetLane=alternative;
   if(Math.abs(b.lane-ahead.lane)<2.7)target=Math.min(target,Math.max(0,ahead.speed+(ahead.distance-b.distance-5)*.65));
  }
  if(b.cooldown>0)target*=.75;
  b.lane+=(b.targetLane-b.lane)*(1-Math.exp(-dt*1.5));
  b.speed+=clamp(target-b.speed,-20*dt,cfg.accel*dt);
  const previous=b.distance;b.distance+=b.speed*dt;
  if(b.finish===null){const t=crossFinish(previous,b.distance,total,race.clock,dt);if(t!==null)b.finish=t}
  putBot(b)
 }
}
function collideBots(dt){
 race.collision=Math.max(0,race.collision-dt);
 for(const b of bots){
  if(!b.model.visible||!b.pose)continue;
  const fx=Math.sin(b.pose.heading),fz=Math.cos(b.pose.heading),dx=x-b.pose.x,dz=z-b.pose.z;
  const longitudinal=dx*fx+dz*fz,lateral=dx*fz-dz*fx;
  const alignment=Math.abs(Math.cos(heading-b.pose.heading)),longLimit=3.25+.8*alignment,sideLimit=2.05+.6*(1-alignment);
  if(Math.abs(longitudinal)>=longLimit||Math.abs(lateral)>=sideLimit)continue;
  const pushSide=sideLimit-Math.abs(lateral),pushLong=longLimit-Math.abs(longitudinal);
  if(pushSide<pushLong){const sign=lateral>=0?1:-1;x+=fz*sign*(pushSide+.04);z-=fx*sign*(pushSide+.04)}
  else{const sign=longitudinal>=0?1:-1;x+=fx*sign*(pushLong+.04);z+=fz*sign*(pushLong+.04)}
  if(race.collision<=0){v*=.76;b.speed*=.9;b.cooldown=.35;race.collision=.45;message('CONTACT',.65)}
 }
}
function renderResults(){
 const order=raceRank(raceEntries());$('results-list').replaceChildren();
 for(let i=0;i<order.length;i++){const entry=order[i],row=document.createElement('div');row.className='result-row'+(entry.id===0?' you':'');
  const rank=document.createElement('span'),name=document.createElement('strong'),time=document.createElement('span');rank.textContent=i+1;name.textContent=entry.name;time.textContent=entry.finish===null?'Racing…':format(entry.finish);row.append(rank,name,time);$('results-list').append(row)}
}
function finishRace(){
 if(race.settled)return;race.settled=true;race.place=raceRank(raceEntries()).findIndex(e=>e.id===0)+1;race.reward=race.boss?(race.place===1?race.boss.prize:0):rewardFor(race.place,race.difficulty);
 if(race.boss&&race.place===1){if(bossWin(career,race.bossIndex)){saveCareer();if(career.cleared===15&&!garage.owned.sovereign){garage.owned.sovereign=newCarRecord(carById('sovereign'))}}else race.reward=0}
 cash+=race.reward;persistGarage();if(race.place===1&&!race.boss){stats.wins++;saveStats()}showCash();
 running=false;screen='results';clear();v=0;boosting=false;for(const f of boostFlames)f.visible=false;
 $('notice').textContent='';$('finish-title').textContent=race.boss?(race.place===1?(career.cleared===15?'MOST HUNTED':'RIVAL DEFEATED'):'RIVAL WINS'):['','1ST PLACE','2ND PLACE','3RD PLACE','4TH PLACE'][race.place];$('result-kicker').textContent=race.boss?'BLACKLIST · #'+race.boss.rank+' '+race.boss.name:'RACE COMPLETE';$('again').textContent=race.boss?(race.place===1?'BLACKLIST':'RETRY RIVAL'):'RACE AGAIN';$('boss-reward-note').textContent=race.boss&&race.place===1?([3,8,15].includes(career.cleared)?(career.cleared===15?'Sovereign awarded!':(career.cleared===3?'Venom X':'Tempest R')+' unlocked in garage.'):'Next rival unlocked.') :'';$('finish-reward').textContent='+$'+race.reward.toLocaleString('en-US');$('finish-cash').textContent='BANK $'+cash.toLocaleString('en-US');$('results').classList.remove('hidden');renderResults()
}
function raceStep(dt){
 if(race.countdown>0){race.countdown=Math.max(0,race.countdown-dt);$('notice').textContent=race.countdown>0?String(Math.ceil(race.countdown)):'GO!';if(race.countdown===0)message('GO!',.9);return}
 race.clock+=dt;elapsed=race.clock;updateBots(dt);if(race.resetHold>0){race.resetHold=Math.max(0,race.resetHold-dt);$('notice').textContent=race.resetHold>0?'RESET · '+Math.ceil(race.resetHold):'GO!';if(!race.resetHold)message('GO!',.8);return}step(dt)
}
function hidePolice(){for(const c of cops){c.active=false;c.model.visible=false}barrier.visible=false}
function spawnPolice(c,playerDistance){
 c.active=true;c.model.visible=true;c.distance=mod(playerDistance-26-c.id*17,roadLength);c.lane=c.id%2?3.1:-3.1;c.speed=0;putPolice(c);
}
function putPolice(c){c.pose=trackPose(samples,roadLength,c.distance,c.lane);c.model.position.set(c.pose.x,.025,c.pose.z);c.model.rotation.y=c.pose.heading+(c.speed<-.2?Math.PI:0)}
function money(n){return '$'+n.toLocaleString('en-US')}
function openGarage(){if(running||screen!=='menu')return;garageFromCity=false;$('garage-back').textContent='‹ MENU';screen='garage';garageView=garage.selected;$('menu').classList.add('hidden');$('garage').classList.remove('hidden');document.body.classList.add('garage-open');renderGarage()}
function renderGarage(){
 const c=carById(garageView),r=garage.owned[c.id],spec=performanceFor(c,r||newCarRecord(c));
 $('garage-cash').textContent=money(cash);$('garage-name').textContent=c.name;
 $('garage-status').textContent=garage.selected===c.id?'EQUIPPED':r?'OWNED':!carUnlocked(c,career)?'LOCKED · '+c.unlock+' RIVALS':money(c.price);
 $('garage-preview').style.setProperty('--car-paint','#'+(r?r.paint:c.paint).toString(16).padStart(6,'0'));
 $('garage-preview').dataset.style=String(c.style);
 $('garage-speed').textContent=Math.round(spec.top*2.23694)+' mph';$('garage-accel').textContent=spec.accel.toFixed(1)+' m/s²';$('garage-grip').textContent=Math.round(spec.grip*100)+'%';$('garage-boost').textContent=(1/.23*spec.boostTime).toFixed(1)+' s';
 const buy=$('garage-buy');buy.textContent=garage.selected===c.id?'EQUIPPED':r?'EQUIP':!carUnlocked(c,career)?'DEFEAT '+c.unlock+' RIVALS':'BUY & EQUIP · '+money(c.price);
 buy.disabled=garage.selected===c.id||(!r&&(!carUnlocked(c,career)||cash<c.price));
 $('garage-cars').replaceChildren();for(const item of CARS){const b=document.createElement('button');b.className='garage-car'+(item.id===c.id?' chosen':'');b.textContent=item.name+(garage.selected===item.id?' ✓':'');b.onclick=()=>{garageView=item.id;$('garage-feedback').textContent='';renderGarage()};$('garage-cars').append(b)}
 $('garage-upgrades').replaceChildren();
 for(const u of UPGRADES){const row=document.createElement('div');row.className='upgrade-row';const detail=document.createElement('div'),title=document.createElement('strong'),desc=document.createElement('small'),b=document.createElement('button');const level=r?r[u.id]:0,price=upgradePrice(u,level);title.textContent=u.label+' · '+level+'/3';desc.textContent=u.desc+' / level';detail.append(title,desc);b.textContent=level===3?'MAX':money(price);b.disabled=!r||level===3||cash<price;b.onclick=()=>{garage.cash=cash;if(buyUpgrade(garage,c.id,u.id)){cash=garage.cash;persistGarage();applyCar();$('garage-feedback').textContent=u.label+' upgraded';renderGarage()}};row.append(detail,b);$('garage-upgrades').append(row)}
 $('garage-paints').replaceChildren();for(const p of PAINTS){const b=document.createElement('button');b.className='paint-chip'+(r?.paint===p.color?' selected':'');b.style.backgroundColor='#'+p.color.toString(16).padStart(6,'0');b.title=p.name;b.setAttribute('aria-label',p.name+' paint');b.disabled=!r;b.onclick=()=>{if(!garage.owned[c.id])return;garage.owned[c.id].paint=p.color;persistGarage();applyCar();$('garage-feedback').textContent=p.name+' paint applied';renderGarage()};$('garage-paints').append(b)}
}
$('garage-open').onclick=openGarage;$('garage-back').onclick=()=>{$('garage-feedback').textContent='';if(garageFromCity){garageFromCity=false;$('garage').classList.add('hidden');document.body.classList.remove('garage-open');$('garage-back').textContent='‹ MENU';applyCar();persistGarage();resumeCity()}else showMenu()};
$('garage-buy').onclick=()=>{if(screen!=='garage')return;garage.cash=cash;const id=garageView;if(garage.owned[id])garage.selected=id;else if(!carUnlocked(carById(id),career)||!buyCar(garage,id))return;cash=garage.cash;persistGarage();applyCar();$('garage-feedback').textContent=carById(id).name+' equipped';renderGarage()};

function openCareer(){if(running||screen!=='menu')return;screen='career';careerView=Math.min(career.cleared,LADDER.length-1);$('menu').classList.add('hidden');$('career').classList.remove('hidden');document.body.classList.add('garage-open');renderCareer()}
function renderCareer(){
 const r=LADDER[careerView],complete=careerView<career.cleared,locked=careerView>career.cleared;
 $('career-count').textContent=career.cleared+' / 15 defeated';$('rival-name').textContent='#'+r.rank+' '+r.name;
 $('rival-state').textContent=complete?'DEFEATED':locked?'LOCKED':careerReady(r,stats)?'CHALLENGE READY':'COMPLETE MILESTONES';
 const course=CITY_BOSSES[careerView];$('rival-prize').textContent=course.title+' · '+(course.laps===2?'2 laps':'Sprint')+' · '+Math.round(course.path.length)+' m · '+money(r.prize)+' prize';
 $('rival-unlock').textContent=({3:'Unlocks Venom X',8:'Unlocks Tempest R',15:'Win Sovereign for free'})[careerView+1]||'';
 $('career-list').replaceChildren();
 LADDER.forEach((a,i)=>{const b=document.createElement('button');b.className='rival-item'+(i===careerView?' selected':'')+(i<career.cleared?' cleared':'');b.textContent='#'+a.rank+' '+a.name+(i<career.cleared?' ✓':i>career.cleared?' · LOCK':'');b.onclick=()=>{careerView=i;renderCareer()};$('career-list').append(b)});
 const req=[['Street race wins',stats.wins,r.wins],['Police escapes',stats.escapes,r.escapes],['Banked bounty',Math.floor(stats.bounty),r.bounty],['Highest escaped heat',stats.highest,r.heat]];
 $('career-reqs').replaceChildren();for(const [name,value,target] of req){const row=document.createElement('div');row.className='milestone'+(value>=target?' met':'');const label=document.createElement('span'),count=document.createElement('b');label.textContent=name;count.textContent=Math.min(value,target).toLocaleString('en-US')+' / '+target.toLocaleString('en-US')+(value>=target?' ✓':'');const meter=document.createElement('div'),fill=document.createElement('i');meter.className='milestone-meter';fill.style.width=Math.min(100,value/target*100)+'%';meter.append(fill);row.append(label,count,meter);$('career-reqs').append(row)}
 const challenge=$('rival-challenge');challenge.disabled=complete||locked||!careerReady(r,stats);challenge.textContent=complete?'DEFEATED':locked?'LOCKED':careerReady(r,stats)?'CHALLENGE RIVAL':'MILESTONES REQUIRED';$('rival-gps').disabled=complete||locked;$('rival-gps').textContent='GPS TO '+r.name.toUpperCase();
}
$('career-open').onclick=openCareer;$('career-back').onclick=showMenu;$('rival-challenge').onclick=()=>{if(screen==='career')startMode('city',null,'boss:'+careerView)};$('rival-gps').onclick=()=>{if(screen==='career'&&careerView===career.cleared){selectDestination('boss:'+careerView);startMode('city')}};
$('career-race').onclick=()=>openCityMenu(true);$('career-pursuit').onclick=()=>{if(screen==='career')startMode('city',null,'police')};

function startPursuit(){
 $('pursuit-again').textContent='PURSUIT AGAIN';pursuit={clock:0,heat:1,bounty:0,bust:0,evade:0,cooldown:0,phase:'chase',settled:false,contact:0,block:null,nextBlock:80};
 setPlayerPose(trackPose(samples,roadLength,0,3.1));spawnPolice(cops[0],0);message('PURSUIT STARTED',2);updatePursuitHUD();
}
function updatePolice(dt){
 const p=pursuit,n=nearest(x,z),pd=trackDistance(samples,roadLength,x,z,n.index),targetLane=clamp(n.offset,-5.1,5.1);
 const newHeat=heatAt(p.clock);
 if(newHeat>p.heat){p.heat=newHeat;message('HEAT '+p.heat,1.7)}
 if(p.phase==='chase'&&p.evade===0)for(let i=0;i<HEAT_COUNTS[p.heat-1];i++)if(!cops[i].active)spawnPolice(cops[i],pd);
 p.contact=Math.max(0,p.contact-dt);
 for(const c of cops){
  if(!c.active)continue;
  const gap=signedDelta(pd,c.distance,roadLength),dir=gap<-10?-1:1;
  const cap=[29,34,40,46,52][p.heat-1];
  let target=dir*targetPace(samples,roadLength,c.distance,cap);
  if(Math.abs(gap)<12)target=dir*Math.min(Math.abs(target),Math.max(4,v+Math.abs(gap)*.7));
  if(p.phase==='cooldown')target*=.7;
  c.speed+=clamp(target-c.speed,-12*dt,12*dt);
  c.distance=mod(c.distance+c.speed*dt,roadLength);
  c.lane+=(clamp(targetLane+(c.id%3-1)*1.7,-5.1,5.1)-c.lane)*(1-Math.exp(-dt*(.55+p.heat*.13)));
  putPolice(c);
  const flash=Math.floor(p.clock*7+c.id)%2;c.r.material=flash?lightRed:lightOff;c.b.material=flash?lightOff:lightBlue;
 }
 if(p.heat>=4&&p.phase==='chase'&&p.evade===0&&!p.block&&p.clock>=p.nextBlock){
  const distance=mod(pd+115,roadLength),lane=Math.sin(p.clock)>0?3.8:-3.8,pose=trackPose(samples,roadLength,distance,lane);
  p.block={distance,lane,pose,age:0};barrier.position.set(pose.x,.025,pose.z);barrier.rotation.y=pose.heading;barrier.visible=true;message('ROADBLOCK AHEAD',2.5)
 }
 if(p.block){p.block.age+=dt;if(p.block.age>19){p.block=null;barrier.visible=false;p.nextBlock=p.clock+12}}
}
function pursuitContact(dt){
 const p=pursuit;
 for(const c of cops){
  if(!c.active||!c.pose)continue;
  const dx=x-c.pose.x,dz=z-c.pose.z,fx=Math.sin(c.pose.heading),fz=Math.cos(c.pose.heading),a=dx*fx+dz*fz,b=dx*fz-dz*fx;
  if(Math.abs(a)<4&&Math.abs(b)<2.1){
   if(4-Math.abs(a)<2.1-Math.abs(b)){const s=a>=0?1:-1;x+=fx*s*(4-Math.abs(a)+.06);z+=fz*s*(4-Math.abs(a)+.06)}
   else{const s=b>=0?1:-1;x+=fz*s*(2.1-Math.abs(b)+.06);z-=fx*s*(2.1-Math.abs(b)+.06)}
   if(p.contact<=0){v*=.72;c.speed*=.83;p.contact=.55;message('POLICE CONTACT',.7)}
  }
 }
 if(p.block){const q=p.block.pose,dx=x-q.x,dz=z-q.z,fx=Math.sin(q.heading),fz=Math.cos(q.heading);
  if(Math.abs(dx*fx+dz*fz)<2.6&&Math.abs(dx*fz-dz*fx)<3.2){v*=.35;p.block=null;barrier.visible=false;p.nextBlock=p.clock+15;message('ROADBLOCK HIT',1.3)}
 }
}
function updatePursuitHUD(){
 const p=pursuit;if(!p)return;
 $('heat').textContent='HEAT '+p.heat+' / 5';$('heat-dots').textContent='●'.repeat(p.heat)+'○'.repeat(5-p.heat);
 $('bounty').textContent=Math.floor(p.bounty).toLocaleString('en-US');$('police-count').textContent=cops.filter(c=>c.active).length+' POLICE';
 $('pursuit-state').textContent=p.phase==='cooldown'?'COOLDOWN':p.evade>0?'EVADING':'PURSUIT';
 $('bust-fill').style.width=(p.bust*100)+'%';$('evade-fill').style.width=((p.phase==='cooldown'?p.cooldown:p.evade)*100)+'%';
}
function finishPursuit(escaped){
 const p=pursuit;if(p.settled)return;p.settled=true;const bounty=Math.floor(p.bounty),reward=pursuitReward(bounty,escaped);
 stats.longest=Math.max(stats.longest,p.clock);if(escaped){stats.escapes++;stats.bounty+=bounty;stats.highest=Math.max(stats.highest,p.heat);cash+=reward;persistGarage()}else stats.busted++;
 saveStats();showCash();showStats();running=false;screen='pursuit-results';clear();v=0;boosting=false;for(const f of boostFlames)f.visible=false;$('notice').textContent='';
 $('pursuit-again').textContent=mode==='city'?'CONTINUE FREE ROAM':'PURSUIT AGAIN';if(mode==='city')city.pursuitEscaped=escaped;$('pursuit-title').textContent=escaped?'ESCAPED':'BUSTED';$('pursuit-title').className=escaped?'escaped':'busted';$('pursuit-earned').textContent=escaped?'+$'+reward.toLocaleString('en-US'):'$0';$('pursuit-summary').textContent=escaped?'Bounty banked: '+bounty.toLocaleString('en-US'):'Bounty lost: '+bounty.toLocaleString('en-US');$('pursuit-duration').textContent=format(p.clock)+' · Heat '+p.heat;$('pursuit-results').classList.remove('hidden');
}
function pursuitStep(dt){
 const p=pursuit;p.clock+=dt;elapsed=p.clock;updatePolice(dt);step(dt);
 const near=Math.min(...cops.filter(c=>c.active&&c.pose).map(c=>Math.hypot(x-c.pose.x,z-c.pose.z)));
 if(p.phase==='chase'&&v>5)p.bounty+=dt*25*p.heat;
 const result=pursuitMeters(p,dt,near,Math.abs(v));
 if(result)finishPursuit(result==='escaped');
}

function setCityVisible(active){cityGroup.visible=active;for(const o of circuitMeshes)o.visible=!active;for(const c of traffic)c.model.visible=active;checkpointMarker.visible=false;hideRaceLines()}
function putTraffic(c){c.pose=cityTrafficPose(c.path,c.distance,c.dir*3.2);c.model.position.set(c.pose.x,.025,c.pose.z);c.model.rotation.y=c.pose.heading+(c.dir<0?Math.PI:0)}
function startCity(routeId){
 const route=eventRoute(routeId);
 city={route,index:1,clock:0,contact:0,settled:false,competition:null,patrolGrace:6,detect:0,finishLine:route?cityLine(route.path,route.path.length):null,routeProgress:0};
 setPlayerPose(route?cityRouteStart(route):hub.pose);hubSaveTick=0;refreshGPS();
 traffic.forEach((c,i)=>{c.distance=c.path.length*(.08+(i%6)*.12+(i>=6?.21:0));putTraffic(c)});
 syncHubMarkers();if(!route)startCityPatrols();if(routeId==='police')beginCityPursuit(null);if(route?.competitive)setupCityRace(route);showRaceLines(route);updateCheckpoint();updateCityHUD();if(!route?.competitive&&!pursuit)message(route?route.name.toUpperCase():'FREE ROAM · ROCKRIDGE CITY',2);
}
function updateCheckpoint(){checkpointMarker.visible=false}
function resetCity(){
 if(pursuit)return;if(city.route){startMode('city',null,eventToken(city.route));return}
 const p=streetProjection(x,z);setPlayerPose({x:p.x,z:p.z,heading:p.heading});message('CAR RESET',1)
}
function nearbyActivity(){if(!city||city.route||pursuit||Math.abs(v)>=2)return null;const p=nearestActivePoint(x,z);return p&&Math.hypot(x-p.x,z-p.z)<13?p:null}
function updateCityHUD(){
 if(!city)return;$('city-district').textContent=cityDistrict(x,z);
 const p=nearbyActivity(),dest=hubPoint(hub.destination);
 $('city-objective').textContent=pursuit?'POLICE PURSUIT':city.route?city.route.name:p?p.name:dest?'GPS · '+dest.name:'EXPLORE THE CITY';
 $('city-target').textContent=pursuit?'SAFEHOUSES LOCKED':city.competition?((city.route.laps===2?'LAP '+Math.min(2,1+Math.floor(city.competition.player.distance/(city.route.path.length/2)))+' / 2 · ':'')+Math.max(0,Math.round(city.route.path.length-city.competition.player.distance))+' m LEFT'):city.route?'TARGET '+format(city.route.target)+' · '+Math.max(0,Math.round(city.route.path.length-city.routeProgress))+' m LEFT':p?p.kind==='boss'&&!careerReady(LADDER[p.bossIndex],stats)?'MILESTONES REQUIRED':'STOPPED · TAP ENTER':dest?Math.round(gps.distance)+' m · BLUE ROUTE':'TAP MAP FOR GPS';
 if(city.competition)$('rank').textContent=cityRaceOrder(cityRaceEntries()).findIndex(e=>e.id===0)+1;
 $('safehouse').disabled=!p;$('safehouse').textContent=p&&p.kind!=='garage'?'▶':'⌂';$('safehouse').setAttribute('aria-label',p?'Enter '+p.name:'Stop near a destination');$('safehouse').title=p?'Enter '+p.name:'Stop near a destination';
}
function resumeCity(){screen='playing';running=true;clear();lastFrame=performance.now();refreshGPS();updateCityHUD()}
function enterActivity(){
 if(!running||mode!=='city')return;const p=nearbyActivity();if(!p)return;
 if(p.kind==='garage'){
  saveCityPosition();running=false;clear();screen='garage';garageFromCity=true;garageView=garage.selected;
  $('garage-back').textContent='‹ CITY';$('garage').classList.remove('hidden');document.body.classList.add('garage-open');renderGarage();return
 }
 if(p.kind==='boss'){
  const r=CITY_BOSSES[p.bossIndex];
  if(!bossRouteAllowed(r,career,stats)){message('COMPLETE BLACKLIST MILESTONES FIRST',2);return}
  saveCityPosition();running=false;clear();screen='city-event';
  $('city-event-title').textContent=r.name;$('city-event-info').textContent=r.title+' · '+Math.round(r.path.length)+' m · '+(r.laps===2?'2 laps':'Sprint');
  $('city-event-race').textContent='CHALLENGE RIVAL';$('city-event-race-info').textContent='Head-to-head · '+money(r.prize)+' for victory';
  $('city-event-time').hidden=true;$('city-event-time-info').hidden=true;
  $('city-event-race').onclick=()=>{if(screen==='city-event'){selectDestination(null);startMode('city',null,r.id)}};
  $('city-event').classList.remove('hidden');return
 }
 const route=CITY_ROUTES.find(r=>r.id===p.id);if(!route)return;
 $('city-event-race').textContent='STREET RACE';$('city-event-time').hidden=false;$('city-event-time-info').hidden=false;
 saveCityPosition();running=false;clear();screen='city-event';$('city-event-title').textContent=route.name;
 $('city-event-info').textContent=Math.round(route.path.length)+' m · '+(route.id==='parkland'?'2-lap circuit race':'point-to-point sprint');
 $('city-event-time-info').textContent='Target '+format(route.target)+' · $'+route.prize+' first clear';
 $('city-event-race-info').textContent='3 rivals · '+difficulty+' · $'+cityRacePay(route,1,difficulty)+' first place';
 $('city-event-race').onclick=()=>beginCityEvent(route,true);$('city-event-time').onclick=()=>beginCityEvent(route,false);
 $('city-event').classList.remove('hidden');
}
$('city-event-cancel').onclick=()=>{if(screen==='city-event'){$('city-event').classList.add('hidden');resumeCity()}};
function beginCityEvent(base,competitive){
 if(screen!=='city-event')return;
 if(hub.destination===base.id)selectDestination(null);
 city.route=competitive?CITY_COMPETITIVE.find(r=>r.id===base.id):base;city.index=1;city.clock=0;city.settled=false;city.contact=0;city.competition=null;city.finishLine=cityLine(city.route.path,city.route.path.length);city.routeProgress=0;elapsed=0;
 $('city-event').classList.add('hidden');setPlayerPose(cityRouteStart(city.route));
 hidePolice();for(const m of hubMarkers)m.visible=false;if(competitive)setupCityRace(city.route);
 hudMode();showRaceLines(city.route);updateCheckpoint();resumeCity();if(!competitive)message(base.name.toUpperCase(),2)
}
function continueCityAfterRoute(){
 if(mode!=='city'||!city?.route||!city.settled)return;
 city.route=null;city.competition=null;city.finishLine=null;city.routeProgress=0;city.index=1;city.settled=false;city.clock=0;elapsed=0;city.contact=0;for(const b of bots)b.model.visible=false;for(const c of traffic)c.model.visible=true;startCityPatrols(8);hudMode();
 $('city-results').classList.add('hidden');syncHubMarkers();hideRaceLines();updateCheckpoint();saveCityPosition();resumeCity();message('FREE ROAM',1.2)
}
function setCityCopPose(c,p){
 c.pose=p;c.model.position.set(p.x,.025,p.z);c.model.rotation.y=p.heading;
}
function startCityPatrols(grace=6){
 hidePolice();city.patrolGrace=grace;city.detect=0;
 const loops=[2,1,4]; // west, downtown, industrial
 for(let i=0;i<3;i++){
  const c=cops[i],path=trafficPaths[loops[i]];
  c.patrolPath=path;c.patrolD=path.length*[.12,.46,.72][i];c.speed=13+i;
  c.active=false;c.model.visible=true;c.r.material=lightOff;c.b.material=lightOff;
  setCityCopPose(c,cityPose(path,c.patrolD,-3.2))
 }
}
function updateCityPatrols(dt){
 city.patrolGrace=Math.max(0,city.patrolGrace-dt);let nearest=null,dist=Infinity;
 for(const c of cops){
  if(!c.model.visible||!c.patrolPath)continue;
  c.patrolD=mod(c.patrolD+c.speed*dt,c.patrolPath.length);
  setCityCopPose(c,cityPose(c.patrolPath,c.patrolD,-3.2));
  const d=Math.hypot(x-c.pose.x,z-c.pose.z);if(d<dist){dist=d;nearest=c}
 }
 city.detect=cityPoliceDetection(city.detect,dt,dist,v,city.patrolGrace);
 if(city.detect>=.55&&nearest)beginCityPursuit(nearest)
}
function activateCityCop(c,p,speed=0){
 c.active=true;c.model.visible=true;c.patrolPath=null;c.chasePath=null;c.chaseD=0;c.replan=0;c.speed=speed;
 setCityCopPose(c,p);c.r.material=lightRed;c.b.material=lightBlue
}
function addCityCop(c){
 const p=cityPoliceSpawn(x,z,heading,c.id);if(!p)return false;
 if(cops.some(a=>a!==c&&a.active&&a.pose&&Math.hypot(p.x-a.pose.x,p.z-a.pose.z)<7))return false;
 activateCityCop(c,p,12);return true
}
function beginCityPursuit(officer){
 if(pursuit||city.route)return;
 saveCityPosition();
 const initial=officer?{...officer.pose}:null,speed=officer?.speed||0;
 hidePolice();
 pursuit={clock:0,heat:1,bounty:0,bust:0,evade:0,cooldown:0,phase:'chase',settled:false,contact:0,block:null,nextBlock:80,reinforce:0};
 if(initial)activateCityCop(cops[0],initial,speed);
 else if(!addCityCop(cops[0])){
  const q=streetProjection(x,z),p=cityPose(q.e,Math.max(0,q.d-35),0,false);activateCityCop(cops[0],p,8)
 }
 $('pursuit-again').textContent='CONTINUE FREE ROAM';hudMode();message('POLICE PURSUIT STARTED',2.5);updatePursuitHUD()
}
function updateCityPolice(dt){
 const p=pursuit;p.clock+=dt;elapsed=p.clock;p.contact=Math.max(0,p.contact-dt);
 const h=heatAt(p.clock);if(h>p.heat){p.heat=h;message('HEAT '+h,1.7)}
 p.reinforce-=dt;
 if(p.phase==='chase'&&p.evade===0&&p.reinforce<=0){
  const need=HEAT_COUNTS[p.heat-1],active=cops.filter(c=>c.active).length;
  if(active<need){const c=cops.find(c=>!c.active);if(c)addCityCop(c)}
  p.reinforce=2
 }
 for(const c of cops){
  if(!c.active)continue;
  c.replan-=dt;
  if(c.replan<=0){
   // Plan along actual roads to a projected player position. No teleporting
   // or cutting across buildings; keep the start of each path at the cruiser.
   c.chasePath=cityPoliceRoute(c.pose,{x,z});c.chaseD=0;c.replan=.85+c.id*.11
  }
  const path=c.chasePath,remaining=path?path.length-c.chaseD:0;
  const near=Math.hypot(x-c.pose.x,z-c.pose.z);
  let target=path?cityBotPace(path,c.chaseD,CITY_POLICE_SPEEDS[p.heat-1]):0;
  target=Math.min(target,Math.sqrt(Math.max(0,2*13*Math.max(0,remaining-2))));
  if(near<12)target=Math.min(target,Math.max(2,Math.abs(v)+near*.5));
  if(p.phase==='cooldown')target*=.6;
  c.speed+=clamp(target-c.speed,-18*dt,11*dt);
  if(path&&remaining>.01){
   c.chaseD=Math.min(path.length,c.chaseD+c.speed*dt);
   setCityCopPose(c,cityPose(path,c.chaseD,0,false))
  }
  const flash=Math.floor(p.clock*7+c.id)%2;c.r.material=flash?lightRed:lightOff;c.b.material=flash?lightOff:lightBlue
 }
 if(p.heat>=4&&p.phase==='chase'&&!p.block&&p.clock>=p.nextBlock){
  const q=cityRoadblockPose(x,z,heading);
  if(q){p.block={pose:q,age:0};barrier.position.set(q.x,.025,q.z);barrier.rotation.y=q.heading;barrier.visible=true;message('ROADBLOCK AHEAD',2)}
  else p.nextBlock=p.clock+3
 }
 if(p.block){p.block.age+=dt;if(p.block.age>20){p.block=null;barrier.visible=false;p.nextBlock=p.clock+12}}
}
function finishCityPoliceStep(dt){
 const p=pursuit;if(!p||p.settled)return;
 const near=Math.min(...cops.filter(c=>c.active&&c.pose).map(c=>Math.hypot(x-c.pose.x,z-c.pose.z)));
 if(p.phase==='chase'&&Math.abs(v)>5)p.bounty+=dt*25*p.heat;
 const result=pursuitMeters(p,dt,near,Math.abs(v));
 if(result)finishPursuit(result==='escaped')
}
function continueCityPursuit(){
 if(mode!=='city'||!pursuit?.settled)return;
 const escaped=city.pursuitEscaped;
 pursuit=null;hidePolice();$('pursuit-results').classList.add('hidden');
 if(!escaped)setPlayerPose(HUB_DEFAULT);
 city.clock=0;elapsed=0;startCityPatrols(12);hudMode();saveCityPosition();resumeCity();
 message(escaped?'FREE ROAM · BOUNTY BANKED':'RETURNED TO WEST GARAGE',2)
}
function cityCollision(dt,oldX,oldZ){
 city.contact=Math.max(0,city.contact-dt);
 if(Math.abs(x)>CITY_LIMIT||Math.abs(z)>CITY_LIMIT||cityObstacles.some(b=>Math.abs(x-b.x)<b.w&&Math.abs(z-b.z)<b.d)){x=oldX;z=oldZ;v*=.2;if(city.contact<=0){message('CONTACT',.6);city.contact=.5}}
 for(const c of traffic){if(!c.model.visible||!c.pose)continue;const dx=x-c.pose.x,dz=z-c.pose.z;if(Math.hypot(dx,dz)<3.3){x=oldX;z=oldZ;if(city.contact<=0){v*=.55;city.contact=.6;message('TRAFFIC CONTACT',.7)}}}
}
function cityActiveRivals(){return city.route?.boss?bots.slice(0,1):bots}
function cityRaceEntries(){return [city.competition.player,...cityActiveRivals()]}
function gridPose(path,d,lane){const p=cityPose(path,Math.max(0,d),lane,false);if(d<0){p.x+=Math.sin(p.heading)*d;p.z+=Math.cos(p.heading)*d}return p}
function placeCityBot(b){
 const route=city.route,p=gridPose(route.path,b.distance,b.lane);b.pose=p;b.model.position.set(p.x,.025,p.z);b.model.rotation.y=p.heading;
}
function setupCityRace(route){
 city.competition={player:{id:0,name:'YOU',distance:-10,finish:null},countdown:3,difficulty,collision:0,place:route.boss?2:4,finishLine:cityLine(route.path,route.path.length)};
 setPlayerPose(gridPose(route.path,-10,3.2));
 bots.forEach((b,i)=>{b.name=route.boss&&i===0?route.boss.name:RIVALS[i].name;b.pace=route.boss?1:RIVALS[i].pace;b.bodyMat.color.setHex(route.boss&&i===0?route.boss.color:RIVALS[i].color);b.distance=[-3,-3,-10][i];b.lane=[-3.2,3.2,-3.2][i];b.speed=0;b.finish=null;b.cooldown=0;b.model.visible=!route.boss||i===0;placeCityBot(b)});
 for(const c of traffic)c.model.visible=false;
 $('rank').textContent=route.boss?'2':'4';$('notice').textContent='3';noticeTime=0
}
function cityRaceBots(dt){
 const r=city.route,c=city.competition,cfg=r.boss?{speed:r.boss.speed,accel:r.boss.accel}:CITY_RACE_CONFIG[c.difficulty];
 for(const b of cityActiveRivals()){
  if(b.finish!==null){b.model.visible=false;continue}
  b.cooldown=Math.max(0,b.cooldown-dt);
  let target=cityBotPace(r.path,b.distance,cfg.speed*b.pace);
  const near=cityActiveRivals().filter(a=>a!==b&&a.finish===null&&a.distance>b.distance&&a.distance-b.distance<20&&Math.abs(a.lane-b.lane)<2.5).sort((a,z)=>a.distance-z.distance)[0];
  if(near)target=Math.min(target,Math.max(0,near.speed+(near.distance-b.distance-5)*.6));
  if(b.cooldown>0)target*=.75;
  b.speed+=clamp(target-b.speed,-20*dt,cfg.accel*dt);
  const old=b.distance;b.distance=Math.min(r.path.length,b.distance+b.speed*dt);
  const t=crossFinish(old,b.distance,r.path.length,city.clock,dt);if(t!==null){b.finish=t;b.model.visible=false}else placeCityBot(b)
 }
}
function cityRaceContact(dt){
 const c=city.competition;c.collision=Math.max(0,c.collision-dt);
 for(const b of bots){
  if(!b.model.visible||!b.pose)continue;
  const dx=x-b.pose.x,dz=z-b.pose.z,fx=Math.sin(b.pose.heading),fz=Math.cos(b.pose.heading),a=dx*fx+dz*fz,l=dx*fz-dz*fx;
  if(Math.abs(a)>=3.9||Math.abs(l)>=2.05)continue;
  if(3.9-Math.abs(a)<2.05-Math.abs(l)){const s=a>=0?1:-1;x+=fx*s*(3.95-Math.abs(a));z+=fz*s*(3.95-Math.abs(a))}
  else{const s=l>=0?1:-1;x+=fz*s*(2.1-Math.abs(l));z-=fx*s*(2.1-Math.abs(l))}
  if(c.collision<=0){v*=.76;b.speed*=.9;b.cooldown=.35;c.collision=.45;message('RIVAL CONTACT',.7)}
 }
}
function renderCityStandings(){
 $('city-standings').replaceChildren();
 for(const [i,e] of cityRaceOrder(cityRaceEntries()).entries()){
  const row=document.createElement('div');row.className='result-row'+(e.id===0?' you':'');
  const a=document.createElement('span'),b=document.createElement('strong'),t=document.createElement('span');
  a.textContent=i+1;b.textContent=e.name;t.textContent=e.finish!==null?format(e.finish):'Behind';row.append(a,b,t);$('city-standings').append(row)
 }
}

function finishCityRoute(){
 if(city.settled)return;city.settled=true;const r=city.route,c=city.competition;let reward,headline,note;
 if(c){
  c.player.finish=city.clock;c.player.distance=r.path.length;c.place=cityRaceOrder(cityRaceEntries()).findIndex(e=>e.id===0)+1;
  if(r.boss){
   reward=0;headline='RIVAL WINS';note='Try again when ready';
   if(c.place===1&&bossWin(career,r.bossIndex)){
    reward=r.boss.prize;saveCareer();headline=career.cleared===15?'MOST HUNTED':'RIVAL DEFEATED';
    note=({3:'Venom X unlocked in garage',8:'Tempest R unlocked in garage',15:'Sovereign awarded!'})[career.cleared]||'Next Blacklist rival unlocked';
    if(career.cleared===15&&!garage.owned.sovereign)garage.owned.sovereign=newCarRecord(carById('sovereign'));
    if(hub.destination===r.id){hub.destination=null;persistHub()}
   }
  }else{
   reward=cityRacePay(r,c.place,c.difficulty);headline=['','1ST PLACE','2ND PLACE','3RD PLACE','4TH PLACE'][c.place];
   if(c.place===1){stats.wins++;saveStats()}note=c.place===1?'Race win counts toward Blacklist':'Race reward banked'
  }
  renderCityStandings()
 }else{
  const old=cityRecords[r.id];reward=cityReward(r,city.clock,old!==undefined&&old<=r.target);
  if(old===undefined||city.clock<old){cityRecords[r.id]=city.clock;save('mh-city-records-v3',JSON.stringify(cityRecords))}
  headline=city.clock<=r.target?'TARGET BEATEN':'ROUTE COMPLETE';note=reward?'First target clear · reward banked':city.clock>r.target?'Beat the target to earn the prize':'Target prize already collected'
 }
 cash+=reward;persistGarage();showCash();showStats();running=false;screen='city-results';clear();v=0;boosting=false;for(const f of boostFlames)f.visible=false;checkpointMarker.visible=false;$('notice').textContent='';
 $('city-again').hidden=!!r.boss&&career.cleared>r.bossIndex;$('city-again').textContent=r.boss?'RETRY RIVAL':'RETRY ROUTE';$('city-standings').hidden=!c;$('city-finish').textContent=headline;$('city-finish-time').textContent=format(city.clock)+(c?'':' / '+format(r.target));$('city-reward').textContent=reward?'+$'+reward:'$0';$('city-result-note').textContent=note;$('city-results').classList.remove('hidden')
}
function cityStep(dt){
 const comp=city.competition;if(comp&&comp.countdown>0){comp.countdown=Math.max(0,comp.countdown-dt);$('notice').textContent=comp.countdown>0?String(Math.ceil(comp.countdown)):'GO!';if(!comp.countdown)message('GO!',.9);return}
 city.clock+=dt;elapsed=city.clock;if(comp)cityRaceBots(dt);else for(const c of traffic){c.distance=mod(c.distance+c.dir*c.speed*dt,c.path.length);putTraffic(c)}
 if(!city.route){if(pursuit)updateCityPolice(dt);else updateCityPatrols(dt)}
 const prevX=x,prevZ=z;step(dt);if(pursuit&&!city.route){finishCityPoliceStep(dt);if(!running)return}if(city.route){city.routeProgress=cityPlayerProgress(city.route,city.index,x,z);if(comp)comp.player.distance=city.routeProgress}
 if(!city.route){gpsTick+=dt;hubSaveTick+=dt;if(gpsTick>.25)refreshGPS();if(hubSaveTick>=2){hubSaveTick=0;saveCityPosition()}}
 if(city.route){
  const last=city.index===city.route.points.length-1;
  if(last){
   if(crossedCityLine(city.finishLine,prevX,prevZ,x,z)){city.index++;finishCityRoute();return}
  }else if((comp&&city.route.laps===2&&city.index===(city.route.points.length-1)/2)?crossedCityLine(city.finishLine,prevX,prevZ,x,z):cityCheckpoint(city.route,city.index,x,z)){
   const lapLine=comp&&city.route.laps===2&&city.index===(city.route.points.length-1)/2;
   if(!lapLine||crossedCityLine(city.finishLine,prevX,prevZ,x,z)){const split=comp?0:citySplitNumber(city.route,city.index);city.index++;if(lapLine)message('LAP 2 / 2',1.4);else if(split)message('SPLIT '+split+' · '+format(city.clock),1.7)}
  }
 }
}
function drawHubMap(c,canvas,large=false){
 const s=large?Math.min((canvas.width-64)/1000,(canvas.height-56)/930):.24,cx=canvas.width/2,cy=canvas.height/2;
 c.clearRect(0,0,canvas.width,canvas.height);c.lineCap='round';c.lineJoin='round';c.save();if(!large){c.translate(cx,cy);c.rotate(headingUpAngle(heading));c.translate(-cx-x*s,-cy-z*s)}
 if(large){c.fillStyle='#182129';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#254859';c.fillRect(cx+485*s,0,canvas.width,canvas.height)}
 const line=points=>{if(!points.length)return;c.beginPath();points.forEach((p,i)=>i?c.lineTo(cx+p.x*s,cy+p.z*s):c.moveTo(cx+p.x*s,cy+p.z*s));c.stroke()};
 c.strokeStyle='#aab7c1';c.lineWidth=large?6:2;
 for(const e of CITY_EDGES){c.lineWidth=large?(e.w>12?5:2.8):(e.w>12?2.7:1.5);line(e.points.map(p=>({x:p[0],z:p[1]})))}
 if(large){c.font='bold 11px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#a9b6bf';for(const d of CITY_DISTRICTS)c.fillText(d.name.toUpperCase(),cx+d.x*s,cy+d.z*s-15)}
 if(city.route){const r=city.route,at=(city.index-1)*r.path.length/(r.points.length-1);c.strokeStyle='#866b3e';c.lineWidth=large?4:2.8;line(r.path.points.map(p=>({x:p[0],z:p[1]})));c.strokeStyle='#f6b34e';line(r.path.points.filter((p,i)=>r.path.cum[i]>=at).map(p=>({x:p[0],z:p[1]})))}
 else if(hub.destination){c.strokeStyle='#72caff';c.lineWidth=large?5:2.8;line(gps.points)}
 for(const p of availableHubPoints()){c.fillStyle=p.kind==='garage'?'#61d9ac':p.kind==='boss'?'#b48aef':'#f6b34e';const px=cx+p.x*s,py=cy+p.z*s;
  if(large){c.beginPath();c.arc(px,py,10,0,Math.PI*2);c.fill();c.fillStyle='#162027';c.font='bold 12px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(p.kind==='garage'?'G':p.kind==='boss'?'B':'R',px,py);if(p.id===hub.destination){c.strokeStyle='#75d4ff';c.lineWidth=3;c.beginPath();c.arc(px,py,14,0,Math.PI*2);c.stroke()}}
  else{c.fillRect(px-2,py-2,4,4)}
 }
 for(const car of traffic){if(!car.model.visible||!car.pose)continue;c.fillStyle='#bcc1c6';c.fillRect(cx+car.pose.x*s-1,cy+car.pose.z*s-1,large?4:2,large?4:2)}
 if(!city.route){for(const cop of cops){if(!cop.model.visible||!cop.pose)continue;const px=cx+cop.pose.x*s,py=cy+cop.pose.z*s;c.fillStyle=cop.active?'#ff5858':'#81aaff';c.beginPath();c.arc(px,py,large?5:3,0,Math.PI*2);c.fill()}if(pursuit?.block){const p=pursuit.block.pose;c.fillStyle='#ff9f47';c.fillRect(cx+p.x*s-3,cy+p.z*s-3,6,6)}}
 if(city.competition){for(const b of bots){if(!b.model.visible||!b.pose)continue;c.fillStyle=b.hex||'#f29566';c.beginPath();c.arc(cx+b.pose.x*s,cy+b.pose.z*s,large?5:3,0,Math.PI*2);c.fill()}}
 if(city.route){
  const r=city.route;
  const finish=r.points.at(-1),px=cx+finish[0]*s,py=cy+finish[1]*s,k=large?4:2.5;
  for(let i=0;i<2;i++)for(let j=0;j<2;j++){c.fillStyle=(i+j)%2?'#25292e':'#ffffff';c.fillRect(px+(i-1)*k,py+(j-1)*k,k,k)}
 }
 c.restore();c.save();c.translate(large?cx+x*s:cx,large?cy+z*s:cy);if(large)c.rotate(Math.PI-heading);c.beginPath();const k=large?1.8:1;c.moveTo(0,-6*k);c.lineTo(-3.5*k,3*k);c.lineTo(3.5*k,3*k);c.closePath();c.fillStyle='#75d4ff';c.fill();c.restore();
 return{s,cx,cy}
}
function drawCityMap(){drawHubMap(ctx,map)}
const fullMap=$('full-city-map'),fullCtx=fullMap.getContext('2d');
let fullTransform=null;
function renderFullMap(){
 refreshGPS();fullTransform=drawHubMap(fullCtx,fullMap,true);
 $('map-location').textContent=cityDistrict(x,z);
 $('map-destination').textContent=pursuit?'ACTIVE PURSUIT · SAFEHOUSES LOCKED':city.route?(city.competition?'Street race active':'Timed route active'):hubPoint(hub.destination)?'GPS: '+hubPoint(hub.destination).name+' · '+Math.round(gps.distance)+' m':'Select a destination';
 $('map-clear').disabled=!!city.route||!hub.destination;
 $('map-destinations').replaceChildren();
 for(const p of availableHubPoints()){const b=document.createElement('button');b.className='map-destination'+(hub.destination===p.id?' selected':'');b.textContent=(p.kind==='garage'?'G · ':p.kind==='boss'?'B · ':'R · ')+p.name;b.disabled=!!city.route;b.onclick=()=>{selectDestination(p.id);renderFullMap()};$('map-destinations').append(b)}
}
function openFullMap(){if(!running||mode!=='city')return;saveCityPosition();running=false;clear();screen='city-map';$('city-map').classList.remove('hidden');document.body.classList.add('garage-open');renderFullMap()}
$('map-open').onclick=openFullMap;$('map-close').onclick=()=>{if(screen!=='city-map')return;$('city-map').classList.add('hidden');document.body.classList.remove('garage-open');resumeCity()};
$('map-clear').onclick=()=>{selectDestination(null);renderFullMap()};
fullMap.addEventListener('click',e=>{if(screen!=='city-map'||city.route||!fullTransform)return;const rect=fullMap.getBoundingClientRect(),px=(e.clientX-rect.left)*fullMap.width/rect.width,py=(e.clientY-rect.top)*fullMap.height/rect.height;
 const {s,cx,cy}=fullTransform,p=nearestActivePoint((px-cx)/s,(py-cy)/s);if(Math.hypot(px-(cx+p.x*s),py-(cy+p.z*s))<24){selectDestination(p.id);renderFullMap()}});
let cityMenuFromCareer=false;
function openCityMenu(fromCareer=false){
 fromCareer=fromCareer===true;
 if(running||screen!==(fromCareer?'career':'menu'))return;
 cityMenuFromCareer=fromCareer;screen='city-menu';
 $('menu').classList.add('hidden');$('career').classList.add('hidden');$('city-menu').classList.remove('hidden');
 document.body.classList.add('garage-open');
 $('city-back').textContent=fromCareer?'‹ BLACKLIST':'‹ MENU';
 $('city-menu-title').textContent=fromCareer?'CAREER RACES':'ROCKRIDGE CITY';
 $('city-menu-help').textContent=fromCareer?'Win any of these city races to advance your Blacklist milestones.':'Six districts, sweeping roads and a perimeter highway. Green markers are garages.';
 $('city-free').hidden=fromCareer;
 $('city-menu-kicker').textContent=fromCareer?'CHOOSE A STREET RACE':'CITY EVENTS';
 $('city-route-list').replaceChildren();
 for(const r of CITY_ROUTES){
  const b=document.createElement('button');b.className='city-route city-race-choice';
  const a=document.createElement('strong'),d=document.createElement('small');
  a.textContent=r.name;d.textContent='STREET RACE · '+(r.id==='parkland'?'2 LAPS':'SPRINT')+' · $'+cityRacePay(r,1,difficulty);
  b.append(a,d);b.onclick=()=>startMode('city',null,'race:'+r.id);
  if(fromCareer){$('city-route-list').append(b);continue}
  const timed=document.createElement('button');timed.className='city-route';
  const label=document.createElement('strong'),detail=document.createElement('small');
  label.textContent='TIME TRIAL';detail.textContent=format(r.target)+(cityRecords[r.id]?' · Best '+format(cityRecords[r.id]):'');
  timed.append(label,detail);timed.onclick=()=>startMode('city',null,r.id);
  const group=document.createElement('div');group.className='city-route-pair';group.append(b,timed);$('city-route-list').append(group)
 }
 $('city-menu').scrollTop=0
}
$('city-open').onclick=()=>openCityMenu(false);$('city-back').onclick=()=>{const back=cityMenuFromCareer;showMenu();if(back)openCareer()};$('city-free').onclick=()=>startMode('city');$('safehouse').onclick=enterActivity;$('city-again').onclick=()=>startMode('city',null,eventToken(city?.route));$('city-return').onclick=continueCityAfterRoute;

function step(dt){const braking=input.brake,gas=(input.gas||input.boost||$('auto').checked)&&!braking,turn=(input.right?1:0)-(input.left?1:0);
const oldX=x,oldZ=z;let n=mode==='city'?null:nearest(x,z);off=mode==='city'?!cityRoad(x,z):Math.abs(n.offset)>W;boosting=input.boost&&gas&&nitro>.003&&v>8&&!off;
if(boosting)nitro=Math.max(0,nitro-dt*.23/driveSpec.boostTime);else if(!input.boost)nitro=Math.min(1,nitro+dt*.055);
const max=driveSpec.top+(boosting?driveSpec.boost:0);const accel=gas?(driveSpec.accel*(1-Math.min(Math.abs(v)/max,.95))+(boosting?driveSpec.boostAccel:0)):0;
v=nextDriveSpeed(v,dt,braking,gas,max,accel,driveSpec.grip,off,driveSpec.top+driveSpec.boost);
steer+=(turn-steer)*(1-Math.exp(-dt*8));const turnRate=driveSpec.grip*(.2+1.45/(1+Math.abs(v)*.035))*clamp(Math.abs(v)/3,0,1);heading=wrap(heading-steer*turnRate*dt*steeringDirection(v));
x+=Math.sin(heading)*v*dt;z+=Math.cos(heading)*v*dt;if(mode==='city'){cityCollision(dt,oldX,oldZ);if(city.competition)cityRaceContact(dt);else if(pursuit)pursuitContact(dt)}else n=nearest(x,z);
if(mode==='race'){collideBots(dt);n=nearest(x,z)}else if(mode==='pursuit'){pursuitContact(dt);n=nearest(x,z)}
if(mode!=='city'&&Math.abs(n.offset)>W+6){const limit=Math.sign(n.offset)*(W+6);x=n.p.x+n.p.nx*limit;z=n.p.z+n.p.nz*limit;v*=.52;lapValid=false;message(mode==='pursuit'?'OFF ROAD':'OFF COURSE · LAP INVALID',1.5)}
if(mode==='race'){
 const current=trackDistance(samples,roadLength,x,z,n.index),delta=signedDelta(current,race.lastTrack,roadLength),previous=race.player.distance;
 if(Math.abs(delta)<roadLength/8)race.player.distance+=delta;
 race.lastTrack=current;lap=Math.max(1,Math.min(RACE_LAPS,Math.floor(Math.max(0,race.player.distance)/roadLength)+1));$('lap').textContent=lap;
 const t=crossFinish(previous,race.player.distance,roadLength*RACE_LAPS,race.clock,dt);
 if(t!==null){race.player.finish=t;elapsed=t;car.position.set(x,.025,z);car.rotation.y=heading;finishRace();return}
 $('rank').textContent=raceRank(raceEntries()).findIndex(e=>e.id===0)+1;
 if(delta<-.2&&noticeTime<=0)message('WRONG WAY',.8)
}else if(mode==='trial'){
let delta=n.index-lastIndex;if(delta>N/2)delta-=N;if(delta< -N/2)delta+=N;
if(Math.abs(delta)<N/8)progress+=delta;lastIndex=n.index;elapsed+=dt;
if(progress>=N&&n.index<12){const t=elapsed;if(lapValid&&(!best||t<best)){best=t;save('mh-best',best);message('NEW BEST · '+format(t),3)}else message((lapValid?'LAP ':'INVALID LAP · ')+format(t),2.5);lap++;progress-=N;elapsed=0;lapValid=true;$('lap').textContent=lap}
if(progress< -15&&noticeTime<=0)message('WRONG WAY',.8);
}
car.position.set(x,.025,z);car.rotation.y=heading;for(const w of wheels)w.rotation.x+=v*dt/.36;for(const w of frontWheels)w.rotation.y=-steer*.35;for(const f of boostFlames)f.visible=boosting;
if(noticeTime>0){noticeTime-=dt;if(noticeTime<=0)$('notice').textContent=''}
}
const map=$('map'),ctx=map.getContext('2d');function drawMap(){if(mode==='city'&&city){drawCityMap();return}const s=.27,cx=map.width/2,cy=map.height/2;ctx.clearRect(0,0,map.width,map.height);ctx.lineJoin='round';ctx.lineCap='round';ctx.save();ctx.translate(cx,cy);ctx.rotate(headingUpAngle(heading));ctx.translate(-cx-x*s,-cy-z*s);ctx.beginPath();samples.forEach((p,i)=>i?ctx.lineTo(cx+p.x*s,cy+p.z*s):ctx.moveTo(cx+p.x*s,cy+p.z*s));ctx.closePath();ctx.strokeStyle='#66737b';ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle='#b9c3c8';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#f6b34e';ctx.fillRect(cx+samples[0].x*s-2,cy+samples[0].z*s-2,4,4);if(mode==='race'&&race)for(const b of bots){if(!b.model.visible||!b.pose)continue;ctx.beginPath();ctx.arc(cx+b.pose.x*s,cy+b.pose.z*s,3,0,Math.PI*2);ctx.fillStyle=b.hex;ctx.fill()}
if(mode==='pursuit'&&pursuit){for(const c of cops){if(!c.active||!c.pose)continue;ctx.fillStyle='#ff5555';ctx.beginPath();ctx.arc(cx+c.pose.x*s,cy+c.pose.z*s,3,0,Math.PI*2);ctx.fill()}if(pursuit.block){ctx.fillStyle='#ffa644';ctx.fillRect(cx+pursuit.block.pose.x*s-3,cy+pursuit.block.pose.z*s-3,6,6)}}
ctx.restore();ctx.save();ctx.translate(cx,cy);ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(-3.5,3);ctx.lineTo(3.5,3);ctx.closePath();ctx.fillStyle='#75d4ff';ctx.fill();ctx.restore()}
// Locked chase camera: no world-space lag, so even a sharp turn or
// off-road correction cannot leave the car behind or outside the frame.
let cameraSpeed=0;
function updateChaseCamera(dt){
 cameraSpeed+=(Math.max(v,0)-cameraSpeed)*(1-Math.exp(-dt*5));
 const distance=9.5+cameraSpeed*.024,height=4.8+cameraSpeed*.014;
 const fx=Math.sin(heading),fz=Math.cos(heading);
 camera.position.set(x-fx*distance,height,z-fz*distance);
 camera.lookAt(x+fx*4,1.2,z+fz*4);
 // Identical relative view, but expressed in local coordinates to keep the
 // player in a fixed lower-center screen position for every world heading.
 playerCamera.position.set(0,height,-distance);
 playerCamera.lookAt(0,1.2,4);
 car.position.set(0,.025,0);car.rotation.y=0;car.visible=true;
 shadow.position.set(x,.15,z);shadow.rotation.set(-Math.PI/2,0,heading);
 playerSun.position.set(-90*Math.cos(heading)-45*Math.sin(heading),130,-90*Math.sin(heading)+45*Math.cos(heading));
 const fov=62+cameraSpeed*.09;
 if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix()}
 if(Math.abs(playerCamera.fov-fov)>.01){playerCamera.fov=fov;playerCamera.updateProjectionMatrix()}
}
let lastFrame=performance.now();
function frame(now){requestAnimationFrame(frame);resizeGame();const dt=Math.min((now-lastFrame)/1000,.05);lastFrame=now;if(running){let remain=dt;while(remain>0&&running){const h=Math.min(remain,1/90);if(mode==='race')raceStep(h);else if(mode==='pursuit')pursuitStep(h);else if(mode==='city')cityStep(h);else step(h);remain-=h}}else if(screen==='results'&&race&&activeRivals().some(b=>b.finish===null)){let remain=dt*4;while(remain>0){const h=Math.min(remain,1/45);race.clock+=h;updateBots(h,false);remain-=h}renderResults()}updateChaseCamera(dt);if(pursuit)updatePursuitHUD();if(mode==='city')updateCityHUD();$('mph').textContent=(v<-.1?'R ':'')+Math.round(Math.abs(v)*2.23694);$('time').textContent=format(elapsed);$('best').textContent=best?format(best):'--:--.--';$('surface').textContent=off?'OFF ROAD':'ASPHALT';$('nitro').style.width=(nitro*100)+'%';drawMap();renderer.clear(true,true,true);renderer.render(scene,camera);renderer.clearDepth();renderer.render(playerScene,playerCamera)}
// CSS owns the canvas's display dimensions; Three.js owns its pixel buffer.
// Synchronize both cameras to the actual world element, not stale window sizes.
const world=$('world'),canvas=renderer.domElement;
canvas.style.removeProperty('width');canvas.style.removeProperty('height');
let renderedWidth=0,renderedHeight=0,renderedDpr=0;
function resizeGame(){
 const w=world.clientWidth,h=world.clientHeight,dpr=Math.min(window.devicePixelRatio||1,1.6);
 if(!w||!h)return;
 if(w===renderedWidth&&h===renderedHeight&&dpr===renderedDpr)return;
 if(dpr!==renderedDpr)renderer.setPixelRatio(dpr);
 renderer.setSize(w,h,false);
 renderer.setViewport(0,0,w,h);
 renderer.setScissorTest(false);
 for(const cam of [camera,playerCamera]){cam.aspect=w/h;cam.updateProjectionMatrix()}
 renderedWidth=w;renderedHeight=h;renderedDpr=dpr;
}
addEventListener('resize',resizeGame);
if(window.visualViewport)window.visualViewport.addEventListener('resize',resizeGame);
if(typeof ResizeObserver!=='undefined')new ResizeObserver(resizeGame).observe(world);
resizeGame();
showMenu();$('start').disabled=false;$('trial').disabled=false;$('pursuit-start').disabled=false;$('garage-open').disabled=false;$('career-open').disabled=false;$('city-open').disabled=false;$('continue-game').disabled=false;$('save-open').disabled=false;$('start').textContent='QUICK RACE · LOOP';requestAnimationFrame(frame);
}