import * as THREE from "three";

/* ============================================================
   HIGH-END CITY v5 — stylish cars, effects, bust system,
   crime-triggered police, multi-view camera (press C)
   ============================================================ */

const WORLD = 1500;   // soft world limit (night-race world spans roughly -1500..1500)
const CELL = 58;      // legacy value, only used for default spawn offsets

const NEONS = [0x00e5ff, 0xff2fd0, 0x39ff88, 0xffb300, 0x7a5cff];
const VEHICLES = [
  {
    id: "sport",
    name: "Comet GT",
    type: "ground",
    color: 0xe6203a,
    neon: 0xff2fd0,
    accel: 19,
    maxFwd: 44,
    handling: 2.1,
    desc: "Fast & agile",
  },
  {
    id: "muscle",
    name: "Bolt R",
    type: "ground",
    color: 0xf5c542,
    neon: 0xffb300,
    accel: 17,
    maxFwd: 40,
    handling: 1.9,
    desc: "Heavy hitter",
  },
  {
    id: "suv",
    name: "Ranger X",
    type: "ground",
    color: 0x2b8ad1,
    neon: 0x00e5ff,
    accel: 14,
    maxFwd: 34,
    handling: 1.7,
    desc: "All-rounder",
    scale: 1.15,
  },
  {
    id: "truck",
    name: "Hauler",
    type: "ground",
    color: 0x36b06a,
    neon: 0x39ff88,
    accel: 11,
    maxFwd: 27,
    handling: 1.4,
    desc: "Slow tank",
    scale: 1.35,
  },
  {
    id: "heli",
    name: "Sky Hawk",
    type: "air",
    color: 0x20242c,
    neon: 0x00e5ff,
    accel: 26,
    maxFwd: 56,
    handling: 1.7,
    desc: "Fly anywhere",
  },
];

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87c5ee);
scene.fog = new THREE.Fog(0x9fd0f0, 400, 1600);
const camera = new THREE.PerspectiveCamera(
  62,
  innerWidth / innerHeight,
  0.5,
  5000,
);
camera.position.set(0, 20, -30);
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia("(pointer: coarse)").matches ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.getElementById("app").appendChild(renderer.domElement);

const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x88865f, 1.15);
scene.add(hemi);
const ambient = new THREE.AmbientLight(0xffffff, 0.35);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xfff4de, 2.7);
sun.position.set(220, 340, 160);
sun.castShadow = true;
const SM = matchMedia("(pointer: coarse)").matches ? 1024 : 2048;
sun.shadow.mapSize.set(SM, SM);
sun.shadow.normalBias = 0.05;
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 1000;
const S = 200;
sun.shadow.camera.left = -S;
sun.shadow.camera.right = S;
sun.shadow.camera.top = S;
sun.shadow.camera.bottom = -S;
sun.shadow.bias = -0.0004;
scene.add(sun);
scene.add(sun.target);

// ---------- CAR REFLECTIONS ----------
const envScene = new THREE.Scene();
envScene.background = new THREE.Color(0x8fb8e0);
for (const [y, c, w] of [[-6, 0x3a3a34, 60], [9, 0xffffff, 8]]) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
  p.rotation.x = Math.PI / 2; p.position.y = y; envScene.add(p);
}
const envMap = new THREE.PMREMGenerator(renderer).fromScene(envScene, 0.04).texture;

// ---------- TERRAIN / SKY ----------
const colliders = [];   // kept for compatibility (night-race world uses blockG grid)

// ---------- NIGHT-RACE WORLD (city + desert + hill station) ----------
// World code is taken from night-race.html and adapted to this game.
const V = THREE.Vector3;
const world = scene;                       // build straight into the main scene
const mat = (color, o = {}) =>
  new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.55, metalness: 0.1 }, o));
