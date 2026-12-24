// The preview and the downloaded JPEG share one drawing routine in units of
// 1% of the shorter edge. Sticker centres are fractions of the whole picture.
const t = (ja,en) => document.documentElement.lang==='ja' ? ja : en;
function stamp(ctx, kind) {
  ctx.save();
  ctx.lineCap='round'; ctx.lineJoin='round';
  ctx.shadowColor='#470b4077'; ctx.shadowBlur=4;
  const disk = (x,y,r,color) => {
    ctx.fillStyle=color; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
  };
  if (kind==='hat') {
    ctx.fillStyle='#df1742'; ctx.beginPath(); ctx.moveTo(-10,5);
    ctx.quadraticCurveTo(-3,-16,12,-2); ctx.lineTo(5,-3); ctx.lineTo(9,5); ctx.fill();
    for(let i=-9;i<=9;i+=2) disk(i,4.4+i*.08,1.95,'#fff8e3');
    disk(11,-1,2.5,'white');
    ctx.font='5px sans-serif'; ctx.fillStyle='#ffdd79';ctx.fillText('★',-2,1);
  } else if (kind==='deer') {
    for(const sign of [-1,1]) {
      ctx.save();ctx.scale(sign,1);
      ctx.strokeStyle='#a8562e'; ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(5,5);ctx.lineTo(6,0);ctx.lineTo(10,-3);ctx.lineTo(10,-6);
      ctx.moveTo(6,0);ctx.lineTo(5,-5);ctx.moveTo(9,-2);ctx.lineTo(13,-3);ctx.stroke();
      disk(6,4,1.5,'#df1530');disk(8,4.7,1.4,'#ffcd53');ctx.restore();
    }
  } else {
    ctx.strokeStyle='#fffffb';ctx.lineWidth=.65;
    for (let i=0;i<6;i++) {
      ctx.rotate(Math.PI/3);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,6);
      ctx.moveTo(-1.5,4.9);ctx.lineTo(0,3.4);ctx.lineTo(1.5,4.9);ctx.stroke();
    }
    disk(0,0,1,'#aaf8ff');
  }
  ctx.restore();
}
export function photoStamps() {
  let preview, tools, bar, enabled, stickers=[];
  function print(ctx,w,h) {
    if (!preview || !enabled) return;
    ctx.save();
    ctx.strokeStyle='#ffefba';ctx.lineWidth=.7;ctx.strokeRect(1,1,w-2,h-2);
    ctx.lineWidth=1.5;ctx.setLineDash([2,2]);ctx.strokeStyle='#dc1945';ctx.strokeRect(.75,.75,w-1.5,h-1.5);
    ctx.setLineDash([]);ctx.textAlign='center';ctx.fillStyle='#92113b';
    ctx.beginPath();ctx.roundRect(w/2-33,h-12,66,10,4.5);ctx.fill();
    ctx.fillStyle='#fff3c3';ctx.font='italic bold 5px Georgia,serif';ctx.fillText('Merry Christmas 2026',w/2,h-5.35);
    for (const x of [7,w-7]) for(const y of [7,h-7]) {
      ctx.save();ctx.translate(x,y);ctx.scale(.64,.64);stamp(ctx,'snow');ctx.restore();
    }
    for(const item of stickers) {
      ctx.save();ctx.translate(item.x*w,item.y*h);stamp(ctx,item.kind);ctx.restore();
    }
    ctx.restore();
    return true;
  }
  function paint() {
    const w=preview.width=innerWidth, h=preview.height=innerHeight;
    const ctx=preview.getContext('2d'), u=Math.min(w,h)/100;
    ctx.scale(u,u);print(ctx,w/u,h/u);
    for (const s of stickers) {
      s.handle.hidden=!enabled;
      s.handle.style.left=s.x*100+'%';s.handle.style.top=s.y*100+'%';
    }
    tools.firstElementChild.textContent=enabled?t('枠あり','Frame on'):t('枠なし','Frame off');
  }
  function add(kind,label) {
    if(stickers.length>=10) stickers.shift().handle.remove();
    const handle=document.createElement('button'), item={kind,handle,x:.5,y:.3+.05*(stickers.length%6)};
    handle.type='button';handle.className='x-handle';handle.ariaLabel=label;
    handle.style.width=kind==='snow'?'14vmin':'25vmin';handle.style.height='16vmin';
    handle.onpointerdown=e=>handle.setPointerCapture(e.pointerId);
    function move(x,y) {
      item.x=Math.min(.95,Math.max(.05,x));item.y=Math.min(.95,Math.max(.05,y));paint();
    }
    handle.onpointermove=e=>{if(handle.hasPointerCapture(e.pointerId))move(e.clientX/innerWidth,e.clientY/innerHeight);};
    handle.onkeydown=e=>{
      const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(dir){e.preventDefault();move(item.x+dir[0]*.02,item.y+dir[1]*.02);}
    };
    bar.insertBefore(handle,tools);stickers.push(item);enabled=true;
  }
  function clear() {
    removeEventListener('resize',paint);
    for(const item of stickers) item.handle.remove();
    stickers=[];preview?.remove();tools?.remove();preview=tools=bar=null;
  }
  return {clear,print,mount(parent) {
    clear();bar=parent;enabled=true;
    preview=document.createElement('canvas');preview.className='x-frame';
    tools=document.createElement('div');tools.className='x-photo';
    for(const [kind,label] of [['frame',''],['snow',t('雪','Snow')],['hat',t('帽子','Hat')],['deer',t('ツノ','Antlers')],['undo',t('戻す','Undo')]]) {
      const btn=document.createElement('button');btn.type='button';btn.textContent=label;btn.dataset.stamp=kind;
      btn.onclick=()=>{
        if(kind==='frame') enabled=!enabled;
        else if(kind==='undo') stickers.pop()?.handle.remove();
        else add(kind,label);
        paint();
      };
      tools.append(btn);
    }
    bar.prepend(preview);bar.append(tools);addEventListener('resize',paint);paint();
  }};
}
