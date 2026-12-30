const eve = Date.parse('2026-12-31T00:00:00+09:00');
const midnight = Date.parse('2027-01-01T00:00:00+09:00');
const end = Date.parse('2027-01-02T00:00:00+09:00');

export function giftLink(sunrise) {
  const en = document.documentElement.lang !== 'ja';
  const link = document.createElement('a');
  link.className = 'year-gift';
  link.translate = false;
  link.href = sunrise ? 'assets/city/events/first-sun.jpg' : 'assets/city/christmas/moon-gift.jpg';
  link.download = sunrise ? 'Moonians-2027.jpg' : 'Moonians-2026-thank-you.jpg';
  const image = document.createElement('img');
  image.alt = '';
  image.src = sunrise ? 'assets/city/events/first-sun-small.webp' : link.href;
  const copy = document.createElement('span');
  const note = document.createElement('small');
  note.textContent = sunrise
    ? (en ? 'JAN 1  ✦  Happy 2027!' : '元日限定 ✦ 今年もよろしくね！')
    : (en ? 'DEC 31  ✦  Thank you for 2026!' : '大晦日限定 ✦ 今年もありがとう！');
  copy.append(note, sunrise
    ? (en ? 'Save the sunrise wallpaper' : '初日の出の待ち受けを保存')
    : (en ? 'Save the Moon Gift wallpaper' : 'ふたりの待ち受けを保存'));
  link.append(image, copy);
  return link;
}

// Even browsers without WebGL can collect the gift. Recheck on tab restore.
let timer;
function refresh() {
  clearTimeout(timer);
  const now = Date.now();
  for (const host of document.querySelectorAll('#city-gate, #city-error')) {
    host.querySelector('.year-gift')?.remove();
    if (now >= eve && now < end) host.append(giftLink(now >= midnight));
  }
  const next = [eve, midnight, end].find(time => time > now);
  if (next) timer = setTimeout(refresh, Math.min(next-now, 2147483647));
}
refresh();
addEventListener('pageshow', refresh);
document.addEventListener('visibilitychange', refresh);
document.addEventListener('moonians:languagechange', refresh);