const lit = (c) => new THREE.MeshBasicMaterial({ color: c });
const mesh = (g, m, par = scene, X = 0, Y = 0, Z = 0) => {
  const o = new THREE.Mesh(g, m); o.position.set(X, Y, Z); par.add(o); return o;
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tex = (w, h, fn) => {
  const k = document.createElement("canvas"); k.width = w; k.height = h; fn(k.getContext("2d"));
  const t = new THREE.CanvasTexture(k); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
};
const pole = new THREE.CylinderGeometry(0.15, 0.2, 8),
  leaf = new THREE.IcosahedronGeometry(2.6, 2),
  trunk = new THREE.CylinderGeometry(0.25, 0.35, 3);
const pm = mat(0x8d9ab8, { metalness: 0.7 });
const halo = new THREE.SpriteMaterial({
  map: tex(64, 64, (k) => {
    const g = k.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, "rgba(255,240,180,.9)"); g.addColorStop(1, "rgba(255,220,120,0)");
    k.fillStyle = g; k.fillRect(0, 0, 64, 64);
  }),
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const win = tex(64, 128, (k) => {
  k.fillStyle = "#141c3c"; k.fillRect(0, 0, 64, 128);
  for (let a = 4; a < 60; a += 12) for (let b = 4; b < 124; b += 12) {
    k.fillStyle = Math.random() < 0.4 ? "#ffd978" : "#222c52"; k.fillRect(a, b, 6, 7);
  }
});

const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
const hill=(X,Z)=>90*smooth(1-Math.hypot(X,Z+600)/380);
const cell=(X,Z)=>Math.floor(X/24)+','+Math.floor(Z/24),roadG={},blockG={},roads=[];
const put=(g,X,Z,v)=>(g[cell(X,Z)]=g[cell(X,Z)]||[]).push(v);
function near(g,X,Z,fn){for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)(g[cell(X+i*24,Z+j*24)]||[]).forEach(fn)}
function roadAt(X,Z){let best=99,type=null;near(roadG,X,Z,r=>{const d=Math.hypot(X-r[0],Z-r[1]);if(d<best){best=d;type=r[2]}});return{d:best,type}}
const roadMat={tar:mat(0x2b2d35,{roughness:.6}),dirt:mat(0x8a6236,{roughness:1}),hill:mat(0x4a4d57,{roughness:.8})},line=lit(0xd8d8c8);
function strip(S3,half,m,up){const pos=[],ix=[];S3.forEach((p,i)=>{const a=S3[Math.max(0,i-1)],b=S3[Math.min(S3.length-1,i+1)],n=Math.hypot(b.x-a.x,b.z-a.z)||1,sx=-(b.z-a.z)/n*half,sz=(b.x-a.x)/n*half;
    for(const k of[-1,0,1]){const X=p.x+sx*k,Z=p.z+sz*k;pos.push(X,hill(X,Z)+up,Z)}
    if(i<S3.length-1){const v=i*3;for(const o of[0,1])ix.push(v+o,v+o+3,v+o+1,v+o+1,v+o+3,v+o+4)}});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();m.side=THREE.DoubleSide;mesh(g,m,world).receiveShadow=true}
function road(list,type,up){const cur=new THREE.CatmullRomCurve3(list.map(([a,b])=>new V(a,0,b)),false,'catmullrom',.3),len=cur.getLength(),s=cur.getSpacedPoints(Math.ceil(len/5));
  strip(s,7,roadMat[type],up);if(type!='dirt')strip(s,.18,line,up+.05);s.forEach(p=>put(roadG,p.x,p.z,[p.x,p.z,type]));roads.push({cur,len,type,s})}
for(let i=0;i<5;i++){road([[-800+i*125,-250],[-800+i*125,250]],'tar',.3);road([[-800,-250+i*125],[-300,-250+i*125]],'tar',.34)}
road([[-300,0],[-150,0],[0,0]],'tar',.38);
road([[0,0],[180,-20],[320,60],[550,-120],[760,130],[520,320],[220,220],[0,0]],'dirt',.42);
const spiral=[[0,0],[0,-120]];for(let i=0;i<=40;i++){const a=Math.PI/2+i/40*Math.PI*4,r=360-i*8;spiral.push([Math.cos(a)*r,-600+Math.sin(a)*r])}
road(spiral,'hill',.46);
road([[-800,250],[-700,650],[0,800],[800,700],[1300,300],[1300,-500],[950,-900],[520,-950]],'tar',.4);
road([[550,-120],[800,-450],[1100,-300],[1150,150],[760,130]],'dirt',.44);
const region = (X, Z) =>Z<-220&&Math.abs(X)<420?'HILL STATION':X<-260?'CITY':X>160?'DESERT':'JUNCTION';
const tg=new THREE.PlaneGeometry(3200,3200,256,256);tg.rotateX(-Math.PI/2);const tp=tg.attributes.position,cols=[],tc=new THREE.Color();
for(let i=0;i<tp.count;i++){const X=tp.getX(i),Z=tp.getZ(i),rg=region(X,Z),h=hill(X,Z);
  tp.setY(i,h+(rg=='DESERT'?6*Math.abs(Math.sin(X/41)*Math.sin(Z/47))*smooth((roadAt(X,Z).d-20)/15):0));
  tc.set(rg=='DESERT'?0xa87f48:rg=='CITY'?0x30343a:h>2?0x1f4a30:0x274527);cols.push(tc.r,tc.g,tc.b)}
tg.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));tg.computeVertexNormals();
const grain=tex(128,128,k=>{for(let x=0;x<128;x+=2)for(let y=0;y<128;y+=2){const v=205+Math.random()*50|0;k.fillStyle=`rgb(${v},${v},${v})`;k.fillRect(x,y,2,2)}});
grain.repeat.set(160,160);grain.colorSpace=THREE.SRGBColorSpace;
mesh(tg,mat(0xffffff,{vertexColors:true,roughness:1,map:grain}),world).receiveShadow=true;
let seed=7;const rnd=(a,b)=>a+(seed=(seed*16807)%2147483647)/2147483647*(b-a);
const dummy=new THREE.Object3D();
function many(g,m,list){const o=new THREE.InstancedMesh(g,m,list.length);list.forEach(([X,Y,Z,sx,sy,sz],i)=>{dummy.position.set(X,Y,Z);dummy.scale.set(sx,sy,sz);dummy.rotation.y=(X*7)%3;dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix)});o.castShadow=true;o.frustumCulled=false;world.add(o)}
function scatter(n,x0,x1,z0,z1,r,fn){for(let i=0,made=0;i<n*4&&made<n;i++){const X=rnd(x0,x1),Z=rnd(z0,z1);if(roadAt(X,Z).d<r+10)continue;let hit=0;near(blockG,X,Z,b=>{if(Math.hypot(X-b[0],Z-b[1])<r+b[2])hit=1});if(hit)continue;put(blockG,X,Z,[X,Z,r]);fn(X,hill(X,Z),Z);made++}}
const towers=[],huts=[],roofs=[],rocks=[],cacti=[],arms=[],stems=[],pines=[],trunks=[],crowns=[],posts=[],white=[],warm=[];
for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(const[a,b]of[[34,34],[91,34],[34,91],[91,91]]){const X=-800+i*125+a,Z=-250+j*125+b,h=rnd(18,65);towers.push([X,h/2,Z,36,h,36]);put(blockG,X,Z,[X,Z,20])}
scatter(110,160,900,-350,450,5,(X,Y,Z)=>{const s=rnd(2,6);rocks.push([X,s*.4,Z,s,s*.8,s])});
scatter(90,160,900,-350,450,1.5,(X,Y,Z)=>{cacti.push([X,3,Z,1,6,1]);arms.push([X+1,3.6,Z,2,.7,.7])});
scatter(420,-420,420,-1000,-230,2.5,(X,Y,Z)=>{const s=rnd(.8,1.6);trunks.push([X,Y+1.5*s,Z,s,s,s]);pines.push([X,Y+6*s,Z,s,s,s])});
scatter(35,-350,350,-900,-260,6,(X,Y,Z)=>{huts.push([X,Y+3,Z,8,6,8]);roofs.push([X,Y+8,Z,1,1,1]);warm.push(X,Y+7,Z+5)});
scatter(120,-300,160,-200,450,3,(X,Y,Z)=>{trunks.push([X,Y+1.5,Z,1,1,1]);crowns.push([X,Y+4.5,Z,1,1,1])});
roads.forEach(r=>{if(r.type=='dirt')return;r.s.forEach((p,i)=>{if(i%9)return;const X=p.x+9,Z=p.z+9,q=roadAt(X,Z);if(q.d<8)return;const Y=hill(X,Z);posts.push([X,Y+4,Z,1,1,1]);(r.type=='hill'?warm:white).push(X,Y+8.3,Z)})});
many(box(1,1,1),new THREE.MeshBasicMaterial({map:win}),towers);many(box(1,1,1),mat(0xc9b79a,{emissive:0x55401c}),huts);many(new THREE.ConeGeometry(6.5,4,4),mat(0x8c3b30),roofs);
many(new THREE.DodecahedronGeometry(1,0),mat(0x7d5f43,{flatShading:true}),rocks);
const cm=mat(0x3f6b3a);many(new THREE.CylinderGeometry(.55,.6,1,8),cm,cacti);many(box(1,1,1),cm,arms);
many(trunk,mat(0x5a4330),trunks);many(new THREE.ConeGeometry(3,9,16,3),mat(0x1d4a32,{roughness:.9}),pines);many(leaf,mat(0x2f5e3c,{roughness:.9}),crowns);many(pole,pm,posts);
for(const[list,col]of[[white,0xdfeaff],[warm,0xffb04a]]){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(list,3));world.add(new THREE.Points(g,new THREE.PointsMaterial({color:col,size:7,map:halo.map,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})))}
const gy=(X,Z)=>hill(X,Z)+(region(X,Z)=='DESERT'?6*Math.abs(Math.sin(X/41)*Math.sin(Z/47))*smooth((roadAt(X,Z).d-20)/15):0);
const pebbles=[],bushes=[],palms=[],fronds=[],street=[],leaves2=[],rails=[],signs=[[],[],[]],red=[],fire=[],peaks=[],caps=[];
function deco(n,x0,x1,z0,z1,fn){for(let i=0;i<n;i++){const X=rnd(x0,x1),Z=rnd(z0,z1);if(roadAt(X,Z).d>10)fn(X,gy(X,Z),Z)}}
deco(900,170,1350,-600,600,(X,Y,Z)=>{const a=rnd(.3,1.4);pebbles.push([X,Y+a*.3,Z,a,a*.6,a])});
deco(250,170,1350,-600,600,(X,Y,Z)=>bushes.push([X,Y+.5,Z,1.2,.6,1.2]));
scatter(60,180,1250,-450,600,2,(X,Y,Z)=>{const h=gy(X,Z);palms.push([X,h+4,Z,1,8,1]);fronds.push([X,h+8.5,Z,1.6,.45,1.6])});
scatter(14,200,1100,-400,500,5,(X,Y,Z)=>fire.push(X,gy(X,Z)+1,Z));
towers.forEach(([X,Y,Z,w,h],i)=>{red.push(X,h+1,Z);if(i%3==0)signs[i%9/3].push([X,7,Z+18.6,18,4,.5])});
roads.slice(0,11).forEach(r=>r.s.forEach((p,i)=>{if(i%7!=3)return;const X=p.x-9,Z=p.z-9;if(roadAt(X,Z).d<8)return;street.push([X,1.5,Z,.7,1,.7]);leaves2.push([X,4,Z,.8,.8,.8])}));
const spir=roads[12].s;spir.forEach((p,i)=>{if(i<30||i%2)return;const d=Math.hypot(p.x,p.z+600)||1,X=p.x+p.x/d*8.5,Z=p.z+(p.z+600)/d*8.5;rails.push([X,hill(X,Z)+.8,Z,.4,1.6,.4])});
for(let i=0;i<14;i++){const X=-900+i*140+rnd(-40,40),Z=-1250+rnd(-90,90),h=rnd(160,300);peaks.push([X,h/2-10,Z,h*.7,h,h*.7]);caps.push([X,h*.86-10,Z,h*.2,h*.28,h*.2])}
many(new THREE.DodecahedronGeometry(1,0),mat(0x8f7354,{flatShading:true}),pebbles);
many(leaf,mat(0x6b6a34,{roughness:.9}),bushes.map(([a,b,c])=>[a,b,c,.4,.25,.4]));
many(trunk,mat(0x7a5a38),palms.map(([a,b,c])=>[a,b,c,1,2.6,1]));many(leaf,mat(0x3d7a3a,{roughness:.9}),fronds);
many(trunk,mat(0x5a4330),street);many(leaf,mat(0x2f6b42,{roughness:.9}),leaves2);
many(box(1,1,1),lit(0xe8e8e0),rails);
signs.forEach((l,i)=>many(box(1,1,1),lit([0xff3d9a,0x2fd8ff,0xffc93a][i]),l));
many(new THREE.ConeGeometry(.5,1,7),mat(0x2a3358,{flatShading:true}),peaks);many(new THREE.ConeGeometry(.52,1,7),mat(0xe8eefc,{flatShading:true}),caps);
for(const[list,col,size]of[[red,0xff3030,5],[fire,0xff7a1a,11]]){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(list,3));world.add(new THREE.Points(g,new THREE.PointsMaterial({color:col,size,map:halo.map,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})))}

// ---------- GRASS ----------
const tufts=[];
deco(3500,-250,160,-900,600,(X,Y,Z)=>{const s=rnd(.6,1.3);tufts.push([X,Y+.3*s,Z,s,s,s])});
many(new THREE.ConeGeometry(.35,.7,5),mat(0x3f6e32,{roughness:1}),tufts);
world.children[world.children.length-1].castShadow=false;

