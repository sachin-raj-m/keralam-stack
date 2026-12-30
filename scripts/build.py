#!/usr/bin/env python3
"""Checks the tables in data/ and writes what the website and the database need.

Run from the repository root:  python3 scripts/build.py
It stops with a list of problems if a record breaks a rule, so bad data never reaches the site.
Writes site/records.json, site/meta.json and db/seed.sql.
"""
import csv, json, sys, datetime
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AS_OF = datetime.date(2026, 12, 30)          # date of the newest reading; change it when you refresh
LAKH = 100_000
STAGES = ['Proposed', 'Estimate', 'Stated cost', 'Sanction', 'Budget', 'Funds given', 'Tender', 'Contract', 'Spent', 'Owed', 'Disputed claim']
ALLOWED = {
    'apps': {
        'type': {'Major', 'Event or one-time', 'Other ongoing', 'Unclear', 'Not launched'},
        'status': {'Active', 'Listed', 'Stale', 'Withdrawn', 'Unverified', 'Planned'},
        'audience': {'Public', 'Public and staff', 'Staff', 'Not confirmed'},
        'verification': {'Government confirmed', 'News confirmed', 'Store or secondary only', 'Needs checking'}},
    'money': {
        'scope': {'The app', 'Whole project', 'Shared budget'}, 'stage': set(STAGES), 'counted': {'yes', 'no'},
        'nature': {'Mostly software', 'Mostly equipment, networks or field work', 'Both', 'Upkeep', 'Not stated'},
        'evidence': {'Official document', 'Official statement in the news', 'News or secondary report', 'Disputed'}},
    'organisations': {'type': {'State body', 'Central body', 'Private company', 'Other public or joint company'}},
    'departments': {'coverage': {'Searched', 'Not searched yet'}},
    'reviews': {'store': {'Google Play', 'App Store'}, 'view': {'Praise', 'Complaint'}, 'topic': {'', 'Payments', 'Not working', 'Signing in', 'Missing feature', 'Slow response'}},
    'sources': {'read': {'Page', 'Part of page', 'Search extract'}},
}
STATUS = {'Active': 'In use', 'Stale': 'Not maintained', 'Withdrawn': 'Withdrawn', 'Planned': 'Not launched', 'Listed': 'Not confirmed', 'Unverified': 'Not confirmed'}
PLAN = ('spent_2223', 'allotted_2324', 'spent_2324', 'allotted_2425', 'spent_2425', 'allotted_2526', 'revised_2526')   # empty means not found
bad = []

def rows(name):
    with open(ROOT / 'data' / f'{name}.csv', encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))
def split(v): return [x for x in v.split(';') if x]
def refs(where, ids, known, what):
    for i in ids:
        if i not in known: bad.append(f"{where}: unknown {what} '{i}'")

# ---------- one reading worked out for each app ----------
def signal(a):
    """One plain reading per app. The first test that fits wins."""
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
    T = {n: rows(n) for n in ('sources', 'departments', 'organisations', 'apps', 'roles', 'money', 'history', 'app_store', 'reviews', 'details', 'budgets')}
    T['apps'] += rows('apps-more')          # the list of apps is kept in two files
    overlaps = json.loads((ROOT / 'data' / 'overlaps.json').read_text(encoding='utf-8'))
    for n, rules in ALLOWED.items():
        for r in T[n]:
            for k, ok in rules.items():
                if r[k] not in ok: bad.append(f"{n} {r.get('id') or r['app_id']}: {k} '{r[k]}' is not allowed")
    known = {}
    for n in ('sources', 'departments', 'organisations', 'apps', 'money'):
        for i, c in Counter(r['id'] for r in T[n]).items():
            if c > 1: bad.append(f"{n}: id '{i}' is used {c} times")
        known[n] = {r['id'] for r in T[n]}
    dep = {d['name']: d for d in T['departments']}

    for a in T['apps']:
        if a['department'] not in dep: bad.append(f"{a['id']}: department '{a['department']}' is not in departments.csv")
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
        if a['launched'] and not a['launched'][-4:].isdigit(): bad.append(f"{a['id']}: launched must end in a year"); a['launched'] = ''
    for r in T['roles']:
        refs('roles', [r['app_id']], known['apps'], 'app'); refs('roles', [r['org_id']], known['organisations'], 'organisation')
        if r['source_id']: refs('roles', [r['source_id']], known['sources'], 'source')
    for m in T['money']:
        m['amount_inr'], m['sources'], m['counted'] = int(m['amount_inr']), split(m['source_ids']), m['counted'] == 'yes'
        if m['amount_inr'] <= 0: bad.append(f"{m['id']}: amount must be above zero")
        if not m['fy']: bad.append(f"{m['id']}: give a financial year or 'Not stated'")
        if not m['sources']: bad.append(f"{m['id']}: no source")
        refs(m['id'], m['sources'], known['sources'], 'source'); refs(m['id'], [m['app_id'], *split(m['also'])], known['apps'], 'app')
        m['also'] = split(m['also'])
    for b in T['budgets']:
        if b['department'] not in dep: bad.append(f"budgets {b['id']}: unknown department")
        b['apps'], b['sources'] = split(b['app_ids']), split(b['source_ids'])
        if not b['apps']: bad.append(f"budgets {b['id']}: name at least one app")
        refs(f"budgets {b['id']}", b['sources'], known['sources'], 'source'); refs(f"budgets {b['id']}", b['apps'], known['apps'], 'app')
        for k in PLAN: b[k] = int(b[k]) if b[k] else None
    for d in T['details']: d['features'] = split(d['features'])
    for h in T['history']: refs('history', [h['app_id']], known['apps'], 'app'); h['value'] = float(h['value'])
    for n in ('app_store', 'reviews', 'details'):
        for r in T[n]:
            refs(n, [r['app_id']], known['apps'], 'app')
            if not r['url'].startswith('http'): bad.append(f"{n} {r['app_id']}: no link")
    for r in T['app_store']: r['rating'], r['ratings'] = float(r['rating']) if r['rating'] else None, int(r['ratings']) if r['ratings'] else None
    for o in overlaps: refs(o['id'], o['apps'], known['apps'], 'app')
    if bad: print('\n'.join(bad)); sys.exit(f'{len(bad)} problem(s). Nothing written.')

    # ---------- join everything to its app ----------
    out = []
    for a in T['apps']:
        a.update(signal=signal(a), status=STATUS[a['status']], launch_year=int(a['launched'][-4:]) if a['launched'] else None, since_basis='First seen' if a['launched_basis'] else 'Launched')
        a.pop('launched_basis')
        out.append({k: v for k, v in a.items() if v not in ('', None, [])})

    slim = lambda items: [{k: v for k, v in r.items() if v not in ('', None, []) and k not in ('source_ids', 'app_ids')} for r in items]
    lines = lambda items: '[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in items) + '\n]'
    meta = {n: slim(T[n]) for n in ('sources', 'departments', 'organisations', 'roles', 'money', 'history', 'app_store', 'reviews', 'details', 'budgets')} | {'overlaps': overlaps}
    (ROOT / 'site/records.json').write_text(lines(out) + '\n', encoding='utf-8')
    (ROOT / 'site/meta.json').write_text(f'{{\n"as_of": "{AS_OF}",\n' + ',\n'.join(f'"{k}": {lines(v)}' for k, v in meta.items()) + '\n}\n', encoding='utf-8')
    seed(out, T, overlaps)
    print(len(out), 'apps'); print(dict(Counter(r['signal'] for r in out)))

