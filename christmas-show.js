import * as T from 'three';
import * as prop from './christmas-props.js?v=1';
import {lightSky} from './christmas-sky.js?v=2';

const t=(ja,en)=>document.documentElement.lang==='ja'?ja:en;
const tau=Math.PI*2;
const clamp=T.MathUtils.clamp;
const orbit=(object,angle,radius,height)=>object.position.set(Math.sin(angle)*radius,height,-Math.cos(angle)*radius);

// Event meshes and DOM hit areas live only until the next schedule change.
// Shared Pyonpy, tree and gift geometry is owned by the main Christmas scene.
export function createShow(api,props,game) {
  const group=new T.Group(), owned=new Set(), attached=[], hits=[];
  const banner=document.createElement('div');
  banner.className='x-finale';banner.hidden=true;banner.translate=false;
  document.body.append(banner);
  api.scene.add(group);
  let time=0, sky, flight, hunt, parade, ending=0;
  const own=mesh=>{owned.add(mesh);return mesh;};
  function attach(parent,mesh) {
    parent.add(mesh);attached.push(mesh);
  }
  function hit(mesh,kind,label,onclick,height) {
    const button=document.createElement('button');
    button.type='button';button.className='x-target';button.dataset.kind=kind;
    button.hidden=true;button.translate=false;button.onclick=onclick;
    const tag=document.createElement('span');
    button.append(tag);document.body.append(button);
    hits.push({mesh,button,tag,label,height});
    return button;
  }
  const p=new T.Vector3();
  function project(blocked) {
    api.camera.updateMatrixWorld();
    for(const {button,tag,mesh,height,label} of hits) {
      if(blocked || !mesh.visible) {button.hidden=true;continue;}
      p.copy(mesh.position);p.y+=height;p.project(api.camera);
      const visible=p.z<1&&p.z>0&&Math.abs(p.x)<1.04&&Math.abs(p.y)<1.04;
      button.hidden=!visible;
      if(!visible)continue;
      const text=label();
      if(tag.textContent!==text)tag.textContent=text;
      button.style.transform=`translate(${(1+p.x)*innerWidth/2}px,${(1-p.y)*innerHeight/2}px) translate(-50%,-50%)`;
    }
  }
  function flyingSanta() {
    const sled=own(prop.sleigh()), pilot=props.passenger();
    pilot.position.set(.13,.03,0);pilot.rotation.y=.25;pilot.scale.setScalar(1.14);
    sled.add(pilot);sled.scale.setScalar(1.58);group.add(sled);
    const star=own(prop.shootingStar());
    const trail=new T.InstancedMesh(star.geometry,star.material,23);
    const transform=new T.Object3D();
    trail.frustumCulled=false;group.add(trail);
    let angle=-.32, rain=0;
    const drop=own(prop.parcel());
    const shower=new T.InstancedMesh(drop.geometry,drop.material,32);
    shower.frustumCulled=false;group.add(shower);
    const button=hit(sled,'sleigh',()=>t('ソリをタップ！','Catch Santa!'),()=>{
      if(rain>0)return;
      rain=api.motionOff()?0:1.65;
      if(!rain)game.catchSanta();
    },1.2);
    return {
      find(){angle=api.motionOff()?0:-.43;api.turn(0,.08);},
      update(dt,paused) {
        if(!paused && !rain)angle+=dt*.24;
        orbit(sled,angle,11,8.4+.68*Math.sin(angle*3));
        sled.rotation.set(.035, .33-angle,.055*Math.cos(angle*3));
        for(let i=0;i<trail.count;i++){
          const a=angle-.18-i*.043;
          orbit(transform,a,11+.4*Math.cos(i*4),8.4+.68*Math.sin(a*3)+.4*Math.sin(i*5));
          transform.scale.setScalar(.195*(1-i/26)*(.9+.24*Math.sin(time*6+i)));
          transform.rotation.copy(api.camera.rotation);transform.rotateZ(time+i);
          transform.updateMatrix();trail.setMatrixAt(i,transform.matrix);
        }
        trail.instanceMatrix.needsUpdate=true;
        shower.visible=rain>0;
        if (rain>0 && !paused) {
          rain=Math.max(0,rain-(dt||1.65));
          for(let i=0;i<shower.count;i++) {
            const age=1.65-rain;
            transform.position.set(sled.position.x+Math.sin(i*73)*age*(6+i%7),
              sled.position.y+age*(2+i%6)-age*age*7,sled.position.z+age*(4+i%6));
            transform.rotation.set(i+age,i*2+age,age*2);
            transform.scale.setScalar(.5+i%4*.13);
            transform.updateMatrix();shower.setMatrixAt(i,transform.matrix);
          }
          shower.instanceMatrix.needsUpdate=true;
          if(!rain && api.exploring && !paused)game.catchSanta();
        }
      },
      clear(){button.remove();trail.dispose();shower.dispose();}
    };
  }
  function presents() {
    const boxes=[],box=own(prop.parcel());
    for(let i=0;i<7;i++){
      const item=box.clone();
      const angle=.32+i*tau/7;
      orbit(item,angle,i===0?8.4:11.5+i%3,2.6+i%2*1.25);
      item.rotation.y=-angle;item.scale.setScalar(1.32);
      item.name='StarGift'+i;
      const marker=hit(item,'gift',()=> '★ '+(i+1),()=>{
        if (!item.visible)return;
        item.visible=false;marker.hidden=true;game.collect(i);
      },0);
      marker.setAttribute('aria-label',t('プレゼント','Present')+' '+(i+1));
      boxes.push({item,angle,i,found:game.hasGift(i)});group.add(item);
    }
    function sync(){for(const b of boxes)b.found=game.hasGift(b.i);}
    addEventListener('storage',sync);
    return {
      find() {
        sync();
        const next=boxes.find(b=>!b.found);
        if(next)api.turn(-next.angle+.13);
      },
      update(){
        for(const b of boxes){
          const {item,i}=b;
          // Hide near-side boxes that would fill the view from a short zoom.
          item.visible=!b.found && item.position.x*api.camera.position.x+item.position.z*api.camera.position.z<0;
          item.position.y=2.65+i%2*1.25+.26*Math.sin(time*1.6+i);
          item.rotation.y=-b.angle+.25*Math.sin(time+i);
        }
      },
      sync,clear(){removeEventListener('storage',sync);}
    };
  }
  function reindeerParade(){
    const antlers=own(prop.reindeer()), coat=own(prop.cape()), ring=own(prop.wreath());
    const frosty=own(prop.snowman()), rabbit=props.passenger();
    orbit(frosty,-.29,8.8,.32);frosty.rotation.y=.29;frosty.scale.setScalar(1.28);
    rabbit.position.copy(frosty.position);rabbit.scale.setScalar(1.8);rabbit.rotation.y=.29;
    group.add(frosty,rabbit);rabbit.visible=false;
    let taps=0, pop=0, fleet=0;
    hit(frosty,'snowman',()=>t('雪だるま','Snowman')+' '+taps+'/3',()=>{
      if(++taps===3){taps=0;pop=3.4;}
    },1.55);
    const flakes=own(new T.Mesh(new T.IcosahedronGeometry(.13),new T.MeshBasicMaterial({color:0xfffaff})));
    const puff=new T.InstancedMesh(flakes.geometry,flakes.material,38);
    const flake=new T.Object3D();puff.frustumCulled=false;group.add(puff);
    return {
      find(){api.turn(.08);},
      update(dt) {
        const ran=api.cast.find(m=>m.id==='ranpyon');
        if(ran?.head && !antlers.parent) {
          // This rig is exported at 1/160 scale, then scaled to 2.3 m.
          antlers.scale.setScalar(160/2.3);antlers.position.set(0,43,0);
          coat.scale.setScalar(160/2.3);coat.position.set(0,7,0);
          attach(ran.head,antlers);attach(ran.chest,coat);
        }
        while(fleet<api.traffic.length) {
          const {id,car,air}=api.traffic[fleet++];
          if(air || id==='airship')continue;
          const wreath=ring.clone(),gift=new T.Mesh(props.gifts.geometry,props.pine);
          const height=car.children[0].scale.y;
          const depth=id==='roadster'?1.95:id==='scooter'?1.04:height*.74;
          wreath.position.set(0,height*.43,depth);wreath.scale.setScalar(id==='scooter'?.63:1);
          gift.position.set(0,height*(id==='scooter'?.54:id==='roadster'?.55:.94),-depth*.68);
          attach(car,wreath);attach(car,gift);
        }
        pop=Math.max(0,pop-(dt||1/60));
        frosty.visible=!pop;rabbit.visible=!!pop;
        const a=3.4-pop;
        rabbit.position.y=.32+(dt?Math.max(0,a*5-4*a*a):0);
        puff.visible=pop>0 && a<1.6 && !!dt;
        if(puff.visible) {
          for(let i=0;i<puff.count;i++){
            flake.position.copy(frosty.position);
            flake.position.x+=Math.sin(i*2.4)*a*3;
            flake.position.z+=Math.cos(i*2.4)*a*3;
            flake.position.y+=1.2+a*(i%7)-5*a*a;
            flake.scale.setScalar(1.6-a);
            flake.updateMatrix();puff.setMatrixAt(i,flake.matrix);
          }
          puff.instanceMatrix.needsUpdate=true;
        }
      },
      clear(){puff.dispose();}
    };
  }
  function reset() {
    sky?.clear();flight?.clear();hunt?.clear();parade?.clear();
    sky=flight=hunt=parade=null;
    for(const mesh of attached)mesh.removeFromParent();
    attached.length=0;
    for(const {button} of hits)button.remove();
    hits.length=0;
    group.clear();
    for(const m of owned){m.geometry.dispose();m.material.dispose();}
    owned.clear();ending=0;banner.hidden=true;
  }
  function startFinale(){ending=15;api.nightView();api.turn(0,.03);}
  return {
    setDay(day) {
      reset();
      if(day>=2)sky=lightSky(api,props,group,own);
      if(day>=3)flight=flyingSanta();
      if(day>=4)hunt=presents();
      if(day>=6)parade=reindeerParade();
      if(day===7)ending=-1;
    },
    play(command) {
      if(command!=='close')ending=0;
      if(command==='sleigh')flight?.find();
      if(command==='lights'){api.nightView();api.turn(-.22,.58);}
      if(command==='hunt'||command==='next')hunt?.find();
      if(command==='parade')parade?.find();
      if(command==='finale')startFinale();
    },
    update(dt,day,paused) {
      time+=dt;
      const blocked=paused||!api.exploring;
      if(ending===-1 && !blocked) {ending=15;api.turn(0,.03);}
      if(ending>0 && !blocked)ending=Math.max(0,ending-(dt||1/60));
      banner.hidden=blocked||ending<=0;
      if(!banner.hidden){
        const text=ending>10?t('月から、地球のきみへ','From the Moon to Earth'):ending>5?t('会いに来てくれてありがとう！','Thank you for visiting!'):'✦  MOONIANS 2026  ✦';
        if(text!==banner.textContent)banner.textContent=text;
      }
      sky?.update(time,day,ending>0);
      flight?.update(dt,blocked);
      hunt?.update();
      parade?.update(dt);
      project(blocked || ending>0);
    },
    sync(){hunt?.sync();},
    dispose(){reset();group.removeFromParent();banner.remove();}
  };
}
