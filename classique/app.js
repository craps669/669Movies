const $ = selector => document.querySelector(selector);
const FREM = 'https://frembed.rest';
const LIVE_LIST = 'https://raw.githubusercontent.com/BuddyChewChew/app-m3u-generator/main/playlists/plutotv_fr.m3u';
const TMDB = 'https://image.tmdb.org/t/p/w342';
const cached = new Map();
const state = {tab:'films', limit:36, ticket:0};
let generation = 0;
let engine;
let hlsLibrary;

function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function link(text, url, cls='secondary') {
  const a = element('a', text, cls);
  a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
  return a;
}
async function request(url, json=true, timeout=16000) {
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
  if (tab==='sources') {
    return (await request('../data/sources.json')).map(x=>({...x,search:normalize(x.name+' '+x.kind)}));
  }
  if (tab==='tv') {
    try {
      const live=channels(await request(LIVE_LIST,false,4500));
      if (live.length) return live;
    } catch {}
    return channels(await request('../data/pluto-fr.m3u',false));
  }
  const [index,selection] = await Promise.all([request('../data/index.json'),request('../data/selection.json').catch(()=>({}))]);
  const parts=await Promise.all(index[tab].map(name=>request('../data/'+name)));
  const rows=parts.flat();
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
  if (tab==='sources') {
    const a=link('',item.url,'source');
    a.append(element('strong',item.name),element('small',item.kind),element('span','Ouvrir ↗'));
    return a;
  }
  const button=element('button',undefined,'card');
  const art=element('span',item.name.slice(0,1),'art');art.setAttribute('aria-hidden','true');
  if (item.poster && item.poster.startsWith('https://')) {
    const img=element('img');img.loading='lazy';img.alt='';img.src=item.poster;img.onerror=()=>img.remove();art.append(img);
  }
  button.append(art,element('strong',item.name),element('small',tab==='tv'?item.genre:[item.year,item.version].filter(Boolean).join(' · ')));
  button.onclick=()=>openPlayer(item,tab);
  return button;
}
const titles={films:'Les films',series:'Les séries',tv:'Les chaînes en direct',sources:'Les sources françaises'};
async function render() {
  const tab=state.tab, version=++state.ticket;
  const text=$('#query').value, q=normalize(text);
  $('#heading').textContent=titles[tab];
  $('.hero').hidden = tab!=='films'||Boolean(text.trim());
  $('.vf').hidden = tab==='tv'||tab==='sources';
  $('#items').className='grid'+(tab==='tv'?' channels':tab==='sources'?' source-list':'');
  $('#more').hidden=true;
  const node=$('#items');
  if (node.dataset.tab!==tab) {node.replaceChildren();$('#status').textContent='Chargement…';node.dataset.tab=tab;}
  try {
    const data=await getData(tab);
    if (version!==state.ticket) return;
    const tokens=q.split(' ').filter(Boolean);
    const filtered=data.filter(x=>tokens.every(t=>x.search.includes(t)) && (tab==='tv'||tab==='sources'||!$('#vf').checked||x.version.startsWith('VF')));
    const count=filtered.length;
    const label=tab==='sources'?'source':tab==='tv'?'chaîne':'titre';
    $('#status').textContent=count ? count.toLocaleString('fr-FR')+' '+label+(count>1?'s':'') : 'Aucun résultat pour cette recherche.';
    node.replaceChildren(...filtered.slice(0,state.limit).map(x=>card(x,tab)));
    $('#more').hidden=count<=state.limit;
  } catch {
    if(version!==state.ticket)return;
    const retry=element('button','Réessayer','secondary');retry.onclick=render;
    $('#status').textContent='Le catalogue est indisponible.';node.replaceChildren(retry);
  }
}
function clearMedia() {
  generation++;
  if(engine) {engine.destroy();engine=null;}
  const video=$('#body video');
  if(video){video.pause();video.removeAttribute('src');video.load();}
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
async function livePlayer(item,token,body) {
  const video=element('video');video.controls=true;video.playsInline=true;video.autoplay=true;
  const note=element('p','Chargement du direct…','note');
  body.append(video,note);
  const failed=()=>{if(token===generation)note.textContent='Ce serveur est indisponible.';};
  video.onplaying=()=>{note.textContent='En direct';};
  const useHls=async()=>{
    video.onerror=failed;
    try {
      const Hls=await hlsClass();
      if(token!==generation)return;
      if(!Hls?.isSupported()){failed();return;}
      video.removeAttribute('src');video.load();
      engine=new Hls();engine.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)failed();});
      engine.on(Hls.Events.MANIFEST_PARSED,()=>{video.play().catch(()=>{note.textContent='Appuie sur Lecture pour lancer le direct.';});});
      engine.loadSource(item.url);engine.attachMedia(video);
    } catch {failed();}
  };
  if(video.canPlayType('application/vnd.apple.mpegurl')){
    video.onerror=()=>{if(token===generation)useHls();};video.src=item.url;
  } else {await useHls();}
}
function mountFrame(url,title,container,actions) {
  const iframe=element('iframe');iframe.title=title;iframe.allow='autoplay; fullscreen; picture-in-picture; encrypted-media';iframe.allowFullscreen=true;
  iframe.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');
  iframe.src=url;container.replaceChildren(iframe);
  actions.replaceChildren();
}
async function openPlayer(item,tab) {
  clearMedia();const token=generation, body=$('#body'), dialog=$('#player');
  $('#playerTitle').textContent=item.name;
  $('#playerType').textContent=tab==='tv'?'Direct · Serveur 1':tab==='series'?'Série · Serveur 1':'Film · Serveur 1';
  if(!dialog.open)dialog.showModal();
  if(tab==='tv')return livePlayer(item,token,body);
  const media=element('div');
  const controls=element('div',undefined,'player-actions');
  const actions=element('div',undefined,'player-actions');
  const note=element('p','Ce lecteur externe peut afficher des publicités.','note');
  body.append(controls,media,note,actions);
  const activate=url=>{
    const play=element('button','Lancer le lecteur','primary');
    play.onclick=()=>mountFrame(url,item.name,media,actions);
    media.replaceChildren();actions.replaceChildren(play);
  };
  if(tab==='films'){activate(FREM+'/embed/movie/'+item.id);return;}
  const loading=element('p','Chargement des épisodes disponibles…','note');controls.append(loading);
  try {
    const data=await request(FREM+'/api/public/v1/tv/'+item.id);
    if(generation!==token)return;
    const episodes=data.result.items.filter(x=>Number.isInteger(+x.sa)&&+x.sa>=0 && Number.isInteger(+x.epi)&&+x.epi>0);
    if(!episodes.length)throw Error('episodes');
    const seasons=[...new Set(episodes.map(x=>+x.sa))].sort((a,b)=>a-b);
    const season=element('select'),ep=element('select');
    const sLabel=element('label','Saison'),eLabel=element('label','Épisode');
    sLabel.append(season);eLabel.append(ep);controls.replaceChildren(sLabel,eLabel);
    for(const s of seasons)season.add(new Option(String(s),s));
    const pick=()=>activate(FREM+'/embed/serie/'+item.id+'?sa='+season.value+'&epi='+ep.value);
    const update=()=>{
      ep.replaceChildren();
      const seq=episodes.filter(x=>+x.sa===+season.value).sort((a,b)=>+a.epi-+b.epi);
      const seen=new Set();
      for(const row of seq){if(seen.has(+row.epi))continue;seen.add(+row.epi);ep.add(new Option([row.epi,audioLanguage(row.version)].filter(Boolean).join(' · '),row.epi));}
      pick();
    };
    season.onchange=update;ep.onchange=pick;update();
  } catch {
    if(generation!==token)return;
    const explanation=element('p','La liste des épisodes est indisponible. Indique la saison et l’épisode que tu veux regarder.','note');
    const form=element('form',undefined,'player-actions');
    const numberField=(label,min)=>{
      const wrapper=element('label',label),input=element('input');
      input.type='number';input.inputMode='numeric';input.min=String(min);input.step='1';
      input.value='1';input.required=true;wrapper.append(input);form.append(wrapper);return input;
    };
    const season=numberField('Saison',0),episode=numberField('Épisode',1);
    const play=element('button','Lancer le lecteur','primary');play.type='submit';form.append(play);
    const episodeURL=()=>FREM+'/embed/serie/'+item.id+'?sa='+Number(season.value)+'&epi='+Number(episode.value);
    form.onsubmit=event=>{event.preventDefault();mountFrame(episodeURL(),item.name,media,actions);};
    const updateLink=()=>{media.replaceChildren();actions.replaceChildren();};
    form.addEventListener('input',updateLink);
    controls.replaceChildren(explanation,form);updateLink();
  }
}
$('#close').onclick=()=>$('#player').close();$('#player').addEventListener('close',clearMedia);
$('#featured').onclick=()=>openPlayer({id:'27205',name:'Inception'},'films');
$('#filterForm').onsubmit=e=>{e.preventDefault();render();};
$('#query').oninput=()=>{state.limit=36;render();};$('#vf').onchange=()=>{state.limit=36;render();};
$('a.searchjump').onclick=e=>{e.preventDefault();$('#query').focus();};
$('#more').onclick=()=>{state.limit+=36;render();};
for(const button of document.querySelectorAll('nav button')){
  button.onclick=()=>{
    const old=state.tab;state.tab=button.dataset.tab;state.limit=36;
    for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b===button));
    if(!['films','series'].includes(old)||!['films','series'].includes(state.tab))$('#query').value='';
    const prompt=state.tab==='tv'?'Rechercher une chaîne':state.tab==='sources'?'Rechercher une source':state.tab==='series'?'Rechercher une série':'Rechercher un film';
    $('#query').placeholder=prompt+'…';$('#queryLabel').textContent=prompt;render();
  };
}
render();

async function restoreTitle(){
  const params=new URLSearchParams(location.search);
  const tab=params.get('type'),id=params.get('id');
  if(!['films','series'].includes(tab)||!/^\d+$/.test(id||''))return;
  try {
    const found=(await getData(tab)).find(item=>item.id===id);
    if(found)openPlayer(found,tab);
  } catch {}
}
restoreTitle();
