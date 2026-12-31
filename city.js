// Pastel Moon City: the 3D home. Drag to look around the plaza; choosing a place flies the camera
// to its landmark, plays a short scene there, then opens that page.
// The city model is built in Blender (D:\Development\03_Game\PastelMoonCity\blender\build_city.py --low).
import * as THREE from 'three';
import {installSong, midnight, jan2} from './new-year-song.js?v=2';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/three/meshopt_decoder.module.js';
// The models are packed (same shapes, about a third of the size), so every loader needs the unpacker.
const modelLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

const $ = selector => document.querySelector(selector);
const body = document.body;
const canvas = $('#city-canvas');
const tr = text => (window.MoonLanguage ? window.MoonLanguage.t(text) : text);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const easeInOut = k => (k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = k => 1 - Math.pow(1 - k, 3);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let motionPaused = false;
try { motionPaused = localStorage.getItem('moonians.motion') === 'false'; } catch { /* optional */ }
addEventListener('storage', event => {
  if (event.key === 'moonians.motion' || event.key === null) motionPaused = event.newValue === 'false';
});
const motionOff = () => motionPaused || reducedMotion.matches;
const phone = matchMedia('(pointer: coarse) and (max-width: 1024px)').matches;

// Keep the exact meshes and animation tracks. Phones use smaller texture atlases.
// Limit concurrent decoding so optional scenery cannot monopolise the main thread.
const modelQueue = [];
let loadingModels = 0, nextDetail = 0;
function loadDetail(url, onLoad, onError) {
  modelQueue.push(async () => {
    const mobile = phone && !url.includes('/plants/') && !url.includes('/zombie.glb');
    let model;
    try {
      if (mobile) {
        try { model = await modelLoader().loadAsync(url.replace('assets/', 'assets/mobile/')); }
        catch { /* fall back to the original if the mobile copy is unavailable */ }
      }
      if (!model) model = await modelLoader().loadAsync(url);
    } catch (error) { onError(error); return; }
    onLoad(model);
  });
  pumpModels();
}
function pumpModels() {
  if (body.classList.contains('no-3d')) { modelQueue.length = 0; return; }
  // Pace mobile decodes even on fast connections and warm cache hits.
  while (modelQueue.length && loadingModels < (phone ? 2 : 6)) {
    if (phone) {
      if (document.hidden || performance.now() < nextDetail) return;
      nextDetail = performance.now() + 100;
    }
    loadingModels++;
    modelQueue.shift()().finally(() => { loadingModels--; pumpModels(); });
  }
}

/* ───────────── sound: one volume for the music and the synthesised effects ───────────── */
const sound = (() => {
  let bgm = $('#city-bgm');
  const toggle = $('#sound-toggle'), state = $('#sound-state');
  const sliders = [$('#sound-volume'), $('#gate-volume')], out = $('#gate-volume-out');
  let ctx = null, master = null, on = false, volume = .3, wanted = false;
  try {
    const v = parseFloat(localStorage.getItem('moonians.music-volume'));   // same setting as the music player on the other pages
    if (v >= 0 && v <= 1) volume = v;
    wanted = JSON.parse(localStorage.getItem('moonians.sound')) === true;
  } catch { /* optional */ }
  const ceiling = new URL(location.href).searchParams.has('quiet-test') ? .05 : 1;
  let showTrack = null;
  function playMusic() {
    if (!on || document.hidden) return;
    const media = showTrack || bgm;
    media.muted = false;
    media.play().catch(error => {
      // Some phones require a tap to enable the new element at midnight.
      if (error.name === 'NotAllowedError' && media === bgm && media.tagName === 'VIDEO' && on && !document.hidden) {
        media.muted = true;
        media.play().catch(() => {});
      }
    });
  }
  function useMedia(next) {
    if (bgm !== next) { bgm.pause(); bgm = next; }
    apply();
  }
  function concert(track) {
    showTrack?.pause();
    showTrack = track;
    if (track) bgm.pause();
    apply(); playMusic();
  }
  function apply() {
    bgm.volume = clamp(volume, 0, ceiling);
    if (showTrack) showTrack.volume = bgm.volume;
    if (master) master.gain.value = clamp(volume * 1.3, 0, ceiling);
    sliders.forEach(s => { if (s) s.value = Math.round(volume * 100); });
    if (out) out.textContent = Math.round(volume * 100);
    toggle.setAttribute('aria-pressed', String(on));
    state.textContent = tr(on ? '音：オン' : '音：オフ');
  }
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination); }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }
  function set(next, remember = true) {
    on = next; if (remember) wanted = next;
    if (on) { ensure(); playMusic(); } else { bgm.pause(); showTrack?.pause(); }
    if (remember) try { localStorage.setItem('moonians.sound', JSON.stringify(on)); } catch { /* optional */ }
    apply();
  }
  function setVolume(v) {
    volume = clamp(v, 0, 1);
    try { localStorage.setItem('moonians.music-volume', String(volume)); } catch { /* optional */ }
    apply();
  }
  function tone({f = 660, f2 = 0, d = .18, type = 'sine', g = .4, delay = 0}) {
    if (!on || !ctx || document.hidden) return;
    const o = ctx.createOscillator(), a = ctx.createGain(), t0 = ctx.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    a.gain.setValueAtTime(.0001, t0); a.gain.linearRampToValueAtTime(g, t0 + .014); a.gain.exponentialRampToValueAtTime(.0001, t0 + d);
    o.connect(a).connect(master); o.start(t0); o.stop(t0 + d + .04);
  }
  function whoosh(d = 1.5) {
    if (!on || !ctx || document.hidden) return;
    const n = Math.floor(ctx.sampleRate * d), buffer = ctx.createBuffer(1, n, ctx.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), a = ctx.createGain(), t0 = ctx.currentTime;
    src.buffer = buffer; band.type = 'bandpass'; band.Q.value = 1.4;
    band.frequency.setValueAtTime(260, t0); band.frequency.exponentialRampToValueAtTime(2400, t0 + d * .6); band.frequency.exponentialRampToValueAtTime(500, t0 + d);
    a.gain.setValueAtTime(.0001, t0); a.gain.linearRampToValueAtTime(.3, t0 + d * .45); a.gain.exponentialRampToValueAtTime(.0001, t0 + d);
    src.connect(band).connect(a).connect(master); src.start(t0);
  }
  const fx = {
    hover: () => tone({f: 880, f2: 1320, d: .07, g: .12, type: 'triangle'}),
    select: () => [523, 659, 784, 1047].forEach((f, i) => tone({f, d: .24, g: .28, type: 'triangle', delay: i * .07})),
    pop: () => { tone({f: 420, f2: 1100, d: .12, g: .3, type: 'sine'}); tone({f: 1400, d: .1, g: .14, type: 'triangle', delay: .08}); },
    arrive: () => [784, 988, 1319, 1568].forEach((f, i) => tone({f, d: .5, g: .2, type: 'sine', delay: i * .09})),
    enter: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone({f, d: .42, g: .22, type: 'triangle', delay: i * .1})),
    whoosh
  };
  toggle.addEventListener('click', () => { set(!on); if (on) fx.pop(); });
  sliders.forEach(s => s && s.addEventListener('input', () => setVolume(s.value / 100)));
  document.addEventListener('moonians:languagechange', apply);
  // A returning visitor who chose sound gets it back on their first tap (browsers block it before that).
  addEventListener('pointerdown', event => { if (wanted && !on && !body.classList.contains('no-3d') && !toggle.contains(event.target) && !event.target.closest('.ny-song') && !body.classList.contains('is-loading')) set(true); }, {passive: true});
  // No sound while the page is not in front: another tab, another app, or the phone's screen off. It comes back when you return.
  const quiet = () => { bgm.pause(); showTrack?.pause(); if (ctx && ctx.state === 'running') ctx.suspend(); };
  const back = () => { if (!on) return; if (ctx && ctx.state === 'suspended') ctx.resume(); playMusic(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) quiet(); else back(); });
  addEventListener('pagehide', quiet); addEventListener('pageshow', () => { if (!document.hidden) back(); });
  apply();
  return {set, setVolume, concert, fx, playMusic, useMedia, stop() { on = false; quiet(); }, get on() { return on; }, get wanted() { return wanted; }};
})();

const song = installSong(sound);

// Phone: the top-right controls open and close from one button, and close again when the city is touched.
{ const tools = $('#city-tools'), toggle = $('#tools-toggle');
  if (tools && toggle) {
    const set = open => { tools.classList.toggle('is-open', open); toggle.setAttribute('aria-expanded', String(open)); };
    toggle.addEventListener('click', () => set(!tools.classList.contains('is-open')));
    $('#city-canvas').addEventListener('pointerdown', () => set(false), {passive: true});
  } }

/* ───────────── page elements ───────────── */
const loaderEl = $('#city-loader'), progressEl = $('#city-progress'), gateEl = $('#city-gate');
const percentEl = $('#city-percent'), barEl = $('#city-bar'), wipeEl = $('#city-wipe');
const hintEl = $('#city-hint'), bubbleEl = $('#city-bubble'), labelsEl = $('#city-labels');
const links = [...document.querySelectorAll('.city-menu a[data-place]')];
const wait = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000));

function fail() {
  sound.stop();
  body.classList.add('no-3d', 'is-exploring');
  body.classList.remove('mp-framing');
  document.querySelector('.mp dialog[open]')?.close();
  body.classList.remove('is-loading', 'is-arriving');
  body.classList.remove('is-meeting', 'is-asking', 'is-travelling');
  $('#city-error').hidden = false;
  $('#city-wipe').classList.remove('is-on');
  $('#city-profile').hidden = $('#city-enter').hidden = true;
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({canvas, antialias: !phone, powerPreference: 'high-performance', preserveDrawingBuffer: new URL(location.href).searchParams.has('quiet-test')});   // the test hook can save pictures of the canvas
} catch { renderer = null; }

if (!renderer) fail();
else {
  canvas.addEventListener('webglcontextlost', fail, {once: true});
  start();
}

