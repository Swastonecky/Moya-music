(()=>{
const box=$('playlists');let lists=[],openId=null,queue=null,adding=null,picking=false;
try{lists=JSON.parse(localStorage.getItem('playlists'))||[]}catch(e){}
const save=()=>{try{localStorage.setItem('playlists',JSON.stringify(lists))}catch(e){alert('Не удалось сохранить плейлист.')}};
const get=id=>lists.find(p=>p.id===id), songs=p=>p.ids.map(id=>tracks.find(t=>t.id===id)).filter(Boolean);
const head=t=>'<div class="greeting">ТВОИ ПОДБОРКИ</div><div class="headline">'+t+'</div>';
function draw(){const p=get(openId);
 if(!p){box.innerHTML=head('Плейлисты')+'<div class="search"><input id="plName" placeholder="Название плейлиста"><button class="primary" id="plCreate">Создать</button></div>'+lists.map(l=>'<div class="track" data-open="'+l.id+'"><div class="cover">♫</div><div class="track-info"><b>'+esc(l.name)+'</b><small>Треков: '+songs(l).length+'</small></div></div>').join('');return}
 const has=songs(p), rest=tracks.filter(t=>inLib(t)&&!p.ids.includes(t.id));
 box.innerHTML=head(esc(p.name))+'<div class="actions"><button class="secondary" id="plBack">← Назад</button><button class="primary" id="plLib">Из библиотеки</button><button class="primary" id="plFiles">Из файлов</button></div>'+
 (picking?'<div class="setting-card">'+(rest.map(t=>'<label class="pick"><input type="checkbox" value="'+esc(t.id)+'"> '+esc(t.title)+'</label>').join('')||'Все треки уже здесь.')+'<div class="actions"><button class="primary" id="plOk">Добавить выбранные</button></div></div>':'')+
 '<div id="plTracks"></div><div class="actions"><button class="secondary" id="plDelete">Удалить плейлист</button></div>';
 const el=$('plTracks');el.innerHTML=has.map(t=>row(t,tracks.indexOf(t),false,true)).join('')||'<div class="empty">Добавь сюда музыку.</div>';
 el.querySelectorAll('.track').forEach(r=>{const b=document.createElement('button');b.className='del';b.dataset.rm=r.dataset.id;b.setAttribute('aria-label','Убрать из плейлиста');b.innerHTML='<svg class="i" viewBox="0 0 24 24"><path class="s" d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>';r.append(b)})}
const redraw=()=>{draw();mark()};
window.renderPlaylists=draw;
window.isAdding=()=>!!get(adding);
window.inPlaylists=id=>lists.some(l=>l.ids.includes(id));
async function cleanup(ids){for(const id of ids){const t=tracks.find(x=>x.id===id);if(t&&!inLib(t)&&!window.inPlaylists(id)){await deleteTrack(id);history=history.filter(x=>x!==id);dropPlayer(id)}}await refresh()}
window.savePlOrder=ids=>{const p=get(openId);p.ids=ids;save();redraw()};
window.onImported=id=>{const p=get(adding);if(p&&!p.ids.includes(id)){p.ids.push(id);save()}};
$('addAudioBtn').addEventListener('click',()=>adding=null);
document.addEventListener('click',e=>{const t=e.target,p=get(openId),rm=t.closest('[data-rm]');
 if(rm){e.stopPropagation();p.ids=p.ids.filter(x=>x!==rm.dataset.rm);save();cleanup([rm.dataset.rm]);return}
 if(t.closest('[data-play]'))queue=t.closest('#plTracks')?openId:null;
 const o=t.closest('[data-open]');if(o){openId=o.dataset.open;picking=false;redraw();return}
 const id=t.closest('button')?.id;
 if(id==='plCreate'){const name=$('plName').value.trim();if(!name)return;openId=String(Date.now());lists.push({id:openId,name,ids:[]});save()}
 else if(id==='plBack')openId=null;
 else if(id==='plLib')picking=!picking;
 else if(id==='plFiles'){adding=openId;$('audioFiles').click();return}
 else if(id==='plOk'){box.querySelectorAll('.pick input:checked').forEach(c=>p.ids.push(c.value));picking=false;save()}
 else if(id==='plDelete'){if(!confirm('Удалить плейлист? Треки из раздела «Треки» не пропадут.'))return;lists=lists.filter(x=>x!==p);openId=null;save();cleanup(p.ids)}
 else return;
 redraw()},true);
let bags={},trail=[];try{bags=JSON.parse(localStorage.getItem('bags'))||{}}catch(e){}
const mine=()=>new Set(bags[queue||'lib']||[]),keep=s=>{bags[queue||'lib']=[...s];try{localStorage.setItem('bags',JSON.stringify(bags))}catch(e){}};
window.getQueue=()=>queue;window.setQueue=q=>queue=get(q)?q:null;
window.onPlayed=id=>{if(trail[trail.length-1]!==id)trail=[...trail,id].slice(-100);if(shuffleOn)keep(mine().add(id))};
function step(d){const p=get(queue),list=p?songs(p):tracks.filter(inLib),n=list.length;if(!n)return -1;let i=list.findIndex(t=>t.id===currentId),next=i+d;
 if(shuffleOn){const at=id=>tracks.findIndex(t=>t.id===id);
  if(d<0){if(trail[trail.length-1]===currentId)trail.pop();const id=trail[trail.length-1];return at(id??currentId)}
  let played=mine().add(currentId),left=list.filter(t=>!played.has(t.id));
  if(!left.length){played=new Set([currentId]);left=list.filter(t=>t.id!==currentId);keep(played)}
  return left.length?tracks.indexOf(left[Math.floor(Math.random()*left.length)]):at(currentId)}
 if(next<0||next>=n){if(repeatMode!==1)return -1;next=(next+n)%n}
 return tracks.indexOf(list[next])}
nextIndex=()=>step(1);prevIndex=()=>step(-1);
draw();
})();
