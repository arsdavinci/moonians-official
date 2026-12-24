import * as THREE from 'three';
import {festival} from './christmas-event.js?v=1';

// The original cap, jacket and sleeves share a single animated mesh. Colour the
// fabric in bind pose so the cuffs, placket and belt move with the existing skin.
function santaCoat(material, bindPose) {
  const coat = material.clone();
  coat.customProgramCacheKey = () => 'pyon-santa';
  coat.onBeforeCompile = shader => {
    shader.uniforms.bindPose = {value: bindPose};
    shader.vertexShader = 'uniform mat4 bindPose; varying vec3 outfit;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        outfit = (bindPose * vec4(position, 1.)).xyz;
        // Tuck the old cap's visor inside the fur band.
        if (outfit.y > 1.208 && outfit.y < 1.32 && outfit.z > 0.) {
          transformed.x -= outfit.x * .32 / bindPose[0][0];
          transformed.z -= outfit.z * .4 / bindPose[2][2];
        }
      `);
    shader.fragmentShader = 'varying vec3 outfit;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float x = abs(outfit.x), y = outfit.y, z = outfit.z;
        float weave = .72 + .28 * diffuseColor.r;
        vec3 velvet = vec3(.72, .004, .028) * weave;
        vec3 fleece = vec3(1., .95, .86) * weave;
        float sleeve = y - .46 * (x - .35);
        if ((x < .26 ? y > .59 : sleeve > .624) && (y < .961 || (z < -.16 && y < 1.02))) {
          diffuseColor.rgb = velvet;
          if (x < .022 && z > .08) diffuseColor.rgb = fleece;
          if (abs(y - .695) < .034 && x < .245) diffuseColor.rgb = vec3(.029,.016,.037);
        }
        if (x > .28 && sleeve > .585 && sleeve < .63) diffuseColor.rgb = fleece;
        if (y > .926 && y < .982 && z < -.07) diffuseColor.rgb = fleece;
      `);
  };
  return coat;
}

function dress(model, parts, trim) {
  const skin = model.getObjectByProperty('isSkinnedMesh', true);
  const {bones, boneInverses} = skin.skeleton;
  model.updateWorldMatrix(true, true);
  const bindPose = model.parent.matrixWorld.clone().invert().multiply(skin.matrixWorld);
  const toMesh = bindPose.clone().invert();
  const original = skin.material;
  const coat = santaCoat(original, bindPose);
  // SolidCraft accessories are in metres, Y up, aligned to Pyonpy's 1.65 m
  // rest pose. Use inverse bind matrices even if he's already mid-dance.
  for (const piece of parts) {
    const index = bones.findIndex(bone => bone.name === piece.name);
    piece.material = trim;
    piece.applyMatrix4(boneInverses[index].clone().multiply(toMesh));
    piece.name = 'Santa_' + piece.name;
    bones[index].add(piece);
  }
  skin.material = coat;
  function passenger() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(skin.geometry,coat);
    body.applyMatrix4(bindPose);
    group.add(body);
    for (const piece of parts) group.add(new THREE.Mesh(piece.geometry,trim));
    return group;
  }
  return {passenger, undress() {
    skin.material = original;
    coat.dispose();
    for (const piece of parts) piece.removeFromParent();
  }};
}

// A single draw call for the snow. The flakes stay in the plaza when the
// camera moves, and the clock can stop independently of the camera.
function snowfall(phone) {
  const points = new Float32Array((phone ? 720 : 1800) * 3);
  for (let i = 0; i < points.length; i += 3) {
    points[i] = Math.random() * 46 - 23;
    points[i + 1] = Math.random() * 22;
    points[i + 2] = Math.random() * 46 - 23;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(points, 3));
  return new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {elapsed: {value: 0}, pixelRatio: {value: phone ? 1 : Math.min(devicePixelRatio, 2)}},
    vertexShader: `
      uniform float elapsed, pixelRatio;
      varying float opacity;
      void main() {
        vec3 p = position;
        float seed = fract(p.x * 13.1);
        p.y = mod(p.y - elapsed * (.55 + .6 * seed), 22.);
        p.x += .55 * sin(elapsed * .8 + p.z);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = pixelRatio * clamp((42. + seed * 65.) / max(1., -mv.z), 1., 13.);
        opacity = smoothstep(2., 7., -mv.z) * smoothstep(.3, 1., p.y);
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        vec2 p = gl_PointCoord - .5;
        float d = length(p), a = atan(p.y,p.x);
        float tip = pow(abs(cos(a*3.)), 8.);
        float flake = 1. - smoothstep(.08 + .32*tip, .2 + .3*tip, d);
        gl_FragColor = vec4(1., 1., 1., opacity * flake);
      }`
  }));
}

export async function decorate(api) {
  const {scene, model, loader, phone} = api;
  const {scene: assets} = await loader.loadAsync('assets/city/christmas.glb');
  const meshes = assets.children.slice();
  const fir = assets.getObjectByName('Fir'), gifts = assets.getObjectByName('Gifts');
  const parts = meshes.filter(mesh => mesh !== fir && mesh !== gifts);
  for (const mesh of meshes) {
    mesh.material.dispose();
    mesh.geometry.computeVertexNormals();
  }
  const trim = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .8, envMapIntensity: .4});
  const {undress,passenger} = dress(model, parts, trim);
  const decor = new THREE.Group(), snow = snowfall(phone);
  const pine = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .8, envMapIntensity: .2});
  const trees = [];
  for (const side of [-1, 1]) {
    const tree = new THREE.Mesh(fir.geometry, pine);
    tree.position.set(side * 5.4, .3, -8.8);
    trees.push(tree);
    const gift = new THREE.Mesh(gifts.geometry, pine);
    gift.position.set(1.68 * side, .71, -.5);
    gift.rotation.y = -.38 * side;
    gift.scale.setScalar(side === 1 ? 1.18 : .94);
    decor.add(tree, gift);
  }
  scene.add(decor, snow);

  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = './christmas.css?v=1';
  document.head.append(css);
  const event = festival(api,{passenger, trees, gifts, pine, hat:parts[0]});
  return {
    ...event,
    update(dt, camera) {
      snow.material.uniforms.elapsed.value += dt;
      // Keep the stage in view if the visitor swings behind the trees.
      for (const tree of trees) {
        const dot = tree.position.x * camera.position.x + tree.position.z * camera.position.z;
        const scale = 2.4 * (1 - THREE.MathUtils.smoothstep(dot, 15, 80));
        tree.visible = scale > .01;
        tree.scale.setScalar(scale);
      }
      event.update(dt);
    },
    dispose() {
      event.dispose();
      css.remove();
      undress();
      scene.remove(decor, snow);
      for (const mesh of meshes) mesh.geometry.dispose();
      trim.dispose();
      pine.dispose();
      snow.geometry.dispose();
      snow.material.dispose();
    }
  };
}
