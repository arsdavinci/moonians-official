import {cinema} from './new-year-cinema.js?v=1';
import {greeting} from './new-year-bow.js?v=2';
import {giftLink} from './year-gift.js?v=1';
import {ornaments} from './new-year-props.js?v=2';

const t=(ja,en)=>document.documentElement.lang==='ja'?ja:en;
const fortuneKey='new-year.2027.fortune';
const fortunes=[
  ['満月大吉','Full Moon','きみの笑顔が、だれかの夜を照らすじょ！','Your smile will light up someone’s night!'],
  ['月うさぎ大吉','Moon Rabbit','小さな一歩が大ジャンプに変わる年じゃ！','One little step will turn into a giant leap!'],
  ['流れ星大吉','Shooting Star','願いをひとつ、声に出してみるのじゃ。','Say a wish out loud. Someone might hear it!'],
  ['三日月大吉','Crescent Moon','新しい道で、すてきな仲間と出会えるじょ！','A new path will lead you to a wonderful friend!'],
  ['おもち大吉','Lucky Mochi','得意なことがおもちみたいに伸びるじょ！','Your favorite skill will stretch like warm mochi!']
];
function clock(s) {
  if(s<=10) return String(s);
  return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
}

// The same shells appear at the same instant even if a tab wakes up late.
function fireworks(canvas,time) {
  const w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,1.5);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,w,h);
  const radius=Math.min(w*.20,h*.165);
  ctx.lineCap='round';
  for(let i=0;i<22;i++) {
    const k=time-i*.52;
    if(k<0||k>1.8) continue;
    const x=w*(i%2 ? .86 : .14)+Math.sin(i*13)*radius*.22,y=h*(.22+.062*Math.sin(i*2.1));
    ctx.globalAlpha=Math.min(1,(1.8-k)*1.4);
    const r=radius*(1-Math.exp(-k*3)),fall=radius*k*k*.14;
    for(let j=0;j<112;j++) {
      const a=j*2.4,dist=.38+.62*Math.sqrt(j/112);
      const dx=Math.sin(a)*dist,dy=Math.cos(a)*dist;
      ctx.strokeStyle=j%3===0?'#fff8c0':['#ffc84e','#ff88cc','#71fffa','#ffa070'][i%4];
      ctx.lineWidth=j%4===0?3:1.7;
      ctx.beginPath();
      const trail=r*(.76+.19*Math.min(1,k));
      ctx.moveTo(x+dx*trail,y+dy*trail+fall*.85);
      ctx.lineTo(x+dx*r,y+dy*r+fall);ctx.stroke();
    }
  }
}
export function mount(api) {
  const style=document.createElement('link');
  style.rel='stylesheet';style.href='new-year.css?v=2';document.head.append(style);
  const button=document.createElement('button'), modal=document.createElement('dialog');
  button.className='ny-button';button.type='button';
  modal.className='ny-stage';modal.setAttribute('aria-labelledby','ny-title');
  modal.translate=button.translate=false;
  modal.innerHTML=`<canvas aria-hidden="true"></canvas>
    <button class="ny-close" autofocus>×</button>
    <header><div>✦　MOONIANS CITY　✦</div><h2 id="ny-title"></h2>
      <strong role="timer"></strong><small></small></header>
    <footer><p class="ny-info"></p>
      <div class="ny-eve"></div>
      <div class="ny-gifts" hidden>
        <div class="ny-result" aria-live="polite"></div>
        <div class="ny-actions">
          <button class="ny-draw"></button>
          <a download="Moonians-2027.jpg" href="assets/city/events/first-sun.jpg"><img alt=""><span></span></a>
        </div><button class="ny-again"></button> <button class="ny-enlarge" aria-pressed="false"></button>
      </div></footer>`;
  document.querySelector('.city-top').append(button);
  document.body.append(modal);
  api.song.attach(modal);
  const screen=cinema(api,modal);
  const q=sel=>modal.querySelector(sel);
  const canvas=q('canvas'),timer=q('strong'),draw=q('.ny-draw'),result=q('.ny-result');
  let removeDecor, priorSky, lastSecond, dismissed=false, start, lastPaint=-1, variation=0;
  let reduced, pair, bowStart, lastWidth, lastHeight;
  let loading=false, disposed=false, retryAfter=0;
  function preparePair(now){
    if(pair || loading || now<retryAfter) return;
    loading=true;
    greeting(screen.stage).then(group=>{
      if(disposed) group.dispose();
      else pair=group;
    }).catch(error=>{
      console.warn('New Year greeting unavailable',error);
      retryAfter=Date.now()+15000;
    }).finally(()=>{loading=false;});
  }
  // Start fetching the costumes while the city is still arriving.
  if (Date.now()>=api.midnight-120000) preparePair(Date.now());
  let fortune=window.MoonPass?.read(fortuneKey);
  function gift() {
    const pick=Number.isInteger(fortune)&&fortunes[fortune];
    draw.hidden=!!pick;
    draw.textContent=t('おみくじを引く','Draw a fortune');
    result.hidden=!pick;
    if(pick) result.innerHTML=`<b>✿ ${t(pick[0],pick[1]+' · Great Luck')} ✿</b>${t(pick[2],pick[3])}`;
    q('.ny-actions a span').textContent=t('初日の出の待ち受けを保存','Save sunrise wallpaper');
    q('.ny-enlarge').hidden=api.song.failed;
    q('.ny-enlarge').textContent=modal.classList.contains('ny-watch')?t('ふたりに戻る','Back to stage'):t('PVを大きく','Watch PV');
    q('.ny-again').textContent=reduced?t('✧ 次の花火','✧ Next fireworks'):t('✧ お辞儀と花火をもう一度','✧ Replay greeting & fireworks');
    if(!q('.ny-actions img').hasAttribute('src')) q('.ny-actions img').src='assets/city/events/first-sun-small.webp';
  }
  function labels(seconds) {
    const happy=seconds<=0, final=seconds<=10&&!happy;
    button.classList.toggle('ny-overlap',seconds>86400);
    button.innerHTML=happy?t('✿ 新春おみくじ・花火','✿ Fortune & fireworks'):
      `${t('☾ 2027年まで','☾ Until 2027')} <b>${clock(seconds)}</b>`;
    modal.classList.toggle('ny-final',final);
    modal.classList.toggle('ny-happy',happy);
    q('.ny-close').ariaLabel=t('シティに戻る','Back to the city');
    q('h2').textContent=happy?t('あけましておめでとう！','Happy New Year!'):t('2027年まで、あと','Counting down to 2027');
    timer.textContent=happy?'2027':clock(seconds);
    q('small').textContent=happy?t('今年もよろしくなのじゃ！','Let’s hop into the new year!'):t('1月1日 午前0時　日本時間','JAN 1 ・ 00:00 JST');
    q('.ny-info').hidden=happy;
    q('.ny-info').innerHTML=t('ふたりと一緒に年越し！<br>午前0時に、袴姿で新年のごあいさつ。','Ring in the new year together!<br>At midnight, the two will bow in hakama.');
    q('.ny-gifts').hidden=!happy;
    const eve=q('.ny-eve');
    eve.hidden=happy||final||seconds>86400;
    if(!eve.hidden) eve.replaceChildren(giftLink(false));
    if(happy) gift();
  }
  function enter() {
    if(modal.open || !api.exploring || document.querySelector('dialog[open]')) return;
    api.disarm();
    priorSky=api.sky;
    api.setSky('night',false);
    document.body.classList.add('ny-view');
    modal.showModal();
    api.applyOffset();
    if(Date.now()>=api.midnight) start=Date.now();
    bowStart=undefined;
  }
  function leave() {
    if(priorSky===undefined) return;
    dismissed=lastSecond<=10;
    pair?.hide();
    screen.hide();
    modal.classList.remove('ny-watch');
    q('.ny-enlarge').setAttribute('aria-pressed','false');
    modal.close();
    document.body.classList.remove('ny-view');
    api.setSky(priorSky,false);priorSky=undefined;
    api.applyOffset();
    canvas.hidden=true;
    lastPaint=-1;
  }
  draw.onclick=()=>{
    if(Date.now()<api.midnight||draw.hidden)return;
    fortune=Math.floor(Math.random()*fortunes.length);
    window.MoonPass?.write(fortuneKey,fortune);gift();
  };
  button.onclick=enter;
  q('.ny-close').onclick=leave;
  modal.oncancel=e=>{e.preventDefault();leave();};
  q('.ny-enlarge').onclick=()=>{
    const wide=modal.classList.toggle('ny-watch');
    q('.ny-enlarge').setAttribute('aria-pressed',String(wide));
    screen.expand(wide);
    gift();
  };
  q('.ny-again').onclick=()=>{
    start=Date.now();bowStart=undefined;lastPaint=-1;
    variation=(variation+1)%6;
  };
  const language=()=>labels(lastSecond);
  document.addEventListener('moonians:languagechange',language);
  function update(now) {
    const seconds=Math.ceil((api.midnight-now)/1000);
    if(seconds<=86400&&!removeDecor) removeDecor=ornaments(api.scene,screen.stage);
    if(seconds>86400&&removeDecor) {removeDecor();removeDecor=null;}
    if(lastSecond!==Math.max(0,seconds)) {
      if(seconds<=0) { api.song.refresh(); start=api.midnight; }
      const change=seconds<=0 || !lastSecond || (seconds<=10)!==(lastSecond<=10)
        || (seconds<=86400)!==(lastSecond<=86400);
      lastSecond=Math.max(0,seconds);
      if(change) labels(lastSecond);
      else timer.textContent=button.querySelector('b').textContent=clock(seconds);
    }
    if(!dismissed&&seconds<=10&&seconds>-15&&!modal.open&&!document.hidden) enter();
  }
  lastSecond=Math.max(0,Math.ceil((api.midnight-Date.now())/1000));
  labels(lastSecond);
  return {
    get framing(){return modal.open;},
    cinema:screen,
    get greeting(){return screen.visible;},
    pose(still) {
      const now=Date.now();
      update(now);
      if(reduced!==still) {
        reduced=still;
        lastPaint=-1;
        if(!lastSecond) gift();
      }
      if(lastSecond<=120 || modal.open) preparePair(now);
      if(lastSecond>0 && lastSecond<=50) screen.prepare(modal.open && lastSecond<=25);
      if(!modal.open) return false;
      if(!lastSecond && pair){
        bowStart ??= now;
        pair.play((now-bowStart)/1000,still);
      } else pair?.hide();
      const {camera}=api;
      const distance=camera.aspect<.75?Math.max(4.3,2.16/camera.aspect):5.5;
      if(!lastSecond) screen.show(still,(now-bowStart)/1000);
      else {
        screen.hide();
        camera.position.set(0,1.68,distance);
        camera.lookAt(0,1.63,0);
      }
      const age=(now-start)/1000;
      canvas.hidden=lastSecond>0||!Number.isFinite(age)||(!still&&age>=13);
      if(!canvas.hidden) {
        const paint=still?innerWidth*100000+innerHeight:Math.floor(age*30);
        if(paint!==lastPaint || innerWidth!==lastWidth || innerHeight!==lastHeight) {
          lastWidth=innerWidth;lastHeight=innerHeight;
          fireworks(canvas,still?1.22+variation*1.44:age+.22);lastPaint=paint;
        }
      }
      return true;
    },
    dispose() {
      disposed=true;leave();pair?.dispose();screen.dispose();removeDecor?.();
      document.removeEventListener('moonians:languagechange',language);
      modal.remove();button.remove();style.remove();
    }
  };
}
