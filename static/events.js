/* Club calendar: pick clubs, create groups, add events/deadlines, see them on a calendar + to-do list. */
const MAX = 15;
const PALETTE = ['#a51c30','#2a6f97','#2d8a5a','#c77d0a','#7b4fa8','#d0475f','#177e89','#8a6d3b','#4361ee','#b5446e','#5f7a1f','#c1440e','#3d6b8e','#8e3b8f','#5c5c5c'];
const PR = {1:'High', 2:'Normal', 3:'Low'};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* anonymous per-browser id (swap for a real login id later) */
let UID = null;
try { UID = localStorage.getItem('ev_uid'); } catch (e) {}
if (!UID) {
  UID = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '' + Math.random().toString(16).slice(2)).replace(/[^A-Za-z0-9-]/g, '');
  try { localStorage.setItem('ev_uid', UID); } catch (e) {}
}
async function api(method, url, body) {
  const r = await fetch(url, {method, headers: {'Content-Type': 'application/json', 'X-User': UID}, body: body ? JSON.stringify(body) : undefined});
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

/* ---------- state ---------- */
let CLUBS = [], picks = [], groups = [], items = [];
let activeCat = 'All', kind = 'event', sortBy = 'prio', view = new Date(), selDay = null, gcolor = null, gchosen = false;
view.setDate(1);

const clubById = id => CLUBS.find(c => c.id === id) || groups.find(g => g.id === id);
const nameOf = id => (clubById(id) || {name: 'Unknown'}).name;
const colorOf = id => (picks.find(p => p.id === id) || groups.find(g => g.id === id) || {}).color || '#8a8a8a';
const usedColors = () => new Set([...picks.map(p => p.color), ...groups.map(g => g.color)]);
const nextColor = () => PALETTE.find(c => !usedColors().has(c)) || PALETTE[0];
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };

/* ---------- dates (parsed by hand so timezones can't shift the day) ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function parse(s) {
  const [d, t] = s.split('T'); const [y, m, da] = d.split('-').map(Number); const [h, mi] = (t || '00:00').split(':').map(Number);
  return new Date(y, m - 1, da, h, mi);
}
const prep = it => { it.d = parse(it.start); return it; };
const hasTime = it => it.start.includes('T');
const same = (a, b) => ymd(a) === ymd(b);
function fmt(it) {
  const day = it.d.toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'});
  return hasTime(it) ? day + ' · ' + it.d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'}) : day;
}

/* ---------- step 1: clubs & groups ---------- */
function renderTabs() {
  const counts = {}; CLUBS.forEach(c => counts[c.cat] = (counts[c.cat] || 0) + 1);
  const cats = ['All', ...Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))];
  $('tabs').innerHTML = cats.map(k => `<button class="ev-tab${k === activeCat ? ' on' : ''}" data-k="${esc(k)}">${esc(k)}<small>${k === 'All' ? CLUBS.length : counts[k]}</small></button>`).join('');
  $('tabs').querySelectorAll('.ev-tab').forEach(b => b.onclick = () => { activeCat = b.dataset.k; $('q').value = ''; $('clubs').scrollTop = 0; renderPicker(); });
}
function renderPicker() {
  renderTabs();
  const q = $('q').value.toLowerCase(), full = picks.length >= MAX;
  const shown = CLUBS.filter(c => (activeCat === 'All' || c.cat === activeCat) && c.name.toLowerCase().includes(q));
  $('clubs').innerHTML = shown.length ? shown.map(c => {
    const p = picks.find(x => x.id === c.id);
    return `<div class="ev-club${p ? ' on' : ''}${!p && full ? ' off' : ''}" data-id="${esc(c.id)}"><span class="ev-dot" style="background:${p ? p.color : 'transparent'}"></span><span>${esc(c.name)}</span>${c.web ? '<span class="ev-badge">website</span>' : ''}</div>`;
  }).join('') : '<div class="ev-empty">No clubs match.</div>';
  $('clubs').querySelectorAll('.ev-club').forEach(el => el.onclick = () => togglePick(el.dataset.id));
  renderSel(); renderFormClubs();
  $('n').textContent = picks.length; $('statClubs').textContent = picks.length;
}
function renderSel() {
  const rows = [
    ...picks.map(p => { const c = CLUBS.find(x => x.id === p.id); return c && {id: p.id, name: c.name, color: p.color, web: c.web, group: false}; }),
    ...groups.map(g => ({id: g.id, name: g.name, color: g.color, web: '', group: true}))
  ].filter(Boolean);
  $('sel').hidden = !rows.length;
  $('sel').innerHTML = rows.map(r => `<div class="ev-si"><span class="ev-dot" style="background:${r.color}"></span><div class="ev-grow"><b>${esc(r.name)}</b>${r.group ? ' <span class="ev-tag">group</span>' : ''}<br>${
    r.group ? '<span class="ev-no">Your own group</span>' : (r.web ? `<a href="${esc(r.web)}" target="_blank" rel="noopener">${esc(host(r.web))}</a>` : '<span class="ev-no">No website found right now</span>')
  }</div><button class="ev-x" data-id="${esc(r.id)}" data-g="${r.group ? 1 : 0}" title="Remove">×</button></div>`).join('');
  $('sel').querySelectorAll('.ev-x').forEach(b => b.onclick = () => removeRow(b.dataset.id, b.dataset.g === '1'));
}
const savePicks = () => api('PUT', '/api/picks', {picks});
async function togglePick(id) {
  if (picks.some(p => p.id === id)) return removeRow(id, false);
  if (picks.length >= MAX) return;
  picks.push({id, color: nextColor()}); renderAll();
  try { await savePicks(); } catch (e) { picks = picks.filter(p => p.id !== id); renderAll(); alert(e.message); }
}
async function removeRow(id, isGroup) {
  const n = items.filter(i => i.club === id).length;
  try {
    if (isGroup) {
      if (!confirm(n ? `Delete this group and its ${n} event(s)/deadline(s)?` : 'Delete this group?')) return;
      await api('DELETE', '/api/groups/' + id);
      groups = groups.filter(g => g.id !== id); items = items.filter(i => i.club !== id);
    } else {
      if (n) { alert('This club still has events or deadlines. Delete them in the to-do list first, then remove the club.'); return; }
      picks = picks.filter(p => p.id !== id); await savePicks();
    }
    renderAll();
  } catch (e) { alert(e.message); }
}
function renderSwatches() {
  if (!gchosen) gcolor = nextColor();   // follow the next free color unless the user picked one
  $('gcolors').innerHTML = PALETTE.map(c => `<button type="button" class="ev-sw${c === gcolor ? ' on' : ''}" style="background:${c}" data-c="${c}" aria-label="color"></button>`).join('');
  $('gcolors').querySelectorAll('.ev-sw').forEach(b => b.onclick = () => { gcolor = b.dataset.c; gchosen = true; renderSwatches(); });
}
async function addGroup() {
  const name = $('gname').value.trim();
  if (!name) { $('gname').focus(); return; }
  try { groups.push(await api('POST', '/api/groups', {name, color: gcolor || nextColor()})); $('gname').value = ''; gchosen = false; renderAll(); }
  catch (e) { alert(e.message); }
}

