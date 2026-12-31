export const midnight = Date.parse('2027-01-01T00:00:00+09:00');
export const jan2 = Date.parse('2027-01-02T00:00:00+09:00');
const jan8 = Date.parse('2027-01-08T00:00:00+09:00');
const warmup = midnight - 60000;
const src = 'assets/audio/new-year-2027.mp3';
const title = '年明け早々めでたいで候';
const t = (ja,en) => document.documentElement.lang === 'ja' ? ja : en;

export function installSong(sound) {
  // Keep using the same media element that was enabled at the city gate.
  const audio = document.querySelector('#city-bgm'), normal = audio.src;
  const gate = document.querySelector('#city-gate');
  let day, active = false, restoreQuiet = false, timer, cached, loading = false;
  const player = {
    refresh,
    get active() { return active; },
    attach(modal) { modal.append(control('stage')); render(); }
  };

  // Warm the entire file only for visitors counting down with sound.
  // If it isn't ready in time, stream directly without waiting for the fetch.
  async function prepare() {
    if (loading || cached || !sound.on || document.hidden ||
        Date.now() < warmup || Date.now() >= midnight) return;
    loading = true;
    try {
      const response = await fetch(src);
      if (response.ok) {
        const data = await response.blob();
        if (Date.now() < midnight) cached = URL.createObjectURL(data);
      }
    } catch { /* The normal media request will retry at midnight. */ }
    finally { loading = false; }
  }

  function selectSong(enable) {
    if (active === enable) return;
    active = enable;
    audio.pause();
    audio.loop = !active || day === 'loop';
    audio.src = active ? cached || src : normal;
    if (active) player.onStart?.();
    if (!active && (restoreQuiet || document.body.classList.contains('no-3d'))) sound.set(false, false);
    else sound.playMusic();
    restoreQuiet = false;
    render();
  }

  function press(event) {
    refresh();
    const fallback = document.body.classList.contains('no-3d');
    if (day === 'eve') {
      sound.set(!sound.on);
      prepare();
    } else if (day === 'loop' || day === 'request') {
      if (active && !audio.paused) {
        if (day === 'loop') sound.set(false, !fallback);
        else selectSong(false);
      } else {
        selectSong(true);
        if (event.currentTarget.parentElement === gate) {
          gate.requestSubmit(gate.querySelector('[value=on]'));
        } else {
          if (!sound.on && (day === 'request' || fallback)) restoreQuiet = true;
          if (audio.error) audio.load();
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
    const playing = eve ? sound.on : active && !audio.paused;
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
      if (cached && day !== 'loop') { URL.revokeObjectURL(cached); cached = null; }
      render();
    }
    prepare();
    const boundary = [warmup, midnight, jan2, jan8].find(time => time > now);
    if (boundary) timer = setTimeout(refresh, Math.min(boundary - now, 2147483647));
  }
  audio.addEventListener('play', () => { prepare(); render(); });
  audio.addEventListener('pause', render);
  audio.addEventListener('ended', () => { if (active && !audio.loop) selectSong(false); });
  audio.addEventListener('error', () => {
    if (!active) return;
    if (day === 'request') selectSong(false);
    else { audio.pause(); render(); }
  });
  document.addEventListener('moonians:languagechange', render);
  document.addEventListener('visibilitychange', refresh, true);
  addEventListener('pageshow', refresh, true);
  refresh();
  return player;
}
