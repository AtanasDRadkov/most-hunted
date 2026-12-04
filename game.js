const $=id=>document.getElementById(id);
const THREE_URL='https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
import(THREE_URL).then(init).catch(e=>{$('error').textContent='Could not start the 3D engine. Check your internet connection and WebGL support, then reload.';console.error(e)});
function init(T){
const scene=new T.Scene();scene.background=new T.Color(0xb6c6cb);scene.fog=new T.Fog(0xb6c6cb,130,420);
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;$('world').appendChild(renderer.domElement);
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
const car=new T.Group();scene.add(car);const paint=mat(0xc2cbd1,.27),blue=mat(0x204d79,.38),glass=mat(0x263d4a,.24),rubber=mat(0x171b20),metal=mat(0x969fa3,.32),red=new T.MeshBasicMaterial({color:0xff3025}),head=new T.MeshBasicMaterial({color:0xfff5d8});
box(1.94,.42,4.3,paint,0,.57,0,car);box(1.86,.2,4.1,paint,0,.83,0,car);box(1.95,.22,.43,dark,0,.47,-1.99,car);box(1.95,.22,.38,dark,0,.47,2.02,car);
function wedge(m){const v=[-.82,.89,-1.27,.82,.89,-1.27,-.82,.89,1.04,.82,.89,1.04,-.66,1.43,-.72,.66,1.43,-.72,-.66,1.43,.35,.66,1.43,.35];const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex([0,4,5,0,5,1,2,3,7,2,7,6,0,2,6,0,6,4,1,5,7,1,7,3,4,6,7,4,7,5]);g.computeVertexNormals();const o=new T.Mesh(g,m);m.side=T.DoubleSide;car.add(o)}wedge(glass);box(1.36,.07,1.1,paint,0,1.45,-.185,car);
for(const x of [-.36,.36]){box(.17,.012,1.2,blue,x,.938,1.52,car);box(.17,.012,.76,blue,x,.938,-1.76,car);box(.17,.012,1.05,blue,x,1.491,-.185,car)}
for(const x of [-.72,.72]){box(.41,.14,.05,red,x,.79,-2.17,car);box(.42,.13,.05,head,x,.79,2.17,car);box(.1,.28,.13,dark,x,1.02,-1.8,car)}box(1.87,.10,.39,blue,0,1.24,-1.83,car);box(.45,.16,.03,white,0,.68,-2.176,car);
const frontWheels=[],wheels=[];for(const x of [-.96,.96])for(const z of [-1.36,1.37]){const holder=new T.Group();holder.position.set(x,.35,z);car.add(holder);if(z>0)frontWheels.push(holder);const spin=new T.Group();holder.add(spin);const tire=new T.Mesh(new T.CylinderGeometry(.36,.36,.25,16),rubber);tire.rotation.z=Math.PI/2;spin.add(tire);const rim=new T.Mesh(new T.CylinderGeometry(.22,.22,.263,10),metal);rim.rotation.z=Math.PI/2;spin.add(rim);wheels.push(spin)}
const shadow=new T.Mesh(new T.PlaneGeometry(2.8,5.1),new T.MeshBasicMaterial({color:0x111111,transparent:true,opacity:.25,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.04;car.add(shadow);
const boostFlames=[];for(const x of [-.65,.65]){const f=new T.Mesh(new T.ConeGeometry(.13,.85,8),new T.MeshBasicMaterial({color:0x65cfff,transparent:true,opacity:.85}));f.rotation.x=-Math.PI/2;f.position.set(x,.38,-2.55);f.visible=false;car.add(f);boostFlames.push(f)}
const input={left:false,right:false,gas:false,brake:false,boost:false};
const keys=new Set(),pointer=new Map(),touchBank=new Map(),touchTools=new Map();
const buttons=[...document.querySelectorAll('[data-control]')];
const mapping={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',Space:'brake',ShiftLeft:'boost',ShiftRight:'boost'};
function refresh(){for(const k of Object.keys(input))input[k]=[...keys].some(c=>mapping[c]===k)||[...pointer.values()].includes(k);for(const b of buttons)b.classList.toggle('active',input[b.dataset.control])}
function clear(){keys.clear();pointer.clear();touchBank.clear();touchTools.clear();refresh()}
const bank=k=>k==='left'||k==='right'?'steer':'pedals';
const controlAt=(x,y)=>document.elementFromPoint(x,y)?.closest('[data-control]');
const toolAt=(x,y)=>document.elementFromPoint(x,y)?.closest('#reset,#pause');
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
addEventListener('keydown',e=>{if(mapping[e.code]&&running){e.preventDefault();keys.add(e.code);refresh()}if(e.code==='Escape'&&!e.repeat)pause();if(e.code==='KeyR'&&running&&!e.repeat)resetCar(true)});
addEventListener('keyup',e=>{keys.delete(e.code);refresh()});
addEventListener('blur',()=>{if(running)pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)pause()});
function read(key,fallback){try{return localStorage.getItem(key)??fallback}catch{return fallback}}
function save(key,val){try{localStorage.setItem(key,String(val))}catch{}}
$('auto').checked=read('mh-auto','0')==='1';$('auto').onchange=()=>save('mh-auto',$('auto').checked?'1':'0');
let x=0,z=0,heading=0,v=0,steer=0,nitro=1,running=false,started=false,lap=1,elapsed=0,best=Number(read('mh-best','0'))||0,progress=0,lastIndex=0,noticeTime=0,boosting=false,lapValid=true,off=false;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function format(t){const cs=Math.floor(t*100);return String(Math.floor(cs/6000)).padStart(2,'0')+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0')}
function message(s,t=2){$('notice').textContent=s;noticeTime=t}
function resetCar(full){const p=full?samples[0]:nearest(x,z).p;x=p.x;z=p.z;heading=Math.atan2(p.tx,p.tz);v=0;steer=0;nitro=1;clear();lastIndex=nearest(x,z).index;if(full){lap=1;elapsed=0;progress=0;lapValid=true;message('DRIVE!',1.5)}else{lapValid=false;message('CAR RESET · LAP INVALID',2)}car.position.set(x,0,z);car.rotation.y=heading;camera.position.set(x-Math.sin(heading)*9.5,4.8,z-Math.cos(heading)*9.5);camera.lookAt(x+Math.sin(heading)*4,1.2,z+Math.cos(heading)*4);$('lap').textContent=lap}
function pause(){if(!running)return;running=false;clear();$('subtitle').textContent='Paused · Industrial Loop';$('start').textContent='RESUME';$('menu').classList.remove('hidden')}
$('pause').onclick=pause;$('reset').onclick=()=>{if(running)resetCar(false)};
$('start').onclick=()=>{if(!started){resetCar(true);started=true}$('menu').classList.add('hidden');running=true;clear();lastFrame=performance.now()};
function step(dt){const braking=input.brake,gas=(input.gas||input.boost||$('auto').checked)&&!braking,turn=(input.right?1:0)-(input.left?1:0);
let n=nearest(x,z);off=Math.abs(n.offset)>W;boosting=input.boost&&gas&&nitro>.003&&v>8&&!off;
if(boosting)nitro=Math.max(0,nitro-dt*.23);else if(!input.boost)nitro=Math.min(1,nitro+dt*.055);
const max=boosting?78:61;const accel=gas?(13.5*(1-Math.min(Math.abs(v)/max,.95))+(boosting?7:0)):0;
if(braking){v=Math.max(0,v-dt*24)}else if(gas)v+=accel*dt;else v*=Math.exp(-dt*.26);
if(off)v*=Math.exp(-dt*1.5);if(v>max)v=Math.max(max,v-dt*8);v=clamp(v,0,78);
steer+=(turn-steer)*(1-Math.exp(-dt*8));const turnRate=(.2+1.45/(1+Math.abs(v)*.035))*clamp(Math.abs(v)/3,0,1);heading=wrap(heading-steer*turnRate*dt);
x+=Math.sin(heading)*v*dt;z+=Math.cos(heading)*v*dt;n=nearest(x,z);
if(Math.abs(n.offset)>W+6){const limit=Math.sign(n.offset)*(W+6);x=n.p.x+n.p.nx*limit;z=n.p.z+n.p.nz*limit;v*=.52;lapValid=false;message('OFF COURSE · LAP INVALID',1.5)}
let delta=n.index-lastIndex;if(delta>N/2)delta-=N;if(delta< -N/2)delta+=N;
if(Math.abs(delta)<N/8)progress+=delta;lastIndex=n.index;elapsed+=dt;
if(progress>=N&&n.index<12){const t=elapsed;if(lapValid&&(!best||t<best)){best=t;save('mh-best',best);message('NEW BEST · '+format(t),3)}else message((lapValid?'LAP ':'INVALID LAP · ')+format(t),2.5);lap++;progress-=N;elapsed=0;lapValid=true;$('lap').textContent=lap}
if(progress< -15&&noticeTime<=0)message('WRONG WAY',.8);
car.position.set(x,.025,z);car.rotation.y=heading;for(const w of wheels)w.rotation.x+=v*dt/.36;for(const w of frontWheels)w.rotation.y=-steer*.35;for(const f of boostFlames)f.visible=boosting;
if(noticeTime>0){noticeTime-=dt;if(noticeTime<=0)$('notice').textContent=''}
}
const map=$('map'),ctx=map.getContext('2d');function drawMap(){const s=.27,cx=map.width/2,cy=map.height/2;ctx.clearRect(0,0,map.width,map.height);ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();samples.forEach((p,i)=>i?ctx.lineTo(cx+p.x*s,cy+p.z*s):ctx.moveTo(cx+p.x*s,cy+p.z*s));ctx.closePath();ctx.strokeStyle='#66737b';ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle='#b9c3c8';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#f6b34e';ctx.fillRect(cx+samples[0].x*s-2,cy+samples[0].z*s-2,4,4);ctx.save();ctx.translate(cx+x*s,cy+z*s);ctx.rotate(-heading);ctx.beginPath();ctx.moveTo(0,6);ctx.lineTo(-3.5,-3);ctx.lineTo(3.5,-3);ctx.closePath();ctx.fillStyle='#75d4ff';ctx.fill();ctx.restore()}
// Locked chase camera: no world-space lag, so even a sharp turn or
// off-road correction cannot leave the car behind or outside the frame.
let cameraSpeed=0;
function updateChaseCamera(dt){
 cameraSpeed+=(Math.max(v,0)-cameraSpeed)*(1-Math.exp(-dt*5));
 const distance=9.5+cameraSpeed*.024,height=4.8+cameraSpeed*.014;
 const fx=Math.sin(heading),fz=Math.cos(heading);
 camera.position.set(x-fx*distance,height,z-fz*distance);
 camera.lookAt(x+fx*4,1.2,z+fz*4);
 const fov=62+cameraSpeed*.09;
 if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix()}
}
let lastFrame=performance.now();
function frame(now){requestAnimationFrame(frame);const dt=Math.min((now-lastFrame)/1000,.05);lastFrame=now;if(running){let remain=dt;while(remain>0){const h=Math.min(remain,1/90);step(h);remain-=h}}updateChaseCamera(dt);$('mph').textContent=Math.round(Math.abs(v)*2.23694);$('time').textContent=format(elapsed);$('best').textContent=best?format(best):'--:--.--';$('surface').textContent=off?'OFF ROAD':'ASPHALT';$('nitro').style.width=(nitro*100)+'%';drawMap();renderer.render(scene,camera)}
function resizeGame(){const w=$('world').clientWidth,h=$('world').clientHeight;if(!w||!h)return;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()}addEventListener('resize',resizeGame);if(window.visualViewport)window.visualViewport.addEventListener('resize',resizeGame);resizeGame();
resetCar(true);$('notice').textContent='';$('start').disabled=false;$('start').textContent='START DRIVING';requestAnimationFrame(frame);
}