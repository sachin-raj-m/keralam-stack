/* The Ask page. It sends the record and a question to Claude, on the reader's own account,
   then turns the ids Claude cites into links. Without Claude, each question still opens the matching records. */
const ASKED = [ // question, attributes of the link that answers it without Claude, the link's words
  ['What has Kerala built since 2016?', 'data-set="period" data-v="Started 2016 to 2026"', 'Open the list'],
  ['Which departments run the most digital products?', 'data-go="departments"', 'Open the map'],
  ['What has Kerala spent on digital governance?', 'data-go="money"', 'Open the money page'],
  ['Which projects show running or upkeep costs?', 'data-nature="Upkeep"', 'Open the figures'],
  ['What did KELTRON build?', 'data-go="org-keltron"', 'Open KELTRON'],
  ['Which projects went to private companies?', 'data-ask="2"', 'Open the list'],
  ['What was approved but has no launch on record?', 'data-ask="0"', 'Open the list'],
  ['What do local bodies use?', 'data-go="dept-lsg"', 'Open the department'],
  ['What has the Sports and Youth Affairs Department done?', 'data-go="dept-sports"', 'Open the department'],
  ['What are the digital initiatives in education?', 'data-set="sector" data-v="Education"', 'Open the list'],
  ['Which departments have overlapping platforms?', 'data-go="gaps"', 'Open the findings'],
  ['What are the biggest gaps in Kerala’s digital systems?', 'data-go="gaps"', 'Open the findings'],
];
const RULES = `You answer questions about a public record of digital initiatives of the Government of Kerala, India. Use only the data below.

Rules:
- Lead with the answer. Stay under 180 words. Use short paragraphs, or lines starting with "- ". No headings and no tables. The reader is on a phone.
- After each fact, cite ids from the data in square brackets: a record as [k-fon], a source as [s:hc-kfon], several as [k-fon, s:hc-kfon]. Use only ids that appear in the data, and write the initiative's name as well as its id.
- If the data does not answer the question, say so and say what is missing. Never fill a gap from memory.
- Name the stage of every money figure. Never add figures from different stages. An estimate, sanction, budget, tender or contract is not money spent.
- Do not describe something planned as launched. "Current state not confirmed" means it is not known whether it works.
- Where political parties disagree, give both sides briefly and no verdict.
- The record is incomplete. When you count or rank, say it covers what has been found so far.
- If the question is about something else, say what this record can answer.`;
let D, AS = { q: '', a: '', busy: false, note: '' }, sampler, stop, asked = false;

function askData(d) { D = d }
const askState = () => ({ q: AS.q, a: AS.a });
const askRestore = s => { AS = { ...AS, ...s } };

function askContext() {
  const { A, M, by, inr } = D, name = i => by[i]?.name, row = a => a.map(v => String(v ?? '').replace(/[|\n]/g, ' ')).join('|'), org = Object.fromEntries(M.organisations.map(o => [o.id, o.name]));
  return [
    'RECORDS: id|name|kind|department|run by|where it stands|began|who built or supplies it|largest money figure|use|purpose',
    ...A.map(a => row([a.id, a.name, a.kind, a.department, a.agency, a.status, a.launch_year, M.roles.filter(r => r.initiative_id === a.id).map(r => `${org[r.org_id]} (${r.role.toLowerCase()})`).join(', '), a.amount && `${inr(a.amount)} ${a.amount_stage}`, a.downloads ? `at least ${a.downloads} downloads${a.rating ? `, rated ${a.rating}` : ''}` : a.usage && `${a.usage} (${a.usage_asof})`, a.purpose])),
    '', 'MONEY: record id or body|department|stage|amount|year|covers|kind of spending|from|to|in totals|evidence|source ids|note',
    ...M.money.map(m => row([m.initiative_id || m.body, m.department, m.stage, inr(m.amount_inr), m.fy, m.covers, m.nature, m.payer, m.payee, m.counted ? 'yes' : 'no', m.evidence, m.sources.map(s => 's:' + s).join(' '), m.note])),
    '', 'EVENTS: date|record id|department|type|what happened|source id',
    ...M.events.filter(e => !e.app).map(e => row([e.date, e.initiative_id, e.department, e.type, e.text, e.source_id && 's:' + e.source_id])),
    '', 'FINDINGS: theme|basis|finding|record ids|source ids|our suggestion',
    ...M.findings.map(f => row([f.theme, f.basis, `${f.title}. ${f.text}`, f.records.join(' '), f.sources.map(s => 's:' + s).join(' '), f.idea])),
    '', 'APPS THAT SHARE GROUND: name|finding|record ids', ...M.overlaps.map(o => row([o.name, o.finding, o.apps.join(' ')])),
    '', 'SOURCES: id|title|publisher|date|how it was read', ...M.sources.map(s => row(['s:' + s.id, s.title, s.publisher, s.published || 'date not shown', s.read])),
    '', 'DEPARTMENTS: name|how far it has been searched|records found', ...M.departments.map(d => row([d.name, d.coverage, A.filter(a => a.department === d.name).length])),
    '', `COUNTS: ${A.length} records. ${A.filter(a => a.kind === 'Mobile app').length} are mobile apps. ${A.filter(a => a.money === 'Yes').length} have a public money figure. Newest reading: ${M.as_of}.`,
  ].join('\n');
}

