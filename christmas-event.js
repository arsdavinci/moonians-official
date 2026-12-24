// Christmas week, 2026. All dates come from the same JST clock in city.js.
import {createShow} from './christmas-show.js?v=1';
import {photoStamps} from './christmas-photo.js?v=1';

const t = (ja, en) => document.documentElement.lang === 'ja' ? ja : en;
const dates = [
  ['毎日、月のガチャ','Daily moon capsule','サンタの袋から、きみだけの星をひとつ。毎日、日本時間の午前0時に次のカプセルが届くよ。','One surprise from Santa’s bag each day. A new capsule arrives at midnight in Japan.'],
  ['月の街の点灯式','Light up the city','星を飾ったタワーと夜空のオーロラ。25日は特別な花火が上がるよ。','The tower wears a star and the night sky glows. Look for special fireworks on Dec 25.'],
  ['空飛ぶサンタをつかまえろ！','Catch Santa!','金色の星をたどって、空を飛ぶソリをタップ！ サンタから壁紙をもらおう。','Follow the golden stars and tap the flying sleigh for a wallpaper.'],
  ['サンタの落とし物','Santa’s lost presents','広場をぐるっと見回して、星のついた箱を7個探そう。全部開けると、集合壁紙がもらえるよ。','Look around the plaza for seven starred boxes. Open them all for a secret group wallpaper.'],
  ['クリスマス写真館','Christmas photo studio','カメラに限定フレームが登場。スタンプは指で動かしてね。仲間の「一緒に撮る」からも使えるよ。','Drag the stickers to decorate your photo. Also available in Photo together.'],
  ['トナカイのパレード','Reindeer parade','トナカイらんぴょんとリースの車が行進。広場の雪だるまを3回タップすると…？','Spot Ranpyon’s antlers and the wreaths on the cars. Tap the snowman three times for a surprise.'],
  ['星降るフィナーレ','A sky full of wishes','7日間の最後に、月のみんなからきみへ。街を彩る星のショーは何度でも見られるよ。','A thank-you from the Moonians. Replay the final starlight show any time today.']
];
const cards = [
  ['pyon-santa','ぴょんぴー','Pyonpy','笑うと、おなかの中で星がひとつ生まれるんだじょ〜！','Every laugh puts one more star in your belly!'],
  ['ranpyon','らんぴょん','Ranpyon','ぴょんぴー、その袋、底に穴あいてるよ！','Pyonpy, there’s a hole in the bottom of that sack!'],
  ['kaguya','かぐや様','Kaguya','今夜の月明かりを、リボンで結んでおきました。','I tied a ribbon around tonight’s moonlight for you.'],
  ['ramune','DJらむね','DJ Ramune','雪を踏んだらキュッ、キュッ。ほら、もう踊ってる！','Crunch, crunch in the snow. Look, you’re already dancing!'],
  ['robot','ヤナビス','Yanavis','翻訳完了。ソリの鈴の音は「ありがとう」です。','Translation complete. The sleigh bells say “thank you.”'],
  ['pt','ピーティープティ','PT','いちばん小さな箱に、いちばん大きなハグを入れたよ。','I packed the biggest hug in the smallest box.'],
  ['luva','ルーヴァ','Za-Luva','三日月大使館から、きみに星の配達員の称号を贈ろう。','The Crescent Embassy names you an official star courier.']
];
const fortunes = [
  ['月のおみくじ・大吉','Moon fortune · Great luck','今日のラッキーカラーは金色。遠くの友達に一言送ってみよう。','Gold is your lucky colour. Send a hello to a faraway friend.'],
  ['月のおみくじ・雪うさぎ吉','Moon fortune · Snow bunny','あったかい飲み物でひと休み。いいひらめきが降ってくるかも。','Take a break with a warm drink. An idea might drift your way.'],
  ['ぴょんぴーの秘密','Pyonpy’s secret','サンタの袋には、ぶどうまんじゅう専用のポケットがあるんだじょ。','My Santa sack has a secret pocket just for grape buns.'],
  ['らんぴょんの秘密','Ranpyon’s secret','ソリの免許を取るとき、いちばん練習したのは縦列駐車なんだ。','The hardest part of my sleigh test? Parallel parking.'],
  ['クリスマスのことば','Christmas wishes','「会いに来たよ」のひとことが、ぼくのいちばん好きな贈り物。','“I came to see you” is my favourite gift.'],
  ['月のクリスマスカード','Moon Christmas card','きみのために、今夜の雪に星を混ぜておいたよ。','I mixed a few stars into tonight’s snow just for you.'],
  ['レア！金色ぴょんぴー','Rare! Golden Pyonpy','金の星をつかまえたじょ〜！ 今年いちばんの笑顔をきみに！','I caught a golden star! Here’s my biggest smile of the year.']
];
const walls = [
  ['santa',1,'雪の街のサンタ','Santa in the snow'],
  ['aurora',2,'オーロラの夜','Aurora night'],
  ['star-sleigh',3,'ふたりの宇宙ソリ','Space sleigh'],
  ['moon-party',4,'みんなでパーティー','The whole gang'],
  ['winter-parade',6,'トナカイらんぴょん','Reindeer Ranpyon']
];
const base = 'assets/city/christmas/';
const face = name => 'assets/city/faces/' + name + (['ranpyon','ramune','kaguya'].includes(name) ? '-city' : '') + '.jpg';
const action = (key, text, css = '') => `<button type="button" class="${css}" data-x="${key}">${text}</button>`;
const key = 'christmas.2026.';
const pass = window.MoonPass;
const read = name => pass.read(key + name);
const write = (name, value) => pass.write(key + name, value);
const hasGift = i => read('gift.' + i) === true;
const count = () => cards.filter((_, i) => hasGift(i)).length;

