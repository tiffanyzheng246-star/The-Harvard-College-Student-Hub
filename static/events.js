/* Harvard club events page: club picker, category tabs, calendar. */
let CLUBS = [];
const MAX = 15;

const API = window.EVENTS_API.events;
const parseDate=value=>{
  const allDay=/^\d{4}-\d{2}-\d{2}$/.test(value);
  if(!allDay)return new Date(value);
  const [year,month,day]=value.split('-').map(Number);
  return new Date(year,month-1,day);
};
async function loadEvents(club){
  const r = await fetch(`${API}?club=${encodeURIComponent(club.id)}`);
  if(!r.ok) throw new Error(`Could not load events for ${club.name}`);
  return (await r.json()).map(e=>norm(e,club));
}
const norm=(e,c)=>({title:e.title,start:parseDate(e.start),end:e.end?parseDate(e.end):null,allDay:e.allDay||/^\d{4}-\d{2}-\d{2}$/.test(e.start),location:e.location||'',url:e.url||'',kind:e.kind||'Event',club:c});

const PALETTE=['#a51c30','#2a6f97','#2d8a5a','#c77d0a','#7b4fa8','#d0475f','#177e89','#8a6d3b','#4361ee','#b5446e','#5f7a1f','#c1440e','#3d6b8e','#8e3b8f','#5c5c5c'];
const $=id=>document.getElementById(id);
const esc=value=>{const el=document.createElement('span');el.textContent=String(value??'');return el.innerHTML};
const safeHref=value=>{try{const u=new URL(value,location.href);return ['http:','https:'].includes(u.protocol)?u.href:''}catch(e){return ''}};
let picked=[], events=[], view=new Date(), selDay=null;
view.setDate(1);

function colorOf(c){return PALETTE[picked.indexOf(c.id)%PALETTE.length]}

let activeCat='All';
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch(e){return u}};
function renderTabs(){
  const counts={};CLUBS.forEach(c=>counts[c.cat]=(counts[c.cat]||0)+1);
  const cats=['All',...Object.keys(counts).sort((a,b)=>counts[b]-counts[a]||a.localeCompare(b))];
  $('tabs').innerHTML=cats.map(k=>`<button class="ev-tab${k===activeCat?' on':''}" data-k="${esc(k)}">${esc(k)}<small>${k==='All'?CLUBS.length:counts[k]}</small></button>`).join('');
  $('tabs').querySelectorAll('.ev-tab').forEach(b=>b.onclick=()=>{activeCat=b.dataset.k;$('q').value='';$('clubs').scrollTop=0;renderClubs()});
}
function renderSel(){
  const el=$('sel'); el.hidden=!picked.length;
  el.innerHTML=picked.map(id=>{const c=CLUBS.find(x=>x.id===id);
    const href=safeHref(c.web);
    return `<div class="ev-si"><span class="ev-dot" style="background:${PALETTE[picked.indexOf(id)%PALETTE.length]}"></span><div><b>${esc(c.name)}</b><br>${href?`<a href="${esc(href)}" target="_blank" rel="noopener">${esc(host(href))}</a>`:'<span class="ev-no">No website found right now</span>'}</div></div>`}).join('');
}
function renderClubs(){
  renderTabs();
  const q=$('q').value.toLowerCase(), full=picked.length>=MAX;
  $('clubs').innerHTML='';
  const shown=CLUBS.filter(c=>(activeCat==='All'||c.cat===activeCat)&&c.name.toLowerCase().includes(q));
  shown.forEach(c=>{
    const on=picked.includes(c.id), d=document.createElement('div');
    d.className='ev-club'+(on?' on':'')+(!on&&full?' off':'');
    d.innerHTML=`<span class="ev-dot" style="background:${on?PALETTE[picked.indexOf(c.id)%PALETTE.length]:'transparent'}"></span><span>${esc(c.name)}</span>${c.web?'<span class="ev-badge">website</span>':''}`;
    d.onclick=()=>toggle(c.id);
    $('clubs').appendChild(d);
  });
  if(!shown.length) $('clubs').innerHTML='<div class="ev-empty">No clubs match.</div>';
  $('n').textContent=picked.length; $('go').disabled=!picked.length;
  $('chips').innerHTML=picked.map(id=>{const c=CLUBS.find(x=>x.id===id);return `<span class="ev-chip" style="background:${PALETTE[picked.indexOf(id)%PALETTE.length]}" data-id="${esc(id)}">${esc(c.name.length>26?c.name.slice(0,25)+'…':c.name)} ×</span>`}).join('');
  $('chips').querySelectorAll('.ev-chip').forEach(el=>el.onclick=()=>toggle(el.dataset.id));
  renderSel();
}
function toggle(id){
  const i=picked.indexOf(id);
  if(i>-1) picked.splice(i,1); else if(picked.length<MAX) picked.push(id);
  renderClubs();
}

