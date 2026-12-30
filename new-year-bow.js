import * as T from 'three';
import {sculpt} from './christmas-props.js?v=2';

// The mobile and desktop cast share the same bind geometry. Keep the original
// ears, faces, hair and hats, without borrowing the scooter or dance poses.
function portrait(source, ran) {
  const {position,normal,uv,skinIndex,skinWeight}=source.geometry.attributes;
  const scale=ran?1.65:2.34, bottom=ran ? .37 : .61;
  const g=new T.BufferGeometry(), vertices=[], normals=[], tex=[], indices=[];
  const used=new Int32Array(position.count).fill(-1);
  const head=source.skeleton.bones.findIndex(b=>b.name==='Head');
  for(let i=0;i<position.count;i++){
    const y=position.getY(i)/65535;
    if(y<bottom) continue;
    if(ran && y<.51) {
      let weight=0;
      for(let k=0;k<4;k++) if(skinIndex.getComponent(i,k)===head) weight+=skinWeight.getComponent(i,k);
      if(weight<.3) continue;
    }
    used[i]=vertices.length/3;
    vertices.push((position.getX(i)/65535-(ran ? .272 : .267))*scale,(y-bottom)*scale,
      (position.getZ(i)/65535-(ran ? .2 : .185))*scale);
    normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
    tex.push(uv.getX(i),uv.getY(i));
  }
  const tri=source.geometry.index.array;
  for(let i=0;i<tri.length;i+=3) {
    const a=used[tri[i]], b=used[tri[i+1]], c=used[tri[i+2]];
    if(a>=0&&b>=0&&c>=0) indices.push(a,b,c);
  }
  g.setIndex(indices);
  for(const [name,array,size] of [['position',vertices,3],['normal',normals,3],['uv',tex,2]])
    g.setAttribute(name,new T.Float32BufferAttribute(array,size));
  const mat=new T.MeshStandardMaterial({map:source.material.map,roughness:.85,envMapIntensity:.1,color:ran?0xe0d2cf:0xb4a8ad});
  return new T.Mesh(g,mat);
}
const ivory=0xfff6dd, gold=0xffbd43, ink=0x251637;
function costume(ran,source) {
  const root=new T.Group(), waist=new T.Group();
  const cloth=ran?0x321961:0xad82eb, edge=ran?0x7442ae:0xe2c2ff;
  const stripe=ran?0x574184:0x8357bd;
  const lower=sculpt(({piece,ball,line})=>{
    for(const s of [-1,1]){
      ball(ink,.143*s,.033,.044,.124,.032,.194);
      ball(ivory,.143*s,.089,.042,.111,.073,.185);
      line(gold,.013,[[s*.04,.07,.12],[s*.14,.141,.154],[s*.247,.07,.12]]);
    }
    // Fan the striped panels from a narrow waist to a pleated hem.
    const point=(a,top,fold)=>{
      const radius=1+(top ? .018 : .06)*fold;
      return [Math.sin(a)*(top ? .227 : .338)*radius,top ? .575 : .126,Math.cos(a)*(top ? .177 : .254)*radius];
    };
    for(let i=0;i<64;i++){
      const a=i*Math.PI/32,b=(i+1)*Math.PI/32;
      const v=[point(a,0,i%2),point(b,0,1-i%2),point(b,1,1-i%2),point(a,1,i%2)];
      const panel=new T.BufferGeometry();
      panel.setAttribute('position',new T.Float32BufferAttribute(v.flat(),3));
      panel.setIndex([0,1,2,0,2,3]);panel.computeVertexNormals();
      piece(panel,[stripe,0xe1daf7,0xa299cc,ivory][i%4]);
    }
    piece(new T.CylinderGeometry(.244,.25,.082,32).scale(1,1,.8),ink,0,.55,0);
    for(const s of [-1,1])piece(new T.BoxGeometry(.13,.051,.05).rotateZ(.32*s),gold,s*.055,.545,.215);
    ball(ivory,0,.55,.245,.038);
  });
  const coat=sculpt(({piece,ball,line,ring})=>{
    ball(cloth,0,.195,0,.303,.276,.208);
    for(const s of [-1,1]){
      // Full haori sleeves and the crossed white collar.
      const sleeve=new T.CylinderGeometry(.115,.143,.352,20).scale(1,1,1.25).rotateZ(s*.26);
      piece(sleeve,cloth,s*.307,.128,.014);
      ball(cloth,s*.268,.29,0,.15,.116,.156);
      ball(edge,s*.351,-.04,.015,.151,.047,.186);
      ball(ivory,s*.30,.016,.155,.076,.087,.071);
      line(ivory,.033,[[s*.148,.428,.104],[s*.095,.293,.196],[-s*.07,.105,.20]]);
      line(edge,.035,[[s*.209,.396,.094],[s*.16,.256,.18],[s*.154,.028,.156]]);
      // Gold flower mon and braided haori ties.
      ring(gold,s*.292,.23,.181,.052,.009);
      for(let n=0;n<5;n++) ball(ivory,s*.292+.027*Math.sin(n*1.257),.23+.027*Math.cos(n*1.257),.183,.015);
      ball(gold,s*.292,.23,.193,.012);
      line(gold,.012,[[s*.175,.21,.195],[s*.109,.148,.242],[0,.137,.267]]);
    }
    ball(ivory,0,.139,.259,.057);
    ball(edge,0,.403,0,.237,.082,.184);
  });
  const face=portrait(source,ran);
  face.position.set(0,.383,.028);
  waist.position.y=.557;waist.add(coat,face);
  root.add(lower,waist);
  root.position.set(ran?-.57:.57,.716,.20);
  root.rotation.y=ran ? .075 : -.075;
  root.name=ran?'Ranpyon_Hakama':'Pyonpy_Hakama';
  return {root,waist,face};
}
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
export function greeting(scene,ran,pyon){
  const pair=new T.Group(), people=[costume(true,ran),costume(false,pyon)];
  pair.add(...people.map(p=>p.root));pair.visible=false;scene.add(pair);
  return {
    get visible(){return pair.visible;},
    hide(){pair.visible=false;},
    play(age,still){
      pair.visible=true;
      people.forEach(({waist,face},i)=>{
        const t=age-i*.11;
        const bow=still?0:ease((t-.55)/.94)-ease((t-2.45)/1.22);
        waist.rotation.x=bow*.58;
        waist.position.z=-.061*bow;
        face.rotation.x=bow*.115+(still?0:.015*Math.sin(t*2.2+i));
        face.rotation.z=still?0:(1-bow)*.031*Math.sin(t*1.9+i*2);
      });
    },
    dispose(){
      pair.removeFromParent();
      pair.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});
    }
  };
}
