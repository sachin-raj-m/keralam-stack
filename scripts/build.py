#!/usr/bin/env python3
"""Checks the tables in data/ and writes what the website and the database need.

Run from the repository root:  python3 scripts/build.py
It stops with a list of problems if a record breaks a rule, so bad data never reaches the site.
Writes site/records.json, site/meta.json and db/seed.sql.
"""
import csv, json, sys, datetime, re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AS_OF = datetime.date(2026, 12, 24)          # date of the newest reading; change it when you refresh
LAKH = 100_000
VERIFIED = {'Government confirmed', 'News confirmed', 'Store or secondary only', 'Needs checking'}
AUDIENCE = {'Public', 'Public and staff', 'Staff', 'Not confirmed'}
STAGES = ['Estimate', 'Stated cost', 'Sanction', 'Budget', 'Funds given', 'Tender', 'Contract', 'Spent', 'Owed', 'Disputed claim']
ALLOWED = {
    'initiatives': {
        'kind': {'Public portal', 'Service platform', 'Department system', 'Enterprise system', 'Data platform', 'Network or data centre', 'Devices and equipment', 'Identity system', 'Service centres', 'Programme'},
        'status': {'In use', 'Rolling out', 'Planned or in procurement', 'Ended', 'Current state not confirmed'},
        'origin': {'State', 'Centrally sponsored scheme', 'Central system used in Kerala', 'Jointly funded', 'Not confirmed'},
        'audience': AUDIENCE, 'verification': VERIFIED},
    'apps': {
        'type': {'Major', 'Event or one-time', 'Other ongoing', 'Unclear', 'Not launched'},
        'status': {'Active', 'Listed', 'Stale', 'Withdrawn', 'Unverified', 'Planned'},
        'audience': AUDIENCE, 'verification': VERIFIED},
    'money': {
        'stage': set(STAGES), 'counted': {'yes', 'no'},
        'nature': {'Mostly software', 'Mostly equipment, networks or field work', 'Both', 'Upkeep', 'Not stated'},
        'evidence': {'Official document', 'Official statement in the news', 'News or secondary report', 'Disputed'}},
    'events': {'type': {'Launch', 'Money', 'Decision', 'Tender or contract', 'Progress', 'Problem', 'Audit or court'}},
    'organisations': {'type': {'State body', 'Central body', 'Private company', 'Other public or joint company'}},
    'departments': {'coverage': {'Systems and money searched', 'Apps searched, systems from official lists only', 'Not searched yet'}},
    'sources': {'read': {'Page', 'Part of page', 'Search extract'}},
}
APP_STATUS = {'Active': 'In use', 'Stale': 'Not maintained', 'Withdrawn': 'Ended', 'Planned': 'Planned or in procurement', 'Listed': 'Current state not confirmed', 'Unverified': 'Current state not confirmed'}
BUILDS = {'Built by', 'Contractor', 'Contractor, lead', 'Subcontractor', 'Technical support', 'Provides the base software', 'Chosen to build'}
MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()
bad = []

def rows(name):
    with open(ROOT / 'data' / f'{name}.csv', encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))
def split(v): return [x for x in v.split(';') if x]
def check(table, items, key='id'):
    for r in items:
        for k, ok in ALLOWED.get(table, {}).items():
            if r[k] not in ok: bad.append(f"{table} {r.get(key) or r}: {k} '{r[k]}' is not allowed")
def refs(where, ids, known, what):
    for i in ids:
        if i not in known: bad.append(f"{where}: unknown {what} '{i}'")

# ---------- readings worked out for mobile apps ----------
def reach(a):
    d = a['downloads'] or a['installs_est']
    if not d: return 'Unknown'
    for floor, label in ((10*LAKH, '10 lakh+'), (5*LAKH, '5 to 10 lakh'), (LAKH, '1 to 5 lakh'), (10_000, '10,000 to 1 lakh')):
        if d >= floor: return label
    return 'Under 10,000'
def upkeep(a):
    if not a['last_updated']: return 'Unknown'
    months = (AS_OF - datetime.date.fromisoformat(a['last_updated'])).days / 30.44
    return 'Within a year' if months <= 12 else '1 to 2 years ago' if months <= 24 else 'Over 2 years ago'
