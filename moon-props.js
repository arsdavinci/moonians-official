// Built only when an event is visible. Batch static shapes by vertex colour.
import * as T from 'three';
import {mergeGeometries} from './vendor/three/BufferGeometryUtils.js';

const gold=0xffb33f, pink=0xfa69a8, ice=0x66fff2;
function kit() {
  const parts=[];
  function part(geo,c,x,y,z) {
    const g=geo.index?geo.toNonIndexed():geo;
    g.deleteAttribute('uv');
    const color=new T.Color(c), a=new Float32Array(g.attributes.position.count*3);
    for (let i=0;i<a.length;i+=3) color.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));
    parts.push(g.translate(x,y,z));
  }
  const orb=(c,x,y,z,w,h,d,r=0)=>part(new T.SphereGeometry(1,20,12).scale(w,h,d).rotateZ(r),c,x,y,z);
  const ring=(c,x,y,z,r,t)=>part(new T.TorusGeometry(r,t,8,48).rotateX(Math.PI/2),c,x,y,z);
  function badge(x,y,z,size,lunar) {
    const shape=new T.Shape();
    if (lunar) {
      shape.moveTo(.34,.94);
      shape.bezierCurveTo(-1.2,1.35,-1.58,-.82,-.19,-1);
      shape.bezierCurveTo(.62,-1.09,1.09,-.46,.98,.18);
      shape.bezierCurveTo(.27,-.8,-.79,.46,.34,.94);
    } else {
      for (let i=0;i<10;i++) {
        const angle=i*Math.PI/5, r=i%2?.55:1;
        shape[i?'lineTo':'moveTo'](r*Math.sin(angle),r*Math.cos(angle));
      }
      shape.closePath();
    }
    part(new T.ExtrudeGeometry(shape,{depth:.18,bevelThickness:.08,bevelSize:.06,bevelSegments:3}).scale(size,size,size),gold,x,y,z);
  }
  function bake() {
    const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,metalness:.22,roughness:.29}));
    parts.forEach(g=>g.dispose());
    return mesh;
  }
  return {orb,part,ring,badge,bake};
}
function bunny() {
  const {orb,ring,badge,part,bake}=kit();
  orb(pink,0,-.11,0,.43,.139,.43);ring(ice,0,-.12,0,.422,.012);
  orb(0x54dbee,0,.012,0,.29,.27,.29);ring(gold,0,0,0,.297,.018);
  orb(0x22194c,0,.066,.226,.192,.143,.074);
  for (const s of [-1,1]) {
    orb(0xfff0fa,s*.18,.324,0,.09,.215,.079,-s*.38);
    orb(pink,s*.18,.334,.039,.057,.164,.047,-s*.38);
    orb(gold,s*.13,.208,0,.1,.042,.1,-s*.38);
    part(new T.TorusGeometry(.035,.009,6,14,Math.PI),ice,s*.078,.068,.298);
    orb(gold,s*.22,-.214,0,.075,.033,.068);
  }
  badge(0,-.09,.43,.066,true);
  part(new T.TorusGeometry(.041,.01,6,18),gold,0,-.28,0);
  part(new T.BoxGeometry(.31,.19,.05),0xffeddf,0,-.406,0);
  for(const s of [-1,1]) {
    part(new T.BoxGeometry(.177,.009,.014).rotateZ(s*.55),0xeb829a,s*.077,-.365,.025);
    orb(0xf84182,s*.016,-.412,.038,.025,.045,.018,-s*.64);
  }
  return bake();
}
function show() {
  const {ring,badge,part,bake}=kit(), stage=new T.Group();
  for(const [r,thick,c] of [[2.16,.125,gold],[1.974,.038,pink],[1.91,.015,ice]]) {
    part(new T.TorusGeometry(r,thick,12,60,Math.PI),c,0,.72,-.98);
  }
  ring(pink,0,.69,0,2.56,.05);ring(gold,0,.725,0,2.45,.024);
  for (const s of [-1,1]) badge(s*1.81,1.92,-.88,.205,false);
  badge(0,2.97,-.862,.334,true);
  stage.add(bake());
  const lights=new T.InstancedMesh(new T.BoxGeometry(.155,1,.16),new T.MeshBasicMaterial(),17);
  const transform=new T.Matrix4();
  for (let i=0;i<17;i++) lights.setColorAt(i,new T.Color([ice,pink,0xc898ff,0xffe380][i%4]));
  stage.add(lights);
  // 15 low-frequency RMS samples/s, taken from live.mp3 offline.
  // No client-side audio analysis, and the same show plays with sound off.
  const envelope=atob('AwQHCwwRFRhwWjlZZmBCW1dVN7O90NHetHWq///pjq/47umqb6D/8+iBqeq7s4GE1MCkmImt1raYaI/Ota+FnczCj29ul8SjYqCkzLmPe32rzqp9hKjKzZ9sdsK9q5eJus6ud26QvqB7fJjG297TZo/l5O6YpOX/+MdxjP//4oqp6M2yk3OxzqqYd6ndw5xyf9nCroOTz6+3dJOGrYJgsJWtjWNzcJuickOixP/AWWmOy5JhfYG2voZhdXmpp36ei7zR5tN5h+r/9LeKqv/z5GWM/fH0p5Ta0MOgY5XVsp5+stDAuIRcqtGson613K1vb3+2sJGFncvStoVzks2rcoSfz8C7iWWj0bWSg57Srop4brW/jGqHtd/R4Y2Ax//z2I25///ufYHk9OzAh7b0x7NvlNe7opOV4bGrjlSZz7CckLXVroBxdau4knuUuMu9cIGGx7yRgZXOx7yMapHRsZ6GmNPVupByqaJzO+/iu8pxhoed79DEqZB5xbusmqWDcaXt2ox/PXSxve27vY6Eloh3eIehooPu/+LRc3uFuf+rmo6LdK/Hk3LAnoyS/9rKwU2Enrb8koKVUHXApG+Oleba+OLFn52NfHzt/K+nqpKiw5OEfZKcdsn+2NFobLrF/9yUooJ6VWRxnaWMW7f88evAj5GXyPzc5c/L09HJlJ6xjYSm/cy9YmGezv/Rv49ycWZQc5S8o3m14MO2oHaSfszduZ54gJyAh224t7yf/v/T2Xp1p63t2cOoTE5udXK2kn1xhOfb1r+KiYF8+f3lzKKH0+C7mIuThb7///+yXYe09eHcwZR8V1ZnlI+SdX69vtu6rKeertrb2e/34uHCrbyyxs274fa6yrOSvbG6/+3338/KlsqI5MOjxN3S2cOkqsXL2Ojj883/yq3PyMHVtt3+5cW9qcTQ59/O1+vIy7J+i77Xq/Pm5dHUr63Bxejd0v/T08/ExMXM5ejX2+Llw5jEvdvW7NL7wc23qr7Iz8K4r7ukXWw6QpNujFlnZG1NRSgePDQtJSgaEAcC');
  stage.userData.level=t=>envelope.charCodeAt(Math.max(0, Math.min(envelope.length-1, Math.floor(t*15))))/255;
  stage.userData.beat=t=>{
    for(let i=0;i<17;i++){
      const h=.14+(.65*stage.userData.level(t-.025*Math.abs(i-8))+.18+.17*Math.cos(i*2+t*8))*(.91-.06*Math.abs(i-8));
      lights.setMatrixAt(i,transform.makeScale(1,h,1).setPosition((i-8)*.202,.71+h/2,-1.72));
    }
    lights.instanceMatrix.needsUpdate=true;
  };
  stage.userData.beat(0);
  return stage;
}
export function create({scene}) {
  let stage,ship;
  function add(object,name) {
    object.name=name;
    object.visible=false; scene.add(object); return object;
  }
  return {stage:()=>stage??=add(show(),'Crescent Stage'),ship:()=>ship??=add(bunny(),'Moon Post')};
}
