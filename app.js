const $=id=>document.getElementById(id),audio=$('audio');
// Bind search immediately so later optional UI initialization cannot leave the button inert.
$('searchBtn').addEventListener('click',()=>{const status=$('status');status.textContent='Search started…';try{search()}catch(error){status.textContent='Search error: '+(error?.message||String(error))}});
$('query').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();$('searchBtn').click()}});let tracks=[],current=-1,repeat=0,shuffle=false,sleepHandle=null,db;
const DB='fahadify-audio',STORE='audio';
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2300)}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function fmt(n){if(!Number.isFinite(n))return'0:00';n=Math.max(0,Math.floor(n));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
function openDB(){return new Promise((ok,no)=>{let r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});r.onsuccess=()=>{db=r.result;ok(db)};r.onerror=()=>no(r.error)})}
function put(t){return new Promise((ok,no)=>{let x=db.transaction(STORE,'readwrite');x.objectStore(STORE).put(t);x.oncomplete=ok;x.onerror=()=>no(x.error)})}
function all(){return new Promise((ok,no)=>{let r=db.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
function row(t,i){return '<div class="trackrow"><div class="cover">♫</div><div class="info"><strong>'+esc(t.title)+'</strong><small>'+esc(t.artist||'Your library')+'</small></div><div class="actions"><button onclick="playIndex('+i+')">Play</button></div></div>'}
function render(){ $('libraryList').innerHTML=tracks.length?tracks.map(row).join(''):'<p class="hint">Your imported and saved music will appear here.</p>';let d=tracks.map((t,i)=>t.blob?row(t,i):'').filter(Boolean);$('downloadList').innerHTML=d.length?d.join(''):'<p class="hint">No offline tracks yet. Import your own audio or save a licensed recording.</p>'}
function playIndex(i){if(!tracks[i])return;current=i;let t=tracks[i];audio.src=t.blob?URL.createObjectURL(t.blob):t.url;audio.play().catch(()=>toast('Playback could not start. Tap Play again.'));$('nowTitle').textContent=t.title;$('nowArtist').textContent=t.artist||t.source||'Local audio';$('sourceLabel').textContent=t.blob?'Offline':(t.preview?'Preview':'Online')}
window.playIndex=playIndex;
function playTrack(t){let i=tracks.findIndex(x=>x.id===t.id);if(i<0){tracks.push(t);i=tracks.length-1;render()}playIndex(i)}
function add(t){tracks.push(t);render()}
$('playBtn').onclick=()=>{if(!audio.src){if(tracks.length)playIndex(0);return}audio.paused?audio.play():audio.pause()};
audio.onplay=()=>$('playBtn').textContent='Ⅱ';audio.onpause=()=>$('playBtn').textContent='▶';
audio.ontimeupdate=()=>{if(audio.duration){$('seek').value=audio.currentTime/audio.duration*1000;$('elapsed').textContent=fmt(audio.currentTime);$('total').textContent=fmt(audio.duration)}};
$('seek').oninput=e=>{if(audio.duration)audio.currentTime=Number(e.target.value)/1000*audio.duration};
function next(){if(!tracks.length)return;current=shuffle?Math.floor(Math.random()*tracks.length):(current+1)%tracks.length;playIndex(current)}
$('nextBtn').onclick=next;$('prevBtn').onclick=()=>{if(audio.currentTime>3){audio.currentTime=0;return}current=(current-1+tracks.length)%tracks.length;playIndex(current)};
audio.onended=()=>{if(repeat===1&&tracks.length>1){next()}else if(repeat===0&&current<tracks.length-1){next()}};
function syncRepeat(){audio.loop=repeat===2;$('repeatBtn').classList.toggle('on',repeat!==0);$('repeatBtn').textContent=repeat===2?'↻¹':'↻';$('repeatBtn').setAttribute('aria-label',['Repeat off','Repeat all','Repeat one'][repeat]);$('repeatLabel').textContent=['Repeat off','Repeat all','Repeat one'][repeat]}
syncRepeat();
$('repeatBtn').onclick=()=>{repeat=(repeat+1)%3;syncRepeat();toast(['Repeat off','Repeat all','Repeat one'][repeat])};
$('shuffleBtn').onclick=()=>{shuffle=!shuffle;$('shuffleBtn').classList.toggle('on',shuffle)};
$('timerBtn').onclick=()=>{let v=prompt('Stop playback after how many minutes? Enter 0 to cancel.','30');if(v===null)return;let n=Number(v);if(!Number.isFinite(n)||n<0){toast('Enter a valid number');return}clearTimeout(sleepHandle);if(!n){toast('Sleep timer cancelled');return}sleepHandle=setTimeout(()=>{audio.pause();toast('Sleep timer finished')},n*60000);toast('Sleep timer set for '+n+' minutes')};
$('importBtn').onclick=$('libraryImport').onclick=()=>$('fileInput').click();
$('fileInput').onchange=async e=>{for(let f of e.target.files){let t={id:crypto.randomUUID(),title:f.name.replace(/\.[^.]+$/,''),artist:'Imported file',blob:f,source:'Local'};await put(t);add(t)}toast('Music imported to your library');e.target.value=''};
$('saveBtn').onclick=async()=>{let t=tracks[current];if(!t){toast('Choose a track first');return}if(t.blob){toast('Already saved offline');return}if(t.preview||!t.downloadUrl){toast('Official catalogue previews cannot be downloaded here.');return}try{let r=await fetch(t.downloadUrl);if(!r.ok)throw Error();let saved={...t,id:crypto.randomUUID(),blob:await r.blob(),url:null,source:'Offline download'};await put(saved);add(saved);toast('Saved for offline listening')}catch(e){toast('Download unavailable for this recording')}};
function switchTab(tab){document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===tab))}
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
async function archiveFiles(id){let r=await fetch('https://archive.org/metadata/'+encodeURIComponent(id),{headers:{Accept:'application/json'}});if(!r.ok)throw Error('Archive metadata unavailable ('+r.status+')');let j=await r.json(),fs=Array.isArray(j.files)?j.files:[],audioFiles=fs.filter(f=>{if(!f.name||/_(meta|files)\.xml$|\.(xml|sqlite|torrent|jpg|jpeg|png|gif|txt|pdf|zip|7z|rar)$/i.test(f.name))return false;let name=/\.(mp3|m4a|aac|wav|ogg|opus|flac|aiff|wma)$/i.test(f.name),format=/(mp3|mpeg|audio|ogg|vorbis|flac|aac|wave|wav|m4a)/i.test(f.format||'');return name||format});if(!audioFiles.length)throw Error('This Archive item has no recognised audio file');audioFiles.sort((a,b)=>{let rank=f=>{let n=(f.name||'').toLowerCase(),fmt=(f.format||'').toLowerCase();return (/\.mp3$/.test(n)||/mp3/.test(fmt)?100:0)+(/\.m4a$|\.aac$/.test(n)?80:0)+(/\.ogg$|vorbis/.test(n+' '+fmt)?60:0)+(/\.flac$/.test(n)?40:0)+(/\.wav$/.test(n)?30:0)+(Number(f.size)>0?Math.min(10,Math.log10(Number(f.size))):0)};return rank(b)-rank(a)});return {file:audioFiles[0],meta:j.metadata||{},files:audioFiles}}
function archiveURL(id,name){return 'https://archive.org/download/'+encodeURIComponent(id)+'/'+name.split('/').map(encodeURIComponent).join('/')}
async function loadArchive(t){try{let x=await archiveFiles(t.identifier);t.url=archiveURL(t.identifier,x.file.name);t.downloadUrl=t.url;t.artist=t.artist||x.meta.creator||'Internet Archive';playTrack(t)}catch(e){toast(e.message==='This Archive item has no recognised audio file'?'This recording has no supported audio file':e.message&&e.message.startsWith('Archive metadata unavailable')?'Internet Archive is temporarily unavailable':'Could not find a playable file for this recording')}}
async function downloadArchive(t){try{let x=await archiveFiles(t.identifier),lic=(t.license||x.meta.licenseurl||'').toLowerCase();if(!/^https?:\/\/(creativecommons\.org|creativecommons\.org\.nz|creativecommons\.org\.au)/.test(lic)){toast('No recognised Creative Commons licence; download not enabled.');return}let r=await fetch(archiveURL(t.identifier,x.file.name));if(!r.ok)throw Error();let saved={...t,id:crypto.randomUUID(),blob:await r.blob(),url:null,downloadUrl:null,source:'Offline download'};await put(saved);add(saved);toast('Saved offline under its listed Creative Commons licence')}catch(e){toast('Could not download this recording')}}
const SEARCH_HISTORY_KEY='fahadify-search-history-v1';
function readSearchHistory(){try{let v=JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY)||'[]');return Array.isArray(v)?v.filter(x=>x&&typeof x.query==='string'):[]}catch(e){return[]}}
let searchHistory=readSearchHistory();
function saveSearchHistory(){try{localStorage.setItem(SEARCH_HISTORY_KEY,JSON.stringify(searchHistory))}catch(e){toast('Search history storage is full on this device')}}
function renderSearchHistory(){let box=$('searchHistory'),list=$('searchHistoryList');if(!box||!list)return;box.hidden=!searchHistory.length;list.innerHTML=searchHistory.map((x,i)=>'<div class="history-row"><button class="history-query" data-history-index="'+i+'" title="Search again"><span class="history-clock">◷</span><span>'+esc(x.query)+'</span></button><button class="history-remove" data-remove-index="'+i+'" aria-label="Remove search">×</button></div>').join('');list.querySelectorAll('[data-history-index]').forEach(b=>b.onclick=()=>{$('query').value=searchHistory[Number(b.dataset.historyIndex)].query;search()});list.querySelectorAll('[data-remove-index]').forEach(b=>b.onclick=()=>{searchHistory.splice(Number(b.dataset.removeIndex),1);saveSearchHistory();renderSearchHistory()})}
function rememberSearch(q){let key=q.trim().toLocaleLowerCase();searchHistory=searchHistory.filter(x=>x.query.toLocaleLowerCase()!==key);searchHistory.unshift({query:q.trim(),searchedAt:Date.now()});saveSearchHistory();renderSearchHistory()}
$('clearSearchHistory')?.addEventListener('click',()=>{if(!searchHistory.length)return;searchHistory=[];saveSearchHistory();renderSearchHistory();toast('Search history cleared')});
renderSearchHistory();
function searchTokens(q){return q.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').match(/[\p{L}\p{N}]+/gu)||[]}

function archiveSearchUrl(query,rows=40){const p=new URLSearchParams({q:query,rows:String(rows),page:'1',output:'json'});['identifier','title','creator','licenseurl','downloads','description','subject','date'].forEach(f=>p.append('fl[]',f));p.append('sort[]','downloads desc');return 'https://archive.org/advancedsearch.php?'+p.toString()}
async function archiveSearchRequest(query){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);try{const r=await fetch(archiveSearchUrl(query),{signal:controller.signal,headers:{Accept:'application/json'}});if(!r.ok)throw Error('Internet Archive returned HTTP '+r.status);const j=await r.json();if(j.error)throw Error(j.error);return {docs:j.response?.docs||[],total:Number(j.response?.numFound)||0}}catch(e){if(e.name==='AbortError')throw Error('Search timed out. Check your connection and try again.');throw e}finally{clearTimeout(timer)}}
function scoreArchiveResult(d,tokens,phrase){const title=(d.title||'').toLocaleLowerCase(),creator=(Array.isArray(d.creator)?d.creator.join(' '):(d.creator||'')).toLocaleLowerCase(),subject=(Array.isArray(d.subject)?d.subject.join(' '):(d.subject||'')).toLocaleLowerCase(),desc=(typeof d.description==='string'?d.description:Array.isArray(d.description)?d.description.join(' '):'').toLocaleLowerCase();let score=0;if(title.includes(phrase))score+=140;if(creator.includes(phrase))score+=130;if(subject.includes(phrase))score+=45;for(const token of tokens){if(title.includes(token))score+=24;if(creator.includes(token))score+=22;if(subject.includes(token))score+=8;if(desc.includes(token))score+=1}score+=Math.min(12,Math.log10(Math.max(0,Number(d.downloads)||0)+1)*2);return score}
async function search(){
 const q=$('query').value.trim();
 if(!q){$('status').textContent='Type a song or artist name first.';return}
 rememberSearch(q);$('searchBtn').disabled=true;$('status').textContent='Searching Apple’s official music catalogue…';$('results').innerHTML='';
 try{
  const url='https://itunes.apple.com/search?'+new URLSearchParams({term:q,entity:'song',limit:'30',country:'ES'});
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  let data;
  try{const response=await fetch(url,{signal:controller.signal});if(!response.ok)throw Error('Music catalogue returned HTTP '+response.status);data=await response.json()}finally{clearTimeout(timer)}
  const items=(data.results||[]).filter(x=>x.trackName&&x.artistName);
  if(!items.length){$('status').textContent='No official catalogue matches found. Try the exact song title or artist name.';return}
  $('status').textContent=items.length+' official catalogue matches. Play opens a short preview when Apple provides one; full songs are not hosted by Fahadify.';
  for(const item of items){
   const t={id:'apple-'+item.trackId,title:item.trackName,artist:item.artistName,album:item.collectionName||'',url:item.previewUrl||null,preview:true,source:'Apple Music preview',artwork:item.artworkUrl100||'',storeUrl:item.trackViewUrl||''};
   const el=document.createElement('div');el.className='result';
   el.innerHTML='<div class="cover">♫</div><div class="info"><strong>'+esc(t.title)+'</strong><small>'+esc(t.artist)+(t.album?' · '+esc(t.album):'')+'</small></div><div class="actions"><button type="button" '+(t.url?'':'disabled')+'>'+(t.url?'Preview':'Unavailable')+'</button></div>';
   const button=el.querySelector('button');button.onclick=()=>{if(!t.url){toast('No preview is available for this track.');return}playTrack(t)};
   $('results').append(el);
  }
 }catch(e){$('status').textContent=e.name==='AbortError'?'Music search timed out. Check your connection and try again.':'Official music search unavailable: '+(e.message||'Please try again.')}
 finally{$('searchBtn').disabled=false}
}

async function init(){try{await openDB();for(let t of await all())add(t)}catch(e){toast('Local storage unavailable in this browser')}if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js?v=11',{updateViaCache:'none'}).then(reg=>reg.update()).catch(()=>{})}init();