// ---------- SPORTS CAR ----------
function profile(draw, width, bevel) {
  const s = new THREE.Shape(); draw(s);
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 20 });
  g.translate(0, 0, -width / 2); g.rotateY(-Math.PI / 2); return g;
}
const bodyGeo = profile((s) => {
  s.moveTo(-2.25, 0.42); s.lineTo(-2.06, 0.46);
  s.absarc(-1.5, 0.46, 0.56, Math.PI, 0, true); s.lineTo(0.89, 0.46);
  s.absarc(1.45, 0.46, 0.56, Math.PI, 0, true); s.lineTo(2.25, 0.38);
  s.quadraticCurveTo(2.45, 0.55, 2.3, 0.76); s.quadraticCurveTo(1.7, 1.12, 0.7, 1.16);
  s.lineTo(-1.6, 1.18); s.quadraticCurveTo(-2.35, 1.2, -2.3, 0.8); s.lineTo(-2.25, 0.42);
}, 1.8, 0.14);
const glassGeo = profile((s) => {
  s.moveTo(0.85, 1.12); s.quadraticCurveTo(0.1, 1.62, -0.45, 1.62);
  s.quadraticCurveTo(-1.1, 1.62, -1.75, 1.14); s.lineTo(0.85, 1.12);
}, 1.5, 0.14);
const roofGeo = profile((s) => {
  s.moveTo(0.05, 1.52); s.quadraticCurveTo(-0.45, 1.68, -1.0, 1.5); s.quadraticCurveTo(-0.45, 1.6, 0.05, 1.52);
}, 1.3, 0.04);
const tireGeo = new THREE.TorusGeometry(0.38, 0.14, 12, 28).rotateY(Math.PI / 2);
const discGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 24).rotateZ(Math.PI / 2);
const spokeGeo = new THREE.BoxGeometry(0.34, 0.58, 0.06);
const hubGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.38, 12).rotateZ(Math.PI / 2);
const podGeo = new THREE.SphereGeometry(1, 16, 10);
const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ envMap }, o));
function buildCar(bodyColor, neonColor = 0x00e5ff) {
  const car = new THREE.Group(), body = new THREE.Group();
  car.rotation.order = "YXZ"; car.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: bodyColor, metalness: 0.7, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMap });
  const dark = std({ color: 0x0c0e12, roughness: 0.6, metalness: 0.3 });
  const glass = std({ color: 0x0d141c, roughness: 0.04, metalness: 0.9 });
  const rimMat = std({ color: 0xd2d8de, roughness: 0.2, metalness: 1 });
  const hlMat = std({ color: 0xffffff, emissive: 0xbfefff, emissiveIntensity: 2 });
  const tlMat = std({ color: 0x330000, emissive: 0xff2200, emissiveIntensity: 1 });
  const add = (geo, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, par = body) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz);
    o.castShadow = o.receiveShadow = true; par.add(o); return o;
  };
  add(bodyGeo, paint); add(glassGeo, glass); add(roofGeo, paint);
  for (const s of [-1, 1]) {
    add(podGeo, paint, s * 1.1, 1.22, 0.55, 0.17, 0.1, 0.12);
    add(podGeo, dark, s * 0.95, 1.18, 0.57, 0.14, 0.03, 0.04);
    add(podGeo, hlMat, s * 0.62, 0.79, 2.28, 0.24, 0.07, 0.1);
    add(podGeo, tlMat, s * 0.62, 0.92, -2.29, 0.3, 0.06, 0.08);
    add(podGeo, dark, s * 0.95, 0.45, 0, 0.09, 0.1, 0.85);
    add(podGeo, dark, s * 0.6, 1.24, -2.08, 0.06, 0.12, 0.08);
  }
  add(podGeo, dark, 0, 1.36, -2.12, 0.98, 0.04, 0.24);
  add(podGeo, dark, 0, 0.55, 2.3, 0.62, 0.13, 0.08);
  const glowMat = std({ color: neonColor, emissive: neonColor, emissiveIntensity: 2.4, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  add(new THREE.CircleGeometry(1, 32), glowMat, 0, 0.12, 0, 1.2, 2.3, 1, car).rotation.x = -Math.PI / 2;
  const wheels = [], pivots = [];
  for (const [dx, dz] of [[-1.02, 1.45], [1.02, 1.45], [-1.02, -1.5], [1.02, -1.5]]) {
    const pivot = new THREE.Group(), w = new THREE.Group();
    pivot.position.set(dx, 0.52, dz); pivot.add(w); car.add(pivot);
    add(tireGeo, dark, 0, 0, 0, 1.4, 1, 1, w); add(discGeo, dark, 0, 0, 0, 1, 1, 1, w);
    for (let i = 0; i < 5; i++) add(spokeGeo, rimMat, 0, 0, 0, 1, 1, 1, w).rotation.x = (i * Math.PI) / 5;
    add(hubGeo, rimMat, 0, 0, 0, 1, 1, 1, w);
    wheels.push(w); pivots.push(pivot);
  }
  Object.assign(car.userData, { wheels, pivots, body, tailMat: tlMat, glow: glowMat });
  return car;
}
// height of the drivable surface (roads sit about 0.42 above the terrain)
const ride = (X, Z) => gy(X, Z) + (roadAt(X, Z).d < 7.5 ? 0.42 : 0);
function buildHeli(bodyColor) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.4,
    metalness: 0.5,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x2a3b4a,
    roughness: 0.1,
    metalness: 0.3,
    transparent: true,
    opacity: 0.8,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), bodyMat);
  body.scale.set(1, 1, 1.9);
  body.position.y = 2.2;
  body.castShadow = true;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 10), glassMat);
  nose.scale.set(1, 0.9, 1.3);
  nose.position.set(0, 2.2, 2);
  g.add(nose);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 4.5), bodyMat);
  boom.position.set(0, 2.6, -3.2);
  boom.castShadow = true;
  g.add(boom);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.4, 0.9), bodyMat);
  fin.position.set(0, 3.2, -5.2);
  g.add(fin);
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 3.6, 0.4);
  mainRotor.add(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 0.4, 8),
      new THREE.MeshStandardMaterial({ color: 0x222 }),
    ),
  );
  for (let i = 0; i < 2; i++) {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(11, 0.08, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x1a1a1a }),
    );
    b.rotation.y = (i * Math.PI) / 2;
    mainRotor.add(b);
  }
  g.add(mainRotor);
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.35, 3.2, -5.2);
  for (let i = 0; i < 2; i++) {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 2.4, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x1a1a1a }),
    );
    b.rotation.z = (i * Math.PI) / 2;
    tailRotor.add(b);
  }
  g.add(tailRotor);
  const skidMat = new THREE.MeshStandardMaterial({ color: 0x333 });
  for (const s of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 4), skidMat);
    skid.position.set(s * 1.2, 0.6, 0.2);
    g.add(skid);
    const strut = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 1.1, 0.15),
      skidMat,
    );
    strut.position.set(s * 1.1, 1.2, 0.2);
    g.add(strut);
  }
  g.userData.mainRotor = mainRotor;
  g.userData.tailRotor = tailRotor;
  return g;
}

// ---------- PLAYER ----------
let veh = VEHICLES[0];
let player = null;
const SPAWN = { x: -40, z: -3.4, heading: Math.PI / 2 };
const pstate = {
  pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z),
  heading: 0,
  speed: 0,
  slip: 0,
  steer: 0,
  vy: 0,
};
function makePlayer(def) {
  if (player) scene.remove(player);
  veh = def;
  player =
    def.type === "air" ? buildHeli(def.color) : buildCar(def.color, def.neon);
  if (def.scale) player.scale.setScalar(def.scale);
  scene.add(player);
  pstate.pos.set(SPAWN.x, 0, SPAWN.z);
  pstate.heading = SPAWN.heading;
  pstate.speed = pstate.slip = 0;
  pstate.vy = 0;
  pstate.slip = pstate.steer = 0;
  player.position.copy(pstate.pos);
}

// ---------- TRAFFIC ----------
const traffic = [];
(function spawnTraffic(count) {
  const cols = [0x2b6cd1, 0xf0f0f0, 0x1a1a1a, 0xf5c542, 0x3aa655, 0x9b59b6];
  const idx = [0, 2, 4, 6, 8, 10, 11, 11, 11, 12, 12, 12, 1, 3, 13, 13, 13, 13, 14, 14, 5, 7];
  for (let i = 0; i < count; i++) {
    const car = buildCar(cols[i % cols.length], NEONS[i % NEONS.length]);
    scene.add(car);
    traffic.push({
      car,
      r: roads[idx[i % idx.length]],
      u: (i * 0.23) % 1,
      dir: i % 2 ? 1 : -1,
      speed: 8 + Math.random() * 8,
      x: 0,
      z: 0,
    });
  }
})(22);

