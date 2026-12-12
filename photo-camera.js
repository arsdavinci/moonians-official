import { Vector3, Spherical, MathUtils } from 'three';

const {clamp} = MathUtils;
const radius = 17; // Stay inside the 17.2 unit plaza, clear of its rim.
const minY = 1.1, maxY = 24;
const up = new Vector3(0,1,0);

function confine(p) {
  const k = Math.min(1, radius / Math.hypot(p.x,p.z));
  p.x *= k;
  p.z *= k;
  p.y = clamp(p.y,minY,maxY);
  return p;
}

// An independent orbit rig. The city and character cameras retain their own state.
export function photoCamera({camera, canvas, camLook, mode}, bar) {
  const start = confine(camera.position.clone());
  // Some portraits start on roads beyond the plaza. Keep the character
  // centered from the nearest permitted position.
  const portrait = mode === 'meet';
  const aim = portrait ? start.clone().sub(camLook)
    : camera.getWorldDirection(new Vector3()).multiplyScalar(-Math.hypot(start.x,start.z));
  const initial = new Spherical().setFromVector3(aim);
  const pivot = new Vector3();
  const orbit = initial.clone(), eye = start.clone();
  const offset = new Vector3(), right = new Vector3(), vertical = new Vector3();
  const direction = new Vector3();
  const points = new Map();
  // Show Z up in the orientation widget, as in the modelling reference.
  const axes = [new Vector3(1,0,0),new Vector3(0,0,-1),new Vector3(0,1,0)];
  let listeners, tools, tool = '', gesture = '', moved = false;

  function pose() {
    camera.position.copy(eye);
    camera.lookAt(offset.setFromSpherical(orbit).negate().add(eye));
    camera.updateMatrixWorld();
    return true;
  }

  function draw() {
    pose();
    const ctx = tools.querySelector('canvas').getContext('2d');
    ctx.setTransform(2,0,0,2,76,76);
    ctx.clearRect(-38,-38,76,76);
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.font='bold 11px sans-serif';
    axes.forEach((axis,i) => {
      const v = direction.copy(axis).transformDirection(camera.matrixWorldInverse);
      const x = 26*v.x, y = -26*v.y;
      ctx.lineWidth=2;
      ctx.strokeStyle=ctx.fillStyle=['#ed5480','#11967c','#5684eb'][i];
      ctx.beginPath(); ctx.moveTo(-x,-y); ctx.lineTo(x,y); ctx.stroke();
      ctx.beginPath(); ctx.arc(-x,-y,3,0,2*Math.PI); ctx.fill();
      ctx.beginPath(); ctx.arc(x,y,9,0,2*Math.PI); ctx.fill();
      ctx.fillStyle='white'; ctx.fillText('XYZ'[i],x,y+.5);
    });
  }

  function rotate(dx,dy) {
    const speed = Math.PI / Math.min(canvas.clientWidth,canvas.clientHeight);
    pivot.copy(eye).sub(offset.setFromSpherical(orbit));
    orbit.theta -= dx*speed;
    orbit.phi = clamp(orbit.phi-dy*speed,.025,Math.PI-.025);
    confine(eye.copy(pivot).add(offset.setFromSpherical(orbit)));
    if (portrait) {
      // Keep the orbit center fixed even when only part of the arc fits.
      offset.subVectors(eye,pivot);
      if (offset.length()>=.45) orbit.setFromVector3(offset);
    }
  }

  function pan(dx,dy) {
    const scale = 2*orbit.radius*Math.tan(camera.fov*Math.PI/360)/canvas.clientHeight;
    right.set(1,0,0).applyQuaternion(camera.quaternion);
    vertical.copy(up).applyQuaternion(camera.quaternion);
    confine(eye.addScaledVector(right,-dx*scale).addScaledVector(vertical,dy*scale));
  }

  // Dolly along the optical axis. Clip the travel distance at the cylinder
  // so pushing against an edge doesn't change the pivot or the field of view.
  function dolly(factor) {
    const delta = clamp(orbit.radius*factor,.45,34)-orbit.radius;
    if (!delta) return;
    const v = direction.setFromSpherical(orbit).normalize().multiplyScalar(Math.sign(delta));
    const a = v.x*v.x+v.z*v.z, b = eye.x*v.x+eye.z*v.z;
    const c = eye.x*eye.x+eye.z*eye.z-radius*radius;
    const wall = a ? (Math.sqrt(Math.max(0,b*b-a*c))-b)/a : Infinity;
    const floor = v.y ? ((v.y>0 ? maxY : minY)-eye.y)/v.y : Infinity;
    const travel = Math.max(0,Math.min(Math.abs(delta),wall,floor));
    confine(eye.addScaledVector(v,travel));
    orbit.radius += Math.sign(delta)*travel;
  }

  function select(next) {
    tool = next;
    for (const el of tools.querySelectorAll('[aria-pressed]')) {
      el.setAttribute('aria-pressed',String(tool===el.dataset.tool));
    }
    canvas.style.cursor = tool==='pan' ? 'move' : tool==='zoom' ? 'zoom-in' : '';
  }
  function home() {
    eye.copy(start); orbit.copy(initial); select(''); draw();
  }
  function down(e) {
    if (points.size>=2 || e.button>2) return;
    const handle = e.target.closest('[data-tool]')?.dataset.tool;
    if (handle==='home' && e.pointerType!=='touch') return;
    if (!points.size) {
      gesture = handle || (e.button!==0 ? 'pan' : tool || 'orbit');
      moved = false;
    }
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const p = points.get(e.pointerId);
    if (!p) return;
    const dx=e.clientX-p.x, dy=e.clientY-p.y;
    if (!dx && !dy) return;
    if (!moved && e.currentTarget!==canvas && Math.hypot(dx,dy)<4) return;
    moved = true;
    if (gesture==='home') return;
    if (points.size===2) {
      const [a,b]=points.values(), other=p===a?b:a;
      const before=Math.hypot(other.x-p.x,other.y-p.y);
      const after=Math.hypot(other.x-e.clientX,other.y-e.clientY);
      pan(dx/2,dy/2);
      if (before>3 && after>3) dolly(before/after);
    } else if (gesture==='pan') pan(dx,dy);
    else if (gesture==='zoom') dolly(Math.exp(dy*.009));
    else rotate(dx,dy);
    p.x=e.clientX; p.y=e.clientY;
    draw();
  }
  function activate(name) {
    if (name==='home') home();
    else if (name) select(tool===name?'':name);
  }
  function release(e) {
    if (!points.delete(e.pointerId)) return;
    // Mobile browsers can suppress the synthetic click just after a swipe.
    if (e.type==='pointerup' && e.pointerType==='touch' && !moved) activate(e.currentTarget.dataset.tool);
  }
  function wheel(e) {
    e.preventDefault();
    const unit=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1;
    dolly(Math.exp(clamp(e.deltaY*unit,-300,300)*.0015));
    draw();
  }
  function detach() {
    listeners?.abort(); points.clear(); canvas.style.cursor='';
  }
  function attach() {
    detach();
    listeners=new AbortController();
    const opts={signal:listeners.signal};
    tools=bar.querySelector('.mp-tools');
    for (const el of [canvas,...tools.querySelectorAll('button')]) {
      el.addEventListener('pointerdown',down,opts);
      el.addEventListener('pointermove',move,opts);
      for(const event of ['pointerup','pointercancel','lostpointercapture']) el.addEventListener(event,release,opts);
      el.addEventListener('contextmenu',e=>e.preventDefault(),opts);
    }
    canvas.addEventListener('wheel',wheel,{...opts,passive:false});
    window.addEventListener('blur',()=>points.clear(),opts);
    tools.addEventListener('click',e=>{
      const name=e.target.closest('button')?.dataset.tool;
      if (e.pointerType==='touch' || e.sourceCapabilities?.firesTouchEvents) return;
      if (name==='home' || !e.detail || !moved) activate(name);
    },opts);
    select(''); draw();
  }
  return {attach,detach,pose};
}
