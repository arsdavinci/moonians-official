import * as T from 'three';

// Times are taken from the movie, so a pause or loop also pauses or resets
// the procession. Each guest follows the previous one by eight beats.
const members = ['kaguya','ramune','pt','grouper','luva','robot','zombie1'];
const spacing = 2 * Math.PI / members.length;
const beat = .45;

export function danceParade(stage, cast, camera) {
  const guests = new Map();
  let room = 1;
  const shadowGeo = new T.CircleGeometry(1,32);
  const shadowMat = new T.MeshBasicMaterial({color:0x4c1648,transparent:true,opacity:.25,depthWrite:false});
  const find = id => cast.find(m=>m.id===id);
  function make(id) {
    const member = find(id);
    const sharedDance = ['ramune','pt','grouper'].includes(id);
    const action = sharedDance ? find('grouper')?.actions.Dance : member?.actions.React;
    if (!member || !action) return;
    // Independent bone poses, shared geometry and texture atlases. Keep the
    // city characters' own routes and actions intact when the modal closes.
    const source = member.group.children[0], model = source.clone();
    const nodes=[], copies=new Map();
    source.traverse(n=>nodes.push(n));
    let i=0;
    model.traverse(n=>copies.set(nodes[i++],n));
    for (const [original,node] of copies) {
      if (!node.isSkinnedMesh) continue;
      node.skeleton=original.skeleton.clone();
      node.skeleton.bones=original.skeleton.bones.map(b=>copies.get(b));
      node.bind(node.skeleton,original.bindMatrix);
      node.frustumCulled=false;
      node.material=new T.MeshLambertMaterial({
        map:original.material.map,vertexColors:!!node.geometry.attributes.color,toneMapped:false,
        color:id==='zombie1'?0xcafffa:0xfffaff
      });
    }
    if (id==='zombie1') model.traverse(node=>{
      if (node.isSkinnedMesh) node.material.color.multiplyScalar(1.7);
    });
    const mixer=new T.AnimationMixer(model);
    const clip=action.getClip();
    mixer.clipAction(clip).play();
    const group=new T.Group(), pivot=new T.Group();
    const shadow=new T.Mesh(shadowGeo,shadowMat);
    shadow.rotation.x=-Math.PI/2;
    shadow.scale.set(.32,.16,1);
    pivot.add(model);
    group.add(pivot,shadow);
    group.name='Dancer '+id;
    group.visible=false;
    stage.add(group);
    if (id==='zombie1') {
      model.scale.multiplyScalar(1/member.spec.height);
      model.position.multiplyScalar(1/member.spec.height);
    } else model.scale.setScalar(1);
    const guest={group,model,pivot,shadow,mixer,clip};
    guests.set(id,guest);
    return guest;
  }
  function orbit(id,index,t) {
    const beats=t/beat;
    const angle=(beats/8-index-2)*spacing;
    const front=Math.cos(angle);
    // The far half of the circuit runs behind the fixed city backdrop.
    if (front<=0) return;
    const r=Math.max(3.06,camera.position.z*.515);
    const x=r*Math.sin(angle), z=r*front;
    const depth=camera.position.z-z;
    const fov=Math.tan(T.MathUtils.degToRad(camera.fov/2));
    const halfWidth=depth*fov*camera.aspect;
    if (Math.abs(x)>halfWidth+1.55) return;
    const guest=guests.get(id) || make(id);
    if (!guest) return;
    const {group,pivot,shadow,mixer,clip}=guest;
    const phase=beats+index*.33, swing=Math.sin(Math.PI*phase);
    const hop=.06*Math.abs(swing);
    // Keep the tops of heads at lap level even with short/wide viewports.
    const slope=(camera.position.y-1.17)/(camera.position.z-.5);
    const crown=camera.position.y-depth*slope;
    const size=depth*fov*Math.min(.8,room*1.15);
    group.visible=true;
    group.position.set(x,crown-size*(id==='zombie1' ? .79 : .97),z);
    group.scale.setScalar(size);
    pivot.rotation.set((id==='zombie1' ? -.49 : -.28)+.05*Math.cos(phase*Math.PI*2),
      .33-Math.atan2(x,depth)*.75+.26*swing,-.13*swing);
    pivot.position.y=hop;
    shadow.scale.set(.32-.06*hop,.16-.03*hop,1);
    mixer.setTime((id==='zombie1' ? .68+.055*swing : (phase/4)%1)*clip.duration);
  }
  return {
    setRoom(fraction) { room=fraction; },
    update(t) {
      for (const {group} of guests.values()) group.visible=false;
      if (t>=0) members.forEach((id,i)=>orbit(id,i,t));
    },
    dispose() {
      for (const {group,model,mixer} of guests.values()) {
        mixer.stopAllAction();
        group.removeFromParent();
        model.traverse(m=>{if(m.isSkinnedMesh){m.skeleton.dispose(); m.material.dispose();}});
      }
      shadowGeo.dispose(); shadowMat.dispose();
    }
  };
}