// ---------- PEDESTRIANS ----------
const peds = [];
function buildPed() {
  const g = new THREE.Group();
  const skin = [0xffc29e, 0xe0a878, 0x8d5524, 0xf1c27d][
    Math.floor(Math.random() * 4)
  ];
  const shirt = [0x3366cc, 0xcc4444, 0x33aa66, 0xdddddd, 0xaa66cc, 0xff8c1a][
    Math.floor(Math.random() * 6)
  ];
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.8, 0.35),
    new THREE.MeshStandardMaterial({ color: shirt, roughness: 1 }),
  );
  torso.position.y = 1.3;
  torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 8),
    new THREE.MeshStandardMaterial({ color: skin, roughness: 1 }),
  );
  head.position.y = 1.9;
  head.castShadow = true;
  g.add(head);
  const legMat = new THREE.MeshStandardMaterial({
    color: 0x333344,
    roughness: 1,
  });
  const legGeo = new THREE.BoxGeometry(0.22, 0.85, 0.24);
  legGeo.translate(0, -0.42, 0);
  const legs = [];
  for (const dx of [-0.16, 0.16]) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(dx, 0.9, 0);
    leg.castShadow = true;
    g.add(leg);
    legs.push(leg);
  }
  const armMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 1 });
  const armGeo = new THREE.BoxGeometry(0.15, 0.7, 0.18);
  armGeo.translate(0, -0.33, 0);
  const arms = [];
  for (const dx of [-0.4, 0.4]) {
    const arm = new THREE.Mesh(armGeo, armMat);
    arm.position.set(dx, 1.62, 0);
    g.add(arm);
    arms.push(arm);
  }
  g.userData.legs = legs;
  g.userData.arms = arms;
  return g;
}
function findPedSpot() {
  // city sidewalks (west) or beside the hill / dirt roads
  if (Math.random() < 0.6) {
    const gx = Math.floor(Math.random() * 5), gz = Math.floor(Math.random() * 5);
    const onX = Math.random() > 0.5;
    const along = onX ? -800 + Math.random() * 500 : -250 + Math.random() * 500;
    const x = onX ? along : -800 + gx * 125 + (Math.random() > 0.5 ? 10 : -10);
    const z = onX ? -250 + gz * 125 + (Math.random() > 0.5 ? 10 : -10) : along;
    return { x, z };
  }
  const r = roads[11 + Math.floor(Math.random() * 2)];
  const q = r.s[Math.floor(Math.random() * r.s.length)];
  return { x: q.x + 10, z: q.z };
}
(function spawnPeds(count) {
  for (let i = 0; i < count; i++) {
    const g = buildPed();
    scene.add(g);
    const s = findPedSpot();
    peds.push({
      g,
      pos: new THREE.Vector3(s.x, hill(s.x, s.z), s.z),
      heading: Math.random() * Math.PI * 2,
      speed: 1.2,
      phase: Math.random() * 7,
      turn: Math.random() * 2,
      flee: 0,
    });
    g.position.copy(peds[i].pos);
  }
})(40);

// ---------- AI HELIS ----------
const aiHelis = [];
for (let i = 0; i < 3; i++) {
  const h = buildHeli([0x444a55, 0x8a1f1f, 0x1f5a8a][i]);
  scene.add(h);
  aiHelis.push({
    h,
    cx: -600 + i * 700 + (Math.random() - 0.5) * 200,
    cz: (Math.random() - 0.5) * 600,
    r: 160 + Math.random() * 200,
    alt: 90 + Math.random() * 80,
    phase: Math.random() * 7,
    sp: 0.15 + Math.random() * 0.15,
  });
}

// ---------- POLICE ----------
const police = [];
function spawnPolice() {
  const car = buildCar(0x14203f, 0x0033ff);
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.18, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x111 }),
  );
  bar.position.set(0, 1.66, -0.4);
  car.add(bar);
  const red = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.2, 0.42),
    new THREE.MeshStandardMaterial({
      color: 0xff0000,
      emissive: 0xff0000,
      emissiveIntensity: 2,
    }),
  );
  const blue = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.2, 0.42),
    new THREE.MeshStandardMaterial({
      color: 0x0033ff,
      emissive: 0x0033ff,
      emissiveIntensity: 2,
    }),
  );
  red.position.set(-0.28, 1.66, -0.4);
  blue.position.set(0.28, 1.66, -0.4);
  car.add(red, blue);
  car.userData.lights = [red.material, blue.material];
  scene.add(car);
  const a = Math.random() * Math.PI * 2;
  police.push({
    car,
    pos: new THREE.Vector3(
      pstate.pos.x + Math.cos(a) * 60,
      0,
      pstate.pos.z + Math.sin(a) * 60,
    ),
    heading: 0,
    speed: 0,
  });
}

// ---------- HEADLIGHTS (switch on at night) ----------
const headlight = new THREE.SpotLight(0xfff0cc, 0, 90, 0.5, 0.6, 1);
headlight.position.set(0, 1, 0);
scene.add(headlight, headlight.target);
function updateHeadlight() {
  const k = nightK;
  headlight.intensity = k > 0.05 && veh.type !== "air" ? 260 * k : 0;
  const fx = Math.sin(pstate.heading), fz = Math.cos(pstate.heading);
  headlight.position.set(pstate.pos.x + fx * 2, pstate.pos.y + 1.1, pstate.pos.z + fz * 2);
  headlight.target.position.set(pstate.pos.x + fx * 30, pstate.pos.y, pstate.pos.z + fz * 30);
}

// ---------- COCKPIT STEERING WHEEL ----------
const cockWheel = new THREE.Group();
{
  const leather = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.6, envMap, depthTest: false });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc8ced6, metalness: 1, roughness: 0.3, envMap, depthTest: false });
  const part = (g, m) => { const o = new THREE.Mesh(g, m); o.renderOrder = 10; cockWheel.add(o); return o; };
  part(new THREE.TorusGeometry(0.27, 0.035, 14, 48), leather);
  for (const a of [0, Math.PI, -Math.PI / 2])
    part(new THREE.BoxGeometry(0.26, 0.045, 0.02).translate(0.13, 0, 0), metal).rotation.z = a;
  part(new THREE.CircleGeometry(0.075, 24), leather);
  part(new THREE.BoxGeometry(0.035, 0.07, 0.04).translate(0, 0.27, 0), metal);
  cockWheel.position.set(0, -0.42, -1);
  cockWheel.visible = false;
  camera.add(cockWheel);
  scene.add(camera);
}

// ---------- INPUT ----------
const keys = {};
addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (
    ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(
      e.code,
    )
  )
    e.preventDefault();
});
addEventListener("keyup", (e) => {
  keys[e.code] = false;
});
let camYaw = 0;
const CAM_MODES = ["CHASE", "FAR", "TOP", "HOOD", "COCKPIT"];
let camMode = 0;

// ---------- TOUCH CONTROLS (mobile) ----------
let touchSteer = null, wheelEl = null;
const releasers = [];
const releaseAll = () => { releasers.forEach((f) => f()); for (const k in keys) keys[k] = false; };
addEventListener("blur", releaseAll);
document.addEventListener("visibilitychange", releaseAll);
(function touchControls() {
  const root = document.createElement("div");
  root.id = "touch";
  document.body.appendChild(root);
  function hold(el, start, move, end) {
    let id = null;
    const off = (e) => { if (id === null || (e && e.pointerId !== id)) return; id = null; end(); };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault(); if (id !== null) return;
      id = e.pointerId; el.setPointerCapture(id); start(e);
    });
    el.addEventListener("pointermove", (e) => { if (e.pointerId === id) move(e); });
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(t, off);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    releasers.push(() => off());
  }
  function btn(label, code, cls) {
    const b = document.createElement("button");
    b.className = "tbtn " + cls;
    b.textContent = label;
    hold(b, () => { keys[code] = true; b.classList.add("press"); }, () => {},
      () => { keys[code] = false; b.classList.remove("press"); });
    return b;
  }
  const left = document.createElement("div");
  left.className = "tc-left";
  left.innerHTML = '<div class="swheel"><i></i><i></i><i></i><b></b></div><div class="swlabel">CENTER</div>';
  wheelEl = left.firstChild;
  let last = 0, turn = 0;
  const angle = (e) => {
    const r = wheelEl.getBoundingClientRect();
    return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
  };
  hold(wheelEl,
    (e) => { last = angle(e); turn = -pstate.steer; touchSteer = pstate.steer; },
    (e) => {
      const a = angle(e), d = Math.atan2(Math.sin(a - last), Math.cos(a - last));
      last = a;
      turn = THREE.MathUtils.clamp(turn + d / 2.1, -1, 1); // 120 degrees = full lock
      touchSteer = -turn;
    },
    () => { touchSteer = null; });
  const right = document.createElement("div");
  right.className = "tc-right";
  right.append(btn("DOWN", "ShiftLeft", "small"), btn("DRIFT / UP", "Space", "small"),
    btn("BRAKE REV", "KeyS", "pedal brake"), btn("GAS", "KeyW", "pedal gas"));
  const util = document.createElement("div");
  util.className = "tc-util";
  util.append(btn("VIEW", "KeyC", "util"), btn("HORN", "KeyH", "util"), btn("GARAGE", "KeyV", "util"));
  root.append(left, right, util);
})();
function showSteering() {
  const s = pstate.steer;
  wheelEl.style.transform = `rotate(${-s * 120}deg)`;
  wheelEl.nextSibling.textContent = s > 0.15 ? "LEFT" : s < -0.15 ? "RIGHT" : "CENTER";
  cockWheel.rotation.z = s * 2.1;
}