async function go(){
  $('go').disabled=true; $('go').textContent='Loading…';
  $('src').textContent='Checking selected club websites…';
  try{
    const clubs=picked.map(id=>CLUBS.find(c=>c.id===id));
    const res=await Promise.all(clubs.map(loadEvents));
    events=res.flat().filter(e=>e.start&&!isNaN(e.start)).sort((a,b)=>a.start-b.start);
    $('src').textContent=events.length?`Found ${events.length} dated item${events.length===1?'':'s'} in club websites and the event list.`:'No upcoming dated events or deadlines found. Some websites may not publish machine-readable dates.';
    selDay=null; renderCal(); renderList();
  }catch(e){
    $('src').textContent=e.message;
  }finally{
    $('go').textContent='Show events'; $('go').disabled=false;
  }
}

const same=(a,b)=>a.getFullYear()==b.getFullYear()&&a.getMonth()==b.getMonth()&&a.getDate()==b.getDate();
function renderCal(){
  $('mon').textContent=view.toLocaleDateString('en-US',{month:'long',year:'numeric'});
  const cal=$('cal'); cal.innerHTML=['S','M','T','W','T','F','S'].map(d=>`<div class="ev-dow">${d}</div>`).join('');
  const start=new Date(view); start.setDate(1-view.getDay());
  for(let i=0;i<42;i++){
    const d=new Date(start); d.setDate(start.getDate()+i);
    const evs=events.filter(e=>same(e.start,d)), el=document.createElement('div');
    el.className='ev-day'+(d.getMonth()!==view.getMonth()?' out':'')+(same(d,new Date())?' today':'')+(selDay&&same(d,selDay)?' sel':'');
    el.innerHTML=`<div class="ev-n">${d.getDate()}</div>`+evs.slice(0,2).map(e=>`<div class="ev-pill" style="background:${colorOf(e.club)}">${esc(e.title)}</div>`).join('')+(evs.length>2?`<div class="ev-more">+${evs.length-2} more</div>`:'');
    el.onclick=()=>{selDay=selDay&&same(selDay,d)?null:d;renderCal();renderList()};
    cal.appendChild(el);
  }
}
function renderList(){
  let list=selDay?events.filter(e=>same(e.start,selDay)):events.filter(e=>e.start>=new Date(new Date().setHours(0,0,0,0)));
  $('lh').textContent=selDay?selDay.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}):'Upcoming events';
  if(!events.length){
    $('events').innerHTML='<div class="ev-empty">No upcoming events or deadlines found.</div>';
    return;
  }
  $('events').innerHTML=list.length?list.map(e=>{
    const t=e.start.toLocaleString('en-US',e.allDay
      ?{weekday:'short',month:'short',day:'numeric'}
      :{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
    const href=safeHref(e.url);
    return `<div class="ev-item"><div class="ev-bar" style="background:${colorOf(e.club)}"></div><div><div class="ev-t">${href?`<a href="${esc(href)}" target="_blank" rel="noopener">${esc(e.title)}</a>`:esc(e.title)} <span class="ev-badge">${esc(e.kind)}</span></div><div class="ev-m">${esc(e.club.name)} · ${esc(t)}${e.location?' · '+esc(e.location):''}</div></div></div>`}).join('')
    :'<div class="ev-empty">No events on this day.</div>';
}

$('q').oninput=renderClubs; $('go').onclick=go;
$('prev').onclick=()=>{view.setMonth(view.getMonth()-1);renderCal()};
$('next').onclick=()=>{view.setMonth(view.getMonth()+1);renderCal()};
renderClubs(); renderCal();
fetch(window.EVENTS_API.clubs).then(r=>r.json()).then(d=>{CLUBS=d;renderClubs();$('statClubs').textContent=d.length;$('statSites').textContent=d.filter(c=>c.web).length});