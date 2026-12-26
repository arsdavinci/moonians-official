import * as T from 'three';
import {shootingStar} from './christmas-props.js?v=1';

// Emissive curtains behind the skyline. Local height follows the camera.
function aurora() {
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.BackSide,blending:T.AdditiveBlending,
    uniforms:{clock:{value:0},night:{value:0}},
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st; uniform float clock,night;
      void main(){
        float u=6.283185*st.x, a=u*7.+clock*.19;
        float h=st.y-.35-.108*sin(a)-.034*cos(u*19.-clock*.24);
        float rays=.72+.16*sin(192.*u+sin(23.*u)*8.+clock)+.12*cos(u*422.-clock);
        float glow=smoothstep(-.025,.018,h)*exp(-abs(h)*8.)*rays;
        vec3 hue=mix(vec3(.1,1.,.76),vec3(.89,.28,.85),.5+.5*sin(a*2.+h*12.));
        gl_FragColor=vec4(hue,glow*night*.9);
      }`
  });
  return new T.Mesh(new T.CylinderGeometry(410,410,510,80,1,true),material);
}

// Ballistic shells with staggered launches and fading sparks. One GPU draw.
function fireworks() {
  const geometry=new T.BufferGeometry(), count=6*128;
  const points=new Float32Array(count*3);
  for (let i=0;i<count;i++) {
    const j=i%128, theta=j*2.4, r=.45+.55*Math.sqrt(j/127);
    points.set([Math.floor(i/128),theta,r],i*3);
  }
  geometry.setAttribute('position',new T.BufferAttribute(points,3));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{clock:{value:0},finale:{value:0}},
    vertexShader:`uniform float clock,finale;varying vec3 light;varying float opacity;
      void main(){
        float i=position.x, a=position.y, r=position.z;
        float age=mod(clock+i*.87,5.22);
        float k=clamp(age-.75,0.,2.);
        float travel=(1.-exp(-k*2.7))*r*(4.6+finale*1.6);
        float x=sin(i*2.4+floor((clock+i*.87)/5.22)*3.-.54)*11.+4.;
        vec3 p=vec3(x,24.+mod(i*7.,10.)-finale*11.,-12.-mod(i*4.,8.));
        p.y-=max(.75-age,0.)*18.;
        vec2 direction=vec2(cos(a),sin(a));
        if(finale>.5) {
          // Alternate star and heart shells for the last night's show.
          float s=sin(a);
          vec2 heart=vec2(16.*s*s*s,13.*cos(a)-5.*cos(2.*a)-2.*cos(3.*a)-cos(4.*a))/16.;
          vec2 star=direction*(.76+.26*cos(5.*a-1.57));
          direction=mix(star,heart,mod(i,2.))*(.9/r+.12);
        }
        p.xy+=travel*direction;
        p.y-=k*k*1.75; p.z+=sin(a*7.)*travel*.32;
        light=.64+.36*cos(vec3(.1,2.,4.)+i*2.);
        opacity=(1.-smoothstep(.45,1.88,k))*step(age,2.7);
        if(age<.75 && r<.97)opacity=0.;
        gl_PointSize=(6.+finale*2.)*opacity+1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 light;varying float opacity;
      void main(){gl_FragColor=vec4(light,opacity*(1.-smoothstep(.05,.5,length(gl_PointCoord-.5))));}`
  });
  const sparks=new T.Points(geometry,material);sparks.frustumCulled=false;
  return sparks;
}

// A silent, procedurally animated Christmas ident on Moon Vision. Leave
// the existing cinema and its video player untouched behind this screen.
function broadcast() {
  const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
  const ctx=canvas.getContext('2d'), map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=T.LinearFilter;
  const plane=new T.Mesh(new T.PlaneGeometry(11.9,6.7),new T.MeshBasicMaterial({map}));
  plane.position.set(0,10.5,5.84);
  let last=-1;
  return {plane,paint(time,finale) {
    const frame=Math.floor(time*10);
    if(last===frame)return;last=frame;
    const bg=ctx.createLinearGradient(0,0,640,360);
    bg.addColorStop(0,'#132b57');bg.addColorStop(.6,'#872556');bg.addColorStop(1,'#d12f50');
    ctx.fillStyle=bg;ctx.fillRect(0,0,640,360);ctx.textAlign='center';
    for(let i=0;i<80;i++){
      ctx.fillStyle=i%3?'#fff8':'#ffcd6e';
      ctx.beginPath();ctx.arc((i*193+10*Math.sin(time+i))%640,(i*89+time*(18+i%5*8))%360,1+i%3,0,7);ctx.fill();
    }
    ctx.fillStyle='#ffda79';ctx.font='52px serif';
    ctx.fillText('✦  ☾  ✦',320,95+8*Math.sin(time*2));
    ctx.fillStyle='#fff9da';ctx.font='bold italic 66px Georgia,serif';
    ctx.fillText(finale?'Thank you!':'Merry Christmas',320,194);
    ctx.font='bold 26px sans-serif';ctx.fillText('M O O N I A N S    ·    2 0 2 6',320,254);
    for(let i=0;i<12;i++){
      ctx.fillStyle=['#ffb452','#8af8ce','#ff7aa2'][i%3];
      ctx.fillRect(55*i,336-18*Math.sin(time*2+i),46,55);
      ctx.fillStyle='#fff1c6';ctx.fillRect(55*i+17,336-18*Math.sin(time*2+i),10,55);
    }
    map.needsUpdate=true;
  }};
}

export function lightSky(api,props,group,own) {
  const lights=own(aurora()), sparks=own(fireworks()), tower=own(shootingStar()), film=broadcast();
  tower.position.set(0,74,-44);tower.scale.setScalar(5.6);
  const hat=new T.Mesh(props.hat.geometry,new T.MeshBasicMaterial({vertexColors:true,fog:false}));
  const moon=new T.Group();moon.add(hat);hat.position.y=-1.27;
  moon.scale.setScalar(159);
  group.add(lights,sparks,tower,moon);
  own(film.plane);
  const glow={value:0}, pine=props.pine;
  pine.onBeforeCompile=shader=>{
    shader.uniforms.xmasGlow=glow;
    shader.fragmentShader='uniform float xmasGlow;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float bulb=smoothstep(.3,.85,vColor.r)*(1.-smoothstep(.55,.86,vColor.b));
       totalEmissiveRadiance+=vColor.rgb*bulb*xmasGlow;`);
  };
  pine.customProgramCacheKey=()=> 'xmas-lights';
  pine.needsUpdate=true;
  return {
    update(time,day,finale) {
      const night=api.night;
      lights.position.copy(api.camera.position);lights.position.y+=217;
      lights.visible=moon.visible=night>.01;
      lights.material.uniforms.clock.value=time;lights.material.uniforms.night.value=night;
      // Raise the moon above the airship's flight path.
      api.moonDisc.position.set(255,580,-620).add(api.camera.position);
      moon.position.copy(api.moonDisc.position).addScaledVector(api.camera.up,47);
      moon.quaternion.copy(api.camera.quaternion);
      tower.rotation.y=.35*Math.sin(time);
      glow.value=night*(.8+.55*Math.sin(time*3));
      sparks.visible=day===2||finale;
      sparks.material.uniforms.clock.value=time+1.6;
      sparks.material.uniforms.finale.value=Number(finale);
      if(api.screen && !film.plane.parent)api.screen.add(film.plane);
      // Keep Moon Vision unobstructed except during the finale or on video failure.
      film.plane.visible=!!finale || api.screenFailed;
      if(film.plane.visible && api.screen?.visible)film.paint(time,finale);
    },
    clear() {
      film.plane.removeFromParent();
      hat.material.dispose();
      film.plane.material.map.dispose();
      pine.onBeforeCompile=T.Material.prototype.onBeforeCompile;
      pine.customProgramCacheKey=T.Material.prototype.customProgramCacheKey;
      pine.needsUpdate=true;
    }
  };
}