// ---------- AUDIO ----------
let audioCtx = null,
  master = null,
  engineOsc = null,
  engineGain = null,
  engineFilter = null,
  subOsc = null,
  subGain = null;
function initAudio() {
  if (audioCtx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  master = audioCtx.createGain();
  master.gain.value = 0.45;
  master.connect(audioCtx.destination);
  engineOsc = audioCtx.createOscillator();
  engineOsc.type = "sawtooth";
  engineOsc.frequency.value = 60;
  engineFilter = audioCtx.createBiquadFilter();
  engineFilter.type = "lowpass";
  engineFilter.frequency.value = 900;
  engineGain = audioCtx.createGain();
  engineGain.gain.value = 0.0001;
  engineOsc.connect(engineFilter);
  engineFilter.connect(engineGain);
  engineGain.connect(master);
  engineOsc.start();
  subOsc = audioCtx.createOscillator();
  subOsc.type = "square";
  subOsc.frequency.value = 30;
  subGain = audioCtx.createGain();
  subGain.gain.value = 0.0001;
  subOsc.connect(subGain);
  subGain.connect(master);
  subOsc.start();
}
function updateEngineSound() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  if (veh.type === "air") {
    const t = Math.abs(pstate.speed) / veh.maxFwd;
    engineOsc.frequency.setTargetAtTime(46 + t * 26, now, 0.05);
    engineFilter.frequency.value = 500;
    engineGain.gain.setTargetAtTime(0.05, now, 0.1);
    subOsc.frequency.setTargetAtTime(9, now, 0.05);
    subGain.gain.setTargetAtTime(0.16, now, 0.1);
  } else {
    const t = Math.abs(pstate.speed) / veh.maxFwd;
    engineOsc.frequency.setTargetAtTime(55 + t * 190, now, 0.06);
    engineFilter.frequency.value = 700 + t * 1400;
    engineGain.gain.setTargetAtTime(0.04 + t * 0.1, now, 0.08);
    subOsc.frequency.setTargetAtTime(28 + t * 40, now, 0.06);
    subGain.gain.setTargetAtTime(0.03 + t * 0.05, now, 0.1);
  }
}
function beep(freq, dur, type = "square", vol = 0.08) {
  initAudio();
  if (!audioCtx) return;
  const o = audioCtx.createOscillator(),
    g = audioCtx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.value = vol;
  o.connect(g);
  g.connect(master);
  o.start();
  g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
  o.stop(audioCtx.currentTime + dur);
}

// ---------- EFFECTS (DOM overlays + particles) ----------
function mkDiv(css) {
  const d = document.createElement("div");
  d.style.cssText = css;
  document.body.appendChild(d);
  return d;
}
const flashEl = mkDiv(
  "position:fixed;inset:0;pointer-events:none;z-index:25;background:#fff;opacity:0;",
);
const vignEl = mkDiv(
  "position:fixed;inset:0;pointer-events:none;z-index:14;opacity:0;box-shadow:inset 0 0 220px 70px rgba(0,0,0,.75);transition:opacity .2s;",
);
const bustWrap = mkDiv(
  "position:fixed;left:50%;bottom:120px;transform:translateX(-50%);width:230px;height:14px;background:rgba(0,0,0,.5);border:2px solid rgba(255,255,255,.35);border-radius:8px;z-index:16;opacity:0;transition:opacity .2s;overflow:hidden;",
);
const bustBar = document.createElement("div");
bustBar.style.cssText =
  "height:100%;width:0%;background:linear-gradient(90deg,#ff8a5c,#ff1744);";
bustWrap.appendChild(bustBar);
const bustLabel = mkDiv(
  "position:fixed;left:50%;bottom:140px;transform:translateX(-50%);color:#ff6b6b;font:800 12px system-ui;letter-spacing:2px;z-index:16;opacity:0;transition:opacity .2s;text-shadow:0 1px 4px #000;",
);
bustLabel.textContent = "BUSTING…";
function flash(color, alpha) {
  flashEl.style.transition = "none";
  flashEl.style.background = color;
  flashEl.style.opacity = alpha;
  requestAnimationFrame(() => {
    flashEl.style.transition = "opacity .45s";
    flashEl.style.opacity = 0;
  });
}

function makeSmokeTex() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(210,210,210,0.85)");
  g.addColorStop(1, "rgba(210,210,210,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const smokeTex = makeSmokeTex();
const particles = [];
for (let i = 0; i < 44; i++) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: smokeTex,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    }),
  );
  s.visible = false;
  scene.add(s);
  particles.push({ s, life: 0, vel: new THREE.Vector3() });
}
let pIdx = 0;
function spawnSmoke(x, y, z) {
  const p = particles[pIdx];
  pIdx = (pIdx + 1) % particles.length;
  p.life = 0.6;
  p.s.visible = true;
  p.s.position.set(x, y, z);
  p.s.scale.setScalar(1.2);
  p.s.material.opacity = 0.6;
  p.vel.set(
    (Math.random() - 0.5) * 2,
    1 + Math.random() * 1.5,
    (Math.random() - 0.5) * 2,
  );
}
function updateParticles(dt) {
  for (const p of particles) {
    if (p.life <= 0) continue;
    p.life -= dt;
    p.s.position.addScaledVector(p.vel, dt);
    p.s.scale.setScalar(1.2 + (0.6 - p.life) * 4.5);
    p.s.material.opacity = Math.max(0, (p.life / 0.6) * 0.6);
    if (p.life <= 0) p.s.visible = false;
  }
}

// ---------- COLLISION ----------
function collideCircle(pos, radius) {
  let hit = false;
  // buildings, rocks, trees... are stored in the night-race block grid: [x, z, radius]
  near(blockG, pos.x, pos.z, (b) => {
    const dx = pos.x - b[0],
      dz = pos.z - b[1],
      d = Math.hypot(dx, dz),
      lim = b[2] + radius * 0.8;
    if (d < lim) {
      const k = (lim - d) / (d || 0.0001);
      pos.x += dx * k;
      pos.z += dz * k;
      hit = true;
    }
  });
  if (Math.abs(pos.x) > WORLD) {
    pos.x = Math.sign(pos.x) * WORLD;
    hit = true;
  }
  if (Math.abs(pos.z) > WORLD) {
    pos.z = Math.sign(pos.z) * WORLD;
    hit = true;
  }
  return hit;
}
function resolveVsCars() {
  if (pstate.pos.y > 3) return;
  const R = 3.4;
  const bump = (cx, cz) => {
    const dx = pstate.pos.x - cx,
      dz = pstate.pos.z - cz,
      d2 = dx * dx + dz * dz;
    if (d2 < R * R && d2 > 0.0001) {
      const d = Math.sqrt(d2),
        push = R - d;
      pstate.pos.x += (dx / d) * push;
      pstate.pos.z += (dz / d) * push;
      if (Math.abs(pstate.speed) > 12) {
        heat += Math.abs(pstate.speed) * 0.02;
        beep(78, 0.16, "sawtooth", 0.12);
        flash("#ffffff", 0.25);
      }
      pstate.speed *= 0.35;
      return true;
    }
    return false;
  };
  for (const t of traffic) {
    if (bump(t.x, t.z)) t.u -= (t.dir * 5) / t.r.len;
  }
  for (const p of police) bump(p.pos.x, p.pos.z);
}

// ---------- WANTED + BUST ----------
let wanted = 0,
  heat = 0,
  bannerTimer = 0,
  bustMeter = 0,
  busted = false,
  minCopDist = 999,
  sirenT = 0,
  sirenHi = false,
  crimeCd = 0;
const bannerEl = document.getElementById("banner");
function showBanner(t) {
  bannerEl.textContent = t;
  bannerEl.style.opacity = 1;
  bannerTimer = 2.2;
}
function setWanted(n) {
  n = Math.max(0, Math.min(5, n));
  if (n === wanted) return;
  const prev = wanted;
  wanted = n;
  document
    .querySelectorAll("#wanted .star")
    .forEach((s, i) => s.classList.toggle("on", i < wanted));
  while (police.length < wanted * 2) spawnPolice();
  if (wanted > prev) {
    showBanner(
      wanted >= 4 ? "MOST WANTED" : "WANTED " + "\u2605".repeat(wanted),
    );
    beep(880, 0.15);
    beep(660, 0.15, "square", 0.06);
  }
  if (wanted === 0 && prev > 0) {
    showBanner("LOST THEM");
    police.forEach((p) => scene.remove(p.car));
    police.length = 0;
  }
}
function triggerBust() {
  if (busted) return;
  busted = true;
  bustMeter = 0;
  showBanner("BUSTED");
  flash("#5a0000", 0.7);
  beep(200, 0.5, "sawtooth", 0.12);
  setTimeout(() => {
    pstate.pos.set(SPAWN.x, 0, SPAWN.z);
    pstate.speed = pstate.slip = 0;
    pstate.heading = SPAWN.heading;
    pstate.vy = 0;
    heat = 0;
    setWanted(0);
    busted = false;
    showBanner("RELEASED");
  }, 1800);
}
function commitCrime(heatAdd, minWanted, label) {
  heat += heatAdd;
  if (minWanted && wanted < minWanted) setWanted(minWanted);
  if (label) showBanner(label);
  crimeCd = 1.0;
  flash("#ff3020", 0.35);
  beep(920, 0.12, "square", 0.1);
  beep(680, 0.12, "square", 0.08);
}