# ---------- the same data as SQL, for Postgres ----------
def seed(out, T, overlaps):
    def q(v): return 'null' if v in ('', None, []) else ('true' if v else 'false') if isinstance(v, bool) else str(v) if isinstance(v, (int, float)) else "'" + str(v).replace("'", "''") + "'"
    lines = ['-- Written by scripts/build.py. Load db/schema.sql first.', 'begin;']
    def put(table, cols, items):
        if items: lines.append(f"insert into {table} ({', '.join(cols)}) values\n" + ',\n'.join('(' + ', '.join(q(r.get(c)) for c in cols) + ')' for r in items) + ';')
    dep = {d['name']: d['id'] for d in T['departments']}
    put('departments', ['id', 'name', 'sector', 'bodies', 'coverage'], T['departments'])
    put('sources', ['id', 'title', 'publisher', 'kind', 'published', 'read', 'url'], T['sources'])
    put('budgets', ['id', 'department_id', 'line', 'body', *PLAN], [{**b, 'department_id': dep[b['department']]} for b in T['budgets']])
    put('budget_sources', ['budget_id', 'source_id'], [{'budget_id': b['id'], 'source_id': s} for b in T['budgets'] for s in b['sources']])
    put('organisations', ['id', 'name', 'type', 'detail'], T['organisations'])
    put('apps', ['id', 'name', 'type', 'type_reason', 'purpose', 'function', 'task', 'audience', 'department_id', 'agency', 'publisher', 'package', 'ios', 'status', 'signal', 'downloads', 'installs_est', 'installs_30d', 'installs_30d_seen', 'rating', 'reviews',
                 'launched', 'launch_year', 'last_updated', 'figures_seen', 'verification', 'evidence', 'evidence_url', 'source_url', 'note'], [{**r, 'department_id': dep[r['department']]} for r in out])
    put('budget_apps', ['budget_id', 'app_id'], [{'budget_id': b['id'], 'app_id': i} for b in T['budgets'] for i in b['apps']])
    put('roles', ['app_id', 'org_id', 'role', 'source_id'], T['roles'])
    put('money', ['id', 'app_id', 'scope', 'stage', 'covers', 'nature', 'amount_inr', 'fy', 'payer', 'payee', 'evidence', 'counted', 'note'], T['money'])
    put('money_sources', ['money_id', 'source_id'], [{'money_id': m['id'], 'source_id': s} for m in T['money'] for s in m['sources']])
    put('overlap_groups', ['id', 'name', 'strength', 'finding'], overlaps)
    put('overlap_apps', ['group_id', 'app_id'], [{'group_id': o['id'], 'app_id': i} for o in overlaps for i in o['apps']])
    put('app_readings', ['app_id', 'seen', 'measure', 'value', 'source'], [{**h, 'seen': h['date']} for h in T['history']])
    put('app_store', ['app_id', 'rating', 'ratings', 'url', 'seen'], T['app_store'])
    put('reviews', ['app_id', 'store', 'date', 'view', 'topic', 'says', 'url'], T['reviews'])
    put('details', ['app_id', 'why', 'features', 'chosen', 'url'], [{**d, 'features': '; '.join(d['features'])} for d in T['details']])
    put('money_shared', ['money_id', 'app_id'], [{'money_id': m['id'], 'app_id': i} for m in T['money'] for i in m['also']])
    lines.append('commit;')
    (ROOT / 'db/seed.sql').write_text('\n'.join(lines) + '\n', encoding='utf-8')

if __name__ == '__main__': main()
