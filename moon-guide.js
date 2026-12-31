import * as THREE from 'three';
import {photoCamera} from './photo-camera.js?v=1';

const t = (ja,en) => document.documentElement.lang === 'ja' ? ja : en;
const paths = {
  zoom:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  pan:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  home:'M2 11l10-9 10 9M5 9v12h5v-7h4v7h5V9',
  camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  planet:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M4 12C-9 28 34 4 19 10',
  heart:'M12 21 3 12C-2 5 7 0 12 7 17 0 26 5 21 12Z',
  note:'M9 17V5l11-2v12 M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0 M20 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  play:'M3 5h18v14H3zM10 9l5 3-5 3z',
  star:'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1Z',
  mail:'M2 5h20v14H2zM2 6l10 8L22 6',
  close:'M6 6l12 12M18 6 6 18', down:'M12 3v13l-5-5m5 5 5-5M4 20h16',
  check:'M4 12l6 6L20 6', arrow:'M9 6l6 6-6 6'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
const button = (id, label, cls='') => `<button class="${cls}" type="button" data-do="${id}">${label}</button>`;
const pad = n => String(n).padStart(2,'0');
const clock = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
const stamp = d => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('.');

// A mean lunar month from the January 2000 new moon. This is an illustration, not an ephemeris.
function paintMoon(canvas, date) {
  const period = 29.530588853;
  const age = ((date - Date.UTC(2000,0,6,18,14))/86400000 % period + period) % period;
  const phase = age / period * Math.PI * 2;
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.height = 128;
  const pixels = ctx.createImageData(128,128);
  const xSun = Math.sin(phase), zSun = -Math.cos(phase);
  for (let y=0; y<128; ++y) for (let x=0; x<128; ++x) {
    const a=(x-63.5)/64, b=(y-63.5)/64, z=1-a*a-b*b;
    if (z<0) continue;
    const light = Math.max(0,Math.min(1,(a*xSun+Math.sqrt(z)*zSun)*42+.5));
    const i = (128*y+x)*4;
    pixels.data[i]=90+165*light; pixels.data[i+1]=74+Math.round((156-b*14)*light);
    pixels.data[i+2]=151+Math.round((6-b*35)*light); pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  return age;
}

export function mount(api) {
  const {camera,canvas,sound,scene,renderer} = api;
  const pass = window.MoonPass;
  const root = document.createElement('div');
  root.className = 'mp'; root.translate = false;
  root.innerHTML = `<div class="mp-dock" hidden>
    ${button('today','<canvas></canvas><span></span>','mp-pill')}
    ${button('photo',icon('camera'),'mp-round')}
    </div><dialog aria-labelledby="mp-heading"></dialog>
    <div class="mp-mode" hidden></div>${button('letter','', 'mp-letter')}`;
  const find = selector => root.querySelector(selector);
  const dock = find('.mp-dock'), modal = find('dialog'), bar = find('.mp-mode'), mail = find('.mp-letter');
  const moon = find('canvas'), moonMap = new THREE.CanvasTexture(moon);
  moonMap.colorSpace = THREE.SRGBColorSpace;
  api.moonDisc.material.map = moonMap;
  mail.hidden = true;
  document.body.append(root);
  const portrait = document.createElement('button');
  portrait.type = 'button'; portrait.className='mp-portrait'; portrait.translate=false;
  document.querySelector('#profile-more').after(portrait);
  portrait.onclick = () => frame('photo');
  let age, hour, view='', panel='', shotURL, photoRequest=0, returnFocus;
  let concert=null, lastBeat=-1, props, delivery=0, taps=0, lastTap=0;
  let nextMail=Date.now()+45000+Math.random()*135000;
  function assets() {
    return props ??= import('./moon-props.js?v=1').then(m => m.create(api)).catch(error=>{
      props=null; console.warn('Event decoration unavailable',error);
      return null;
    });
  }
  function labels() {
    const name = concert?t('ライブ中 · 月だより','Live · Moon Post'):t('月だより','Moon Post');
    find('.mp-pill').ariaLabel=name;
    find('.mp-pill span').textContent=concert?'LIVE':name;
    dock.classList.toggle('mp-on',!!concert);
    find('[data-do=photo]').ariaLabel=t('記念撮影','Take a photo');
    portrait.innerHTML=icon('camera')+t('一緒に撮る','Photo together');
    mail.innerHTML=`<span>${icon('mail')}${t('手紙をひらく','Open letter')}</span>`;
  }
  function open(which) {
    api.disarm();
    panel=which;
    const now = new Date(), count = pass.visits().size;
    const close=button('close',icon('close'),'mp-close mp-round');
    const tabs = `<div class="mp-tabs">${button('today',t('今日の街','Today'))}${button('pass',t('パスポート','Passport')+' · '+count+'/6')}</div>`;
    const phase=Math.round(age/29.530588853*8)%8;
    const phaseName=t(['新月','三日月','上弦の月','十三夜月','満月','居待月','下弦の月','有明月'],
      ['New moon','Waxing crescent','First quarter','Waxing gibbous','Full moon','Waning gibbous','Last quarter','Waning crescent'])[phase];
    const skyOptions=[['auto',t('時刻に合わせる','Auto')],['day',t('昼','Day')],['night',t('夜','Night')]];
    let content;
    if (which==='today') {
      content=`${tabs}<div class="mp-sky">
        <button type="button" data-do="phase" aria-label="${phaseName}"><canvas width="128" height="128"></canvas></button>
        <div><strong>${phaseName}</strong><small>${t('月齢 ','Moon age ')}${age.toFixed(1)}</small></div>
        <div class="mp-switch">${skyOptions.map(([k,v])=>button(k,v)).join('')}</div></div>
        ${button('live',`<i>${icon('note')}</i><span>${t('三日月ステージ','Crescent Stage')}
        <small>${concert?t('ライブ中','Live now'):api.song.active?t('リクエスト再生','On request'):t('毎時00分','Every hour')+' · '+t('次回 ','Next ')+pad((now.getHours()+1)%24)+':00'}</small></span>
        <b>${concert?t('観る','Join'):t('今すぐ再生','Play now')}</b>`,'mp-row')}
        ${button('photo',`<i>${icon('camera')}</i><span>${t('記念撮影','City camera')}<small>${t('街で仲間をタップすると一緒に撮れるよ','Tap a friend in town for a portrait')}</small></span>${icon('arrow')}`,'mp-row')}
        <p>${t('空のどこかに、うさ耳の郵便屋さんがいるかも。','Watch the skies for our bunny postie.')}</p>`;
    } else if (which==='pass') {
      const seen=pass.visits();
      content=`${tabs}<div class="mp-rank">${icon('star')} ${pass.title(count)}</div>
        <div class="mp-stamps">${pass.spots.map(([id,page,ja,en,symbol])=>
          `<a class="${seen.has(id)?'mp-got':''}" href="${page}.html?lang=${encodeURIComponent(document.documentElement.lang)}" aria-label="${t(ja,en)} ${seen.has(id)?t('訪問済み','visited'):t('未訪問','unvisited')}">${icon(symbol)}${t(ja,en)}${seen.has(id)?icon('check'):''}</a>`).join('')}</div>
        ${count===6?pass.wallpapers():
        `<p>${t('あと'+(6-count)+'か所で限定壁紙をプレゼント！','Visit '+(6-count)+' more places for a wallpaper!')}</p>`}
        ${pass.read('mail')?button('letter',icon('mail')+t('月の郵便屋さんの消印','Moon Post special stamp'),'mp-bonus'):''}
        <small>${pass.persistent?t('スタンプはこのブラウザに保存されます','Stamps are saved in this browser'):t('保存にはブラウザのストレージを許可してください','Enable browser storage to keep stamps')}</small>`;
    } else {
      content=`<div class="mp-rank">${icon('mail')}${t('月の郵便屋さんの消印','Special Moon Post stamp')}</div>
        <p>${t('地球のきみへ。','Dear friend on Earth,')}<br>${t('見つけてくれてありがとう！','You found me!')}<br>${t('きみの街の空と、こっちの空に、','We may be worlds apart,')}<br>${t('今夜も同じ月が浮かびますように。','but tonight we share the same moon.')}</p>
        ${button('pass',t('パスポートを見る','See passport')+icon('arrow'),'mp-main')}`;
    }
    modal.innerHTML=`<div class="mp-cover">${close}<small>MOON POST　/　${stamp(now)}</small>
      <h2 id="mp-heading">${which==='letter'?t('月からの手紙','A lunar letter'):t('月だより','Moon Post')}</h2>
      <span>PASTEL MOON CITY　·　<time>${clock(now)}</time></span></div><div class="mp-sheet">${content}</div>`;
    find('.mp-close').ariaLabel=t('閉じる','Close');
    find('.mp-tabs [data-do="'+which+'"]')?.setAttribute('aria-pressed','true');
    find('dialog canvas')?.getContext('2d').drawImage(moon,0,0);
    selectSky();
    if (!modal.open) modal.showModal();
    modal.scrollTop=0;
  }
  function selectSky() {
    modal.querySelectorAll('.mp-switch button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.do===api.sky));
  }
  function hidePanel() { modal.close(); panel=''; }
  modal.oncancel = () => { panel=''; };
  modal.onclick = e => {
    if (e.target===modal) {
      const r=modal.getBoundingClientRect();
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) hidePanel();
    }
  };

  // Render and copy in the same task. No permanent WebGL drawing buffer is required.
  function clearShot() {
    ++photoRequest;
    if (shotURL) URL.revokeObjectURL(shotURL);
    shotURL=null;
  }
  let rig;
  function frame(next) {
    api.christmas?.clearFrame();
    if (next!=='photo') { rig?.detach(); rig=null; }
    hidePanel(); clearShot();
    if (!view) returnFocus = api.mode==='meet'?portrait:find(next==='live'?'.mp-pill':'[data-do=photo]');
    view=next;
    document.body.classList.toggle('mp-framing',!!view);
    bar.hidden=!view; dock.hidden=!!view || api.mode!=='orbit';
    api.applyOffset();
    if (!view) {
      bar.replaceChildren(); returnFocus?.focus({preventScroll:true});
      return;
    }
    const exit=button('exit',icon('close'),'mp-round mp-exit');
    if (view==='photo') {
      const touch=matchMedia('(pointer:coarse)').matches;
      const hint=touch?t('1本指で回転　2本指で移動・ズーム','One finger to orbit · Two to pan and zoom'):
        t('左ドラッグで回転　ホイールで前後　右ドラッグで移動','Left drag to orbit · Scroll to zoom · Right drag to pan');
      const tools=[
        ['zoom',t('ズーム（上下にドラッグ）','Zoom · Drag up or down')],
        ['pan',t('平行移動（上下左右にドラッグ）','Pan · Drag in any direction')],
        ['home',t('最初のアングルに戻る','Reset camera')]
      ];
      bar.innerHTML=exit+`<div class="mp-caption">${hint}</div>
        <div class="mp-tools">
          <canvas width="152" height="152" aria-hidden="true"></canvas>
          ${tools.map(([name,label])=>`<button type="button" data-tool="${name}" class="mp-round"
            aria-label="${label}" title="${label}" ${name==='home'?'':'aria-pressed="false"'}>${icon(name)}</button>`).join('')}
        </div>${button('snap',icon('camera'),'mp-snap')}`;
      rig ??= photoCamera(api,bar);
      rig.attach();
      api.christmas?.frame(bar);
      find('.mp-snap').ariaLabel=t('シャッター','Shutter');
    } else {
      bar.innerHTML=exit+`<div class="mp-caption">♫　${t('ぼくらはムーニアンズ','We Are Moonians')}</div>
        <div class="mp-controls"><div class="mp-status"><span>● LIVE</span>　<time></time></div>
        ${button('audio','','mp-main')}</div>`;
      showAudio(); syncCountdown();
    }
    find('.mp-exit').ariaLabel=t('戻る','Back');
    find('.mp-exit').focus({preventScroll:true});
  }
  function take() {
    const id=++photoRequest;
    const shutter=find('.mp-snap');
    shutter.disabled=true;
    const date=stamp(new Date());
    function failed() {
      if (id!==photoRequest) return;
      shutter.disabled=false;
      find('.mp-caption').textContent=t('もう一度撮ってみてね','Please try again');
    }
    try {
      const paper=document.createElement('canvas');
      const w=paper.width=canvas.width, h=paper.height=canvas.height;
      const ctx=paper.getContext('2d',{alpha:false});
      renderer.render(scene,camera);
      ctx.drawImage(canvas,0,0);
      const unit=Math.min(w,h)/100;
      ctx.scale(unit,unit);
      if (!api.christmas?.printFrame(ctx,w/unit,h/unit)) {
        ctx.strokeStyle='#ffffffc0'; ctx.lineWidth=.32;
        ctx.strokeRect(2,2,w/unit-4,h/unit-4);
        ctx.shadowBlur=unit; ctx.shadowColor='#311958';
        ctx.fillStyle='#fff';ctx.font='bold 2.55px sans-serif';
        ctx.fillText('MOONIANS    ✦    '+date,5,h/unit-5);
      }
      paper.toBlob(blob=>{
        if (!blob) return failed();
        if (id!==photoRequest) return;
        rig.detach();
        api.christmas?.clearFrame();
        shotURL=URL.createObjectURL(blob);
        bar.innerHTML=`<div class="mp-proof"><img alt="${t('撮影した写真','Your photo')}" src="${shotURL}">
          <div>${button('photo',t('撮り直す','Retake'))}
          <a class="mp-main" download="Moon-City-${date}.jpg" href="${shotURL}">${icon('down')}${t('写真を保存','Save photo')}</a>
          ${button('exit',t('戻る','Back'))}</div></div>`;
        find('.mp-proof a').focus({preventScroll:true});
      },'image/jpeg',.94);
    } catch { failed(); }
  }

  let stage, ship;
  const duration=52000;
  function showAudio() {
    const audio=find('[data-do=audio]');
    if (audio) audio.textContent=sound.on?t('音をオフにする','Mute'):t('音をオンにする','Enable sound');
  }
  function syncCountdown() {
    const time=find('.mp-status time');
    if (time && concert) time.textContent='0:'+pad(Math.max(0,Math.ceil((concert.start+duration-Date.now())/1000)));
  }
  function startLive(start,manual) {
    const audio=new Audio();
    audio.preload='none';
    audio.src='assets/city/events/live.mp3';
    concert={audio,start,manual};
    // Only resync once per play. Seeking also fires 'playing', and
    // hosts without byte ranges can otherwise loop at the beginning.
    audio.onplay=()=>{
      audio.onplaying=()=>{
        audio.onplaying=null;
        const elapsed=(Date.now()-start)/1000;
        if (concert?.audio===audio && elapsed<duration/1000 && Math.abs(audio.currentTime-elapsed)>.4 &&
            audio.seekable.length && audio.seekable.end(audio.seekable.length-1)>=elapsed) audio.currentTime=elapsed;
      };
    };
    lastBeat=-1;
    sound.concert(audio);
    labels();
    assets().then(m=>{
      if (!m) return;
      stage=m.stage();
      stage.visible=!!concert;
    });
    if (panel==='today') open(panel);
  }
  function stopLive() {
    concert.audio.onplay=concert.audio.onplaying=null;
    concert=null;
    sound.concert(null);
    if (stage) stage.visible=false;
    api.stageLight.intensity=6+64*api.night;
    api.stageFill.intensity=55*api.night;
    if (view==='live') frame('');
    if (panel==='today') open(panel);
    labels();
  }
  api.song.onStart = () => { if (concert) stopLive(); };
  function deliver() {
    nextMail=Date.now()+240000+Math.random()*240000;
    assets().then(m=>{
      if (!m) return;
      ship=m.ship();
      delivery=Date.now()+25000;
    });
  }
  function schedule() {
    if (document.body.classList.contains('no-3d')) {
      clearInterval(timer); clearShot();
      return;
    }
    if (document.hidden) return;
    const date=new Date(), localHour=date.getHours();
    const since=(date.getMinutes()*60+date.getSeconds())*1000+date.getMilliseconds();
    if (hour!==localHour) {
      hour=localHour;
      if (api.sky==='auto') api.setSky('auto',false);
      age=paintMoon(moon,date);
      moonMap.needsUpdate=true;
      if (panel==='today') open(panel);
    }
    if (modal.open && find('time').textContent!==clock(date)) find('time').textContent=clock(date);
    if (concert && (date-concert.start>=duration || date<concert.start)) stopLive();
    if (!concert && !api.song.active && since<duration && api.mode==='orbit' && !view) startLive(date-since,false);
    if (view==='live') syncCountdown();
    if (!concert && !view && !modal.open && api.mode==='orbit' && date>=nextMail) deliver();
  }
  root.onclick=e=>{
    const action=e.target.closest('[data-do]')?.dataset.do;
    switch(action) {
      case 'today':case 'pass':open(action);break;
      case 'close':hidePanel();break;
      case 'night':case 'day':case 'auto':api.setSky(action);selectSky();break;
      case 'photo':frame('photo');break;
      case 'snap':take();break;
      case 'exit':if(view==='live' && concert?.manual) stopLive(); else frame('');break;
      case 'live':if (!concert) startLive(Date.now(),true);frame('live');break;
      case 'audio':sound.set(!sound.on);showAudio();break;
      case 'phase':
        taps=Date.now()-lastTap<1700?taps+1:1;lastTap=Date.now();
        if(taps===3) { taps=0;hidePanel();deliver(); }
        break;
      case 'letter':
        delivery=0;mail.hidden=true;
        if(ship) ship.visible=false;
        pass.write('mail',true);sound.fx.pop();open('letter');break;
    }
  };
  addEventListener('keydown',e=>{
    if (e.key==='Escape' && view) {
      if (view==='live' && concert?.manual) stopLive(); else frame('');
    }
  });
  document.addEventListener('moonians:languagechange',()=>{ labels(); if(panel) open(panel); });
  addEventListener('storage',()=>{ if(panel==='pass') open(panel); });
  addEventListener('pageshow',()=>{ hour=null; schedule(); if(panel) open(panel); });
  addEventListener('pagehide',()=>{ if (view) frame(''); });
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) { hour=null; schedule(); } });
  const timer=setInterval(schedule,1000);
  labels(); schedule();

  const deliveryPoint=new THREE.Vector3(), facing=new THREE.Vector3();
  let elapsed=0;
  return {
    photo: () => frame('photo'),
    get framing() {return !!view;},
    get watching() {return view==='live';},
    pose() {
      if (rig) return rig.pose();
      if (view!=='live') return false;
      const offset=api.motionOff()?0:.48*Math.sin(elapsed*.48);
      camera.position.set(offset,1.6,Math.max(4.4,3.45/camera.aspect));
      camera.lookAt(0,1.97,0);
      return true;
    },
    tick(dt,still) {
      const inTown=api.mode==='orbit' && !view;
      if (dock.hidden===inTown) dock.hidden=!inTown;
      if (concert) {
        elapsed=(Date.now()-concert.start)*.001;
        const pulse=still ? .5 : stage?.userData.level(elapsed) ?? .5;
        api.stageLight.intensity=12+24*api.night+23*pulse;
        api.stageFill.intensity=12+25*api.night+28*(1-pulse);
        stage?.userData.beat(still?0:elapsed);
        const beat=Math.floor(elapsed/6);
        if(!still && lastBeat!==beat && (inTown || view==='live')) {lastBeat=beat;api.sparkle();}
      }
      if (!ship || !delivery) return;
      const remaining=delivery-Date.now();
      ship.visible=inTown && !modal.open && remaining>0;
      if (mail.hidden===ship.visible) mail.hidden=!ship.visible;
      if (remaining<=0) delivery=0;
      if (!ship.visible) return;
      const sec=still?0:remaining*.001;
      const x=.69+.013*Math.sin(sec*.9), y=.265+.009*Math.sin(sec*1.8);
      camera.updateMatrixWorld();
      deliveryPoint.set(x*2-1,1-y*2,.84).unproject(camera);
      ship.position.copy(deliveryPoint);
      ship.quaternion.copy(camera.quaternion);
      ship.rotateY(.28*Math.sin(sec*1.5));
      const size=Math.min(120,innerWidth*.23,innerHeight*.16);
      ship.scale.setScalar(2*size/innerHeight*deliveryPoint.sub(camera.position).dot(camera.getWorldDirection(facing))*Math.tan(camera.fov*Math.PI/360));
      // Keep the touch target still while the model hovers.
    }
  };
}