/* ---------- step 2: add form ---------- */
function renderFormClubs() {
  const sel = $('club'), cur = sel.value;
  const opts = [...picks.map(p => ({id: p.id, name: nameOf(p.id)})), ...groups.map(g => ({id: g.id, name: g.name + ' (group)'}))];
  sel.innerHTML = opts.length
    ? '<option value="">Choose a club or group…</option>' + opts.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')
    : '<option value="">Pick a club or create a group first</option>';
  if (opts.some(o => o.id === cur)) sel.value = cur;
}
const segOn = (id, btn) => $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
$('kind').querySelectorAll('button').forEach(b => b.onclick = () => {
  kind = b.dataset.k; segOn('kind', b);
  $('locwrap').hidden = kind !== 'event'; $('add').textContent = kind === 'event' ? 'Add event' : 'Add deadline';
});
$('iform').onsubmit = async e => {
  e.preventDefault();
  const err = $('ferr'); err.textContent = ''; err.className = 'ev-err';
  const time = $('time').value;
  const body = {kind, title: $('title').value.trim(), club: $('club').value, start: $('date').value + (time ? 'T' + time : ''),
                location: kind === 'event' ? $('loc').value.trim() : '', description: $('desc').value.trim(), priority: +$('prio').value};
  if (!body.club) { err.textContent = 'Pick a club or create a group first.'; return; }
  $('add').disabled = true;
  try {
    const it = prep(await api('POST', '/api/items', body));
    items.push(it); view = new Date(it.d.getFullYear(), it.d.getMonth(), 1); selDay = null;
    $('title').value = ''; $('desc').value = ''; $('loc').value = '';
    err.textContent = 'Added to your calendar and to-do list.'; err.className = 'ev-err ok';
    renderCal(); renderTodo();
  } catch (x) { err.textContent = x.message; }
  $('add').disabled = false;
};

