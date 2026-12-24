const DB='personal-music-db', STORE='tracks', LIMIT=8*1024**3;
let db, tracks=[], current=-1, history=[], shuffleOn=false, byName=false, currentId=null, lastView='tracks', repeatMode=0; // 0=off, 1=all, 2=one
const $=id=>document.getElementById(id);
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});r.onsuccess=()=>{db=r.result;res()};r.onerror=()=>rej(r.error)})}
function allTracks(){return new Promise((res,rej)=>{const r=db.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function saveTrack(t){return new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(t);tx.oncomplete=res;tx.onerror=()=>rej(tx.error)})}
function deleteTrack(id){return new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(id);tx.oncomplete=res;tx.onerror=()=>rej(tx.error)})}
function fmt(n){if(!Number.isFinite(n))return'0:00';return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')}
function used(){return tracks.reduce((s,t)=>s+(t.blob?.size||0),0)}
function size(n){return n>1024**3?(n/1024**3).toFixed(2)+' ГБ':(n/1024**2).toFixed(1)+' МБ'}
function render(){queueMicrotask(mark);
 $('trackCount').textContent=tracks.length+' композиций';
 $('storageShort').textContent=size(used())+' / 8 ГБ';
 $('storageText').textContent=size(used())+' из 8 ГБ';
 $('storageBar').style.width=Math.min(100,used()/LIMIT*100)+'%';
 const list=drag=>tracks.map((t,i)=>row(t,i,true,drag)).join('')||'<div class="empty"><b>Пока здесь пусто</b>Добавь аудиофайлы, чтобы создать свою библиотеку.</div>';
 $('tracksList').innerHTML=list(!byName);
 $('recentList').innerHTML=[...tracks].sort((a,b)=>b.added-a.added).slice(0,4).map(t=>row(t,tracks.indexOf(t))).join('')||'<div class="empty"><b>Музыка ещё не добавлена</b>Добавь свои аудиофайлы через раздел «Мои треки».</div>';
 $('savedList').innerHTML=list(false);
 $('historyList').innerHTML=history.length?history.slice().reverse().map(id=>{const i=tracks.findIndex(t=>t.id===id);return i>=0?row(tracks[i],i):''}).join(''):'<div class="empty"><b>История пока пуста</b>Начни слушать музыку — последние треки появятся здесь.</div>';
}
const PLAY='<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>', PAUSE='<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
const covers=new Map(), bytes=async(b,from,to)=>new Uint8Array(await b.slice(from,to).arrayBuffer());
const be=(d,i,n=4)=>{let v=0;for(let k=0;k<n;k++)v=v*256+d[i+k];return v}, safe=(d,i)=>d[i]*2097152+d[i+1]*16384+d[i+2]*128+d[i+3], str=(d,i,n)=>String.fromCharCode(...d.subarray(i,i+n));
const unsync=d=>d.filter((x,i)=>!(x===0&&d[i-1]===255));
const image=d=>d.length>8?new Blob([d],{type:d[0]===137?'image/png':'image/jpeg'}):null;
async function id3(b,h){const v=h[3];let d=await bytes(b,10,10+safe(h,6));if(v<4&&h[5]&128)d=unsync(d);
 let i=h[5]&64?(v===4?safe(d,0):be(d,0)+4):0;const head=v===2?6:10;
 while(i+head<d.length){const id=str(d,i,v===2?3:4),n=v===2?be(d,i+3,3):v===4?safe(d,i+4):be(d,i+4);if(!n)break;
  if(id==='APIC'||id==='PIC'){let f=d.subarray(i+head,i+head+n);if(v===4){if(d[i+9]&1)f=f.subarray(4);if(d[i+9]&2||h[5]&128)f=unsync(f)}
   const enc=f[0];let p=1;if(v===2)p=4;else{while(p<f.length&&f[p])p++;p++}p++;
   if(enc===1||enc===2){while(p+1<f.length&&(f[p]||f[p+1]))p+=2;p+=2}else{while(p<f.length&&f[p])p++;p++}
   return image(f.subarray(p))}
  i+=head+n}
 return null}
async function mp4(b,from,to,path){for(let i=from;i+8<=to;){const h=await bytes(b,i,i+16);let n=be(h,0),s=8;if(n===1){n=be(h,8,8);s=16}if(n===0)n=to-i;if(n<s)break;
  if(str(h,4,4)===path[0]){if(path[0]==='data')return image(await bytes(b,i+s+8,i+n));return mp4(b,i+s+(path[0]==='meta'?4:0),i+n,path.slice(1))}
  i+=n}
 return null}
function cover(t){if(!covers.has(t.id))covers.set(t.id,(async()=>{try{const h=await bytes(t.blob,0,12);let img=null;
  if(str(h,0,3)==='ID3')img=await id3(t.blob,h);else if(str(h,4,4)==='ftyp')img=await mp4(t.blob,0,t.blob.size,['moov','udta','meta','ilst','covr','data']);
  return img&&URL.createObjectURL(img)}catch(e){return null}})());return covers.get(t.id)}
function paint(el,url){el.innerHTML=url?'<img alt="" src="'+url+'">':'♫';const img=el.firstElementChild;if(img)img.onerror=()=>el.textContent='♫'}
function showCovers(){document.querySelectorAll('.track').forEach(async r=>{const t=tracks.find(x=>x.id===r.dataset.id);if(t){const u=await cover(t);if(u)paint(r.querySelector('.cover'),u)}})}
async function nowCover(t){const u=await cover(t);if(t.id!==currentId)return;paint($('bigCover'),u);paint(document.querySelector('.player .cover'),u);
 if('mediaSession'in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist||'Неизвестный исполнитель',artwork:[{src:u||new URL('icon-512.png',location.href).href}]})}
