// Interactive 3D Pyonpy. Loaded on demand by cyber.js when the stage scrolls near,
// so its model and controls stay off the initial loading path.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/three/meshopt_decoder.module.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';

// Keep the poster until the first real WebGL frame. A failed request for
// either quality can still be served by the other, with the same animations.
async function loadModel(small) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const files = ['assets/mobile/models/pyonpy-hat.glb', 'assets/models/pyonpy-hat.glb'];
  if (!small) files.reverse();
  for (const file of files) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 12000);
    try {
      const response = await fetch(file, {signal:abort.signal});
      if (!response.ok) throw new Error(`${file}: ${response.status}`);
      const bytes = await response.arrayBuffer();
      return await loader.parseAsync(bytes, '');
    } catch (error) {
      if (file === files.at(-1)) throw error;
    } finally { clearTimeout(timer); }
  }
}

export async function mountPyonpy(stage, {motionOn, fallback}) {
  const mount = stage.querySelector('.pyonpy-view');
  const small = matchMedia('(max-width: 800px), (pointer: coarse)').matches || navigator.connection?.saveData;
  const gltf = await loadModel(small);
  const buttons = [...stage.querySelectorAll('[data-motion]')];

  const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  const canvas = renderer.domElement;
  mount.append(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, .1, 50);
  camera.position.set(0, 1.4, 4.6);

  // Soft key light plus pink and mint rims, to sit inside the neon page.
  scene.add(new THREE.HemisphereLight(0xffffff, 0x4a3f8f, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2.5, 4, 4);
  scene.add(key);
  const rimPink = new THREE.DirectionalLight(0xff9be0, 1.3);
  rimPink.position.set(-4, 2.5, -3);
  scene.add(rimPink);
  const rimMint = new THREE.DirectionalLight(0x8dffd9, 1.2);
  rimMint.position.set(4, 1.5, -3.5);
  scene.add(rimMint);

  // Hologram pad under his feet.
  const pad = new THREE.Group();
  const ringMaterial = color => new THREE.MeshBasicMaterial({color, transparent:true, opacity:.75, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, depthWrite:false});
  const ringA = new THREE.Mesh(new THREE.RingGeometry(.92, .95, 96), ringMaterial(0x8dffd9));
  const ringB = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.13, 96, 1, 0, Math.PI * 1.5), ringMaterial(0xff9be0));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(.92, 64), new THREE.MeshBasicMaterial({color:0xb9a5ff, transparent:true, opacity:.12, depthWrite:false}));
  [ringA, ringB, disc].forEach(mesh => { mesh.rotation.x = -Math.PI / 2; pad.add(mesh); });
  pad.position.y = .005;
  scene.add(pad);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, .82, 0);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minPolarAngle = controls.maxPolarAngle = Math.PI / 2 - .12;
  controls.autoRotateSpeed = 1.4;
  // Horizontal drags turn him; vertical swipes still scroll the page on phones.
  renderer.domElement.style.touchAction = 'pan-y';
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  const scale = 1.62 / size.y;
  model.scale.setScalar(scale);
  model.position.set(-(box.min.x + size.x / 2) * scale, -box.min.y * scale, -(box.min.z + size.z / 2) * scale);
  model.traverse(node => { if (node.isMesh) node.frustumCulled = false; });
  scene.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map();
  for (const clip of gltf.animations) {
    // Walk and run stay on the pad.
    clip.tracks = clip.tracks.filter(track => !/^(root|RootNode)\.position$/.test(track.name));
    actions.set(clip.name, mixer.clipAction(clip));
  }

  let active, remaining = 0, idleAfter = 0, dragging = false;
  function play(name) {
    const next = actions.get(name);
    if (!next) return;
    const loop = ['Idle', 'Walk', 'Run'].includes(name);
    remaining = name === 'Idle' ? 0 : loop ? 3.6 : next.getClip().duration;
    next.reset().setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    next.clampWhenFinished = !loop;
    if (active && active !== next) next.crossFadeFrom(active, .2, false);
    next.play();
    active = next;
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.motion === name)));
    wake();
  }

  let visible = false, frame = 0, last = 0, disposed = false;
  const listeners = new AbortController();
  const options = {signal:listeners.signal};
  function wake() {
    if (visible && !frame && !document.hidden && !disposed) frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (!visible || disposed || document.hidden) return;
    const moving = motionOn();
    if (small && moving && !dragging && now-last < 31) { wake(); return; }
    const delta = Math.min((now-last)/1000, .05);
    last = now;
    if (remaining > 0 && (remaining -= delta) <= 0) play('Idle');
    // Reduced motion suppresses ambient motion. Direct input still works.
    if (moving || remaining > 0 || active?.getEffectiveWeight() < 1) mixer.update(delta);
    if (moving) pad.rotation.y += delta * .5;
    controls.autoRotate = moving && !dragging && now >= idleAfter;
    const changed = controls.update(delta);
    renderer.render(scene, camera);
    if (moving || changed || remaining > 0 || active?.getEffectiveWeight() < 1) wake();
  }
  function resize() {
    const width = mount.clientWidth, height = mount.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    controls.minDistance = controls.maxDistance = Math.max(4.6, 3.2 / camera.aspect);
    camera.updateProjectionMatrix();
    controls.update(0);
    wake();
  }
  const sizes = new ResizeObserver(resize);
  const viewport = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
  const motion = new MutationObserver(wake);
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    viewport.disconnect(); sizes.disconnect(); motion.disconnect();
    listeners.abort();
    controls.dispose(); mixer.stopAllAction();
    scene.traverse(node => {
      if (!node.isMesh) return;
      node.geometry.dispose();
      for (const item of Object.values(node.material)) if (item?.isTexture) item.dispose();
      node.material.dispose();
      node.skeleton?.dispose();
    });
    renderer.dispose(); canvas.remove();
  }
  canvas.addEventListener('webglcontextlost', () => {
    dispose(); fallback(new Error('WebGL context lost'));
  }, options);
  controls.addEventListener('start', () => { dragging = true; controls.autoRotate = false; });
  controls.addEventListener('end', () => { dragging = false; idleAfter = performance.now()+3500; });
  controls.addEventListener('change', wake);
  for (const button of buttons) {
    button.addEventListener('click', () => play(button.dataset.motion), options);
  }
  try {
    resize();
    play('Idle');
    mixer.update(0);
    renderer.render(scene, camera);
    if (renderer.getContext().isContextLost()) throw new Error('WebGL unavailable');
    stage.classList.add('is-ready');
    for (const button of buttons) button.disabled = !actions.has(button.dataset.motion);
    sizes.observe(mount);
    viewport.observe(mount);
    motion.observe(document.body, {attributes:true,attributeFilter:['class']});
    document.addEventListener('visibilitychange', wake, options);
  } catch (error) {
    dispose(); throw error;
  }
}
