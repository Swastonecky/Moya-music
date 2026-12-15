const DB='personal-music-db', STORE='tracks', LIMIT=8*1024**3;
let db, tracks=[], current=-1, history=[];
const $=id=>document.getElementById(id);
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});r.onsuccess=()=>{db=r.result;res()};r.onerror=()=>rej(r.error)})}
function allTracks(){return new Promise((res,rej)=>{const r=db.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function saveTrack(t){return new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(t);tx.oncomplete=res;tx.onerror=()=>rej(tx.error)})}
function deleteTrack(id){return new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(id);tx.oncomplete=res;tx.onerror=()=>rej(tx.error)})}
function fmt(n){if(!Number.isFinite(n))return'0:00';return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')}
function used(){return tracks.reduce((s,t)=>s+(t.blob?.size||0),0)}
function size(n){return n>1024**3?(n/1024**3).toFixed(2)+' ГБ':(n/1024**2).toFixed(1)+' МБ'}
function render(){
 $('trackCount').textContent=tracks.length+' композиций';
 $('storageShort').textContent=size(used())+' / 8 ГБ';
 $('storageText').textContent=size(used())+' из 8 ГБ';
 $('storageBar').style.width=Math.min(100,used()/LIMIT*100)+'%';
 const rows=tracks.map((t,i)=>row(t,i)).join('')||'<div class="empty"><b>Пока здесь пусто</b>Добавь аудиофайлы, чтобы создать свою библиотеку.</div>';
 $('tracksList').innerHTML=rows;
 $('recentList').innerHTML=tracks.slice(-4).reverse().map(t=>row(t,tracks.indexOf(t))).join('')||'<div class="empty"><b>Музыка ещё не добавлена</b>Добавь свои аудиофайлы через раздел «Мои треки».</div>';
 $('savedList').innerHTML=rows;
 $('historyList').innerHTML=history.length?history.slice().reverse().map(id=>{const i=tracks.findIndex(t=>t.id===id);return i>=0?row(tracks[i],i):''}).join(''):'<div class="empty"><b>История пока пуста</b>Начни слушать музыку — последние треки появятся здесь.</div>';
}
function row(t,i){return `<div class="track"><div class="cover">♫</div><div class="track-info"><b>${esc(t.title)}</b><small>${esc(t.artist||'Неизвестный исполнитель')} · ${size(t.blob.size)}</small></div><button class="play-small" data-play="${i}">▶</button></div>`}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function refresh(){tracks=await allTracks();render()}
function go(id){document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id===id));document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x.dataset.go===id));if(id==='nowPlaying')$('miniPlayer').classList.remove('show');else if(current>=0)$('miniPlayer').classList.add('show')}
async function play(i){if(i<0||i>=tracks.length)return;current=i;const t=tracks[i];const a=$('audio');if(a.src)URL.revokeObjectURL(a.src);a.src=URL.createObjectURL(t.blob);$('npTitle').textContent=t.title;$('npArtist').textContent=t.artist||'Неизвестный исполнитель';$('miniTitle').textContent=t.title;$('miniArtist').textContent=t.artist||'Неизвестный исполнитель';$('miniPlayer').classList.add('show');history.push(t.id);history=history.slice(-100);go('nowPlaying');try{await a.play();$('playBtn').textContent='Ⅱ';$('miniPlay').textContent='Ⅱ'}catch(e){$('playBtn').textContent='▶'}}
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
  const name=f.name.replace(/\\.[^.]+$/,'');
  const t={id:(crypto.randomUUID?crypto.randomUUID():String(Date.now())+'-'+Math.random()),title:name,artist:'',blob:f,added:Date.now()};
  try{await saveTrack(t);added++;status.textContent='Добавлено: '+added+' из '+selected.length+'…'}
  catch(err){console.error(err);alert('Не удалось сохранить «'+f.name+'». Возможно, недостаточно свободного места в хранилище Safari.');break}
 }
 e.target.value='';
 await refresh();
 status.textContent=added?'Готово: добавлено файлов — '+added+(skipped?', пропущено неподдерживаемых — '+skipped:'')+'.':'Не удалось добавить файлы. Проверь формат и свободное место.';
});
document.addEventListener('click',e=>{const p=e.target.closest('[data-play]');if(p)play(Number(p.dataset.play));const g=e.target.closest('[data-go]');if(g)go(g.dataset.go)});
$('playBtn').onclick=$('miniPlay').onclick=async()=>{const a=$('audio');if(a.paused){await a.play();$('playBtn').textContent='Ⅱ';$('miniPlay').textContent='Ⅱ'}else{a.pause();$('playBtn').textContent='▶';$('miniPlay').textContent='▶'}};
$('openPlayer').onclick=()=>go('nowPlaying');$('backBtn').onclick=()=>go('tracks');
$('nextBtn').onclick=()=>play((current+1)%tracks.length);$('prevBtn').onclick=()=>play((current-1+tracks.length)%tracks.length);
$('audio').ontimeupdate=()=>{const a=$('audio');$('seek').value=a.duration?a.currentTime/a.duration*100:0;$('timeLabel').textContent=fmt(a.currentTime)+' / '+fmt(a.duration)};
$('seek').oninput=e=>{const a=$('audio');if(a.duration)a.currentTime=a.duration*e.target.value/100};
$('audio').onended=()=>play((current+1)%tracks.length);
$('searchInput').oninput=e=>{const q=e.target.value.toLowerCase();$('recentList').innerHTML=tracks.filter(t=>(t.title+' '+t.artist).toLowerCase().includes(q)).map(t=>row(t,tracks.indexOf(t))).join('')||'<div class="empty">Ничего не найдено</div>'};
$('sortBtn').onclick=()=>{tracks.sort((a,b)=>a.title.localeCompare(b.title,'ru'));render()};
$('exportBtn').onclick=()=>{const data=tracks.map(({id,title,artist,added,blob})=>({id,title,artist,added,bytes:blob.size}));const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='моя-музыкальная-библиотека.json';a.click();URL.revokeObjectURL(u)};
(async()=>{await openDB();await refresh();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})})();
