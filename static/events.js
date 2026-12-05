if (document.getElementById('iform')) {
/* Club calendar: pick clubs, track status, add events/deadlines, detect conflicts, calendar + to-do list. */
const MAX = 15;
const PALETTE = ['#6f9a6c','#b98a7a','#8a7a64','#c28f6a','#7e8fa6','#a8788c','#5f8a85','#9a8a4f','#8b6f9a','#c07a72','#6d7f4a','#b5694a','#6f8aa0','#93708f','#7a726a'];
const PR = {1:'High', 2:'Normal', 3:'Low'};
const STATUS = {interested:'Interested', applying:'Applying', in:'Currently in', out:'Rejected / dropped'};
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

/* The following code was generated with the help of ChatGPT, who helped to write code to execute the functionalities/interactivity of the website.
   I [cs50 student] prompted ChatGPT to design specific features on the website, and it helped to write the code to achieve these functionalities */
/* ---------- state ---------- */
let CLUBS = [], picks = [], groups = [], items = [], statuses = {}, CONF = {};
let recommendations = [];
let recommendationRequest = 0;
let activeCat = 'All', statusFilter = 'all', kind = 'event', sortBy = 'prio', view = new Date(), selDay = null, gcolor = null, gchosen = false;
let editingId = null;
view.setDate(1);

const clubById = id => CLUBS.find(c => c.id === id) || groups.find(g => g.id === id);
const nameOf = id => (clubById(id) || {name: 'Unknown'}).name;
const colorOf = id => (picks.find(p => p.id === id) || groups.find(g => g.id === id) || {}).color || '#8a8a8a';
const statusOf = id => statuses[id] || (id.startsWith('g') ? 'in' : 'interested');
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
const prep = it => { it.d = parse(it.start); it.e = it.end ? parse(it.end) : null; return it; };
const hasTime = it => it.start.includes('T');
const same = (a, b) => ymd(a) === ymd(b);
const tm = d => d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'});
const tr = ov => tm(ov[0]) + ' – ' + tm(ov[1]);
function fmt(it) {
  const day = it.d.toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'});
  return hasTime(it) ? day + ' · ' + tm(it.d) + (it.e ? ' – ' + tm(it.e) : '') : day;
}

/* ---------- conflicts ----------
   Only timed events can conflict. No end time = assumed 1 hour. Done items and deadlines are ignored.
   Winner of a conflict = higher priority (High beats Normal beats Low); if tied, the one added later. */
function span(it) {
  if (it.kind !== 'event' || !hasTime(it) || it.done) return null;
  return [it.d, it.e || new Date(it.d.getTime() + 36e5)];
}
const beats = (a, b) => {
  if (a.priority !== b.priority) {
    return a.priority < b.priority;
  }

  if (a.d.getTime() !== b.d.getTime()) {
    return a.d < b.d;
  }

  return a.id < b.id;
};
function overlap(a, b) {
  const x = span(a), y = span(b); if (!x || !y) return null;
  const s = new Date(Math.max(x[0], y[0])), e = new Date(Math.min(x[1], y[1]));
  return s < e ? [s, e] : null;
}
const conflictsFor = it => items.filter(o => o.id !== it.id).map(o => ({o, ov: overlap(it, o)})).filter(c => c.ov);
function computeConflicts() {
  CONF = {};
  items.forEach(it => { const c = conflictsFor(it); if (c.length) CONF[it.id] = c; });
}
const isWinner = it => !!CONF[it.id] && CONF[it.id].every(c => beats(it, c.o));

function askConflict(tmp, hits) {
  $('mbody').innerHTML = `<p>“${esc(tmp.title)}” (${esc(fmt(tmp))}) overlaps with:</p>` + hits.map(h =>
    `<div class="ev-cf"><b>${esc(h.o.title)}</b>${esc(nameOf(h.o.club))} · ${esc(fmt(h.o))}<br>Overlap: <strong>${tr(h.ov)}</strong><br>${
      beats(tmp, h.o) ? 'The earlier event would take priority.' : 'The existing event keeps priority.'}</div>`).join('')
    + '<p>If you add it anyway, both stay on your calendar. The higher-priority event gets a bold outline (if tied, the one occuring earlier or added first).</p>';
  $('modal').hidden = false; $('mok').focus();
  return new Promise(res => {
    const onKey = ev => { if (ev.key === 'Escape') done(false); };
    const done = v => { $('modal').hidden = true; $('mok').onclick = $('mcancel').onclick = null; document.removeEventListener('keydown', onKey); res(v); };
    $('mok').onclick = () => done(true); $('mcancel').onclick = () => done(false);
    document.addEventListener('keydown', onKey);
  });
}
$('modal').onclick = e => { if (e.target === $('modal')) $('mcancel').click(); };

/* ---------- step 1: clubs, groups, status labels ---------- */
function renderTabs() {
  const counts = {}; CLUBS.forEach(c => counts[c.cat] = (counts[c.cat] || 0) + 1);
  const cats = ['All', ...Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))];
  $('tabs').innerHTML = cats.map(k => `<button class="ev-tab${k === activeCat ? ' on' : ''}" data-k="${esc(k)}">${esc(k)}<small>${k === 'All' ? CLUBS.length : counts[k]}</small></button>`).join('');
  $('tabs').querySelectorAll('.ev-tab').forEach(b => b.onclick = () => { activeCat = b.dataset.k; $('q').value = ''; $('clubs').scrollTop = 0; renderPicker(); });
}
/* ---------- personalized recommendations ---------- */