function start() {
  let dpr = Math.min(devicePixelRatio || 1, phone ? 1 : 2);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  /* ── sky: a gradient dome that follows the camera ── */
  function makeSky(colors, whole = false) {
    return new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {pano: {value: null}, panoMix: {value: 0}, whole: {value: whole ? 1 : 0}, c0: {value: new THREE.Color(colors[0])}, c1: {value: new THREE.Color(colors[1])}, c2: {value: new THREE.Color(colors[2])}, c3: {value: new THREE.Color(colors[3])}},
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D pano; uniform float panoMix; uniform float whole; uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 c3; varying vec3 vDir; void main(){ float y = normalize(vDir).y; float h = clamp(mix(y, y * 0.5 + 0.5, whole), 0.0, 1.0); vec3 c = mix(c0, c1, smoothstep(0.0, 0.07, h)); c = mix(c, c2, smoothstep(0.07, 0.34, h)); c = mix(c, c3, smoothstep(0.34, 1.0, h)); if (panoMix > 0.0) { vec3 d = normalize(vDir); vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5); c = mix(c, texture2D(pano, uv).rgb, panoMix); } gl_FragColor = vec4(c, 1.0); \n#include <colorspace_fragment>\n }'
    }));
  }
  const SKY = ['#fbe4f5', '#d6e4ff', '#8fbcfc', '#6798f5'];
  const scene = new THREE.Scene();
  const sky = makeSky(SKY); sky.renderOrder = -10; scene.add(sky);
  const textures = new THREE.TextureLoader();
  let panoReady = false;
  textures.load('assets/city/sky-panorama.jpg', texture => { texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = THREE.RepeatWrapping; sky.material.uniforms.pano.value = texture; panoReady = true; });
  const tileTexture = textures.load('assets/city/floor-tile.jpg', texture => { texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 4; });
  // Building skins: the facade pictures are wrapped onto walls by world position (side walls) and roofs get
  // the rooftop picture, so the merged low-poly city needs no UVs. At night the pictures glow a little.
  const uSkinGlow = {value: .42}, uNight = {value: 0};
  // Which parts of a picture are lights: warm yellow and cyan panes (windows, lamps) and hot pink (neon, the insides of bunny ears).
  const LIGHTS = 'float lightMask(vec3 c, float pinkFrom){ float warm = smoothstep(0.24, 0.42, min(c.r, c.g) - c.b); float cool = smoothstep(0.12, 0.32, min(c.g, c.b) - c.r) * smoothstep(-0.02, 0.06, c.b - c.g); float pink = smoothstep(pinkFrom, pinkFrom + 0.14, c.r - c.g) * step(0.45, c.b); return clamp(warm + cool + pink * 0.8, 0.0, 1.0); }';
  const skinTextures = {};
  const skinTexture = name => skinTextures[name] || (skinTextures[name] = textures.load(`assets/city/tex/${name}.jpg`, t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }));
  function skinned(source, wall, roof, size) {
    const material = source.clone(); material.color.set(0xffffff);
    material.onBeforeCompile = shader => {
      shader.uniforms.uWall = {value: skinTexture(wall)}; shader.uniforms.uRoof = {value: skinTexture(roof)}; shader.uniforms.uSkinGlow = uSkinGlow; shader.uniforms.uNight = uNight; shader.uniforms.uSkinSize = {value: 1 / size};
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkinPos; varying vec3 vSkinNormal; varying vec2 vSkinUv;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvSkinPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vSkinNormal = normalize(mat3(modelMatrix) * objectNormal); vSkinUv = uv;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uWall; uniform sampler2D uRoof; uniform float uSkinGlow; uniform float uSkinSize; varying vec3 vSkinPos; varying vec3 vSkinNormal; varying vec2 vSkinUv; vec3 skinColor; vec3 skinRaw; uniform float uNight;\n' + LIGHTS)
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 sn = normalize(vSkinNormal);\nif (abs(sn.y) > 0.75) skinColor = texture2D(uRoof, vSkinPos.xz * uSkinSize).rgb;\nelse skinColor = texture2D(uWall, vSkinUv * uSkinSize).rgb;\nskinRaw = skinColor;\nskinColor = mix(pow(skinColor, vec3(2.2)), vec3(0.95, 0.93, 1.0), 0.34);\ndiffuseColor.rgb = skinColor;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += skinColor * uSkinGlow + pow(skinRaw, vec3(2.2)) * lightMask(skinRaw, 0.44) * uNight * 1.5;');
    };
    material.customProgramCacheKey = () => 'skin-' + wall + roof + size;
    return material;
  }
  const SKINS = [   // material name pattern -> wall picture, roof picture, metres covered by one picture
    [/M_LAV$|M_SKY$/, 'B01', 'B12', 13], [/M_PINK$|M_PINK_D$/, 'B02', 'B12', 13], [/M_MINT$/, 'B03', 'B12', 13], [/M_CREAM$|M_YEL$/, 'B04', 'B12', 13],
    [/M_LAV_D$/, 'B05', 'B12', 11], [/M_PEARL$|M_LAV_L$|M_WHITE$/, 'B06', 'B07', 11], [/M_PURPLE$|M_D_/, 'B08', 'B12', 14]
  ];
  function skinCity() {
    const cache = new Map();
    const dress = (node, rules, hideWindows) => node && node.traverse(o => {
      if (!o.isMesh) return;
      const name = o.material.name || '';
      if (hideWindows && /M_W_/.test(name)) { o.visible = false; return; }
      const rule = rules.find(r => r[0].test(name)); if (!rule) return;
      const key = name + rule[1]; if (!cache.has(key)) cache.set(key, skinned(o.material, rule[1], rule[2], rule[3]));
      o.material = cache.get(key);
    });
    dress(N.City_Far, SKINS, true);
    dress(N.City_Lower, [[/M_D_/, 'B09', 'B12', 9], [/M_LOWGROUND$/, 'B10', 'B10', 16]], false);
  }

  // Floors take the tile picture by world position, so the merged model needs no UVs.
  function nightLights(material) {     // the same night lights for the models made from the design sheets
    if (!material.map) return;
    material.onBeforeCompile = shader => {
      shader.uniforms.uNight = uNight;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;\n' + LIGHTS)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_MAP\nvec3 lit = texture2D(map, vMapUv).rgb;\ntotalEmissiveRadiance += pow(lit, vec3(2.2)) * lightMask(lit, 0.38) * uNight * 1.3;\n#endif');
    };
    material.customProgramCacheKey = () => 'night-lights';
  }
  function glassy(material) {          // the roadster's grey windscreen becomes see-through glass, so its riders show
    const before = material.onBeforeCompile;
    material.transparent = true;
    material.onBeforeCompile = shader => {
      before(shader);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vGlassY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlassY = position.y;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlassY;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 gc = diffuseColor.rgb; float gsat = max(gc.r, max(gc.g, gc.b)) - min(gc.r, min(gc.g, gc.b)); float glum = dot(gc, vec3(0.3333));\nfloat glass = (1.0 - smoothstep(0.04, 0.09, gsat)) * smoothstep(0.08, 0.14, glum) * (1.0 - smoothstep(0.5, 0.6, glum)) * smoothstep(GLASS_FROM, GLASS_FROM + 0.04, vGlassY);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.96, 1.0), glass * 0.7); diffuseColor.a *= mix(1.0, 0.2, glass);');
      shader.fragmentShader = shader.fragmentShader.replace(/GLASS_FROM/g, '0.38');
    };
    material.customProgramCacheKey = () => 'night-lights-glass';
  }
  function shipLights(material) {      // on the airship only the yellow ornaments (stars, crescent, beads) shine at night; the hull stays dark
    if (!material.map) return;
    material.onBeforeCompile = shader => {
      shader.uniforms.uNight = uNight;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_MAP\nvec3 lit = texture2D(map, vMapUv).rgb;\ntotalEmissiveRadiance += lit * smoothstep(0.42, 0.56, min(lit.r, lit.g) - lit.b) * uNight * 1.25;\n#endif');
    };
    material.customProgramCacheKey = () => 'ship-lights';
    material.transparent = true;       // drawn after the drifting sparkles, so none of them shows in front of the ship
  }
  function tiled(material) {
    material.onBeforeCompile = shader => {
      shader.uniforms.uTile = {value: tileTexture};
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTilePos;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvTilePos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uTile; varying vec3 vTilePos;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec4 tileTexel = texture2D(uTile, vTilePos.xz * 0.11);\n#ifdef DECODE_VIDEO_TEXTURE\n#endif\ndiffuseColor.rgb = mix(diffuseColor.rgb, pow(tileTexel.rgb, vec3(2.2)), 0.85);');
    };
    material.customProgramCacheKey = () => 'tiled';
  }
  scene.fog = new THREE.Fog(0xe8e4ff, 55, 400);   // far things fade into a pale pastel haze
  const camera = new THREE.PerspectiveCamera(50, 1, .3, 2000);
  const hemi = new THREE.HemisphereLight(0xf4f6ff, 0xe2d4ff, 2.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2ea, 2.6); sun.position.set(-45, 80, 50); scene.add(sun);
  // The glowing stage lights Pyonpy from below, and spills softly onto everyone on the plaza. Strongest at night.
  const stageLight = new THREE.PointLight(0xffd6f2, 0, 30, 1.5); stageLight.position.set(0, 1.1, 0); scene.add(stageLight);
  const stageFill = new THREE.PointLight(0xbfe9ff, 0, 34, 1.4); stageFill.position.set(0, 6.5, 0); scene.add(stageFill);
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, '#fff'); r.addColorStop(.35, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  /* ── day and night ── */
  const NIGHT_SKY = ['#5a3d9c', '#2c2170', '#140f45', '#070522'];
  const environments = new Map();
  function environmentFor(colors) {
    if (!environments.has(colors)) {
      const dome = makeSky(colors), enclosure = new THREE.Scene();
      enclosure.add(dome);
      const generator = new THREE.PMREMGenerator(renderer);
      environments.set(colors, generator.fromScene(enclosure, .03, .1, 100, {size: phone ? 64 : 256}).texture);
      generator.dispose(); dome.geometry.dispose(); dome.material.dispose();
    }
    return environments.get(colors);
  }
  const skyDay = SKY.map(c => new THREE.Color(c)), skyNight = NIGHT_SKY.map(c => new THREE.Color(c));
  const fogDay = new THREE.Color(0xe8e4ff), fogNight = new THREE.Color(0x1b1450);
  const sunDay = new THREE.Color(0xfff2ea), sunNight = new THREE.Color(0x8fa4ff);
  const hemiSkyDay = new THREE.Color(0xf4f6ff), hemiSkyNight = new THREE.Color(0x4a47b0), hemiGroundDay = new THREE.Color(0xe2d4ff), hemiGroundNight = new THREE.Color(0x3a2a80);
  const localNight = () => { const h = new Date().getHours(); return h < 6 || h >= 18; };
  let autoSky = true, nightT = Number(localNight());
  try {
    const saved = JSON.parse(localStorage.getItem('moonians.city-night'));
    if (typeof saved === 'boolean') { autoSky = false; nightT = Number(saved); }
  } catch { /* optional */ }
  let night = nightT;
  scene.environment = environmentFor(night > .5 ? NIGHT_SKY : SKY);
  const uTime = {value: 0}, uGlow = {value: 1};
  const nightToggle = $('#night-toggle'), nightLabel = $('#night-label'), keep = {};
  function showNight() {
    if (!nightToggle) return;
    nightToggle.setAttribute('aria-pressed', String(nightT === 1));
    nightLabel.textContent = tr(nightT === 1 ? '昼にする' : '夜にする');
    body.classList.toggle('city-night', nightT === 1);
  }
  let prepareSkyline;
  function setSky(value, save = true) {
    autoSky = value === 'auto';
    const next = Number(autoSky ? localNight() : value === 'night');
    if (next !== nightT) {
      nightT = next;
      prepareSkyline?.(nightT);
      if (nightT && loaded) loadNightCast();
      showNight();
    }
    if (save) try {
      if (autoSky) localStorage.removeItem('moonians.city-night');
      else localStorage.setItem('moonians.city-night', JSON.stringify(Boolean(nightT)));
    } catch { /* optional */ }
  }
  nightToggle?.addEventListener('click', () => {
    setSky(nightT ? 'day' : 'night'); sound.fx.pop();
  });
  document.addEventListener('moonians:languagechange', showNight);
  showNight();

  // LEDs: every glowing material is animated in its shader, by where each light sits in the city.
  const LED = {
    neon: 'float la = atan(vLedPos.z, vLedPos.x); float fx = 0.72 + 0.48 * sin(la * 5.0 + length(vLedPos.xz) * 0.12 + vLedPos.y * 0.35 - uTime * 2.6); fx += 0.4 * step(0.9, sin(la * 2.0 + vLedPos.y * 0.05 - uTime * 1.4));',
    window: 'float lh = ledHash(floor(vLedPos * vec3(0.6, 0.5, 0.6))); float fx = 0.45 + 0.8 * smoothstep(0.35, 0.5, fract(lh * 9.0 + uTime * (0.04 + lh * 0.12)));',
    screen: 'float fx = 0.85 + 0.2 * sin(vLedPos.y * 9.0 - uTime * 7.0) + 0.14 * step(0.95, fract(sin(floor(uTime * 9.0)) * 91.7));'
  };
  function led(material, kind) {
    material.onBeforeCompile = shader => {
      shader.uniforms.uTime = uTime; shader.uniforms.uGlow = uGlow;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLedPos;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvLedPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uGlow; varying vec3 vLedPos;\nfloat ledHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + LED[kind] + '\ntotalEmissiveRadiance *= fx * uGlow;');
    };
    material.customProgramCacheKey = () => 'led-' + kind;
  }

  // Sunbeams slanting across the city by day; stars and a moon by night.
  const beamTexture = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
    const across = g.createLinearGradient(0, 0, 64, 0); across.addColorStop(0, 'rgba(255,255,255,0)'); across.addColorStop(.5, 'rgba(255,255,255,1)'); across.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = across; g.fillRect(0, 0, 64, 256); g.globalCompositeOperation = 'destination-in';
    const along = g.createLinearGradient(0, 0, 0, 256); along.addColorStop(0, 'rgba(0,0,0,0)'); along.addColorStop(.25, 'rgba(0,0,0,1)'); along.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = along; g.fillRect(0, 0, 64, 256); return new THREE.CanvasTexture(c); })();
  const sunDir = V(-45, 80, 50).normalize(), beams = [];
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(14 + (i % 3) * 9, 230), new THREE.MeshBasicMaterial({map: beamTexture, color: 0xfff1d6, transparent: true, opacity: .12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false}));
    m.position.set(-70 + i * 24 + (i % 2) * 9, 48, -40 + (i * 37) % 90).addScaledVector(sunDir, 30);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), sunDir); m.rotateY(i * .9);
    m.renderOrder = 4; scene.add(m); beams.push(m);
  }
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({map: dot, color: 0xfff3d0, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false}));
  sunDisc.scale.setScalar(260); scene.add(sunDisc);
  const moonDisc = new THREE.Sprite(new THREE.SpriteMaterial({map: dot, color: 0xdfe6ff, transparent: true, opacity: 0, depthWrite: false, fog: false}));
  moonDisc.scale.setScalar(90); scene.add(moonDisc);
  const starN = 900, starPos = new Float32Array(starN * 3);
  for (let i = 0; i < starN; i++) { const v = V(Math.random() - .5, Math.random() * .9 + .04, Math.random() - .5).normalize().multiplyScalar(820); starPos.set([v.x, v.y, v.z], i * 3); }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({size: 5, map: dot, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false, color: 0xffffff}));
  stars.frustumCulled = false; scene.add(stars);
  let lastNight, lastPano;
  function applyNight(k) {
    if (lastNight === k && lastPano === panoReady) return;
    lastNight = k; lastPano = panoReady;
    const sk = sky.material.uniforms;
    ['c0', 'c1', 'c2', 'c3'].forEach((name, i) => sk[name].value.copy(skyDay[i]).lerp(skyNight[i], k));
    scene.fog.color.copy(fogDay).lerp(fogNight, k);
    hemi.color.copy(hemiSkyDay).lerp(hemiSkyNight, k); hemi.groundColor.copy(hemiGroundDay).lerp(hemiGroundNight, k); hemi.intensity = lerp(2.5, 1.45, k);
    sun.color.copy(sunDay).lerp(sunNight, k); sun.intensity = lerp(2.6, .9, k);
    scene.environment = environmentFor(k > .5 ? NIGHT_SKY : SKY);
    uGlow.value = lerp(1, 1.4, k);
    stageLight.intensity = lerp(6, 70, k); stageFill.intensity = lerp(0, 55, k);
    sk.panoMix.value = panoReady ? 1 - k : 0;
    uSkinGlow.value = lerp(.42, .16, k); uNight.value = k;   // the pictures light themselves a little, so shading does not darken their pastel colours
    for (const [mesh, opacity] of [[N.skylineDay, 1 - k], [N.skylineNight, k]]) {
      if (mesh) { mesh.material.opacity = opacity; mesh.visible = opacity > .01; }
    }
    if (N.mistLayers) N.mistLayers.forEach(m => m.material.color.setRGB(lerp(.925, .3, k), lerp(.894, .25, k), lerp(1, .52, k), THREE.SRGBColorSpace));
    stars.material.opacity = k; moonDisc.material.opacity = k * .95; sunDisc.material.opacity = (1 - k) * .95;
    if (keep.cloud) keep.cloud.emissiveIntensity = lerp(.34, .04, k);
    if (keep.mist) keep.mist.opacity = lerp(.13, .3, k);
  }

  /* ── loading scene: a little moon gate spinning in space ── */
  const loadScene = new THREE.Scene();
  loadScene.add(makeSky(['#ff9fd2', '#c59af5', '#6a4bd0', '#1d1450'], true));
  const loadCam = new THREE.PerspectiveCamera(46, 1, .1, 2000);
  const gate = new THREE.Group(); loadScene.add(gate);
  const basic = (color, opacity = 1) => new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1});
  const moonCore = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 2), basic(0xffd9ee, .35)); gate.add(moonCore);
  const moonWire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.5, 1)), new THREE.LineBasicMaterial({color: 0x8ffbe6})); gate.add(moonWire);
  const crescentShape = new THREE.Shape();
  { const R = 2.25, d = .45 * R, a = THREE.MathUtils.degToRad(50), r2 = Math.hypot(R * Math.cos(a) - d, R * Math.sin(a)), ph = Math.atan2(R * Math.sin(a), R * Math.cos(a) - d);
    crescentShape.absarc(0, 0, R, a, Math.PI * 2 - a, false); crescentShape.absarc(d, 0, r2, Math.PI * 2 - ph, ph, true); }
  const crescent = new THREE.Mesh(new THREE.ExtrudeGeometry(crescentShape, {depth: .28, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 2, curveSegments: 40}), basic(0xffe680));
  crescent.geometry.center(); crescent.scale.x = -1; gate.add(crescent);
  const spinners = [[3.0, .5, .2, 0x8ffbe6], [3.5, -.4, .9, 0xff9bd0], [4.1, 1.2, -.3, 0xffffff]].map(([r, rx, ry, color]) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, .018, 6, 160), basic(color, .9)); m.rotation.set(rx, ry, 0); gate.add(m); return m;
  });
  const ringMaterial = basic(0xff8fc8);
  let progressRing = null, progressShown = -1;
  function drawProgress(p) {
    if (p === progressShown || (p < 1 && Math.abs(p - progressShown) < .01)) return;
    progressShown = p;
    if (progressRing) { gate.remove(progressRing); progressRing.geometry.dispose(); }
    progressRing = new THREE.Mesh(new THREE.TorusGeometry(4.75, .07, 8, 200, Math.max(.001, p) * Math.PI * 2), ringMaterial);
    progressRing.rotation.z = Math.PI / 2; gate.add(progressRing);
  }
  const warpN = 420, warpPos = new Float32Array(warpN * 3);
  for (let i = 0; i < warpN; i++) { warpPos[i * 3] = (Math.random() - .5) * 60; warpPos[i * 3 + 1] = (Math.random() - .5) * 60; warpPos[i * 3 + 2] = -Math.random() * 120; }
  const warpGeo = new THREE.BufferGeometry(); warpGeo.setAttribute('position', new THREE.BufferAttribute(warpPos, 3));
  loadScene.add(new THREE.Points(warpGeo, new THREE.PointsMaterial({size: .7, map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff0fb})));

  /* ── state ── */
  let guide, newYear;
  let mode = 'loading';            // loading → gate → intro → orbit → fly
  let progress = 0, progressView = 0, loaded = false;
  const camPos = V(40, 95, 190), camLook = V(0, 10, 0);
  const view = {az: 0, azT: 0, tilt: 0, tiltT: 0, rad: 15, radT: 15, idle: 0};
  const boost = {gear: 1, ring: 1, eq: 1, ear: 0, note: 1, ufo: 1, shutter: .86, screen: .72, beam: 0, bubbles: 0, crescent: 1};
  const jobs = new Set();          // running animations: fn(dt) returns true when finished
  const run = (duration, step, ease = easeInOut) => new Promise(resolve => {
    let t = 0;
    const job = dt => { t += dt; const k = clamp(t / duration, 0, 1); step(ease(k), k); if (k >= 1) { jobs.delete(job); resolve(); } };
    jobs.add(job); job(0);
  });
  function orbitPose(pos, look) {
    const up = Math.max(0, view.tilt), down = Math.max(0, -view.tilt), rad = view.rad * (1 + down * .3);
    pos.set(Math.sin(view.az) * rad, 4.2 + 1.6 * up + 17 * down, Math.cos(view.az) * rad);
    look.set(-Math.sin(view.az) * 42 * down, 5.4 + 21 * up - 12 * down, -Math.cos(view.az) * 42 * down);   // looking down means looking out over the far rim
  }
  function fly(toPos, toLook, duration, arc = 0, ease = easeInOut) {
    const fromPos = camPos.clone(), fromLook = camLook.clone();
    return run(duration, k => {
      camPos.lerpVectors(fromPos, toPos, k); camPos.y += Math.sin(k * Math.PI) * arc;
      camLook.lerpVectors(fromLook, toLook, k);
    }, ease);
  }

  /* ── the city ── */
  const N = {};                     // named nodes from the model
  const PLACES = {
    anime:   {anchor: 'Anchor_Anime',   label: '3Dアニメ',       labelY: 16, dist: 27, h: 7,   lookY: 14, ask: [-.55, 25, 2.0, 12.5]},
    game:    {anchor: 'Anchor_Game',    label: 'ゲーム',         labelY: 5.6, dist: 17, h: -5, lookY: 0, ask: [.6, 21, -9.5, .6]},
    music:   {anchor: 'Anchor_Music',   label: '音楽',           labelY: 6, dist: 25, h: 4.4, lookY: 6.2, ask: [-.55, 22, 1.9, 6.6]},
    friends: {anchor: 'Anchor_Friends', label: '愉快な仲間たち', labelY: 9, dist: 18, h: 4.6, lookY: 7, ask: [-.5, 17.5, 1.8, 7.6]},
    lab:     {anchor: 'Anchor_Lab',     label: '制作ラボ',       labelY: 7, dist: 20, h: 4.2, lookY: 6, ask: [-.5, 17.5, 1.8, 6.6]},
    roadmap: {anchor: 'Anchor_Roadmap', label: 'ロードマップ',   labelY: 9, dist: 31, h: 6.5, lookY: 25, ask: [-.42, 33, 1.7, 30]}
  };
  const proxies = [];               // invisible pick targets
  const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
  const front = place => V(0, 0, 1).applyQuaternion(place.node.quaternion);
  const at = (place, dist, h) => place.node.position.clone().addScaledVector(front(place), dist).add(V(0, h, 0));

  const seen = new Set();
  function tune(material) {
    if (seen.has(material)) return; seen.add(material);
    const name = material.name || '';
    material.envMapIntensity = .55;
    if (/M_(N_|W_|SCREEN|GLOW|HALO|LANTERN)/.test(name)) {
      material.emissiveIntensity = /M_W_|SCREEN/.test(name) ? .82 : 1;
      led(material, /M_W_/.test(name) ? 'window' : /SCREEN/.test(name) ? 'screen' : 'neon');
      material.color.copy(material.emissive).multiplyScalar(.22);
      material.envMapIntensity = 0;
    }
    if (/M_(FLOOR|PLAZA|ROAD)$/.test(name)) { material.roughness = .1; material.metalness = .25; material.envMapIntensity = 1.2; tiled(material); }
    if (/M_LOWGROUND$/.test(name)) { material.roughness = .7; material.metalness = 0; material.envMapIntensity = .12; }
    if (/M_D_/.test(name)) material.envMapIntensity = .25;
    if (/M_MIST$/.test(name)) { material.transparent = true; material.opacity = .13; material.depthWrite = false; material.side = THREE.DoubleSide; material.emissiveIntensity = .5; material.envMapIntensity = 0; }
    if (/M_(GLASS|BUBBLE)$/.test(name)) { material.depthWrite = false; material.envMapIntensity = 1.4; material.roughness = .05; }
    if (/M_CLOUD$/.test(name)) { material.emissiveIntensity = .34; material.envMapIntensity = .2; keep.cloud = material; }
    if (/M_MIST$/.test(name)) keep.mist = material;
  }

  const holos = [], paintedClouds = [];
  // Soft shadows: a dark, blurred disc under every character and car. Almost free, and it puts them on the ground.
  const shadows = new THREE.Group(); shadows.renderOrder = 2; scene.add(shadows);
  const shadowMap = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(.55, 'rgba(255,255,255,.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grad; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function blobShadow(size, depth = 1) {
    const m = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({map: shadowMap, color: 0x1c1245, transparent: true, opacity: .4, depthWrite: false, toneMapped: false, fog: false}));
    m.scale.set(size, 1, size * depth); m.renderOrder = 2; shadows.add(m); return m;
  }
  // The plaza floor as a faint mirror: the city is drawn once more from underneath the floor and laid over the floor's picture.
  // It costs about as much as drawing the city a second time, so it is only switched on where the device has room to spare.
  const mirror = {on: false, tried: false, target: null, k: {value: 0}, matrix: {value: new THREE.Matrix4()}, tex: {value: null},
    cam: new THREE.PerspectiveCamera(), n: V(0, 1, 0), at: V(0, .285, 0), a: V(0, 0, 0), b: V(0, 0, 0), c: V(0, 0, 0), rot: new THREE.Matrix4(), plane: new THREE.Plane(), clip: new THREE.Vector4(), q: new THREE.Vector4()};
  function setMirror(on) {
    if (on && !mirror.target) { const size = renderer.getDrawingBufferSize(new THREE.Vector2()); mirror.target = new THREE.WebGLRenderTarget(Math.max(256, Math.round(size.x / 2)), Math.max(256, Math.round(size.y / 2)), {depthBuffer: true}); mirror.tex.value = mirror.target.texture; }
    mirror.on = on;
    if (!on) {
      mirror.k.value = 0;
      mirror.target?.dispose(); mirror.target = mirror.tex.value = null;
    }
  }
  function drawMirror() {
    const floor = N.plazaArt; if (!mirror.on || !floor || camera.position.y <= mirror.at.y + .2) { mirror.k.value = 0; return; }
    const {cam, n, at, a, b, c, rot} = mirror;
    a.copy(at).sub(camera.position).reflect(n).negate().add(at);                                   // the camera, mirrored through the floor
    rot.extractRotation(camera.matrixWorld); b.set(0, 0, -1).applyMatrix4(rot).add(camera.position); c.copy(at).sub(b).reflect(n).negate().add(at);
    cam.position.copy(a); cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); cam.lookAt(c); cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
    mirror.matrix.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(floor.matrixWorld);
    // cut away everything under the floor, so only what stands on it is mirrored
    mirror.plane.setFromNormalAndCoplanarPoint(n, at).applyMatrix4(cam.matrixWorldInverse);
    const clip = mirror.clip.set(mirror.plane.normal.x, mirror.plane.normal.y, mirror.plane.normal.z, mirror.plane.constant), pm = cam.projectionMatrix, q = mirror.q;
    q.x = (Math.sign(clip.x) + pm.elements[8]) / pm.elements[0]; q.y = (Math.sign(clip.y) + pm.elements[9]) / pm.elements[5]; q.z = -1; q.w = (1 + pm.elements[10]) / pm.elements[14];
    clip.multiplyScalar(2 / clip.dot(q)); pm.elements[2] = clip.x; pm.elements[6] = clip.y; pm.elements[10] = clip.z + 1 - .003; pm.elements[14] = clip.w;
    const stage = N.stageArt; floor.visible = false; shadows.visible = false; if (stage) stage.visible = false;
    renderer.setRenderTarget(mirror.target); renderer.render(scene, cam); renderer.setRenderTarget(null);
    floor.visible = true; shadows.visible = true; if (stage) stage.visible = true;
    mirror.k.value = lerp(mirror.k.value, lerp(.2, .42, uNight.value), .08);                         // fades in; stronger at night, when the neon is worth mirroring
  }
  let sparkle = null, pyon = null, pyonMixer = null, pyonActions = {}, pyonActive = null, statueBounce = 0;
  const ufoBase = V(0, 0, 0), shutterBase = {};
  /* ── sunlight: the sun stands in one place (settled at 290 / 46 / 68), so buildings have a bright side and a shaded side
        and throw shadows. Nothing here is worked out again from frame to frame:
        · shadows – the city is drawn once from the sun into one picture when it opens; after that a point is in shadow
          or not by reading that picture (four reads, blended). Whatever moves keeps its round shadow instead.
        · the screens' light – how much lands on each corner of every building is worked out once and kept on the model.
        · mirror glass – the panes show a picture of the city saved as a file (assets/city/bake/mirror-*.webp).
        · relief – the lines drawn on the walls sink in a little, read from the wall pictures themselves.
        ?sun brings back the sliders for the sun and the relief. ── */
  let sunTestTick = () => {}, mirrorShot = null;
  const SUN_TEST = new URL(location.href).searchParams.has('sun');
  {
    const coarse = matchMedia('(pointer: coarse)').matches, size = coarse ? 2048 : 4096, box = sun.shadow.camera;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap; renderer.shadowMap.autoUpdate = false;
    sun.castShadow = true; sun.shadow.mapSize.set(size, size);
    box.left = box.bottom = -130; box.right = box.top = 130; box.near = 20; box.far = 560; box.updateProjectionMatrix();
    scene.add(sun.target);
    const state = {turn: 290, rise: 46, dark: 68, wall: 12, model: 0};     // where the sun was settled; how deep the relief is (walls only, as settled)
    let moved = false, open = SUN_TEST;
    if (SUN_TEST) try { const kept = JSON.parse(localStorage.getItem('moonians.city-sun3')); if (kept) Object.assign(state, kept); } catch { /* optional */ }
    const uSunMap = {value: null}, uSunMatrix = {value: sun.shadow.matrix}, uSunDark = {value: 0}, uSunTexel = {value: 1 / size};
    const uCityCube = {value: null}, uCityMirror = {value: 0}, uGlowK = {value: 1}, uBumpWall = {value: 0}, uBumpModel = {value: 0}, uBumpNone = {value: 0};
    const place = () => {
      const a = state.turn * Math.PI / 180, e = state.rise * Math.PI / 180;
      sunDir.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); sun.position.copy(sunDir).multiplyScalar(280);
      uBumpWall.value = state.wall / 100 * .14; uBumpModel.value = state.model / 100 * .14;
      renderer.shadowMap.needsUpdate = true;
      if (moved) try { localStorage.setItem('moonians.city-sun3', JSON.stringify(state)); } catch { /* optional */ }
    };
    const panel = document.createElement('div'), out = document.createElement('div');
    panel.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 70px);transform:translateX(-50%);z-index:60;width:min(340px,88vw);padding:10px 14px;border-radius:16px;background:rgba(255,255,255,.86);color:#3a2f66;font:600 13px/1.5 system-ui,sans-serif;box-shadow:0 6px 24px rgba(60,40,120,.18);display:none';
    out.style.cssText = 'text-align:center;font-size:15px;margin-bottom:4px'; panel.append(out);
    const show = () => { out.textContent = (SUN_TEST ? `太陽 ${state.turn}° / ${state.rise}° / ${state.dark}　` : '') + `凹凸  壁 ${state.wall}  建物 ${state.model}`; };
    const rows = [['wall', 'ビルの壁', 0, 100], ['model', '大きな建物', 0, 100]];
    if (SUN_TEST) rows.unshift(['turn', '向き', 0, 359], ['rise', '高さ', 8, 88], ['dark', '濃さ', 10, 100]);
    for (const [key, label, min, max] of rows) {
      const row = document.createElement('label'), name = document.createElement('span'), input = document.createElement('input');
      row.style.cssText = 'display:flex;align-items:center;gap:8px'; name.textContent = label; name.style.cssText = 'width:5.4em';
      Object.assign(input, {type: 'range', min, max, step: 1, value: state[key]}); input.style.cssText = 'flex:1;height:30px';
      input.addEventListener('input', () => { state[key] = +input.value; moved = true; place(); show(); });
      row.append(name, input); panel.append(row);
    }
    {
      const hide = document.createElement('button'), menu = $('.city-menu'); hide.type = 'button'; hide.textContent = 'メニューを隠す';
      hide.style.cssText = 'display:block;margin:6px auto 0;padding:4px 14px;border:0;border-radius:999px;background:#e9e2ff;color:inherit;font:inherit';
      hide.addEventListener('click', () => { const off = menu.style.display !== 'none'; menu.style.display = off ? 'none' : ''; hide.textContent = off ? 'メニューを出す' : 'メニューを隠す'; });
      panel.append(hide); document.body.append(panel);
      const button = document.createElement('button'), nightButton = $('#night-toggle'); button.type = 'button'; button.className = 'city-night-toggle'; button.textContent = '凹凸';
      button.addEventListener('click', () => { open = !open; });
      if (nightButton && SUN_TEST) nightButton.after(button);       // everything is settled; the sliders only come back with ?sun
    }
    place(); show();

    // Read from the sun's picture whether a point is lit: four reads, blended, so the shadow's edge is smooth.
    const REACH = `
      uniform sampler2D uSunMap; uniform mat4 uSunMatrix; uniform float uSunDark; uniform float uSunTexel;
      float sunTap(vec2 uv, float z) { return step(z, unpackRGBAToDepth(texture2D(uSunMap, uv))); }
      float sunReach(vec3 at) {
        vec4 c = uSunMatrix * vec4(at, 1.); c.xyz /= c.w;
        if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;
        vec2 cell = c.xy / uSunTexel - .5, f = fract(cell), uv = (floor(cell) + .5) * uSunTexel; float z = c.z - .0004;
        return mix(mix(sunTap(uv, z), sunTap(uv + vec2(0., uSunTexel), z), f.y), mix(sunTap(uv + vec2(uSunTexel, 0.), z), sunTap(uv + vec2(uSunTexel), z), f.y), f.x);
      }`;
    // The lines drawn on a wall sink in: the picture's own brightness is read as height, and the surface leans accordingly.
    const LEAN = `
      vec3 reliefLean(vec3 n, float h0, float hx, float hy, float deep) {
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
        return normalize(abs(det) * n - sign(det) * deep * ((hx - h0) * r1 + (hy - h0) * r2));
      }
      float reliefH(vec3 c) { return dot(c, vec3(.299, .587, .114)); }`;
    // The city is lit so brightly that plain shadows wash out. So whatever the sun does not reach is tinted violet:
    // the ground under a building, and the side of a building that is turned away from the sun.
    const tint = (material, still) => {
      if (!material.isMeshStandardMaterial || material.userData.sunTint) return; material.userData.sunTint = true;
      const before = material.onBeforeCompile, key = material.customProgramCacheKey, kind = key.call(material), skin = kind.indexOf('skin-') === 0;
      // Windows that are only painted on a wall mirror the city too: the panes are picked out of the picture by their colour.
      const pane = skin ? ['skinRaw', '0.05, 0.15', '0.10, 0.22'] : kind === 'night-lights' && /^M_R\d/.test(material.name || '') ? ['lit', '0.12, 0.30', '9.0, 9.1'] : null;
      material.onBeforeCompile = (shader, r) => {
        before.call(material, shader, r);
        Object.assign(shader.uniforms, {uSunMap, uSunMatrix, uSunDark, uSunTexel, uGlowK, uCityCube, uCityMirror, uBump: skin ? uBumpWall : still ? uBumpModel : uBumpNone});
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 glow; varying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
        let f = shader.fragmentShader.replace('void main() {', `varying vec3 vGlow; uniform float uGlowK; uniform float uBump; uniform samplerCube uCityCube; uniform float uCityMirror;${REACH}${LEAN}\nvoid main() {`);
        f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (skin ? `if (uBump > 0.) {
          bool top = abs(sn.y) > 0.75; vec2 at = top ? vSkinPos.xz * uSkinSize : vSkinUv * uSkinSize, ax = dFdx(at), ay = dFdy(at);
          normal = top ? reliefLean(normal, reliefH(texture2D(uRoof, at).rgb), reliefH(texture2D(uRoof, at + ax).rgb), reliefH(texture2D(uRoof, at + ay).rgb), uBump)
                       : reliefLean(normal, reliefH(texture2D(uWall, at).rgb), reliefH(texture2D(uWall, at + ax).rgb), reliefH(texture2D(uWall, at + ay).rgb), uBump);
        }` : `#ifdef USE_MAP
        if (uBump > 0.) { vec2 ax = dFdx(vMapUv), ay = dFdy(vMapUv);
          normal = reliefLean(normal, reliefH(texture2D(map, vMapUv).rgb), reliefH(texture2D(map, vMapUv + ax).rgb), reliefH(texture2D(map, vMapUv + ay).rgb), uBump); }
        #endif`));
        // the screens' light (baked onto the corners), the panes' mirror picture, then the sun's shade
        f = f.replace('#include <tonemapping_fragment>', `gl_FragColor.rgb += (gl_FragColor.rgb * .85 + .04) * vGlow * uGlowK;
        ${pane ? `${pane[0] === 'lit' ? '#ifdef USE_MAP' : '#if 1'}
          vec3 paneC = ${pane[0]};
          float paneMask = clamp(smoothstep(${pane[1]}, min(paneC.g, paneC.b) - paneC.r) * smoothstep(-.06, .0, paneC.b - paneC.g) + smoothstep(${pane[2]}, min(paneC.r, paneC.g) - paneC.b), 0., 1.);
          vec3 paneRay = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
          float paneEdge = mix(.55, 1., pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, textureCube(uCityCube, paneRay).rgb * 2., paneMask * paneEdge * uCityMirror * mix(1., .3, uNight));
        #endif` : ''}
        #if NUM_DIR_LIGHTS > 0
        {
          vec3 sunAt = (vec4(-vViewPosition, 0.) * viewMatrix).xyz + cameraPosition + inverseTransformDirection(normal, viewMatrix) * .1;
          float sunLit = mix(1., sunReach(sunAt), uSunDark), sunFace = mix(1., smoothstep(-.08, .42, dot(normal, directionalLights[ 0 ].direction)), uSunDark);
          gl_FragColor.rgb *= mix(vec3(.3, .27, .58), vec3(1. + .08 * uSunDark, 1. + .05 * uSunDark, 1.), min(sunLit, sunFace));
        }
        #endif
        #include <tonemapping_fragment>`);
        shader.fragmentShader = f;
      };
      material.customProgramCacheKey = () => key.call(material) + '-sun' + (pane ? pane[0] : ''); material.needsUpdate = true;
    };
    // The plaza and stage pictures are unlit, so a see-through sheet over each one shows the shadows that fall there.
    const catcher = (radius, y) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), new THREE.ShaderMaterial({uniforms: {uSunMap, uSunMatrix, uSunDark, uSunTexel}, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
        vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `#include <packing>\nvarying vec3 vAt;${REACH}\nvoid main() { gl_FragColor = vec4(.165, .1, .47, (1. - sunReach(vAt + vec3(0., .1, 0.))) * uSunDark * .6); }`}));
      m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 2; m.userData.sunSeen = true; scene.add(m); return m;
    };
    // The picture the panes mirror: six views of the city side by side in one file, cut apart here. Night has its own.
    const mirrors = [null, null];
    const loadMirror = which => {
      if (mirrors[which]) return; mirrors[which] = 'loading';
      const image = new Image(); image.onload = () => {
        const s = image.height, faces = Array.from({length: 6}, (_, i) => { const c = document.createElement('canvas'); c.width = c.height = s; c.getContext('2d').drawImage(image, -i * s, 0); return c; });
        const cube = new THREE.CubeTexture(faces); cube.colorSpace = THREE.SRGBColorSpace; cube.generateMipmaps = false; cube.minFilter = THREE.LinearFilter; cube.needsUpdate = true; mirrors[which] = cube;
      };
      image.onerror = () => { mirrors[which] = null; }; image.src = `assets/city/bake/mirror-${which ? 'night' : 'day'}.webp?v=1`;
    };
    // Making that file (test hook only): photograph the city all round from the plaza, without whoever is walking or driving past.
    mirrorShot = (edge = 256) => {
      const rt = new THREE.WebGLCubeRenderTarget(edge, {type: THREE.FloatType}), cam = new THREE.CubeCamera(1, 1200, rt), gone = [pyon, ...cast.map(m => m.group), ...traffic.map(t => t.car), shadows].filter(o => o && o.visible);
      cam.position.set(0, 10, 0); gone.forEach(o => { o.visible = false; }); cam.update(renderer, scene); gone.forEach(o => { o.visible = true; });
      const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), px = new Float32Array(edge * edge * 4); canvas.width = edge * 6; canvas.height = edge;
      const curve = v => { v = Math.min(1, Math.max(0, v * .5)); return 255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055); };
      for (let face = 0; face < 6; face++) {
        renderer.readRenderTargetPixels(rt, 0, 0, edge, edge, px, face);
        const data = g.createImageData(edge, edge); for (let i = 0; i < edge * edge * 4; i += 4) { data.data[i] = curve(px[i]); data.data[i + 1] = curve(px[i + 1]); data.data[i + 2] = curve(px[i + 2]); data.data[i + 3] = 255; }
        g.putImageData(data, face * edge, 0);
      }
      rt.dispose(); return canvas.toDataURL('image/webp', .86);
    };
    let tick = 0;
    const glass = [], glows = [], catchers = [];
    const glowBounds = new THREE.Box3();
    sunTestTick = () => {           // the models arrive one by one, so new ones are picked up as they come
      uSunMap.value = sun.shadow.map ? sun.shadow.map.texture : null;
      uSunDark.value = uSunMap.value ? state.dark / 100 * (1 - night) : 0;      // no sun at night, so its shade and shadows fade out with the daylight
      uGlowK.value = lerp(.5, 1.5, night);
      const which = night > .5 ? 1 : 0; loadMirror(which);
      const cube = mirrors[which] && mirrors[which].isTexture ? mirrors[which] : mirrors[1 - which] && mirrors[1 - which].isTexture ? mirrors[1 - which] : null;
      uCityCube.value = cube; uCityMirror.value = cube ? 1 : 0;
      panel.style.display = !open || mode === 'loading' || mode === 'gate' || mode === 'intro' ? 'none' : '';
      if (SUN_TEST && open) renderer.shadowMap.needsUpdate = true;
      for (const m of glass) m.emissiveIntensity = lerp(.1, .82, night);      // by day the windows are mirrors; at night they light up as before
      // Each screen round the plaza throws its light on what stands near it.
      if (!glows.length && N.Scr023 && N.Anime_Screen) {
        for (const name of ['Anime_Screen', ...Array.from({length: 12}, (_, i) => 'Scr0' + (23 + i))]) { const node = N[name]; if (!node) continue;
          const at = V(0, 0, 0), big = name === 'Anime_Screen';
          node.getWorldPosition(at).add(V(0, 0, big ? 4 : 2.5).applyQuaternion(node.getWorldQuaternion(new THREE.Quaternion())));
          glowBounds.expandByPoint(at);
          glows.push({at, color: new THREE.Color().setHSL((.62 + .3 * Math.sin(glows.length * 1.7) + 1) % 1, .75, .6).multiplyScalar(big ? 1.6 : 1)}); }
        glowBounds.expandByScalar(30);
      }
      if (tick++ % 40 || !glows.length) return;
      if (!catchers.length && N.plazaArt) catchers.push(catcher(17.2, .3), catcher(2.62, .715));
      const movers = [pyon, N.UFO, ...cast.map(m => m.group), ...traffic.map(t => t.car)];
      const moves = o => { for (; o; o = o.parent) if (movers.includes(o)) return true; return false; };
      const bake = o => {             // how much screen light reaches each corner of this thing, worked out once and kept on the model
        if (o.geometry.attributes.glow) o.geometry = o.geometry.clone();
        const pos = o.geometry.attributes.position, nor = o.geometry.attributes.normal; if (!pos || !nor) return;
        o.updateWorldMatrix(true, false);
        const light = new Float32Array(pos.count * 3), turn = new THREE.Matrix3().getNormalMatrix(o.matrixWorld), p = V(0, 0, 0), n = V(0, 0, 0), d = V(0, 0, 0);
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          if (!glowBounds.containsPoint(p)) continue; // every screen is over 30 units away
          n.fromBufferAttribute(nor, i).applyMatrix3(turn).normalize();
          for (const g of glows) {
            const far = d.copy(g.at).sub(p).lengthSq(), near = Math.max(0, 1 - far / 900); if (!near || !far) continue;
            const k = near * near * Math.max(n.dot(d) / Math.sqrt(far) * .6 + .4, 0);
            light[i * 3] += g.color.r * k; light[i * 3 + 1] += g.color.g * k; light[i * 3 + 2] += g.color.b * k;
          }
        }
        o.geometry.setAttribute('glow', new THREE.BufferAttribute(light, 3));
      };
      scene.traverse(o => {
        if (!o.isMesh || o.userData.sunSeen) return; o.userData.sunSeen = true;
        const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || !m.isMeshStandardMaterial) return;
        const still = !o.isSkinnedMesh && !moves(o);
        o.castShadow = still && (!m.transparent || m.alphaTest > 0); if (o.castShadow) renderer.shadowMap.needsUpdate = true;
        if (still && !o.isInstancedMesh) bake(o);
        for (const one of Array.isArray(o.material) ? o.material : [o.material]) {
          if (/M_(W_|GLASS$)/.test(one.name || '') && !one.userData.sunGlass) { one.userData.sunGlass = true; one.metalness = 1; one.roughness = .04; one.envMapIntensity = 1.1; one.color.set(0xe6efff); if (/M_W_/.test(one.name)) glass.push(one); }
          tint(one, still);
        }
      });
    };
  }
  let ufoAngle = 2.4, ufoRise = 1, airshipStart = null;
  const UFO_R = 66, UFO_Y = 34, UFO_TURN = .16;      // the UFO's circle: radius, height, radians a second

  const christmasFrom = Date.parse('2026-12-24T00:00:00+09:00');
  const christmasUntil = Date.parse('2026-12-31T00:00:00+09:00');
  let holidayFilm = Date.now() >= christmasFrom && Date.now() < christmasUntil;
  let animePoster, animeScreen;
  function loadAnimePoster(face) {
    const holiday = holidayFilm;
    const poster = holiday ? 'christmas-2026.jpg' : 'uchu-ramen-poster.jpg';
    new THREE.TextureLoader().load('assets/anime/' + poster, texture => {
      if (holiday !== holidayFilm) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      const want = 13.6 / 7.6, have = texture.image.width / texture.image.height;
      if (have > want) { texture.repeat.x = want / have; texture.offset.x = (1 - texture.repeat.x) / 2; }
      else { texture.repeat.y = have / want; texture.offset.y = (1 - texture.repeat.y) / 2; }
      face.material.map = texture; face.material.color.set(0xffffff); face.material.needsUpdate = true;
      animePoster?.dispose();
      animePoster = texture; updateAnimePicture();
    });
  }
  function setHolidayFilm(active) {
    if (active === holidayFilm) return;
    holidayFilm = active;
    if (N.screenFace) loadAnimePoster(N.screenFace);
    if (!animeScreen) return;
    const entry = animeScreen.userData.entry;
    entry.src = active ? 'city/v/christmas-2026' : 'city/v/ramen';
    entry.url = 'assets/' + entry.src + '.mp4';
    entry.el.removeAttribute('src');
    entry.el.load();
    if (entry.active) playScreen(entry);
  }
  function updateAnimePicture() {
    if (!animeScreen) return;
    const {el, texture} = animeScreen.userData.entry;
    animeScreen.material.map = el.readyState >= 2 ? texture : animePoster || texture;
  }
  function build(gltf) {
    const root = gltf.scene; scene.add(root);
    root.traverse(node => {
      if (node.name) N[node.name] = node;
      if (node.isMesh) { (Array.isArray(node.material) ? node.material : [node.material]).forEach(tune); node.frustumCulled = node.name.indexOf('City_') !== 0; }
    });
    for (const [id, place] of Object.entries(PLACES)) { place.id = id; place.node = N[place.anchor]; }

    if (N.City_Mist) N.City_Mist.traverse(o => { o.renderOrder = 3; });   // the haze between the main level and the town below

    // The halo shares Sky_Stars with the small stars. Move only its arc
    // beyond the SNS airship's entire circular route, including the screens.
    N.Sky_Stars?.traverse(node => {
      if (node.isMesh && node.material.name === 'M_HALO') node.position.z -= 115;
    });

    // Moon Vision: a real picture on the big screen, behind shutters that open when you arrive.
    const screen = N.Anime_Screen;
    if (screen) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 7.6), new THREE.MeshBasicMaterial({color: 0xbfe6ff}));
      face.position.z = .13; screen.add(face); N.screenFace = face;
      loadAnimePoster(face);
    }
    ['Anime_ShutterL', 'Anime_ShutterR'].forEach(name => { if (N[name]) shutterBase[name] = N[name].position.clone(); });

    // UFO: the beam rides with it.
    if (N.UFO) {
      ufoBase.copy(N.UFO.position);
      if (N.UFO_BeamMesh) {
        N.UFO_BeamMesh.traverse(o => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({color: 0xa6ffee, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false}); });
        N.UFO.attach(N.UFO_BeamMesh);
      }
    }

    // Pick targets.
    const proxy = (kind, id, geometry, position, quaternion) => {
      const m = new THREE.Mesh(geometry); m.position.copy(position); if (quaternion) m.quaternion.copy(quaternion);
      m.updateMatrixWorld(); m.userData = {kind, id}; proxies.push(m); return m;
    };
    const P = PLACES, up = (place, y) => place.node.position.clone().add(V(0, y, 0));
    proxy('place', 'anime', new THREE.BoxGeometry(20, 29, 11), up(P.anime, 14.5), P.anime.node.quaternion);
    N.ufoProxy = proxy('place', 'game', new THREE.SphereGeometry(9.5, 12, 8), P.game.node.position);
    proxy('place', 'music', new THREE.SphereGeometry(11, 12, 8), up(P.music, 3.5));
    proxy('place', 'friends', new THREE.SphereGeometry(7.2, 12, 8), up(P.friends, 6.5));
    proxy('place', 'lab', new THREE.BoxGeometry(13, 14, 10), up(P.lab, 6.5), P.lab.node.quaternion);
    proxy('place', 'roadmap', new THREE.BoxGeometry(17, 72, 17), up(P.roadmap, 36));
    proxy('pyon', 'pyon', new THREE.SphereGeometry(1.7, 10, 8), V(0, 1.9, 0));
    if (N.Statue) proxy('statue', 'statue', new THREE.SphereGeometry(2.6, 10, 8), N.Statue.position.clone().add(V(0, 2.8, 0)));

    // Floating labels above each landmark.
    for (const place of Object.values(PLACES)) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'city-label'; button.textContent = tr(place.label); button.dataset.ja = place.label;
      button.addEventListener('click', () => go(place.id));
      button.addEventListener('pointerenter', () => hot(place.id, false));
      button.addEventListener('pointerleave', () => hot(null));
      labelsEl.append(button); place.el = button;
    }

    // Soft twinkles drifting over the plaza.
    const n = 260, positions = new Float32Array(n * 3), colors = new Float32Array(n * 3), palette = [0xffffff, 0xff9bd0, 0x8ffbe6, 0xffe680, 0xb9a3ff].map(c => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 70;
      positions.set([Math.cos(a) * r, 2 + Math.random() * 38, Math.sin(a) * r], i * 3);
      const c = palette[i % palette.length]; colors.set([c.r, c.g, c.b], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3)); geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    sparkle = new THREE.Points(geometry, new THREE.PointsMaterial({size: .55, map: dot, vertexColors: true, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false}));
    sparkle.renderOrder = -1; scene.add(sparkle);
    setShutters(boost.shutter);
    skinCity();
    // The lower level lies in mist: layers of haze thicken with depth, so nothing below is cut off sharply,
    // and only the lights of the town underneath shine up through it.
    N.mistLayers = (phone ? [-4, -22] : [-4, -9, -15, -22, -30, -40, -52]).map((y, i) => { const m = new THREE.Mesh(new THREE.CircleGeometry(460, 48), new THREE.MeshBasicMaterial({color: 0xece4ff, transparent: true, opacity: phone ? .64 : .2 + i * .02, depthWrite: false, fog: false}));
      m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 3; scene.add(m); return m; });
    const glowing = new Map();
    for (const part of [N.City_Lower]) if (part) part.traverse(o => {
      if (!o.isMesh || !/M_(N_|W_)/.test(o.material.name || '')) return;
      if (!glowing.has(o.material)) { const c = o.material.clone(); c.onBeforeCompile = o.material.onBeforeCompile; c.customProgramCacheKey = o.material.customProgramCacheKey; c.transparent = true; c.depthWrite = false; c.fog = false; glowing.set(o.material, c); }
      o.material = glowing.get(o.material); o.renderOrder = 6;
    });
    // The plaza floor and Pyonpy's stage get their own round pictures.
    const disc = (file, radius, y) => { const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), new THREE.MeshBasicMaterial({map: textures.load(file, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; }), alphaTest: .5, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}));   // solid, so clouds in front of it hide it
      m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 1; scene.add(m); return m; };
    N.plazaArt = disc('assets/city/plaza-floor.webp', 17.2, .285); N.stageArt = disc('assets/city/stage-emblem.webp', 2.62, .7);
    {   // At night only the parts marked white in the plaza's light map shine (rings, moons, rabbits, the rim's dots); the rest of the floor goes dim.
      const glowMap = textures.load('assets/city/plaza-glow.jpg');
      N.plazaArt.material.onBeforeCompile = shader => {
        shader.uniforms.uNight = uNight; shader.uniforms.uGlowMap = {value: glowMap}; shader.uniforms.uMirror = mirror.tex; shader.uniforms.uMirrorK = mirror.k; shader.uniforms.uMirrorMatrix = mirror.matrix;
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMirrorMatrix; varying vec4 vMirror;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMirror = uMirrorMatrix * vec4(position, 1.0);');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; uniform sampler2D uGlowMap; uniform sampler2D uMirror; uniform float uMirrorK; varying vec4 vMirror;')
          .replace('#include <map_fragment>', '#include <map_fragment>\nfloat lit = smoothstep(0.25, 0.75, texture2D(uGlowMap, vMapUv).r);\ndiffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.34, diffuseColor.rgb * 1.35 + 0.14, lit), uNight);\nif (uMirrorK > 0.001) { vec3 seen = texture2DProj(uMirror, vMirror).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.82 + seen * 0.9, uMirrorK); }');
      };
      N.plazaArt.material.customProgramCacheKey = () => 'plaza-night-mirror';
    }
    // Far skyline: a painted band right round the horizon, day and night versions.
    const band = file => { const map = textures.load(file, t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; }, undefined, () => { map.userData.failed = true; }); map.repeat.set(3, 1);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(310, 310, 216, 96, 1, true), new THREE.MeshBasicMaterial({map, transparent: true, side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: true}));
      m.position.y = -70 + 108; m.renderOrder = -5; scene.add(m); return m; };
    prepareSkyline = value => {
      if (value) N.skylineNight ??= band('assets/city/skyline-night.webp');
      else N.skylineDay ??= band('assets/city/skyline-day.webp');
      lastNight = undefined;
    };
    prepareSkyline(nightT);

    // Holographic neon icons: one turning above each landmark, the rest circling the inner ring bridge.
    const atlas = textures.load('assets/city/neon-icons.jpg', texture => { texture.colorSpace = THREE.SRGBColorSpace; });
    const icon = (index, size) => {
      const map = atlas.clone(); map.repeat.set(.25, .25); map.offset.set((index % 4) * .25, .75 - Math.floor(index / 4) * .25);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false}));
      scene.add(mesh); holos.push(mesh); return mesh;
    };
    for (const [id, index, height] of [['anime', 12, 33], ['music', 6, 19], ['friends', 2, 23], ['lab', 10, 17], ['roadmap', 0, 12]]) {
      const m = icon(index, 5); m.position.copy(PLACES[id].node.position); m.position.y += height; m.userData.spin = .9;
    }
    [1, 3, 4, 5, 7, 8, 9, 11, 13, 14, 15, 1, 3, 9].forEach((index, i) => {
      const a = (i / 14) * Math.PI * 2 + .3, m = icon(index, 4.2);
      m.userData.ring = {a, r: 46, y: 11 + (i % 3) * 3};
    });
    // Painted clouds drifting between the towers.
    for (let kind = 0; kind < 5; kind++) {
      textures.load(`assets/city/cloud-${kind + 1}.webp`, map => {
        map.colorSpace = THREE.SRGBColorSpace;
        for (let i = kind; i < 12; i += 5) {
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map, transparent: true, depthWrite: false, fog: true}));
          const a = (i / 12) * Math.PI * 2 + i, r = 90 + (i * 53) % 110, w = 62 + (i * 7) % 20;
          sprite.userData = {a, r, y: 26 + (i * 17) % 60}; sprite.scale.set(w, w * map.image.height / map.image.width, 1);
          scene.add(sprite); paintedClouds.push(sprite);
        }
      });
    }
  }

  function setShutters(closed) {
    const k = 1 + 3.62 * closed;
    for (const [name, sign] of [['Anime_ShutterL', 1], ['Anime_ShutterR', -1]]) {
      const node = N[name]; if (!node) continue;
      node.scale.x = k;
      node.position.copy(shutterBase[name]).addScaledVector(tmp.set(1, 0, 0).applyQuaternion(node.quaternion), sign * (k - 1) * .75);
    }
    if (N.screenFace) N.screenFace.material.color.setScalar(boost.screen);
  }

  /* ── bursts of sparkles ── */
  const bursts = [];
  function burst(position, colors, count = 70, speed = 9, size = .9) {
    const positions = new Float32Array(count * 3), cols = new Float32Array(count * 3), velocity = [];
    for (let i = 0; i < count; i++) {
      positions.set([position.x, position.y, position.z], i * 3);
      const c = new THREE.Color(colors[i % colors.length]); cols.set([c.r, c.g, c.b], i * 3);
      const v = V(Math.random() - .5, Math.random() - .2, Math.random() - .5).normalize().multiplyScalar(speed * (.35 + Math.random() * .65)); velocity.push(v);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3)); geometry.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({size, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false}));
    points.frustumCulled = false; scene.add(points); bursts.push({points, velocity, life: 0, max: 1.5});
  }
  function updateBursts(dt) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i], p = b.points.geometry.attributes.position; b.life += dt;
      for (let k = 0; k < b.velocity.length; k++) { const v = b.velocity[k]; v.y -= 6 * dt; v.multiplyScalar(1 - 1.2 * dt); p.setXYZ(k, p.getX(k) + v.x * dt, p.getY(k) + v.y * dt, p.getZ(k) + v.z * dt); }
      p.needsUpdate = true; b.points.material.opacity = 1 - b.life / b.max;
      if (b.life >= b.max) { scene.remove(b.points); b.points.geometry.dispose(); b.points.material.dispose(); bursts.splice(i, 1); }
    }
  }
  const PASTEL = [0xffffff, 0xff9bd0, 0x8ffbe6, 0xffe680, 0xb9a3ff];

  /* ── what happens at each place once the camera arrives ── */
  const SHOW = {
    async anime(place) {
      sound.fx.arrive();
      const centre = at(place, 0, 15), near = at(place, 12.5, 15);
      await Promise.all([
        run(1.5, k => { boost.shutter = lerp(.86, 0, k); boost.screen = lerp(.72, 1.25, k); setShutters(boost.shutter); }, easeOut),
        fly(near, centre, 1.7, 0)
      ]);
    },
    async game(place) {
      sound.fx.arrive(); sound.fx.whoosh(1.6);
      const ufo = N.UFO.position;
      burst(ufo.clone().add(V(0, -2, 0)), PASTEL, 90, 11, 1.1);
      await Promise.all([
        run(1.2, k => { boost.beam = k * .6; boost.ufo = 1 + k * 7; }, easeOut),
        fly(ufo.clone().add(V(.6, -8.5, 2.4)), ufo.clone(), 1.2, 0)
      ]);
      wipeEl.classList.add('is-on');           // the beam swallows the view as we are pulled inside
      await fly(ufo.clone().add(V(.1, -2.4, .3)), ufo.clone().add(V(0, 2, 0)), .72, 0, k => k * k);
      return true;
    },
    async music(place) {
      sound.fx.arrive();
      burst(at(place, 0, 12), [0xff9bd0, 0xffffff, 0x8ffbe6], 80, 10, 1.1);
      await Promise.all([
        run(1.5, k => { boost.eq = 1 + k * 5; boost.note = 1 + k * 4; }, easeOut),
        fly(at(place, 13.5, 3.4), at(place, 0, 5.4), 1.6, 0)
      ]);
    },
    async friends(place) {
      sound.fx.arrive(); sound.fx.pop();
      burst(at(place, 5, 7), [0xff9bd0, 0x8fd4ff, 0xffffff], 60, 7, .9);
      await Promise.all([
        run(1.5, k => { boost.ear = Math.sin(k * Math.PI); }, k => k),
        fly(at(place, 11.5, 5.6), at(place, 0, 6.8), 1.6, 0)
      ]);
    },
    async lab(place) {
      sound.fx.arrive();
      burst(at(place, 2, 11), [0xffe680, 0x8ffbe6, 0xffffff], 70, 8, .9);
      await Promise.all([
        run(1.5, k => { boost.gear = 1 + k * 9; boost.bubbles = k; }, easeOut),
        fly(at(place, 12.5, 3.6), at(place, 0, 4.8), 1.6, 0)
      ]);
    },
    async roadmap(place) {
      sound.fx.arrive(); sound.fx.whoosh(1.8);
      await Promise.all([
        run(1.9, k => { boost.ring = 1 + k * 9; boost.crescent = 1 + k * 8; }, easeOut),
        fly(at(place, 24, 47), at(place, 0, 56), 1.9, 0)
      ]);
      burst(at(place, 0, 66), PASTEL, 90, 12, 1.3);
      await wait(.2);
    }
  };

  function vantage(place) {
    const [turn, dist, eye, lookY] = place.ask;
    // the UFO is looked at from the tower's side, so the big airship can never drift in between
    const dir = (place.id === 'game' ? N.UFO.position.clone().setY(0).normalize().negate() : front(place)).applyAxisAngle(V(0, 1, 0), turn);
    const base = place.id === 'game' ? N.UFO.position : place.node.position;
    return {pos: base.clone().addScaledVector(dir, dist).add(V(0, eye, 0)), look: base.clone().add(V(0, lookY, 0))};
  }

  // Choosing a place flies the camera there and stops. You then decide: go in, or back to the city.
  const enterEl = $('#city-enter'); let asking = null;
  async function go(id) {
    const place = PLACES[id], link = links.find(a => a.dataset.place === id);
    if (!place || !link || mode !== 'orbit') return;
    mode = 'fly'; shiftT = -1;
    body.classList.add('is-travelling'); link.classList.add('is-going');
    hintEl.classList.remove('is-on'); bubbleEl.hidden = true;
    sound.fx.select();
    const target = vantage(place);
    if (!motionOff()) { sound.fx.whoosh(1.7); await fly(target.pos, target.look, 1.9, 5); }
    else { camPos.copy(target.pos); camLook.copy(target.look); }
    asking = {id, place, link};
    askText(tr(link.querySelector('.where').textContent), tr(place.label));
    body.classList.remove('is-travelling'); body.classList.add('is-asking'); enterEl.hidden = false; mode = 'ask';
    $('#enter-yes').focus({preventScroll: true});
  }
  const askText = (where, name, question = 'ここに入りますか？', yes = '入る') => { $('#enter-where').textContent = where; $('#enter-name').textContent = name; document.querySelector('.city-enter-ask').textContent = tr(question); $('#enter-yes').textContent = tr(yes); };
  const noLink = document.createElement('a');
  async function openLink(id) {         // fly up to it, then ask: open the other site, or back to the city
    const item = LINKS[id]; if (!item || mode !== 'orbit') return;
    mode = 'fly'; shiftT = -1; body.classList.add('is-travelling'); hintEl.classList.remove('is-on'); bubbleEl.hidden = true; sound.fx.select();
    // On a phone the card fills the lower half: come in closer and aim a little high, so the display runs right down to the card.
    const small = innerWidth < 760, look = item.centre.clone().add(V(0, small ? 1.1 : 0, 0));
    const pos = item.centre.clone().addScaledVector(item.out, small ? 12.6 : 15).add(V(0, small ? -.5 : -1.5, 0));
    if (!motionOff()) { sound.fx.whoosh(1.7); await fly(pos, look, 1.9, 5); } else { camPos.copy(pos); camLook.copy(look); }
    asking = {id: 'link', link: noLink, url: item.url};
    askText(tr(item.where), tr(item.name), item.question, item.yes);
    body.classList.remove('is-travelling'); body.classList.add('is-asking'); enterEl.hidden = false; mode = 'ask';
    $('#enter-yes').focus({preventScroll: true});
  }
  async function enterPlace() {
    if (mode !== 'ask' || !asking) return;
    if (asking.url) { window.open(asking.url, '_blank', 'noopener'); backToCity(); return; }   // the other site opens in a new tab; the city stays
    const {id, place, link} = asking; enterEl.hidden = true; shiftT = 0; body.classList.add('is-travelling'); mode = 'fly'; sound.fx.select();
    if (id === 'sns') { await enterSns(); return; }
    if (!motionOff() && await SHOW[id](place)) { location.href = link.href; return; }
    wipeEl.classList.add('is-on'); await wait(.72); location.href = link.href;
  }
  async function backToCity() {
    if (mode !== 'ask' || !asking) return;
    const {link, ship} = asking; asking = null; enterEl.hidden = true; link.classList.remove('is-going'); mode = 'fly'; shiftT = 0; if (ship) ship.halt = false;
    orbitPose(tmp, tmp2);
    if (!motionOff()) await fly(tmp.clone(), tmp2.clone(), 1.5, 4);
    body.classList.remove('is-asking', 'is-travelling'); mode = 'orbit';
  }
  $('#enter-yes').addEventListener('click', enterPlace); $('#enter-no').addEventListener('click', backToCity);
  addEventListener('keydown', event => { if (event.key === 'Escape' && !guide?.framing) backToCity(); });

  let hotGame = false, hotSns = false;
  function hot(id, turn = true) {
    hotGame = id === 'game' && turn;
    links.forEach(a => a.classList.toggle('is-hot', a.dataset.place === id));
    for (const place of Object.values(PLACES)) if (place.el) place.el.classList.toggle('is-hot', place.id === id);
    if (!id || !turn || mode !== 'orbit' || !PLACES[id].node) return;
    // Swing round so the place sits behind the plaza stage.
    const p = id === 'game' ? N.UFO.position : PLACES[id].node.position;
    let target = Math.atan2(p.x, p.z) + Math.PI;
    while (target - view.azT > Math.PI) target -= Math.PI * 2;
    while (target - view.azT < -Math.PI) target += Math.PI * 2;
    view.azT = target; view.idle = 0;
    if (id === 'game' || id === 'roadmap') view.tiltT = id === 'game' ? .2 : .75; else view.tiltT = .12;
  }

  // 07 SNS: look up at the airship and open the row of SNS buttons (the airship itself does the same when clicked).
  let snsLabel = null;
  const snsEl = $('#city-sns'), snsLink = document.querySelector('.city-menu a[data-sns]');
  async function openSns() {
    if (mode !== 'orbit') return;
    mode = 'fly'; shiftT = -1; body.classList.add('is-travelling'); snsLink.classList.add('is-going'); hintEl.classList.remove('is-on'); bubbleEl.hidden = true;
    sound.fx.select();
    const ship = traffic.find(t => t.id === 'airship');
    if (ship && !motionOff()) {
      ship.halt = true; sound.fx.whoosh(2.2);
      const p = ship.car.position.clone().add(V(0, 39, 0)), out = p.clone().setY(0).normalize();
      const tall = innerWidth / innerHeight < .8;            // wide screens go close, so the airship and its screen fill the left half; tall ones stay back to fit it in
      await fly(p.clone().addScaledVector(out, tall ? -118 : -84).add(V(0, tall ? -14 : -10, 0)), p, 2.3, 8);
      burst(p, PASTEL, 90, 14, 1.4); sound.fx.arrive();
    }
    // the same question as every other place: go in, or back to the city
    asking = {id: 'sns', link: snsLink, ship};
    const where = snsLink.querySelector('.where'); askText(where ? tr(where.textContent) : '', 'SNS');
    body.classList.remove('is-travelling'); body.classList.add('is-asking'); enterEl.hidden = false; mode = 'ask';
    $('#enter-yes').focus({preventScroll: true});
  }
  async function enterSns() {
    const {ship} = asking;
    if (ship && !motionOff()) { const p = ship.car.position.clone().add(V(0, 39, 0)), out = p.clone().setY(0).normalize(); await fly(p.clone().addScaledVector(out, -73).add(V(0, -6, 0)), p, 1.1, 0); }
    wipeEl.classList.add('is-on'); await wait(.72); location.href = snsLink.href;
  }
  // Touch has no hover, so on a phone the first tap on a menu item does what pointing does on a computer
  // (the view swings round to that place, the item lights up) and a second tap on the same item goes there.
  let byTouch = false, armed = null, armTimer = 0;
  addEventListener('pointerdown', event => { byTouch = event.pointerType === 'touch' || event.pointerType === 'pen'; }, true);
  const disarm = () => { if (!armed) return; armed.classList.remove('is-armed'); armed = null; clearTimeout(armTimer); hot(null); hotSns = false; snsLink.classList.remove('is-hot'); if (mode === 'orbit') view.tiltT = .12; };
  const arm = link => {                 // true: this tap only pointed at it
    if (!byTouch || armed === link || body.classList.contains('no-3d')) return false;
    disarm(); armed = link; link.classList.add('is-armed'); link.dataset.again = tr('もう一度タップ'); sound.fx.hover();
    if (link === snsLink) { hotSns = true; snsLink.classList.add('is-hot'); } else if (link.dataset.place) hot(link.dataset.place);
    clearTimeout(armTimer); armTimer = setTimeout(disarm, 9000);
    return true;
  };
  canvas.addEventListener('pointerdown', () => { if (byTouch) disarm(); }, true);
  document.querySelectorAll('.city-menu a:not([data-place]):not([data-sns])').forEach(link => link.addEventListener('click', event => { if (arm(link)) event.preventDefault(); }));
  snsLink.addEventListener('pointerenter', () => { if (byTouch) return; hotSns = true; snsLink.classList.add('is-hot'); sound.fx.hover(); });
  snsLink.addEventListener('focus', () => { if (!byTouch) hotSns = true; });
  for (const type of ['pointerleave', 'blur']) snsLink.addEventListener(type, () => { if (byTouch) return; hotSns = false; snsLink.classList.remove('is-hot'); if (mode === 'orbit') view.tiltT = .12; });
  snsLink.addEventListener('click', event => { if (body.classList.contains('no-3d') || event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); if (mode === 'intro') skipIntro(); if (arm(snsLink)) return; disarm(); openSns(); });
  links.forEach(link => {
    link.addEventListener('click', event => {
      if (body.classList.contains('no-3d') || !loaded || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      if (mode === 'intro') skipIntro();
      if (arm(link)) return;
      disarm(); go(link.dataset.place);
    });
    link.addEventListener('pointerenter', () => { if (byTouch) return; hot(link.dataset.place); sound.fx.hover(); });
    link.addEventListener('focus', () => { if (!byTouch) hot(link.dataset.place); });
    link.addEventListener('pointerleave', () => { if (!byTouch) hot(null); });
    link.addEventListener('blur', () => { if (!byTouch) hot(null); });
  });

  /* ── Pyonpy on the plaza stage ── */
  let christmas;
  function scheduleChristmas(model) {
    const from = christmasFrom, until = christmasUntil;
    const dayLength = 86400000;
    let timer, day = 0;
    function refresh() {
      clearTimeout(timer);
      const now = Date.now();
      const today = now >= from && now < until ? Math.floor((now - from) / dayLength) + 1 : 0;
      if (now < until) {
        const next = from + today * dayLength;
        timer = setTimeout(refresh, Math.min(next - now, 2147483647));
      }
      setHolidayFilm(today > 0);
      if (day === today) return;
      day = today;
      if (!day) {
        christmas?.dispose();
        christmas = null;
        if (!newYear) stageLight.position.set(0, 1.1, 0);
        if (meeting === pyonMember) profilePortrait(meeting);
        return;
      }
      if (christmas) { christmas.setDay(day); return; }
      import('./christmas.js?v=20261226-2')
        .then(({decorate}) => decorate({
          scene, model, loader: modelLoader(), phone, camera, cast, traffic, moonDisc,
          get screenFailed() { return !!animeScreen?.userData.entry.el.error; },
          get screen() { return N.bigScreen; }, get night() { return night; },
          get exploring() { return mode === 'orbit' && !guide?.framing && !newYear?.framing; },
          visit: () => meet('pyon'), photo: () => guide?.photo(), motionOff,
          nightView: () => setSky('night',false),
          turn(angle, tilt = 0) {
            const delta = angle - view.az;
            view.azT = view.az + Math.atan2(Math.sin(delta), Math.cos(delta));
            view.tiltT = tilt; view.idle = -6;
            if (motionOff()) { view.az = view.azT; view.tilt = tilt; }
          }
        }))
        .then(event => {
          if (!day) { event.dispose(); return; }
          christmas = event;
          event.setDay(day);
          // Light his face from above the audience, clear of the hat brim.
          stageLight.position.set(1.7, 3.7, 5.8);
          if (meeting === pyonMember) profilePortrait(meeting);
        })
        .catch(error => console.warn('Christmas decorations unavailable', error));
    }
    refresh();
    addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
  }
  const LINES = ['ようこそ、パステルムーンシティへ！ 吾輩が案内するじょ〜。', '行きたい建物をタップしてだ！', 'ぶどうまんじゅう、食べたいんじゃ〜。', 'らんぴょん、どこ行ったんじゃろ？'];
  let lineIndex = 0, bubbleTimer = 0;
  // Rigs move inside their parent group. Use a generous fixed envelope in
  // mesh space so each camera can cull them independently, including reflections.
  function cullRig(model, height) {
    model.updateWorldMatrix(true, true);
    model.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return;
      const envelope = new THREE.Sphere(V(0, height / 2, 0), height * 1.5);
      mesh.boundingSphere = envelope.applyMatrix4(mesh.matrixWorld.clone().invert());
    });
  }
  function loadPyonpy() {
    loadDetail('assets/models/pyonpy.glb?v=20261120-1', gltf => {
      const model = gltf.scene, box = new THREE.Box3().setFromObject(model), size = box.getSize(V(0, 0, 0)), scale = 1.65 / size.y;
      model.scale.setScalar(scale);
      model.position.set(-(box.min.x + size.x / 2) * scale, -box.min.y * scale, -(box.min.z + size.z / 2) * scale);
      model.traverse(node => { if (node.isMesh) { (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => { m.envMapIntensity = .5; }); } });
      cullRig(model, 1.65);
      pyon = new THREE.Group(); pyon.position.set(0, .68, 0); pyon.add(model); scene.add(pyon); pyonShadow = blobShadow(1.3);
      scheduleChristmas(model);
      pyonMixer = new THREE.AnimationMixer(model);
      gltf.animations.forEach(clip => {
        clip.tracks = clip.tracks.filter(track => !/^(root|RootNode)\.position$/.test(track.name));
        pyonActions[clip.name] = pyonMixer.clipAction(clip);
      });
      for (const name of ['hips', 'spine', 'chest', 'head', 'upperarmL', 'forearmL', 'upperarmR', 'forearmR']) PB[name] = model.getObjectByName(name);
      pyonMixer.addEventListener('finished', () => { if (move && move.once) dance(); else if (move) playPyon(pyonActions[move.clip] ? move.clip : 'Idle'); });
      dance();
      burst(V(0, 2, 0), PASTEL, 50, 6, .8);
    }, () => { /* the city works without him */ });
  }
  // The landmark models made from the design sheets (Meshy). Each replaces the hand-built one once it has loaded.
  const MODELS = {
    anime:   {height: 27,  hide: ['Proc_Anime', 'Anime_ShutterL', 'Anime_ShutterR', 'Anime_Screen']},
    music:   {height: 15,  hide: ['Proc_Music', 'Music_Note', 'Music_EqBars']},
    friends: {height: 17,  hide: ['Proc_Friends', 'Friends_EarL', 'Friends_EarR', 'Friends_Face']},
    lab:     {height: 14,  hide: ['Proc_Lab', 'Gear_A', 'Gear_B', 'Lab_Bubbles']},
    roadmap: {height: 72,  hide: ['Proc_Roadmap', 'Tower_Ring1', 'Tower_Ring2', 'Tower_Ring3', 'Tower_Crescent']},
    game:    {height: 10, hide: []}
  };
  const landmarkModels = {};
  function loadLandmarks() {
    // Make the tower and UFO available first for the opening shot.
    const entries = Object.entries(MODELS);
    if (phone) {
      const priority = id => id === 'roadmap' ? 0 : id === 'game' ? 1 : 2;
      entries.sort(([a], [b]) => priority(a) - priority(b));
    }
    for (const [id, spec] of entries) {
      // Keep the original building visible until the detailed one is ready.
      let tries = 0;
      const giveUp = () => {             // a failed download is tried again; only after three failures does the simple stand-in come back
        if (++tries < 3) { setTimeout(fetchModel, 1500 * tries); return; }
        spec.hide.forEach(name => { if (N[name]) N[name].visible = true; }); if (id === 'anime' && N.bigScreen) N.bigScreen.visible = false;
      };
      const fetchModel = () => loadDetail(`assets/city/lm/${id}.glb?v=20261120-1`, gltf => {
        const model = gltf.scene;
        model.traverse(node => { if (node.isMesh) (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => { m.envMapIntensity = .45; m.roughness = .5; m.metalness = 0; nightLights(m); }); });
        model.scale.setScalar(spec.height);
        spec.hide.forEach(name => { if (N[name]) N[name].visible = false; });
        if (id === 'game') {
          N.UFO.traverse(node => { if (node.isMesh && node.parent !== N.UFO_BeamMesh && node !== N.UFO_BeamMesh) node.visible = false; });
          model.position.y = -spec.height * .42; N.UFO.add(model);
        } else {
          const anchor = PLACES[id].node; model.position.copy(anchor.position); model.quaternion.copy(anchor.quaternion); scene.add(model);
        }
        if (id === 'friends') {        // the round display on the bunny building shows Yanavis's expressions, one after another
          // The display is tilted and domed, so the picture is laid on it: the surface is measured at a grid of points
          // and both the black backing and the face follow that shape.
          model.updateMatrixWorld(true);
          const CY = .4325, R = .104, G = phone ? 4 : 8, ray = new THREE.Raycaster(), grid = [];
          const depth = (x, y) => { const from = model.localToWorld(V(x, CY + y, 1)), to = model.localToWorld(V(x, CY + y, 0)); ray.set(from, to.sub(from).normalize()); const hit = ray.intersectObject(model, true)[0]; return hit ? model.worldToLocal(hit.point.clone()).z : null; };
          for (let iy = 0; iy <= G; iy++) for (let ix = 0; ix <= G; ix++) {
            let x = (ix / G * 2 - 1) * R, y = (iy / G * 2 - 1) * R; const r = Math.hypot(x, y); if (r > R) { x *= R / r; y *= R / r; }   // outside the glass: use its edge
            grid.push(depth(x, y));
          }
          const mid = grid[(G / 2) * (G + 1) + G / 2] ?? .26; for (let k = 0; k < grid.length; k++) if (grid[k] === null || Math.abs(grid[k] - mid) > .08) grid[k] = mid;
          const zAt = (x, y) => { const fx = clamp((x / R + 1) / 2, 0, 1) * G, fy = clamp((y / R + 1) / 2, 0, 1) * G, x0 = Math.min(G - 1, Math.floor(fx)), y0 = Math.min(G - 1, Math.floor(fy)), tx = fx - x0, ty = fy - y0, g = (a, b) => grid[b * (G + 1) + a];
            return lerp(lerp(g(x0, y0), g(x0 + 1, y0), tx), lerp(g(x0, y0 + 1), g(x0 + 1, y0 + 1), tx), ty); };
          const laid = (size, lift, material) => { const geo = new THREE.PlaneGeometry(size, size, 16, 16), pos = geo.attributes.position;
            for (let k = 0; k < pos.count; k++) pos.setZ(k, zAt(pos.getX(k), pos.getY(k)) + lift);
            const m = new THREE.Mesh(geo, material); m.position.set(0, CY, 0); model.add(m); return m; };
          const round = document.createElement('canvas'); round.width = round.height = 128; const rc = round.getContext('2d'); rc.fillStyle = '#0b0a1c'; rc.beginPath(); rc.arc(64, 64, 63, 0, Math.PI * 2); rc.fill();
          laid(.232, .003, new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(round), alphaTest: .5, toneMapped: false}));
          const map = textures.load('assets/city/yanavis-faces.webp', t => { t.colorSpace = THREE.SRGBColorSpace; }); map.repeat.set(1 / 6, 1);
          const blue = new THREE.MeshBasicMaterial({map, transparent: true, toneMapped: false});   // eyes and mouth in light blue; unlit, so they glow the same at night
          blue.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat fl = dot(diffuseColor.rgb, vec3(0.3333)); diffuseColor.rgb = vec3(0.45, 0.93, 1.0) * (0.85 + 0.3 * fl); diffuseColor.a *= smoothstep(0.08, 0.42, fl);'); };
          blue.customProgramCacheKey = () => 'blue-face';
          const face = laid(.2, .006, blue);
          bigFace = {map, face, now: 0, until: 0, pop: 0};
        }
        landmarkModels[id] = model; if (id === 'anime' && N.bigScreen) N.bigScreen.visible = true;
      }, giveUp);
      fetchModel();
    }
  }
  // He dances on the stage, facing the main road. A routine of moves runs one after another: some are his own clips
  // (cheer, jump, talk), the others are made here by swinging his arms, chest and hips in time, with spins and side steps.
  const MOVES = [{n: 'wave', d: 4, clip: 'Idle'}, {n: 'point', d: 4, clip: 'Idle'}, {n: 'Cheer', once: true}, {n: 'spin', d: 3, clip: 'Idle'}, {n: 'side', d: 4, clip: 'Idle'},
    {n: 'Jump', once: true}, {n: 'run', d: 4, clip: 'Run'}, {n: 'pump', d: 4, clip: 'Idle'}, {n: 'Talk', once: true}, {n: 'spin', d: 3, clip: 'Idle'}];
  let pyonShadow = null;
  const PB = {}, danceAxis = V(0, 0, 0), danceQ = new THREE.Quaternion(), danceP = new THREE.Quaternion();
  let moveIndex = -1, move = null, moveT = 0, moveD = 0, pyonTurning = false, pyonFacing = 0;
  function dance() {
    for (let tries = 0; tries < MOVES.length; tries++) {
      moveIndex = (moveIndex + 1) % MOVES.length; move = MOVES[moveIndex]; moveT = 0;
      if (move.once) { const action = pyonActions[move.n]; if (!action) continue; playPyon(move.n, true); moveD = action.getClip().duration + 1; return; }
      playPyon(pyonActions[move.clip] ? move.clip : 'Idle'); moveD = move.d; return;
    }
  }
  function bend(name, ax, ay, az, angle) {      // turn one of his bones about an axis given in his own frame (x = his left, y = up, z = his front)
    const bone = PB[name]; if (!bone || !angle) return;
    danceQ.setFromAxisAngle(danceAxis.set(ax, ay, az).normalize().applyQuaternion(pyon.quaternion), angle); bone.parent.getWorldQuaternion(danceP);
    bone.quaternion.premultiply(danceP.clone().invert().multiply(danceQ).multiply(danceP)); bone.userData.mine.copy(bone.quaternion);
  }
  function updateDance(dt) {
    if (!move) return;
    for (const bone of Object.values(PB)) if (bone) clipPose(bone);
    moveT += dt; if (moveT > moveD) { dance(); }
    let spin = 0, slide = 0, hop = Math.abs(Math.sin(time * Math.PI * 2)) * .09, lean = Math.sin(time * Math.PI) * .07, sway = Math.sin(time * Math.PI) * .2;
    if (!move.once) {
      const w = Math.min(1, moveT / .45, (moveD - moveT) / .45), beat = time * 2, s1 = Math.sin(beat * Math.PI), s2 = Math.sin(beat * Math.PI / 2);   // 120 beats a minute
      pyon.updateMatrixWorld(true);
      if (move.n === 'wave') {                 // both arms up, swaying side to side
        bend('chest', 0, 0, 1, s2 * .16 * w); bend('upperarmL', 0, 0, 1, (2.3 + s2 * .4) * w); bend('upperarmR', 0, 0, 1, (-2.3 + s2 * .4) * w); bend('head', 0, 0, 1, -s2 * .14 * w);
      } else if (move.n === 'point') {         // one arm to the sky, then the other, hips twisting
        const k = s2 > 0 ? 1 : -1, e = Math.abs(s2);
        bend('hips', 0, 1, 0, s2 * .3 * w); bend('chest', 0, 1, 0, -s2 * .5 * w);
        bend('upperarmL', 0, 0, 1, (k > 0 ? 2.5 * e : .5 * e) * w); bend('upperarmR', 0, 0, 1, -(k < 0 ? 2.5 * e : .5 * e) * w);
        hop = Math.abs(s1) * .14;
      } else if (move.n === 'spin') {          // arms out, all the way round twice
        const k = clamp(moveT / (moveD - .3), 0, 1); spin = (k * k * (3 - 2 * k)) * Math.PI * 4; sway = 0;
        bend('upperarmL', 0, 0, 1, 1.45 * w); bend('upperarmR', 0, 0, 1, -1.45 * w); hop = Math.abs(s1) * .05;
      } else if (move.n === 'side') {          // hopping from side to side with rolling arms
        slide = s2 * .55 * w; hop = Math.abs(s1) * .26; lean = -s2 * .16; sway = s2 * .3;
        bend('upperarmL', 1, 0, 0, (-.9 + s1 * .5) * w); bend('upperarmR', 1, 0, 0, (-.9 - s1 * .5) * w); bend('forearmL', 1, 0, 0, -1.0 * w); bend('forearmR', 1, 0, 0, -1.0 * w);
      } else if (move.n === 'pump') {          // fists pumping over his head, knees bouncing
        bend('upperarmL', 0, 0, 1, (2.0 + Math.max(0, s1) * .6) * w); bend('upperarmR', 0, 0, 1, -(2.0 + Math.max(0, -s1) * .6) * w);
        bend('chest', 1, 0, 0, Math.abs(s1) * .12 * w); hop = Math.abs(s1) * .2; sway = s2 * .45;
      } else if (move.n === 'run') { hop = Math.abs(s1) * .08; sway = s2 * .55; }   // running on the spot, turning from side to side
    }
    pyon.rotation.y = pyonFacing + spin + sway; pyon.rotation.z = lean;
    const closeUp = newYear?.framing || (christmas && meeting === pyonMember);
    pyon.position.set(slide * (closeUp ? .16 : .82), .68 + hop * .78, 0);
    if (pyonShadow) { pyonShadow.position.set(pyon.position.x, .725, 0); const k = 1 - hop * 1.4; pyonShadow.scale.set(k, 1, k); }   // he is small now, so his hops and steps are smaller too
  }
  /* ── monitors: clips from the site play on every screen; the big Moon Vision screen loops the 3D anime ── */
  const CLIPS = ['11', '03', '16', '05', '23', '01', '12', '09', '20', '14', '22', '07', '18', '25', '02', '27'].map(n => 'city/v/c' + n).concat(['city/v/d01']);   // small silent copies made for these screens; the full clips stay with the workshop pages
  const videos = [];
  function holo(texture, seed) {
    const material = new THREE.MeshBasicMaterial({map: texture, toneMapped: false, transparent: true, opacity: .86, side: THREE.DoubleSide, depthWrite: false});
    material.onBeforeCompile = shader => {
      shader.uniforms.uTime = uTime; shader.uniforms.uSeed = {value: seed};
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uSeed;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nfloat hy = vMapUv.y; float scan = 0.82 + 0.18 * sin(hy * 240.0 - uTime * 9.0);\nfloat band = smoothstep(0.0, 0.06, abs(fract(hy * 1.3 - uTime * 0.22 + uSeed) - 0.5) - 0.44);\nfloat flick = 0.9 + 0.1 * sin(uTime * 31.0 + uSeed * 7.0) - 0.35 * step(0.985, fract(sin(floor(uTime * 7.0) + uSeed) * 43758.5));\nvec2 edge = smoothstep(vec2(0.0), vec2(0.07), vMapUv) * smoothstep(vec2(0.0), vec2(0.07), 1.0 - vMapUv);\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 1.0, 1.12) + vec3(0.05, 0.1, 0.16), 0.5) * scan * flick + band * vec3(0.25, 0.5, 0.55);\ndiffuseColor.a *= (0.55 + 0.45 * edge.x * edge.y) * flick;');
    };
    material.customProgramCacheKey = () => 'holo-screen';
    return material;
  }
  const screenView = new THREE.Frustum(), screenProjection = new THREE.Matrix4();
  let nextScreenCheck = 0;
  function nearView(plane) {
    for (let node = plane; node; node = node.parent) {
      if (!node.visible) return false;
      if (node === scene) {
        plane.updateWorldMatrix(true, false);
        return screenView.intersectsObject(plane);
      }
    }
    return false;
  }
  canvas.addEventListener('webglcontextlost', () => {
    for (const player of [...videos, ...Object.values(snsPlayers)]) {
      player.active = false;
      player.el.pause();
    }
  }, {once:true});
  function playScreen(player) {
    if (!player.el.hasAttribute('src')) player.el.src = player.url;
    player.el.play().catch(() => { /* retry eligible screens on the next gesture */ });
  }
  function updateScreenPlayback() {
    const now = performance.now();
    if (document.hidden || now < nextScreenCheck) return;
    nextScreenCheck = now + (phone ? 400 : 240);
    camera.updateMatrixWorld();
    screenProjection.copy(camera.projectionMatrix);
    screenProjection.elements[0] *= .88; screenProjection.elements[5] *= .88; // warm up clips just outside the frame
    screenView.setFromProjectionMatrix(screenProjection.multiply(camera.matrixWorldInverse));
    let started = false;
    const featured = animeScreen?.userData.entry;
    const players = [...Object.values(snsPlayers), ...videos.filter(player => player !== featured)];
    if (featured) players.unshift(featured);
    for (const player of players) {
      if (phone && mode === 'intro' && player !== snsPlayers.ship && arrivalTime < 3.5) continue;
      if (player.planes.some(nearView)) {
        if (player.active || started) continue;
        player.active = true;
        started = true;
        playScreen(player);
      } else if (player.active) {
        player.active = false;
        player.el.pause();
      }
    }
  }
  document.addEventListener('visibilitychange', () => {
    nextScreenCheck = 0;
    if (document.hidden) for (const player of [...videos, ...Object.values(snsPlayers)]) {
      player.active = false;
      player.el.pause();
    }
  });
  addEventListener('pointerdown', () => {
    if (!document.hidden) for (const player of [...videos, ...Object.values(snsPlayers)]) {
      if (player.active && player.el.paused) playScreen(player);
    }
  }, {passive: true});
  function videoScreen(src, w, h) {
    let entry = videos.find(v => v.src === src);
    if (!entry) {
      const el = document.createElement('video');
      el.muted = true; el.loop = true; el.playsInline = true; el.preload = 'none'; el.crossOrigin = 'anonymous';
      const texture = new THREE.VideoTexture(el); texture.colorSpace = THREE.SRGBColorSpace;
      entry = {src, url: 'assets/' + src + '.mp4', el, texture, planes: []}; videos.push(entry);
      el.addEventListener('loadedmetadata', () => entry.planes.forEach(fit));
    }
    // Hologram look: see-through, scan lines sliding up, a soft tint, bright edges and an occasional flicker.
    const material = holo(entry.texture, videos.length * 1.37 + entry.planes.length * .61);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    plane.userData = {w, h, entry}; entry.planes.push(plane); if (entry.el.videoWidth) fit(plane);
    return plane;
  }
  function fit(plane) {             // crop the clip to the screen's shape (tall clips are trimmed top and bottom)
    const {w, h, entry} = plane.userData, have = entry.el.videoWidth / entry.el.videoHeight, want = w / h, uv = plane.geometry.attributes.uv;
    let u = 1, v = 1; if (have > want) u = want / have; else v = have / want;
    const u0 = (1 - u) / 2, v0 = (1 - v) / 2;
    uv.setXY(0, u0, v0 + v); uv.setXY(1, u0 + u, v0 + v); uv.setXY(2, u0, v0); uv.setXY(3, u0 + u, v0); uv.needsUpdate = true;
  }
  // The airship plays the SNS videos one after the other. Each is tall, so the screen shows a wide slice of it
  // that drifts up and down and pushes in and out, picking a new framing every few seconds.
  const SNS_CLIPS = ['assets/city/v/sns1.mp4', 'assets/city/v/sns2.mp4'];
  // Each player is its own video with its own framing. The airship has one; a monitor in town has another that
  // starts on the other clip, part-way through, so the two never show the same picture.
  const snsPlayers = {};
  const QUIET_SCREENS = ['Scr005', 'Scr006'];
  const LINKS = {};                     // things in the city that open another site when clicked (after asking)
  const RAMUNE_CLIPS = ['assets/city/v/ramune1.mp4', 'assets/city/v/ramune2.mp4'];
  function snsScreen(w, h, key = 'ship', startClip = 0, startAt = 0, clips = SNS_CLIPS, faceAt = .5) {
    let sns = snsPlayers[key];
    if (!sns) {
      const el = document.createElement('video'); el.muted = true; el.playsInline = true; el.preload = 'none';
      const texture = new THREE.VideoTexture(el); texture.colorSpace = THREE.SRGBColorSpace;
      sns = snsPlayers[key] = {el, texture, clips, url: clips[startClip], faceAt, index: startClip, planes: [], zoom: 1, pan: faceAt, zoomT: 1, panT: faceAt, next: 0};
      if (startAt) el.addEventListener('loadedmetadata', () => { try { el.currentTime = Math.min(startAt, el.duration - 1); } catch { /* not seekable yet */ } }, {once: true});
      el.addEventListener('ended', () => {
        sns.index = (sns.index + 1) % clips.length; sns.url = clips[sns.index];
        el.removeAttribute('src');
        if (sns.active && !document.hidden) playScreen(sns);
      });
    }
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), holo(sns.texture, 4.2 + sns.planes.length + Object.keys(snsPlayers).length));
    plane.userData.want = w / h; sns.planes.push(plane); return plane;
  }
  function updateSns(dt) { for (const sns of Object.values(snsPlayers)) updateSnsPlayer(sns, dt); }
  function updateSnsPlayer(sns, dt) {
    if (!sns.active || !sns.el.videoWidth) return;
    if (sns.full) { sns.zoom = sns.zoomT = 1; sns.pan = sns.panT = .5; sns.next = time + 60; }   // shown whole: no cropping or moving
    if (time > sns.next) {
      // Pyonpy's face is about half way up both videos. Shots that show it stay on for a while and drift slowly;
      // shots of anything else (feet, signs, the street) are quick cuts.
      const face = Math.random() < .68; sns.zoom = face ? 1 + Math.random() * 1.2 : 1.3 + Math.random() * 1.1;
      sns.pan = face ? sns.faceAt + (Math.random() - .5) * .08 : clamp(sns.faceAt + (Math.random() < .5 ? -1 : 1) * (.2 + Math.random() * .25), .08, .92);   // faceAt: how far up the picture the face usually is
      sns.zoomT = sns.zoom * (face ? .88 + Math.random() * .3 : 1); sns.panT = sns.pan + (face ? (Math.random() - .5) * .06 : 0);
      sns.next = time + (face ? 5 + Math.random() * 4 : .55 + Math.random() * .6);
    }
    const k = 1 - Math.pow(.75, dt); sns.zoom = lerp(sns.zoom, sns.zoomT, k); sns.pan = lerp(sns.pan, sns.panT, k);
    const have = sns.el.videoWidth / sns.el.videoHeight;
    for (const plane of sns.planes) {
      const want = plane.userData.want; let u = 1 / sns.zoom, v = (have / want) / sns.zoom; if (v > 1) { u /= v; v = 1; }
      const u0 = (1 - u) / 2, v0 = clamp(sns.pan - v / 2, 0, 1 - v), uv = plane.geometry.attributes.uv;
      uv.setXY(0, u0, v0 + v); uv.setXY(1, u0 + u, v0 + v); uv.setXY(2, u0, v0); uv.setXY(3, u0 + u, v0); uv.needsUpdate = true;
    }
  }
  function loadScreens() {
    // Go round the city in order and hand out the clips in turn, so screens that stand side by side never show the same one.
    const screens = Object.entries(N).filter(([name, node]) => /^Scr\d+$/.test(name) && node.userData.w).map(([, node]) => node)
      .sort((a, b) => Math.atan2(a.position.z, a.position.x) - Math.atan2(b.position.z, b.position.x));
    // There are more monitors than clips, so each clip plays on two. Every monitor takes the clip whose other
    // showing is furthest away, so the same footage is never seen side by side (or even in the same view).
    const shown = CLIPS.map(() => []);
    screens.forEach(node => {
      if (QUIET_SCREENS.includes(node.name)) return;   // too many monitors on this side: these two stay blank panels
      if (node.name === 'Scr002') {      // a tall display here, hanging down the face of the building, so more of her fits
        const h = 8.6, w = h * 9 / 16, drop = -(h - node.userData.h) / 2 - 1.1;   // the videos' own shape, so the whole picture shows
        const back = new THREE.Mesh(new THREE.PlaneGeometry(w + .36, h + .36), new THREE.MeshBasicMaterial({color: 0x2b2a55, toneMapped: false})); back.position.set(0, drop, 1.75);
        const rim = new THREE.Mesh(new THREE.PlaneGeometry(w + .6, h + .6), new THREE.MeshBasicMaterial({color: 0x7fe6d8, toneMapped: false})); rim.position.set(0, drop, 1.72);
        const tall = snsScreen(w, h, 'ramune', 0, 0, RAMUNE_CLIPS, .66); snsPlayers.ramune.full = true; tall.position.set(0, drop, 1.8);   // out in front of the building's rounded face
        node.add(rim, back, tall);
        node.updateWorldMatrix(true, false);
        const hit = new THREE.Mesh(new THREE.BoxGeometry(w + 1, h + 1, 1.2)); hit.position.copy(node.localToWorld(V(0, drop, 1.8))); node.getWorldQuaternion(hit.quaternion); hit.updateMatrixWorld();
        hit.userData = {kind: 'link', id: 'ramune'}; proxies.push(hit);
        LINKS.ramune = {centre: hit.position.clone(), out: V(0, 0, 1).applyQuaternion(hit.quaternion).setY(0).normalize(), top: h / 2 + 1,
          where: 'DJ RAMUNE', name: 'DJらむねのTikTok', question: 'らむねのTikTokを見ますか？', yes: '見る', label: 'DJらむね TikTok', url: 'https://www.tiktok.com/@ramuneshuwarunaria'};
        return;
      }   // DJ Ramune's own videos, framed on her face
      if (node.name === 'Scr001') { node.add(snsScreen(node.userData.w, node.userData.h, 'town', 1, 6)); return; }   // the wide monitor by the workshop plays the dance videos, out of step with the airship
      const here = node.getWorldPosition(V(0, 0, 0)); let pick = 0, best = -1;
      CLIPS.forEach((clip, k) => { const apart = p => { let d = Math.abs(Math.atan2(p.z, p.x) - Math.atan2(here.z, here.x)); if (d > Math.PI) d = Math.PI * 2 - d; return d * 60 + p.distanceTo(here) * .15; };   // mostly: how far round the city
        const near = shown[k].length ? Math.min(...shown[k].map(apart)) : 1e4; const score = near - shown[k].length * 25; if (score > best) { best = score; pick = k; } });
      shown[pick].push(here); node.userData.clip = pick;
      node.add(videoScreen(CLIPS[pick], node.userData.w, node.userData.h));
    });
    window.__clipGap = Math.min(...shown.flatMap(list => list.flatMap((p, i) => list.slice(i + 1).map(q => p.distanceTo(q)))));
    const anchor = PLACES.anime.node, big = videoScreen(holidayFilm ? 'city/v/christmas-2026' : 'city/v/ramen', 11.9, 6.7);
    animeScreen = big;
    const featured = big.userData.entry;
    featured.el.addEventListener('loadeddata', updateAnimePicture);
    updateAnimePicture();
    // Keep the poster until the screen approaches the camera's view.
    const holder = new THREE.Group(); holder.position.copy(anchor.position); holder.quaternion.copy(anchor.quaternion);
    big.position.set(0, 10.5, 5.8); holder.add(big); scene.add(holder); N.bigScreen = holder; holder.visible = !!landmarkModels.anime;   // shown once its building is there
  }

  /* ── the cast: characters who walk about the city. Click one to meet them. ── */
  const segment = (x0, z0, x1, z1, y) => { const L = Math.hypot(x1 - x0, z1 - z0); return {length: L * 2, at: (d, out) => { d = ((d % (L * 2)) + L * 2) % (L * 2); const k = (d < L ? d : L * 2 - d) / L; out.set(lerp(x0, x1, k), y, lerp(z0, z1, k)); }}; };
  const CAST = {
    ranpyon: {height: 2.3, yaw: 0, route: circle(4.4, .3), speed: .9, ride: 'scooter', seat: [0, .62, -.12], kicker: 'RANPYON', role: 'ツッコミ担当', name: 'らんぴょん',
              text: '地球人とムーニアン（月人）のハーフ。自分の「好き」を形にする、クリエイターなツッコミ担当。スターシードとして、愛と気づきを広めに地球へやって来ました。'},
    luva:    {height: 3.1, yaw: 0, route: segment(-1.3, -19.5, -1.3, -33, .22), speed: .7, view: [.25, 1], kicker: 'ZA-LUVA SELES', role: '二人の上司', name: 'ザ・ルーヴァ・セレス',
              text: '三日月大使館（クレッセントエンバシー）の偉い人。らんぴょんとぴょんぴーの上司です。胸には三日月、手にはマイク。二人の地球での活動を、おだやかな笑顔で見守っています。'},
    kaguya:  {height: 11.5, yaw: 0, route: circle(1, 0), speed: .5, holo: [0, 3.3, 74], glide: true, view: [.18, -1], kicker: 'PRINCESS KAGUYA', role: '月の宮の皇族', name: 'かぐや様',
              text: '月の宮に住む、皇族のお姫さま。三日月の髪飾りに、竹と月の模様の衣をまとい、手には扇。そして、ぴょんぴーの好きな人です。'},
    // DJ Ramune and PT ride in the plaza roadster, side by side.
    ramune:  {height: 2.0, yaw: 0, route: circle(4.4, .3), speed: .9, ride: 'roadster', seat: [-.5, .42, -.2], kicker: 'DJ RAMUNE', role: 'らんぴょんの妹', name: 'DJらむね',
              text: 'らんぴょんの妹。月でDJをしています。'},
    pt:      {height: 1.1, yaw: 0, route: circle(4.4, .3), speed: .9, ride: 'roadster', seat: [.5, .62, -.2], kicker: 'PTPUTY / PT', role: 'らむねの相方', name: 'ピーティープティ',
              text: 'ニックネームは「PT」。DJらむねの相方で、親友。好きなのは、ぴょんぴー。身長はおよそ45cm。'},
    // Grouper grooves on the spot in front of the Music Dome.
    grouper: {height: 3.0, yaw: 0, route: circle(.5, .22, 15.9, 16.6), speed: .35, dance: true, view: [-.79, -.61], side: 'right', kicker: 'GROUPER', role: '音楽の星のエイリアン', name: 'グルーパー',
              text: '音楽の星「グルーヴィア星」から来た、機械の体のエイリアン。「地球の音楽はクソすぎる！」と地球を破壊しに来たけれど、ぴょんぴーとのラップバトルでそのバイブスに感化され、まさかの友達に。地球滅亡は、ギリギリで回避されました。'},
    // Yanavis rolls on wheels: a smooth glide round the outer ring of the plaza, with a little bump now and then.
    robot:   {height: 1.9, yaw: 0, route: circle(16, .3), speed: -1.7, glide: true, view: 'out', kicker: 'Y.A.N.A.V.I.S', role: '人工知能', name: 'ヤナビス',
              text: '翻訳酸素カプセルから聞こえる声の主。ぴょんぴーのムーニアン語を、日本語に同時翻訳してくれる人工知能です。'}
  };
  // Zompy only comes out at night.
  const ZOMPY = {height: 1.75, yaw: 0, speed: .5, file: 'zombie', fit: true, night: true, zombie: true, photo: 'zombie', sheet: 'zombie-bunny',
    kicker: 'ZOMPY', role: '夜の住人', name: 'ゾンピー', text: 'ミントグリーンの毛並みに、つぎはぎと舌ぺろ。夜になると、どこからともなく街に現れて、ふらふら歩き回ります。ちょっとこわいけど、どこかにくめないやつ。'};
  const ring = (r, wobble, turns, phase) => tour(Array.from({length: 12}, (_, i) => { const a = i / 12 * Math.PI * 2 * turns + phase, rr = r + Math.sin(i * 2.1 + phase) * wobble; return [Math.cos(a) * rr, .3, Math.sin(a) * rr]; }));
  Object.assign(CAST, {
    // None on the plaza, and none on the Moon Tower path (that is Za-Luva's). Two keep to the sides of the main road;
    // the rest are spread over the walkways that run out from the plaza to the ring road, and one further out still.
    zombie1: {...ZOMPY, route: segment(-5.6, 25.5, -5.6, 58, .22), speed: .56},
    zombie2: {...ZOMPY, route: segment(5.6, 57, 5.6, 26, .22), speed: .46},
    ...Object.fromEntries([[58, 24, 44, .5], [125, 44, 24, .44], [155, 24.5, 44, .52], [-5, 44, 24, .48], [-145, 24, 44, .42], [150, 49, 73, .5]].map(([deg, r0, r1, speed], i) => {
      const a = deg * Math.PI / 180, x = Math.cos(a), z = -Math.sin(a);       // the walkways were laid out by compass angle
      return ['zombie' + (i + 3), {...ZOMPY, route: segment(x * r0, z * r0, x * r1, z * r1, .08), speed}];
    }))
  });
  const PHOTOS = {zombie: 1, ranpyon: 1, pyon: 1, luva: 1, kaguya: 1, ramune: 1, pt: 1, robot: 1, grouper: 1};   // close-up face pictures in assets/city/faces
  const cast = [], profileEl = $('#city-profile');
  // Pyonpy stays on his stage, but meets you the same way as the others.
  const pyonMember = {id: 'pyon', actions: {}, stopped: false, spec: {height: 1.65, view: [.35, 1], kicker: 'PYONPY', role: 'ボケ担当', name: 'ぴょんぴー',
    text: '超ポジティブで、みんなの兄貴分。月と地球を笑いでつなぐ、もふもふのボケ担当。三日月大使館のエースで、新人のらんぴょんのお手本です。'}};
  let meeting = null, shift = 0, shiftT = 0, profileRide = false;
  // One download and one decode for all eight Zompys. Each needs its own
  // bones for the walk cycle, but the meshes can share their geometry.
  let nightCastRequested = false;
  function loadNightCast() {
    if (nightCastRequested) return;
    nightCastRequested = true;
    loadDetail('assets/city/cast/zombie.glb?v=20261120-1', gltf => {
      Object.entries(CAST).forEach(([id, spec], index) => {
        if (!spec.zombie) return;
        const copy = gltf.scene.clone(), original = [], clones = new Map();
        gltf.scene.traverse(node => original.push(node));
        let i = 0;
        copy.traverse(node => clones.set(original[i++], node));
        for (const [source, node] of clones) {
          if (!node.isSkinnedMesh) continue;
          node.skeleton = source.skeleton.clone();
          node.skeleton.bones = source.skeleton.bones.map(bone => clones.get(bone));
          node.bind(node.skeleton, source.bindMatrix);
          node.material = source.material.clone();
        }
        addMember(id, spec, index, {scene: copy, animations: gltf.animations});
      });
    }, () => { nightCastRequested = false; });
  }
  function loadCast() {
    if (nightT) loadNightCast();
    Object.entries(CAST).forEach(([id, spec], index) => {
      if (spec.zombie) return;
      loadDetail(`assets/city/cast/${spec.file || id}.glb?v=20261120-1`,
        gltf => addMember(id, spec, index, gltf), () => { /* the city works without them */ });
    });
  }
  function addMember(id, spec, index, gltf) {
    const model = gltf.scene; model.scale.setScalar(spec.height); model.rotation.y = spec.yaw;
    if (spec.fit) {                // a model in its own units: stand it on the ground at the wanted height
      model.scale.setScalar(1); model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model), size = box.getSize(V(0, 0, 0)), k = spec.height / size.y;
      model.scale.setScalar(k); model.position.set(-(box.min.x + size.x / 2) * k, -box.min.y * k, -(box.min.z + size.z / 2) * k);
    }
    model.traverse(node => { if (node.isMesh) { (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => { m.envMapIntensity = .5; m.roughness = .55; m.metalness = 0; }); } });
    cullRig(model, spec.height);
    const group = new THREE.Group(); group.add(model); scene.add(group);
    if (spec.holo) {               // a projected figure: see-through, blue-tinted, scan lines, a flicker, and a beam of light under her feet
      model.traverse(node => { if (!node.isMesh) return;
        const material = new THREE.MeshBasicMaterial({map: node.material.map, transparent: true, toneMapped: false});
        material.onBeforeCompile = shader => {
          shader.uniforms.uTime = uTime;
          shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
            .replace('#include <map_fragment>', '#include <map_fragment>\nfloat hl = dot(diffuseColor.rgb, vec3(0.3333)); float hs = 0.72 + 0.28 * sin(gl_FragCoord.y * 1.5 - uTime * 6.0);\nfloat hf = 0.93 + 0.07 * sin(uTime * 23.0) - 0.3 * step(0.988, fract(sin(floor(uTime * 6.0)) * 43758.5));\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(hl) * vec3(0.6, 1.0, 1.15) + vec3(0.12, 0.3, 0.42), 0.5) * hs * hf * 1.2; diffuseColor.a *= 0.82 * hf;');
        };
        material.customProgramCacheKey = () => 'holo-figure'; node.material = material; });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(4.2, .5, spec.holo[1] - .3, 28, 1, true), new THREE.MeshBasicMaterial({color: 0x8fe9ff, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false}));
      beam.position.set(spec.holo[0], (spec.holo[1] + .3) / 2, spec.holo[2]); scene.add(beam);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, .08, 40), new THREE.MeshBasicMaterial({color: 0xbff4ff, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false}));
      pad.position.set(spec.holo[0], spec.holo[1], spec.holo[2]); scene.add(pad);
    }
    const mixer = new THREE.AnimationMixer(model), actions = {};
    gltf.animations.forEach(clip => { actions[clip.name] = mixer.clipAction(clip); });
    // Characters with a full skeleton come with a seated or dancing clip; that is their everyday pose.
    if (actions.Sit) actions.Idle = actions.Walk = actions.Sit;
    if (actions.Dance) actions.Idle = actions.Walk = actions.Dance;
    if (spec.zombie) {             // glowing parts: wherever the model is painted green, it shines like an LED
      model.traverse(node => { if (!node.isMesh) return; const mat = node.material;
        mat.onBeforeCompile = shader => { shader.uniforms.uTime = uTime;
          shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
            .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vec3(0.74, 1.2, 0.98) * 1.3;')   // the model is painted grey-green: lift it to his mint colour
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\nfloat led = smoothstep(0.03, 0.12, vColor.g - max(vColor.r, vColor.b));\ntotalEmissiveRadiance += vColor.rgb * (0.16 + led * (1.5 + 0.5 * sin(uTime * 3.0)));\n#endif'); };
        mat.customProgramCacheKey = () => 'zompy-led'; });
      const scream = gltf.animations[0]; if (scream) actions.React = mixer.clipAction(scream);
    }
    const member = {id, spec, group, mixer, actions, active: null, d: index * 7, facing: 0, stopped: false, head: model.getObjectByName('Hips') ? model.getObjectByName('Head') : null, chest: model.getObjectByName('Hips') ? (model.getObjectByName('Spine02') || model.getObjectByName('Spine')) : null, look: 0, hop: 0};
    member.proxy = new THREE.Mesh(new THREE.SphereGeometry(spec.height * .62, 10, 8)); member.proxy.userData = {kind: 'cast', id}; proxies.push(member.proxy);
    mixer.addEventListener('finished', () => playCast(member, member.stopped || spec.glide || spec.ride ? 'Idle' : spec.dance ? 'React' : 'Walk'));
    if (id === 'robot') {          // Yanavis's face is a display: six expressions that change by themselves and when it is clicked
      const map = textures.load('assets/city/yanavis-faces.webp', t => { t.colorSpace = THREE.SRGBColorSpace; }); map.repeat.set(1 / 6, 1);
      // The display is a curved cap that hugs the round head, instead of a flat disc standing off it.
      const R = .262, geo = new THREE.PlaneGeometry(.31, .31, 18, 18), pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) { const d2 = pos.getX(i) ** 2 + pos.getY(i) ** 2; pos.setZ(i, Math.sqrt(Math.max(0, R * R - d2)) + .004); }
      const face = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({map, transparent: true, toneMapped: false}));
      face.position.set(0, .612, 0); model.add(face);
      // Its face sits on the body section of the rig (the "head" bone of this model only carries the ears), so fix it there.
      const faceBone = model.getObjectByName('chest'); if (faceBone) { group.updateMatrixWorld(true); faceBone.attach(face); }
      member.face = {map, now: 0, until: 0, set(i, seconds) { this.now = i; this.until = time + seconds; map.offset.x = i / 6; }};
    }
    if (!spec.holo && !spec.ride) member.shadow = blobShadow(spec.height * .62);
    if (spec.zombie) {
      const bone = n => model.getObjectByName('mixamorig' + n) || model.getObjectByName('mixamorig:' + n);
      member.zb = Object.fromEntries(['Spine', 'Spine2', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'].map(n => [n, bone(n)]));
      member.rest = []; model.traverse(o => { if (o.isBone) member.rest.push([o, o.quaternion.clone()]); });
      member.d = index * 11; group.visible = false;
      mixer.addEventListener('finished', () => { if (actions.React) actions.React.stop(); member.active = null; });
    }
    playCast(member, 'Walk'); cast.push(member);
  }
  function playCast(member, name, once = false) {
    const next = member.actions[name]; if (!next) return;
    next.reset(); next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); next.clampWhenFinished = once;
    if (member.active && member.active !== next) next.crossFadeFrom(member.active, .25, false);
    next.play(); member.active = next;
  }
  function clipPose(bone) {            // put the bone back to what its clip last gave it, and remember that pose
    const u = bone.userData; if (!u.base) { u.base = new THREE.Quaternion(); u.mine = new THREE.Quaternion(9, 9, 9, 9); }
    if (u.stamp === time) return u;
    if (bone.quaternion.equals(u.mine)) bone.quaternion.copy(u.base); else u.base.copy(bone.quaternion);
    u.stamp = time; return u;
  }
  // Zompy's walk is made here, bone by bone: leaning forward, arms out in front, one leg dragging.
  const zF = V(0, 0, 0), zL = V(0, 0, 0), zDir = V(0, 0, 0), zA = V(0, 0, 0), zB = V(0, 0, 0), zQ = new THREE.Quaternion(), zP = new THREE.Quaternion(), zUp = V(0, 1, 0);
  function shamble(m) {
    for (const [bone, q] of m.rest) bone.quaternion.copy(q);                 // start from the model's own pose every frame
    const b = m.zb, f = m.facing, ph = m.d * 5.2, s = Math.sin(ph), sway = Math.sin(ph * .5);
    zF.set(Math.sin(f), 0, Math.cos(f)); zL.set(Math.cos(f), 0, -Math.sin(f));   // his front and his left, in the city
    const spin = (bone, axis, angle) => { if (!bone) return; bone.parent.updateWorldMatrix(true, false); bone.parent.getWorldQuaternion(zP); zQ.setFromAxisAngle(axis, angle); bone.quaternion.premultiply(zP.clone().invert().multiply(zQ).multiply(zP)); };
    const aim = (bone, child, fw, up, left) => { if (!bone || !child) return;
      bone.updateWorldMatrix(true, false); zA.setFromMatrixPosition(bone.matrixWorld); zB.copy(child.position).applyMatrix4(bone.matrixWorld).sub(zA).normalize();
      zDir.set(0, 0, 0).addScaledVector(zF, fw).addScaledVector(zUp, up).addScaledVector(zL, left).normalize();
      bone.parent.getWorldQuaternion(zP); zQ.setFromUnitVectors(zB, zDir); bone.quaternion.premultiply(zP.clone().invert().multiply(zQ).multiply(zP)); };
    spin(b.Spine, zL, .3 + Math.abs(s) * .05); spin(b.Spine, zF, sway * .12); spin(b.Head, zF, .28 + sway * .1); spin(b.Head, zL, -.12);
    aim(b.LeftArm, b.LeftForeArm, 1, -.08 + sway * .1, .22); aim(b.LeftForeArm, b.LeftHand, 1, -.3 + sway * .12, .05);
    aim(b.RightArm, b.RightForeArm, .85, -.4 - sway * .1, -.25); aim(b.RightForeArm, b.RightHand, .7, -.75, -.05);
    aim(b.LeftUpLeg, b.LeftLeg, s * .4, -1, .07); aim(b.LeftLeg, b.LeftFoot, -.34 * Math.max(0, Math.cos(ph)), -1, .03);
    aim(b.RightUpLeg, b.RightLeg, -s * .2, -1, -.1); aim(b.RightLeg, b.RightFoot, -.12, -1, -.03);            // the right leg drags
  }
  const castPos = V(0, 0, 0), castNext = V(0, 0, 0), lookQ = new THREE.Quaternion(), lookQ2 = new THREE.Quaternion(), lookE = new THREE.Euler(), UP = V(0, 1, 0);
  function updateCast(dt, still) {
    if (lineup) { cast.forEach((m, i) => { m.group.position.set(-4.5 + i * 3, .3, 8.5); m.group.rotation.y = 0; if (!still) m.mixer.update(dt); }); return; }
    for (const m of cast) {
      if (m.spec.night) { m.group.visible = uNight.value > .5; if (!m.group.visible) { m.stopped = false; if (m.shadow) m.shadow.visible = false; continue; } }
      if (m.face && time > m.face.until) { const happy = m.face.now !== 0; m.face.set(happy ? 0 : [1, 2, 3, 4, 5, 1, 2][Math.floor(Math.random() * 7)], happy ? 3 + Math.random() * 4 : 1.6 + Math.random() * 1.4); }
      // A rider goes wherever their vehicle goes (Ranpyon on the plaza scooter); everyone else walks their own route.
      const mount = m.spec.ride ? traffic.find(t => t.id === m.spec.ride && t.routeName === 'plaza') : null;
      if (mount) {
        if (m.stopped) mount.halt = true; else if (!cast.some(o => o.stopped && o.spec.ride === m.spec.ride)) mount.halt = false;
        const seat = m.spec.seat || [0, .42, 0], yaw = mount.car.rotation.y;
        castPos.copy(mount.car.position); castPos.x += Math.cos(yaw) * seat[0] + Math.sin(yaw) * seat[2]; castPos.z += -Math.sin(yaw) * seat[0] + Math.cos(yaw) * seat[2]; castPos.y += seat[1];
        castNext.copy(castPos).add(tmp.set(Math.sin(mount.car.rotation.y), 0, Math.cos(mount.car.rotation.y)));
        if (m.active === m.actions.Walk) playCast(m, 'Idle');
      } else {
        if (!m.stopped && !still) m.d += m.spec.speed * dt;
        if (m.spec.holo) { castPos.set(m.spec.holo[0], m.spec.holo[1] + Math.sin(time * .8) * .18, m.spec.holo[2]); castNext.set(castPos.x + Math.sin(time * .32), 0, castPos.z + Math.cos(time * .32)); }   // floats and turns on the spot
        else m.spec.route.at(m.d, castPos); if (!m.spec.holo) m.spec.route.at(m.d + Math.sign(m.spec.speed) * .4, castNext);   // look the way they are actually going
        if (m.spec.dance) {            // riding the rhythm: a looping hop-and-nod, a bounce and a sway, always facing the plaza
          if (m.active !== m.actions.Walk && m.active !== m.actions.React && !m.stopped) playCast(m, 'Walk');
          castPos.y += Math.abs(Math.sin(time * 4.6)) * .14; castNext.set(castPos.x - castPos.x * .1 + Math.sin(time * 2.3) * .5, 0, castPos.z - castPos.z * .1);
        }
        if (m.spec.glide) {            // wheels: no walking sway, just an occasional "koton, koton" over an imagined pebble
          if (m.active === m.actions.Walk) playCast(m, 'Idle');
          const p = Math.abs(m.d / m.spec.speed) % 5.2;
          if (!m.stopped && !m.spec.holo) castPos.y += p < .14 ? Math.sin(p / .14 * Math.PI) * .07 : p > .24 && p < .36 ? Math.sin((p - .24) / .12 * Math.PI) * .045 : 0;
        }
      }
      if (m.hop > 0) { m.hop = Math.max(0, m.hop - dt * 1.1); castPos.y += Math.abs(Math.sin(m.hop * Math.PI * 2)) * .2 * m.hop * m.spec.height / 2; }   // "me?" - two small hops
      m.group.position.copy(castPos);
      if (m.shadow) { m.spec.route.at(m.d, tmp); m.shadow.position.set(castPos.x, tmp.y + .04, castPos.z); m.shadow.visible = m.group.visible; }
      let want = m.stopped && !mount ? Math.atan2(camPos.x - castPos.x, camPos.z - castPos.z) : Math.atan2(castNext.x - castPos.x, castNext.z - castPos.z), delta = want - m.facing;
      while (delta > Math.PI) delta -= Math.PI * 2; while (delta < -Math.PI) delta += Math.PI * 2;
      m.facing += delta * (1 - Math.pow(.01, dt)); m.group.rotation.y = m.facing;
      if (!still) m.mixer.update(dt);
      if (m.zb && !still && !(m.active && m.active.isRunning())) shamble(m);
      if (m.head && !still) {          // a character with a real skeleton turns to look into the camera while they are the one chosen
        clipPose(m.head); if (m.chest) clipPose(m.chest);
        m.look = lerp(m.look, m.stopped || meeting === m ? 1 : 0, 1 - Math.pow(.02, dt));   // riders are chosen without being stopped
        if (m.look > .01) {
          m.group.updateMatrixWorld(true); m.head.getWorldPosition(tmp);
          const dx = camPos.x - tmp.x, dy = camPos.y - tmp.y, dz = camPos.z - tmp.z;
          let yaw = Math.atan2(dx, dz) - m.facing; while (yaw > Math.PI) yaw -= Math.PI * 2; while (yaw < -Math.PI) yaw += Math.PI * 2;
          yaw = clamp(yaw, -1.75, 1.75) * m.look; const pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -.45, .45) * m.look;
          const turnBone = (bone, y, p) => {     // a turn in world space, whatever way the bone itself lies
            lookQ.setFromEuler(lookE.set(-p, m.facing + y, 0, 'YXZ')).multiply(lookQ2.setFromAxisAngle(UP, -m.facing));
            bone.parent.getWorldQuaternion(lookQ2); bone.quaternion.premultiply(lookQ2.clone().invert().multiply(lookQ).multiply(lookQ2)); bone.userData.mine.copy(bone.quaternion);
          };
          if (m.chest) { turnBone(m.chest, yaw * .28, 0); m.chest.updateMatrixWorld(true); turnBone(m.head, yaw * .72, pitch); }   // the shoulders come round too
          else turnBone(m.head, yaw, pitch);
        }
      }
      m.proxy.position.copy(castPos); m.proxy.position.y += m.spec.height * .55; m.proxy.updateMatrixWorld();
    }
    // While a rider's profile is open, the camera keeps pace just ahead of their vehicle.
    if (meeting && meeting.spec.ride && (mode === 'meet' || mode === 'fly') && profileRide) {
      const p = meeting.group.position, yaw = meeting.group.rotation.y + .55, eye = meeting.spec.height * .58, k = 1 - Math.pow(.004, dt);
      camPos.lerp(tmp.set(p.x + Math.sin(yaw) * 4.4, p.y + eye + 1.0, p.z + Math.cos(yaw) * 4.4), k); camLook.lerp(tmp2.set(p.x, p.y + eye, p.z), k);
    }
    // slide the view sideways while a profile is open, so the character stands on the right
    if (Math.abs(shiftT - shift) > .001) { shift = lerp(shift, shiftT, 1 - Math.pow(.01, dt)); applyOffset(); } else if (shift !== shiftT) { shift = shiftT; applyOffset(); }
    updateName();
  }
  // Finding a character under the pointer is done on the screen, with a generous circle round each of them,
  // so a small or moving character is still easy to point at and click.
  const nameEl = document.createElement('div'); nameEl.className = 'city-name'; nameEl.hidden = true; document.body.appendChild(nameEl);
  let hovered = null;
  const everyone = () => pyon ? [...cast, Object.assign(pyonMember, {group: pyon})] : cast;
  function castAt(x, y, except) {
    let best = null, score = 1;
    for (const m of everyone()) {
      if (m === except || !m.group.visible) continue;
      m.group.getWorldPosition(tmp); tmp.y += m.spec.height * .5; const far = tmp.distanceTo(camera.position); tmp.project(camera);
      if (tmp.z > 1 || tmp.z < -1) continue;
      const size = m.spec.height * .7 * (innerHeight / 2) / (far * Math.tan(camera.fov * Math.PI / 360));
      const r = Math.max(46, size), d = Math.hypot((tmp.x + 1) / 2 * innerWidth - x, (1 - tmp.y) / 2 * innerHeight - y) / r;
      if (d < score) { score = d; best = m; }
    }
    return best;
  }
  let bigFace = null;
  function updateBigFace(dt) {
    if (!bigFace) return;
    if (time > bigFace.until) { let next = Math.floor(Math.random() * 6); if (next === bigFace.now) next = (next + 1) % 6; bigFace.now = next; bigFace.map.offset.x = next / 6; bigFace.until = time + .9 + Math.random() * .9; bigFace.pop = 1; }
    bigFace.pop = Math.max(0, bigFace.pop - dt * 4); { const k = 1 + Math.sin(bigFace.pop * Math.PI) * .12; bigFace.face.scale.set(k, k, 1); }   // each new face pops in
  }
  function updateName() {             // a small name tag over whoever is pointed at, and over whoever's profile is open
    const m = (mode === 'meet' || (mode === 'fly' && meeting)) ? (hovered || meeting) : mode === 'orbit' ? hovered : null;
    if (!m) { nameEl.hidden = true; return; }
    m.group.getWorldPosition(tmp); tmp.y += m.spec.height * (m.spec.ride ? .98 : 1.1); tmp.project(camera);
    if (tmp.z > 1) { nameEl.hidden = true; return; }
    const label = tr(m.spec.name); if (nameEl.textContent !== label) nameEl.textContent = label;
    nameEl.classList.toggle('is-chosen', m === meeting); nameEl.hidden = false;
    nameEl.style.transform = `translate(${((tmp.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - tmp.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
  }
  canvas.addEventListener('pointermove', event => {
    if (guide?.framing || event.pointerType !== 'mouse' || event.buttons) return;
    hovered = mode === 'orbit' || mode === 'meet' ? castAt(event.clientX, event.clientY, mode === 'meet' ? meeting : null) : null;
    canvas.style.cursor = hovered ? 'pointer' : '';
  });
  canvas.addEventListener('pointerleave', () => { hovered = null; canvas.style.cursor = ''; });
  let editPlace = null;
  if (new URL(location.href).searchParams.has('edit')) {
    try { const saved = JSON.parse(localStorage.getItem('moonians.city-angles') || '{}'); for (const [id, ask] of Object.entries(saved)) if (PLACES[id] && Array.isArray(ask) && ask.length === 4) PLACES[id].ask = ask; } catch { /* optional */ }
    const open = document.createElement('button'); open.type = 'button'; open.className = 'city-edit-open'; open.textContent = 'アングル編集';
    (document.querySelector('.city-top .city-logo') || document.querySelector('.city-top').firstElementChild).insertAdjacentElement('afterend', open);
    const panel = document.createElement('div'); panel.className = 'city-edit'; panel.hidden = true;
    const FIELDS = [['向き（まわりこみ）', -3.14, 3.14, .01], ['距離', 5, 70, .1], ['カメラの高さ', -12, 45, .1], ['見る高さ', -6, 70, .1]];
    panel.innerHTML = '<strong>アングル編集</strong><select></select>' + FIELDS.map(([label, min, max, step]) => `<label><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}"><output></output></label>`).join('') +
      '<textarea readonly rows="7"></textarea><div><button type="button" data-do="copy">数字をコピー</button><button type="button" data-do="reset">この場所を元にもどす</button><button type="button" data-do="close">終わる</button></div><p>スライダーで決めて「数字をコピー」→ チャットに貼ってください。</p>';
    document.body.appendChild(panel);
    const pick = panel.querySelector('select'), ranges = [...panel.querySelectorAll('input')], outs = [...panel.querySelectorAll('output')], text = panel.querySelector('textarea');
    const original = Object.fromEntries(Object.entries(PLACES).map(([id, p]) => [id, [...p.ask]]));
    for (const [id, p] of Object.entries(PLACES)) pick.add(new Option(p.label, id));
    const show = () => {
      editPlace = PLACES[pick.value]; editPlace.ask.forEach((v, i) => { ranges[i].value = v; outs[i].textContent = (+v).toFixed(2); });
      text.value = Object.entries(PLACES).map(([id, p]) => `${id}: [${p.ask.map(v => +(+v).toFixed(2)).join(', ')}]`).join('\n');
      $('#enter-name').textContent = tr(editPlace.label); $('#enter-where').textContent = '';
      try { localStorage.setItem('moonians.city-angles', JSON.stringify(Object.fromEntries(Object.entries(PLACES).map(([id, p]) => [id, p.ask])))); } catch { /* optional */ }
    };
    ranges.forEach((r, i) => r.addEventListener('input', () => { editPlace.ask[i] = +r.value; show(); }));
    pick.addEventListener('change', show);
    open.addEventListener('click', () => { if (mode !== 'orbit') return; mode = 'edit'; shiftT = -1; panel.hidden = false; enterEl.hidden = false; body.classList.add('is-asking'); show(); });
    panel.addEventListener('click', event => {
      const act = event.target.dataset.do; if (!act) return;
      if (act === 'copy') { text.select(); navigator.clipboard?.writeText(text.value).then(() => { event.target.textContent = 'コピーしました'; setTimeout(() => { event.target.textContent = '数字をコピー'; }, 1500); }).catch(() => { document.execCommand('copy'); }); }
      if (act === 'reset') { editPlace.ask = [...original[editPlace.id]]; show(); }
      if (act === 'close') { editPlace = null; panel.hidden = true; enterEl.hidden = true; body.classList.remove('is-asking'); shiftT = 0; orbitPose(camPos, camLook); mode = 'orbit'; }
    });
  }
  function applyOffset() {
    const w = innerWidth, h = innerHeight;
    if (guide?.framing || newYear?.framing) camera.clearViewOffset();
    else if (w < 760) camera.setViewOffset(w, h, 0, h * (.15 + .14 * Math.abs(shift)), w, h);   // on a phone the card fills the lower half, so the subject sits in the upper half
    else if (shift !== 0) camera.setViewOffset(w, h, -w * (shift > 0 ? .1 : .11) * shift, 0, w, h);   // profile: character on the right; question: place on the left
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  // Where to stand to see a character: the wanted side first, then round to either side until nothing
  // (a lamp, a bush, a car, another character) stands between the camera and them.
  const sightRay = new THREE.Raycaster();
  function clearSide(m, p, away, reach, eye, lift) {
    const solid = [];
    scene.traverse(o => {
      if (!o.isMesh || !o.visible || o === sky) return;
      for (let q = o; q; q = q.parent) { if (q === m.group) return; if (!q.visible) return; }
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.blending === THREE.AdditiveBlending || (mat.transparent && mat.depthWrite === false) || mat.side === THREE.BackSide) return;   // light, haze and holograms do not block
      solid.push(o);
    });
    const spots = [p.clone().add(V(0, eye, 0)), p.clone().add(V(0, m.spec.height * .9, 0)), p.clone().add(V(0, m.spec.height * .25, 0))];
    let best = away, bestScore = -1;
    for (const turn of [0, .5, -.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7, Math.PI]) {
      const dir = away.clone().applyAxisAngle(V(0, 1, 0), turn), cam = p.clone().addScaledVector(dir, reach).add(V(0, eye + lift, 0));
      let seen = 0;
      for (const spot of spots) {
        const span = cam.distanceTo(spot); sightRay.set(spot, cam.clone().sub(spot).normalize()); sightRay.far = span - .15; sightRay.near = .05;
        if (!sightRay.intersectObjects(solid, false).length) seen++;
      }
      if (seen > bestScore) { bestScore = seen; best = dir; }
      if (seen === spots.length) break;                      // a clear view: take it
    }
    return best;
  }
  function profilePortrait(m) {
    const santa = christmas && m === pyonMember;
    const photo = $('#profile-photo'), face = m.spec.photo || m.id;
    photo.hidden = !PHOTOS[face];
    if (!photo.hidden) {
      photo.src = 'assets/city/faces/' + (santa ? 'pyon-santa' : ['ranpyon','ramune','kaguya'].includes(face) ? face + '-city' : face) + '.jpg?v=2';
      photo.alt = tr(m.spec.name);
    }
    $('#profile-kicker').textContent = santa ? 'XMAS 12.24–12.30' : m.spec.kicker;
  }
  async function meet(id) {
    const m = id === 'pyon' ? (pyon ? Object.assign(pyonMember, {group: pyon}) : null) : cast.find(x => x.id === id); if (!m || mode !== 'orbit' || !m.group.visible) return;
    mode = 'fly'; meeting = m; m.stopped = !m.spec.ride; body.classList.add('is-meeting');   // riders keep driving; the camera rides along
    hintEl.classList.remove('is-on'); bubbleEl.hidden = true;
    sound.fx.select(); playCast(m, 'Idle'); m.hop = 1;
    const p = m.group.position.clone(), eye = m.spec.height * .58;
    if (christmas && m === pyonMember) p.set(0, .68, 0);
    // stand where the view is clear: a set side for those on the roads, otherwise wherever the camera already is
    const away = (m.spec.view === 'out' ? p.clone().setY(0).applyAxisAngle(V(0, 1, 0), .9) : m.spec.view ? V(m.spec.view[0], 0, m.spec.view[1]) : camPos.clone().sub(p).setY(0)).normalize();
    const small = innerWidth < 760, reach = m.spec.ride ? 4.4 : m.spec.height * (small ? 2.3 : 1.75), lift = m.spec.ride ? 1.0 : 0;   // riders in the car are seen from a little further back and above
    if (!m.spec.ride) away.copy(clearSide(m, p, away, reach, eye, lift));
    shiftT = m.spec.side === 'right' ? -1 : 1; profileEl.classList.toggle('is-right', m.spec.side === 'right');   // most stand on the right of their card; a few on the left
    if (motionOff()) { camPos.copy(p).addScaledVector(away, reach).add(V(0, eye + lift, 0)); camLook.copy(p).add(V(0, eye, 0)); }
    else if (m.spec.ride) {            // a rider keeps moving, so the camera aims at where they are each moment and arrives right in step with them
      const fromPos = camPos.clone(), fromLook = camLook.clone(), goal = V(0, 0, 0), look = V(0, 0, 0);
      await run(1.5, k => {
        const q = m.group.position, yaw = m.group.rotation.y + .55;
        goal.set(q.x + Math.sin(yaw) * 4.4, q.y + eye + 1.0, q.z + Math.cos(yaw) * 4.4); look.set(q.x, q.y + eye, q.z);
        camPos.lerpVectors(fromPos, goal, k); camPos.y += Math.sin(k * Math.PI) * 1.2; camLook.lerpVectors(fromLook, look, Math.min(1, k * 1.6));   // eyes on them early
      }, easeInOut);
      p.copy(m.group.position);
    }
    else await fly(p.clone().addScaledVector(away, reach).add(V(0, eye + lift, 0)), p.clone().add(V(0, eye, 0)), 1.5, 1.2);
    playCast(m, 'React', true); sound.fx.pop(); sound.fx.arrive();
    if (m === pyonMember) playPyon(pyonActions.Cheer ? 'Cheer' : 'Jump', true);
    if (m.face) { m.face.set(3, .7); setTimeout(() => m.face && m.face.set(0, 4), 700); }
    burst(p.clone().add(V(0, m.spec.height * .9, 0)), PASTEL, 46, 5, .7);
    profilePortrait(m);
    $('#profile-role').textContent = tr(m.spec.role);
    $('#profile-name').textContent = tr(m.spec.name); $('#profile-text').textContent = tr(m.spec.text);
    { const key = m.spec.sheet || {pyon: 'pyonpy', luva: 'zaluva', pt: 'ptputy', robot: 'yanabisu'}[m.id] || m.id, lang = new URL(location.href).searchParams.get('lang') || document.documentElement.lang || 'ja';
      $('#profile-more').href = `friends.html?open=${key}&lang=${lang}`; }   // their full profile, opened
    profileEl.hidden = false; profileEl.scrollTop = 0; mode = 'meet'; profileRide = !!m.spec.ride;
    $('#profile-link').focus({preventScroll: true});
  }
  async function leave() {
    if (mode !== 'meet' || !meeting) return;
    const m = meeting; profileEl.hidden = true; mode = 'fly'; shiftT = 0; profileRide = false;
    orbitPose(tmp, tmp2);
    if (!motionOff()) await fly(tmp.clone(), tmp2.clone(), 1.3, 1);
    m.stopped = false; playCast(m, m.spec.ride || m.spec.glide ? 'Idle' : 'Walk'); meeting = null; body.classList.remove('is-meeting'); mode = 'orbit';
  }
  $('#profile-close').addEventListener('click', leave);
  addEventListener('keydown', event => { if (event.key === 'Escape' && !guide?.framing) leave(); });
  $('#profile-more').addEventListener('click', event => { event.preventDefault(); const href = event.currentTarget.href; sound.fx.select(); wipeEl.classList.add('is-on'); setTimeout(() => { location.href = href; }, 720); });
  $('#profile-link').addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault(); const href = event.currentTarget.href;
    sound.fx.select(); wipeEl.classList.add('is-on'); setTimeout(() => { location.href = href; }, 720);
  });
  canvas.addEventListener('click', event => {
    if (mode !== 'meet' || !meeting || guide?.framing) return;
    // Someone else in view? Clicking them goes straight over to them.
    const other = castAt(event.clientX, event.clientY, meeting), hit = other ? {object: {userData: {id: other.id}}} : null;
    if (hit) {
      const old = meeting; old.stopped = false; playCast(old, old.spec.ride || old.spec.glide ? 'Idle' : old.spec.dance ? 'React' : 'Walk');
      profileEl.hidden = true; profileRide = false; meeting = null; mode = 'orbit'; meet(hit.object.userData.id); return;
    }
    { playCast(meeting, 'React', true); if (meeting === pyonMember) playPyon(pyonActions.Jump ? 'Jump' : 'Cheer', true); sound.fx.pop(); burst(meeting.group.position.clone().add(V(0, meeting.spec.height * .9, 0)), PASTEL, 30, 5, .7); }
  });

  /* ── plants: 3D models close to the plaza, flat pictures further away (lighter to draw) ── */
  function loadPlants() {
    const spots = Object.entries(N).filter(([name]) => /^P[bt]\d+$/.test(name)).map(([name, node]) => ({tree: name[1] === 't', p: node.getWorldPosition(V(0, 0, 0)), s: node.scale.x || 1}));
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2 + .2; if (Math.abs(Math.cos(a) * 75) < 10 && Math.sin(a) > 0) continue; spots.push({tree: true, far: true, p: V(Math.cos(a) * 75, .05, Math.sin(a) * 75), s: 1.3}); }   // a ring of picture trees on the outer bridge
    // On phones the plantings outside the plaza use the matching painted sprites.
    const near = spots.filter(o => !o.far && Math.hypot(o.p.x, o.p.z) < (phone ? 18 : 34)), far = spots.filter(o => !near.includes(o));
    const KINDS = {bush: [['bush-pink', 1.5], ['bush-yellow', 1.5]], tree: [['tree-tall', 6], ['tree-fruit', 5]]};
    const dummy = new THREE.Object3D();
    for (const group of ['bush', 'tree']) {
      const mine = near.filter(o => o.tree === (group === 'tree'));
      KINDS[group].forEach(([file, height], k) => {
        const list = mine.filter((_, i) => i % KINDS[group].length === k); if (!list.length) return;
        loadDetail(`assets/city/plants/${file}.glb?v=20261120-1`, gltf => {
          let mesh = null; gltf.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; }); if (!mesh) return;
          mesh.material.envMapIntensity = .4; mesh.material.roughness = .6; mesh.material.metalness = 0;
          const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
          list.forEach((o, i) => { dummy.position.copy(o.p); dummy.rotation.set(0, i * 2.4, 0); dummy.scale.setScalar(height * o.s * (.85 + (i % 3) * .1)); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); });
          inst.frustumCulled = false; scene.add(inst);
        }, () => { /* optional */ });
      });
    }
    const PICS = {bush: ['bush-pink', 'bush-purple', 'bush-yellow', 'bush-mix'], tree: ['tree-round', 'tree-tall', 'tree-fruit']};
    const byFile = new Map();
    far.forEach((o, i) => {
      const names = PICS[o.tree ? 'tree' : 'bush'], file = names[i % names.length];
      if (!byFile.has(file)) byFile.set(file, []);
      byFile.get(file).push(o);
    });
    for (const [file, spots] of byFile) {
      textures.load(`assets/city/plants/${file}.webp`, map => {
        map.colorSpace = THREE.SRGBColorSpace;
        const material = new THREE.SpriteMaterial({map, transparent: true, alphaTest: .35, fog: true});
        // The picture plants are not lit by the scene, so at night they are dimmed here: leaves and trunks go dark,
        // and only fruit (on the fruit tree) or flowers (on the bushes) keep a glow.
        const glow = file === 'tree-fruit' ? 1 : /^bush/.test(file) ? 2 : 0;
        material.onBeforeCompile = shader => {
          shader.uniforms.uNight = uNight;
          shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;')
            .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 pc = diffuseColor.rgb; float lit = 0.0;\n' +
              (glow === 1 ? 'lit = smoothstep(0.22, 0.4, min(pc.r, pc.g) - pc.b) * step(pc.g * 0.98, pc.r);\n' : '') +
              (glow === 2 ? 'lit = max(smoothstep(0.22, 0.4, min(pc.r, pc.g) - pc.b) * step(pc.g * 0.98, pc.r), max(smoothstep(0.18, 0.34, pc.r - pc.g) * step(0.45, pc.b), smoothstep(0.78, 0.9, min(pc.r, min(pc.g, pc.b)))));\n' : '') +
              'diffuseColor.rgb = mix(pc, mix(pc * vec3(0.2, 0.22, 0.36), pc * 1.1, lit), uNight);');
        };
        material.customProgramCacheKey = () => 'plant-night-' + glow;
        for (const o of spots) {
          const sprite = new THREE.Sprite(material);
          const h = (o.tree ? 5.4 : 1.6) * o.s; sprite.center.set(.5, 0); sprite.scale.set(h * map.image.width / map.image.height, h, 1); sprite.position.copy(o.p); scene.add(sprite);
        }
      });
    }
  }

  /* ── neon signs: glowing outlines in moon letters, hung all over the city (black parts of the pictures add no light) ── */
  const signs = [];
  function loadSigns() {
    const maps = [1, 2, 3, 4, 5, 6, 7, 8].map(n => textures.load(`assets/city/signs/wide-${n}.jpg`, t => { t.colorSpace = THREE.SRGBColorSpace; }));
    const ratio = [2.99, 2.9, 3.06, 3.18, 2.44, 2.4, 2.88, 2.5];
    const hang = (parent, k, width, x, y, z, upright) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width / ratio[k]), new THREE.MeshBasicMaterial({map: maps[k], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false}));
      m.position.set(x, y, z); if (upright) m.rotation.z = Math.PI / 2;    // a wide sign turned on end makes a tall one
      m.userData.phase = signs.length * 1.7; parent.add(m); signs.push(m); return m;
    };
    // one above or beside every monitor in the city
    Object.entries(N).filter(([name, node]) => /^Scr\d+$/.test(name) && node.userData.w).forEach(([name, node], i) => {
      if (QUIET_SCREENS.includes(name)) return;
      const w = node.userData.w, h = node.userData.h, k = i % 8;
      if (i % 3 === 0) hang(node, k, Math.max(3.2, h * 1.5), -w / 2 - .9, 0, .05, true);          // tall sign down the left edge
      else hang(node, k, Math.max(3, w * .95), 0, h / 2 + .75, .05, false);                      // wide sign over the top
    });
    // a ring of signs round the plaza, and tall ones along the main road
    for (let i = 0; i < 8; i++) { if (i === 2 || i === 7) continue; const a = i / 8 * Math.PI * 2 + .39, g = new THREE.Group(); g.position.set(Math.cos(a) * 25.2, 6.2 + (i % 2) * 1.6, Math.sin(a) * 25.2); g.rotation.y = -a - Math.PI / 2;
      if (i === 1) { g.position.set(25.9, 6.6, 9.0); g.rotation.y = Math.atan2(-.79, -.61); }   // the Music Dome's own sign: standing at its side like a shop sign, facing the plaza
      scene.add(g); hang(g, (i + 3) % 8, 5.2, 0, 0, 0, i % 2 === 1); }
    for (let i = 2; i < 6; i++) { const g = new THREE.Group(), side = i % 2 ? 1 : -1; g.position.set(side * 8.4, 5.5, 26 + i * 6.5); g.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; scene.add(g); hang(g, (i + 5) % 8, 4.6, 0, 0, 0, true); }
  }

  /* ── traffic: hover cars on the roads and bridges, the lower town, and drones in the air ── */
  // Each route returns a position for a distance travelled; cars face along it and bob as they hover.
  const TAU = Math.PI * 2;
  function tour(points) {                      // a smooth closed path through the given points, travelled at an even speed
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])), true, 'catmullrom', .5), length = curve.getLength();
    return {length, at: (d, out) => { curve.getPointAt((((d / length) % 1) + 1) % 1, out); }};
  }
  function circle(r, y, cx = 0, cz = 0) { return {length: Math.PI * 2 * r, at: (d, out) => { const a = d / r; out.set(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); }}; }
  function stadium(x, z0, z1, y) {            // up one lane, round the end, back down the other
    const r = x, straight = z1 - z0, total = straight * 2 + Math.PI * r * 2;
    return {length: total, at: (d, out) => {
      d = ((d % total) + total) % total;
      if (d < straight) out.set(-x, y, z0 + d);
      else if (d < straight + Math.PI * r) { const a = (d - straight) / r; out.set(-Math.cos(a) * r, y, z1 + Math.sin(a) * r); }
      else if (d < straight * 2 + Math.PI * r) out.set(x, y, z1 - (d - straight - Math.PI * r));
      else { const a = (d - straight * 2 - Math.PI * r) / r; out.set(Math.cos(a) * r, y, z0 - Math.sin(a) * r); }
    }};
  }
  const helix = (r, y0, y1, turns) => ({length: TAU * r * turns * 2, at: (d, out) => { const total = TAU * r * turns * 2, k = (((d % total) + total) % total) / total, a = d / r; out.set(Math.cos(a) * r, lerp(y0, y1, .5 - .5 * Math.cos(k * TAU)), Math.sin(a) * r); }});
  const ROUTES = {
    plaza: circle(6.6, .32), road: stadium(2.1, 21, 62, .22), ringA: circle(46, .06), ringB: circle(75, .06),
    low1: circle(34, -69.9), low2: circle(50, -69.9), low3: circle(22, -69.9),
    air1: circle(20, 27), air2: circle(38, 22), air3: circle(58, 12), lift: helix(29, -62, 9, 3), sky: circle(165, 44),
    // Delivery rounds: each courier has its own winding path laid out in advance, at its own heights.
    airTourA: tour([[0, 11, -16], [14, 13, -6], [10, 10, 14], [5, 12, 34], [6, 15, 56], [-6, 17, 56], [-5, 13, 32], [-12, 11, 12], [-14, 14, -6]]),   // plaza, down the main road and back
    airTourB: tour([[-17, 19, 0], [-7, 23, 13], [5, 19, 6], [17, 22, -3], [9, 24, -15], [-3, 20, -7], [-12, 23, -16]]),                             // criss-crossing above the plaza
    airTourC: tour([[18, 17, 10], [12, 20, 30], [-2, 22, 44], [-11, 19, 30], [-18, 16, 14], [-6, 18, 20], [6, 21, 16]])                              // between the plaza and the road's shops
  };
  // yaw: how far each model's own front is turned from +Z.
  const CARS = {
    roadster: {height: 1.7, yaw: Math.PI / 2}, bubble: {height: 2.3, yaw: 0}, bus: {height: 3.1, yaw: Math.PI / 2}, van: {height: 2.7, yaw: Math.PI / 2},
    scooter: {height: 1.8, yaw: 0}, patrol: {height: 1.9, yaw: 0}, delivery: {height: 2.6, yaw: 0}, cart: {height: 2.9, yaw: Math.PI / 2},
    airship: {height: 78, yaw: Math.PI / 2}        // the giant SNS airship
  };
  const FLEET = [   // model, route, speed (m/s; negative = the other way), starting distance
    ['roadster', 'plaza', 3.2, 0], ['scooter', 'plaza', 3.2, 21],
    ['bubble', 'road', 5, 0], ['van', 'road', 5, 38], ['roadster', 'road', 5, 70],
    ['bus', 'ringA', 6, 0], ['bubble', 'ringA', 6, 120], ['van', 'ringA', -5, 60], ['bus', 'ringB', -6, 0], ['scooter', 'ringB', 7, 200],
    ['cart', 'low1', 3.5, 0], ['van', 'low1', 3.5, 90], ['roadster', 'low2', -6, 0], ['cart', 'low2', -3, 130], ['scooter', 'low3', 4, 0], ['bubble', 'low2', -6, 240],
    ['patrol', 'air1', 4, 0], ['patrol', 'air2', 5, 80], ['patrol', 'air3', 6, 200], ['delivery', 'lift', 7, 0], ['delivery', 'airTourA', 5, 0], ['delivery', 'airTourB', 4.4, 30], ['delivery', 'airTourC', 4.8, 60],
    ['airship', 'sky', -3.5, 106]
  ];
  const traffic = []; let lineup = false;
  function loadTraffic(group = 'all') {
    for (const [id, spec] of Object.entries(CARS).sort(([a], [b]) => Number(b === 'airship') - Number(a === 'airship'))) {
      if (group !== 'all' && (id === 'airship') !== (group === 'ship')) continue;
      const routes = FLEET.filter(([model, route]) => model === id && !(phone && route.startsWith('low')));
      if (!routes.length) continue;
      loadDetail(`assets/city/cars/${id}.glb?v=20261120-1`, gltf => {
        gltf.scene.traverse(node => { if (node.isMesh) (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => { m.envMapIntensity = .5; m.roughness = .45; m.metalness = 0; if (id !== 'airship') nightLights(m); else shipLights(m); if (id === 'roadster') glassy(m); if (id === 'airship') node.renderOrder = -.5; }); });
        routes.forEach(([, route, speed, start], i) => {
          const body = gltf.scene.clone(); body.scale.setScalar(spec.height); body.rotation.y = spec.yaw;
          const car = new THREE.Group(); car.add(body); scene.add(car);
          if (id === 'airship') {       // the video sits flat inside the monitor's rim (measured on the model), with a raised frame round it
            const rim = new THREE.MeshStandardMaterial({color: 0x63d8cf, roughness: .5, metalness: 0});
            for (const side of [1, -1]) {
              const set = new THREE.Group(); set.position.set(-.052, .562, .297 * side);   // far enough out that no fold of the hull pokes through the picture
              if (side < 0) set.rotation.y = Math.PI;
              set.add(snsScreen(.404, .208));
              for (const [w, h, x, y] of [[.44, .018, 0, .113], [.44, .018, 0, -.113], [.018, .208, -.211, 0], [.018, .208, .211, 0]]) {
                const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, .06), rim); bar.position.set(x, y, -.014); set.add(bar);
              }
              body.add(set);
            }
          }
          if (id === 'airship') { const p = new THREE.Mesh(new THREE.SphereGeometry(45, 10, 8)); p.userData = {kind: 'airship', id}; proxies.push(p); car.userData.proxy = p; }
          traffic.push({id, car, body, routeName: route, route: ROUTES[route], speed, d: id === 'airship' && airshipStart !== null ? airshipStart : start, phase: Math.random() * 6, air: /air|lift/.test(route), shadow: /air|lift|sky/.test(route) ? null : blobShadow(spec.height * 1.5)});
        });
      }, () => { /* traffic is optional */ });
    }
  }
  const carPos = V(0, 0, 0), carNext = V(0, 0, 0);
  function updateTraffic(dt, still) {
    if (lineup) { Object.keys(CARS).forEach((id, i) => { const t = traffic.find(x => x.id === id); if (t) { t.car.position.set(-10.5 + i * 3, .4, 5); t.car.rotation.set(0, 0, 0); } }); return; }
    for (const t of traffic) {
      if (t.air && t.id !== 'airship') {       // fliers give way to one another (and to the UFO): the later one slows right down and slips over or under
        let slow = 1, dodge = 0;
        const mind = (p, reach, tall, own) => { const dx = t.car.position.x - p.x, dz = t.car.position.z - p.z, dy = t.car.position.y - p.y;
          if (dx * dx + dz * dz < reach * reach && Math.abs(dy) < tall) { slow = Math.min(slow, own); dodge = dy >= 0 ? 3.6 : -3.6; } };
        for (const o of traffic) { if (o === t) break; if (o.air && o.id !== 'airship') mind(o.car.position, 10, 5.5, .15); }
        if (N.UFO) mind(N.UFO.position, 11, 7, .3);
        t.ease = lerp(t.ease ?? 1, slow, 1 - Math.pow(.05, dt)); t.dodge = lerp(t.dodge ?? 0, dodge, 1 - Math.pow(.25, dt));
      }
      if (!still && !t.halt && !(guide?.framing && meeting?.spec.ride === t.id && t.routeName === 'plaza')) t.d += t.speed * dt * (t.ease ?? 1);
      t.route.at(t.d, carPos); carPos.y += t.dodge ?? 0; t.route.at(t.d + Math.sign(t.speed) * .6, carNext);
      if (t.shadow) t.shadow.position.set(carPos.x, carPos.y + .035, carPos.z);
      t.car.position.copy(carPos); t.car.position.y += (t.air ? .5 : .12) * Math.sin(time * (t.air ? 1.6 : 2.4) + t.phase) + (t.air ? 0 : .25);
      t.car.rotation.y = Math.atan2(carNext.x - carPos.x, carNext.z - carPos.z);
      t.body.rotation.z = Math.sin(time * 1.7 + t.phase) * (t.id === 'airship' ? .012 : .04);
      if (t.car.userData.proxy) { t.car.userData.proxy.position.copy(t.car.position); t.car.userData.proxy.position.y += 39; t.car.userData.proxy.updateMatrixWorld(); }
    }
  }

  function playPyon(name, once = false) {
    const next = pyonActions[name]; if (!next) return;
    next.reset(); next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); next.clampWhenFinished = once;
    if (pyonActive && pyonActive !== next) next.crossFadeFrom(pyonActive, .25, false);
    next.play(); pyonActive = next;
  }
  function tapPyon() {
    sound.fx.pop();
    const moves = ['Cheer', 'Jump', 'Talk'].filter(name => pyonActions[name]);
    if (moves.length) playPyon(moves[lineIndex % moves.length], true);
    burst(V(0, 3, 0), PASTEL, 36, 5, .7);
    bubbleEl.textContent = tr(LINES[lineIndex % LINES.length]); bubbleEl.dataset.ja = LINES[lineIndex % LINES.length]; lineIndex++;
    bubbleEl.hidden = false; clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => { bubbleEl.hidden = true; }, 3800);
  }
  document.addEventListener('moonians:languagechange', () => {
    for (const place of Object.values(PLACES)) if (place.el) place.el.textContent = tr(place.label);
    if (!bubbleEl.hidden && bubbleEl.dataset.ja) bubbleEl.textContent = tr(bubbleEl.dataset.ja);
  });

  /* ── pointer: drag to look around, tap to pick ── */
  const pointers = new Map(), raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let pinch = 0, travelled = 0, downAt = 0;
  canvas.addEventListener('pointerdown', event => {
    if (mode === 'intro') { skipIntro(); return; }
    if (mode !== 'orbit' || guide?.framing) return;
    try { canvas.setPointerCapture(event.pointerId); } catch { /* synthetic pointers cannot be captured */ }
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    travelled = pointers.size === 1 ? 0 : Infinity; downAt = performance.now(); view.idle = 0;
    canvas.classList.add('is-dragging');
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener('pointermove', event => {
    const p = pointers.get(event.pointerId);
    if (!p || mode !== 'orbit') return;
    const dx = event.clientX - p.x, dy = event.clientY - p.y; p.x = event.clientX; p.y = event.clientY;
    view.idle = 0;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) view.radT = clamp(view.radT * (pinch / d), 10.5, 17);
      pinch = d; travelled += 20; return;
    }
    travelled += Math.abs(dx) + Math.abs(dy);
    const k = 2.6 / Math.min(innerWidth, 900);
    view.azT += dx * k * 1.9; view.tiltT = clamp(view.tiltT + dy * k * .9, -.9, 1);
  });
  function release(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId); pinch = 0;
    if (pointers.size) { travelled = Infinity; return; } // lifting one finger after a pinch is never a tap
    canvas.classList.remove('is-dragging');
    if (event.type === 'pointerup' && travelled < 16 && performance.now() - downAt < 900) pick(event.clientX, event.clientY);
  }
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', event => { if (mode !== 'orbit' || guide?.framing) return; event.preventDefault(); view.radT = clamp(view.radT + event.deltaY * .012, 10.5, 17); view.idle = 0; }, {passive: false});
  function pick(x, y) {
    if (mode !== 'orbit' || guide?.framing) return;
    const someone = castAt(x, y); if (someone) { hovered = null; meet(someone.id); return; }   // characters come first
    ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(proxies, false).find(({object}) =>
      object.userData.kind !== 'cast' || cast.some(m => m.proxy === object && m.group.visible));
    if (!hit) return;
    const {kind, id} = hit.object.userData;
    if (kind === 'place') go(id); else if (kind === 'cast') meet(id); else if (kind === 'airship') openSns(); else if (kind === 'link') openLink(id); else if (kind === 'pyon') { if (pyon) meet('pyon'); } else if (kind === 'statue') { statueBounce = 1; sound.fx.pop(); burst(N.Statue.position.clone().add(V(0, 4, 0)), [0xff9bd0, 0xffffff], 40, 6, .8); }
  }

  /* ── entering the city ── */
  let introToken = 0;
  async function enter(withSound) {
    if (mode !== 'gate' || body.classList.contains('no-3d')) return;
    mode = 'switch';
    if (!returning && choice === null) sound.set(withSound);
    sound.fx.enter();
    try { sessionStorage.setItem('moonians.city', '1'); } catch { /* optional */ }
    gateEl.hidden = progressEl.hidden = true;
    $('#city-arrival').hidden = false;
    body.classList.add('is-arriving');
    // Give the status card a paint before the first city frame compiles its materials.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (warmup) await Promise.race([warmup, wait(.8)]);
    if (body.classList.contains('no-3d')) return;
    body.classList.remove('is-loading');
    const token = ++introToken;
    const untilNewYear = midnight - Date.now();
    if (motionOff() || (untilNewYear <= 20000 && untilNewYear > -15000)) { fliersFor(0); finishIntro(); return; }
    mode = 'intro'; fliersFor(WELCOME_AT);
    camPos.set(46, 105, 205); camLook.set(0, 12, 0);
    // Let the first GPU upload finish behind the arrival card before the
    // camera starts moving. A tap during this frame can still skip the intro.
    if (phone) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (token !== introToken || mode !== 'intro' || body.classList.contains('no-3d')) return;
    }
    sound.fx.whoosh(3);
    await fly(V(1.2, 2.7, 47), V(-1, 12, 0), 3.4, 0);
    if (token !== introToken || mode !== 'intro') return;
    await wait(.25);   // only a beat at the bottom of the dive, then straight in
    if (token !== introToken || mode !== 'intro') return;
    orbitPose(tmp, tmp2);
    await fly(tmp.clone(), tmp2.clone(), 2.6, 0);
    if (token !== introToken || mode !== 'intro') return;
    finishIntro();
  }
  function skipIntro() { introToken++; jobs.clear(); finishIntro(); }
  function finishIntro() {
    orbitPose(camPos, camLook);
    mode = 'orbit'; body.classList.add('is-exploring'); view.idle = 9;   // the slow turn starts straight away
  }
  // The welcome shot (the pause at the end of the dive in) should show the UFO left of the Moon Tower and the airship
  // at the upper right. Both are already flying, so they are put back along their own paths by exactly the time
  // left until that shot, and simply arrive there.
  const WELCOME_AT = 3.5, WELCOME_POS = V(1.2, 2.7, 47), WELCOME_LOOK = V(-1, 12, 0);
  function fliersFor(secondsLeft) {
    const cam = camera.clone(); cam.position.copy(WELCOME_POS); cam.lookAt(WELCOME_LOOK); cam.updateMatrixWorld(true);
    const wide = innerWidth > innerHeight, wantUfo = wide ? .345 : .2, wantShip = wide ? .74 : .8;   // where across the screen each should be
    const skyR = ROUTES.sky.length / (Math.PI * 2), ship = traffic.find(t => t.id === 'airship'), shipSpeed = ship ? ship.speed : -3.5;
    ROUTES.sky.at(0, tmp2); const shipY = tmp2.y + 42;
    let aUfo = 4.1, aShip = 5.26, eUfo = 9, eShip = 9;
    for (let a = 3.3; a < 6.1; a += .004) {
      const r = UFO_R + Math.sin(a * 2.3) * 3;
      tmp.set(Math.cos(a) * r, UFO_Y, Math.sin(a) * r).project(cam); if (tmp.z < 1 && Math.abs((tmp.x + 1) / 2 - wantUfo) < eUfo) { eUfo = Math.abs((tmp.x + 1) / 2 - wantUfo); aUfo = a; }
      tmp.set(Math.cos(a) * skyR, shipY, Math.sin(a) * skyR).project(cam); if (tmp.z < 1 && Math.abs((tmp.x + 1) / 2 - wantShip) < eShip) { eShip = Math.abs((tmp.x + 1) / 2 - wantShip); aShip = a; }
    }
    ufoAngle = aUfo - UFO_TURN * secondsLeft; ufoRise = 1;
    const d = aShip * skyR - shipSpeed * secondsLeft; if (ship) ship.d = d; else airshipStart = d;
  }
  // The question about sound is asked straight away, while the city is still arriving, so nobody sits watching a bar
  // and then has to answer as well. Whoever answers early goes in the moment the city is ready.
  let choice = null, returning = false;
  // Only someone coming back from one of this site's own pages skips the question; opening or reloading the home always asks.
  try {
    const nav = performance.getEntriesByType('navigation')[0], from = document.referrer ? new URL(document.referrer) : null;
    const inside = from && from.origin === location.origin && !/^\/(index\.html)?$/.test(from.pathname);
    returning = sessionStorage.getItem('moonians.city') === '1' && (!nav || nav.type !== 'reload') && (inside || (nav && nav.type === 'back_forward'));
  } catch { /* optional */ }
  if (!returning) { gateEl.hidden = false; const first = gateEl.querySelector('button'); if (first) first.focus({preventScroll: true}); }
  gateEl.addEventListener('submit', event => {
    event.preventDefault(); const withSound = !event.submitter || event.submitter.value !== 'off';
    if (mode === 'gate') enter(withSound);
    else if (mode === 'loading') {
      choice = withSound;
      sound.set(withSound);
      gateEl.hidden = true;
      progressEl.querySelector('.city-progress-note').textContent = tr('街を読み込んでいるよ。ちょっと待ってね。');
    }
  });

  function ready() {
    loaded = true; mode = 'gate';
    if (returning) { enter(false); return; }
    if (choice !== null) { enter(choice); return; }
    progressEl.hidden = true;
  }

  // Coming back with the browser's Back button: put the city back as it was.
  addEventListener('pageshow', event => {
    if (!event.persisted || !loaded || body.matches('.is-loading, .is-arriving, .no-3d')) return;
    wipeEl.classList.remove('is-on'); body.classList.remove('is-travelling'); links.forEach(a => a.classList.remove('is-going')); snsLink.classList.remove('is-going'); traffic.forEach(t => { t.halt = false; });
    Object.assign(boost, {gear: 1, ring: 1, eq: 1, ear: 0, note: 1, ufo: 1, shutter: .86, screen: .72, beam: 0, bubbles: 0, crescent: 1});
    setShutters(boost.shutter); jobs.clear(); orbitPose(camPos, camLook); mode = 'orbit'; asking = null; enterEl.hidden = true; body.classList.remove('is-asking');
    profileEl.hidden = true; shiftT = 0; body.classList.remove('is-meeting'); if (meeting) { meeting.stopped = false; meeting = null; }
  });

  function loadCity(mobile) {
    const url = mobile ? 'assets/mobile/city/pastel-moon-city.glb?v=20261213-1' : 'assets/city/pastel-moon-city.glb?v=20261120-2';
    modelLoader().load(url, gltf => {
      if (body.classList.contains('no-3d')) return;
      try { build(gltf); } catch (error) { console.error(error); fail(); return; }
      // Prepare shaders while the sound prompt is up. No extra render loop.
      if (phone && renderer.extensions.has('KHR_parallel_shader_compile')) {
        warmup = renderer.compileAsync(scene, camera).catch(() => { /* normal render compiles on demand */ });
      }
      progress = progressView = 1;
    }, event => { progress = Math.min(.98, event.loaded / (event.total || (mobile ? 1958956 : 3501824))); },
    () => mobile ? loadCity(false) : fail());
  }
  let warmup;
  loadCity(phone);

  /* ── frame loop ── */
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    if (mirror.target) mirror.target.setSize(Math.max(256, Math.round(w * dpr / 2)), Math.max(256, Math.round(h * dpr / 2)));
    for (const cam of [camera, loadCam]) { cam.aspect = w / h; }
    camera.fov = w / h < .75 ? 64 : w / h < 1.2 ? 56 : 48;
    // On narrow screens the menu sits along the bottom, so lift the whole view to keep Pyonpy above it.
    applyOffset();
    loadCam.position.set(0, 0, w / h < .8 ? 24 : 14.5); loadCam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const clock = new THREE.Clock();
  let mobileUpscaled = false;
  let time = 0, slow = 0, frames = 0, frame = 0;
  const FX = new URL(location.href).searchParams.get('fx') || 'auto';     // ?fx=on / ?fx=off force the mirror; otherwise the device decides
  if (FX === 'on') setMirror(true);
  function tick() {
    frame = 0;
    if (document.hidden || body.classList.contains('no-3d')) return;
    try { step(Math.min(clock.getDelta(), .05)); }
    catch (error) { console.error(error); fail(); return; }
    if (!document.hidden && !body.classList.contains('no-3d')) frame = requestAnimationFrame(tick);
  }
  // Stagger secondary work as the camera approaches the plaza. On a skip
  // or reduced motion, drain one batch per frame instead of losing it.
  let arrivalTime = 0;
  const scenery = phone ? [
    [0, () => { loadTraffic('ship'); loadPyonpy(); loadLandmarks(); }],
    [.9, loadScreens], [1.6, loadPlants], [2.2, () => loadTraffic('street')],
    [2.8, loadCast], [3.6, loadSigns]
  ] : [];
  function step(dt) {
    time += dt;
    for (const job of [...jobs]) job(dt);

    if (body.classList.contains('is-loading')) {
      progressView = lerp(progressView, progress, 1 - Math.pow(.001, dt));
      const shown = Math.round(progressView * 100);
      if (percentEl.textContent !== String(shown)) {
        percentEl.textContent = shown; barEl.style.width = shown + '%';
      }
      drawProgress(progressView);
      if (progress >= 1 && mode === 'loading') ready();
      gate.rotation.y = Math.sin(time * .5) * .35; gate.position.y = Math.sin(time * 1.3) * .12;
      moonWire.rotation.y += dt * .5; moonWire.rotation.x += dt * .2; moonCore.rotation.y -= dt * .3;
      crescent.rotation.y += dt * 1.3;
      spinners.forEach((m, i) => { m.rotation.z += dt * (.5 + i * .25) * (i % 2 ? -1 : 1); m.rotation.x += dt * .12; });
      const speed = 18 + progressView * 60;
      for (let i = 0; i < warpN; i++) { let z = warpPos[i * 3 + 2] + dt * speed; if (z > 12) z = -120; warpPos[i * 3 + 2] = z; }
      warpGeo.attributes.position.needsUpdate = true;
      renderer.render(loadScene, loadCam);
    } else {
      if (phone && !body.classList.contains('is-arriving')) {
        arrivalTime += dt;
        if (scenery.length && (mode !== 'intro' || arrivalTime >= scenery[0][0])) scenery.shift()[1]();
        if (modelQueue.length) pumpModels();
      }
      if (newYear?.cinema.ready) {
        newYear.pose(motionOff());
        if (!newYear.cinema.ready) clearStageView();
        if (newYear.cinema.render(renderer)) return;
      }
      update(dt);
      if (newYear?.cinema.render(renderer)) return;
      drawMirror();
      renderer.render(scene, camera);
      if (body.classList.contains('is-arriving')) {
        body.classList.remove('is-arriving');
        // Start optional scenery after the base city has had a frame on screen.
        requestAnimationFrame(() => {
          mountGuide();
          if (!phone) {
            loadPyonpy(); loadLandmarks(); loadScreens(); loadTraffic(); loadCast(); loadPlants(); loadSigns();
          }
        });
      }
      if (mode === 'orbit') {           // drop quality if this device struggles
        slow += dt; frames++;
        if (frames === 90) {
          const average = slow / frames;
          if (phone && dpr === 1 && average < .020 && !mobileUpscaled && devicePixelRatio > 1) {
            mobileUpscaled = true;
            dpr = Math.min(devicePixelRatio, 1.5);
            renderer.setPixelRatio(dpr); resize();
          }
          if (!phone && FX === 'auto') {            // the mirror is tried once, where frames are coming easily, and dropped for good if they stop
            if (mirror.on && average > .025) { setMirror(false); slow = 0; frames = 0; return; }
            if (!mirror.on && !mirror.tried && average < .0195 && !motionOff()) { mirror.tried = true; setMirror(true); }
          }
          if (average > .027) { if (dpr > 1) { dpr = Math.max(1, dpr - .5); renderer.setPixelRatio(dpr); resize(); } else if (N.City_Lower && N.City_Lower.visible && average > .04) N.City_Lower.visible = false; }
          slow = 0; frames = 0;
        }
      }
    }
  }
  // Test hook (?quiet-test=…): advance the city by hand where the browser is not drawing frames, such as a background tab.
  if (new URL(location.href).searchParams.has('quiet-test')) {
    const channel = new MessageChannel(); let wake = null;
    channel.port1.onmessage = () => { if (wake) wake(); };
    window.__city = {
      get mode() { return mode; }, get debug() { return {signs, N, camera, landmarkModels, traffic, cast, renderer, scene, sun, mirrorShot, peek(p, l) { mode = 'peek'; camPos.set(p[0], p[1], p[2]); camLook.set(l[0], l[1], l[2]); }, jump(i, t) { moveIndex = i - 1; dance(); moveT = t; }}; },
      lineup(on) { lineup = on; }, enter() { return enterPlace(); }, back() { return backToCity(); }, meet(id) { return meet(id); }, leave() { return leave(); },
      async advance(seconds) { for (let t = 0; t < seconds; t += 1 / 30) { step(1 / 30); await new Promise(resolve => { wake = resolve; channel.port2.postMessage(0); }); } return mode; }
    };
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !frame) { clock.getDelta(); frame = requestAnimationFrame(tick); } });

  // The scooter route crosses the line of sight of the stage camera.
  // Keep traffic moving but omit foreground passers-by from this shot.
  const foreground = new Set();
  function clearStageView() {
    const crosses = p => p.z > 1.8 && Math.abs(p.x)<4 && p.y<4;
    const hide = obj => {
      if (!obj?.visible) return;
      foreground.add(obj); obj.visible=false;
    };
    if (newYear?.greeting) {
      // A model arriving while the plaza is frozen starts at the origin.
      // Exclude every passer-by on every capture, including after rotation.
      hide(pyon); hide(pyonShadow);
      for (const m of cast) { hide(m.group); hide(m.shadow); }
      for (const t of traffic) { hide(t.car); hide(t.shadow); }
      return;
    }
    for (const m of cast) if (crosses(m.group.position)) { hide(m.group); hide(m.shadow); }
    for (const t of traffic) if (crosses(t.car.position)) { hide(t.car); hide(t.shadow); }
  }
  function update(dt) {
    if (foreground.size) {
      foreground.forEach(o => { o.visible=true; }); foreground.clear();
    }
    const still = motionOff();
    if (!still) uTime.value = time;
    const targetBand = nightT ? N.skylineNight : N.skylineDay;
    if (night !== nightT && (targetBand?.material.map.image || targetBand?.material.map.userData.failed)) {
      night = Math.abs(nightT - night) < .002 ? nightT : lerp(night, nightT, 1 - Math.pow(.02, dt));
    }
    applyNight(night);
    sunTestTick();
    beams.forEach((m, i) => { m.material.opacity = (1 - night) * (.07 + .07 * (Math.sin(time * .35 + i * 1.7) * .5 + .5)); m.visible = night < .98; });
    if (mode === 'orbit') {
      view.idle += dt;
      if (hotSns) {                    // keep following the airship while the SNS item is pointed at
        const ship = traffic.find(t => t.id === 'airship');
        if (ship) { let target = Math.atan2(ship.car.position.x, ship.car.position.z) + Math.PI;
          while (target - view.azT > Math.PI) target -= Math.PI * 2; while (target - view.azT < -Math.PI) target += Math.PI * 2;
          view.azT = target; view.tiltT = .5; view.idle = 0; }
      }
      if (hotGame && N.UFO) {          // keep following the UFO while its menu item is pointed at
        let target = Math.atan2(N.UFO.position.x, N.UFO.position.z) + Math.PI;
        while (target - view.azT > Math.PI) target -= Math.PI * 2; while (target - view.azT < -Math.PI) target += Math.PI * 2;
        view.azT = target; view.tiltT = .34; view.idle = 0;
      }
      if (!guide?.framing && !newYear?.framing && view.idle > 1.8 && !still && !pointers.size) view.azT += dt * .045 * Math.min(1, (view.idle - 1.8) / 1.2);   // starts turning again soon after you let go, easing in
      const k = 1 - Math.pow(.0015, dt);
      view.az = lerp(view.az, view.azT, k); view.tilt = lerp(view.tilt, view.tiltT, k); view.rad = lerp(view.rad, view.radT, k);
      orbitPose(camPos, camLook);
    }
    if (!newYear?.pose(still) && !guide?.pose()) { camera.position.copy(camPos); camera.lookAt(camLook); }
    sky.position.copy(camPos); stars.position.copy(camPos); stars.rotation.y = time * .004;
    sunDisc.position.copy(camPos).addScaledVector(sunDir, 760); moonDisc.position.copy(camPos).add(tmp2.set(260, 330, -620));
    christmas?.update(still ? 0 : dt, camera);
    if (N.screenFace) N.screenFace.material.color.setScalar(boost.screen * (.93 + .07 * Math.sin(time * 9) + (Math.sin(time * 2.3) > .97 ? -.2 : 0)));

    if (N.UFO) {
      const u = N.UFO;
      // The UFO circles high over the city; it holds still while the camera flies anywhere, so it is easy to reach.
      if (mode !== 'fly' && !still) { ufoAngle += dt * UFO_TURN; ufoRise = Math.min(1, ufoRise + dt / 14); }
      const towerSide = Math.atan2(Math.sin(ufoAngle + Math.PI / 2), Math.cos(ufoAngle + Math.PI / 2));   // 0 when it is level with the Moon Tower
      const ufoR = UFO_R + Math.sin(ufoAngle * 2.3) * 3 - 0 * towerSide;    // out beyond the landmarks, just above their roofs
      u.position.set(Math.cos(ufoAngle) * ufoR, lerp(18, UFO_Y, easeInOut(ufoRise)) + Math.sin(time * .7) * 1.6 * ufoRise + Math.sin(time * 2.6) * .6, Math.sin(ufoAngle) * ufoR);
      u.rotation.y += dt * .35 * boost.ufo; u.rotation.z = Math.sin(time * .9) * .06; u.rotation.x = Math.cos(time * .7) * .05;
      if (N.ufoProxy) { N.ufoProxy.position.copy(u.position); N.ufoProxy.updateMatrixWorld(); }
      if (N.UFO_BeamMesh) N.UFO_BeamMesh.traverse(o => { if (o.isMesh) { o.material.opacity = boost.beam * (.8 + Math.sin(time * 22) * .2); o.visible = boost.beam > .01; } });
    }
    if (!still || mode === 'fly') {
      if (N.Gear_A) N.Gear_A.rotateZ(dt * .5 * boost.gear);
      if (N.Gear_B) N.Gear_B.rotateZ(-dt * .75 * boost.gear);
      if (N.Tower_Ring1) N.Tower_Ring1.rotateY(dt * .22 * boost.ring);
      if (N.Tower_Ring2) N.Tower_Ring2.rotateY(-dt * .3 * boost.ring);
      if (N.Tower_Ring3) N.Tower_Ring3.rotateY(dt * .12 * boost.ring);
      if (N.Tower_Crescent) N.Tower_Crescent.rotateY(dt * .5 * boost.crescent);
      if (N.Sky_Clouds) N.Sky_Clouds.rotation.y += dt * .0035;
      if (N.Sky_Bubbles) N.Sky_Bubbles.position.y = Math.sin(time * .45) * 1.4;
      if (N.Sky_Stars) N.Sky_Stars.position.y = Math.sin(time * .3) * .8;
      if (sparkle) { sparkle.rotation.y += dt * .012; sparkle.position.y = Math.sin(time * .5) * .8; sparkle.material.opacity = .65 + Math.sin(time * 2.1) * .25; }
    }
    if (N.Music_EqBars) N.Music_EqBars.scale.y = 1 + (Math.sin(time * 6 * Math.min(boost.eq, 2.4)) * .5 + .5) * .12 * boost.eq;
    if (N.Music_Note) { N.Music_Note.position.y = (N.Music_Note.userData.y ??= N.Music_Note.position.y) + Math.abs(Math.sin(time * 2.2 * Math.min(boost.note, 2.5))) * .45 * boost.note; }
    for (const [name, sign] of [['Friends_EarL', 1], ['Friends_EarR', -1]]) {
      const ear = N[name]; if (!ear) continue;
      ear.userData.q ??= ear.quaternion.clone();
      ear.quaternion.copy(ear.userData.q).multiply(new THREE.Quaternion().setFromAxisAngle(tmp.set(0, 0, 1), sign * (Math.sin(time * 1.4) * .03 + Math.sin(time * 15) * .3 * boost.ear)));
    }
    if (N.Friends_Face) N.Friends_Face.scale.setScalar(1 + boost.ear * .22);
    if (N.Lab_Bubbles) { N.Lab_Bubbles.position.y = (N.Lab_Bubbles.userData.y ??= N.Lab_Bubbles.position.y) + Math.sin(time * 1.1) * .35 + boost.bubbles * 3; }
    if (N.Statue) { statueBounce = Math.max(0, statueBounce - dt * 1.6); N.Statue.scale.setScalar(1 + Math.sin(statueBounce * Math.PI * 3) * .12 * statueBounce); }
    if (pyon) {
      if (pyonMixer && !still) pyonMixer.update(dt);
      if (!still) updateDance(dt);
    }
    for (const m of holos) {
      if (m.userData.ring) { const g = m.userData.ring, a = g.a + time * .12; m.position.set(Math.cos(a) * g.r, g.y + Math.sin(time * 1.3 + g.a * 5) * .6, Math.sin(a) * g.r); m.rotation.y = -a + Math.PI / 2 + time * .8; }
      else m.rotation.y = time * m.userData.spin;
      m.material.opacity = (.75 + .25 * Math.sin(time * 5 + m.position.x)) * (.7 + .3 * night);
    }
    {                                     // a cloud that drifts between the camera and the airship thins out, so the airship shows through it
      const ship = traffic.find(t => t.id === 'airship'), shipFar = ship ? tmp2.copy(ship.car.position).setY(ship.car.position.y + 42).distanceTo(camera.position) : 0;
      if (ship) tmp2.sub(camera.position).normalize();
      for (const c of paintedClouds) {
        const a = c.userData.a + time * .006; c.position.set(Math.cos(a) * c.userData.r, c.userData.y, Math.sin(a) * c.userData.r);
        let thin = 0;
        if (ship) { const far = tmp.copy(c.position).sub(camera.position).length(); if (far < shipFar) { const apart = Math.acos(clamp(tmp.normalize().dot(tmp2), -1, 1)), reach = c.scale.x * .5 / far + 46 / shipFar; thin = 1 - clamp((apart - reach * .7) / (reach * .5), 0, 1); } }
        c.userData.thin = lerp(c.userData.thin ?? 0, thin, 1 - Math.pow(.2, dt));
        c.material.opacity = (.95 - night * .7) * (1 - c.userData.thin * .88);
      }
    }
    updateTraffic(dt, still); updateScreenPlayback(); updateCast(dt, still); updateSns(dt); updateBigFace(dt);
    if (mode === 'edit' && editPlace) { const v = vantage(editPlace); camPos.copy(v.pos); camLook.copy(v.look); }
    if (mode === 'ask' && asking && asking.id === 'game') { const v = vantage(asking.place), k = 1 - Math.pow(.02, dt); camPos.lerp(v.pos, k); camLook.lerp(v.look, k); }   // the UFO keeps flying, so the camera keeps up with it
    for (const m of signs) m.material.opacity = (.45 + .5 * night) * (.86 + .14 * Math.sin(time * 3.1 + m.userData.phase)) * (Math.sin(time * .7 + m.userData.phase * 2.3) > .985 ? .35 : 1);   // steady glow with a rare flicker
    if (N.stageArt && !still) N.stageArt.rotation.z += dt * .25;
    if (guide?.watching || newYear?.framing) clearStageView();
    guide?.tick(dt, still);
    updateBursts(dt);

    // Labels and Pyonpy's speech bubble follow their spots on screen.
    const showLabels = mode === 'orbit' && !guide?.framing && !newYear?.framing;
    for (const place of Object.values(PLACES)) {
      if (!place.el || !place.node) continue;
      tmp.copy(place.id === 'game' ? N.UFO.position : place.node.position); tmp.y += place.labelY; tmp.project(camera);
      const on = showLabels && tmp.z < 1 && Math.abs(tmp.x) < 1.05 && tmp.y < 1 && tmp.y > -.9;
      place.el.classList.toggle('is-on', on);
      if (on) place.el.style.transform = `translate(${((tmp.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - tmp.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
    }
    {                                    // the airship carries an "SNS" label of its own, like the places do
      const ship = traffic.find(t => t.id === 'airship');
      for (const [id, item] of Object.entries(LINKS)) {
        if (!item.el) { item.el = document.createElement('button'); item.el.type = 'button'; item.el.className = 'city-label'; item.el.textContent = tr(item.label); item.el.addEventListener('click', () => openLink(id)); labelsEl.append(item.el); }
        tmp.copy(item.centre); tmp.y += item.top; tmp.project(camera);
        const on = showLabels && tmp.z < 1 && Math.abs(tmp.x) < 1.05 && tmp.y < 1 && tmp.y > -.9;
        item.el.classList.toggle('is-on', on);
        if (on) item.el.style.transform = `translate(${((tmp.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - tmp.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
      }
      if (ship && !snsLabel) { snsLabel = document.createElement('button'); snsLabel.type = 'button'; snsLabel.className = 'city-label'; snsLabel.textContent = 'SNS'; snsLabel.addEventListener('click', () => openSns()); labelsEl.append(snsLabel); }
      if (ship) {
        tmp.copy(ship.car.position); tmp.y += 62; tmp.project(camera);
        const on = showLabels && tmp.z < 1 && Math.abs(tmp.x) < 1.05 && tmp.y < 1 && tmp.y > -.9;
        snsLabel.classList.toggle('is-on', on);
        if (on) snsLabel.style.transform = `translate(${((tmp.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - tmp.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
      }
    }
    if (!bubbleEl.hidden) {
      tmp.set(0, 3.5, 0).project(camera);
      bubbleEl.style.transform = `translate(${((tmp.x + 1) / 2 * innerWidth + 14).toFixed(1)}px,${((1 - tmp.y) / 2 * innerHeight).toFixed(1)}px) translate(0,-100%)`;
    }
  }
  function mountGuide() {
    import('./moon-guide.js?v=5').then(({mount}) => {
      if (!body.classList.contains('no-3d')) guide = mount({
        canvas, camera, camLook, scene, renderer, sound, song, moonDisc, stageLight, stageFill,
        applyOffset, disarm, setSky, motionOff, get christmas() { return christmas; },
        get sky() { return autoSky ? 'auto' : nightT ? 'night' : 'day'; },
        get night() { return night; }, get mode() { return newYear?.framing ? 'countdown' : mode; },
        sparkle: () => burst(V(0, 3.5, 0), PASTEL, 36, 4, .35)
      });
    }).catch(error => console.warn('Moon Post unavailable', error));
  }
  // All visitors celebrate the same midnight, independent of the browser's time zone.
  const opens = Date.parse('2026-12-30T00:00:00+09:00');
  const closes = jan2;
  let newYearTimer, pending = false;
  function scheduleNewYear() {
    clearTimeout(newYearTimer);
    const now = Date.now();
    if (now < opens || now >= closes) {
      newYear?.dispose();
      newYear = null;
      if (!christmas) stageLight.position.set(0, 1.1, 0);
      if (now < opens) newYearTimer = setTimeout(scheduleNewYear, Math.min(opens - now, 2147483647));
      return;
    }
    newYearTimer = setTimeout(scheduleNewYear, closes - now);
    if (pending || newYear) return;
    pending = true;
    import('./new-year.js?v=9').then(({mount}) => {
      if (Date.now() < opens || Date.now() >= closes) return;
      newYear = mount({
        scene, camera, midnight, song, cast, applyOffset, setSky, disarm,
        get sky() { return autoSky ? 'auto' : nightT ? 'night' : 'day'; },
        get exploring() { return mode === 'orbit' && !body.classList.contains('is-arriving') && !guide?.framing && !pointers.size; }
      });
      stageLight.position.set(1.7, 3.7, 5.8);
    }).catch(error => console.warn('New Year unavailable', error))
      .finally(() => { pending = false; });
  }
  scheduleNewYear();
  addEventListener('pageshow', scheduleNewYear);
  document.addEventListener('visibilitychange', scheduleNewYear);
  frame = requestAnimationFrame(tick);
}