function mediaButtons(){if(!('mediaSession'in navigator))return;const a=$('audio');
 const set=(k,f)=>{try{navigator.mediaSession.setActionHandler(k,f)}catch(e){}};
 set('play',()=>a.play());set('pause',()=>a.pause());set('previoustrack',prevTrack);set('nexttrack',nextTrack);set('seekto',e=>{a.currentTime=e.seekTime});set('seekbackward',null);set('seekforward',null)}
function mark(){showCovers();const a=$('audio');document.querySelectorAll('.track').forEach(r=>{const on=r.dataset.id===currentId,b=r.querySelector('.play-small');r.classList.toggle('playing',on);b.innerHTML=on&&!a.paused?PAUSE:PLAY;b.setAttribute('aria-label',on&&!a.paused?'Пауза':'Воспроизвести')})}
function row(t,i,edit,drag){return `<div class="track" data-play="${i}" data-id="${esc(t.id)}">${drag?'<button class="handle" aria-label="Перетащить"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path class="s" d="M5 7h14M5 12h14M5 17h14"/></svg></button>':''}<div class="cover">♫</div><div class="track-info"><b>${esc(t.title)}</b><small>${esc(t.artist||'Неизвестный исполнитель')} · ${t.blob?size(t.blob.size):'по ссылке, нужен интернет'}</small></div><button class="play-small" aria-label="Воспроизвести">${PLAY}</button>${edit?'<button class="del" data-del="'+esc(t.id)+'" aria-label="Удалить"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path class="s" d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>':''}</div>`}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const pos=t=>t.order??t.added??0;
function arrange(){tracks.sort(byName?(a,b)=>a.title.localeCompare(b.title,'ru'):(a,b)=>pos(a)-pos(b));current=tracks.findIndex(t=>t.id===currentId)}
async function refresh(){tracks=await allTracks();arrange();render()}
function go(id){if(id==='history')render();const v=document.querySelector('.view.active').id;if(v!=='nowPlaying')lastView=v;document.body.classList.toggle('np-open',id==='nowPlaying');document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id===id));document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x.dataset.go===(id==='nowPlaying'?lastView:id)));if(id==='nowPlaying')$('miniPlayer').classList.remove('show');else if(current>=0)$('miniPlayer').classList.add('show')}
function updateModes(){const r=['Повтор: выкл.','Повтор: все','Повтор: один'];$('npShuffleBtn').classList.toggle('active',shuffleOn);$('miniShuffle').classList.toggle('active',shuffleOn);$('npShuffleBtn').querySelector('span').textContent=shuffleOn?'Перемешивание: вкл.':'Перемешать';$('npRepeatBtn').querySelector('span').textContent=r[repeatMode];$('miniRepeat').dataset.one=repeatMode===2?'1':'';$('npRepeatBtn').classList.toggle('active',repeatMode!==0);$('miniRepeat').classList.toggle('active',repeatMode!==0)}
function nextIndex(){if(!tracks.length)return -1;if(shuffleOn){if(tracks.length===1)return current;let n=current;while(n===current)n=Math.floor(Math.random()*tracks.length);return n}if(current<tracks.length-1)return current+1;return repeatMode===1?0:-1}
function prevIndex(){if(!tracks.length)return -1;if(shuffleOn){if(tracks.length===1)return current;let n=current;while(n===current)n=Math.floor(Math.random()*tracks.length);return n}return current>0?current-1:(repeatMode===1?tracks.length-1:-1)}
function nextTrack(){const n=nextIndex();if(n>=0)play(n);else $('audio').pause()}
function prevTrack(){const a=$('audio');if(a.currentTime>3){a.currentTime=0;return}const n=prevIndex();if(n>=0)play(n)}
function toggleShuffle(){shuffleOn=!shuffleOn;updateModes()}
function cycleRepeat(){repeatMode=(repeatMode+1)%3;updateModes()}
async function play(i){if(i<0||i>=tracks.length)return;current=i;const t=tracks[i];currentId=t.id;const a=$('audio');if(a.src.startsWith('blob:'))URL.revokeObjectURL(a.src);a.src=t.blob?URL.createObjectURL(t.blob):t.url;$('npTitle').textContent=t.title;$('npArtist').textContent=t.artist||'Неизвестный исполнитель';$('miniTitle').textContent=t.title;$('miniArtist').textContent=t.artist||'Неизвестный исполнитель';$('miniPlayer').classList.add('show');history.push(t.id);history=history.slice(-100);nowCover(t);try{await a.play()}catch(e){setIcon()}}
$('addAudioBtn').addEventListener('click',()=>{$('audioFiles').click()});
$('audioFiles').addEventListener('change',async e=>{
 const selected=Array.from(e.target.files||[]);
 if(!selected.length)return;
 const status=$('importStatus');status.textContent='Добавление файлов: 0 из '+selected.length+'…';
 let added=0, skipped=0;
 for(const f of selected){
  const ext=(f.name.split('.').pop()||'').toLowerCase();
  const allowed=['mp3','m4a','aac','wav','aiff','aif','caf','flac','ogg'];
  if(!(f.type.startsWith('audio/')||allowed.includes(ext))){skipped++;continue}
  if(used()+f.size>LIMIT){alert('Достигнут лимит 8 ГБ. Освободи место перед добавлением новых файлов.');break}
  const name=f.name.replace(/\.[^.]+$/,'');
  const t={id:(crypto.randomUUID?crypto.randomUUID():String(Date.now())+'-'+Math.random()),title:name,artist:'',blob:f,added:Date.now(),order:tracks.reduce((m,x)=>Math.max(m,pos(x)),Date.now())+1};
  try{await saveTrack(t);tracks.push(t);added++;status.textContent='Добавлено: '+added+' из '+selected.length+'…'}
  catch(err){console.error(err);alert('Не удалось сохранить «'+f.name+'». Возможно, недостаточно свободного места в хранилище Safari.');break}
 }
 e.target.value='';
 await refresh();
 status.textContent=added?'Готово: добавлено файлов — '+added+(skipped?', пропущено неподдерживаемых — '+skipped:'')+'.':'Не удалось добавить файлы. Проверь формат и свободное место.';
});
function setIcon(){const a=$('audio');$('playBtn').innerHTML=$('miniPlay').innerHTML=a.paused?PLAY:PAUSE;mark()}
$('audio').onplay=$('audio').onpause=setIcon;$('audio').onplaying=mediaButtons;
async function removeTrack(id){const t=tracks.find(x=>x.id===id);if(!t||!confirm('Удалить «'+t.title+'» из библиотеки?'))return;await deleteTrack(id);history=history.filter(x=>x!==id);
 if(id===currentId){const a=$('audio');a.pause();URL.revokeObjectURL(a.src);a.removeAttribute('src');a.load();currentId=null;$('miniPlayer').classList.remove('show')}
 await refresh()}