// ---------- HUD ----------
const speedoCtx = document.getElementById("speedo").getContext("2d");
const speedText = document.querySelector("#speedText .num");
const speedUnit = document.querySelector("#speedText .unit");
const gearEl = document.getElementById("gear");
const biomeEl = document.getElementById("biome");
function drawSpeedo(val, max) {
  const c = speedoCtx,
    W = 150,
    R = 62,
    cx = 75,
    cy = 75;
  c.clearRect(0, 0, W, W);
  c.beginPath();
  c.arc(cx, cy, R, 0.75 * Math.PI, 2.25 * Math.PI);
  c.lineWidth = 9;
  c.strokeStyle = "rgba(255,255,255,.12)";
  c.stroke();
  const frac = Math.min(1, Math.abs(val) / max),
    end = 0.75 * Math.PI + frac * 1.5 * Math.PI;
  c.beginPath();
  c.arc(cx, cy, R, 0.75 * Math.PI, end);
  c.lineWidth = 9;
  const grad = c.createLinearGradient(0, 0, W, W);
  grad.addColorStop(0, "#7fffd4");
  grad.addColorStop(0.6, "#ffd23f");
  grad.addColorStop(1, "#ff4d4d");
  c.strokeStyle = grad;
  c.lineCap = "round";
  c.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = 0.75 * Math.PI + (i / 10) * 1.5 * Math.PI;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * (R - 14), cy + Math.sin(a) * (R - 14));
    c.lineTo(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8));
    c.strokeStyle = "rgba(255,255,255,.35)";
    c.lineWidth = 2;
    c.stroke();
  }
}
const MM_RANGE = 520;
const mmCtx = document.getElementById("minimap").getContext("2d");
function drawMinimap() {
  const c = mmCtx,
    cx = 95,
    cy = 95,
    sc = 92 / MM_RANGE;
  const h = pstate.heading,
    ch = Math.cos(h),
    sh = Math.sin(h),
    px = pstate.pos.x,
    pz = pstate.pos.z;
  const P = (wx, wz) => {
    const dx = wx - px,
      dz = wz - pz;
    return [cx - (dx * ch - dz * sh) * sc, cy - (dx * sh + dz * ch) * sc];
  };
  c.clearRect(0, 0, 190, 190);
  c.save();
  c.beginPath();
  c.arc(cx, cy, 92, 0, 7);
  c.clip();
  c.fillStyle = "#274527";
  c.fillRect(0, 0, 190, 190);
  const poly = (pts, col) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
    c.fill();
  };
  const region2 = (x0, z0, x1, z1, col) =>
    poly([P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)], col);
  region2(-WORLD, -WORLD, -260, WORLD, "#30343a"); // city
  region2(160, -WORLD, WORLD, WORLD, "#a87f48"); // desert
  region2(-420, -WORLD, 420, -220, "#1f4a30"); // hill station
  for (const r of roads) {
    c.strokeStyle = r.type === "dirt" ? "#c99456" : r.type === "hill" ? "#9aa0ad" : "#e8ecf4";
    c.lineWidth = 2;
    c.beginPath();
    r.s.forEach((p, k) => {
      if (k % 4 && k !== r.s.length - 1) return;
      const q = P(p.x, p.z);
      k === 0 ? c.moveTo(q[0], q[1]) : c.lineTo(q[0], q[1]);
    });
    c.stroke();
  }
  c.fillStyle = "#5fa8ff";
  for (const t of traffic) {
    const q = P(t.x, t.z);
    c.beginPath();
    c.arc(q[0], q[1], 2, 0, 7);
    c.fill();
  }
  c.fillStyle = "#ff3b3b";
  for (const p of police) {
    const q = P(p.pos.x, p.pos.z);
    c.beginPath();
    c.arc(q[0], q[1], 3, 0, 7);
    c.fill();
  }
  c.restore();
  c.fillStyle = "#ffd23f";
  c.beginPath();
  c.moveTo(cx, cy - 8);
  c.lineTo(cx + 5, cy + 6);
  c.lineTo(cx, cy + 3);
  c.lineTo(cx - 5, cy + 6);
  c.closePath();
  c.fill();
}
function biomeName(x, z) {
  return region(x, z);
}

// ---------- CLOCK ----------
let tmin = 8 * 60;
const clockEl = document.getElementById("clock");
const clock = new THREE.Clock();

// stars (visible only at night)
const starPts = (function () {
  const sp = [];
  for (let i = 0; i < 700; i++) {
    const a = Math.random() * 6.283;
    sp.push(Math.cos(a) * 1400, 140 + Math.random() * 900, Math.sin(a) * 1400);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
  const p = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdde6ff, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0 }));
  p.visible = false;
  p.frustumCulled = false;
  scene.add(p);
  return p;
})();

// ---------- DAY / NIGHT CYCLE (10 min day, 10 min night) ----------
const DAY_LEN = 600, NIGHT_LEN = 600, FADE = 40; // seconds
const SKY_DAY = new THREE.Color(0x87c5ee), SKY_NIGHT = new THREE.Color(0x0b1128);
const FOG_DAY = new THREE.Color(0x9fd0f0), FOG_NIGHT = new THREE.Color(0x0b1128);
const SUN_DAY = new THREE.Color(0xfff4de), SUN_NIGHT = new THREE.Color(0xd5defa);
const HEMI_SKY_DAY = new THREE.Color(0xbfe3ff), HEMI_SKY_NIGHT = new THREE.Color(0x8aa0d8);
const HEMI_GND_DAY = new THREE.Color(0x88865f), HEMI_GND_NIGHT = new THREE.Color(0x0c1a12);
let cycleT = 0, nightK = 0;               // nightK: 0 = full day, 1 = full night
const cycleLen = DAY_LEN + NIGHT_LEN;
const sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
function updateDayNight(dt) {
  cycleT = (cycleT + dt) % cycleLen;
  // day: 0..DAY_LEN, night: DAY_LEN..cycleLen, with FADE-second blends at both boundaries
  let k;
  if (cycleT < DAY_LEN - FADE) k = 0;
  else if (cycleT < DAY_LEN) k = sm((cycleT - (DAY_LEN - FADE)) / FADE);
  else if (cycleT < cycleLen - FADE) k = 1;
  else k = 1 - sm((cycleT - (cycleLen - FADE)) / FADE);
  nightK = k;
  scene.background.copy(SKY_DAY).lerp(SKY_NIGHT, k);
  scene.fog.color.copy(FOG_DAY).lerp(FOG_NIGHT, k);
  scene.fog.near = 400 - 280 * k;
  scene.fog.far = 1600 - 1000 * k;
  hemi.color.copy(HEMI_SKY_DAY).lerp(HEMI_SKY_NIGHT, k);
  hemi.groundColor.copy(HEMI_GND_DAY).lerp(HEMI_GND_NIGHT, k);
  hemi.intensity = 1.15 - 0.65 * k;
  ambient.intensity = 0.35 - 0.2 * k;
  sun.color.copy(SUN_DAY).lerp(SUN_NIGHT, k);
  sun.intensity = 2.7 - 1.2 * k;
  renderer.toneMappingExposure = 1.15 - 0.1 * k;
  starPts.material.opacity = k;
  starPts.visible = k > 0.02;
  // in-game clock: day = 06:00-18:00, night = 18:00-06:00
  const frac = cycleT < DAY_LEN ? cycleT / DAY_LEN * 0.5 : 0.5 + (cycleT - DAY_LEN) / NIGHT_LEN * 0.5;
  tmin = (6 * 60 + frac * 1440) % 1440;
}

let running = false,
  blink = 0;

