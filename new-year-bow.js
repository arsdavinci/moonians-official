import * as T from 'three';
import {GLTFLoader} from './vendor/three/GLTFLoader.js';

// A quilted zabuton with gold piping. Local coordinates are in stage units.
function zabuton(){
  const seat=new T.Group();
  const border=[];
  const geo=new T.SphereGeometry(1,56,24);
  const p=geo.attributes.position, color=[];
  const dye=new T.Color(0xc51646);
  const curve=(v,n)=>Math.sign(v)*Math.pow(Math.abs(v),n);
  for(let i=0;i<p.count;i++){
    const x=curve(p.getX(i),.32),z=curve(p.getZ(i),.32),y=curve(p.getY(i),.67);
    p.setXYZ(i,.585*x,.088*y*(.74+.23*(x*x+z*z)),.647*z);
    const radius=Math.hypot(x,z+.12);
    const contact=y>0 ? 1-.76*Math.exp(-Math.pow(radius/.79,4)) : .75;
    color.push(dye.r*contact,dye.g*contact,dye.b*contact);
    if(Math.abs(y)<.001 && border.length<56) border.push(new T.Vector3(.588*x,0,.65*z));
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geo.computeVertexNormals();
  seat.add(new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.85})));
  const piping=new T.TubeGeometry(new T.CatmullRomCurve3(border,true),112,.009,6,true);
  seat.add(new T.Mesh(piping,new T.MeshBasicMaterial({color:0xffcf74})));
  seat.position.set(0,.794,.125);
  return seat;
}
function release(group) {
  group.removeFromParent();
  group.traverse(m=>{
    if(!m.isMesh) return;
    m.skeleton?.dispose();
    m.geometry.dispose();
    m.material.map?.dispose();
    m.material.dispose();
  });
}
// Meshy's base colour already contains occlusion. Add a soft key and a
// lavender rim in view space so stage flashes never wash out the faces.
function silk(map){
  const mat=new T.MeshMatcapMaterial({map,toneMapped:false});
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
      float key = max(0.,dot(normal,normalize(vec3(-.45,.68,.75))));
      float edge = pow(1.-max(0.,normal.z),3.);
      outgoingLight = diffuseColor.rgb * (.76 + .57 * key)
        + edge * vec3(.18,.12,.24) + vec3(.048,.032,.021) * pow(key,16.);
      #include <opaque_fragment>
    `);
  };
  return mat;
}
export async function greeting(scene) {
  const loader=new GLTFLoader();
  const loaded=await Promise.allSettled(['ran','pyon'].map(name=>
    loader.loadAsync('assets/city/events/'+name+'-seiza.glb?v=1')));
  if(loaded.some(r=>r.status==='rejected')){
    for(const r of loaded) if(r.status==='fulfilled') release(r.value.scene);
    throw loaded.find(r=>r.status==='rejected').reason;
  }
  const pair=new T.Group();
  const players=loaded.map(({value},i)=>{
    const base=new T.Group(), actor=value.scene;
    base.position.set(i ? .62 : -.62,0,.02);
    const size=i?1.82:1.87;
    actor.scale.setScalar(size);
    actor.position.set(i?0:-.015,.853+size/2,0);
    actor.rotation.y=i?-.04:.04;
    actor.traverse(obj=>{
      if(!obj.isMesh) return;
      // The face should stay softly lit even during a flash on the city screens.
      const old=obj.material;
      obj.material=silk(old.map);
      old.dispose();
      obj.frustumCulled=false;
    });
    const mixer=new T.AnimationMixer(actor);
    const action=mixer.clipAction(value.animations[0]);
    action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;
    action.play();action.paused=true;
    base.add(zabuton(),actor);pair.add(base);
    return t=>{action.time=Math.min(4.99,Math.max(0,t-i*.105));mixer.update(0);};
  });
  pair.visible=false;scene.add(pair);
  let previous;
  return {
    get visible(){return pair.visible;},
    hide(){pair.visible=false;},
    play(age,still){
      pair.visible=true;
      const t=still?0:Math.min(5.1,age);
      if(t!==previous) for(const sample of players) sample(t);
      previous=t;
    },
    dispose(){release(pair);}
  };
}
