/* Reads records.json and meta.json (made by scripts/build.py). Draws one list of apps, a panel for each app, and the About page. */
{
const $ = s => document.querySelector(s), main = $('#main'), sheet = $('#sheet');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('en-IN'), short = n => n >= 1e7 ? nf.format(+(n / 1e7).toFixed(2)) + ' crore' : n >= 1e5 ? nf.format(+(n / 1e5).toFixed(2)) + ' lakh' : nf.format(n);
const least = n => n ? short(n) + '+' : '';
const day = s => { const [y, m, d] = s.split('-'); return [d && +d, 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m - 1], y].filter(Boolean).join(' ') };
const link = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`, host = u => new URL(u).hostname.replace(/^www\./, '');
const LISTS = { // hash: title, line under it, which apps
  all: ['', '', () => true],
  major: ['Major apps', 'At least 1 lakh downloads, for everyday use.', a => a.type === 'Major'],
  event: ['Made for an event', 'Festivals, elections, exam results, emergencies and campaigns.', a => a.type === 'Event or one-time'],
  other: ['Other apps', 'Smaller apps, staff apps, and apps with little public information.', a => a.type === 'Other ongoing' || a.type === 'Unclear'],
};
const SORTS = { downloads: 'Most downloaded', rating: 'Best rated', last_updated: 'Recently updated', name: 'Name' }, PAGE = 30;
const S = { q: '', dept: '', sort: 'downloads', all: false };
let A = [], M = {}, by = {}, view = '';

const select = (id, label, opts) => `<label class="oy-input">${label}<select id="${id}">${opts.map(([v, t]) => `<option value="${esc(v)}"${v === S[id] ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const flag = a => a.status === 'Not maintained' ? 'No recent update' : a.status === 'Withdrawn' ? 'Withdrawn' : '';

function list() {
  const pool = A.filter(LISTS[view][2]), depts = [...new Set(pool.map(a => a.department))].filter(d => d !== 'Not confirmed').sort(), words = S.q.toLowerCase().split(/\s+/);
  const L = pool.filter(a => (!S.dept || a.department === S.dept) && words.every(w => a.text.includes(w))).sort((a, b) => {
    const x = a[S.sort], y = b[S.sort], down = (b.downloads || 0) - (a.downloads || 0);
    return (S.sort === 'name' ? 0 : !x || !y ? !x - !y : x < y ? 1 : x > y ? -1 : down) || a.name.localeCompare(b.name);
  });
  $('#list').innerHTML = (L.length ? `<ul class="apps">${L.slice(0, S.all ? L.length : PAGE).map(a => `<li><button data-app="${a.id}"><span class="who"><b>${esc(a.name)}</b><span>${esc(a.purpose || 'Purpose not known')}</span>${flag(a) ? `<span class="oy-tag">${flag(a)}</span>` : ''}</span><span class="dept">${a.department === 'Not confirmed' ? '' : esc(a.department)}</span><span class="n">${a.downloads ? `<b>${least(a.downloads)}</b> <small>downloads</small>` : ''}</span><span class="n">${a.rating ? `<b>${a.rating.toFixed(1)}</b> <small>rating</small>` : ''}</span></button></li>`).join('')}</ul>` : '<p class="none">No app matches. Try another word or department.</p>') + (!S.all && L.length > PAGE ? `<button class="oy-btn" data-all>Show all ${L.length}</button>` : '');
  if (S.dept && !depts.includes(S.dept)) { S.dept = ''; return list() }
}
function apps() {
  const [title, line, test] = LISTS[view], pool = A.filter(test), depts = [...new Set(pool.map(a => a.department))].filter(d => d !== 'Not confirmed').sort();
  main.innerHTML = (view === 'all' ? `<div class="oy-bento"><section class="oy-sheet opener" style="--w:7;--m:12"><h1 class="oy-hero">See the apps Keralam built</h1><p class="oy-lede">${A.length} mobile apps from the Government of Keralam, with at least ${short(A.reduce((t, a) => t + (a.downloads || 0), 0))} downloads between them.</p></section>
    <section class="oy-sheet cover" data-surface="black" style="--w:5;--m:12"><div class="oy-art">${$('#mess').innerHTML}</div><p class="oy-pill oy-glass">Independent record, v1</p></section></div>` : '')
  + `<section class="oy-sheet">${view === 'all' ? '<h2 class="sr">All apps</h2>' : `<div><h1 class="oy-title">${title}</h1><p class="oy-lede">${line}</p></div>`}<div class="fields"><label class="oy-input search">Search<input id="q" type="search" value="${esc(S.q)}"></label>${pool.length > 10 ? select('dept', 'Department', [['', 'All departments'], ...depts.map(d => [d, d])]) + select('sort', 'Sort by', Object.entries(SORTS)) : ''}</div><div id="list"></div></section>`;
  list(); settle();
}
function about() {
  main.innerHTML = `<section class="oy-sheet prose"><h1 class="oy-hero">Check before you quote</h1>
  <p class="oy-lede">This is an independent record, not a government website.</p>
  <dl><dt>Downloads</dt><dd>Google Play shows only a minimum, such as “5 lakh+”. Apple shows none, and nobody publishes active users.</dd>
  <dt>Blank figures</dt><dd>No public figure was found. It does not mean nobody uses the app.</dd>
  <dt>Dates</dt><dd>Store figures change. Where it is known, each app shows the date its figures were seen. The last reading was on ${day(M.as_of)}.</dd>
  <dt>No recent update</dt><dd>It had gone 18 months or more without an update when last seen.</dd>
  <dt>Cost</dt><dd>A public cost was found for only ${new Set(M.money.map(m => m.app_id).filter(i => by[i])).size} of the ${A.length} apps.</dd>
  <dt>Not searched yet</dt><dd>${M.departments.filter(d => d.coverage === 'Not searched yet').map(d => esc(d.name)).join(', ')}.</dd></dl></section>`;
}

/* ---------- one app ---------- */
function open(a) {
  const cash = M.money.filter(m => m.app_id === a.id), makers = M.roles.filter(r => r.app_id === a.id).map(r => M.organisations.find(o => o.id === r.org_id).name), like = [...new Set(M.overlaps.filter(o => o.apps.includes(a.id)).flatMap(o => o.apps))].filter(i => i !== a.id && by[i]);
  const row = (t, d) => d ? `<dt>${t}</dt><dd>${d}</dd>` : '', src = [...new Set([a.source_url, a.evidence_url].filter(Boolean))], play = a.package && a.status !== 'Withdrawn' && !src.some(u => u.includes('play.google')) ? `https://play.google.com/store/apps/details?id=${a.package}` : '';
  sheet.innerHTML = `<div class="in"><button class="oy-btn small" data-close autofocus>Close</button>
  <div><h2 id="sheet-title">${esc(a.name)}</h2><p class="oy-lede">${esc(a.purpose || 'What this app does has not been confirmed.')}</p>${flag(a) ? `<p><span class="oy-tag">${flag(a)}</span></p>` : ''}</div>
  ${a.downloads || a.rating ? `<div class="figs">${[[least(a.downloads), 'downloads'], [a.rating && a.rating.toFixed(1), 'rating'], [a.reviews && nf.format(a.reviews), 'reviews']].filter(x => x[0]).map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('')}</div>` : '<p>No public download or rating figure was found.</p>'}
  <dl>${row('Department', a.department === 'Not confirmed' ? '' : esc(a.department))}${row('Run by', a.agency === 'To confirm' ? '' : esc(a.agency))}${row('Built by', [...new Set(makers)].map(esc).join(', '))}${row(a.since_basis, esc(a.launched))}${row('Last update', a.last_updated && day(a.last_updated))}${row('Cost', cash.map(m => `₹${short(m.amount_inr)} (${esc(m.stage.toLowerCase())}). ${esc(m.covers)}${m.fy === 'Not stated' ? '' : ', ' + esc(m.fy)}. ${m.note ? esc(m.note) + ' ' : ''}${m.sources.map(i => { const s = M.sources.find(x => x.id === i); return link(s.url, s.publisher) }).join(', ')}`).join('<br>'))}${row('Note', esc(a.note))}${row('Figures seen', a.figures_seen === 'Undated' ? '' : esc(a.figures_seen))}${row('Sources', [...src.map(u => link(u, host(u))), play && link(play, 'Google Play')].filter(Boolean).join(', '))}</dl>
  ${like.length ? `<div><h3>Similar apps</h3><div class="chips">${like.map(i => `<button class="oy-chip" data-app="${i}">${esc(by[i].name)}</button>`).join('')}</div></div>` : ''}</div>`;
  if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0;
}

/* The dots gather into the tile once, on the first visit. */
let settled = false;
function settle() {
  const f = document.querySelector('.cover .oy-field'); if (settled || !f) return; settled = true; if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const c of f.querySelectorAll('circle')) c.animate([{ transform: `translate(${(Math.random() - .8) * 360}px,${(Math.random() - .5) * 400}px)` }, { transform: 'none' }], { duration: 760, delay: Math.max(0, c.cx.baseVal.value / 400) * 160, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
  f.querySelector('.one').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 640, fill: 'backwards' });
}

