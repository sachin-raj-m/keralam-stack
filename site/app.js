/* Reads records.json and meta.json (made by scripts/build.py) and draws every view from one filter state. */
{
const $ = (s, r = document) => r.querySelector(s), main = $('#main'), side = $('#filters'), sheet = $('#sheet'), tip = $('#tip');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LAKH = 1e5, CRORE = 1e7, nf = new Intl.NumberFormat('en-IN');
const lakh = n => n >= LAKH ? nf.format(+(n / LAKH).toFixed(n < 10 * LAKH ? 1 : 0)) + ' lakh' : nf.format(n);
const least = n => n ? lakh(n) + '+' : 'Not known';
const inr = n => n >= CRORE ? '₹' + nf.format(+(n / CRORE).toFixed(2)) + ' crore' : n >= LAKH ? '₹' + nf.format(+(n / LAKH).toFixed(2)) + ' lakh' : '₹' + nf.format(n);
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const day = s => { if (!s) return 'Not known'; const [y, m, d] = s.split('-'); return [d && +d, m && MON[m - 1], y].filter(Boolean).join(' ') };
const plural = (n, w) => `${nf.format(n)} ${w}${n === 1 ? '' : 's'}`;
const median = a => { a = a.slice().sort((x, y) => x - y); const m = a.length >> 1; return a.length ? a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2 : null };
const sum = (a, k) => a.reduce((t, x) => t + (x[k] || 0), 0);
const link = (u, t) => /^https?:\/\//.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
const host = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } };
const pct = (a, b) => Math.round(a / b * 100);

const ORDER = {
  known: ['5 of 5', '4 of 5', '3 of 5', '2 of 5', '1 of 5', '0 of 5'],
  status: ['In use', 'Rolling out', 'Planned or in procurement', 'Not maintained', 'Ended', 'Current state not confirmed'],
  kind: ['Mobile app', 'Public portal', 'Service platform', 'Department system', 'Enterprise system', 'Data platform', 'Network or data centre', 'Devices and equipment', 'Identity system', 'Service centres', 'Programme'],
  origin: ['State', 'Jointly funded', 'Centrally sponsored scheme', 'Central system used in Kerala', 'Not confirmed'],
  builder_type: ['State body', 'Central body', 'Private company', 'Several kinds', 'Other public or joint company', 'Not known'],
  period: ['Started 2016 to 2026', 'Older, still in use', 'Start year not found'], money: ['Yes', 'No'], overlap: ['Yes', 'No'], ai: ['Yes', 'Not stated'],
  verification: ['Government confirmed', 'News confirmed', 'Store or secondary only', 'Needs checking'], audience: ['Public', 'Public and staff', 'Staff', 'Not confirmed'],
  reach: ['10 lakh+', '5 to 10 lakh', '1 to 5 lakh', '10,000 to 1 lakh', 'Under 10,000', 'Unknown'],
  signal: ['Widely used', 'Popular, not maintained', 'Popular, poorly rated', 'Modest reach', 'Low reach', 'Staff tool', 'No usage data', 'Withdrawn', 'Not launched'],
  score: ['4 and above', '3 to 3.9', 'Below 3', 'No rating'], upkeep: ['Within a year', '1 to 2 years ago', 'Over 2 years ago', 'Unknown'],
  type: ['Major', 'Other ongoing', 'Event or one-time', 'Unclear', 'Not launched'],
};
const FACETS = { sector: 'Sector', department: 'Department', kind: 'Kind of product', status: 'Where it stands', function: 'Purpose', known: 'Public record', money: 'Money is public', amount_stage: 'Kind of money figure', builder_type: 'Who built it', builders: 'Builder', origin: 'Whose initiative', period: 'When it began', year: 'Start year', audience: 'Made for', verification: 'Evidence', overlap: 'Similar to another', ai: 'Uses AI' };
const APP_FACETS = { signal: 'Reading', reach: 'Downloads', score: 'Rating', upkeep: 'Last update', type: 'App type', task: 'What people do' };
const ALL = { ...FACETS, ...APP_FACETS };
const QUESTIONS = [
  ['Planned, no launch found', { status: ['Planned or in procurement'] }], ['Money is public', { money: ['Yes'] }],
  ['Built by private companies', { builder_type: ['Private company'] }], ['Built by the central NIC', { builders: ['National Informatics Centre (NIC)'] }],
  ['Older systems still in use', { period: ['Older, still in use'] }], ['Similar to another', { overlap: ['Yes'] }],
  ['Popular apps, not maintained', { signal: ['Popular, not maintained'] }], ['Popular apps, poorly rated', { signal: ['Popular, poorly rated'] }],
  ['Uses AI', { ai: ['Yes'] }], ['Little more than a name', { known: ['0 of 5'] }],
];
let A = [], M = {}, by = {}, src = {}, org = {}, dep = {};
const S = { f: {}, q: '', sort: 'amount', dir: -1, group: 'department', shade: 'known', px: 'status', py: 'kind', pm: 'count', open: ['sector', 'kind', 'status'], stage: '', mdept: '', nature: '', etype: '', edept: '', newest: true, all: false };
const PAGE = 60, more = (n, what) => `<button class="oy-btn" data-all style="margin-top:24px">Show all ${n} ${what}</button>`;

const cmp = k => (a, b) => { const o = ORDER[k]; if (o) return o.indexOf(a) - o.indexOf(b); if (k === 'year') { const z = v => v === 'Not known' ? -2 : v === 'Before 2016' ? -1 : +v; return z(b) - z(a) } if (k === 'amount_stage') return M.stages.indexOf(a) - M.stages.indexOf(b); const z = x => /^(Not confirmed|Purpose not|Owner not)/.test(x); return z(a) - z(b) || a.localeCompare(b) };
const values = k => [...new Set(A.flatMap(a => a[k] ?? []))].sort(cmp(k));
const has = (a, k, v) => Array.isArray(a[k]) ? a[k].includes(v) : a[k] === v;
const match = (a, skip) => {
  for (const k in S.f) if (k !== skip && S.f[k].length && !S.f[k].some(v => has(a, k, v))) return false;
  return !S.q || S.q.toLowerCase().split(/\s+/).every(w => a.text.includes(w));
};
const shown = () => A.filter(a => match(a));
const active = () => Object.entries(S.f).flatMap(([k, v]) => v.map(x => [k, x]));
const YESNO = ['overlap', 'money', 'ai', 'known'];

