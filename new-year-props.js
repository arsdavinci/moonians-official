import * as T from 'three';
import {sculpt} from './christmas-props.js?v=2';

const gold=0xffbb35, rice=0xfff8e5, red=0xe01643;
const cylinder=(r,h)=>new T.CylinderGeometry(r,r,h,20);

function kadomatsu() {
  return sculpt(({piece,ball,line})=>{
    // Straw mat, twin cords and a plum blossom at the knot.
    piece(cylinder(.48,.78),0xd88226,0,.39,0);
    for(let i=0;i<28;i++) {
      const a=i*Math.PI/14;
      piece(new T.CylinderGeometry(.05,.05,.78,6),i%2?0xffce69:0xf29a32,.47*Math.cos(a),.39,.47*Math.sin(a));
    }
    for (const y of [.13,.35,.44,.68]) piece(cylinder(.525,.055),y===.44?rice:red,0,y,0);
    for(let i=0;i<5;i++) {
      const a=i*Math.PI*.4;
      ball(red,.105*Math.sin(a),.4+.105*Math.cos(a),.57,.09);
    }
    ball(gold,0,.4,.62,.07);
    // Slanted, hollow bamboo tips.
    for(const [x,h,z] of [[0,2.68,-.14],[-.22,2.28,.15],[.22,2,.15]]) {
      const stalk=cylinder(.184,h-.65);
      const pos=stalk.attributes.position;
      for(let i=0;i<pos.count;i++) if(pos.getY(i)>0) pos.setY(i,pos.getY(i)-pos.getZ(i));
      stalk.computeVertexNormals();
      piece(stalk,0x5cb845,x,(h+.65)/2,z);
      for(const [r,c,dy] of [[.185,0xffdf80,.002],[.139,0x825729,.006]]) {
        piece(new T.CircleGeometry(r,20).scale(1,Math.SQRT2,1).rotateX(-Math.PI/4),c,x,h+dy,z);
      }
      for(let y=h-.38;y>1;y-=.56) piece(cylinder(.197,.05),0xc6da4a,x,y,z);
    }
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      piece(new T.ConeGeometry(.18,.93+.14*(i%3),8).rotateZ(-.5).rotateY(a),i%2?0x007c5a:0x20a860,.42*Math.cos(a),1.02,-.42*Math.sin(a));
    }
    for (const s of [-1,1]) {
      line(gold,.021,[[0,.4,.62],[s*.31,.52,.49],[s*.28,.4,.51],[0,.4,.62],[s*.21,.2,.53]]);
      for(let i=0;i<3;i++) ball(red,s*(.28+.08*i),1.02+.08*(i%2),.52-.04*i,.08);
    }
  });
}
function mochi() {
  return sculpt(({piece,ball,bar})=>{
    bar(0xba492e,0,.12,0,.74,.24,.64);
    bar(gold,0,.25,0,.96,.075,.83);
    bar(red,0,.306,0,.91,.05,.82);
    ball(rice,0,.50,0,.445,.225,.417);
    piece(cylinder(.354,.044),red,0,.64,0);
    ball(rice,0,.79,0,.326,.186,.313);
    ball(0xff7812,0,1.035,0,.13,.117,.13);
    piece(new T.SphereGeometry(1,10,6).scale(.122,.043,.059).rotateZ(.45),0x258741,.1,1.15,0);
    for (let i=-3;i<=3;i++) {
      const a=i*.29;
      piece(new T.BoxGeometry(.164,.42,.03).rotateZ(-a),i%2?gold:red,.35*Math.sin(a),.85+.35*Math.cos(a),-.22);
    }
  });
}
export function ornaments(scene, stage) {
  const pine=kadomatsu(), cake=mochi(), group=new T.Group();
  cake.name='Kagami mochi';
  cake.position.set(0,.715,1.03);
  cake.scale.setScalar(.52);
  stage.add(cake);
  group.name='Oshogatsu';
  for (const side of [-1,1]) {
    const tree=pine.clone();
    tree.position.set(side*1.62,.24,-2.6);
    group.add(tree);
  }
  scene.add(group);
  return () => {
    group.removeFromParent(); cake.removeFromParent();
    for(const m of [pine,cake]) { m.geometry.dispose(); m.material.dispose(); }
  };
}