def signal(a):
    """One plain reading per app. The order of the tests matters and is explained on the Method page."""
    d = a['downloads'] or a['installs_est'] or 0
    if a['status'] == 'Planned': return 'Not launched'
    if a['status'] == 'Withdrawn': return 'Withdrawn'
    if d >= LAKH:
        if a['status'] == 'Stale': return 'Popular, not maintained'
        if a['rating'] and a['rating'] < 3: return 'Popular, poorly rated'
        return 'Widely used'
    if a['audience'] == 'Staff': return 'Staff tool'
    if not d: return 'No usage data'
    return 'Modest reach' if d >= 10_000 else 'Low reach'

def main():
    T = {n: rows(n) for n in ('sources', 'departments', 'organisations', 'initiatives', 'apps', 'roles', 'money', 'events', 'history')}
    overlaps, findings = (json.loads((ROOT / 'data' / f'{n}.json').read_text(encoding='utf-8')) for n in ('overlaps', 'findings'))
    for n, items in T.items(): check(n, items)
    known = {}
    for n in ('sources', 'departments', 'organisations'):
        known[n] = {r['id'] for r in T[n]}
        if len(known[n]) != len(T[n]): bad.append(f'{n}: an id is used twice')
    names = {d['name'] for d in T['departments']}
    ids = [r['id'] for r in T['initiatives'] + T['apps']]
    bad.extend(f'{i}: id used twice' for i, n in Counter(ids).items() if n > 1); ids = set(ids)
    for r in T['initiatives'] + T['apps']:
        if r['department'] not in names: bad.append(f"{r['id']}: department '{r['department']}' is not in departments.csv")

    for a in T['apps']:
        for k in ('downloads', 'installs_est', 'installs_30d', 'rating', 'reviews'):
            try: a[k] = float(a[k]) if k == 'rating' and a[k] else int(float(a[k])) if a[k] else None
            except ValueError: bad.append(f"{a['id']}: {k} is not a number"); a[k] = None
        if a['rating'] and not 1 <= a['rating'] <= 5: bad.append(f"{a['id']}: rating out of range")
        if not a['source_url'].startswith('http'): bad.append(f"{a['id']}: no source link")
        if a['downloads'] and a['installs_est'] and a['installs_est'] < a['downloads']: bad.append(f"{a['id']}: estimate is below Google's own minimum")
        if a['last_updated']:
            try:
                if datetime.date.fromisoformat(a['last_updated']) > AS_OF: bad.append(f"{a['id']}: updated in the future")
            except ValueError: bad.append(f"{a['id']}: last_updated must be YYYY-MM-DD"); a['last_updated'] = ''
        a.update(kind='Mobile app', origin='State', reach=reach(a), upkeep=upkeep(a), signal=signal(a), store_status=a['status'], status=APP_STATUS[a['status']],
                 launch_year=int(a['launched'][-4:]) if a['launched'] else None, since_basis='First seen' if a['launched_basis'] else 'Launched' if a['launched'] else '')
    for r in T['initiatives']:
        if not split(r['source_ids']): bad.append(f"{r['id']}: no source")
        refs(r['id'], split(r['source_ids']) + split(r['problem_source']) + split(r['ran_source']), known['sources'], 'source')
        refs(r['id'], split(r['related']), ids, 'initiative')
        r['launch_year'] = int(r['since']) if r['since'] else None
        r['sources'], r['related'] = split(r['source_ids']), split(r['related'])
    for r in T['roles']:
        refs('roles', [r['initiative_id']], ids, 'initiative'); refs('roles', [r['org_id']], known['organisations'], 'organisation')
        if r['source_id']: refs('roles', [r['source_id']], known['sources'], 'source')
    for m in T['money']:
        m['amount_inr'], m['sources'], m['counted'] = int(m['amount_inr']), split(m['source_ids']), m['counted'] == 'yes'
        if m['amount_inr'] <= 0: bad.append(f"{m['id']}: amount must be above zero")
        if not m['fy']: bad.append(f"{m['id']}: give a financial year or 'Not stated'")
        if not m['sources']: bad.append(f"{m['id']}: no source")
        refs(m['id'], m['sources'], known['sources'], 'source')
        if m['initiative_id']: refs(m['id'], [m['initiative_id']], ids, 'initiative')
        elif not (m['body'] and m['department'] in names): bad.append(f"{m['id']}: needs an initiative, or a body and a department")
    for e in T['events']:
        if not re.fullmatch(r'\d{4}(-\d\d(-\d\d)?)?', e['date']) or e['date'] > AS_OF.isoformat(): bad.append(f"events: bad date {e['date']}")
        refs('events', [e['source_id']], known['sources'], 'source')
        if e['initiative_id']: refs('events', [e['initiative_id']], ids, 'initiative')
        elif e['department'] not in names: bad.append(f"events {e['date']}: needs an initiative or a department")
    for h in T['history']: refs('history', [h['app_id']], ids, 'app'); h['value'] = float(h['value'])
    for o in overlaps: refs(o['id'], o['apps'], ids, 'app')
    for f in findings: refs(f['id'], f['records'], ids, 'initiative'); refs(f['id'], f['sources'], known['sources'], 'source')
    if bad: print('\n'.join(bad)); sys.exit(f'{len(bad)} problem(s). Nothing written.')

    # ---------- join everything to its initiative ----------
    sector, org = {d['name']: d['sector'] for d in T['departments']}, {o['id']: o for o in T['organisations']}
    shared = {i for o in overlaps for i in o['apps']} | {i for f in findings if f['theme'] == 'Similar systems side by side' for i in f['records']}
    out = []
    for r in T['initiatives'] + T['apps']:
        mine = [x for x in T['roles'] if x['initiative_id'] == r['id']]
        makers = {org[x['org_id']]['type'] for x in mine if x['role'] in BUILDS}
        cash = sorted((m for m in T['money'] if m['initiative_id'] == r['id'] and m['counted']), key=lambda m: -m['amount_inr'])
        r['sector'] = sector[r['department']]
        r['builders'] = [org[x['org_id']]['name'] for x in mine if x['role'] in BUILDS]
        r['builder_type'] = 'Not known' if not makers else makers.pop() if len(makers) == 1 else 'Several kinds'
        r['money'] = 'Yes' if cash else 'No'
        if cash: r['amount'], r['amount_stage'] = cash[0]['amount_inr'], cash[0]['stage']
        r['overlap'] = 'Yes' if r['id'] in shared else 'No'
        y = r['launch_year']
        r['period'] = 'Start year not found' if not y else 'Started 2016 to 2026' if y >= 2016 else 'Older, still in use'
        r['ai'] = 'Yes' if r.get('ai') == 'Yes' or r['id'] in ('ai-app-for-police-officials-no-name-yet', 'madhuri-ai-radio') else 'Not stated'
        used = r.get('usage') or r.get('downloads') or r.get('installs_est')
        r['known'] = sum(map(bool, (r['purpose'], mine, y, cash, used)))
        for k in ('source_ids', 'launched_basis'): r.pop(k, None)
        out.append({k: v for k, v in r.items() if v not in ('', None, [])})
    for a in T['apps']:                       # app launches join the timeline
        if not a['launched']: continue
        p = a['launched'].split()
        T['events'].append({'date': p[-1] + (f'-{MONTHS.index(p[0])+1:02}' if len(p) > 1 else ''), 'initiative_id': a['id'], 'department': '', 'type': 'Launch',
                            'text': ' '.join([a['name'], *([] if re.search(r'apps?$', a['name'], re.I) else ['app']), 'are' if a['name'].endswith('apps') else 'is', 'first seen' if a['since_basis'] == 'First seen' else 'launched']), 'source_id': '', 'app': True})
    for e in T['events']:
        if e['initiative_id']: e['department'] = next(r['department'] for r in out if r['id'] == e['initiative_id'])
    T['events'].sort(key=lambda e: e['date'])
    built = [r for r in out if r['builder_type'] != 'Not known']
    say = {'all': len(out), 'built': len(built), 'nic': sum(org['nic']['name'] in r.get('builders', []) for r in out), 'paid': sum(r['money'] == 'Yes' for r in out),
           'spent': len({m['initiative_id'] for m in T['money'] if m['initiative_id'] and m['stage'] == 'Spent'})}
    for f in findings: f['text'] = f['text'].format(**say)

    site = ROOT / 'site'
    (site / 'records.json').write_text('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in out) + '\n]\n', encoding='utf-8')
    slim = lambda items: [{k: v for k, v in r.items() if v not in ('', None, [])} for r in items]
    meta = {'as_of': AS_OF.isoformat(), 'stages': STAGES, 'sources': slim(T['sources']), 'departments': slim(T['departments']), 'organisations': slim(T['organisations']), 'roles': slim(T['roles']),
            'money': slim({k: v for k, v in m.items() if k != 'source_ids'} for m in T['money']), 'events': slim(T['events']), 'findings': findings, 'overlaps': overlaps, 'history': T['history']}
    (site / 'meta.json').write_text('{\n' + ',\n'.join(f'"{k}": ' + ('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in v) + '\n]' if isinstance(v, list) and v and isinstance(v[0], dict) else json.dumps(v, ensure_ascii=False)) for k, v in meta.items()) + '\n}\n', encoding='utf-8')
    seed(out, T, overlaps, findings)
    print(say); print(dict(Counter(r['kind'] for r in out))); print(dict(Counter(r['status'] for r in out))); print('public record, 0 to 5:', sorted(Counter(r['known'] for r in out).items()))

# ---------- the same data as SQL, for Postgres or Supabase ----------
def seed(out, T, overlaps, findings):
    def q(v): return 'null' if v in ('', None, []) else ('true' if v else 'false') if isinstance(v, bool) else str(v) if isinstance(v, (int, float)) else "'" + str(v).replace("'", "''") + "'"
    lines = ['-- Written by scripts/build.py. Load db/schema.sql first.', 'begin;']
    def put(table, cols, items):
        if items: lines.append(f"insert into {table} ({', '.join(cols)}) values\n" + ',\n'.join('(' + ', '.join(q(r.get(c)) for c in cols) + ')' for r in items) + ';')
    dep = {d['name']: d['id'] for d in T['departments']}
    put('departments', ['id', 'name', 'sector', 'bodies', 'coverage'], T['departments'])
    put('sources', ['id', 'title', 'publisher', 'kind', 'published', 'read', 'url'], T['sources'])
    put('organisations', ['id', 'name', 'type', 'detail'], T['organisations'])
    main_cols = ['id', 'name', 'name_ml', 'kind', 'function', 'department_id', 'agency', 'audience', 'purpose', 'problem', 'replaced', 'status', 'status_asof', 'start_year', 'start_basis', 'origin', 'funding', 'website', 'tech', 'uses_ai', 'usage', 'usage_asof', 'ran', 'verification', 'evidence', 'evidence_url', 'source_url', 'note']
    put('initiatives', main_cols, [{**r, 'department_id': dep[r['department']], 'start_year': r.get('launch_year'), 'start_basis': r.get('since_basis'), 'uses_ai': r['ai'] == 'Yes'} for r in out])
    put('app_figures', ['initiative_id', 'type', 'type_reason', 'task', 'store_status', 'signal', 'downloads', 'installs_est', 'installs_30d', 'installs_30d_seen', 'rating', 'reviews', 'last_updated', 'figures_seen', 'ios', 'publisher', 'package'], [{**r, 'initiative_id': r['id']} for r in out if r['kind'] == 'Mobile app'])
    put('initiative_sources', ['initiative_id', 'source_id'], [{'initiative_id': r['id'], 'source_id': s} for r in out for s in r.get('sources', [])])
    put('related_initiatives', ['initiative_id', 'related_id'], [{'initiative_id': r['id'], 'related_id': s} for r in out for s in r.get('related', [])])
    put('roles', ['initiative_id', 'org_id', 'role', 'source_id'], T['roles'])
    put('money', ['id', 'initiative_id', 'department_id', 'body', 'stage', 'covers', 'nature', 'amount_inr', 'fy', 'payer', 'payee', 'evidence', 'counted', 'note'], [{**m, 'department_id': dep.get(m['department'])} for m in T['money']])
    put('money_sources', ['money_id', 'source_id'], [{'money_id': m['id'], 'source_id': s} for m in T['money'] for s in m['sources']])
    put('events', ['happened', 'initiative_id', 'department_id', 'type', 'text', 'source_id'], [{**e, 'happened': e['date'], 'department_id': dep.get(e['department'])} for e in T['events']])
    put('findings', ['id', 'theme', 'basis', 'title', 'text', 'idea'], findings)
    put('finding_initiatives', ['finding_id', 'initiative_id'], [{'finding_id': f['id'], 'initiative_id': i} for f in findings for i in f['records']])
    put('finding_sources', ['finding_id', 'source_id'], [{'finding_id': f['id'], 'source_id': i} for f in findings for i in f['sources']])
    put('overlap_groups', ['id', 'name', 'strength', 'finding'], overlaps)
    put('overlap_apps', ['group_id', 'initiative_id'], [{'group_id': o['id'], 'initiative_id': i} for o in overlaps for i in o['apps']])
    put('app_readings', ['initiative_id', 'seen', 'measure', 'value', 'source'], [{**h, 'initiative_id': h['app_id'], 'seen': h['date']} for h in T['history']])
    lines.append('commit;')
    (ROOT / 'db' / 'seed.sql').write_text('\n'.join(lines) + '\n', encoding='utf-8')

if __name__ == '__main__': main()
