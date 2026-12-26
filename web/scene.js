import * as THREE from './assets/three.module.min.js';

// Decorative, entirely original voxel Overworld. It has no connection to runtime
// account/world snapshots, and sends no gameplay inputs.
export function mountScene(holder){
  if(!holder || !window.WebGL2RenderingContext)return;
  let renderer;
  try{renderer=new THREE.WebGLRenderer({antialias:false,alpha:false,powerPreference:'low-power'});}catch(_){return;}
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x96c9dc);scene.fog=new THREE.Fog(0xabcbd2,32,70);
  const camera=new THREE.PerspectiveCamera(53,1,.15,110);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(0x96c9dc);
  scene.add(new THREE.HemisphereLight(0xd7efff,0x697a43,2.45));const sunLight=new THREE.DirectionalLight(0xffdfb0,2.4);sunLight.position.set(-12,22,9);scene.add(sunLight);
  const world=new THREE.Group();scene.add(world);
  let seed=48207;const rng=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  const choose=x=>x[Math.floor(rng()*x.length)];
  function tex(palette,fringe=null){
    const cv=document.createElement('canvas');cv.width=cv.height=16;const ctx=cv.getContext('2d');
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ctx.fillStyle=choose(fringe&&y<3?fringe:palette);ctx.fillRect(x,y,1,1);}
    const t=new THREE.CanvasTexture(cv);t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestMipmapNearestFilter;t.colorSpace=THREE.SRGBColorSpace;return t;
  }
  const grassTex=tex(['#85b54a','#7aa842','#8bb94f','#70a03d','#91bf55','#79ac45']);
  const sideTex=tex(['#805638','#956c47','#785237','#a6794c','#744d34'],['#73a33d','#81b64a','#639738']);
  const dirtTex=tex(['#8c603c','#765139','#9b7048','#72513b','#855a3c','#a8774f']);
  const stoneTex=tex(['#93958a','#a2a294','#858c84','#a4a79b']);
  const leafTex=tex(['#4c8f3c','#3a7132','#4a8038','#639c45','#2f6833','#588e3c']);
  const barkTex=tex(['#795037','#62462d','#8a633b','#9a6a40','#6b4b2c']);
  const pathTex=tex(['#ba9a62','#ae8c59','#c0a36b','#b89b67']);
  const woolTex=tex(['#e0e2d7','#f6f4e9','#d5d9d0','#edeee2','#e9eadd']);
  const mat=(color,map)=>new THREE.MeshStandardMaterial({color,map,roughness:1,metalness:0});
  const grass=mat(0xffffff,grassTex),side=mat(0xffffff,sideTex),dirt=mat(0xffffff,dirtTex),stone=mat(0xffffff,stoneTex),leaf=mat(0xffffff,leafTex),bark=mat(0xffffff,barkTex),path=mat(0xffffff,pathTex),wool=mat(0xffffff,woolTex);
  const water=mat(0x4b9dc5),sand=mat(0xcfbb80),pink=mat(0xe8918c),pigDeep=mat(0xc7737c),snout=mat(0xffaaa3),face=mat(0xb2aea3),dark=mat(0x34312d),hoof=mat(0x665f57),white=mat(0xfbf8e7),ear=mat(0xb98c87);
  const unit=new THREE.BoxGeometry(1,1,1),dummy=new THREE.Object3D();
  function batch(material,entries){
    if(!entries.length)return;
    const mesh=new THREE.InstancedMesh(unit,material,entries.length);
    entries.forEach(([x,y,z,w=1,h=1,d=1],i)=>{dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true;world.add(mesh);return mesh;
  }
  const ground=[],under=[],stones=[],waterBlocks=[],banks=[],paths=[],trees=[],leaves=[],flowerRed=[],flowerYellow=[],stems=[];
  const riverX=z=>-9+Math.sin((z+7)*.13)*5;
  function terrainHeight(x,z){
    if(z>=-6&&x>-2&&x<13)return 0;
    if(Math.abs(x-riverX(z))<2.2)return -1;
    const height=(Math.sin(x*.20+z*.10)+Math.cos(z*.21)+Math.sin(z*.29-x*.11))*0.6+(z<-19?1.35:0);
    return Math.max(0,Math.min(3,Math.round(height)));
  }
  for(let x=-25;x<=25;x++)for(let z=-43;z<=11;z++){
    const h=terrainHeight(x,z),dx=Math.abs(x-riverX(z));
    if(dx<2.2&&!(z>-6&&x>-2)){waterBlocks.push([x,-.32,z,1,.38,1]);banks.push([x,-.69,z,1,.65,1]);continue;}
    const isPath=Math.abs(x+2.7+Math.sin(z*.16)*2.5)<1.1 && z>-16 && z<12;
    const isBank=dx<3.2;
    if(isPath)paths.push([x,h-.5,z]);else if(isBank)banks.push([x,h-.5,z]);else if(h>=3&&z<-27&&rng()>.55)stones.push([x,h-.5,z]);else ground.push([x,h-.5,z]);
    // Only side faces exposed by different terrain heights require lower blocks.
    const floor=Math.min(h-1,terrainHeight(x-1,z),terrainHeight(x+1,z),terrainHeight(x,z-1),terrainHeight(x,z+1));
    for(let k=h-2;k>=floor-1;k--)under.push([x,k+.5,z]);
  }
  batch([side,side,grass,dirt,side,side],ground);batch(dirt,under);batch(stone,stones);batch(water,waterBlocks);batch(sand,banks);batch(path,paths);
  function tree(x,z,size=1){
    const h=terrainHeight(x,z),base=h,stemHeight=Math.round(3.8*size);
    for(let y=0;y<stemHeight;y++)trees.push([x,base+.5+y,z,.78*size,1,.78*size]);
    for(let y=stemHeight-2;y<=stemHeight+1;y++){const radius=y===stemHeight+1?1:2;for(let i=-radius;i<=radius;i++)for(let j=-radius;j<=radius;j++){if(Math.abs(i)===radius&&Math.abs(j)===radius&&rng()<.7)continue;leaves.push([x+i*size,base+y+.45,z+j*size,1.05*size,1.05*size,1.05*size]);}}
  }
  const points=[[-18,4],[-14,-3],[-20,-12],[-5,-8],[-17,-21],[-23,-29],[-3,-24],[7,-25],[15,-22],[21,-14],[18,-4],[16,6],[24,-34],[-14,-36],[2,-39],[11,-33]];
  points.forEach(([x,z],i)=>tree(x,z,.85+(i%3)*.13));batch(bark,trees);batch(leaf,leaves);
  for(let i=0;i<75;i++){const x=Math.round(-21+rng()*41),z=Math.round(-30+rng()*39);if(Math.abs(x-riverX(z))<3.8||Math.abs(x+2.7+Math.sin(z*.16)*2.5)<1.5)continue;const h=terrainHeight(x,z);stems.push([x,h+.19,z,.08,.38,.08]);(i%2?flowerRed:flowerYellow).push([x,h+.43,z,.23,.17,.23]);}
  batch(mat(0x46833b),stems);batch(mat(0xe3624d),flowerRed);batch(mat(0xffd24d),flowerYellow);
  // Extra silhouettes in the distant forest and pixel cloud formations.
  const cloudMaterial=new THREE.MeshBasicMaterial({color:0xf6f2dd});const clouds=[];
  const sun=new THREE.Mesh(new THREE.BoxGeometry(5,5,.3),new THREE.MeshBasicMaterial({color:0xffe8a3}));sun.position.set(18,20,-56);scene.add(sun);
  for(const [x,y,z,w] of [[-19,15,-36,9],[-4,19,-52,12],[15,16,-45,8],[30,21,-61,11]]){
    const group=new THREE.Group();group.position.set(x,y,z);const blocks=[[0,0,0,w,.6,2.0],[-w*.25,.7,-.2,w*.5,.8,2.2],[w*.29,.3,1.1,w*.42,.4,1.6]];
    for(const [bx,by,bz,bw,bh,bd] of blocks){const m=new THREE.Mesh(unit,cloudMaterial);m.position.set(bx,by,bz);m.scale.set(bw,bh,bd);group.add(m);}scene.add(group);clouds.push({group,x});
  }
  // Original block animals. Poses are purely decorative, never protocol actions.
  function box(parent,material,x,y,z,w,h,d){const m=new THREE.Mesh(unit,material);m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;}
  const animals=[];
  function animal(kind,x,z,phase,scale,yaw){
    const sheep=kind==='sheep',g=new THREE.Group(),body= new THREE.Group();g.add(body);g.position.set(x,terrainHeight(x,z),z);g.scale.setScalar(scale);g.rotation.y=yaw;world.add(g);
    const skin=sheep?wool:pink;
    box(body,skin,0,1.13,-.1,sheep?1.02:1.01,sheep?.96:.78,1.58);
    if(sheep){box(body,white,-.47,1.34,-.12,.16,.59,1.13);box(body,wool,.48,1.12,-.38,.15,.64,.61);}
    const legs=[];
    for(let i=0;i<4;i++){const lx=i%2===0?-.33:.33,lz=i<2?-.58:.50;const joint=new THREE.Group();joint.position.set(lx,.76,lz);g.add(joint);legs.push(joint);box(joint,sheep?face:pigDeep,0,-.31,0,.22,.61,.24);box(joint,sheep?hoof:pigDeep,0,-.63,.01,.245,.15,.25);}
    const head=new THREE.Group();head.position.set(0,1.43,.64);body.add(head);
    box(head,skin,0,0,.3,.78,.72,.78);
    if(sheep){
      box(head,face,0,-.035,.7,.62,.49,.12);box(head,white,0,.34,.54,.71,.15,.39);
      box(head,face,-.48,.03,.33,.20,.29,.36);box(head,face,.48,.03,.33,.20,.29,.36);box(head,ear,-.54,.04,.52,.10,.12,.10);box(head,ear,.54,.04,.52,.10,.12,.10);
      box(head,white,-.18,.04,.78,.17,.16,.055);box(head,white,.18,.04,.78,.17,.16,.055);box(head,dark,-.17,.04,.818,.10,.12,.045);box(head,dark,.17,.04,.818,.10,.12,.045);box(head,ear,0,-.19,.79,.31,.15,.09);
    }else{
      box(head,pigDeep,-.28,.38,.24,.19,.28,.23);box(head,pigDeep,.28,.38,.24,.19,.28,.23);box(head,snout,0,-.16,.77,.53,.31,.24);
      box(head,dark,-.19,.08,.7,.105,.115,.065);box(head,dark,.19,.08,.7,.105,.115,.065);
      box(head,pigDeep,-.14,-.15,.905,.085,.105,.045);box(head,pigDeep,.14,-.15,.905,.085,.105,.045);
      box(body,pigDeep,.19,1.15,-1.03,.16,.16,.27);box(body,pigDeep,.30,1.22,-1.16,.16,.27,.16);
    }
    animals.push({g,body,head,legs,x,z,phase,scale,yaw});
  }
  animal('sheep',3.55,4.6,.2,1.13,-.35);
  animal('pig',7.1,4.5,2.1,1.1,.42);
  animal('sheep',6.15,0.0,4.2,.96,-.8);
  animal('pig',10.25,.6,6.1,.92,-.35);
  animal('sheep',1.4,-3.5,8.5,.86,.5);

  let targetX=0,baseX=0,baseY=6,baseZ=13,mobile=false;
  function resize(){
    const w=holder.clientWidth,h=holder.clientHeight;if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;
    mobile=w/h<1.4;
    camera.fov=mobile?57:51;camera.updateProjectionMatrix();
    baseX=mobile?4.8:0.3;baseY=mobile?5.6:6.5;baseZ=mobile?12.6:14.4;
    targetX=mobile?4.2:0;
    camera.position.set(baseX,baseY,baseZ);camera.lookAt(targetX,mobile?1.6:2.8,-10);
    renderer.render(scene,camera);
  }
  holder.append(renderer.domElement);const observer=new ResizeObserver(resize);observer.observe(holder);resize();holder.classList.add('webgl');
  let px=0,py=0,vis=true,last=0,frame=0,disposed=false;
  holder.addEventListener('pointermove',e=>{const b=holder.getBoundingClientRect();px=(e.clientX-b.left)/Math.max(1,b.width)-.5;py=(e.clientY-b.top)/Math.max(1,b.height)-.5;},{passive:true});
  holder.addEventListener('pointerleave',()=>{px=0;py=0;});
  const intersection=new IntersectionObserver(e=>{vis=e[0]?.isIntersecting!==false;});intersection.observe(holder);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let origin=performance.now();
  function animate(t){
    if(disposed)return;frame=requestAnimationFrame(animate);
    if(!vis||document.hidden||t-last<33||reduced.matches)return;last=t;
    const seconds=(t-origin)/1000;
    const targetCamX=baseX+px*(mobile?.2:.6),targetCamY=baseY+py*.28;
    camera.position.x+=(targetCamX-camera.position.x)*.08;camera.position.y+=(targetCamY-camera.position.y)*.08;camera.lookAt(targetX+px*.32,(mobile?1.6:2.8)+py*.16,-10);
    for(const a of animals){
      const t=seconds+a.phase,walk=Math.max(0,Math.sin(t*.47)),step=(1+Math.sin(t*.48))*.5;
      a.g.position.x=a.x+Math.sin(t*.4)*.42;a.g.position.z=a.z+Math.cos(t*.34)*.28;
      a.g.rotation.y=a.yaw+Math.sin(t*.25)*.34;a.body.position.y=Math.sin(t*7)*.025*walk;
      for(let i=0;i<4;i++)a.legs[i].rotation.x=Math.sin(t*5.5+(i===0||i===3?0:Math.PI))*.25*walk;
      const graze=Math.max(0,Math.sin(t*.65));
      a.head.rotation.x=.48*graze;a.head.rotation.y=Math.sin(t*.8)*.13;a.head.position.y=1.43-.20*graze;a.head.position.z=.64+.12*graze;
    }
    for(const c of clouds)c.group.position.x=c.x+Math.sin(seconds*.09+c.x)*.8;
    renderer.render(scene,camera);
  }
  if(!reduced.matches)frame=requestAnimationFrame(animate);
  function cleanup(){
    if(disposed)return;disposed=true;cancelAnimationFrame(frame);observer.disconnect();intersection.disconnect();
    const geometries=new Set(),materials=new Set(),textures=new Set();
    scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m){materials.add(m);if(m.map)textures.add(m.map);}});
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer.dispose();renderer.domElement.remove();
  }
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();holder.classList.remove('webgl');cleanup();},{once:true});
  window.addEventListener('pagehide',cleanup,{once:true});
}