/* Claude's text is escaped first. Only paragraphs, bullets, bold and known ids become markup. */
function askRender(text, esc) {
  const refs = [], pick = raw => {
    const id = raw.trim().replace(/^s:/, ''), kind = /^\s*s:/.test(raw) || !D.by[id] ? 'src' : 'by', hit = D[kind][id]; if (!hit) return '';
    let n = refs.findIndex(r => r.hit === hit) + 1; if (!n) n = refs.push({ hit, kind });
    return kind === 'by' ? `<button type="button" class="cite" data-rec="${esc(id)}" aria-label="Open ${esc(hit.name)}">${n}</button>` : `<a class="cite" href="${esc(hit.url)}" target="_blank" rel="noopener" aria-label="Source: ${esc(hit.title)}">${n}</a>`;
  };
  const inline = s => s.replace(/\s*\[([a-z0-9:;,\s-]+)\]/g, (m, ids) => { const out = ids.split(/[;,\s]+/).filter(Boolean).map(pick).join(''); return out || (/[a-z]-|s:/.test(ids) ? '' : m) }).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  let html = '', list = false;
  for (const line of esc(text.replace(/\[[^\]\n]*$/, '')).split('\n')) {
    const item = line.match(/^\s*[-•*]\s+(.*)/);
    if (item && !list) html += '<ul>'; if (!item && list) html += '</ul>'; list = !!item;
    if (item) html += `<li>${inline(item[1])}</li>`; else if (line.trim()) html += `<p>${inline(line.replace(/^#+\s*/, ''))}</p>`;
  }
  if (list) html += '</ul>';
  return html + (refs.length ? `<div class="refs"><h3>Records and sources behind this answer</h3><ol>${refs.map(({ hit, kind }) => `<li>${kind === 'by' ? `<button type="button" class="plain" data-rec="${esc(hit.id)}">${esc(hit.name)}</button>` : `<a href="${esc(hit.url)}" target="_blank" rel="noopener">${esc(hit.title)}</a> <span class="oy-small">${esc(hit.publisher)}</span>`}</li>`).join('')}</ol></div>` : '');
}

let askEsc = String;
function askView(esc) {
  askEsc = esc;
  return `<div class="oy-bento"><section class="oy-sheet opener" style="--w:8;--m:12"><div class="oy-stack"><h1 class="oy-hero">Ask the record</h1><p class="oy-lede">Answers use only what is on this site, and link to it.</p></div>
  <form id="askform" hidden><label class="oy-input" for="askq">What do you want to know?</label><div><input id="askq" type="text" maxlength="400" autocomplete="off" value="${esc(AS.q)}"><button class="oy-btn primary" id="askgo">Ask</button></div><p class="oy-small">Claude writes the answer and can make mistakes, so open the links before you quote it. It uses your own Claude plan and asks your permission first.</p></form>
  <p id="askoff" hidden>Choose a question to open the records that answer it.</p><div id="answer" aria-live="polite"></div></section>
  <section class="oy-sheet proof" data-surface="black" style="--w:4;--m:12"><div class="oy-figure"><b>${ASKED.length}</b><span>ready questions</span><small>Open one below</small></div><i class="oy-shape"></i></section></div>
  <section class="oy-sheet"><h2>Start with one of these</h2><div class="starters">${ASKED.map(([q, a, t], i) => `<div><button type="button" class="plain" data-q="${i}">${esc(q)}</button><button type="button" class="oy-btn small" ${a}>${t}</button></div>`).join('')}</div></section>`;
}
function askPaint() {
  const el = document.getElementById('answer'), b = document.getElementById('askgo'); if (!el) return;
  b.textContent = AS.busy ? 'Stop' : 'Ask';
  el.innerHTML = (AS.busy && !AS.a ? '<p class="sub">Reading the records. This can take up to a minute.</p>' : AS.a ? askRender(AS.a, askEsc) : '') + (AS.note ? `<p class="oy-small">${askEsc(AS.note)}</p>` : '');
}
async function askReady() {
  askPaint();
  if (!asked) { asked = true; sampler = await self.claude?.use?.('sample').catch(() => null) ?? null }
  else if (sampler === undefined) return;
  const form = document.getElementById('askform'); if (!form) return;
  form.hidden = !sampler; document.getElementById('askoff').hidden = !!sampler;
}
async function askSend(q) {
  if (AS.busy) return stop?.abort();
  q = q.trim(); if (!q || !sampler) return;
  AS = { q, a: '', busy: true, note: '' }; stop = new AbortController(); askPaint();
  const paint = ({ text }) => { AS.a = text; askPaint() };
  try {
    const r = await sampler(`${RULES}\n\nDATA\n${askContext()}\n\nQUESTION FROM A READER\n${q}`, { signal: stop.signal, onText: paint });
    AS.a = r.text; if (r.truncated) AS.note = 'The answer was cut short. Ask for less at a time.';
  } catch (e) {
    AS.a = e?.text ?? '';
    const gone = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];
    if (gone.includes(e?.code)) { sampler = null; AS.busy = false; askReady() }
    AS.note = e?.code === 'cancelled' ? (AS.a ? 'Stopped.' : '') : gone.includes(e?.code) ? 'Claude is not available for this page. The questions below still open the matching records.' : e?.code === 'rate_limited' ? 'You have reached a usage limit. Try again later.' : e?.code === 'session_expired' ? 'Sign in to Claude again, then ask once more.' : e?.code === 'refused' ? 'Claude did not answer that. Try asking it another way.' : 'The answer was interrupted. Try again.';
  }
  AS.busy = false; askPaint();
}
addEventListener('submit', e => { if (e.target.id === 'askform') { e.preventDefault(); askSend(document.getElementById('askq').value) } });
addEventListener('click', e => {
  const t = e.target.closest?.('[data-q]'); if (!t) return;
  if (!sampler) return t.nextElementSibling.click();
  if (AS.busy) return;
  const q = ASKED[t.dataset.q][0]; document.getElementById('askq').value = q; askSend(q); document.getElementById('askform').scrollIntoView({ block: 'center' });
});