/* ---------- filters ---------- */
function drawFilters() {
  const n = shown().length, y = side.scrollTop;
  const facet = ([k, label]) => {
    const pool = A.filter(a => match(a, k)), sel = S.f[k] || [];
    return `<details data-k="${k}"${S.open.includes(k) ? ' open' : ''}><summary>${label}${sel.length ? `<b>${sel.length}</b>` : ''}</summary><div class="list">` +
      values(k).map((v, i) => { const c = pool.filter(a => has(a, k, v)).length; return `<label class="${c ? '' : 'zero'}"><input type="checkbox" id="f-${k}-${i}" data-f="${k}" value="${esc(v)}"${sel.includes(v) ? ' checked' : ''}><span>${esc(v)}</span><span>${c}</span></label>` }).join('') + '</div></details>';
  };
  side.innerHTML = `<div class="in"><div class="top"><h2>Filters</h2><span><button class="oy-btn quiet small" data-clear${active().length || S.q ? '' : ' hidden'}>Clear all</button><button class="oy-btn quiet small" data-close>Close</button></span></div>${Object.entries(FACETS).map(facet).join('')}
  <h3 class="apart">Mobile apps only</h3>${Object.entries(APP_FACETS).map(facet).join('')}<button class="oy-btn primary close" data-close>Show ${plural(n, 'initiative')}</button></div>`;
  side.scrollTop = y;
}
const scope = (extra = '') => { const on = active(); return `<div class="scope"><div class="fields"><label class="oy-input search">Search<input id="q" type="search" value="${esc(S.q)}"></label><button class="oy-btn" data-open>Filters${on.length ? ` (${on.length})` : ''}</button>${extra}</div>` + (on.length || S.q ? '<div class="chips">' : '') + on.map(([k, v]) => `<button class="oy-chip on" data-drop="${k}" data-v="${esc(v)}" aria-label="Remove filter ${esc(v)}">${YESNO.includes(k) ? ALL[k] + ': ' : ''}${esc(v)}  ×</button>`).join('') + (S.q ? `<button class="oy-chip on" data-dropq>“${esc(S.q)}”  ×</button>` : '') + (on.length || S.q ? '<button class="oy-btn quiet small" data-clear>Clear all</button></div>' : '') + '</div>' };
const setF = (f, q = '') => { S.f = JSON.parse(JSON.stringify(f)); S.q = q };
const select = (id, label, v, opts) => `<label class="oy-input">${label}<select id="${id}">${opts.map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const dims = (...skip) => Object.entries(ALL).filter(([k]) => !skip.includes(k) && k !== 'builders').map(([k, t]) => [k, APP_FACETS[k] ? t + ' (apps)' : t]);

/* ---------- shared drawings ---------- */
const SHADES = { // darkest last; a value left out is drawn as an empty square
  known: { '1 of 5': 1, '2 of 5': 2, '3 of 5': 3, '4 of 5': 4, '5 of 5': 5 },
  status: { 'Not maintained': 1, 'Planned or in procurement': 2, 'Rolling out': 3, 'In use': 5 },
  verification: { 'Store or secondary only': 1, 'News confirmed': 3, 'Government confirmed': 5 },
  reach: { 'Under 10,000': 1, '10,000 to 1 lakh': 2, '1 to 5 lakh': 3, '5 to 10 lakh': 4, '10 lakh+': 5 },
};
const EMPTY = { known: '0 of 5', status: 'Current state not confirmed', verification: 'Needs checking', reach: 'No download figure, or not an app' };
const level = a => SHADES[S.shade][a[S.shade]] || 0;
const cell = a => { const c = level(a); return `<button class="cell${a.status === 'Ended' ? ' off' : c ? '' : ' none'}" style="--c:${c ? `var(--r${c})` : 'none'}" data-rec="${a.id}" aria-label="${esc(a.name)}, ${esc(a[S.shade] || EMPTY[S.shade])}" data-tip="${esc(a.name)}\n${esc(a.kind)}\n${a.status === 'Ended' ? 'Ended' : ALL[S.shade] + ': ' + esc(a[S.shade] || EMPTY[S.shade])}"></button>` };
const key = () => `<div class="key">${Object.entries(SHADES[S.shade]).map(([v, n]) => `<span><i style="--c:var(--r${n})"></i>${esc(v)}</span>`).join('')}<span><i class="none"></i>${EMPTY[S.shade]}</span><span><i class="off"></i>Ended</span></div>`;
const bar = (label, v, max, text, attr = '', { sub = '', tone = '', tag = 'button' } = {}) => `<${tag}${tag === 'div' ? ' class="b"' : ''} ${attr}><span>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span><i${tone ? ` class="${tone}"` : ''} style="width:${v ? Math.max(1, v / max * 100) : 0}%"></i></span><em>${esc(text)}</em></${tag}>`;
const count = (L, k) => values(k).map(v => [v, L.filter(a => has(a, k, v))]).filter(x => x[1].length);
const tally = (L, k) => { const g = count(L, k), mx = Math.max(1, ...g.map(x => x[1].length)); return `<div class="bars">${g.map(([v, x]) => bar(v, x.length, mx, x.length, `data-set="${k}" data-v="${esc(v)}"`)).join('')}</div>` };
const nothing = '<p class="empty">No initiative matches these filters. Remove one to see more.</p>';
const cite = id => { const s = src[id]; return s ? link(s.url, s.publisher) : '' };
const cites = ids => { const n = {}; return [...new Set(ids || [])].map(i => src[i]).filter(Boolean).map(s => { const k = n[s.publisher] = (n[s.publisher] || 0) + 1; return link(s.url, k > 1 ? `another page (${k})` : s.publisher) }).join(', ') };
const use = a => a.downloads ? least(a.downloads) + ' downloads' : a.usage || '';
const began = a => a.launch_year ? a.launched || String(a.launch_year) : '';
const figs = a => `<div class="figs">${a.map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('')}</div>`;
const ledger = m => { const a = by[m.initiative_id]; return `<div class="led"><b>${inr(m.amount_inr)}</b><div><h3>${a ? `<button class="name" data-rec="${a.id}">${esc(a.name)}</button>` : esc(m.body)} <span class="oy-tag">${esc(m.stage)}</span>${m.counted ? '' : ' <span class="oy-tag line">Not in totals</span>'}</h3><p>${esc(m.covers)}${m.fy === 'Not stated' ? '. Year not stated' : ', ' + esc(m.fy)}</p>${m.payer || m.payee ? `<p class="oy-small">${esc([m.payer && 'From ' + m.payer, m.payee && (m.payer ? 'to ' : 'To ') + m.payee].filter(Boolean).join(' '))}</p>` : ''}<p class="oy-small">${m.note ? esc(m.note) + ' ' : ''}${esc(m.evidence)}: ${cites(m.sources)}</p></div></div>` };
const event = (e, name = true) => { const a = by[e.initiative_id], p = e.date.split('-'); return `<li><span class="when">${p[1] ? `${p[2] ? +p[2] + ' ' : ''}${MON[p[1] - 1]}` : ''}</span><div><p>${name && a ? `<button class="plain" data-rec="${a.id}">${esc(e.text)}</button>` : esc(e.text)}</p><p class="oy-small">${esc(e.type)}${e.source_id ? ': ' + cite(e.source_id) : a ? `: ${link(a.evidence_url || a.source_url, host(a.evidence_url || a.source_url))}` : ''}</p></div></li>` };
const years = (E, name) => { const Y = [...new Set(E.map(e => e.date.slice(0, 4)))].sort(); if (S.newest) Y.reverse(); return Y.map(y => { const g = E.filter(e => e.date.startsWith(y)); if (S.newest) g.reverse(); return `<div class="yr"><h2>${y}</h2><ol>${g.map(e => event(e, name)).join('')}</ol></div>` }).join('') };
const finding = f => `<div class="pair"><div><h3>${esc(f.title)}</h3><p>${esc(f.text)}</p><p class="oy-small">${esc(f.basis)}${f.sources.length ? ': ' + cites(f.sources) : ''}</p></div><div><p class="idea"><b>What could help</b>${esc(f.idea)}</p>${f.records.length ? `<div class="chips">${f.records.map(i => `<button class="oy-chip" data-rec="${i}">${esc(by[i].name)}</button>`).join('')}</div>` : ''}</div></div>`;
const rowsOf = L =>  `<div class="rows">${L.map(a => `<button data-rec="${a.id}"><span><b>${esc(a.name)}</b><small>${esc(a.purpose || 'Purpose not confirmed')}</small></span><span class="meta"><span class="oy-tag">${esc(a.kind)}</span>${state(a.status)}${a.amount ? `<span class="oy-topic">${inr(a.amount)} ${esc(a.amount_stage.toLowerCase())}</span>` : ''}</span></button>`).join('')}</div>`;

/* ---------- page frame ---------- */
const GH = 'https://github.com/sachin-raj-m/keralam-stack/blob/main/', nw = 'target="_blank" rel="noopener"';
const file = f => `<a class="oy-file" href="${GH}${f}" ${nw}>${f}</a>`;
const sheetOf = (html, { w = 12, black = false, id = '', cls = '' } = {}) => `<section class="oy-sheet${cls && ' ' + cls}"${black ? ' data-surface="black"' : ''}${id && ` id="${id}"`} style="--w:${w};--m:12">${html}</section>`;
const bento = (...x) => `<div class="oy-bento">${x.join('')}</div>`;
const proof = (n, what, more, w = 4) => sheetOf(`<div class="oy-figure"><b>${n}</b><span>${what}</span><small>${more}</small></div><i class="oy-shape"></i>`, { w, black: true, cls: 'proof' });
const opener = (f, title, lede, fig, extra = '') => bento(sheetOf(`<div class="oy-stack">${f ? file(f) : ''}<h1 class="oy-hero">${title}</h1><p class="oy-lede">${lede}</p></div>${extra}`, { w: 8, cls: 'opener' }), fig);
const DOTS = { 'In use': '<circle class="one" cx="13" cy="9" r="8.5"/><path d="M9 9.3l2.700 2.700 5-5.400" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', 'Rolling out': '<circle cx="4" cy="9" r="3"/><circle cx="13" cy="9" r="3"/><circle cx="22" cy="9" r="3"/>', 'Planned or in procurement': '<circle cx="3" cy="13" r="2.6"/><circle cx="10" cy="4" r="3.4"/><circle cx="17" cy="14" r="2.2"/><circle cx="22" cy="6" r="3"/>' };
const state = v => `<span class="oy-status"><svg viewBox="0 0 26 18" aria-hidden="true">${DOTS[v] || '<circle cx="13" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="2"/>'}</svg>${esc(v)}</span>`;

/* ---------- views ---------- */
const V = {
  departments() {
    const L = shown(), on = active().length || S.q, n = f => L.filter(f).length, all = f => A.filter(f).length;
    const yr = L.filter(a => a.launch_year >= 2016), yc = {}; yr.forEach(a => yc[a.launch_year] = (yc[a.launch_year] || 0) + 1);
    const ys = [...Array(11)].map((_, i) => 2016 + i), ym = Math.max(1, ...Object.values(yc)), known = all(a => a.builder_type !== 'Not known'), nic = all(a => a.builders?.includes(org.nic.name));
    const row = (v, g, attr, empty) => `<div class="row"><button ${attr}><span>${esc(v)}</span><span>${g.length || ''}</span></button><div class="cells">${g.sort((a, b) => (a.status === 'Ended') - (b.status === 'Ended') || level(b) - level(a)).map(cell).join('') || `<span class="oy-small">${empty}</span>`}</div></div>`;
    const map = S.group !== 'department' ? count(L, S.group).map(([v, g]) => row(v, g, `data-set="${S.group}" data-v="${esc(v)}"`)).join('') :
      [...new Set(M.departments.map(d => d.sector))].map(s => { const D = M.departments.filter(d => d.sector === s).map(d => [d, L.filter(a => a.department === d.name)]).filter(([, g]) => g.length || !on); return D.length ? `<h3>${esc(s)}</h3>` + D.map(([d, g]) => row(d.name, g, `data-go="dept-${d.id}"`, d.coverage === 'Not searched yet' ? 'Not searched yet' : 'Nothing found yet')).join('') : '' }).join('');
    return bento(sheetOf(`<div class="oy-stack">${file('data/initiatives.csv')}<h1 class="oy-hero">See what Keralam built</h1><p class="oy-lede">${A.length} government digital projects, who built each one, what it cost and what is still unknown. From 2016 to 2026, with a source for every fact.</p></div><div class="oy-row"><button class="oy-btn primary" data-go="initiatives">Browse the list</button><button class="oy-btn" data-go="method">How to read it</button></div>`, { w: 7, cls: 'opener' }),
      sheetOf(`<div class="oy-art">${$('#mess').innerHTML}</div><p class="oy-pill oy-glass">Independent record, v1</p>`, { w: 5, black: true, cls: 'cover' }))
    + bento(sheetOf(`<div class="oy-figure"><b>${all(a => a.money === 'Yes')}</b><span>of ${A.length} have a public money figure</span><small><a href="#money">See the money</a></small></div>`, { w: 5, cls: 'fig big' }), sheetOf(`<div class="oy-figure"><b>${known}</b><span>have a known builder</span><small><a href="#builders">See the builders</a></small></div>`, { w: 4, cls: 'fig' }), sheetOf(`<div class="oy-figure"><b>${all(a => a.usage || a.downloads)}</b><span>have a public usage figure</span><small><a href="#method">What counts</a></small></div>`, { w: 3, cls: 'fig' }))
    + sheetOf(`<div>${file('data/departments.csv')}<h2>One square, one project</h2><p class="sub">${S.shade === 'known' ? 'Stronger colour means more is public: what it is for, who built it, when it began, what it cost and how much it is used.' : 'Choose a department to see what it runs.'}</p></div>${scope(select('group', 'Group by', S.group, dims()) + select('shade', 'Shade by', S.shade, Object.keys(SHADES).map(k => [k, ALL[k]])))}${L.length ? `<div>${key()}<div class="map">${map}</div></div>` : nothing}`)
    + (!L.length ? '' : bento(sheetOf(`<h2>What was built</h2>${tally(L, 'kind')}`, { w: 7 }), sheetOf(`<h2>Where they stand</h2>${tally(L, 'status')}`, { w: 5 }))
    + bento(sheetOf(`<h2>Who built them</h2>${tally(L, 'builder_type')}<p class="oy-small">One central agency, the National Informatics Centre, built ${nic} of the ${known} whose builder is known.</p>`, { w: 5 }),
      sheetOf(`<h2>When they began</h2><div><div class="cols">${ys.map(y => `<button data-set="year" data-v="${y}" aria-label="${y}: ${plural(yc[y] || 0, 'initiative')}">${yc[y] || ''}<i style="height:${(yc[y] || 0) / ym * 82}%"></i></button>`).join('')}</div><div class="yrs">${ys.map(y => `<span>${String(y).slice(2)}</span>`).join('')}</div></div><p class="oy-small">2016 to 2026. ${n(a => a.launch_year < 2016)} began earlier, and the year is not known for ${n(a => !a.launch_year)}.</p>`, { w: 7, black: true })));
  },
  initiatives() {
    const L = shown(), k = S.sort, val = a => a[k] ?? null;
    L.sort((a, b) => { const x = val(a), y = val(b); if (x == null || y == null) return (x == null) - (y == null) || parseInt(b.known) - parseInt(a.known) || a.name.localeCompare(b.name); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * S.dir || a.name.localeCompare(b.name) });
    const th = (id, t, c = '') => `<th class="${c}"${S.sort === id ? ` aria-sort="${S.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button data-sort="${id}">${t}${S.sort === id ? (S.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`;
    return opener('data/initiatives.csv', 'Every project, one list', 'Apps, portals, office systems, networks and equipment. Search, filter, then open one to see its sources.', proof(L.length, L.length === A.length ? 'projects on record' : `of ${A.length} projects match`, `Read up to ${day(M.as_of)}`))
    + sheetOf(`${scope(select('sort', 'Sort by', S.sort, [['amount', 'Money on record'], ['known', 'Public record'], ['launch_year', 'Start year'], ['downloads', 'App downloads'], ['reviews', 'App reviews'], ['rating', 'App rating'], ['name', 'Name'], ['department', 'Department']]) + '<button class="oy-btn" data-csv="records">Download CSV</button>')}<div class="chips asks" aria-label="Common questions">${QUESTIONS.map(([t], i) => `<button class="oy-chip" data-ask="${i}">${t}</button>`).join('')}</div>
    ${L.length ? `<table class="list-t"><thead><tr>${th('name', 'Initiative')}${th('kind', 'Kind')}${th('status', 'Where it stands')}${th('launch_year', 'Began', 'n')}<th>Use</th>${th('amount', 'Money', 'n')}</tr></thead><tbody>${L.slice(0, S.all ? L.length : PAGE).map(a => `<tr data-rec="${a.id}"><td><button class="name" data-rec="${a.id}">${esc(a.name)}</button><span class="oy-small">${esc(a.agency)}</span></td><td>${esc(a.kind)}</td><td>${state(a.status)}</td><td class="n" data-l="Began">${a.launch_year || ''}</td><td class="use">${esc(use(a))}</td><td class="n money">${a.amount ? `${inr(a.amount)}<span class="oy-small">${esc(a.amount_stage)}</span>` : ''}</td></tr>`).join('')}</tbody></table>${!S.all && L.length > PAGE ? more(L.length, 'initiatives') : ''}` : nothing}`);
  },
  compare() {
    const L = shown().filter(a => a[S.px] && a[S.py]), X = values(S.px).filter(v => L.some(a => has(a, S.px, v))), Y = values(S.py).filter(v => L.some(a => has(a, S.py, v)));
    const MEAS = { count: ['Number of initiatives', g => g.length, nf.format], money: ['With a public money figure', g => g.filter(a => a.money === 'Yes').length, nf.format], built: ['With a known builder', g => g.filter(a => a.builder_type !== 'Not known').length, nf.format], downloads: ['App downloads, at least', g => sum(g, 'downloads') || null, lakh], reviews: ['App reviews', g => sum(g, 'reviews') || null, nf.format], rating: ['Median app rating', g => median(g.filter(a => a.rating).map(a => a.rating)), v => v.toFixed(1)] };
    const [mt, fn, fmt] = MEAS[S.pm], grid = Y.map(y => X.map(x => { const g = L.filter(a => has(a, S.py, y) && has(a, S.px, x)); return g.length ? { n: g.length, v: fn(g) } : null })), mx = Math.max(...grid.flat().map(c => c?.v || 0)), mn = S.pm === 'rating' ? 1 : 0;
    const lv = v => S.pm === 'downloads' || S.pm === 'reviews' ? Math.min(5, Math.max(1, Math.ceil(Math.log10(v + 1) / Math.log10(mx + 1) * 5))) : Math.max(1, Math.ceil((v - mn) / (mx - mn || 1) * 5));
    const inst = L.filter(a => a.installs_30d).sort((a, b) => b.installs_30d - a.installs_30d);
    return opener('data/initiatives.csv', 'Compare any two sides', 'Pick what goes down, what goes across and what to measure. Choose a cell to see the projects in it.', proof(L.length, 'projects compared', active().length || S.q ? 'After your filters' : 'The whole record'))
    + sheetOf(`${scope(select('py', 'Down', S.py, dims(S.px)) + select('px', 'Across', S.px, dims(S.py)) + select('pm', 'Measure', S.pm, Object.entries(MEAS).map(([k, v]) => [k, v[0]])) + '<button class="oy-btn" id="swap">Swap</button>')}
    ${!L.length ? nothing : `<div class="scroll"><table class="pivot"><thead><tr><th></th>${X.map(x => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${Y.map((y, i) => `<tr><th scope="row">${esc(y)}</th>${X.map((x, j) => { const c = grid[i][j]; if (!c) return '<td><span class="z"></span></td>'; const l = c.v ? lv(c.v) : 0; return `<td><button style="--c:var(--r${l});--t:var(--t${l})" data-cell="${i},${j}" data-y="${esc(y)}" data-x="${esc(x)}" aria-label="${esc(y)}, ${esc(x)}: ${c.v == null ? 'not known' : fmt(c.v)}" data-tip="${esc(y)} · ${esc(x)}\n${plural(c.n, 'initiative')}">${c.v == null ? '?' : fmt(c.v)}</button></td>` }).join('')}</tr>`).join('')}</tbody></table></div><p class="oy-small" style="margin-top:12px">${mt}. A question mark means there are records but the figure is not public.</p>`}`) + (!L.length ? '' : bento(sheetOf(`<h2>App ratings against number of reviews</h2><p class="oy-small">Further right means more people wrote a review, so the rating is firmer. Shown for apps with both figures.</p><svg class="plot" role="img" aria-label="Scatter of app rating by review count. The same figures are in the Initiatives table."></svg>`, { w: 7 }), sheetOf(`<h2>New app installs in a month</h2><p class="oy-small">The closest public sign of current use. These are third-party estimates for the 30 days before each date, so compare them with care.</p><div class="bars">${inst.map(a => bar(`${a.name}, ${a.installs_30d_seen}`, a.installs_30d, inst[0].installs_30d, nf.format(a.installs_30d), `data-rec="${a.id}"`)).join('') || '<p class="oy-small">None in this selection.</p>'}</div>`, { w: 5 })));
  },
  money() {
    const own = M.money.filter(m => m.initiative_id && m.counted), paid = A.filter(a => a.amount).sort((a, b) => b.amount - a.amount), spent = new Set(own.filter(m => m.stage === 'Spent').map(m => m.initiative_id)).size;
    const MEAN = { Estimate: 'What a project was expected to cost', 'Stated cost': 'A cost given without naming its stage', Sanction: 'Approval to spend', Budget: 'Money set aside for a year', 'Funds given': 'Money passed on by a funder', Tender: 'A tender’s value, or its lowest bid', Contract: 'Awarded to a builder', Spent: 'Reported as paid out', Owed: 'Bills reported as unpaid', 'Disputed claim': 'Stated by one side and rejected by the other' };
    const st = M.stages.map(s => [s, own.filter(m => m.stage === s)]).filter(x => x[1].length), nature = a => M.money.find(m => m.initiative_id === a.id && m.amount_inr === a.amount && m.counted)?.nature, soft = a => /software/.test(nature(a)), first = paid.findIndex(soft), top = paid.slice(0, 16);
    const kinds = [...new Set(M.money.map(m => m.nature))].map(k => [k, new Set(M.money.filter(m => m.initiative_id && m.nature === k).map(m => m.initiative_id)).size]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    const bodies = M.money.filter(m => !m.initiative_id && m.stage === 'Spent').map(s => ({ s, p: M.money.find(m => m.body === s.body && m.fy === s.fy && m.stage === 'Budget') })), itm = bodies.filter(x => x.s.body === 'Kerala State IT Mission'), rest = bodies.filter(x => x.s.body !== 'Kerala State IT Mission'), pmax = Math.max(...bodies.map(x => x.p.amount_inr));
    const plan = (x, t) => `<div class="plan"><span>${esc(t)}${x.s.note?.startsWith('Spending') ? '<small>To September 2024 only</small>' : ''}</span><span><i style="width:${x.p.amount_inr / pmax * 100}%"><u style="width:${pct(x.s.amount_inr, x.p.amount_inr)}%"></u></i></span><em>${pct(x.s.amount_inr, x.p.amount_inr)}%<small>${inr(x.s.amount_inr).replace(' crore', '')} of ${inr(x.p.amount_inr)}</small></em></div>`;
    const L = cashRows().sort((a, b) => b.amount_inr - a.amount_inr), opts = [...new Set(M.money.map(m => m.department))].sort();
    return opener('data/money.csv', 'Few costs are public', `A money figure was found for ${paid.length} of ${A.length} projects. Each belongs to one stage, from first estimate to final payment, and stages are never added together.`, proof(spent, 'show money actually spent', 'Projects with a figure at the “Spent” stage'))
    + sheetOf(`<h2>The largest figure for each initiative</h2><p class="oy-small">${first > 0 ? `The ${first} largest are for meters, networks, classrooms, cameras and land survey. The first figure mainly for software comes ${ordinal(first + 1)}.` : ''} The label says which stage each figure belongs to.</p><div class="key" style="margin:12px 0 0"><span><i style="--c:var(--r5)"></i>Equipment, networks or field work</span><span><i style="--c:var(--r3)"></i>Software</span><span><i style="--c:var(--r2)"></i>Both, or upkeep</span></div>
    <div class="bars wide">${top.map(a => bar(a.name, a.amount, top[0].amount, inr(a.amount), `data-rec="${a.id}"`, { sub: a.amount_stage, tone: soft(a) ? 't3' : /equipment/.test(nature(a)) ? 't5' : 't2' })).join('')}</div><p class="oy-small" style="margin-top:8px">${paid.length - top.length} more are under ${inr(top[top.length - 1].amount)}. They are in the list below.</p>`) + bento(sheetOf(`<h2>Totals within each stage</h2><p class="oy-small">One initiative can appear in several rows, so the rows must not be added up.</p><table class="stages"><thead><tr><th>Stage</th><th class="n">Initiatives</th><th class="n">Total</th></tr></thead><tbody>${st.map(([s, g]) => `<tr><td><button class="name" data-stage="${s}">${s}</button><span class="oy-small">${MEAN[s]}</span></td><td class="n">${new Set(g.map(m => m.initiative_id)).size}</td><td class="n">${inr(sum(g, 'amount_inr'))}</td></tr>`).join('')}</tbody></table>`, { w: 7 }), sheetOf(`<h2>What the figures are for</h2><p class="oy-small">Number of initiatives with a figure of each kind. Upkeep means running and maintenance costs.</p><div class="bars">${kinds.map(([k, n]) => bar(k, n, kinds[0][1], n, `data-nature="${esc(k)}"`)).join('')}</div>`, { w: 5 })) + bento(sheetOf(`<h2>IT Mission: plan money and spending</h2><p class="oy-small">The full bar is the year’s plan. The filled part was spent.</p>${itm.map(x => plan(x, x.s.fy)).join('')}`, { w: 6 }), sheetOf(`<h2>Other IT bodies, 2021-22</h2><p class="oy-small">From the working group report for the 14th Plan.</p>${rest.map(x => plan(x, x.s.body)).join('')}`, { w: 6 })) + sheetOf(`<h2>Has the money been wasted?</h2><p>The public record can’t settle that, because it rarely shows both what was paid and what came of it. BevQ’s developer was paid about 57 paise for each of at least 5 lakh downloads, before the 50 paise token charge. That is the only app here with both figures and a clean match.</p><p>The record does show where to ask: money approved with no launch found, popular apps left without updates, and services built twice.</p><div class="chips">${[0, 6, 5].map(i => `<button class="oy-chip" data-ask="${i}">${QUESTIONS[i][0]}</button>`).join('')}</div>`, { black: true, cls: 'say' }) + sheetOf(`<div>${file('data/money.csv')}<h2>Every figure found</h2><p class="sub">${plural(L.length, 'figure')} of ${M.money.length}</p></div><div class="fields">${select('stage', 'Stage', S.stage, [['', 'All stages'], ...M.stages.map(s => [s, s])])}${select('mdept', 'Department', S.mdept, [['', 'All departments'], ...opts.map(s => [s, s])])}${select('nature', 'For', S.nature, [['', 'Everything'], ...[...new Set(M.money.map(m => m.nature))].sort().map(s => [s, s])])}<button class="oy-btn" data-csv="money">Download CSV</button></div><div>${L.slice(0, S.all ? L.length : 12).map(ledger).join('') || '<p class="empty">No figure matches. Choose another stage or department.</p>'}${!S.all && L.length > 12 ? more(L.length, 'figures') : ''}</div>`, { id: 'ledger' }) + sheetOf(`<h2>Why tenders are scarce</h2><p class="sub">State orders let departments buy IT products directly from approved startups: up to ₹5 lakh from 2017, and up to ₹20 lakh from 2018. Limited tenders among startups were allowed up to ₹1 crore. Many apps may never have had an open tender. ${link(src['dd-startup'].url, 'Report on the 2018 order')}</p>`, { cls: 'prose' });
  },
  builders() {
    const known = A.filter(a => a.builder_type !== 'Not known').length, n = o => new Set(M.roles.filter(r => r.org_id === o.id).map(r => r.initiative_id)).size, nic = A.filter(a => a.builders?.includes(org.nic.name)).length;
    const O = M.organisations.map(o => [o, n(o)]).sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name)), mx = O[0][1];
    const group = t => { const g = O.filter(x => x[0].type === t); return `<h2>${{ 'State body': 'State bodies', 'Central body': 'Central bodies', 'Private company': 'Private companies', 'Other public or joint company': 'Other public or joint companies' }[t]}</h2><div class="bars wide">${g.map(([o, c]) => bar(o.name, c, mx, c, `data-go="org-${o.id}"`)).join('')}</div>` };
    return opener('data/roles.csv', 'One central agency leads', `The National Informatics Centre built ${nic} of the ${known} projects with a known builder. It is credited when a system appears in its own Kerala brochure. For the other ${A.length - known} projects, no builder was found.`, proof(nic, 'built by one central agency', `Of ${known} with a known builder`))
    + bento(sheetOf(`<h2>Who built them</h2>${tally(A, 'builder_type')}`, { w: 5 }), sheetOf(group('Private company'), { w: 7 })) + bento(sheetOf(group('State body'), { w: 7 }), sheetOf(group('Central body'), { w: 5 })) + sheetOf(group('Other public or joint company') + '<p class="oy-small">On this page, bars for each body count every project it built, supplies or runs.</p>');
  },
  timeline() {
    const E = M.events.filter(e => e.date >= '2016' && (!S.etype || e.type === S.etype) && (!S.edept || e.department === S.edept)), types = ['Launch', 'Money', 'Tender or contract', 'Decision', 'Progress', 'Problem', 'Audit or court'], D = [...new Set(M.events.map(e => e.department))].sort();
    return opener('data/events.csv', 'Ten years, dated', 'Launches, money, tenders, setbacks and audits. Dates come from the sources, so some show only a year.', proof(E.length, E.length === 1 ? 'event' : 'events', S.etype || S.edept ? 'That match your choice' : '2016 to 2026'))
    + sheetOf(`<div class="fields">${select('edept', 'Department', S.edept, [['', 'All departments'], ...D.map(d => [d, d])])}<button class="oy-btn" id="order">${S.newest ? 'Show oldest first' : 'Show newest first'}</button><button class="oy-btn" data-csv="events">Download CSV</button></div>
    <div class="chips asks">${['', ...types].map(t => `<button class="oy-chip" data-etype="${t}" aria-pressed="${S.etype === t}">${t || 'Everything'}</button>`).join('')}</div><div class="time">${years(E, true) || '<p class="empty">No event matches. Choose another type or department.</p>'}</div>`);
  },
  gaps() {
    const themes = [...new Set(M.findings.map(f => f.theme))], o = M.overlaps, ids = new Set(o.flatMap(x => x.apps)), n = b => M.findings.filter(f => f.basis === b).length, plan = A.filter(a => a.status === 'Planned or in procurement').sort((a, b) => (b.amount || 0) - (a.amount || 0));
    const block = x => { const g = x.apps.map(i => by[i]), mx = Math.max(1, ...g.map(a => a.downloads || 0)); return `<div class="pair"><div><h3>${esc(x.name)}</h3><p>${esc(x.finding)}</p></div><div class="bars">${g.map(a => bar(a.name, a.downloads || 0, mx, a.status === 'Ended' ? 'Withdrawn' : a.downloads ? least(a.downloads) : 'Not known', `data-rec="${a.id}"`)).join('')}</div></div>` };
    return opener('data/findings.json', 'Where systems fall short', `${n('Audit finding')} findings come from the national auditor and ${n('Reported in the news')} from news reports. The other ${n('Our reading of the records')} are our own reading, and the suggestions are ours. They show where to ask questions. They don’t prove that money was wasted.`, proof(M.findings.length, 'findings', 'Each tied to records and sources'), `<div class="chips asks">${[...themes, 'Overlapping apps', 'Planned, not launched'].map((t, i) => `<button class="oy-chip" data-jump="g${i}">${esc(t)}</button>`).join('')}</div>`)
    + themes.map((t, i) => sheetOf(`<h2>${esc(t)}</h2><div>${M.findings.filter(f => f.theme === t).map(finding).join('')}</div>`, { id: 'g' + i })).join('')
    + sheetOf(`<div>${file('data/overlaps.json')}<h2>Apps that share ground with another state app</h2><p class="sub">${ids.size} apps in ${o.length} groups. Bars show minimum downloads. Some apps replaced older ones or serve different people.</p></div><div>${o.map(block).join('')}</div>`, { id: 'g' + themes.length })
    + sheetOf(`<h2>Approved, no launch found</h2>${rowsOf(plan)}`, { id: 'g' + (themes.length + 1) })
    + sheetOf(`<h2>Departments with nothing found yet</h2><p class="sub">${M.departments.filter(d => !A.some(a => a.department === d.name)).map(d => esc(d.name)).join(', ')}. That reflects how far the search has gone. It does not mean they have no digital services.</p>`, { black: true, cls: 'say' });
  },
  ask() { return askView(esc) },
  method() {
    const c = (k, v) => A.filter(a => a[k] === v).length, D = (t, d) => `<dt>${t}</dt><dd>${d}</dd>`, S3 = ['Systems and money searched', 'Apps searched, systems from official lists only', 'Not searched yet'], ext = M.sources.filter(s => s.read === 'Search extract').length;
    return opener('README.md', 'Check before you quote', `${ext} of the ${M.sources.length} sources behind systems, money and events were read only as search extracts. Orders and audit reports can hold conditions that an extract leaves out, so open the source first. Every figure links to one.`, proof(ext, `of ${M.sources.length} sources read as extracts`, file('data/sources.csv')))
    + sheetOf(`<h2>Who decides what goes in</h2><dl class="oy-charter"><div><dt>Goal</dt><dd>Show what was built, who built it and what it cost</dd></div><div><dt>Owner</dt><dd>Sachin Raj</dd></div><div><dt>Not doing</dt><dd>Taking a political side, or counting a promise as a launch</dd></div><div><dt>Next</dt><dd>Search the ${M.departments.filter(d => d.coverage === 'Not searched yet').length} departments not searched yet. No date set</dd></div></dl>`)
    + sheetOf(`<h2>What is in and out</h2><p class="sub">This is an independent record, not a government website. It covers digital products run, funded or planned by Kerala state departments, boards, companies, universities and local bodies between 2016 and 2026. Older systems are included when they were still in use or upgraded in that time. Central systems are included only when Kerala departments work on them, and they are marked. Buildings and IT parks are left out, apart from the Digital Science Park.</p>`, { cls: 'prose' })
    + sheetOf(`<h2>How complete the search is</h2><p class="sub">The work so far has covered departments to different depths.</p><dl>${S3.map(t => D(t, M.departments.filter(d => d.coverage === t && d.name !== 'Not confirmed').map(d => esc(d.name)).join(', '))).join('')}</dl><p class="sub">Known gaps: Information Kerala Mission’s older systems, most municipalities and panchayats, the state’s e-tender site, Legislature replies and the systems of individual universities.</p>`, { cls: 'prose' })
    + sheetOf(`<h2>What the words mean</h2><dl>${D('Initiative', 'One digital product. An app and the system behind it are listed separately and linked.')}${D('In use', 'A source shows it working. Each record says when that was. Many system records rest on a brochure with 2023 figures.')}${D('Rolling out', 'Launched in part and still being extended.')}${D('Not maintained', 'An app with no update for 18 months or more when last seen.')}${D('Current state not confirmed', 'It exists or existed, but nothing found shows whether it works now.')}${D('Public record, 0 to 5', 'One point each when the purpose, a builder or operator, a start year, a money figure and a usage figure are public.')}${D('Money stages', 'Estimate, sanction, budget, tender, contract, spent and owed are kept apart. A figure is left out of totals when a later one replaced it, when it is part of another, or when it is disputed.')}</dl>`, { cls: 'prose' })
    + sheetOf(`<h2>What the evidence grades mean</h2><dl>${D(`Government confirmed (${c('verification', 'Government confirmed')})`, 'Named in a government order, tender, audit, plan, press release, official website or the state app store. It shows the initiative is or was official, not that it still works.')}${D(`News confirmed (${c('verification', 'News confirmed')})`, 'Named in a news report or a partner’s document.')}${D(`Store or secondary only (${c('verification', 'Store or secondary only')})`, 'Seen only in an app store, an app tracker, a blog, a study or Wikipedia. That does not mean it is fake.')}${D(`Needs checking (${c('verification', 'Needs checking')})`, 'Only a weak source so far.')}</dl>`, { cls: 'prose' })
    + sheetOf(`<h2>How each app is read</h2><p class="sub">The first rule that fits applies.</p><dl>${D('Not launched, Withdrawn', 'Planned only, or taken down.')}${D('Popular, not maintained', 'At least 1 lakh downloads, and no update for 18 months or more when last seen.')}${D('Popular, poorly rated', 'At least 1 lakh downloads and under 3 stars.')}${D('Widely used', 'Any other app with at least 1 lakh downloads.')}${D('Staff tool', 'Made for officials, so few downloads are normal.')}${D('No usage data', 'No public download figure found.')}${D('Modest reach', '10,000 to 1 lakh downloads.')}${D('Low reach', 'Under 10,000. Some of these serve one city or one university.')}</dl><p class="sub">Google gives only a minimum, such as “5 lakh+”, and Apple publishes nothing. Active users are not public for any app.</p>`, { cls: 'prose' })
    + sheetOf(`<h2>Disputed projects</h2><p class="sub">Some projects were argued over by political parties. This record gives the figures, says who stated them, and gives both sides where both were found. It does not say who was right.</p>`, { cls: 'prose' })
    + sheetOf(`<details class="srcs"><summary><h2>All ${M.sources.length} sources for systems, money and events</h2></summary><p class="oy-small">Sources for each mobile app are in its own record.</p><button class="oy-btn" data-csv="sources" style="margin:12px 0">Download CSV</button><ul>${M.sources.map(s => `<li>${link(s.url, s.title)}<span class="oy-small">${esc([s.publisher, s.published ? day(s.published) : 'date not shown', s.kind, s.read === 'Search extract' ? 'read as an extract' : s.read === 'Page' ? 'page read' : 'part of the page read'].join(' · '))}</span></li>`).join('')}</ul></details>`)
    + sheetOf(`<h2>Correct or add a record</h2><p class="sub">The master files are the tables in the project’s data folder. Change a row there, or report it and I will. Every row needs a source.</p>`, { cls: 'prose' });
  },
};
const cashRows = () => M.money.filter(m => (!S.stage || m.stage === S.stage) && (!S.mdept || m.department === S.mdept) && (!S.nature || m.nature === S.nature));
const ordinal = n => ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'][n] || n + 'th';

