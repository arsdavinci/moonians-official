// The six stamps also belong to the six sections of the original roadmap.
(() => {
  const spots = [
    ['world', 'roadmap', '月の街', 'City', 'planet'],
    ['characters', 'friends', '仲間たち', 'Friends', 'heart'],
    ['journal', 'music', '音楽', 'Music', 'note'],
    ['gallery', 'anime', 'アニメ', 'Anime', 'play'],
    ['history', 'activity', '活動の記録', 'History', 'star'],
    ['connect', 'sns', 'SNS', 'Social', 'mail']
  ];
  const valid = new Set(spots.map(([id]) => id));
  const memory = new Map();
  let persistent = true;
  function read(key) {
    try { return JSON.parse(localStorage.getItem('moonians.' + key)) ?? memory.get(key); }
    catch { persistent = false; return memory.get(key); }
  }
  function write(key, value) {
    memory.set(key, value);
    try { localStorage.setItem('moonians.' + key, JSON.stringify(value)); }
    catch { persistent = false; }
  }
  function visits() {
    const items = read('visits');
    return new Set(Array.isArray(items) ? items.filter(id => valid.has(id)) : []);
  }
  function add(id) {
    const seen = visits();
    if (valid.has(id) && !seen.has(id)) write('visits', [...seen, id]);
  }
  function title(count) {
    const ja = document.documentElement.lang === 'ja';
    const rank = count === 6 ? 3 : count >= 3 ? 2 : count ? 1 : 0;
    return (ja ? ['地球からの旅人','月の散歩人','星あつめの名人','ムーンシティ親善大使'] :
      ['Earth visitor','Moon walker','Star collector','Moon City ambassador'])[rank];
  }
  // Both passports offer the same files. Only the small preview is an image request.
  function wallpapers() {
    const ja = document.documentElement.lang === 'ja';
    const versions = [
      ['desktop', 'PC', '3840×2160'],
      ['wide', ja ? 'ワイド' : 'Ultrawide', '3440×1440'],
      ['phone', ja ? 'スマホ' : 'Phone', '1440×3120']
    ];
    return `<section class="moon-walls" translate="no">
      <div><img src="assets/city/events/moon-city-preview.webp" loading="lazy" width="560" height="315"
        alt="${ja ? 'ムーンタワーと花咲く大通り' : 'Moon Tower and the flower-lined boulevard'}">
        <strong>${ja ? '限定壁紙を保存' : 'Save wallpaper'}</strong></div>
      <div>${versions.map(([type, label, size]) => `<a href="assets/city/events/moon-city-${type}.jpg"
        download="Moon-City-${size.replace('×','x')}.jpg">
        <span>${label}</span><span>${size}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v13l-5-5m5 5 5-5M4 20h16"/></svg>
      </a>`).join('')}</div>
    </section>`;
  }
  const here = spots.find(([, page]) => location.pathname.endsWith('/' + page + '.html'));
  if (here) add(here[0]);
  window.MoonPass = {spots, read, write, visits, add, title, wallpapers, get persistent() { return persistent; }};
})();
