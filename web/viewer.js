import * as THREE from './assets/three.module.min.js';
function blockColor(name){name=String(name);if(/grass|moss|leaves|fern|vine/.test(name))return 0x649a4c;if(/dirt|mud|wood|log|planks/.test(name))return 0x917353;if(/sand|sandstone/.test(name))return 0xd8cc98;if(/water|ice/.test(name))return 0x5692c5;if(/lava/.test(name))return 0xe16528;if(/snow|quartz/.test(name))return 0xf1f0e6;if(/glass/.test(name))return 0xadd0c7;return 0x8b9894;}
function validBlocks(snapshot){const p=snapshot.position;if(!p||![p.x,p.y,p.z,snapshot.yaw,snapshot.pitch].every(Number.isFinite)||!Array.isArray(snapshot.blocks))return null;return snapshot.blocks.filter(b=>[b.x,b.y,b.z].every(Number.isFinite)&&!/(^|_)air$/.test(String(b.name))).slice(0,8000);}
export function renderViewer(holder,snapshot){
  const initial=validBlocks(snapshot);
  if(!initial?.length){holder.textContent='No valid solid blocks or orientation were received for this snapshot.';return()=>{};}
  let renderer;try{renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'low-power'});}catch(_){holder.textContent='WebGL is unavailable for this read-only block view.';return()=>{};}
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x101918);scene.fog=new THREE.Fog(0x101918,8,30);
  scene.add(new THREE.HemisphereLight(0xbbe5d7,0x354137,2.2));const light=new THREE.DirectionalLight(0xe6f2da,1.8);light.position.set(8,12,9);scene.add(light);
  const cube=new THREE.BoxGeometry(1,1,1),mat=new THREE.MeshStandardMaterial({roughness:1});const mesh=new THREE.InstancedMesh(cube,mat,8000);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;const dummy=new THREE.Object3D(),color=new THREE.Color();scene.add(mesh);
  const camera=new THREE.PerspectiveCamera(75,1,.025,40);camera.position.set(0,1.62,0);camera.rotation.order='YXZ';
  holder.append(renderer.domElement);const render=()=>{const w=holder.clientWidth;if(!w)return;renderer.setSize(w,280,false);camera.aspect=w/280;camera.updateProjectionMatrix();renderer.render(scene,camera);};const observer=new ResizeObserver(render);observer.observe(holder);
  let disposed=false;
  function update(snap){
    if(disposed)return false;
    const valid=validBlocks(snap);if(!valid?.length)return false;
    const p=snap.position;
    for(let i=0;i<valid.length;i++){const b=valid[i];dummy.position.set(b.x+.5-p.x,b.y+.5-p.y,b.z+.5-p.z);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,color.setHex(blockColor(b.name)));}
    mesh.count=valid.length;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;camera.rotation.set(snap.pitch,snap.yaw,0);render();return true;
  }
  const cleanup=()=>{if(disposed)return;disposed=true;observer.disconnect();cube.dispose();mat.dispose();mesh.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();};
  cleanup.update=update;update(snapshot);return cleanup;
}