/* ---------- one department, one organisation ---------- */
const OFFICIAL = ['Government order', 'Government document', 'Audit report', 'Court judgment', 'Parliament answer', 'Tender document'];
function department(d) {
  const L = A.filter(a => a.department === d.name), n = f => L.filter(f).length, ids = new Set(L.map(a => a.id)), cash = M.money.filter(m => m.department === d.name).sort((a, b) => b.amount_inr - a.amount_inr), E = M.events.filter(e => e.department === d.name), F = M.findings.filter(f => f.records.some(i => ids.has(i)));
  const R = M.roles.filter(r => ids.has(r.initiative_id)), orgs = [...new Set(R.map(r => r.org_id))].map(i => [org[i], new Set(R.filter(r => r.org_id === i).map(r => r.initiative_id)).size]).sort((a, b) => b[1] - a[1]);
  const docs = [...new Set([...L.flatMap(a => a.sources || []), ...cash.flatMap(m => m.sources), ...E.map(e => e.source_id)].filter(Boolean))].map(i => src[i]).filter(s => OFFICIAL.includes(s.kind)), agencies = [...new Set(L.map(a => a.agency))].map(g => [g, L.filter(a => a.agency === g).sort((a, b) => parseInt(b.known) - parseInt(a.known) || a.name.localeCompare(b.name))]).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const miss = [[n(a => a.money === 'Yes'), 'a money figure'], [n(a => a.builder_type !== 'Not known'), 'a known builder'], [n(a => a.launch_year), 'a start year'], [n(a => a.usage || a.downloads), 'a usage figure']];
  return bento(sheetOf(`<div class="oy-stack"><a class="back" href="#departments">← All departments</a><h1 class="oy-hero">${esc(d.name)}</h1><p class="oy-lede">${d.bodies ? esc(d.bodies.split('; ').join(', ')) + '. ' : ''}${d.name === 'Not confirmed' ? 'The sources do not say which department owns these.' : `Search so far: ${esc(d.coverage.toLowerCase())}.`}</p>
</div>${L.length ? figs([[n(a => a.status === 'In use' || a.status === 'Rolling out'), 'in use or rolling out'], [orgs.length, 'builders and suppliers named'], [n(a => a.money === 'Yes'), 'with a public money figure']]) : ''}`, { w: 8, cls: 'opener' }), proof(L.length, L.length === 1 ? 'project found' : 'projects found', 'So far, for this department')) + (!L.length ? sheetOf(`<h2>Nothing found yet</h2><p>${d.coverage === 'Not searched yet' ? 'This department has not been searched yet.' : 'The searches so far found nothing.'} That does not mean it has no digital services.</p>`) :
  sheetOf(`<h2>What it runs</h2>${agencies.map(([g, x]) => `<h3 class="agency">${esc(g === 'To confirm' ? 'Owner to confirm' : g)}</h3>${rowsOf(x)}`).join('')}`)
  + sheetOf(`<h2>Money</h2><div>${cash.map(ledger).join('') || '<p class="sub">No public figure found.</p>'}</div>`)
  + (orgs.length ? sheetOf(`<h2>Who builds and supplies</h2><div class="chips">${orgs.map(([o, c]) => `<button class="oy-chip" data-go="org-${o.id}">${esc(o.name)} (${c})</button>`).join('')}</div>`) : '')
  + (F.length ? sheetOf(`<h2>Findings</h2><div>${F.map(finding).join('')}</div>`) : '')
  + (E.length ? sheetOf(`<h2>Timeline</h2><div class="time">${years(E, true)}</div>`) : '')
  + bento(docs.length ? sheetOf(`<h2>Orders and official documents</h2><ul class="docs">${docs.map(s => `<li>${link(s.url, s.title)}<span class="oy-small">${esc([s.kind, s.published && day(s.published)].filter(Boolean).join(', '))}</span></li>`).join('')}</ul>`, { w: 7 }) : '', sheetOf(`<h2>What is known</h2><div class="bars">${miss.map(([c, t]) => bar(`Have ${t}`, c, L.length, `${c} of ${L.length}`, '', { tag: 'div' })).join('')}</div>`, { w: docs.length ? 5 : 12, black: true })));
}
function organisation(o) {
  const R = M.roles.filter(r => r.org_id === o.id), L = [...new Set(R.map(r => r.initiative_id))].map(i => by[i]), D = [...new Set(L.map(a => a.department))], cash = M.money.filter(m => m.payee && (m.payee.includes(o.name.replace(/ \(.*| Limited$|, .*/g, '')) )).sort((a, b) => b.amount_inr - a.amount_inr), ys = L.map(a => a.launch_year).filter(Boolean);
  const roles = [...new Set(R.map(r => r.role))];
  return bento(sheetOf(`<div class="oy-stack"><a class="back" href="#builders">← All builders</a><h1 class="oy-hero">${esc(o.name)}</h1><p class="oy-lede">${esc(o.detail || o.type + '.')}</p></div>${figs([[D.length, D.length === 1 ? 'department served' : 'departments served'], [ys.length ? Math.min(...ys) === Math.max(...ys) ? ys[0] : `${Math.min(...ys)} to ${Math.max(...ys)}` : '–', 'start years found'], [cash.length || '–', 'money figures naming it']])}`, { w: 8, cls: 'opener' }), proof(L.length, L.length === 1 ? 'project on record' : 'projects on record', 'Built, supplied or run by it'))
  + sheetOf(`<h2>Departments served</h2><div class="chips">${D.sort().map(n => `<button class="oy-chip" data-go="dept-${dep[n].id}">${esc(n)}</button>`).join('')}</div>`)
  + roles.map(t => sheetOf(`<h2>${esc(t)}</h2>${rowsOf(R.filter(r => r.role === t).map(r => by[r.initiative_id]).sort((a, b) => a.name.localeCompare(b.name)))}`)).join('')
  + sheetOf(`<h2>Money</h2><div>${cash.map(ledger).join('') || '<p class="sub">No public figure names this body as the one paid.</p>'}</div>`);
}

function plot() {
  const el = $('svg.plot'); if (!el) return;
  const P = shown().filter(a => a.reviews && a.rating), W = el.clientWidth, H = 380, l = 34, r = 16, t = 10, b = 44, lx = v => l + Math.log10(v) / Math.log10(4e4) * (W - l - r), y = v => t + (5 - v) / 4 * (H - t - b);
  const name = new Set((W < 560 ? ['k-smart', 'kemapp', 'gok-direct'] : ['k-smart', 'gok-direct', 'kemapp', 'sarpa', 'ayyan', 'lokakeralam-online', 'kerala-forest-ecotourism']));
  el.innerHTML = [1, 2, 3, 4, 5].map(v => `<line class="g" x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}"/><text x="0" y="${y(v) + 4}">${v} ★</text>`).join('') + [1, 10, 100, 1000, 10000].map(v => `<text x="${lx(v)}" y="${H - 22}" text-anchor="middle">${nf.format(v)}</text>`).join('') + `<text x="${W - r}" y="${H - 2}" text-anchor="end">Number of reviews, each step ten times the last</text>` +
    P.map(a => { const X = lx(a.reviews), Y = y(a.rating), flip = X > W * .62; return `<g><circle class="dot" cx="${X}" cy="${Y}" r="6"/>${name.has(a.id) ? `<text x="${X + (flip ? -11 : 11)}" y="${Y + (a.id === 'k-smart' ? 20 : 4)}" text-anchor="${flip ? 'end' : 'start'}" style="fill:var(--ink)">${esc(a.name)}</text>` : ''}<circle class="hit" cx="${X}" cy="${Y}" r="14" data-rec="${a.id}" data-tip="${esc(a.name)}\n${a.rating.toFixed(1)} stars from ${nf.format(a.reviews)} reviews"/></g>` }).join('');
}

/* ---------- one record ---------- */
function record(a) {
  const app = a.kind === 'Mobile app', cash = M.money.filter(m => m.initiative_id === a.id).sort((x, y) => y.counted - x.counted || y.amount_inr - x.amount_inr), hist = M.history.filter(h => h.app_id === a.id), groups = M.overlaps.filter(o => o.apps.includes(a.id)), E = M.events.filter(e => e.initiative_id === a.id), R = M.roles.filter(r => r.initiative_id === a.id), F = M.findings.filter(f => f.records.includes(a.id));
  const SAY = { 'Widely used': 'It has at least 1 lakh downloads, and nothing in the public figures flags a problem.', 'Popular, not maintained': 'Many people installed it, but it had gone at least 18 months without an update when last seen.', 'Popular, poorly rated': 'Many people installed it, and reviewers rate it under 3 stars.', 'Modest reach': 'It has between 10,000 and 1 lakh downloads.', 'Low reach': 'It has under 10,000 downloads. Check how many people it was meant for before judging it.', 'Staff tool': 'It is made for officials, so few downloads are normal.', 'No usage data': 'No public download figure was found, so its use can’t be judged.', Withdrawn: 'It is no longer offered.', 'Not launched': 'It was planned or sanctioned, and no launch was found.' };
  const linked = [...new Set([...(a.related || []), ...A.filter(x => x.related?.includes(a.id)).map(x => x.id)])];
  const miss = [!a.purpose && 'purpose', !R.length && 'builder', !a.launch_year && 'start year', !cash.length && 'cost', !use(a) && 'usage', app && !a.reviews && 'reviews', app && !a.last_updated && 'last update', !app && !a.problem && 'why it was started', !app && !a.tech && 'technology', !cash.some(m => m.stage === 'Spent') && cash.length && 'money spent'].filter(Boolean);
  const row = (t, d) => d ? `<dt>${t}</dt><dd>${d}</dd>` : '', store = a.package ? `https://play.google.com/store/apps/details?id=${a.package}` : '';
  const hv = h => h.measure === 'rating' ? h.value + ' stars' : h.measure === 'reviews' ? nf.format(h.value) + ' reviews' : lakh(h.value) + (h.measure === 'downloads at least' ? '+ downloads' : h.measure === 'downloads reported' ? ' downloads reported' : ' installs, estimated');
  sheet.innerHTML = `<div class="in"><div class="top"><span class="oy-tag">${esc(a.kind)}</span><button class="oy-btn quiet small" data-x autofocus>Close</button></div>
  <div><h2 id="sheet-title">${esc(a.name)}</h2><p class="sub">${esc(a.purpose || 'What this does has not been confirmed.')}</p></div>
  ${app ? `<div class="figs"><div><b>${a.downloads ? least(a.downloads) : '–'}</b><span>downloads</span></div><div><b>${a.rating ? a.rating.toFixed(1) : '–'}</b><span>star rating</span></div><div><b>${a.reviews ? nf.format(a.reviews) : '–'}</b><span>reviews</span></div></div><p>${SAY[a.signal]}</p>` : a.usage ? `<div class="lead"><span class="oy-small">Use on record</span><p>${esc(a.usage)}</p><span class="oy-small">${esc(a.usage_asof)}</span></div>` : ''}
  <dl>${row('Department', `<a href="#dept-${dep[a.department].id}">${esc(a.department)}</a>`)}${row('Run by', esc(a.agency === 'To confirm' ? 'Not confirmed' : a.agency))}${row('Where it stands', esc(a.status) + (a.status_asof ? `, as of ${esc(a.status_asof)}` : ''))}${row(a.since_basis || 'Began', esc(began(a)))}${row('Why it began', a.problem && `${esc(a.problem)} <span class="oy-small">${cites((a.problem_source || '').split(';'))}</span>`)}${row('Replaced', esc(a.replaced))}${row('Purpose', esc(a.function))}${row('Made for', esc(a.audience))}${row('Whose initiative', esc(a.origin))}${row('Funding', esc(a.funding))}${row('Technology', esc(a.tech))}${row('Uses AI', a.ai === 'Yes' ? 'Yes' : '')}${row('Website', a.website && link(a.website, host(a.website)))}
  ${app ? row('App type', esc(a.type) + (a.type_reason ? `. ${esc(a.type_reason)}` : '')) + row('What people do', esc(a.task)) + row('Last update', a.last_updated && day(a.last_updated)) + row('Estimated installs', a.installs_est && nf.format(a.installs_est)) + row('New installs', a.installs_30d && `${nf.format(a.installs_30d)} in 30 days, ${esc(a.installs_30d_seen)}`) + row('Published by', esc(a.publisher)) + row('On iPhone', a.ios === 'Yes' ? 'Yes' : '') + row('Figures seen', esc(a.figures_seen)) : ''}</dl>
  ${R.length ? `<div><h3>Who is involved</h3><ul>${R.map(r => `<li>${esc(r.role)}: <a href="#org-${r.org_id}">${esc(org[r.org_id].name)}</a>${r.source_id ? ` <span class="oy-small">(${cite(r.source_id)})</span>` : ''}</li>`).join('')}</ul></div>` : ''}
  ${cash.length ? `<div><h3>Money</h3><ul>${cash.map(m => `<li><b>${inr(m.amount_inr)}</b> ${esc(m.stage.toLowerCase())}. ${esc(m.covers)}${m.fy === 'Not stated' ? '' : `, ${esc(m.fy)}`}.${m.payee ? ` To ${esc(m.payee)}.` : ''} <span class="oy-small">${m.note ? esc(m.note) + ' ' : ''}${cites(m.sources)}</span></li>`).join('')}</ul></div>` : ''}
  ${E.length ? `<div><h3>What happened</h3><ul>${E.map(e => `<li>${day(e.date)}: ${esc(e.text)}${e.source_id ? ` <span class="oy-small">(${cite(e.source_id)})</span>` : ''}</li>`).join('')}</ul></div>` : ''}
  ${hist.length ? `<div><h3>Figures over time</h3><ul>${hist.sort((x, y) => x.date < y.date ? -1 : 1).map(h => `<li>${day(h.date)}: ${hv(h)} <span class="oy-small">(${esc(h.source)})</span></li>`).join('')}</ul></div>` : ''}
  ${a.ran ? `<div><h3>Problems on record</h3><p style="margin-top:6px">${esc(a.ran)} <span class="oy-small">${cites((a.ran_source || '').split(';'))}</span></p></div>` : ''}
  ${F.length ? `<div><h3>Findings</h3><ul>${F.map(f => `<li>${esc(f.title)}. <span class="oy-small">${esc(f.basis)}</span></li>`).join('')}</ul></div>` : ''}
  ${linked.length ? `<div><h3>Linked to</h3><div class="chips" style="margin-top:8px">${linked.map(i => `<button class="oy-chip" data-rec="${i}">${esc(by[i].name)} · ${esc(by[i].kind.toLowerCase())}</button>`).join('')}</div></div>` : ''}
  ${groups.length ? `<div><h3>Shares ground with</h3>${groups.map(o => `<p class="oy-small" style="margin:8px 0">${esc(o.finding)}</p><div class="chips">${o.apps.filter(i => i !== a.id).map(i => `<button class="oy-chip" data-rec="${i}">${esc(by[i].name)}</button>`).join('')}</div>`).join('')}</div>` : ''}
  <div><h3>Evidence</h3><p style="margin:6px 0">${esc(a.verification)}${a.evidence ? `. ${esc(a.evidence)}` : ''}</p><ul>${(a.sources || []).map(i => `<li>${link(src[i].url, src[i].title)} <span class="oy-small">${esc(src[i].publisher)}${src[i].published ? ', ' + day(src[i].published) : ''}${src[i].read === 'Search extract' ? '. Read as an extract' : ''}</span></li>`).join('')}${a.evidence_url ? `<li>${link(a.evidence_url, host(a.evidence_url))}</li>` : ''}${a.source_url ? `<li>${link(a.source_url, host(a.source_url))}</li>` : ''}${store && !a.source_url.includes('play.google') && a.status !== 'Ended' ? `<li>${link(store, 'Google Play listing')}</li>` : ''}</ul>${a.note ? `<p class="oy-small" style="margin-top:10px">${esc(a.note)}</p>` : ''}</div>
  ${miss.length ? `<p class="oy-small">Not found yet: ${miss.join(', ')}.</p>` : ''}</div>`;
  if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0;
}

/* The dots gather into the tile once, on the first visit to the start page. */
let settled = false;
function settle() {
  const f = $('.cover .oy-field'); if (settled || !f) return; settled = true; if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const c of f.querySelectorAll('circle')) c.animate([{ transform: `translate(${(Math.random() - .8) * 360}px,${(Math.random() - .5) * 400}px)` }, { transform: 'none' }], { duration: 760, delay: Math.max(0, c.cx.baseVal.value / 400) * 160, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
  f.querySelector('.one').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 640, fill: 'backwards' });
}