function show(v) {
  if (v === view) return; view = v; Object.assign(S, { q: '', dept: '', all: false });
  v === 'about' ? about() : apps(); document.body.classList.toggle('home', v === 'all'); scrollTo(0, 0);
  document.querySelectorAll('.oy-side nav a').forEach(a => { if (a.hash === '#' + v) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'center' }) } else a.removeAttribute('aria-current') });
}
function route() {
  const h = location.hash.slice(1), id = h.replace(/^(app|record)-/, '');
  if (id !== h && by[id]) { if (!view) show('all'); return open(by[id]) }
  if (sheet.open) sheet.close(); show(h === 'about' || LISTS[h] ? h : 'all');
}
sheet.addEventListener('close', () => { if (/^#(app|record)-/.test(location.hash)) history.replaceState(null, '', '#' + view) });
addEventListener('hashchange', route);
addEventListener('click', e => {
  if (e.target === sheet) return sheet.close();
  const d = e.target.closest('button,a')?.dataset; if (!d) return;
  if (d.app) location.hash = 'app-' + d.app;
  else if ('close' in d) sheet.close();
  else if ('all' in d) { S.all = true; list() }
  else if ('skip' in d) { e.preventDefault(); main.focus() }
});
addEventListener('input', e => { if (e.target.id in S) { S[e.target.id] = e.target.value.trim(); S.all = false; list() } });

(async () => {
  try { [A, M] = await Promise.all(['records.json', 'meta.json'].map(async u => { const r = await fetch(u); if (!r.ok) throw Error(r.status); return r.json() })) }
  catch { main.innerHTML = '<section class="oy-sheet"><p>The apps did not load. Reload the page to try again.</p></section>'; return }
  A = A.filter(a => a.status !== 'Not launched');          // announced only, never built
  A.forEach(a => { by[a.id] = a; a.text = [a.name, a.purpose, a.agency, a.department, a.publisher].join(' ').toLowerCase() });
  for (const [k, l] of Object.entries(LISTS)) document.querySelector(`.oy-side a[href="#${k}"] i`).textContent = A.filter(l[2]).length;
  $('#version').textContent = 'v1, ' + day(M.as_of);
  route();
})();
}