async function loadRecommendations() {

  const requestId = ++recommendationRequest;

  if (!picks.some(p => statusOf(p.id) !== 'out')) {
    recommendations = [];
    renderRecommendations();
    return;
  }

  try {

    const result = await api('GET', '/api/recommendations');

    // Ignore outdated responses
    if (requestId !== recommendationRequest) return;

    recommendations = result;

    renderRecommendations();

  } catch (e) {

    if (requestId !== recommendationRequest) return;

    $('recommendations').innerHTML =
      '<div class="ev-empty">Could not load recommendations.</div>';

  }
}


function renderRecommendations() {

  const container = $('recommendations');

  if (!picks.some(p => statusOf(p.id) !== 'out')) {

    container.innerHTML = `
      <div class="ev-empty">
        Select clubs you are interested in to receive
        personalized recommendations.
      </div>
    `;

    return;
  }

  if (!recommendations.length) {

    container.innerHTML = `
      <div class="ev-empty">
        No matching clubs found yet.
        Try selecting more clubs.
      </div>
    `;

    return;
  }

  container.innerHTML = recommendations.map((club, index) => `

    <div class="ev-rec-card">

      <div class="ev-rec-header">

        <span class="ev-rec-rank">${index + 1}</span>

        <div class="ev-grow">

          <div class="ev-rec-name">
            ${esc(club.name)}
          </div>

          <div class="ev-rec-category">
            ${esc(club.cat)}
          </div>

        </div>

        <span class="ev-rec-score">
          ${club.score} pts
        </span>

      </div>

      ${club.similar_to ? `
        <div class="ev-rec-similar">
          Similar to ${esc(club.similar_to)}
        </div>
      ` : ''}

      <div class="ev-rec-reasons">

        ${club.reasons.map(reason => `
          <div class="ev-rec-reason">
            ✓ ${esc(reason)}
          </div>
        `).join('')}

      </div>

      <div class="ev-rec-actions">

        ${club.web ? `
          <a href="${esc(club.web)}"
             target="_blank"
             rel="noopener">
            Visit website ↗
          </a>
        ` : '<span class="ev-no">No website available</span>'}

        <button type="button"
                class="ev-rec-add"
                data-id="${esc(club.id)}"
                ${picks.length >= MAX ? 'disabled' : ''}>

          ${picks.length >= MAX ? 'Club limit reached' : '+ Add club'}

        </button>

      </div>

    </div>

  `).join('');

  container.querySelectorAll('.ev-rec-add').forEach(button => {

    button.onclick = () => togglePick(button.dataset.id);

  });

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
  let rows = [
    ...picks.map(p => { const c = CLUBS.find(x => x.id === p.id); return c && {id: p.id, name: c.name, color: p.color, web: c.web, group: false}; }),
    ...groups.map(g => ({id: g.id, name: g.name, color: g.color, web: '', group: true}))
  ].filter(Boolean);
  const counts = {}; rows.forEach(r => counts[statusOf(r.id)] = (counts[statusOf(r.id)] || 0) + 1);
  $('sfilter').hidden = !rows.length;
  $('sfilter').innerHTML = [['all', 'All', rows.length], ...Object.entries(STATUS).map(([k, v]) => [k, v, counts[k] || 0])]
    .map(([k, v, n]) => `<button type="button" class="ev-fchip${statusFilter === k ? ' on' : ''}" data-s="${k}">${v} ${n}</button>`).join('');
  $('sfilter').querySelectorAll('.ev-fchip').forEach(b => b.onclick = () => { statusFilter = b.dataset.s; renderSel(); });
  if (statusFilter !== 'all') rows = rows.filter(r => statusOf(r.id) === statusFilter);
  $('sel').hidden = !rows.length && statusFilter === 'all';
  if (!rows.length) { $('sel').innerHTML = '<div class="ev-empty">Nothing with this label yet.</div>'; return; }
  $('sel').innerHTML = rows.map(r => {
    const st = statusOf(r.id);
    return `<div class="ev-si${st === 'out' ? ' is-out' : ''}"><span class="ev-dot" style="background:${r.color}"></span><div class="ev-grow"><b>${esc(r.name)}</b>${r.group ? ' <span class="ev-tag">group</span>' : ''}<br>${
      r.group ? '<span class="ev-no">Your own group</span>' : (r.web ? `<a href="${esc(r.web)}" target="_blank" rel="noopener">${esc(host(r.web))}</a>` : '<span class="ev-no">No website found right now</span>')
    }<div class="ev-sline"><select class="ev-status s-${st}" data-id="${esc(r.id)}" aria-label="Status">${
      Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${k === st ? ' selected' : ''}>${v}</option>`).join('')}</select></div></div>
    <button class="ev-x" data-id="${esc(r.id)}" data-g="${r.group ? 1 : 0}" title="Remove">×</button></div>`;
  }).join('');
  $('sel').querySelectorAll('.ev-x').forEach(b => b.onclick = () => removeRow(b.dataset.id, b.dataset.g === '1'));
  $('sel').querySelectorAll('.ev-status').forEach(s => s.onchange = () => setStatus(s.dataset.id, s.value));
}
async function setStatus(id, status) {

  const old = statuses[id];

  statuses[id] = status;

  renderPicker();

  try {

    await api('PUT', '/api/status', {
      club: id,
      status
    });

    await loadRecommendations();

  } catch (e) {

    if (old) {
      statuses[id] = old;
    } else {
      delete statuses[id];
    }

    renderPicker();
    await loadRecommendations();
    alert(e.message);

  }

}
const savePicks = () => api('PUT', '/api/picks', {picks});
async function togglePick(id) {

  if (picks.some(p => p.id === id)) {
    return removeRow(id, false);
  }

  if (picks.length >= MAX) return;

  picks.push({
    id,
    color: nextColor()
  });

  renderAll();

  try {

    await savePicks();
    await loadRecommendations();

  } catch (e) {

    picks = picks.filter(p => p.id !== id);
    renderAll();
    await loadRecommendations();
    alert(e.message);

  }

}
async function removeRow(id, isGroup) {
  const n = items.filter(i => i.club === id).length;
  try {
    if (isGroup) {
      if (!confirm(n ? `Delete this group and its ${n} event(s)/deadline(s)?` : 'Delete this group?')) return;
      await api('DELETE', '/api/groups/' + id);
      groups = groups.filter(g => g.id !== id); items = items.filter(i => i.club !== id); delete statuses[id];
    } else {
      if (n) { alert('This club still has events or deadlines. Delete them in the to-do list first, then remove the club.'); return; }
      picks = picks.filter(p => p.id !== id); await savePicks();
    }
    renderAll();
    await loadRecommendations();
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
  const opts = [
    ...picks.map(p => ({id: p.id, name: nameOf(p.id) + (statusOf(p.id) === 'out' ? ' (rejected/dropped)' : '')})),
    ...groups.map(g => ({id: g.id, name: g.name + ' (group)'}))
  ];
  sel.innerHTML = opts.length
    ? '<option value="">Choose a club or group…</option>' + opts.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')
    : '<option value="">Pick a club or create a group first</option>';
  if (opts.some(o => o.id === cur)) sel.value = cur;
}
const segOn = (id, btn) => $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
$('kind').querySelectorAll('button').forEach(b => b.onclick = () => {
  kind = b.dataset.k; segOn('kind', b);
  const ev = kind === 'event';
  $('locwrap').hidden = !ev; $('endwrap').hidden = !ev;
  $('tl').textContent = ev ? 'Start time (optional)' : 'Due time (optional)';
  $('add').textContent = editingId !== null
    ? 'Save changes'
    : (ev ? 'Add event' : 'Add deadline');
});
$('iform').onsubmit = async e => {
  e.preventDefault();
  const err = $('ferr'); err.textContent = ''; err.className = 'ev-err';
  const date = $('date').value, time = $('time').value, etime = kind === 'event' ? $('etime').value : '';
  if (etime && !time) { err.textContent = 'Add a start time too, or clear the end time.'; return; }
  if (etime && etime <= time) { err.textContent = 'The end time must be after the start time.'; return; }
  const body = {kind, title: $('title').value.trim(), club: $('club').value, start: date + (time ? 'T' + time : ''),
                end: etime ? date + 'T' + etime : '', location: kind === 'event' ? $('loc').value.trim() : '',
                description: $('desc').value.trim(), priority: +$('prio').value};
  if (!body.club) { err.textContent = 'Pick a club or create a group first.'; return; }
  $('add').disabled = true;
  try {
    if (kind === 'event' && time) {   // warn about overlaps before adding
      const original = items.find(i => i.id === editingId);

      const tmp = prep({
        id: editingId ?? Math.max(0, ...items.map(i => i.id)) + 1,
        kind,
        title: body.title,
        start: body.start,
        end: body.end,
        club: body.club,
        priority: body.priority,
        done: original ? original.done : false
      });
      const hits = conflictsFor(tmp);
      if (hits.length && !(await askConflict(tmp, hits))) { $('add').disabled = false; return; }
    }
    const wasEditing = editingId !== null;
let it;

if (wasEditing) {
  it = prep(await api(
    'PATCH',
    '/api/items/' + editingId,
    body
  ));

  items = items.map(i => i.id === editingId ? it : i);

} else {
  it = prep(await api('POST', '/api/items', body));
  items.push(it);
}

cancelEditing();
   $('title').value = ''; $('desc').value = ''; $('loc').value = ''; $('etime').value = '';

err.textContent = wasEditing
  ? 'Changes saved successfully.'
  : 'Added to your calendar and to-do list.';

err.className = 'ev-err ok';

renderCal(); renderTodo();
  } catch (x) { err.textContent = x.message; }
  $('add').disabled = false;
};

/* ---------- step 3: calendar ---------- */
const pill = it => {
  const c = colorOf(it.club), d = it.done ? ' done' : '', cf = CONF[it.id];
  if (it.kind !== 'event') return `<div class="ev-pill ev-due${d}" style="border-color:${c};color:${c}">⚑ ${esc(it.title)}</div>`;
  const tip = cf ? ` title="${esc('Overlaps ' + cf.map(x => x.o.title + ' (' + tr(x.ov) + ')').join('; '))}"` : '';
  return `<div class="ev-pill${d}${isWinner(it) ? ' ev-win' : ''}"${tip} style="background:${c}">${cf ? '⚠ ' : ''}${esc(it.title)}</div>`;
};
function renderCal() {
  computeConflicts();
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
  const late = !it.done && end < new Date(), cf = CONF[it.id] || [], win = isWinner(it);
  return `<div class="ev-item${it.done ? ' done' : ''}${win ? ' ev-win' : ''}">
    <input type="checkbox" class="ev-check" data-id="${it.id}" ${it.done ? 'checked' : ''} aria-label="Mark done">
    <div class="ev-bar" style="background:${c}"></div>
    <div class="ev-grow">
      <div class="ev-t">${esc(it.title)} <span class="ev-tag" style="background:${c}">${it.kind === 'event' ? 'Event' : 'Deadline'}</span> <span class="ev-pr p${it.priority}">${PR[it.priority]}</span>${win ? ' <span class="ev-tag ev-top">Takes priority</span>' : ''}${late ? ' <span class="ev-late">Overdue</span>' : ''}</div>
      <div class="ev-m"><span class="ev-dot" style="background:${c}"></span>${esc(nameOf(it.club))} · ${esc(fmt(it))}${it.location ? ' · ' + esc(it.location) : ''}</div>
      ${cf.map(x => `<div class="ev-conf">⚠ Overlaps “${esc(x.o.title)}” (${esc(nameOf(x.o.club))}) · ${tr(x.ov)}</div>`).join('')}
      ${it.description ? `<div class="ev-d">${esc(it.description)}</div>` : ''}
    </div>
    <button type="button" class="ev-edit"
            data-id="${it.id}" title="Edit">✎</button>
    <button type="button" class="ev-x"
            data-id="${it.id}" title="Delete">×</button>  </div>`;
}
function renderTodo() {
  computeConflicts();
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
  $('todo').querySelectorAll('.ev-edit').forEach(
  el => el.onclick = () => editItem(+el.dataset.id)
);
}
function editItem(id) {
  const it = items.find(i => i.id === id);
  if (!it) return;

  editingId = id;

  // Select event or deadline mode
  $('kind').querySelectorAll('button').forEach(b => {
    if (b.dataset.k === it.kind) b.click();
  });

  // Fill the form with existing information
  $('title').value = it.title;
  $('club').value = it.club;
  $('date').value = it.start.split('T')[0];
  $('time').value = it.start.split('T')[1] || '';
  $('etime').value = it.end ? it.end.split('T')[1] || '' : '';
  $('loc').value = it.location || '';
  $('desc').value = it.description || '';
  $('prio').value = it.priority;

  $('add').textContent = 'Save changes';
  $('cancelEdit').hidden = false;

  $('ferr').textContent = 'Editing: ' + it.title;
  $('ferr').className = 'ev-err';

  $('iform').scrollIntoView({
    behavior: 'smooth',
    block: 'center'
  });

  $('title').focus();
}

function cancelEditing() {
  editingId = null;

  $('title').value = '';
  $('desc').value = '';
  $('loc').value = '';
  $('time').value = '';
  $('etime').value = '';
  $('ferr').textContent = '';

  $('add').textContent =
    kind === 'event' ? 'Add event' : 'Add deadline';

  $('cancelEdit').hidden = true;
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
$('cancelEdit').onclick = cancelEditing;

renderAll();
// Collapse and expand recommendations

let recsCollapsed = localStorage.getItem('recsCollapsed') === 'true';

function updateRecVisibility() {

    $('recContent').hidden = recsCollapsed;

    $('toggleRecs').textContent = recsCollapsed
        ? 'Show recommendations ▼'
        : 'Hide recommendations ▲';

    $('toggleRecs').setAttribute(
        'aria-expanded', String(!recsCollapsed)
    );
}

$('toggleRecs').onclick = () => {

    recsCollapsed = !recsCollapsed;

    localStorage.setItem('recsCollapsed', recsCollapsed);

    updateRecVisibility();
};

updateRecVisibility();
api('GET', '/api/state').then(s => {

  CLUBS = s.clubs;
  picks = s.picks;
  groups = s.groups;
  items = s.items.map(prep);
  statuses = s.statuses || {};

  renderAll();
  loadRecommendations();

}).catch(e => {

  $('clubs').innerHTML =
    `<div class="ev-empty">Couldn't load: ${esc(e.message)}</div>`;

});
}