/* ---------- step 3: calendar ---------- */
const pill = it => {
  const c = colorOf(it.club), d = it.done ? ' done' : '';
  return it.kind === 'event'
    ? `<div class="ev-pill${d}" style="background:${c}">${esc(it.title)}</div>`
    : `<div class="ev-pill ev-due${d}" style="border-color:${c};color:${c}">⚑ ${esc(it.title)}</div>`;
};
function renderCal() {
  $('mon').textContent = view.toLocaleDateString('en-US', {month: 'long', year: 'numeric'});
  let html = ['S','M','T','W','T','F','S'].map(d => `<div class="ev-dow">${d}</div>`).join('');
  const start = new Date(view); start.setDate(1 - view.getDay()); const today = new Date();
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const evs = items.filter(it => same(it.d, d)).sort((a, b) => a.d - b.d);
    html += `<div class="ev-day${d.getMonth() !== view.getMonth() ? ' out' : ''}${same(d, today) ? ' today' : ''}${selDay && same(d, selDay) ? ' sel' : ''}" data-d="${ymd(d)}"><div class="ev-n">${d.getDate()}</div>`
      + evs.slice(0, 2).map(pill).join('') + (evs.length > 2 ? `<div class="ev-more">+${evs.length - 2} more</div>` : '') + '</div>';
  }
  $('cal').innerHTML = html;
  $('cal').querySelectorAll('.ev-day').forEach(el => el.onclick = () => {
    const d = parse(el.dataset.d); selDay = selDay && same(selDay, d) ? null : d;
    if (selDay) $('date').value = el.dataset.d;
    renderCal(); renderTodo();
  });
}

/* ---------- step 4: to-do list ---------- */
function row(it) {
  const c = colorOf(it.club), end = new Date(it.d); if (!hasTime(it)) end.setHours(23, 59, 59);
  const late = !it.done && end < new Date();
  return `<div class="ev-item${it.done ? ' done' : ''}">
    <input type="checkbox" class="ev-check" data-id="${it.id}" ${it.done ? 'checked' : ''} aria-label="Mark done">
    <div class="ev-bar" style="background:${c}"></div>
    <div class="ev-grow">
      <div class="ev-t">${esc(it.title)} <span class="ev-tag" style="background:${c}">${it.kind === 'event' ? 'Event' : 'Deadline'}</span> <span class="ev-pr p${it.priority}">${PR[it.priority]}</span>${late ? ' <span class="ev-late">Overdue</span>' : ''}</div>
      <div class="ev-m"><span class="ev-dot" style="background:${c}"></span>${esc(nameOf(it.club))} · ${esc(fmt(it))}${it.location ? ' · ' + esc(it.location) : ''}</div>
      ${it.description ? `<div class="ev-d">${esc(it.description)}</div>` : ''}
    </div>
    <button class="ev-x" data-id="${it.id}" title="Delete">×</button>
  </div>`;
}
function renderTodo() {
  let list = items.slice();
  if (selDay) list = list.filter(it => same(it.d, selDay));
  list.sort((a, b) => (a.done - b.done) || (sortBy === 'prio' ? (a.priority - b.priority) || (a.d - b.d) : (a.d - b.d) || (a.priority - b.priority)));
  $('lh').textContent = selDay ? 'To-do · ' + selDay.toLocaleDateString('en-US', {month: 'long', day: 'numeric'}) : 'To-do list';
  $('clear').hidden = !selDay;
  $('statOpen').textContent = items.filter(i => !i.done).length;
  $('todo').innerHTML = list.length ? list.map(row).join('')
    : `<div class="ev-empty">${items.length ? 'Nothing on this day.' : 'No events or deadlines yet. Add one above.'}</div>`;
  $('todo').querySelectorAll('.ev-check').forEach(el => el.onchange = () => toggleDone(+el.dataset.id, el.checked));
  $('todo').querySelectorAll('.ev-x').forEach(el => el.onclick = () => deleteItem(+el.dataset.id));
}
async function toggleDone(id, done) {
  const it = items.find(i => i.id === id); it.done = done; renderCal(); renderTodo();
  try { await api('PATCH', '/api/items/' + id, {done}); } catch (e) { it.done = !done; renderCal(); renderTodo(); alert(e.message); }
}
async function deleteItem(id) {
  if (!confirm('Delete this?')) return;
  try { await api('DELETE', '/api/items/' + id); items = items.filter(i => i.id !== id); renderCal(); renderTodo(); }
  catch (e) { alert(e.message); }
}

/* ---------- wiring ---------- */
function renderAll() { renderPicker(); renderSwatches(); renderCal(); renderTodo(); }
$('q').oninput = renderPicker;
$('gadd').onclick = addGroup;
$('gname').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addGroup(); } };
$('prev').onclick = () => { view.setMonth(view.getMonth() - 1); renderCal(); };
$('next').onclick = () => { view.setMonth(view.getMonth() + 1); renderCal(); };
$('clear').onclick = () => { selDay = null; renderCal(); renderTodo(); };
$('sort').querySelectorAll('button').forEach(b => b.onclick = () => { sortBy = b.dataset.s; segOn('sort', b); renderTodo(); });
$('date').value = ymd(new Date());

renderAll();
api('GET', '/api/state').then(s => {
  CLUBS = s.clubs; picks = s.picks; groups = s.groups; items = s.items.map(prep); renderAll();
}).catch(e => { $('clubs').innerHTML = `<div class="ev-empty">Couldn't load: ${esc(e.message)}</div>`; });