import * as T from 'three';
import {danceParade} from './new-year-parade.js?v=1';

// The same HTML video provides the screen texture and the soundtrack.
export function cinema(api, modal) {
  const video = api.song.video;
  let expanded = false, visible = false, poster, film, face, group, backdrop;
  let layoutKey = '', distance, focus, lastFrame = 0;
  const legs = new T.Group();
  const stage = new T.Scene();
  const parade = danceParade(stage,api.cast,api.camera);
  let dancing = false, warmed = false, cityReady = false;
  stage.add(new T.HemisphereLight(0xfff1ff,0xffcad8,2.3));
  const key = new T.DirectionalLight(0xffe1cc,2.1);
  key.position.set(3,6,4); stage.add(key);

  function build() {
    group = new T.Group();
    group.name = 'New Year cinema';
    stage.add(group);
    const panel = (width,height,depth,x,y,z,color) => {
      const m = new T.Mesh(new T.BoxGeometry(width,height,depth),
        new T.MeshBasicMaterial({color,toneMapped:false}));
      m.position.set(x,y,z);
      group.add(m);
      return m;
    };
    const w = 16/9;
    // The LED wall is one unit high, with a double gilt rim and lacquer legs.
    for (const side of [-1,1]) {
      legs.add(panel(.12,1,.12,side*1.96,0,0,0x72162e),
        panel(.032,1,.012,side*1.96,0,.061,0xf9b859));
    }
    panel(w+.086,1.086,.055,0,0,-.05,0x6d1837);
    panel(w+.068,1.068,.016,0,0,-.017,0xffbc55);
    panel(w+.052,1.052,.008,0,0,-.008,0x411839);
    panel(w+.014,1.014,.003,0,0,-.002,0xffedac);
    for (const x of [-1,1]) for (const y of [-1,1]) {
      panel(.032,.032,.022,x*(w/2+.02),y*.52,.004,0xffedaa);
      group.children.at(-1).rotation.z = Math.PI/4;
    }
    poster = new T.TextureLoader().load('assets/city/events/pv-poster.webp');
    poster.colorSpace = T.SRGBColorSpace;
    film = new T.VideoTexture(video);
    film.colorSpace = T.SRGBColorSpace;
    face = new T.Mesh(new T.PlaneGeometry(w,1),new T.MeshBasicMaterial({map:poster,toneMapped:false}));
    group.add(face);
  }
  // Frame in camera space so the full 16:9 image survives rotation. Only the
  // bottom edge of the screen sits behind the ears, clear of the lyrics.
  function layout() {
    const cam = api.camera, w = innerWidth, h = innerHeight;
    const header = modal.querySelector('header'), footer = modal.querySelector('footer');
    const id = [w,h,cam.aspect,cam.fov,footer.offsetHeight,header.offsetHeight].join('/');
    if (layoutKey !== id) {
      layoutKey = id;
      const wide = h <= 580 && w > h;
      const top = wide ? .055 : header.getBoundingClientRect().bottom/h + .023;
      const bottom = wide ? .96 : footer.getBoundingClientRect().top/h - .023;
      const room = Math.max(.32,bottom-top);
      parade.setRoom(room);
      const filmHeight = Math.min(cam.aspect*(wide ? .40 : .93)*9/16,room*.60);
      const pairHeight = Math.min(room*.455,cam.aspect*.67,.41);
      const start = top + (room-filmHeight-pairHeight*.96)/2;
      const tangent = 2*Math.tan(T.MathUtils.degToRad(cam.fov/2));
      distance = 2.04 / (pairHeight*tangent);
      focus = 1.72 + (start+filmHeight+pairHeight*.30-.5)*distance*tangent;
      cam.position.set(0,focus+distance*.115,distance);
      cam.lookAt(0,focus,0);
      const depth = distance + 3.85, height = depth*tangent;
      group.scale.setScalar(height*filmHeight);
      group.quaternion.copy(cam.quaternion);
      group.position.set(0,(.5-start-filmHeight*.5)*height,-depth)
        .applyQuaternion(cam.quaternion).add(cam.position);
      // Mount the posts on the plaza floor, beyond the 2.62-radius dais.
      // The actual stage and pine decorations occlude them in the city pass.
      const rim = group.localToWorld(new T.Vector3(0,-.49,-.03));
      legs.scale.y = rim.y - .285;
      legs.position.set(0,.285+legs.scale.y/2,Math.min(-3.1,rim.z));
      legs.scale.x = Math.min(1.47,group.scale.x*.775/1.96);
      clearBackdrop();
    }
    cam.position.set(0,focus+distance*.115,distance);
    cam.lookAt(0,focus,0);
  }

  function clearBackdrop() {
    stage.background = null;
    backdrop?.dispose(); backdrop = null;
  }
  function hide() {
    if (!visible) return;
    expanded = visible = false;
    api.song.watch(false);
    document.body.classList.remove('ny-big-screen');
    video.hidden = true;
    layoutKey = '';
    clearBackdrop();
  }
  return {
    stage, hide,
    get ready() { return !!backdrop; },
    get visible() { return visible; },
    prepare(buffer = true) {
      if (!group) build();
      if (buffer) api.song.prepare();
    },
    expand(wide) {
      expanded = wide;
      document.body.classList.toggle('ny-big-screen',wide);
      if (wide) api.song.watch(true);
    },
    show(still, bowAge) {
      dancing = !still && bowAge > 5.2 && !api.song.failed;
      if (!visible) {
        this.prepare();
        visible = true;
        video.hidden = false;
        api.song.watch(true);
      }
      const map = !still && !api.song.failed && video.readyState >= 2 ? film : poster;
      if (face.material.map !== map) {
        face.material.map = map;
        face.material.needsUpdate = true;
      }
      if (!expanded) layout();
    },
    render(renderer) {
      if (!visible) {
        // Compile the offscreen pass before zero rather than on the first
        // frame of the film. No readback, and the temporary target is tiny.
        if (group && !cityReady && api.midnight-Date.now()>3000) {
          cityReady = true;
          const preview=new T.WebGLRenderTarget(8,8);
          renderer.setRenderTarget(preview);
          try { renderer.render(api.scene,api.camera); }
          finally { renderer.setRenderTarget(null); preview.dispose(); }
        }
        // Prepare the lighting programs and the actors' textures before zero.
        if (group && !warmed && stage.getObjectByProperty('isSkinnedMesh',true)) {
          warmed = true;
          stage.traverse(m=>{ if (m.isSkinnedMesh && m.material.map) renderer.initTexture(m.material.map); });
          renderer.compileAsync(stage,api.camera).catch(()=>{});
        }
        return false;
      }
      if (expanded) return true;
      // Freeze the distant city once. The ongoing render pass contains only
      // the skinned actors, stage props and video screen.
      if (!backdrop) {
        const scale = Math.min(1,1280/Math.max(innerWidth,innerHeight));
        backdrop = new T.WebGLRenderTarget(Math.round(innerWidth*scale),Math.round(innerHeight*scale));
        renderer.setRenderTarget(backdrop);
        api.scene.add(legs);
        try { renderer.render(api.scene,api.camera); }
        finally { legs.removeFromParent(); renderer.setRenderTarget(null); }
        stage.background = backdrop.texture;
        lastFrame = 0;
      }
      const now = performance.now();
      if (now-lastFrame >= 29 || !lastFrame) {
        parade.update(dancing ? video.currentTime : -1);
        renderer.render(stage,api.camera);
        lastFrame = now;
      }
      return true;
    },
    dispose() {
      hide();
      for (const root of [group,legs]) root?.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); });
      parade.dispose();
      film?.dispose(); poster?.dispose();
    }
  };
}