/* ==========================================
   SMART SCHEDULER
   ========================================== */

if (document.getElementById('ssForm')) {

    const ss = id => document.getElementById(id);

    // Use the same anonymous user ID as events.html
    let uid = localStorage.getItem('ev_uid');

    if (!uid) {
        uid = crypto.randomUUID();
        localStorage.setItem('ev_uid', uid);
    }

    let deadlines = [];

    let estimates = {};

    try {
        estimates = JSON.parse(
            localStorage.getItem('ss_estimates') || '{}'
        );
    } catch (e) {
        estimates = {};
    }


    // Escape user-entered text before inserting HTML
    function ssEscape(value) {

        return String(value ?? '').replace(
            /[&<>"']/g,
            char => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            })[char]
        );

    }


    async function ssApi(method, url, body) {

        const response = await fetch(url, {

            method,

            headers: {
                'Content-Type': 'application/json',
                'X-User': uid
            },

            body: body === undefined
                ? undefined
                : JSON.stringify(body)

        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || 'Request failed.'
            );
        }

        return result;

    }


    // Convert a local date into YYYY-MM-DD
    function ssDate(date) {

        const y = date.getFullYear();

        const m = String(
            date.getMonth() + 1
        ).padStart(2, '0');

        const d = String(
            date.getDate()
        ).padStart(2, '0');

        return `${y}-${m}-${d}`;

    }


    function ssMonday(value) {

        const date = new Date(value + 'T00:00:00');

        const offset = (date.getDay() + 6) % 7;

        date.setDate(date.getDate() - offset);

        return date;

    }


    function ssHours(minutes) {

        const hours = Math.floor(minutes / 60);
        const rest = minutes % 60;

        if (!rest) return `${hours}h`;

        if (!hours) return `${rest}m`;

        return `${hours}h ${rest}m`;

    }


    function ssTime(value) {

        if (!value || !value.includes('T')) {
            return 'All day';
        }

        const date = new Date(value);

        return date.toLocaleTimeString([], {
            hour: 'numeric',
            minute: '2-digit'
        });

    }


    // --------------------------------------
    // Display upcoming deadlines
    // --------------------------------------

    function renderSchedulerTasks() {

        const monday = ssMonday(ss('ssWeek').value);

        const limit = new Date(monday);

        // Include deadlines in the following week
        limit.setDate(limit.getDate() + 14);

        const now = new Date();

        const lower = new Date(
            Math.max(monday.getTime(), now.getTime())
        );

        const upcoming = deadlines.filter(task => {

            let due;

            if (task.start.includes('T')) {

                due = new Date(task.start);

            } else {

                due = new Date(task.start + 'T00:00:00');
                due.setDate(due.getDate() + 1);

            }

            return due > lower && due <= limit;

        });

        upcoming.sort(
            (a, b) => a.start.localeCompare(b.start)
        );

        if (!upcoming.length) {

            ss('ssTasks').innerHTML = `
                <div class="ss-empty">
                    No upcoming deadlines for this period.
                </div>
            `;

            return;

        }

        const priorities = {
            1: 'High',
            2: 'Normal',
            3: 'Low'
        };

        ss('ssTasks').innerHTML = upcoming.map(task => `

            <div class="ss-task">

                <div>

                    <strong>
                        ${ssEscape(task.title)}
                    </strong>

                    <small>
                        Due ${ssEscape(task.start.replace('T', ' '))}
                        · ${priorities[task.priority]} priority
                    </small>

                </div>

                <label class="ss-task-hours">

                    <input
                        type="number"
                        class="ss-estimate"
                        data-id="${ssEscape(task.id)}"
                        min="0"
                        max="1000"
                        step="0.25"
                        value="${Number(estimates[task.id] ?? 60) / 60}"
                        required
                    >

                    hrs

                </label>

            </div>

        `).join('');

        ss('ssTasks').querySelectorAll('.ss-estimate')
            .forEach(input => {

                input.onchange = () => {

                    if (!input.checkValidity()) return;

                    estimates[input.dataset.id] =
                        Math.round(Number(input.value) * 60);

                    localStorage.setItem(
                        'ss_estimates',
                        JSON.stringify(estimates)
                    );

                };

            });

    }


    // --------------------------------------
    // Render generated weekly schedule
    // --------------------------------------

    function renderSmartSchedule(result) {

        const first = new Date(
            result.week + 'T00:00:00'
        );

        const last = new Date(
            result.week_end + 'T00:00:00'
        );

        const format = {
            month: 'short',
            day: 'numeric'
        };

        ss('ssWeekTitle').textContent =
            'Your recommended schedule · ' +
            first.toLocaleDateString([], format) +
            ' – ' +
            last.toLocaleDateString([], format);

        ss('ssAvailable').textContent =
            ssHours(result.available);

        ss('ssScheduled').textContent =
            ssHours(result.scheduled);

        const count = result.days.reduce(
            (total, day) => total + day.blocks.filter(
                block => block.type === 'study'
            ).length,
            0
        );

        ss('ssCount').textContent = count;

        ss('ssCalendar').innerHTML = result.days.map(day => {

            const date = new Date(
                day.date + 'T00:00:00'
            );

            const heading = date.toLocaleDateString([], {
                weekday: 'short',
                month: 'short',
                day: 'numeric'
            });

            const blocks = day.blocks.map(block => {

                let timing = ssTime(block.start);

                if (block.end) {
                    timing += ' – ' + ssTime(block.end);
                }

                let title = block.title;

                if (block.type === 'study') {
                    title = 'Study: ' + title;
                }

                if (block.type === 'deadline') {
                    title = 'Due: ' + title;
                }

                return `

                    <div class="ss-block ss-${ssEscape(block.type)}">

                        <strong>
                            ${ssEscape(title)}
                        </strong>

                        <small>
                            ${ssEscape(timing)}
                        </small>

                        ${block.type === 'study' ? `
                            <small>
                                ${ssHours(block.minutes)}
                            </small>
                        ` : ''}

                    </div>

                `;

            }).join('');

            return `

                <div class="ss-day">

                    <div class="ss-day-header">

                        <h3>${ssEscape(heading)}</h3>

                        <small>
                            ${ssHours(day.scheduled)} studying
                        </small>

                    </div>

                    ${blocks || `
                        <div class="ss-empty">
                            No scheduled commitments
                        </div>
                    `}

                </div>

            `;

        }).join('');

        ss('ssResult').hidden = false;
        ss('ssDownload').hidden = false;

        ss('ssResult').scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });

    }


    // --------------------------------------
    // Generate schedule
    // --------------------------------------

    ss('ssForm').onsubmit = async event => {

        event.preventDefault();

        ss('ssError').textContent = '';

        ss('ssGenerate').disabled = true;

        ss('ssGenerate').textContent =
            'Generating your schedule...';

        try {

            // Collect the latest workload estimates
            document.querySelectorAll('.ss-estimate')
                .forEach(input => {

                    estimates[input.dataset.id] =
                        Math.round(Number(input.value) * 60);

                });

            localStorage.setItem(
                'ss_estimates',
                JSON.stringify(estimates)
            );

            const now = new Date();

            const localNow =
                ssDate(now) + 'T' +
                String(now.getHours()).padStart(2, '0') +
                ':' +
                String(now.getMinutes()).padStart(2, '0');

            const body = {

                week: ss('ssWeek').value,

                earliest: ss('ssEarliest').value,

                latest: ss('ssLatest').value,

                session: Number(ss('ssSession').value),

                rest: Number(ss('ssBreak').value),

                weekends: ss('ssWeekends').checked,

                meals: ss('ssMeals').checked,

                estimates,

                now: localNow

            };

            const result = await ssApi(
                'POST',
                '/api/smart-schedule',
                body
            );

            renderSmartSchedule(result);

        } catch (error) {

            ss('ssError').textContent = error.message;

        } finally {

            ss('ssGenerate').disabled = false;

            ss('ssGenerate').textContent =
                'Regenerate smart schedule';

        }

    };


    // --------------------------------------
    // Initialize scheduler
    // --------------------------------------

    ss('ssWeek').value = ssDate(
        ssMonday(ssDate(new Date()))
    );

    ss('ssWeek').onchange = () => {

        if (!ss('ssWeek').value) return;

        ss('ssWeek').value = ssDate(
            ssMonday(ss('ssWeek').value)
        );

        renderSchedulerTasks();

        ss('ssResult').hidden = true;
        ss('ssDownload').hidden = true;

    };


    ssApi('GET', '/api/state').then(state => {

        deadlines = state.items.filter(
            item => item.kind === 'deadline' && !item.done
        );

        renderSchedulerTasks();

        ss('ssGenerate').disabled = false;

    }).catch(error => {

        ss('ssTasks').textContent =
            'Could not load your deadlines: ' + error.message;

    });

}