const susp = { roll: 0, pitch: 0 };
function updateGround(dt) {
  const gas = keys.KeyW || keys.ArrowUp, back = keys.KeyS || keys.ArrowDown, hb = keys.Space;
  const mass = veh.scale || 1, before = pstate.speed;
  const toZero = (v, d) => Math.sign(v) * Math.max(0, Math.abs(v) - d);
  let v = pstate.speed, braking = !!hb;
  if (gas) {
    if (v < -0.5) { v += (30 / mass) * dt; braking = true; }
    else v += veh.accel * (1 - 0.55 * Math.max(0, v / veh.maxFwd)) * dt;
  } else if (back) {
    if (v > 0.5) { v -= (30 / mass) * dt; braking = true; }
    else v -= veh.accel * 0.5 * dt;
  } else v = toZero(v, (1.5 + Math.abs(v) * 0.18) / mass * dt);
  if (hb) v = toZero(v, 14 * dt);
  v = THREE.MathUtils.clamp(v, -veh.maxFwd * 0.3, veh.maxFwd);
  pstate.speed = v;
  const input = touchSteer !== null ? touchSteer
    : (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
  const step = (input ? 4 : 5) * dt;
  pstate.steer += THREE.MathUtils.clamp(input - pstate.steer, -step, step);
  const yaw = pstate.steer * veh.handling * Math.min(1, Math.abs(v) / 12) / (1 + Math.abs(v) / 80) * Math.sign(v) * (hb ? 1.35 : 1);
  pstate.heading += yaw * dt;
  const grip = (hb ? 1.2 : roadAt(pstate.pos.x, pstate.pos.z).d < 7.5 ? 7 : 4) / mass;
  pstate.slip = (pstate.slip - v * yaw * dt * (hb ? 0.75 : 0.25)) * Math.exp(-grip * dt);
  const sh = Math.sin(pstate.heading), ch = Math.cos(pstate.heading);
  pstate.pos.x += (sh * v + ch * pstate.slip) * dt;
  pstate.pos.z += (ch * v - sh * pstate.slip) * dt;
  if (collideCircle(pstate.pos, 1.9)) {
    const impact = Math.abs(pstate.speed);
    if (impact > 16) { beep(90, 0.18, "sawtooth", 0.12); flash("#ffffff", 0.3); }
    if (impact > 8 && crimeCd <= 0) commitCrime(3, 1, "CRASH! WANTED");
    pstate.speed *= 0.25; pstate.slip *= 0.25;
  }
  resolveVsCars();
  const half = 1.475 * mass;
  const front = ride(pstate.pos.x + sh * half, pstate.pos.z + ch * half);
  const rear = ride(pstate.pos.x - sh * half, pstate.pos.z - ch * half);
  pstate.pos.y = (front + rear) / 2;
  player.position.copy(pstate.pos);
  player.rotation.set(-Math.atan2(front - rear, half * 2), pstate.heading, 0);
  const u = player.userData, k = 1 - Math.exp(-(8 / mass) * dt);
  const acc = (pstate.speed - before) / Math.max(dt, 0.001);
  susp.roll += (THREE.MathUtils.clamp(yaw * v * 0.0022 * mass, -0.09, 0.09) - susp.roll) * k;
  susp.pitch += (THREE.MathUtils.clamp(-acc * 0.0022, -0.05, 0.06) - susp.pitch) * k;
  u.body.rotation.set(susp.pitch, 0, susp.roll);
  u.wheels.forEach((w) => (w.rotation.x += (pstate.speed * dt) / (0.52 * mass)));
  u.pivots.forEach((p, i) => { if (i < 2) p.rotation.y = pstate.steer * 0.55; });
  u.tailMat.emissiveIntensity = braking ? 2.5 : 1;
  if (Math.abs(v) > 30) heat += dt * 0.3;
  if (Math.abs(pstate.slip) > 4 || (braking && Math.abs(v) > 16))
    spawnSmoke(pstate.pos.x - sh * 2 + Math.random() - 0.5, pstate.pos.y + 0.3, pstate.pos.z - ch * 2 + Math.random() - 0.5);
}
function updateAir(dt) {
  const up = keys["Space"] ? 1 : 0,
    down =
      keys["ShiftLeft"] || keys["ShiftRight"] || keys["ControlLeft"] ? 1 : 0;
  const fwd = keys["KeyW"] || keys["ArrowUp"] ? 1 : 0,
    back = keys["KeyS"] || keys["ArrowDown"] ? 1 : 0;
  const yaw =
    (keys["KeyA"] || keys["ArrowLeft"] ? 1 : 0) -
    (keys["KeyD"] || keys["ArrowRight"] ? 1 : 0);
  pstate.heading += yaw * 1.5 * dt;
  if (fwd) pstate.speed += veh.accel * dt;
  else if (back) pstate.speed -= veh.accel * dt;
  else pstate.speed *= 1 - 1.4 * dt;
  pstate.speed = Math.max(
    -veh.maxFwd * 0.5,
    Math.min(veh.maxFwd, pstate.speed),
  );
  pstate.vy += (up * 34 - down * 34) * dt;
  if (!up && !down) pstate.vy -= 7 * dt;
  pstate.vy = THREE.MathUtils.clamp(pstate.vy, -30, 34);
  pstate.pos.x += Math.sin(pstate.heading) * pstate.speed * dt;
  pstate.pos.z += Math.cos(pstate.heading) * pstate.speed * dt;
  pstate.pos.y += pstate.vy * dt;
  const gh = hill(pstate.pos.x, pstate.pos.z);
  if (pstate.pos.y < gh) {
    pstate.pos.y = gh;
    pstate.vy = 0;
  }
  if (pstate.pos.y > 260) {
    pstate.pos.y = 260;
    pstate.vy = Math.min(0, pstate.vy);
  }
  pstate.pos.x = THREE.MathUtils.clamp(pstate.pos.x, -WORLD, WORLD);
  pstate.pos.z = THREE.MathUtils.clamp(pstate.pos.z, -WORLD, WORLD);
  player.position.copy(pstate.pos);
  player.rotation.set(
    -(pstate.speed / veh.maxFwd) * 0.28,
    pstate.heading,
    -yaw * 0.22,
  );
  player.userData.mainRotor.rotation.y += 26 * dt;
  player.userData.tailRotor.rotation.x += 40 * dt;
}
function updatePeds(dt) {
  const air = veh.type === "air";
  for (const p of peds) {
    const dx = pstate.pos.x - p.pos.x,
      dz = pstate.pos.z - p.pos.z,
      d2 = dx * dx + dz * dz;
    if (!air && !busted && d2 < 100) {
      p.heading = Math.atan2(-dx, -dz);
      p.flee = 1.2;
      if (d2 < 4 && Math.abs(pstate.speed) > 8) {
        commitCrime(5, 2, "HIT & RUN! WANTED");
        const s = findPedSpot();
        p.pos.set(s.x, hill(s.x, s.z), s.z);
      }
    }
    let speed = 1.2;
    if (p.flee > 0) {
      p.flee -= dt;
      speed = 3.4;
    } else {
      p.turn -= dt;
      if (p.turn <= 0) {
        p.heading += (Math.random() - 0.5) * 1.6;
        p.turn = 1 + Math.random() * 3;
      }
    }
    p.pos.x += Math.sin(p.heading) * speed * dt;
    p.pos.z += Math.cos(p.heading) * speed * dt;
    if (Math.abs(p.pos.x) > WORLD) {
      p.pos.x = Math.sign(p.pos.x) * WORLD;
      p.heading += Math.PI;
    }
    if (Math.abs(p.pos.z) > WORLD) {
      p.pos.z = Math.sign(p.pos.z) * WORLD;
      p.heading += Math.PI;
    }
    p.pos.y = hill(p.pos.x, p.pos.z);
    p.g.position.copy(p.pos);
    p.g.rotation.y = p.heading;
    p.phase += speed * dt * 4;
    const sw = Math.sin(p.phase) * 0.6;
    p.g.userData.legs[0].rotation.x = sw;
    p.g.userData.legs[1].rotation.x = -sw;
    p.g.userData.arms[0].rotation.x = -sw;
    p.g.userData.arms[1].rotation.x = sw;
  }
}

function update(dt) {
  if (!busted) {
    if (veh.type === "air") updateAir(dt);
    else updateGround(dt);
  } else {
    pstate.speed *= 0.85;
    player.position.copy(pstate.pos);
  }

  heat = Math.max(0, heat - dt * 0.25);
  crimeCd = Math.max(0, crimeCd - dt);
  if (heat > 3 && wanted < 1) setWanted(1);
  if (heat > 8) setWanted(Math.min(5, Math.floor(heat / 4)));
  if (heat <= 0.05 && bustMeter <= 0) setWanted(0);

  updatePeds(dt);
  updateParticles(dt);

  for (const t of traffic) {
    const gap = Math.hypot(t.x - pstate.pos.x, t.z - pstate.pos.z);
    if (gap > 5) t.u += (t.dir * t.speed * dt) / t.r.len;
    if (t.u > 1 || t.u < 0) {
      t.dir *= -1;
      t.u = Math.max(0, Math.min(1, t.u));
    }
    const pp = t.r.cur.getPointAt(t.u),
      tt = t.r.cur.getTangentAt(t.u),
      a = Math.atan2(tt.x * t.dir, tt.z * t.dir);
    t.x = pp.x - Math.cos(a) * 3.4;
    t.z = pp.z + Math.sin(a) * 3.4;
    t.car.position.set(t.x, ride(t.x, t.z), t.z);
    t.car.rotation.y = a;
    t.car.userData.wheels.forEach((w) => (w.rotation.x += t.speed * dt * 2));
  }
  for (const a of aiHelis) {
    a.phase += a.sp * dt;
    a.h.position.set(
      a.cx + Math.cos(a.phase) * a.r,
      a.alt,
      a.cz + Math.sin(a.phase) * a.r,
    );
    a.h.rotation.y = -a.phase + Math.PI / 2;
    a.h.userData.mainRotor.rotation.y += 26 * dt;
    a.h.userData.tailRotor.rotation.x += 40 * dt;
  }

  blink += dt;
  minCopDist = 999;
  for (const p of police) {
    const toP = new THREE.Vector3().subVectors(pstate.pos, p.pos);
    toP.y = 0;
    const dist = toP.length();
    minCopDist = Math.min(minCopDist, dist);
    const desired = Math.atan2(toP.x, toP.z);
    let diff = ((desired - p.heading + Math.PI) % (Math.PI * 2)) - Math.PI;
    p.heading += THREE.MathUtils.clamp(diff, -2.4 * dt, 2.4 * dt);
    const target = dist > 9 ? 30 + wanted * 3 : Math.max(0, (dist - 4) * 4);
    p.speed = THREE.MathUtils.lerp(p.speed, target, 0.06);
    p.pos.x += Math.sin(p.heading) * p.speed * dt;
    p.pos.z += Math.cos(p.heading) * p.speed * dt;
    collideCircle(p.pos, 1.9);
    p.pos.y = ride(p.pos.x, p.pos.z);
    p.car.position.copy(p.pos);
    p.car.rotation.y = p.heading;
    p.car.userData.wheels.forEach((w) => (w.rotation.x += p.speed * dt * 2));
    const on = Math.floor(blink * 6) % 2;
    p.car.userData.lights[0].emissiveIntensity = on ? 3 : 0.2;
    p.car.userData.lights[1].emissiveIntensity = on ? 0.2 : 3;
  }
  sirenT += dt;
  if (police.length && sirenT > 0.45) {
    sirenT = 0;
    sirenHi = !sirenHi;
    beep(sirenHi ? 760 : 560, 0.28, "sawtooth", 0.05);
  }

  const canBust = wanted > 0 && !busted && veh.type !== "air";
  if (canBust && minCopDist < 8 && Math.abs(pstate.speed) < 9)
    bustMeter += dt * 0.5;
  else bustMeter -= dt * 0.8;
  bustMeter = Math.max(0, Math.min(1, bustMeter));
  if (bustMeter >= 1) triggerBust();
  const showBust = canBust && bustMeter > 0.02;
  bustWrap.style.opacity = showBust ? 1 : 0;
  bustLabel.style.opacity = showBust ? 1 : 0;
  bustBar.style.width = bustMeter * 100 + "%";

  if (player && player.userData.glow)
    player.userData.glow.emissiveIntensity = 2 + Math.sin(blink * 6) * 0.8;

  if (keys["KeyH"] && !keys._hornLatch) {
    beep(330, 0.3, "square", 0.12);
    keys._hornLatch = true;
  }
  if (!keys["KeyH"]) keys._hornLatch = false;
  if (keys["KeyR"]) {
    pstate.pos.set(SPAWN.x, 0, SPAWN.z);
    pstate.speed = pstate.slip = 0;
    pstate.heading = SPAWN.heading;
    pstate.vy = 0;
    heat = 0;
    bustMeter = 0;
    setWanted(0);
    keys["KeyR"] = false;
  }
  if (keys["KeyV"] && !keys._vLatch) {
    keys._vLatch = true;
    openGarage();
  }
  if (!keys["KeyV"]) keys._vLatch = false;

  if (keys["KeyC"] && !keys._cLatch) {
    keys._cLatch = true;
    camMode = (camMode + 1) % CAM_MODES.length;
    showBanner("VIEW: " + CAM_MODES[camMode]);
  }
  if (!keys["KeyC"]) keys._cLatch = false;
  camYaw += ((keys["KeyE"] ? 1 : 0) - (keys["KeyQ"] ? 1 : 0)) * 1.5 * dt;
  camYaw *= keys["KeyQ"] || keys["KeyE"] ? 1 : 0.9;
  const air = veh.type === "air";
  const speedFrac = Math.min(1, Math.abs(pstate.speed) / veh.maxFwd);
  const chd = pstate.heading + camYaw,
    fx = Math.sin(chd),
    fz = Math.cos(chd);
  const px = pstate.pos.x,
    py = pstate.pos.y,
    pz = pstate.pos.z;
  const mode = CAM_MODES[camMode];
  camera.up.set(0, 1, 0);
  let targetFov = 62;
  if (mode === "CHASE" || mode === "FAR") {
    const dist =
      (mode === "FAR" ? 18 : 11) +
      (air ? 5 : 0) +
      Math.min(6, Math.abs(pstate.speed) * 0.12);
    const hgt =
      (mode === "FAR" ? 9 : 5.2) + (air ? pstate.pos.y * 0.15 + 2 : 0);
    camera.position.lerp(
      new THREE.Vector3(px - fx * dist, py + hgt, pz - fz * dist),
      1 - Math.pow(0.001, dt),
    );
    camera.lookAt(px, py + 1.5, pz);
    targetFov = 62 + (air ? 0 : speedFrac * 12);
  } else if (mode === "TOP") {
    camera.up.set(fx, 0, fz);
    camera.position.set(px, py + 42, pz);
    camera.lookAt(px, py, pz);
    targetFov = 60;
  } else if (mode === "HOOD") {
    camera.position.set(px + fx * 2.4, py + 1.15, pz + fz * 2.4);
    camera.lookAt(px + fx * 14, py + 1.05, pz + fz * 14);
    targetFov = 68 + speedFrac * 8;
  } else {
    // COCKPIT
    camera.position.set(px - fx * 0.1, py + 1.55, pz - fz * 0.1);
    camera.lookAt(px + fx * 12, py + 1.45, pz + fz * 12);
    targetFov = 72 + speedFrac * 8;
  }
  player.visible = mode !== "COCKPIT";
  cockWheel.visible = mode === "COCKPIT" && !air;
  showSteering();
  camera.fov += (targetFov - camera.fov) * 0.2;
  camera.updateProjectionMatrix();
  sun.target.position.copy(pstate.pos);
  sun.position.set(px + 220, 340, pz + 160);
  vignEl.style.opacity = air ? 0 : Math.min(0.55, speedFrac * 0.7);

  updateEngineSound();

  if (air) {
    drawSpeedo(pstate.pos.y, 260);
    speedText.textContent = Math.round(pstate.pos.y);
    speedUnit.textContent = "ALT m";
    gearEl.textContent = pstate.vy > 1 ? "UP" : pstate.vy < -1 ? "DN" : "HOV";
  } else {
    const kmh = Math.abs(pstate.speed) * 3.6;
    drawSpeedo(kmh, 180);
    speedText.textContent = Math.round(kmh);
    speedUnit.textContent = "KM/H";
    gearEl.textContent = pstate.speed < -0.1 ? "R" : keys["Space"] ? "B" : "D";
  }
  drawMinimap();
  biomeEl.textContent = biomeName(pstate.pos.x, pstate.pos.z);
  updateDayNight(dt);
  updateHeadlight();
  clockEl.textContent = `${String(Math.floor(tmin / 60)).padStart(2, "0")}:${String(Math.floor(tmin % 60)).padStart(2, "0")}`;
  clockEl.dataset.night = nightK > 0.5 ? "1" : "0";
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) bannerEl.style.opacity = 0;
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  if (running && player) update(dt);
  renderer.render(scene, camera);
}
animate();
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- GARAGE ----------
const loader = document.getElementById("loader"),
  barFill = document.getElementById("barFill"),
  startBtn = document.getElementById("startBtn"),
  garage = document.getElementById("garage");