/* ---------- routing and events ---------- */
let view = 'departments', page = '';          // page is set for one department or one organisation
const SCOPED = ['departments', 'initiatives', 'compare'], OLD = { overview: 'departments', apps: 'initiatives', overlaps: 'gaps', spending: 'money' };
const DETAIL = { dept: i => M.departments.find(d => d.id === i), org: i => org[i] };
const here = () => page || view;
function draw(keep) {
  const wide = !page && SCOPED.includes(view), [t, ...i] = page.split('-'); 
  main.innerHTML = page ? (t === 'dept' ? department : organisation)(DETAIL[t](i.join('-'))) : V[view](); if (wide) drawFilters(); plot(); settle(); document.body.classList.toggle('home', here() === 'departments'); if (view === 'ask' && !page) askReady();
  document.querySelectorAll('.oy-side nav a').forEach(a => a.hash === '#' + view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  tip.style.opacity = 0; if (!keep) scrollTo(0, 0);
}
function route() {
  if (!/^#(record|app)-/.test(location.hash) && location.hash !== '#' + here()) S.all = false;
  let h = location.hash.slice(1); h = OLD[h] || h; const [, t, id] = h.match(/^(record|app|dept|org)-(.+)$/) || [];
  if ((t === 'record' || t === 'app') && by[id]) { if (!main.querySelector('section')) draw(); record(by[id]); return }
  if (sheet.open) sheet.close();
  const p = t && DETAIL[t]?.(id) ? h : '', v = p ? (t === 'dept' ? 'departments' : 'builders') : V[h] ? h : h ? view : 'departments';
  if (v !== view || p !== page || !main.querySelector('section')) { view = v; page = p; draw(); $('.oy-side nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }
}
const go = v => { if (location.hash === '#' + v) { route(); draw() } else location.hash = v };
sheet.addEventListener('close', () => { if (/^#(record|app)-/.test(location.hash)) history.replaceState(null, '', '#' + here()) });
addEventListener('hashchange', route);

addEventListener('click', e => {
  const t = e.target.closest('button,[data-rec],a'), d = t?.dataset; if (t && 'skip' in d) { e.preventDefault(); return main.focus() } if (e.target === sheet || e.target === side) return e.target.close(); if (!t) return;
  if ('x' in d && t.matches('[data-x]:not([data-cell])')) return sheet.close();
  if (d.cell) { setF({ ...S.f, [S.py]: [d.y], [S.px]: [d.x] }, S.q); return go('initiatives') }
  if (d.rec) { tip.style.opacity = 0; location.hash = 'record-' + d.rec; return }
  if (d.go) return go(d.go);
  if (d.ask) { setF(QUESTIONS[d.ask][1]); return go('initiatives') }
  if (d.set) { setF({ ...(SCOPED.includes(view) && !page ? S.f : {}), [d.set]: [d.v] }, SCOPED.includes(view) ? S.q : ''); return go('initiatives') }
  if (d.stage || d.nature) { S.stage = d.stage || ''; S.nature = d.nature || ''; S.mdept = ''; if (view === 'money' && !page) draw(1); else go('money'); return setTimeout(() => $('#ledger')?.scrollIntoView(), 60) }
  if ('etype' in d) { S.etype = d.etype; return draw(1) }
  if ('all' in d) { S.all = true; return draw(1) }
  if (d.jump) return document.getElementById(d.jump)?.scrollIntoView();
  if (t.id === 'order') { S.newest = !S.newest; return draw(1) }
  if ('clear' in d) { setF({}); return draw(1) }
  if (d.drop) { S.f[d.drop] = S.f[d.drop].filter(v => v !== d.v); return draw(1) }
  if ('dropq' in d) { S.q = ''; return draw(1) }
  if ('open' in d) { side.showModal(); side.scrollTop = 0; return }
  if ('close' in d) return side.close();
  if (d.sort) { S.dir = S.sort === d.sort ? -S.dir : /name|kind|status/.test(d.sort) ? 1 : -1; S.sort = d.sort; return draw(1) }
  if (t.id === 'swap') { [S.px, S.py] = [S.py, S.px]; return draw(1) }
  if (d.csv) return saveCsv(t, d.csv);
});
addEventListener('change', e => {
  const t = e.target, back = () => $('#' + t.id)?.focus({ preventScroll: true });
  if (t.dataset.f) { const k = t.dataset.f, v = (S.f[k] || []).filter(x => x !== t.value); if (t.checked) v.push(t.value); S.f[k] = v; draw(1); return back() }
  if (['group', 'shade', 'px', 'py', 'pm', 'stage', 'mdept', 'nature', 'edept'].includes(t.id)) { S[t.id] = t.value; draw(1); back() }
  if (t.id === 'sort') { S.sort = t.value; S.dir = /name|department/.test(t.value) ? 1 : -1; draw(1); back() }
});
let timer; addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value.trim(); clearTimeout(timer); timer = setTimeout(() => { const i = $('#q'), p = i.selectionStart, raw = i.value; draw(1); const n = $('#q'); n.value = raw; n.focus({ preventScroll: true }); n.setSelectionRange(p, p) }, 180) } });
side.addEventListener('toggle', e => { const k = e.target.dataset?.k; if (k) S.open = e.target.open ? [...new Set([...S.open, k])] : S.open.filter(x => x !== k) }, true);
const showTip = (t, x, y) => { tip.textContent = t.dataset.tip; tip.style.opacity = 1; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px'; tip.style.top = (y - h - 14 < 8 ? y + 22 : y - h - 14) + 'px' };
addEventListener('pointermove', e => { const t = e.pointerType !== 'touch' && e.target.closest?.('[data-tip]'); t ? showTip(t, e.clientX, e.clientY) : tip.style.opacity = 0 });
addEventListener('focusin', e => { if (e.target.dataset?.tip && e.target.matches(':focus-visible')) { const r = e.target.getBoundingClientRect(); showTip(e.target, r.x + r.width / 2, r.y) } else tip.style.opacity = 0 });
let lw = 0; const ro = new ResizeObserver(() => { if (main.clientWidth !== lw) { lw = main.clientWidth; plot() } }); ro.observe(main);

async function saveCsv(btn, what) {
  const name = m => m.initiative_id ? by[m.initiative_id].name : m.body || '', srcs = l => (l || []).map(i => src[i]?.url).filter(Boolean).join(' ');
  const [file, rows] = {
    records: () => ['kerala-digital-initiatives.csv', shown().map(({ text, score, year, ...a }) => ({ ...a, sources: a.sources ? srcs(a.sources) : [a.evidence_url, a.source_url].filter(Boolean).join(' ') }))],
    money: () => ['kerala-digital-money.csv', cashRows().map(m => ({ initiative: name(m), ...m, in_totals: m.counted ? 'yes' : 'no', counted: undefined, sources: srcs(m.sources) }))],
    events: () => ['kerala-digital-timeline.csv', M.events.filter(e => e.date >= '2016' && (!S.etype || e.type === S.etype) && (!S.edept || e.department === S.edept)).map(e => ({ date: e.date, initiative: name(e), department: e.department, type: e.type, text: e.text, source: srcs([e.source_id]) }))],
    sources: () => ['kerala-digital-sources.csv', M.sources],
  }[what]();
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))].filter(c => rows.some(r => r[c] !== undefined)), q = v => { v = Array.isArray(v) ? v.join('; ') : String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v };
  const data = '\ufeff' + [cols.join(','), ...rows.map(r => cols.map(k => q(r[k])).join(','))].join('\n');
  try {
    if (self.claude?.use) { const dl = await claude.use('downloads'); if (!dl) throw 0; await dl.save({ filename: file, data }) }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv' })); a.download = file; a.click() }
  } catch { btn.textContent = 'Download not available here' }
}

async function start(saved) {
  try { [A, M] = await Promise.all(['records.json', 'meta.json'].map(async u => { const r = await fetch(u); if (!r.ok) throw Error(r.status); return r.json() })) }
  catch { main.innerHTML = '<section class="oy-sheet"><p class="empty">The records did not load. Reload the page to try again.</p></section>'; return }
  M.sources.forEach(s => src[s.id] = s); M.organisations.forEach(o => org[o.id] = o); M.departments.forEach(d => dep[d.name] = d);
  A.forEach(a => {
    by[a.id] = a; a.known = `${a.known} of 5`; a.year = !a.launch_year ? 'Not known' : a.launch_year < 2016 ? 'Before 2016' : String(a.launch_year);
    if (a.kind === 'Mobile app') a.score = !a.rating ? 'No rating' : a.rating >= 4 ? '4 and above' : a.rating >= 3 ? '3 to 3.9' : 'Below 3';
    a.text = [a.name, a.purpose, a.agency, a.department, a.function, a.kind, ...M.roles.filter(r => r.initiative_id === a.id).map(r => org[r.org_id].name), a.publisher].join(' ').toLowerCase();
  });
  M.money.forEach(m => { m.counted ??= false; m.department ??= by[m.initiative_id].department });
  askData({ A, M, by, src, inr, day }); $('#version').textContent = 'v1, read up to ' + day(M.as_of);
  if (saved?.S) { Object.assign(S, saved.S); if (V[saved.view]) { view = saved.view; page = saved.page || '' } }
  self.claude?.hot?.snapshot?.(() => ({ S, view, page, ask: askState() }));
  if (saved?.ask) askRestore(saved.ask);
  if (saved?.S) draw(); route();
}
if (self.claude?.hot?.ready) claude.hot.ready(start); else start(self.claude?.hot?.data ?? {});
}
