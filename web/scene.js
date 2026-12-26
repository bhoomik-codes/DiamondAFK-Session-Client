import * as THREE from './assets/three.module.min.js';

export function mountScene(holder){
  if(!holder || !window.WebGL2RenderingContext)return;
  const scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-7,7,4,-4,0.1,100);
  camera.position.set(11,8.5,13);camera.lookAt(0,.4,0);
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setClearColor(0x000000,0);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  holder.append(renderer.domElement);holder.classList.add('webgl');
  const rig=new THREE.Group();scene.add(rig);
  scene.add(new THREE.HemisphereLight(0xc9ffdf,0x243c29,2.5));
  const light=new THREE.DirectionalLight(0xaef5d9,2.2);light.position.set(-5,8,4);scene.add(light);
  const edgeMat=new THREE.LineBasicMaterial({color:0x567d67,transparent:true,opacity:.62});
  const grid=new THREE.GridHelper(14,14,0x355743,0x355743);grid.position.y=-1.37;const gm=grid.material;gm.transparent=true;gm.opacity=.52;rig.add(grid);
  const cubeGeom=new THREE.BoxGeometry(.95,.8,.95);
  const grassTop=new THREE.MeshStandardMaterial({color:0x365e42,roughness:.82});
  const grassSide=new THREE.MeshStandardMaterial({color:0x263e2d,roughness:1});
  const darkSide=new THREE.MeshStandardMaterial({color:0x192c25,roughness:1});
  const rock=new THREE.MeshStandardMaterial({color:0x2a4738,roughness:.9});
  const chunks=new THREE.Group();rig.add(chunks);
  for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++){
    const mats=[grassSide,grassSide,(x+z)%3===0?rock:grassTop,darkSide,grassSide,grassSide];
    const block=new THREE.Mesh(cubeGeom,mats);block.position.set(x,-.42,z);chunks.add(block);const line=new THREE.LineSegments(new THREE.EdgesGeometry(cubeGeom),edgeMat);line.position.copy(block.position);chunks.add(line);
  }
  const baseGeom=new THREE.BoxGeometry(5,.14,5);
  const base=new THREE.Mesh(baseGeom,new THREE.MeshBasicMaterial({color:0x294e3b}));base.position.set(0,-.9,0);chunks.add(base);
  const crystal=new THREE.Group();crystal.position.y=1.9;rig.add(crystal);
  // A faceted octagonal crystal with separate face tones, inspired by voxel gemstones.
  const n=8,r=1.17,sides=[],colors=[];const palette=[0x65d8c2,0x24967e,0x95eac7,0x40c2ad,0xc4f8dc,0x318e7f,0x63c4ba,0x3ba98e];
  function point(i,rad,y){const a=(i/n)*Math.PI*2;return [Math.cos(a)*rad,y,Math.sin(a)*rad];}
  function tri(a,b,c,hex){sides.push(...a,...b,...c);const col=new THREE.Color(hex);for(let j=0;j<3;j++)colors.push(col.r,col.g,col.b);}
  for(let i=0;i<n;i++){
    let j=(i+1)%n, a=point(i,r,.46),b=point(j,r,.46),c=point(i,r*.53,1.02),d=point(j,r*.53,1.02);
    tri(a,b,c,palette[i]);tri(b,d,c,palette[i]);tri(c,d,[0,1.02,0],0xc9fae1);
    tri(a,[0,-1.48,0],b,palette[(i+1)%n]);
  }
  const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.Float32BufferAttribute(sides,3));geom.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geom.computeVertexNormals();
  const gemMat=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.28,roughness:.22,side:THREE.DoubleSide});crystal.add(new THREE.Mesh(geom,gemMat));
  const outlines=new THREE.LineSegments(new THREE.EdgesGeometry(geom,14),new THREE.LineBasicMaterial({color:0xc1fbe0,transparent:true,opacity:.38}));crystal.add(outlines);
  const shadowMaterial=new THREE.MeshBasicMaterial({color:0x77d9ae,transparent:true,opacity:.18,side:THREE.DoubleSide});
  const ring=new THREE.Mesh(new THREE.RingGeometry(1.27,1.32,32),shadowMaterial);ring.rotateX(-Math.PI/2);ring.position.y=.03;rig.add(ring);
  const ring2=new THREE.Mesh(new THREE.RingGeometry(1.82,1.86,32),shadowMaterial);ring2.rotateX(-Math.PI/2);ring2.position.y=.035;rig.add(ring2);
  const dotGeom=new THREE.BoxGeometry(.095,.095,.095),dotMat=new THREE.MeshBasicMaterial({color:0x8ae3af});
  for(const [x,y,z] of [[-3.2,1.5,.6],[2.8,2.5,-.2],[2.9,.8,2.5],[-1.8,2.8,-2.8]]){const dot=new THREE.Mesh(dotGeom,dotMat);dot.position.set(x,y,z);rig.add(dot);}
  function resize(){const {clientWidth:w,clientHeight:h}=holder;if(w<1||h<1)return;renderer.setSize(w,h,false);const aspect=w/h;const extent=4.1;camera.left=-extent*aspect;camera.right=extent*aspect;camera.top=extent;camera.bottom=-extent;camera.updateProjectionMatrix();renderer.render(scene,camera);}
  const observer=new ResizeObserver(resize);observer.observe(holder);resize();
  let px=0,py=0,visible=true,last=0,frame=0;
  holder.addEventListener('pointermove',e=>{const b=holder.getBoundingClientRect();px=(e.clientX-b.left)/b.width-.5;py=(e.clientY-b.top)/b.height-.5;},{passive:true});
  holder.addEventListener('pointerleave',()=>{px=0;py=0;});
  const intersection=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting!==false;});intersection.observe(holder);
  // Capped 30fps; no background rendering or offscreen rendering.
  function animate(t){frame=requestAnimationFrame(animate);if(!visible||document.hidden||t-last<33)return;last=t;crystal.rotation.y=t*.0003;crystal.position.y=1.95+Math.sin(t*.00145)*.18;rig.rotation.y+=(px*.2-rig.rotation.y)*.09;rig.rotation.x+=(py*.13-rig.rotation.x)*.09;renderer.render(scene,camera);}
  frame=requestAnimationFrame(animate);
  const fail=e=>{e.preventDefault();cancelAnimationFrame(frame);holder.classList.remove('webgl');renderer.domElement.remove();};
  renderer.domElement.addEventListener('webglcontextlost',fail,{once:true});
  window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);observer.disconnect();intersection.disconnect();scene.traverse(o=>{o.geometry?.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose();});renderer.dispose();},{once:true});
}
