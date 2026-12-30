/* Reads records.json and meta.json (made by scripts/build.py). Draws one table of apps with filters, and a page for each app. */
{
const $ = s => document.querySelector(s), main = $('#main');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('en-IN'), short = n => n >= 1e7 ? nf.format(+(n / 1e7).toFixed(2)) + ' crore' : n >= 1e5 ? nf.format(+(n / 1e5).toFixed(2)) + ' lakh' : nf.format(n);
const least = n => short(n) + '+', rs = n => '₹' + short(n), many = (n, w) => `${nf.format(n)} ${w}${n === 1 ? '' : 's'}`;
const day = s => { const [y, m, d] = s.split('-'); return [d && +d, m && 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m - 1], y].filter(Boolean).join(' ') };
const link = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`, host = u => new URL(u).hostname.replace(/^www\./, '');
const none = t => `<span class="none">${t}</span>`, L5 = 1e5;
const flag = a => a.status === 'Not maintained' ? 'No recent update' : a.status === 'Withdrawn' ? 'Withdrawn' : '';
let A = [], M = {}, by = {};

/* Each filter: label, then its choices as [name, test]. Departments and builders are added once the data is in. */
const F = {
  dept: ['Department', []],
  type: ['Type of app', [['Major apps', a => a.type === 'Major'], ['Made for an event', a => a.type === 'Event or one-time'], ['Other apps', a => a.type === 'Other ongoing' || a.type === 'Unclear']]],
  cost: ['Cost', [['Any public cost', a => a.cash], ['Cost of the app itself', a => a.cash?.scope === 'The app'], ['Cost of the whole project', a => a.cash?.scope === 'Whole project'], ['Not public', a => !a.cash]]],
  loads: ['Downloads', [['10 lakh or more', a => a.downloads >= 10 * L5], ['1 lakh to 10 lakh', a => a.downloads >= L5 && a.downloads < 10 * L5], ['Under 1 lakh', a => a.downloads && a.downloads < L5], ['Not public', a => !a.downloads]]],
  rate: ['Google Play rating', [['4 and above', a => a.rating >= 4], ['3 to 3.9', a => a.rating >= 3 && a.rating < 4], ['Below 3', a => a.rating && a.rating < 3], ['No rating found', a => !a.rating]]],
  store: ['Store', [['Google Play', a => a.package || a.downloads], ['App Store', a => a.status !== 'Withdrawn' && (a.apple || a.ios === 'Yes')]]],
  upd: ['Last update', [['In the past year', a => a.last_updated >= M.year], ['Over a year ago', a => a.last_updated && a.last_updated < M.year], ['Withdrawn', a => a.status === 'Withdrawn'], ['Not known', a => !a.last_updated]]],
  maker: ['Built by', []],
};
const SORT = { downloads: ['Most downloads', a => a.downloads], cost: ['Highest cost', a => a.cash?.amount_inr], rating: ['Best rated', a => a.rating], updated: ['Newest update', a => a.last_updated], name: ['Name', () => 0] };
const START = { q: '', sort: 'downloads', all: false, ...Object.fromEntries(Object.keys(F).map(k => [k, ''])) }, PAGE = 40;
const S = { ...START };

/* ---------- the table ---------- */
const select = (id, label, opts, any) => `<label class="oy-input">${label}<select id="${id}">${any ? `<option value="">${any}</option>` : ''}${opts.map(([v, t]) => `<option value="${esc(v)}"${v === S[id] ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const cost = a => a.cash ? `<b>${rs(a.cash.amount_inr)}</b><small>${a.cash.scope === 'The app' ? esc(a.cash.stage) : `Whole project, ${esc(a.cash.stage.toLowerCase())}`}</small>` : none('Not public');
const play = a => a.downloads ? `<b>${least(a.downloads)}</b><small>${a.rating ? `${a.rating.toFixed(1)} ★${a.reviews ? ` from ${nf.format(a.reviews)}` : ''}` : 'No rating found'}</small>` : none('Not found');
const apple = a => a.status === 'Withdrawn' ? none('Withdrawn') : a.apple?.rating ? `<b>${a.apple.rating.toFixed(1)} ★</b><small>from ${nf.format(a.apple.ratings)}</small>` : a.apple || a.ios === 'Yes' ? '<b>Available</b><small>No rating found</small>' : none('Not found');
function list() {
  const words = S.q.toLowerCase().split(/\s+/), tests = Object.keys(F).filter(k => S[k]).map(k => F[k][1].find(o => o[0] === S[k])[1]), val = SORT[S.sort][1];
  const L = A.filter(a => words.every(w => a.text.includes(w)) && tests.every(t => t(a))).sort((a, b) => { const x = val(a) || 0, y = val(b) || 0; return (x < y ? 1 : x > y ? -1 : (b.downloads || 0) * (S.sort !== 'name') - (a.downloads || 0) * (S.sort !== 'name')) || a.name.localeCompare(b.name) });
  $('#count').innerHTML = `<b>${L.length === A.length ? many(L.length, 'app') : `${L.length} of ${many(A.length, 'app')}`}</b>${S.q || tests.length ? '<button class="oy-btn quiet small" data-clear>Clear filters</button>' : ''}`;
  $('#list').innerHTML = !L.length ? '<p class="empty">No app matches. Change a filter, or clear them all.</p>' : `<table class="apps"><thead><tr><th>App</th><th>Department</th><th>Cost</th><th>Google Play<small>downloads and rating</small></th><th>App Store<small>rating only</small></th><th>Last update</th></tr></thead><tbody>${L.slice(0, S.all ? L.length : PAGE).map(a => `<tr>
    <td><a href="#app-${a.id}">${esc(a.name)}</a><span>${esc(a.purpose || 'Purpose not known')}</span></td>
    <td data-l="Department">${a.department === 'Not confirmed' ? none('Not known') : esc(a.department)}</td><td data-l="Cost">${cost(a)}</td><td data-l="Google Play">${play(a)}</td><td data-l="App Store">${apple(a)}</td>
    <td data-l="Last update">${a.last_updated ? day(a.last_updated.slice(0, 7)) : flag(a) ? '' : none('Not known')}${flag(a) ? `<span class="oy-tag">${flag(a)}</span>` : ''}</td></tr>`).join('')}</tbody></table>${!S.all && L.length > PAGE ? `<button class="oy-btn" data-all>Show all ${L.length} apps</button>` : ''}`;
}
function home() {
  main.innerHTML = `<div class="oy-bento"><section class="oy-sheet opener" style="--w:8;--m:12"><h1 class="oy-hero">See the apps Keralam built</h1><p class="oy-lede">${A.length} mobile apps from the Government of Keralam: what they cost, how many people downloaded them, and what users say.</p></section>
    <section class="oy-sheet cover" data-surface="black" style="--w:4;--m:12"><div class="oy-art">${$('#mess').innerHTML}</div><p class="oy-pill oy-glass">Independent record, v1</p></section></div>
  <section class="oy-sheet table"><div class="filters"><label class="oy-input search">Search<input id="q" type="search" placeholder="App, department or builder" value="${esc(S.q)}"></label>${Object.entries(F).map(([k, [label, opts]]) => select(k, label, opts.map(o => [o[0], o[0]]), 'All')).join('')}${select('sort', 'Sort by', Object.entries(SORT).map(([k, v]) => [k, v[0]]))}</div>
    <div id="count" role="status"></div><div id="list"></div>
    <p class="oy-small">Google shows only a minimum for downloads. Apple doesn’t publish downloads at all. “Not public” and “Not found” mean no public figure was found, not that the figure is zero. <a href="#about">How to read the figures</a></p></section>`;
  list(); settle();
}

/* ---------- one app ---------- */
function detail(a) {
  const cash = M.money.filter(m => m.app_id === a.id), V = M.reviews.filter(r => r.app_id === a.id), like = [...new Set(M.overlaps.filter(o => o.apps.includes(a.id)).flatMap(o => o.apps))].filter(i => i !== a.id && by[i]);
  const row = (t, d) => `<dt>${t}</dt><dd>${d || none('Not known')}</dd>`, src = [...new Set([a.source_url, a.evidence_url].filter(Boolean))], gp = a.package ? `https://play.google.com/store/apps/details?id=${a.package}` : '';
  const say = (v, title) => { const g = V.filter(r => r.view === v).sort((x, y) => (y.date || '').localeCompare(x.date || '')); return `<div><h3>${title}</h3>${g.length ? `<ul class="says">${g.map(r => `<li><p>${esc(r.says)}</p><span class="oy-small">${link(r.url, r.store)}${r.date ? ', ' + day(r.date) : ''}</span></li>`).join('')}</ul>` : `<p class="none">None among the reviews read.</p>`}</div>` };
  const store = (name, cells, u) => `<tr><th scope="row">${u ? link(u, name) : name}</th>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  main.innerHTML = `<div class="oy-bento"><section class="oy-sheet opener" style="--w:8;--m:12"><div class="oy-stack"><a class="back" href="#apps">← All apps</a><h1 class="oy-hero">${esc(a.name)}</h1><p class="oy-lede">${esc(a.purpose || 'What this app does has not been confirmed.')}</p></div>${flag(a) ? `<p><span class="oy-tag">${flag(a)}</span></p>` : ''}</section>
    <section class="oy-sheet costs" data-surface="black" style="--w:4;--m:12"><h2>Cost</h2>${cash.map(m => `<div><b class="sum">${rs(m.amount_inr)}</b><p><b>${esc(m.stage)}${m.scope === 'The app' ? '' : ', for the whole project'}</b></p><p>${esc(m.covers)}${m.fy === 'Not stated' ? '' : ', ' + esc(m.fy)}.${m.payee ? ` Paid to ${esc(m.payee)}.` : ''} ${esc(m.note)}</p><p class="oy-small">${m.sources.map(i => { const s = M.sources.find(x => x.id === i); return link(s.url, s.publisher) }).join(', ')}</p></div>`).join('') || '<div><b class="sum">Not public</b><p>No tender, contract or payment for this app was found.</p></div>'}</section></div>
  <div class="oy-bento"><section class="oy-sheet" style="--w:7;--m:12"><h2>On the stores</h2><table class="stores"><thead><tr><th></th><th>Downloads</th><th>Rating</th><th>Reviews</th></tr></thead><tbody>
      ${store('Google Play', [a.downloads ? `<b>${least(a.downloads)}</b>` : none('Not found'), a.rating ? `<b>${a.rating.toFixed(1)} ★</b>` : none('Not found'), a.reviews ? `<b>${nf.format(a.reviews)}</b>` : none('Not found')], a.status === 'Withdrawn' ? '' : gp)}
      ${store('App Store', [none('Never published'), a.apple?.rating ? `<b>${a.apple.rating.toFixed(1)} ★</b>` : none('Not found'), a.apple?.ratings ? `<b>${nf.format(a.apple.ratings)}</b>` : none('Not found')], a.apple?.url)}</tbody></table>
      <p class="oy-small">${[a.figures_seen && a.figures_seen !== 'Undated' && a.downloads && `Google Play figures seen ${esc(a.figures_seen)}.`, a.apple?.rating && `App Store India figures seen ${day(a.apple.seen)}.`].filter(Boolean).join(' ')}</p></section>
    <section class="oy-sheet" style="--w:5;--m:12"><h2>The facts</h2><dl>${row('Department', a.department === 'Not confirmed' ? '' : esc(a.department))}${row('Run by', a.agency === 'To confirm' ? '' : esc(a.agency))}${row('Built by', a.makers.map(esc).join(', '))}${row(a.since_basis, esc(a.launched))}${row('Last update', a.last_updated && day(a.last_updated))}</dl></section></div>
  <section class="oy-sheet"><div><h2>What people say</h2><p class="sub">${V.length ? `${many(V.length, 'public review')}, shortened in our own words. They show some people’s experience and are not a survey.` : `No written reviews have been read for this app yet.${a.status !== 'Withdrawn' && gp ? ' ' + link(gp, 'See them on Google Play') : ''}`}</p></div>${V.length ? `<div class="two">${say('Praise', 'What works')}${say('Complaint', 'What goes wrong')}</div>` : ''}</section>
  <section class="oy-sheet"><h2>Sources${a.note ? ' and notes' : ''}</h2>${a.note ? `<p>${esc(a.note)}</p>` : ''}<p>${src.map(u => link(u, host(u))).join(', ')}</p>${like.length ? `<div><h3>Similar apps</h3><div class="chips">${like.map(i => `<a class="oy-chip" href="#app-${i}">${esc(by[i].name)}</a>`).join('')}</div></div>` : ''}</section>`;
}
function about() {
  const n = f => A.filter(f).length;
  main.innerHTML = `<section class="oy-sheet"><a class="back" href="#apps">← All apps</a><h1 class="oy-hero">Check before you quote</h1><p class="oy-lede">This is an independent record, not a government website.</p>
  <dl class="notes"><dt>Cost</dt><dd>Found for ${n(a => a.cash)} of ${A.length} apps. “Whole project” means the money covers much more than the app. The word beside each amount says its stage: an estimate or a budget is not money spent.</dd>
  <dt>Google Play</dt><dd>Google shows only a minimum for downloads, such as “5 lakh+”. A figure was found for ${n(a => a.downloads)} apps.</dd>
  <dt>App Store</dt><dd>Apple never publishes downloads, only ratings, and they differ by country. These are for India. The App Store has been checked for the most used apps only.</dd>
  <dt>What people say</dt><dd>A few public reviews for ${new Set(M.reviews.map(r => r.app_id)).size} apps, shortened in our words, with a link to the store. Names are left out.</dd>
  <dt>No recent update</dt><dd>The app had gone 18 months or more without an update when last seen.</dd>
  <dt>Dates</dt><dd>Store figures change. The newest reading here is from ${day(M.as_of)}.</dd>
  <dt>Not searched yet</dt><dd>${M.departments.filter(d => d.coverage === 'Not searched yet').map(d => esc(d.name)).join(', ')}.</dd></dl></section>`;
}

/* The dots gather into the tile once, on the first visit. */
let settled = false;
function settle() {
  const f = $('.cover .oy-field'); if (settled || !f) return; settled = true; if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const c of f.querySelectorAll('circle')) c.animate([{ transform: `translate(${(Math.random() - .8) * 360}px,${(Math.random() - .5) * 400}px)` }, { transform: 'none' }], { duration: 760, delay: Math.max(0, c.cx.baseVal.value / 400) * 160, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
  f.querySelector('.one').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 640, fill: 'backwards' });
}

let at = null, place = 0;                     // place: where the reader was in the table, to return there from an app
function route() {
  const h = location.hash.slice(1), id = h.replace(/^(app|record)-/, ''), v = id !== h && by[id] ? id : h === 'about' ? 'about' : 'apps';
  if (v === at) return; if (at === 'apps') place = scrollY; at = v;
  v === 'apps' ? home() : v === 'about' ? about() : detail(by[v]);
  document.title = by[v] ? `${by[v].name} | Keralam Stack` : 'Keralam Stack'; scrollTo(0, v === 'apps' ? place : 0);
  document.querySelectorAll('.top nav a').forEach(a => a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
addEventListener('hashchange', route);
addEventListener('scroll', () => { if (at === 'apps') place = scrollY }, { passive: true });
addEventListener('click', e => {
  const d = e.target.closest('button,a')?.dataset; if (!d) return;
  if ('all' in d) { S.all = true; list() }
  else if ('clear' in d) { Object.assign(S, START, { sort: S.sort }); $('#q').value = ''; Object.keys(F).forEach(k => $('#' + k).value = ''); list(); $('#q').focus({ preventScroll: true }) }
  else if ('skip' in d) { e.preventDefault(); main.focus() }
});
addEventListener('input', e => { if (e.target.id in S) { S[e.target.id] = e.target.value; S.all = false; list() } });

(async () => {
  try { [A, M] = await Promise.all(['records.json', 'meta.json'].map(async u => { const r = await fetch(u); if (!r.ok) throw Error(r.status); return r.json() })) }
  catch { main.innerHTML = '<section class="oy-sheet"><p>The apps did not load. Reload the page to try again.</p></section>'; return }
  A = A.filter(a => a.status !== 'Not launched');          // announced only, never built
  const org = Object.fromEntries(M.organisations.map(o => [o.id, o])); M.year = `${M.as_of.slice(0, 4) - 1}${M.as_of.slice(4)}`;
  A.forEach(a => {
    by[a.id] = a; a.cash = M.money.filter(m => m.app_id === a.id).sort((x, y) => y.amount_inr - x.amount_inr)[0]; a.apple = M.app_store.find(x => x.app_id === a.id);
    const o = [...new Set(M.roles.filter(r => r.app_id === a.id).map(r => r.org_id))].map(i => org[i]); a.makers = o.map(x => x.name); a.kinds = o.map(x => x.type);
    a.text = [a.name, a.purpose, a.agency, a.department, a.publisher, ...a.makers].join(' ').toLowerCase();
  });
  F.dept[1] = [...new Set(A.map(a => a.department))].filter(d => d !== 'Not confirmed').sort().map(d => [d, a => a.department === d]);
  F.maker[1] = [['State body', 'A state body'], ['Central body', 'A central body'], ['Private company', 'A private company'], ['Other public or joint company', 'A joint company']].map(([t, n]) => [n, a => a.kinds.includes(t)]).concat([['Not known', a => !a.makers.length]]);
  $('#version').textContent = 'v1, ' + day(M.as_of); route();
})();
}
