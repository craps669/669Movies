const $ = selector => document.querySelector(selector);
const LIVE_LIST = 'https://raw.githubusercontent.com/BuddyChewChew/app-m3u-generator/main/playlists/plutotv_fr.m3u';
const TMDB = 'https://image.tmdb.org/t/p/w342';
const cached = new Map();
const state = {tab:'films', limit:36, ticket:0};
let generation = 0;
let hlsLibrary;

function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
async function request(url, json=true, timeout=16000) {
  if(typeof url==='string' && url.startsWith('../data/'))url=new URL(url,import.meta.url);
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(), timeout);
  try {
    const response = await fetch(url,{signal:controller.signal});
    if (!response.ok) throw new Error('HTTP '+response.status);
    return await (json ? response.json() : response.text());
  } finally { clearTimeout(timer); }
}
function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function audioLanguage(raw) {
  const words = String(raw || '').toUpperCase().split(/[^A-Z]+/);
  const french = words.some(w=>['VF','VFQ','VFF','FRENCH','TRUEFRENCH','FR'].includes(w));
  const sub = words.includes('VOSTFR');
  return french && sub ? 'VF + VOSTFR' : french ? 'VF' : sub ? 'VOSTFR' : String(raw||'').replaceAll('_',' ');
}
function channels(raw) {
  let item;
  const list=[];
  for (const line of raw.split(/\r?\n/).map(x=>x.trim())) {
    if (line.startsWith('#EXTINF:')) {
      const field = key=>line.match(new RegExp(key+'="([^"]*)"'))?.[1] || '';
      const id=field('channel-id');
      item = /^[a-f0-9]{24}$/i.test(id) ? {name:field('tvg-name')||line.slice(line.lastIndexOf(',')+1),genre:field('group-title'),poster:field('tvg-logo'),id} : null;
    } else if (item && /^https:\/\//.test(line)) {
      list.push({...item,url:line,search:normalize(item.name+' '+item.genre)});item=null;
    }
  }
  return list;
}
async function loadTab(tab) {
  if (tab==='animes') {
    const rows=await request('../data/animes.json');
    return rows.map(x=>({...x,version:audioLanguage(x.version),anime:true,search:normalize(x.name)}));
  }
  if (tab==='tv') {
    const listings=await request('../data/direct-w.json');
    let live;
    try { live=channels(await request(LIVE_LIST,false,4500)); } catch {}
    if (!live?.length) live=channels(await request('../data/pluto-fr.m3u',false));
    const unique=new Map();
    for(const entry of [...listings,...live]){
      const key=normalize(entry.name);
      if(!unique.has(key))unique.set(key,{...entry,search:normalize(entry.name+' '+entry.genre)});
    }
    return [...unique.values()];
  }
  const [index,selection] = await Promise.all([request('../data/index.json'),request('../data/selection.json').catch(()=>({}))]);
  const parts=await Promise.all(index[tab].map(name=>request('../data/'+name)));
  const rows=parts.flat();
  if(tab==='films' && !rows.some(row=>row[0]==='10378'))rows.unshift(['10378','Big Buck Bunny','','2008','Muet','']);
  const order=new Map((selection[tab]||[]).map((id,i)=>[id,i]));
  return rows.map(([id,name,original,year,version,path])=>({
    id,name,year,version:audioLanguage(version),poster:path?TMDB+path:'',search:normalize(name+' '+original),
    rank:order.get(id)??10000,type:tab
  })).sort((a,b)=>a.rank-b.rank);
}
function getData(tab) {
  if (!cached.has(tab)) cached.set(tab,loadTab(tab).catch(err=>{cached.delete(tab);throw err;}));
  return cached.get(tab);
}
function card(item,tab) {
  const button=element('button',undefined,'card');
  const art=element('span',item.name.slice(0,1),'art');art.setAttribute('aria-hidden','true');
  if (item.poster && item.poster.startsWith('https://')) {
    const img=element('img');img.loading='lazy';img.alt='';img.src=item.poster;img.onerror=()=>img.remove();art.append(img);
  }
  button.append(art,element('strong',item.name),element('small',tab==='tv'?item.genre:[item.year,item.version].filter(Boolean).join(' · ')));
  button.onclick=()=>openPlayer(item,tab);
  return button;
}
const titles={films:'Les films',series:'Les séries',tv:'Les chaînes en direct',animes:'Les animés'};
async function render() {
  const tab=state.tab, version=++state.ticket;
  const text=$('#query').value, q=normalize(text);
  $('#heading').textContent=titles[tab];
  $('.hero').hidden = tab!=='films'||Boolean(text.trim());
  $('.vf').hidden = tab==='tv';
  $('#items').className='grid'+(tab==='tv'?' channels':'');
  $('#more').hidden=true;
  const node=$('#items');
  if (node.dataset.tab!==tab) {node.replaceChildren();$('#status').textContent='Chargement…';node.dataset.tab=tab;}
  try {
    const [data,registry]=await Promise.all([getData(tab),getRegistry()]);
    if (version!==state.ticket) return;
    const tokens=q.split(' ').filter(Boolean);
    const filtered=data.filter(x=>(!$('#available').checked || registry[(x.type||tab)+'/'+x.id]?.length) && tokens.every(t=>x.search.includes(t)) && (tab==='tv'||!$('#vf').checked||x.version.startsWith('VF')));
    const isPlayable=x=>Boolean(registry[(x.type||tab)+'/'+x.id]?.length);
    filtered.sort((a,b)=>Number(isPlayable(b))-Number(isPlayable(a)));
    const count=filtered.length;
    const label=tab==='tv'?'chaîne':'titre';
    $('#status').textContent=count ? count.toLocaleString('fr-FR')+' '+label+(count>1?'s':'') : $('#available').checked ? 'Aucun serveur sans pub disponible pour cette recherche.' : 'Aucun résultat pour cette recherche.';
    node.replaceChildren(...filtered.slice(0,state.limit).map(x=>card(x,tab)));
    $('#more').hidden=count<=state.limit;
  } catch {
    if(version!==state.ticket)return;
    const retry=element('button','Réessayer','secondary');retry.onclick=render;
    $('#status').textContent='Le catalogue est indisponible.';node.replaceChildren(retry);
  }
}
let stopPlayback=()=>{};
function clearMedia() {
  generation++;
  stopPlayback();
  stopPlayback=()=>{};
  $('#body').replaceChildren();
}
function hlsClass() {
  if(window.Hls)return Promise.resolve(window.Hls);
  if(!hlsLibrary) hlsLibrary=new Promise((resolve,reject)=>{
    const script=element('script');
    script.src='https://cdn.jsdelivr.net/npm/hls.js@1.6.13/dist/hls.min.js';
    script.crossOrigin='anonymous';script.integrity='sha384-z+tuLqMWl1/cPv7O+39RO0EURSNvorimpcCaMgeNwU+qFBx+AlUIl7jaAwg0cYil';
    script.onload=()=>resolve(window.Hls);script.onerror=()=>{hlsLibrary=null;reject(new Error('HLS'));};
    document.head.append(script);
  });
  return hlsLibrary;
}
async function openPlayer(item,tab) {
  clearMedia();
  const dialog=$('#player'), body=$('#body'), session=generation;
  const anime=tab==='animes'||item.anime;
  $('#playerTitle').textContent=item.name;
  $('#playerType').textContent=anime?'Animé':tab==='tv'?'Direct':tab==='series'?'Série':'Film';
  if(!dialog.open)dialog.showModal();
  const note=element('p','Recherche d’un serveur…','note');
  note.setAttribute('role','status');body.append(note);
  let sources;
  try {
    const registry=await getRegistry();
    sources=registry[(item.type||tab)+'/'+item.id]||[];
  } catch {
    if(session===generation)note.textContent='Impossible de charger la liste des serveurs.';
    return;
  }
  if(session!==generation)return;
  if(!sources.length){
    note.textContent='Lecture indisponible. Aucun serveur sans publicité pour le moment.';
    if(document.body.dataset.classic==='enabled' && ['films','series'].includes(item.type||tab) && /^\d+$/.test(item.id)){
      const legacy=element('a','Version classique (publicités possibles)','secondary');
      const dest=new URL('../classique/',import.meta.url);
      dest.search=new URLSearchParams({type:item.type||tab,id:item.id}).toString();
      legacy.href=dest.href;body.append(legacy);
    }
    return;
  }
  const controls=element('div',undefined,'player-actions'),label=element('label','Serveur'),select=element('select');
  const serverName=source=>'Serveur '+(anime?'A ':'')+source.number;
  select.setAttribute('aria-label','Serveur');
  select.add(new Option('Automatique','auto'));
  for(const source of sources)select.add(new Option(serverName(source),String(source.number)));
  label.append(select);controls.append(label);
  const surface=element('div');body.prepend(controls,surface);
  let attempt=0, release=()=>{};
  const cancel=()=>{attempt++;release();release=()=>{};surface.replaceChildren();};
  stopPlayback=cancel;
  const start=async(index)=>{
    cancel();const active=attempt,source=sources[index];
    const current=()=>session===generation&&active===attempt;
    const video=element('video');video.controls=true;video.playsInline=true;
    surface.replaceChildren(video);note.textContent='Chargement · '+serverName(source);
    let decoder,timer;
    release=()=>{
      clearTimeout(timer);video.onplaying=video.onerror=video.onloadedmetadata=null;
      if(decoder)decoder.destroy();
      video.pause();video.removeAttribute('src');video.load();
    };
    const fail=()=>{
      if(!current())return;
      if(select.value==='auto'&&index+1<sources.length){start(index+1);return;}
      cancel();note.textContent='Lecture indisponible sur '+serverName(source)+'.';
    };
    const play=()=>video.play().catch(err=>{
      if(!current())return;
      if(err.name==='NotAllowedError'){note.textContent='Appuie sur Lecture · '+serverName(source);}
      else if(err.name!=='AbortError')fail();
    });
    timer=setTimeout(fail,18000);
    video.onloadedmetadata=()=>{if(current())clearTimeout(timer);};
    video.onplaying=()=>{if(current()){clearTimeout(timer);note.textContent=serverName(source);}};
    video.onerror=fail;
    if(source.format==='hls'&&!video.canPlayType('application/vnd.apple.mpegurl')){
      try {
        const Hls=await hlsClass();if(!current())return;
        if(!Hls?.isSupported()){fail();return;}
        decoder=new Hls();decoder.on(Hls.Events.ERROR,(_,error)=>{if(error.fatal)fail();});
        decoder.on(Hls.Events.MANIFEST_PARSED,()=>{if(current())play();});
        decoder.loadSource(source.url);decoder.attachMedia(video);
      } catch {fail();}
    } else {video.src=source.url;play();}
  };
  select.onchange=()=>start(select.value==='auto'?0:sources.findIndex(s=>String(s.number)===select.value));
  start(0);
}
function getRegistry(){
  if(!cached.has('registry'))cached.set('registry',request('../data/servers.json').catch(error=>{cached.delete('registry');throw error;}));
  return cached.get('registry');
}
$('#close').onclick=()=>$('#player').close();$('#player').addEventListener('close',clearMedia);
$('#featured').onclick=()=>openPlayer({id:'10378',name:'Big Buck Bunny'},'films');
$('#filterForm').onsubmit=e=>{e.preventDefault();render();};
$('#available').onchange=()=>{state.limit=36;render();};
$('#query').oninput=()=>{state.limit=36;render();};$('#vf').onchange=()=>{state.limit=36;render();};
$('a.searchjump').onclick=e=>{e.preventDefault();$('#query').focus();};
$('#more').onclick=()=>{state.limit+=36;render();};
for(const button of document.querySelectorAll('nav button')){
  button.onclick=()=>{
    const old=state.tab;state.tab=button.dataset.tab;state.limit=36;
    for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b===button));
    if(!['films','series'].includes(old)||!['films','series'].includes(state.tab))$('#query').value='';
    const prompt=state.tab==='tv'?'Rechercher une chaîne':state.tab==='animes'?'Rechercher un animé':state.tab==='series'?'Rechercher une série':'Rechercher un film';
    $('#query').placeholder=prompt+'…';$('#queryLabel').textContent=prompt;render();
  };
}
render();