document.addEventListener('click',e=>{const d=e.target.closest('[data-del]');if(d)return removeTrack(d.dataset.del);if(e.target.closest('.handle'))return;const p=e.target.closest('[data-play]');if(p){if(p.dataset.id===currentId)$('playBtn').click();else play(Number(p.dataset.play))}const g=e.target.closest('[data-go]');if(g)go(g.dataset.go)});
document.addEventListener('pointerdown',e=>{const h=e.target.closest('.handle');if(!h)return;e.preventDefault();const el=h.closest('.track'),box=el.parentNode;el.classList.add('dragging');
 const move=ev=>{const y=ev.clientY;if(y<80)scrollBy(0,-12);else if(y>innerHeight-180)scrollBy(0,12);const next=[...box.children].find(x=>{if(x===el)return false;const r=x.getBoundingClientRect();return y<r.top+r.height/2});if(next!==el.nextElementSibling)box.insertBefore(el,next||null)};
 const end=async()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',end);removeEventListener('pointercancel',end);
  const ids=[...box.children].map(x=>x.dataset.id);tracks.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));tracks.forEach((t,i)=>t.order=i);arrange();render();
  try{for(const t of tracks)await saveTrack(t)}catch(err){alert('Не удалось сохранить порядок треков.')}};
 addEventListener('pointermove',move);addEventListener('pointerup',end);addEventListener('pointercancel',end)});