export function festival(api, props) {
  const host = document.createElement('div'), modal = document.createElement('dialog');
  host.className = 'xmas-dock';
  modal.className = 'xmas-book';
  modal.setAttribute('aria-labelledby', 'xmas-title');
  host.translate = modal.translate = false;
  host.innerHTML = action('open','') + action('visit','');
  const open = host.firstElementChild, visit = host.lastElementChild;
  visit.id = 'santa-visit';
  document.querySelector('.city-top').append(host);
  document.body.append(modal);
  let day = 0, selected = 1;
  const camera = photoStamps();
  const show = createShow(api, props, {hasGift, collect, catchSanta});
  const draw = () => read('draw.' + day);
  function labels() {
    open.innerHTML = `<span aria-hidden="true">🎁</span> ${t('クリスマス','Christmas')} <b>${day}/7</b>`;
    open.classList.toggle('fresh', draw() == null);
    visit.textContent = t('サンタに会う','Meet Santa');
    if (modal.open) home();
  }
  function page(title, html, back = true) {
    modal.innerHTML = `<header><small>MOONIANS  ✦  12.24 – 12.30</small>
      <h2 id="xmas-title">${title}</h2>
      <button type="button" data-x="close" aria-label="${t('閉じる','Close')}">×</button></header>
      <div class="x-body">${html}${back ? action('home',t('イベントに戻る','Back to events'),'x-back') : ''}</div>`;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    modal.querySelector('[data-x=close]').focus({preventScroll:true});
  }
  function home() {
    const row = dates[selected - 1], ready = selected <= day;
    const cover = selected>=6 && day>=6 ? 'winter-parade' : selected>=2 && day>=2 ? 'aurora' : 'santa';
    const play = ['draw','lights','sleigh','hunt','photo','parade','finale'][selected-1];
    const cta = [draw() == null ? t('無料でガチャを引く','Open today’s capsule') : t('今日の結果を見る','See today’s prize'),
      t('夜空を見上げる','See the night sky'),t('ソリを探す','Find Santa'),count()===7?t('集合壁紙を見る','See group wallpaper'):t('探しに行く','Start looking'),
      t('カメラを開く','Open camera'),t('雪だるまを探す','Find the snowman'),t('ショーを観る','Watch the show')][selected-1];
    const entries = dates.map((d,i) => `<button data-x="day-${i+1}" aria-pressed="${selected===i+1}" aria-label="12/${24+i} ${t(...d)}">
      ${24+i}<small>${i+1===day?t('今日','Now'):i+1<day?'✦':'…'}</small></button>`).join('');
    page(t('月のクリスマス','Moon Christmas'),`
      <div class="x-dates">${entries}</div>
      <article class="x-feature">
        <img alt="" src="${base}${cover}-small.webp">
        <div><small>DAY 0${selected}　/　12.${23+selected}</small><h3>${t(...row)}</h3>
          <p>${t(row[2],row[3])}</p></div>
      </article>
      ${ready?action(play,cta,'x-primary'):`<p>${t('12月'+(23+selected)+'日 午前0時（日本時間）から','Opens Dec '+(23+selected)+' at midnight JST')}</p>`}
      <div class="x-shortcuts">
        ${action('album','✧ '+t('限定壁紙','Wallpapers')+'　'+walls.filter(unlocked).length+'/5')}
        ${selected!==1?action('draw',draw()==null?t('今日の無料ガチャ','Daily capsule'):t('ガチャの結果','My prize')):''}
        ${day>=4?action('hunt',t('落とし物','Presents')+'　'+count()+'/7'):''}
      </div>
      <footer>${t('日付を押して、毎日の企画をチェック！','Tap a date to see what’s on.')}<br>
      ${t('12月30日まで毎日0時に追加（日本時間）','New each midnight through Dec 30 (JST)')}<br>
      ${pass.persistent?t('ガチャと集めた箱はこのブラウザに記録されます。','Prizes are saved in this browser.'):t('保存できないため、このページを閉じると記録が消えます。','Storage unavailable. Progress lasts until you leave.')}</footer>`,false);
  }
  function unlocked([id, start]) {
    return day >= start && (id !== 'moon-party' || count() === 7) && (id !== 'star-sleigh' || read('caught') === true);
  }
  function album() {
    page(t('クリスマスの待ち受け','Christmas wallpapers'), `<p>${t('画像を開いて長押し、または保存ボタンを使ってね。','Open and hold an image or use the save button.')}</p>
      <div class="x-album">${walls.map(w => {
        const [id,start,ja,en] = w, title = t(ja,en), file = base+id+'.jpg';
        if (!unlocked(w)) return `<div class="x-locked"><b>✧</b>${day<start?t('12/'+(23+start)+' に登場','Dec '+(23+start)):id==='moon-party'?t('箱を7個集めよう','Find all 7 boxes'):t('ソリをタップ','Catch Santa')}</div>`;
        return `<div><a href="${file}" target="_blank" rel="noopener"><img src="${base+id}-small.webp" alt="${title}"></a>
          <strong>${title}</strong><a download="Moonians-${id}.jpg" href="${file}">↓ ${t('保存','Save')}</a></div>`;
      }).join('')}</div>`);
  }
  function capsule() {
    const fresh = draw() == null;
    if (fresh) {
      const past = Array.from({length: day-1}, (_,i) => read('draw.'+(i+1)));
      const pool = fortunes.map((_,i)=>i).filter(i=>!past.includes(i) && i!==6);
      write('draw.'+day, !pool.length || (!past.includes(6) && Math.random()<.08) ? 6 : pool[Math.floor(Math.random()*pool.length)]);
      labels();
    }
    result(day, fresh);
  }
  function result(which, fresh = false) {
    const i = read('draw.'+which), f = fortunes[i];
    if (!Number.isInteger(i) || !f || which>day) return home();
    const history = Array.from({length:day},(_,k)=>k+1)
      .filter(n=>n!==which && Number.isInteger(read('draw.'+n)))
      .map(n=>action('past-'+n,'12/'+(n+23))).join('');
    const art = i===6 ? base+'gold.jpg' : i===5 ? base+'santa-small.webp' : face(cards[[2,5,0,1,3][i] ?? 0][0]);
    page(t('月ガチャ','Moon capsule')+'　12/'+(which+23),`<div class="x-card ${fresh?'x-pop':''}">
      <img src="${art}" alt=""><h3>${t(...f)}</h3><p>${t(f[2],f[3])}</p></div>
      ${i>=5?`<a class="x-primary" download href="${base+(i===6?'gold':'santa')}.jpg">↓ ${t('イラストを保存','Save illustration')}</a>`:''}
      <p>${day<7?t('次は日本時間の午前0時に引けるよ。','Come back at midnight JST.'):t('最後のガチャもありがとう！','Thanks for joining the final draw!')}</p>
      ${history?`<div class="x-shortcuts">${history}</div>`:''}
      ${action('album',t('限定壁紙を見る','See wallpapers'),'x-primary') }`);
  }
  function collect(i) {
    if (day < 4 || hasGift(i)) return;
    write('gift.'+i,true);
    show.sync();
    const [id,ja,en,msg,translation] = cards[i];
    page(t('星のプレゼント','Star present')+'　'+count()+'/7',`<div class="x-card x-pop"><img src="${face(id)}" alt="">
      <h3>${t(ja,en)}</h3><p>${t(msg,translation)}</p></div>
      ${count()===7?action('album',t('全員集合の壁紙を受け取る','Claim the group wallpaper'),'x-primary'):action('next',t('次の箱を探す','Find the next box'),'x-primary')}`);
  }
  function catchSanta() {
    if (day < 3) return;
    write('caught',true);
    page(t('見つかってしまったじょ〜！','You caught me!'),`<div class="x-card x-pop"><img src="${base}star-sleigh-small.webp" alt="">
      <p>${t('空の旅のおすそわけだじょ。','Take a piece of the night sky home!')}</p></div>
      ${action('album',t('宇宙ソリの壁紙を受け取る','Claim your sleigh wallpaper'),'x-primary')}`);
  }
  host.onclick = e => {
    if (!api.exploring) return;
    if (visit.contains(e.target)) api.visit();
    else { selected=day; home(); }
  };
  modal.onclick = e => {
    const command = e.target.closest('[data-x]')?.dataset.x;
    if (!command) return;
    if (command.startsWith('day-')) { selected=Number(command.slice(4)); home(); return; }
    if (command==='home') return home();
    if (command==='draw') return capsule();
    if (command.startsWith('past-')) return result(Number(command.slice(5)));
    if (command==='hunt' && count()===7) return album();
    if (command==='album') return album();
    modal.close();
    if (command==='photo' && day>=5) api.photo();
    else show.play(command);
  };
  document.addEventListener('moonians:languagechange',labels);
  return {
    setDay(value) {
      day=selected=value;
      show.setDay(value);
      labels();
    },
    update(dt) { show.update(dt, day, modal.open); },
    frame(bar) { if(day>=5) camera.mount(bar); },
    clearFrame: camera.clear,
    printFrame: camera.print,
    dispose() {
      camera.clear();
      show.dispose();
      modal.close(); modal.remove(); host.remove();
      document.removeEventListener('moonians:languagechange',labels);
    }
  };
}
