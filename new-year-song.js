export const midnight = Date.parse('2027-01-01T00:00:00+09:00');
export const jan2 = Date.parse('2027-01-02T00:00:00+09:00');
const jan8 = Date.parse('2027-01-08T00:00:00+09:00');
const warmup = midnight - 60000;
const title = '年明け早々めでたいで候';
const t = (ja,en) => document.documentElement.lang === 'ja' ? ja : en;

export function installSong(sound) {
  const normal = document.querySelector('#city-bgm');
  const gate = document.querySelector('#city-gate');
  const video = document.createElement('video');
  video.loop = video.playsInline = true;
  video.preload = 'none';
  video.className = 'ny-film';
  video.setAttribute('aria-hidden','true');
  video.hidden = true;
  document.body.append(video);
  // Outside the cinema dates, only stream the AAC track from the same PV.
  const song = new Audio();
  song.preload = 'none';
  song.src = 'assets/audio/new-year-pv.m4a';
  const network = navigator.connection;
  const low = network?.saveData || /2g|3g/.test(network?.effectiveType) || network?.downlink < 1.2;
  let size = low ? 240 : matchMedia('(pointer: coarse)').matches || innerWidth < 900 ? 360 : 540;
  let day, active = false, restoreQuiet = false, timer, media = normal, stalls = 0;
  let watching = false, paused = false, failed = false;
  const player = {
    refresh, video, prepare,
    get active() { return active; },
    get failed() { return failed; },
    watch(show) {
      watching = show;
      if (media !== video || sound.on) return;
      if (!show) video.pause();
      else if (!paused && !document.hidden) {
        video.muted = true;
        video.play().catch(() => {});
      }
    },
    attach(modal) { modal.append(control('stage')); render(); }
  };

  // The browser buffers a progressive MP4 with its index at the front.
  // Never wait for the entire film to download before starting playback.
  function prepare(buffer = true) {
    if (video.hasAttribute('src') || failed || document.hidden || Date.now()<warmup || Date.now()>=jan2) return;
    video.preload = buffer ? 'auto' : 'none';
    video.src = 'assets/city/events/new-year-' + size + '.mp4';
  }
  function selectSong(enable) {
    const next = !enable ? normal : day === 'loop' && !failed ? video : song;
    if (media === next) return;
    active = enable;
    media = next;
    if (media === video) {
      prepare(sound.on || watching);
    } else if (media === song) {
      song.loop = day === 'loop';
      song.currentTime = 0;
    }
    sound.useMedia(media);
    if (active) player.onStart?.();
    if (!active && (restoreQuiet || document.body.classList.contains('no-3d'))) sound.set(false, false);
    else sound.playMusic();
    restoreQuiet = false;
    render();
  }
  function recover() {
    if (!video.hasAttribute('src') || failed || Date.now()>=jan2) return;
    const position = video.currentTime;
    if (size !== 240) {
      size = 240;
      video.src = 'assets/city/events/new-year-240.mp4';
      video.currentTime = position;
      if (media === video) {
        if (sound.on) sound.playMusic();
        else player.watch(watching);
      }
    } else if (video.error) {
      failed = true;
      if (media === video) { selectSong(true); song.currentTime = position; }
    }
  }
  video.addEventListener('error',recover);
  video.addEventListener('waiting',() => {
    if (video.currentTime>0 && !video.seeking && ++stalls===3) recover();
  });
  function press(event) {
    refresh();
    const fallback = document.body.classList.contains('no-3d');
    if (day === 'eve') {
      sound.set(!sound.on);
      prepare();
    } else if (day === 'loop' || day === 'request') {
      if (active && !media.paused && !media.muted) {
        paused = true;
        if (day === 'loop') sound.set(false, !fallback);
        else selectSong(false);
      } else {
        paused = false;
        selectSong(true);
        if (event.currentTarget.parentElement === gate) {
          gate.requestSubmit(gate.querySelector('[value=on]'));
        } else {
          if (!sound.on && (day === 'request' || fallback)) restoreQuiet = true;
          if (media.error) media.load();
          sound.set(true, !restoreQuiet);
        }
      }
    }
    render();
  }

  function control(place) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ny-song';
    button.dataset.place = place;
    button.translate = false;
    button.innerHTML = '<i aria-hidden="true"></i><span><b></b><small></small></span>';
    button.onclick = press;
    return button;
  }
  document.querySelector('.city-top').append(control('town'));
  gate.append(control('gate'));

  function render() {
    const eve = day === 'eve';
    const playing = eve ? sound.on : active && !media.paused && !media.muted;
    const artist = t('DJらむね × ギャラクシーエクストリーム','DJ Ramune × Galaxy Extreme');
    for (const button of document.querySelectorAll('.ny-song')) {
      const place = button.dataset.place;
      button.hidden = !day || (eve && place !== 'stage') ||
        (place === 'gate' && day !== 'request');
      if (button.hidden) continue;
      const action = eve ? (playing ? t('音をオフ','Mute') : t('音をオン','Enable sound'))
        : playing ? (day === 'loop' ? t('一時停止','Pause') : t('停止','Stop'))
        : t('再生','Play');
      button.dataset.playing = +playing;
      button.querySelector('i').textContent = playing ? (day === 'request' ? '■' : 'Ⅱ') : '▶';
      button.querySelector('b').textContent = eve ? t('0時から新曲','New song at midnight') : title;
      button.querySelector('small').textContent = eve ? action :
        place === 'gate' ? t('新曲を聴きながら入る · 1/7まで','Enter with the song · Until Jan 7') : artist;
      button.title = action + ' · ' + title + ' / ' + artist;
      button.setAttribute('aria-label', place === 'gate' ? title + ' · ' + button.querySelector('small').textContent : button.title);
    }
  }

  function refresh() {
    clearTimeout(timer);
    const now = Date.now();
    const next = now < midnight ? 'eve' : now < jan2 ? 'loop' : now < jan8 ? 'request' : '';
    if (day !== next) {
      day = next;
      selectSong(day === 'loop');
      if (now >= jan2 && video.hasAttribute('src')) {
        video.removeAttribute('src'); video.load();
      }
      render();
    }
    if (sound.on || watching) prepare();
    if (watching && !sound.on) player.watch(true);
    const boundary = [warmup, midnight, jan2, jan8].find(time => time > now);
    if (boundary) timer = setTimeout(refresh, Math.min(boundary - now, 2147483647));
  }
  for (const track of [normal,video,song]) {
    track.addEventListener('play',render);
    track.addEventListener('pause',render);
    track.addEventListener('volumechange',render);
  }
  normal.addEventListener('play',() => prepare());
  song.addEventListener('ended', () => { if (media===song && !song.loop) selectSong(false); });
  song.addEventListener('error', () => { if (media===song && day==='request') selectSong(false); });
  document.addEventListener('moonians:languagechange', render);
  document.addEventListener('visibilitychange', refresh, true);
  addEventListener('pageshow', refresh, true);
  refresh();
  return player;
}