$('playBtn').onclick=$('miniPlay').onclick=async()=>{const a=$('audio');if(!a.src)return;if(a.paused)await a.play();else a.pause()};
document.querySelector('.mini-top').onclick=()=>go('nowPlaying');$('backBtn').onclick=()=>go(lastView);
$('nextBtn').onclick=$('miniNext').onclick=nextTrack;$('prevBtn').onclick=$('miniPrev').onclick=prevTrack;
$('npShuffleBtn').onclick=$('miniShuffle').onclick=toggleShuffle;$('npRepeatBtn').onclick=$('miniRepeat').onclick=cycleRepeat;updateModes();
$('audio').ontimeupdate=()=>{const a=$('audio');$('seek').value=a.duration?a.currentTime/a.duration*100:0;$('timeLabel').textContent=fmt(a.currentTime)+' / '+fmt(a.duration)};
$('seek').oninput=e=>{const a=$('audio');if(a.duration)a.currentTime=a.duration*e.target.value/100};
$('audio').onended=()=>{if(repeatMode===2){$('audio').currentTime=0;$('audio').play()}else nextTrack()};
$('searchInput').oninput=e=>{queueMicrotask(mark);const q=e.target.value.toLowerCase();$('recentList').innerHTML=tracks.filter(t=>(t.title+' '+t.artist).toLowerCase().includes(q)).map(t=>row(t,tracks.indexOf(t))).join('')||'<div class="empty">Ничего не найдено</div>'};
$('sortBtn').onclick=()=>{byName=!byName;$('sortBtn').textContent=byName?'Мой порядок':'По названию';arrange();render()};
$('exportBtn').onclick=()=>{const data=tracks.map(({id,title,artist,added,blob,url})=>({id,title,artist,added,url,bytes:blob?.size||0}));const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='моя-музыкальная-библиотека.json';a.click();URL.revokeObjectURL(u)};
// Добавление по ссылке
const AUDIO_RE=/\.(mp3|m4a|aac|wav|aiff?|caf|flac|ogg)$/i;
const isAudio=u=>AUDIO_RE.test(new URL(u).pathname);
function nameFrom(u){const p=new URL(u).pathname.split('/').pop()||'Песня';try{return decodeURIComponent(p).replace(AUDIO_RE,'')}catch(e){return p.replace(AUDIO_RE,'')}}
const canPlay=u=>new Promise(res=>{const a=new Audio();const done=v=>{clearTimeout(timer);a.removeAttribute('src');a.load();res(v)};const timer=setTimeout(()=>done(false),10000);a.preload='metadata';a.onloadedmetadata=()=>done(true);a.onerror=()=>done(false);a.src=u});
const say=s=>$('linkStatus').textContent=s;
async function store(url,title,blob){
 if(blob&&used()+blob.size>LIMIT){say('Достигнут лимит 8 ГБ.');return}
 const t={id:(crypto.randomUUID?crypto.randomUUID():String(Date.now())+'-'+Math.random()),title,artist:'',url,added:Date.now(),order:tracks.reduce((m,x)=>Math.max(m,pos(x)),Date.now())+1};
 if(blob)t.blob=blob;
 try{await saveTrack(t)}catch(e){say('Не удалось сохранить: проверь свободное место.');return}
 await refresh();say(blob?'«'+title+'» сохранена, играет без интернета.':'«'+title+'» добавлена ссылкой, для неё нужен интернет.')}
