import * as T from 'three';
import {mergeGeometries} from './vendor/three/BufferGeometryUtils.js';

const red=0xd11037, snow=0xfff9ee, gold=0xffbd29, pine=0x007459;
const v=(...a)=>new T.Vector3(...a);

// Bake each multicolour prop into one mesh. Repeats share its geometry.
export function sculpt(build) {
  const parts=[];
  function piece(g,tint,x=0,y=0,z=0) {
    if (g.index) g=g.toNonIndexed();
    g.deleteAttribute('uv');
    const colors=new Float32Array(g.attributes.position.count*3), c=new T.Color(tint);
    for(let i=0;i<colors.length;i+=3)c.toArray(colors,i);
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    parts.push(g.translate(x,y,z));
  }
  const ball=(c,x,y,z,w,h=w,d=w)=>piece(new T.SphereGeometry(1,12,8).scale(w,h,d),c,x,y,z);
  const bar=(c,x,y,z,w,h,d)=>piece(new T.BoxGeometry(w,h,d),c,x,y,z);
  const line=(c,r,coords)=>piece(new T.TubeGeometry(new T.CatmullRomCurve3(coords.map(p=>v(...p))),16,r,7),c);
  const ring=(c,x,y,z,r,tube)=>piece(new T.TorusGeometry(r,tube,8,24),c,x,y,z);
  function star(x,y,z,r) {
    const shape=new T.Shape();
    for(let i=0;i<10;i++) {
      const a=i*Math.PI/5, l=i%2?r*.48:r;
      shape[i?'lineTo':'moveTo'](l*Math.sin(a),l*Math.cos(a));
    }
    shape.closePath();
    piece(new T.ExtrudeGeometry(shape,{depth:r*.18,bevelThickness:r*.05,bevelSize:r*.05,bevelSegments:1}),gold,x,y,z);
  }
  build({ball,bar,line,ring,star,piece});
  const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.62,envMapIntensity:.3}));
  for(const g of parts)g.dispose();
  return mesh;
}
export function shootingStar() {
  const m=sculpt(({star})=>star(0,0,0,1));
  m.material.emissive.set(0xffb129);m.material.emissiveIntensity=.75;
  return m;
}
export function sleigh() {
  return sculpt(({ball,bar,line,star,piece})=>{
    const s=new T.Shape();
    s.moveTo(-1.16,.87);s.quadraticCurveTo(-.85,.45,.14,.62);
    s.quadraticCurveTo(.77,.63,1.05,1);s.quadraticCurveTo(1.24,.61,.76,.24);
    s.lineTo(-.87,.24);s.closePath();
    piece(new T.ExtrudeGeometry(s,{depth:.8,bevelThickness:.055,bevelSize:.055,bevelSegments:3}),red,0,0,-.4);
    for(const z of [-.43,.43]) {
      line(gold,.046,[[-1.21,.9,z],[-.77,.68,z],[.05,.645,z],[.64,.71,z],[1.04,1.04,z]]);
      line(gold,.055,[[-1.25,0,z],[-.6,0,z],[.88,0,z],[1.32,.2,z],[1.39,.41,z],[1.25,.44,z],[1.25,.33,z]]);
      for (const x of [-.72,.65])bar(gold,x,.12,z,.08,.25,.075);
      star(0,.44,z*1.12,.16);
      ball(gold,1.06,1.01,z,.083);
    }
    bar(pine,-.74,.93,0,.46,.45,.6);
    bar(gold,-.74,.93,0,.082,.47,.62);
    ball(red,-.74,1.22,0,.13,.08,.12);
  });
}
export function snowman() {
  return sculpt(({ball,bar,line,piece})=>{
    ball(snow,0,.61,0,.68,.65,.65);ball(snow,0,1.49,0,.55);
    ball(red,0,1.08,0,.52,.123,.51);bar(red,.22,.88,.54,.17,.52,.095);
    for(const s of [-1,1]) {
      ball(0x1b1734,s*.204,1.54,.506,.056);
      ball(0xff8a99,s*.305,1.4,.441,.077,.045,.04);
      line(0x87371f,.043,[[s*.46,.75,0],[s*.87,.98,0],[s*1.02,1.25,0]]);
      ball(red,s*1.02,1.25,0,.116,.14,.12);
    }
    for(const y of [.4,.69,.93]) ball(0x262141,0,y,.652-Math.abs(.65-y)*.3,.064);
    piece(new T.ConeGeometry(.082,.34,14).rotateX(Math.PI/2),0xff771b,0,1.43,.65);
    ball(pine,0,1.94,0,.54,.095,.55);
    piece(new T.CylinderGeometry(.31,.35,.46,16),pine,0,2.15,0);
    piece(new T.CylinderGeometry(.35,.36,.09,16),red,0,2.04,0);
  });
}
export function wreath() {
  return sculpt(({ring,ball})=>{
    ring(pine,0,0,0,.31,.092);
    for(let i=0;i<12;i++){
      const a=Math.PI*i/6;
      ball(i%2?gold:red,.31*Math.cos(a),.31*Math.sin(a),.09,.044);
    }
    for(const s of [-1,1]) ball(red,s*.107,.304,.12,.116,.083,.07);
    ball(gold,0,.3,.16,.065);
  });
}
export function reindeer() {
  return sculpt(({line,ball})=>{
    for(const s of [-1,1]) {
      const c=0x9e572d;
      line(c,.049,[[s*.29,0,0],[s*.38,.22,0],[s*.58,.38,0],[s*.62,.59,0]]);
      line(c,.042,[[s*.39,.23,0],[s*.35,.36,0],[s*.36,.46,0]]);
      line(c,.039,[[s*.58,.39,0],[s*.73,.43,0],[s*.77,.51,0]]);
      for(const [x,y] of [[.62,.59],[.36,.46],[.77,.51]])ball(c,s*x,y,0,.046);
      ball(c,s*.417,.025,0,.196,.093,.09);
      ball(0xffac8f,s*.43,.025,.046,.14,.064,.071);
      ball(red,s*.31,.07,.12,.085);ball(gold,s*.355,-.03,.14,.071);
    }
    line(pine,.051,[[-.34,0,0],[0,.133,0],[.34,0,0]]);
  });
}
export function cape() {
  return sculpt(({piece,ball})=>{
    piece(new T.CylinderGeometry(.263,.53,.44,24).scale(1,1,.8),pine);
    ball(snow,0,-.21,0,.56,.065,.438);
    ball(red,0,.19,0,.343,.106,.319);
    ball(gold,0,.095,.34,.08);
  });
}
export function parcel() {
  return sculpt(({bar,ring,star})=>{
    bar(red,0,0,0,1,.88,1);bar(0xfe2454,0,.38,0,1.05,.24,1.05);
    bar(gold,0,0,0,.15,1.02,1.08);bar(gold,0,0,0,1.08,1.02,.15);
    for(const s of [-1,1])ring(gold,s*.16,.62,0,.137,.052);
    star(0,0,.55,.26);
  });
}
