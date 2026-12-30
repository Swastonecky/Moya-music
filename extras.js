(()=>{
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const a=$('audio');history=read('history',[]);
// восстановление последнего трека
let ready=false,saved=0;const last=read('last',null);
const remember=()=>{if(ready&&currentId)write('last',{id:currentId,time:a.currentTime,queue:window.getQueue(),shuffle:shuffleOn,repeat:repeatMode})};
a.addEventListener('timeupdate',()=>{if(Date.now()-saved>3000){saved=Date.now();remember()}});
['play','pause','seeked'].forEach(e=>a.addEventListener(e,remember));
addEventListener('pagehide',remember);document.addEventListener('visibilitychange',remember);
const wait=setInterval(async()=>{if(!tracks.length)return;clearInterval(wait);
 if(last&&!currentId){shuffleOn=!!last.shuffle;repeatMode=last.repeat||0;updateModes();window.setQueue(last.queue);
  const i=tracks.findIndex(t=>t.id===last.id);if(i>=0){a.addEventListener('loadedmetadata',()=>{if(currentId===last.id)a.currentTime=last.time||0},{once:true});await play(i,false);if($('nowPlaying').classList.contains('active'))$('miniPlayer').classList.remove('show')}}
 ready=true},150);
setTimeout(()=>ready=true,4000);
// свайп от левого края
const np=$('nowPlaying');let x0=null,y0=0,dx=0;
np.addEventListener('touchstart',e=>{const t=e.touches[0];x0=t.clientX<30&&e.target.tagName!=='INPUT'?t.clientX:null;y0=t.clientY;dx=0;if(x0!==null)e.preventDefault()},{passive:false});
np.addEventListener('touchmove',e=>{if(x0===null)return;e.preventDefault();const t=e.touches[0];dx=Math.max(0,t.clientX-x0);np.style.transform='translateX('+dx+'px)'},{passive:false});
const end=()=>{if(x0===null)return;x0=null;np.style.transform='';if(dx>90)go(lastView)};
np.addEventListener('touchend',end);np.addEventListener('touchcancel',end);
// одинаковая громкость (MP3): меняется поле global_gain в кадрах, без перекодирования
const BR1=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],BR2=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
function shift(d,steps){let i=0,count=0;if(d[0]===73&&d[1]===68&&d[2]===51)i=10+d[6]*2097152+d[7]*16384+d[8]*128+d[9];
 const get=(p,n)=>{let v=0;for(let k=p;k<p+n;k++)v=v*2+((d[k>>3]>>(7-(k&7)))&1);return v};
 const put=(p,n,v)=>{for(let k=0;k<n;k++){const q=p+k,m=128>>(q&7);if((v>>(n-1-k))&1)d[q>>3]|=m;else d[q>>3]&=~m}};
 while(i+40<d.length){const v=(d[i+1]>>3)&3,br=d[i+2]>>4,sr=(d[i+2]>>2)&3;
  if(d[i]!==255||(d[i+1]&224)!==224||v===1||((d[i+1]>>1)&3)!==1||!br||br===15||sr===3){i++;continue}
  const one=v===3,rate=[44100,48000,32000][sr]/(one?1:v===2?2:4),len=Math.floor((one?144:72)*(one?BR1:BR2)[br]*1000/rate)+((d[i+2]>>1)&1);
  const mono=(d[i+3]>>6)===3,ch=mono?1:2,crc=!(d[i+1]&1),side=i+4+(crc?2:0);
  let p=side*8+(one?9+(mono?5:3)+4*ch:8+ch);
  for(let n=0;n<(one?2:1)*ch;n++,p+=one?59:63)if(get(p,12))put(p+21,8,Math.max(0,Math.min(255,get(p+21,8)+steps)));
  if(crc){let c=65535;const size=one?(mono?17:32):(mono?9:17);for(const b of [d[i+2],d[i+3],...d.subarray(side,side+size)])for(let k=7;k>=0;k--){const x=((c>>15)^(b>>k))&1;c=(c<<1)&65535;if(x)c^=0x8005}d[i+4]=c>>8;d[i+5]=c&255}
  count++;i+=len}
 return count}
async function measure(buf){const Ctx=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 const au=await new Promise((ok,no)=>new Ctx(1,1,44100).decodeAudioData(buf,ok,no));
 const c=au.getChannelData(0),step=Math.floor(au.sampleRate*.4);let peak=0,sum=0,n=0;
 for(let ch=0;ch<au.numberOfChannels;ch++)for(const s of au.getChannelData(ch))if(Math.abs(s)>peak)peak=Math.abs(s);
 for(let i=0;i+step<=c.length;i+=step){let e=0;for(let k=i;k<i+step;k++)e+=c[k]*c[k];e/=step;if(e>1e-5){sum+=e;n++}}
 if(!n)return 0;const db=Math.min(-14-10*Math.log10(sum/n),-20*Math.log10(peak));return Math.max(-8,Math.min(8,Math.round(db/1.5)))}
const card=document.createElement('div');card.className='setting-card';
card.innerHTML='<b>Одинаковая громкость</b><p>Выравнивает громкость MP3-треков. Не закрывай приложение, пока идёт обработка.</p><button class="secondary" id="loudBtn"></button><p id="loudStatus"></p>';
$('exportBtn').before(card);
let on=read('loud',false),busy=false;const failed=new Set();
const label=()=>$('loudBtn').textContent=on?'Выключить':'Включить';
async function run(){if(busy)return;busy=true;let n=0;
 for(;;){const t=tracks.find(x=>!failed.has(x.id)&&(x.steps===undefined)===on);if(!t)break;
  $('loudStatus').textContent=(on?'Обрабатываю: ':'Возвращаю: ')+t.title;
  try{const buf=await t.blob.arrayBuffer(),d=new Uint8Array(buf.slice(0)),mode=on;
   if(!shift(d,0))throw 0;const s=mode?await measure(buf):-t.steps;shift(d,s);
   const now=tracks.find(x=>x.id===t.id);if(!now)continue;
   const next={...now,blob:new Blob([d],{type:now.blob.type})};if(mode)next.steps=s;else delete next.steps;
   await saveTrack(next);const k=tracks.findIndex(x=>x.id===t.id);if(k>=0)tracks[k]=next;n++}
  catch(e){failed.add(t.id)}}
 busy=false;$('loudStatus').textContent='Готово: '+n+(failed.size?'. Пропущено (не MP3 или ошибка): '+failed.size:'')}
$('loudBtn').onclick=()=>{on=!on;write('loud',on);failed.clear();label();run()};
label();const oldRender=render;render=()=>{oldRender();if(on)run()};
})();
(()=>{
const a=$('audio'),s=document.createElement('input');s.type='range';s.id='miniSeek';s.min=0;s.max=100;s.step=0.1;s.value=0;s.setAttribute('aria-label','Перемотка');
document.querySelector('.mini-controls').before(s);let drag=false;
const show=()=>{if(!drag)s.value=a.duration?a.currentTime/a.duration*100:0};
['timeupdate','loadedmetadata','emptied','seeked'].forEach(e=>a.addEventListener(e,show));
// перемотка только горизонтальным движением пальца: обычное касание ничего не меняет
const hit=document.createElement('div');hit.id='seekHit';s.before(hit);hit.append(s);
let x0=null,from=0;
hit.onpointerdown=e=>{x0=e.clientX;from=Number(s.value);hit.setPointerCapture(e.pointerId)};
hit.onpointermove=e=>{if(x0===null)return;const dx=e.clientX-x0;if(!drag&&Math.abs(dx)<8)return;drag=true;s.value=Math.max(0,Math.min(100,from+dx/hit.clientWidth*100))};
hit.onpointerup=()=>{if(drag&&a.duration)a.currentTime=s.value/100*a.duration;x0=null;drag=false;show()};
hit.onpointercancel=()=>{x0=null;drag=false;show()};
const glow=()=>document.body.classList.toggle('sounding',!a.paused);
['play','pause','ended','emptied'].forEach(e=>a.addEventListener(e,glow));glow();
})();
(()=>{
const a=$('audio'),w=document.createElement('div');w.id='miniGlow';
document.querySelector('.mini-top').before(w);w.append(document.querySelector('.mini-top'),$('miniSeek'));
const cache=new Map(),Ctx=window.OfflineAudioContext||window.webkitOfflineAudioContext;
// громкость по отрезкам 0,05 с в децибелах; звук идёт мимо Web Audio, поэтому фон не страдает
async function envelope(t){const au=await new Promise(async(ok,no)=>new Ctx(1,1,22050).decodeAudioData(await t.blob.arrayBuffer(),ok,no));
 const c=au.getChannelData(0),step=Math.floor(au.sampleRate/20),db=[];
 for(let i=0;i<c.length;i+=step){let e=0;for(let k=i;k<Math.min(i+step,c.length);k++)e+=c[k]*c[k];db.push(10*Math.log10(e/step+1e-9))}
 const top=[...db].sort((x,y)=>x-y)[Math.floor(db.length*.97)];return db.map(v=>Math.max(0,Math.min(1,(v-top+20)/20)))}
let lv=.4,frame=0;
function tick(){const id=currentId,t=tracks.find(x=>x.id===id);
 if(t&&!cache.has(id)){cache.clear();cache.set(id,null);envelope(t).then(e=>{if(cache.has(id))cache.set(id,e)}).catch(()=>{})}
 const env=cache.get(id),goal=env?env[Math.floor(a.currentTime*20)]??0:.4;lv+=(goal-lv)*(goal>lv?.5:.15);
 document.querySelectorAll('.track.playing,#miniPlayer,#nowPlaying').forEach(el=>el.style.setProperty('--lv',lv.toFixed(3)));
 frame=a.paused?0:requestAnimationFrame(tick)}
a.addEventListener('play',()=>{if(!frame)frame=requestAnimationFrame(tick)});
})();
(()=>{
go('tracks');
const read=()=>{try{return localStorage.getItem('searchUrl')||''}catch(e){return''}};
const card=document.createElement('div');card.className='setting-card';
card.innerHTML='<b>Ссылка для поиска треков</b><p>Откроется по кнопке «Искать треки» на главной.</p><div class="search"><input id="searchUrl" type="url" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="https://…"></div>';
$('exportBtn').before(card);$('searchUrl').value=read();
$('searchUrl').oninput=e=>{try{localStorage.setItem('searchUrl',e.target.value.trim())}catch(err){}};
const box=document.createElement('div');box.className='actions';
box.innerHTML='<button class="primary" id="findBtn">Искать треки</button><button class="secondary" id="folderBtn">Добавить из patrick music</button><p class="subtle">В окне выбора открой «Загрузки» → patrick music и выбери все файлы. Уже добавленные пропустятся.</p>';
$('searchInput').closest('.view').querySelector('[data-go="tracks"]').parentElement.before(box);
$('findBtn').onclick=()=>{let u=read();if(!u){go('settings');$('searchUrl').focus();return}
 if(!/^https?:\/\//i.test(u))u='https://'+u;window.open(u,'_blank','noopener')};
let top=null;
$('folderBtn').onclick=()=>{$('addAudioBtn').click();top=Math.min(Date.now(),...tracks.map(pos))-1e6};
document.addEventListener('click',e=>{if(e.target.closest('#addAudioBtn,#plFiles'))top=null},true);
window.topOrder=()=>top===null?null:++top;
window.isDup=t=>top!==null&&tracks.some(x=>x.title===t.title&&x.blob.size===t.blob.size);
})();
(()=>{
const a=$('audio');let pausedAt=0;
try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}
// после долгой паузы iOS может «потерять» аудио: загружаем тот же трек заново с того же места
function reload(at){const t=tracks.find(x=>x.id===currentId);if(!t)return;const old=a.src;a.src=URL.createObjectURL(t.blob);URL.revokeObjectURL(old);
 a.addEventListener('loadedmetadata',()=>{a.currentTime=at},{once:true});a.load()}
async function resume(){const at=a.currentTime,stale=a.error||(pausedAt&&Date.now()-pausedAt>60000);
 if(stale)reload(at);
 try{await a.play()}catch(e){if(!stale){reload(at);try{await a.play()}catch(err){}}}}
const state=s=>{if('mediaSession'in navigator)navigator.mediaSession.playbackState=s};
a.addEventListener('pause',()=>{pausedAt=Date.now();state('paused')});
a.addEventListener('playing',()=>{pausedAt=0;state('playing');try{navigator.mediaSession.setActionHandler('play',resume)}catch(e){}});
$('playBtn').onclick=$('miniPlay').onclick=()=>{if(!a.src)return;if(a.paused)resume();else a.pause()};
})();