let selected = 0;
function renderGarage() {
  garage.innerHTML = "";
  VEHICLES.forEach((v, i) => {
    const card = document.createElement("div");
    card.className = "vcard" + (i === selected ? " sel" : "");
    const hex = "#" + v.color.toString(16).padStart(6, "0");
    card.innerHTML = `<div class="vswatch" style="background:${hex}"></div><div class="vname">${v.name}</div><div class="vtag">${v.type === "air" ? "\u2708 AIR" : "\u{1F697} GROUND"}</div><div class="vdesc">${v.desc}</div>`;
    card.onclick = () => {
      selected = i;
      renderGarage();
    };
    garage.appendChild(card);
  });
}
function openGarage() {
  running = false;
  releaseAll();
  loader.style.display = "flex";
  requestAnimationFrame(() => (loader.style.opacity = 1));
  startBtn.textContent = "SPAWN VEHICLE";
  renderGarage();
}
let lp = 0;
const loadInt = setInterval(() => {
  lp = Math.min(100, lp + 9 + Math.random() * 14);
  barFill.style.width = lp + "%";
  if (lp >= 100) {
    clearInterval(loadInt);
    startBtn.style.opacity = 1;
    renderGarage();
  }
}, 110);
startBtn.addEventListener("click", () => {
  initAudio();
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  makePlayer(VEHICLES[selected]);
  running = true;
  loader.style.opacity = 0;
  setTimeout(() => (loader.style.display = "none"), 500);
  showBanner("WELCOME TO " + biomeName(pstate.pos.x, pstate.pos.z));
  beep(523, 0.1);
  beep(659, 0.1);
  setTimeout(() => beep(784, 0.2), 120);
});