async function addSong(url,title){
 if(tracks.some(t=>t.url===url)){say('Эта песня уже есть в библиотеке.');return}
 say('Загрузка…');
 try{const r=await fetch(url);const type=r.headers.get('content-type')||'';
  if(!r.ok||!(type.startsWith('audio/')||(isAudio(url)&&!type.includes('text/html'))))throw new Error('not audio');
  await store(url,title,await r.blob())}
 catch(e){if(await canPlay(url))await store(url,title);else say('Не удалось открыть эту песню. Возможно, сайт запрещает доступ.')}}
function showFound(list){const box=$('linkResults');box.innerHTML='';$('foundSearch').value='';$('foundSearchBox').style.display=list.length?'flex':'none';$('foundSearchBox').hidden=!list.length;
 for(const [url,title] of list){const b=document.createElement('button');b.type='button';b.className='secondary';b.style.cssText='display:block;width:100%;text-align:left;margin:6px 0';b.textContent='＋ '+title;b.onclick=async()=>{b.disabled=true;await addSong(url,title);b.disabled=false};box.appendChild(b)}}
async function findSongs(){
 let url;try{url=new URL($('linkInput').value.trim())}catch(e){say('Вставь полную ссылку, начиная с https://');return}
 if(url.protocol!=='https:'){say('Нужна ссылка, начинающаяся с https://');return}
 showFound([]);
 if(isAudio(url.href))return addSong(url.href,nameFrom(url.href));
 say('Ищу песни на странице…');
 try{const r=await fetch(url.href);if(!r.ok)throw new Error(r.status);
  if((r.headers.get('content-type')||'').startsWith('audio/'))return addSong(url.href,nameFrom(url.href));
  const doc=new DOMParser().parseFromString(await r.text(),'text/html'),found=new Map();
  doc.querySelectorAll('a[href],audio[src],source[src]').forEach(el=>{try{const u=new URL(el.getAttribute('href')||el.getAttribute('src'),r.url);if(u.protocol==='https:'&&isAudio(u.href))found.set(u.href,nameFrom(u.href))}catch(e){}});
  showFound([...found]);say(found.size?'Найдено песен: '+found.size+'. Нажми, чтобы добавить.':'На странице нет прямых ссылок на аудиофайлы.')}
 catch(e){say('Сайт не даёт приложению прочитать страницу. Вставь прямую ссылку на файл или скачай песню и добавь её как файл.')}}
$('foundSearch').oninput=e=>{const q=e.target.value.trim().toLowerCase();for(const b of $('linkResults').children)b.style.display=b.textContent.toLowerCase().includes(q)?'block':'none'};
$('linkBtn').onclick=findSongs;$('linkInput').onkeydown=e=>{if(e.key==='Enter')findSongs()};
(async()=>{await openDB();await refresh();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})})();
