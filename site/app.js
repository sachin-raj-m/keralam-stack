/* Reads records.json and meta.json (made by scripts/build.py). Draws the list of apps, a page for each app, the dashboard and the departments. */
{
const $ = s => document.querySelector(s), main = $('#main');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('en-IN'), short = n => n >= 1e7 ? nf.format(+(n / 1e7).toFixed(2)) + ' crore' : n >= 1e5 ? nf.format(+(n / 1e5).toFixed(2)) + ' lakh' : nf.format(n);
const least = n => short(n) + '+', rs = n => '₹' + short(n), many = (n, w) => `${nf.format(n)} ${w}${n === 1 ? '' : 's'}`;
const day = s => { const [y, m, d] = s.split('-'); return [d && +d, m && 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m - 1], y].filter(Boolean).join(' ') };
const link = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`, host = u => new URL(u).hostname.replace(/^www\./, '');
const none = t => `<span class="none">${t}</span>`, L5 = 1e5;
const flag = a => a.status === 'Not maintained' ? 'No recent update' : a.status === 'Withdrawn' ? 'Withdrawn' : '';
let A = [], M = {}, by = {}, dep = {};

/* ---------- money ----------
   An app can have several figures, from a first estimate to a payment. Adding them would count the same money twice,
   so totals use one figure for each app: the firmest one on record. FIRM lists the stages from firmest to loosest. */
const FIRM = ['Spent', 'Owed', 'Contract', 'Tender', 'Sanction', 'Funds given', 'Budget', 'Stated cost', 'Estimate', 'Proposed', 'Disputed claim'];
const GROUP = { Spent: 'Spent', Owed: 'Approved', Contract: 'Approved', Tender: 'Approved', Sanction: 'Approved', 'Funds given': 'Approved', Budget: 'Approved' }, KINDS = ['Spent', 'Approved', 'Estimated'];
const MEANS = { Spent: 'reported as paid', Approved: 'sanctioned, budgeted or handed over', Estimated: 'estimated, stated or proposed' };
const group = m => GROUP[m.stage] || 'Estimated', firmest = L => L.slice().sort((x, y) => FIRM.indexOf(x.stage) - FIRM.indexOf(y.stage) || y.amount_inr - x.amount_inr)[0];
const sum = (L, f) => L.reduce((t, x) => t + (f(x) || 0), 0), mean = L => L.length ? sum(L, x => x) / L.length : 0;
/* A shared budget names the app but pays for other things too. It is shown on the app's page and never counted in a total. */
const SCOPE = { 'The app': 'The app', 'Whole project': 'Whole project', 'Shared budget': 'Shared budget' }, isShared = m => m.scope === 'Shared budget';
const paid = (L, k) => sum(L.filter(a => a.own && (!k || group(a.own) === k)), a => a.own.amount_inr);

/* Each filter: label, then its choices as [name, test]. Departments and builders are added once the data is in. */
const F = {
  dept: ['Department', []],
  type: ['Type of app', [['Major apps', a => a.type === 'Major'], ['Made for an event', a => a.type === 'Event or one-time'], ['Other apps', a => a.type === 'Other ongoing' || a.type === 'Unclear']]],
  cost: ['Cost', [['Any public cost', a => a.cash], ['Money spent', a => a.cash && group(a.cash) === 'Spent'], ['Money approved', a => a.cash && group(a.cash) === 'Approved'], ['Only estimated', a => a.cash && group(a.cash) === 'Estimated'], ['Only a shared budget', a => !a.cash && a.shared], ['Not public', a => !a.cash && !a.shared]]],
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
const cost = a => a.cash ? `<b>${rs(a.cash.amount_inr)}</b><small>${a.cash.scope === 'The app' ? esc(a.cash.stage) : `Whole project, ${esc(a.cash.stage.toLowerCase())}`}</small>` : a.shared ? `Shared budget<small>${rs(a.shared.amount_inr)} for this and other work</small>` : none('Not public');
const play = a => a.downloads ? `<b>${least(a.downloads)}</b><small>${a.rating ? `${a.rating.toFixed(1)} ★${a.reviews ? ` from ${nf.format(a.reviews)}` : ''}` : 'No rating found'}</small>` : none('Not found');
const apple = a => a.status === 'Withdrawn' ? none('Withdrawn') : a.apple?.rating ? `<b>${a.apple.rating.toFixed(1)} ★</b><small>from ${nf.format(a.apple.ratings)}</small>` : a.apple || a.ios === 'Yes' ? '<b>Available</b><small>No rating found</small>' : none('Not found');
const table = L => `<table class="apps"><thead><tr><th>App</th><th>Department</th><th>Cost</th><th>Google Play<small>downloads and rating</small></th><th>App Store<small>rating only</small></th><th>Last update</th></tr></thead><tbody>${L.map(a => `<tr>
    <td><a href="#app-${a.id}">${esc(a.name)}</a><span>${esc(a.purpose || 'Purpose not known')}</span></td>
    <td data-l="Department">${a.department === 'Not confirmed' ? none('Not known') : esc(a.department)}</td><td data-l="Cost">${cost(a)}</td><td data-l="Google Play">${play(a)}</td><td data-l="App Store">${apple(a)}</td>
    <td data-l="Last update">${a.last_updated ? day(a.last_updated.slice(0, 7)) : flag(a) ? '' : none('Not known')}${flag(a) ? `<span class="oy-tag">${flag(a)}</span>` : ''}</td></tr>`).join('')}</tbody></table>`;
function list() {
  const words = S.q.toLowerCase().split(/\s+/), tests = Object.keys(F).filter(k => S[k]).map(k => F[k][1].find(o => o[0] === S[k])[1]), val = SORT[S.sort][1];
  const L = A.filter(a => words.every(w => a.text.includes(w)) && tests.every(t => t(a))).sort((a, b) => { const x = val(a) || 0, y = val(b) || 0; return (x < y ? 1 : x > y ? -1 : (b.downloads || 0) * (S.sort !== 'name') - (a.downloads || 0) * (S.sort !== 'name')) || a.name.localeCompare(b.name) });
  $('#count').innerHTML = `<b>${L.length === A.length ? many(L.length, 'app') : `${L.length} of ${many(A.length, 'app')}`}</b>${S.q || tests.length ? '<button class="oy-btn quiet small" data-clear>Clear filters</button>' : ''}`;
  $('#list').innerHTML = !L.length ? '<p class="empty">No app matches. Change a filter, or clear them all.</p>' : table(S.all ? L : L.slice(0, PAGE)) + (!S.all && L.length > PAGE ? `<button class="oy-btn" data-all>Show all ${L.length} apps</button>` : '');
}
function home() {
  main.innerHTML = `<div class="oy-bento"><section class="oy-sheet opener" style="--w:8;--m:12"><h1 class="oy-hero">See the apps Keralam built</h1><p class="oy-lede">${A.length} mobile apps from the Government of Keralam: what they cost, how many people downloaded them, and what users say.</p><p><a href="#dashboard">See where the money went</a></p></section>
    <section class="oy-sheet cover" data-surface="black" style="--w:4;--m:12"><div class="oy-art">${$('#mess').innerHTML}</div><p class="oy-pill oy-glass">Independent record, v1</p></section></div>
  <section class="oy-sheet table"><div class="filters"><label class="oy-input search">Search<input id="q" type="search" placeholder="App, department or builder" value="${esc(S.q)}"></label>${Object.entries(F).map(([k, [label, opts]]) => select(k, label, opts.map(o => [o[0], o[0]]), 'All')).join('')}${select('sort', 'Sort by', Object.entries(SORT).map(([k, v]) => [k, v[0]]))}</div>
    <div id="count" role="status"></div><div id="list"></div>
    <p class="oy-small">Google shows only a minimum for downloads. Apple doesn’t publish downloads at all. “Not public” and “Not found” mean no public figure was found, not that the figure is zero. <a href="#about">How to read the figures</a></p></section>`;
  list(); settle();
}

/* ---------- shared parts ---------- */
const box = (html, w = 12, black = false, cls = '') => `<section class="oy-sheet ${cls}"${black ? ' data-surface="black"' : ''} style="--w:${w};--m:12">${html}</section>`, bento = (...x) => `<div class="oy-bento">${x.join('')}</div>`;
const figure = (n, what, more, w = 4, black = false) => box(`<div class="oy-figure"><b>${n}</b><span>${what}</span>${more ? `<small>${more}</small>` : ''}</div>`, w, black, 'fig');
const crore = n => n ? rs(n) : '₹0', key = `<div class="key">${KINDS.map(k => `<span><i class="${k}"></i>${k}: ${MEANS[k]}</span>`).join('')}</div>`;
/* One row for each label. parts: [class, value] pairs drawn end to end. */
const bars = (rows, max = Math.max(1, ...rows.map(r => sum(r.parts, p => p[1])))) => `<div class="bars">${rows.map(r => `<div class="b"><span>${r.href ? `<a href="${r.href}">${esc(r.label)}</a>` : esc(r.label)}</span><em>${r.text}</em><span class="track">${r.parts.filter(p => p[1]).map(([c, v]) => `<i class="${c}" style="width:${Math.max(.6, v / max * 100)}%"></i>`).join('')}</span></div>`).join('')}</div>`;
const money = L => KINDS.map(k => [k, paid(L, k)]);
const cites = ids => ids.map(i => { const s = M.sources.find(x => x.id === i); return link(s.url, s.publisher) }).join(', ');
const costs = (L, name) => `<div class="scroll"><table class="ledger"><thead><tr>${name ? '<th>App</th>' : ''}<th class="n">Amount</th><th>Stage</th><th>What it covers</th><th>Year</th><th>From and to</th><th>Source</th></tr></thead><tbody>${L.map(m => `<tr>${name ? `<td><a href="#app-${m.app_id}">${esc(by[m.app_id].name)}</a></td>` : ''}<td class="n" data-l="Amount"><b>${rs(m.amount_inr)}</b></td><td data-l="Stage"><span class="stage"><span class="dot ${group(m)}"></span>${esc(m.stage)}</span><small>${SCOPE[m.scope]}</small></td><td data-l="Covers">${esc(m.covers)}${m.note ? `<small>${esc(m.note)}</small>` : ''}</td><td data-l="Year">${m.fy === 'Not stated' ? none('Not stated') : `<span class="stage">${esc(m.fy)}</span>`}</td><td data-l="From and to">${esc(m.payer || '') || none('Not stated')}${m.payee ? `<small>to ${esc(m.payee)}</small>` : ''}</td><td data-l="Source">${cites(m.sources)}</td></tr>`).join('')}</tbody></table></div>`;
const byAmount = L => L.slice().sort((x, y) => y.amount_inr - x.amount_inr);

/* Budget lines that name an app and pay for other work too. Never added to what an app cost. */
const share = (a, u) => a && u != null ? `${Math.round(u / a * 100)}% used` : '';
const plan = (L, dept) => { const amt = v => v == null ? none('Not found') : v ? rs(v) : '₹0'; return `<div class="scroll"><table class="ledger plan"><thead><tr><th>Budget line</th><th class="n">Used<br>2022-23</th><th class="n">Allotted<br>2023-24</th><th class="n">Used<br>2023-24</th><th class="n">Allotted<br>2024-25</th><th class="n">Used<br>2024-25</th><th class="n">Allotted<br>2025-26</th></tr></thead><tbody>${L.map(b => `<tr><td><b>${esc(b.line)}</b><small>${dept ? `<a href="#dept-${dep[b.department].id}">${esc(b.department)}</a>` : esc(b.body)}</small></td>${[['Used 2022-23', b.spent_2223], ['Allotted 2023-24', b.allotted_2324], ['Used 2023-24', b.spent_2324, share(b.allotted_2324, b.spent_2324)], ['Allotted 2024-25', b.allotted_2425], ['Used 2024-25', b.spent_2425, share(b.allotted_2425, b.spent_2425)], ['Allotted 2025-26', b.allotted_2526, b.revised_2526 != null && b.revised_2526 !== b.allotted_2526 ? `${b.revised_2526 < b.allotted_2526 ? 'cut' : 'raised'} to ${rs(b.revised_2526)}` : '']].map(([t, v, s]) => `<td class="n" data-l="${t}">${amt(v)}${s ? `<small>${s}</small>` : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="oy-small">Each line also pays for other work, so none of this is added to what an app cost. Source: state plan statements, ${[...new Set(L.flatMap(b => b.sources))].map(i => { const s = M.sources.find(x => x.id === i); return link(s.url, (s.title.match(/20\d\d-\d\d/) || [s.title])[0]) }).join(', ')}.</p>` };

/* ---------- one app ---------- */
function detail(a) {
  const cash = M.money.filter(m => m.app_id === a.id || m.also?.includes(a.id)).sort((x, y) => isShared(x) - isShared(y) || (y === a.own) - (x === a.own) || FIRM.indexOf(x.stage) - FIRM.indexOf(y.stage)), top = a.cash, wide = a.shared, lines = M.budgets.filter(b => b.apps.includes(a.id)), V = M.reviews.filter(r => r.app_id === a.id), D = M.details.find(d => d.app_id === a.id) || {}, like = [...new Set(M.overlaps.filter(o => o.apps.includes(a.id)).flatMap(o => o.apps))].filter(i => i !== a.id && by[i]), hist = M.history.filter(h => h.app_id === a.id).sort((x, y) => x.date < y.date ? -1 : 1);
  const row = (t, d) => `<dt>${t}</dt><dd>${d || none('Not known')}</dd>`, src = [...new Set([a.source_url, a.evidence_url, D.url].filter(Boolean))], gp = a.package ? `https://play.google.com/store/apps/details?id=${a.package}` : '';
  const say = (v, title) => { const g = V.filter(r => r.view === v).sort((x, y) => (y.date || '').localeCompare(x.date || '')); return `<div><h3>${title}</h3>${g.length ? `<ul class="says">${g.map(r => `<li><p>${esc(r.says)}</p><span class="oy-small">${link(r.url, r.store)}${r.date ? ', ' + day(r.date) : ''}</span></li>`).join('')}</ul>` : `<p class="none">None among the reviews read.</p>`}</div>` };
  const store = (name, cells, u) => `<tr><th scope="row">${u ? link(u, name) : name}</th>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  const seen = h => h.measure === 'rating' ? h.value + ' ★' : h.measure === 'reviews' ? nf.format(h.value) + ' reviews' : short(h.value) + (h.measure === 'downloads at least' ? '+ downloads' : h.measure === 'downloads reported' ? ' downloads reported' : ' installs, estimated');
  main.innerHTML = bento(box(`<div class="oy-stack"><a class="back" href="#apps">← All apps</a><h1 class="oy-hero">${esc(a.name)}</h1><p class="oy-lede">${esc(a.purpose || 'What this app does has not been confirmed.')}</p></div>${flag(a) ? `<p><span class="oy-tag">${flag(a)}</span></p>` : ''}`, 8, false, 'opener'),
    box(`<h2>Cost</h2>${top ? `<div><b class="sum">${rs(top.amount_inr)}</b><p><b>${esc(top.stage)}${top.scope === 'The app' ? '' : ', for the whole project'}</b></p><p>${esc(top.covers)}${top.fy === 'Not stated' || top.covers.includes(top.fy) ? '' : ', ' + esc(top.fy)}.</p></div>` : wide ? `<div><b class="sum">Not separate</b><p><b>Linked to a shared budget of ${rs(wide.amount_inr)}</b></p><p>${esc(wide.covers)}, ${esc(wide.fy)}. The app’s own share is not public.</p></div>` : `<div><b class="sum">Not public</b><p>No tender, contract or payment for this app was found.</p></div>`}`, 4, true, 'costs'))
  + bento(box(`<h2>Why it was built</h2><p class="big">${esc(D.why || a.purpose || '') || none('Not known.')}</p>${D.features?.length ? `<div><h3>What it does</h3><ul class="ticks">${D.features.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : ''}`, 7),
    box(`<h2>Who is behind it</h2><dl>${row('Department', a.department === 'Not confirmed' ? '' : `<a href="#dept-${dep[a.department].id}">${esc(a.department)}</a>`)}${row('Run by', a.agency === 'To confirm' ? '' : esc(a.agency))}${row('Built by', a.makers.map(esc).join(', '))}${row(a.since_basis, esc(a.launched))}${row('Last update', a.last_updated && day(a.last_updated))}${row('Made for', a.audience === 'Not confirmed' ? '' : esc(a.audience))}</dl>`, 5))
  + box(`<div><h2>Tender and costs</h2><p class="sub">${esc(D.chosen || 'No record was found of how the builder was chosen.')}</p></div>${cash.length ? costs(cash) + (cash.length > 1 ? '<p class="oy-small">Some of these are stages of the same work, so don’t add them together.</p>' : '') : '<p>No amount is public. If you have an order, a tender or an RTI reply, <a href="https://github.com/sachin-raj-m/keralam-stack/issues/new" target="_blank" rel="noopener">send it in</a>.</p>'}`)
  + (lines.length ? box(`<div><h2>The budget behind it</h2><p class="sub">State budget lines that name this app, and how much of each was used.</p></div>${plan(lines)}`) : '')
  + box(`<h2>On the stores</h2><table class="stores"><thead><tr><th></th><th>Downloads</th><th>Rating</th><th>Reviews</th></tr></thead><tbody>
      ${store('Google Play', [a.downloads ? `<b>${least(a.downloads)}</b>` : none('Not found'), a.rating ? `<b>${a.rating.toFixed(1)} ★</b>` : none('Not found'), a.reviews ? `<b>${nf.format(a.reviews)}</b>` : none('Not found')], a.status === 'Withdrawn' ? '' : gp)}
      ${store('App Store', [none('Never published'), a.apple?.rating ? `<b>${a.apple.rating.toFixed(1)} ★</b>` : none('Not found'), a.apple?.ratings ? `<b>${nf.format(a.apple.ratings)}</b>` : none('Not found')], a.apple?.url)}</tbody></table>
      <p class="oy-small">${[a.figures_seen && a.figures_seen !== 'Undated' && a.downloads && `Google Play figures seen ${esc(a.figures_seen)}.`, a.apple?.rating && `App Store India figures seen ${day(a.apple.seen)}.`, hist.length && `Readings over time: ${hist.map(h => `${day(h.date)}, ${seen(h)}`).join('; ')}.`].filter(Boolean).join(' ')}</p>`)
  + box(`<div><h2>What people say</h2><p class="sub">${V.length ? `${many(V.length, 'public review')}, shortened in our own words. They show some people’s experience and are not a survey.` : `No written reviews have been read for this app yet.${a.status !== 'Withdrawn' && gp ? ' ' + link(gp, 'See them on Google Play') : ''}`}</p></div>${V.length ? `<div class="two">${say('Praise', 'What works')}${say('Complaint', 'What goes wrong')}</div>` : ''}`)
  + box(`<h2>Sources${a.note ? ' and notes' : ''}</h2>${a.note ? `<p>${esc(a.note)}</p>` : ''}<ul class="srcs">${[...cash.flatMap(m => m.sources)].filter((x, i, l) => l.indexOf(x) === i).map(i => { const x = M.sources.find(y => y.id === i); return `<li>${link(x.url, x.title)}<span class="oy-small">${esc(x.publisher)}, for the cost${x.read === 'Search extract' ? '. Read as an extract, so check the original' : ''}</span></li>` }).join('')}${src.map(u => `<li>${link(u, host(u))}</li>`).join('')}</ul>${like.length ? `<div><h3>Similar apps</h3><div class="chips">${like.map(i => `<a class="oy-chip" href="#app-${i}">${esc(by[i].name)}</a>`).join('')}</div></div>` : ''}`);
}

/* ---------- dashboard ---------- */
const DEPTS = () => M.departments.filter(d => d.name !== 'Not confirmed').map(d => ({ d, L: A.filter(a => a.department === d.name) })).filter(x => x.L.length);
function dashboard() {
  const C = A.filter(a => a.own), total = paid(A), spent = paid(A, 'Spent'), top = k => C.filter(a => group(a.own) === k).sort((a, b) => b.own.amount_inr - a.own.amount_inr)[0], part = k => `${rs(top(k).own.amount_inr)} of it is for ${esc(top(k).name)}, ${top(k).own.scope === 'The app' ? 'the app itself' : 'counting its whole project'}`, R = DEPTS(), got = A.filter(a => a.downloads), both = A.filter(a => a.rating && a.apple?.rating), bad = M.reviews.filter(r => r.view === 'Complaint' && by[r.app_id]);
  const fy = [...new Set(C.map(a => a.own.fy))].filter(y => /^\d/.test(y)).sort(), last = Math.max(...fy.map(y => +y.slice(0, 4))), first = Math.min(...fy.map(y => +y.slice(0, 4))), yrs = Array.from({ length: last - first + 1 }, (_, i) => `${first + i}-${String(first + i + 1).slice(2)}`);
  const used = M.budgets.filter(b => b.allotted_2425 && b.spent_2425 != null), per = C.filter(a => a.downloads).map(a => [a, a.own.amount_inr / a.downloads]).sort((x, y) => y[1] - x[1]), topics = [...new Set(bad.map(r => r.topic))].map(t => [t, bad.filter(r => r.topic === t).length]).sort((x, y) => y[1] - x[1]), launch = Array.from({ length: M.as_of.slice(0, 4) - 2015 }, (_, i) => 2016 + i).map(y => [y, A.filter(a => a.launch_year === y).length]);
  main.innerHTML = bento(box(`<div class="oy-stack"><h1 class="oy-hero">Follow the money</h1><p class="oy-lede">${rs(total)} is on record for the government’s apps and the projects behind them. Only ${rs(spent)} of it is confirmed as spent. A cost was found for ${C.length + A.filter(a => a.cash && !a.own).length} of ${A.length} apps, so the real total is higher.</p></div>`, 8, false, 'opener'),
      box(`<div class="oy-figure"><b>${rs(spent)}</b><span>confirmed as spent</span><small>${part('Spent')}</small></div><i class="oy-shape"></i>`, 4, true, 'proof'))
  + bento(figure(rs(paid(A, 'Approved')), 'approved', part('Approved')), figure(rs(paid(A, 'Estimated')), 'only estimated', part('Estimated'), 5), figure(A.filter(a => !a.cash).length, 'apps show no cost', `${A.filter(a => !a.cash && a.shared).length} of them are named in a shared budget`, 3))
  + box(`<div><h2>Money by year</h2><p class="sub">Each app is counted once, in the year of its firmest figure.</p></div>${key}${bars(yrs.map(y => { const L = C.filter(a => a.own.fy === y); return { label: y, parts: money(L), text: L.length ? rs(paid(L)) : none('None found') } }))}`)
  + box(`<div><h2>Money by department</h2><p class="sub">Choose a department to see its apps, costs and ratings.</p></div>${key}${bars(R.filter(x => paid(x.L)).sort((x, y) => paid(y.L) - paid(x.L)).map(x => ({ label: x.d.name, href: '#dept-' + x.d.id, parts: money(x.L), text: rs(paid(x.L)) })))}<p class="oy-small">No cost was found for the other ${R.filter(x => !paid(x.L)).length} departments with apps. <a href="#departments">See every department</a></p>`)
  + box(`<div><h2>Allotted and used</h2><p class="sub">${used.length} budget lines that name an app and have both figures for 2024-25. ${rs(sum(used, b => b.allotted_2425))} was allotted and ${rs(sum(used, b => b.spent_2425))} was used, which is ${Math.round(sum(used, b => b.spent_2425) / sum(used, b => b.allotted_2425) * 100)}%.</p></div>${plan(M.budgets.slice().sort((x, y) => (y.allotted_2425 || y.spent_2425 || 0) - (x.allotted_2425 || x.spent_2425 || 0)), true)}`)
  + box(`<div class="head"><div><h2>Every cost found</h2><p class="sub">Tenders, sanctions, budgets, estimates and payments, largest first. A shared budget pays for other work too.</p></div><button class="oy-btn" data-csv>Download CSV</button></div>${costs(byAmount(M.money.filter(m => by[m.app_id])), true)}<p class="oy-small">Some rows are stages of the same work, so this list must not be added up. The totals above use one row for each app, and leave out shared budgets.</p>`)
  + bento(box(`<h2>Cost for each download</h2><p class="sub">At most, because Google shows only a minimum. Most amounts cover far more than the app.</p>${bars(per.map(([a, v]) => ({ label: a.name, href: '#app-' + a.id, parts: [[group(a.own), v]], text: '₹' + nf.format(v < 10 ? +v.toFixed(2) : Math.round(v)) })))}`, 7),
      box(`<h2>What users complain about</h2><p class="sub">${bad.length} complaints in the ${M.reviews.filter(r => by[r.app_id]).length} reviews read. A small sample.</p>${bars(topics.map(([t, n]) => ({ label: t, parts: [['Approved', n]], text: n })))}`, 5, true))
  + bento(box(`<h2>Downloads by department</h2><p class="sub">Google Play minimums, for ${got.length} apps with a figure.</p>${bars(R.map(x => [x, sum(x.L, a => a.downloads)]).filter(x => x[1]).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([x, v]) => ({ label: x.d.name, href: '#dept-' + x.d.id, parts: [['Approved', v]], text: least(v) })))}`, 6),
      box(`<h2>Two stores, two ratings</h2><p class="sub">Apps rated on both. The number of reviews differs a lot, so small gaps mean little.</p><table class="stores pairs"><thead><tr><th>App</th><th>Google Play</th><th>App Store</th></tr></thead><tbody>${both.sort((a, b) => Math.abs(b.rating - b.apple.rating) - Math.abs(a.rating - a.apple.rating)).map(a => `<tr><th scope="row"><a href="#app-${a.id}">${esc(a.name)}</a></th><td><b>${a.rating.toFixed(1)}</b></td><td><b>${a.apple.rating.toFixed(1)}</b></td></tr>`).join('')}</tbody></table>`, 6))
  + box(`<div><h2>Apps launched each year</h2><p class="sub">The launch year is known for ${A.filter(a => a.launch_year).length} of ${A.length} apps.</p></div>${bars(launch.map(([y, n]) => ({ label: String(y), parts: [['Approved', n]], text: n })))}`);
}

/* ---------- departments ---------- */
const DS = { sort: 'money' }, DSORT = { money: ['Most money', x => paid(x.L)], apps: ['Most apps', x => x.L.length], loads: ['Most downloads', x => sum(x.L, a => a.downloads)], rate: ['Best rated', x => mean(x.L.filter(a => a.rating).map(a => a.rating))], name: ['Name', () => 0] };
function departments() {
  const R = DEPTS().sort((x, y) => DSORT[DS.sort][1](y) - DSORT[DS.sort][1](x) || x.d.name.localeCompare(y.d.name)), late = M.departments.filter(d => d.coverage === 'Not searched yet');
  main.innerHTML = bento(box(`<div class="oy-stack"><h1 class="oy-hero">Compare the departments</h1><p class="oy-lede">Which departments build apps, what is on record for them, and how people rate the result.</p></div>`, 8, false, 'opener'), box(`<div class="oy-figure"><b>${R.length}</b><span>departments with an app</span><small>${late.length} more are not searched yet</small></div><i class="oy-shape"></i>`, 4, true, 'proof'))
  + box(`<div class="fields"><label class="oy-input">Sort by<select id="dsort">${Object.entries(DSORT).map(([k, v]) => `<option value="${k}"${k === DS.sort ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label></div><table class="apps depts"><thead><tr><th>Department</th><th>Apps</th><th>Money on record</th><th>Confirmed spent</th><th>Downloads</th><th>Average rating<small>Google Play</small></th><th>Updated in<br>the past year</th></tr></thead><tbody>${R.map(({ d, L }) => { const g = L.filter(a => a.rating), n = sum(L, a => a.downloads); return `<tr><td><a href="#dept-${d.id}">${esc(d.name)}</a></td><td data-l="Apps"><b>${L.length}</b></td><td data-l="Money on record">${paid(L) ? `<b>${rs(paid(L))}</b>` : none('Not found')}</td><td data-l="Confirmed spent">${paid(L, 'Spent') ? `<b>${rs(paid(L, 'Spent'))}</b>` : none('Not found')}</td><td data-l="Downloads">${n ? `<b>${least(n)}</b>` : none('Not found')}</td><td data-l="Average rating">${g.length ? `<b>${mean(g.map(a => a.rating)).toFixed(1)} ★</b><small>${many(g.length, 'app')}</small>` : none('Not found')}</td><td data-l="Updated in the past year">${L.filter(a => a.last_updated >= M.year).length} of ${L.length}</td></tr>` }).join('')}</tbody></table><p class="oy-small">Money on record counts one figure for each app, and mixes approvals and estimates with money spent. Not searched yet: ${late.map(d => esc(d.name)).join(', ')}.</p>`, 12, false, 'table');
}
function department(d) {
  const L = A.filter(a => a.department === d.name).sort((a, b) => (b.downloads || 0) - (a.downloads || 0) || a.name.localeCompare(b.name)), ids = new Set(L.map(a => a.id)), cash = byAmount(M.money.filter(m => ids.has(m.app_id))), g = L.filter(a => a.rating), n = sum(L, a => a.downloads), rank = DEPTS().sort((x, y) => y.L.length - x.L.length).findIndex(x => x.d === d) + 1;
  const known = [['A download figure', a => a.downloads], ['A rating', a => a.rating], ['A last update', a => a.last_updated], ['A builder', a => a.makers.length], ['A launch year', a => a.launch_year], ['A cost', a => a.cash]], bad = M.reviews.filter(r => ids.has(r.app_id) && r.view === 'Complaint'), makers = [...new Set(L.flatMap(a => a.makers))], lines = M.budgets.filter(b => b.department === d.name);
  main.innerHTML = bento(box(`<div class="oy-stack"><a class="back" href="#departments">← All departments</a><h1 class="oy-hero">${esc(d.name)}</h1><p class="oy-lede">${d.name === 'Not confirmed' ? 'The sources do not say which department owns these apps.' : d.bodies ? esc(d.bodies.split('; ').join(', ')) + '.' : 'Apps made for this department.'}</p></div>`, 8, false, 'opener'),
    box(`<div class="oy-figure"><b>${paid(L) ? rs(paid(L)) : 'No cost'}</b><span>${paid(L) ? 'on record for its apps' : 'found for its apps'}</span><small>${paid(L) ? paid(L, 'Spent') ? `${rs(paid(L, 'Spent'))} is confirmed as spent` : 'None of it is confirmed as spent' : 'No tender, sanction or payment is public'}</small></div><i class="oy-shape"></i>`, 4, true, 'proof'))
  + bento(figure(L.length, L.length === 1 ? 'app' : 'apps', d.name === 'Not confirmed' || rank < 1 ? '' : `Number ${rank} of ${DEPTS().length} departments`, 3), figure(n ? least(n) : '–', 'downloads', 'Google Play minimums', 5), figure(g.length ? mean(g.map(a => a.rating)).toFixed(1) : '–', 'average rating', g.length ? `From ${many(g.length, 'app')} on Google Play` : 'No rating found', 4))
  + box(`<h2>Costs and tenders</h2>${cash.length ? costs(cash, true) : '<p class="sub">Nothing is public yet for this department’s apps.</p>'}`)
  + (lines.length ? box(`<div><h2>Allotted and used</h2><p class="sub">Budget lines that name one of its apps.</p></div>${plan(lines)}`) : '')
  + box(`<h2>Its apps</h2>${L.length ? table(L) : '<p class="sub">No app found yet. That does not mean it has none.</p>'}`, 12, false, 'table')
  + bento(box(`<h2>What is known</h2>${bars(known.map(([t, f]) => ({ label: t, parts: [['Approved', L.filter(f).length]], text: `${L.filter(f).length} of ${L.length}` })), L.length || 1)}${makers.length ? `<p class="oy-small">Built by ${makers.map(esc).join(', ')}.</p>` : ''}`, 6),
      box(`<h2>What users complain about</h2>${bad.length ? `<ul class="says">${bad.slice(0, 6).map(r => `<li><p>${esc(r.says)}</p><span class="oy-small"><a href="#app-${r.app_id}">${esc(by[r.app_id].name)}</a>, ${esc(r.topic.toLowerCase())}</span></li>`).join('')}</ul>` : '<p class="sub">No complaints have been read for its apps yet.</p>'}`, 6, true));
}
function about() {
  const n = f => A.filter(f).length;
  main.innerHTML = `<section class="oy-sheet"><a class="back" href="#apps">← All apps</a><h1 class="oy-hero">Check before you quote</h1><p class="oy-lede">This is an independent record, not a government website.</p>
  <dl class="notes"><dt>Cost</dt><dd>Found for ${n(a => a.cash)} of ${A.length} apps. “Whole project” means the money covers much more than the app. The word beside each amount says its stage: an estimate or a budget is not money spent.</dd>
  <dt>Totals</dt><dd>One app can have an estimate, a sanction and a payment for the same work. To avoid counting money twice, totals use one figure for each app: a payment if there is one, then a contract or sanction, then a budget, then an estimate. Projects shared by two apps are counted once.</dd>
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

const PAGES = { apps: home, dashboard, departments, about };
let at = null, place = 0;                     // place: where the reader was in the table, to return there from an app
function route() {
  const h = location.hash.slice(1), id = h.replace(/^(app|record)-/, ''), d = M.departments.find(x => 'dept-' + x.id === h), v = id !== h && by[id] ? id : d ? h : PAGES[h] ? h : 'apps', tab = by[v] ? 'apps' : d ? 'departments' : v;
  if (v === at) return; if (at === 'apps') place = scrollY; at = v;
  by[v] ? detail(by[v]) : d ? department(d) : PAGES[v]();
  document.title = by[v] || d ? `${(by[v] || d).name} | Keralam Stack` : 'Keralam Stack'; scrollTo(0, v === 'apps' ? place : 0);
  document.querySelectorAll('.top nav a').forEach(a => a.hash === '#' + tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
addEventListener('hashchange', route);
addEventListener('scroll', () => { if (at === 'apps') place = scrollY }, { passive: true });
addEventListener('click', e => {
  const d = e.target.closest('button,a')?.dataset; if (!d) return;
  if ('all' in d) { S.all = true; list() }
  else if ('clear' in d) { Object.assign(S, START, { sort: S.sort }); $('#q').value = ''; Object.keys(F).forEach(k => $('#' + k).value = ''); list(); $('#q').focus({ preventScroll: true }) }
  else if ('csv' in d) saveCsv(e.target);
  else if ('skip' in d) { e.preventDefault(); main.focus() }
});
addEventListener('input', e => { if (e.target.id === 'dsort') { DS.sort = e.target.value; const y = scrollY; departments(); scrollTo(0, y); return $('#dsort').focus({ preventScroll: true }) } if (e.target.id in S) { S[e.target.id] = e.target.value; S.all = false; list() } });

async function saveCsv(btn) {
  const q = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v };
  const rows = byAmount(M.money.filter(m => by[m.app_id])).map(m => [by[m.app_id].name, by[m.app_id].department, m.stage, m.amount_inr, m.fy, m.scope, m.covers, m.payer, m.payee, m.sources.map(i => M.sources.find(s => s.id === i).url).join(' '), m.note]);
  const data = '\ufeff' + [['app', 'department', 'stage', 'amount_inr', 'year', 'covers', 'details', 'from', 'to', 'sources', 'note'], ...rows].map(r => r.map(q).join(',')).join('\n'), filename = 'keralam-app-costs.csv';
  try {
    if (self.claude?.use) { const dl = await claude.use('downloads'); if (!dl) throw 0; await dl.save({ filename, data }) }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv' })); a.download = filename; a.click() }
  } catch { btn.textContent = 'Download not available here' }
}

(async () => {
  try { [A, M] = await Promise.all(['records.json', 'meta.json'].map(async u => { const r = await fetch(u); if (!r.ok) throw Error(r.status); return r.json() })) }
  catch { main.innerHTML = '<section class="oy-sheet"><p>The apps did not load. Reload the page to try again.</p></section>'; return }
  A = A.filter(a => a.status !== 'Not launched');          // announced only, never built
  M.departments.forEach(d => dep[d.name] = d);
  const org = Object.fromEntries(M.organisations.map(o => [o.id, o])); M.year = `${M.as_of.slice(0, 4) - 1}${M.as_of.slice(4)}`;
  A.forEach(a => {
    by[a.id] = a; const mine = M.money.filter(m => m.app_id === a.id || m.also?.includes(a.id)), real = mine.filter(m => !isShared(m)); a.own = firmest(real.filter(m => m.app_id === a.id && m.counted)); a.cash = a.own || firmest(real); a.shared = firmest(mine.filter(isShared)); a.apple = M.app_store.find(x => x.app_id === a.id);
    const o = [...new Set(M.roles.filter(r => r.app_id === a.id).map(r => r.org_id))].map(i => org[i]); a.makers = o.map(x => x.name); a.kinds = o.map(x => x.type);
    a.text = [a.name, a.purpose, a.agency, a.department, a.publisher, ...a.makers].join(' ').toLowerCase();
  });
  F.dept[1] = [...new Set(A.map(a => a.department))].filter(d => d !== 'Not confirmed').sort().map(d => [d, a => a.department === d]);
  F.maker[1] = [['State body', 'A state body'], ['Central body', 'A central body'], ['Private company', 'A private company'], ['Other public or joint company', 'A joint company']].map(([t, n]) => [n, a => a.kinds.includes(t)]).concat([['Not known', a => !a.makers.length]]);
  $('#version').textContent = 'v1, ' + day(M.as_of); route();
})();
}
