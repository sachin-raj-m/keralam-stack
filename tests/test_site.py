#!/usr/bin/env python3
"""Opens the built site in Chromium and checks that the table, the filters and every app page work.

    pip install playwright && playwright install chromium
    python3 tests/test_site.py

Set CHROME=/path/to/chrome to use a browser you already have.
"""
import asyncio, functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.async_api import async_playwright

SITE = Path(__file__).resolve().parent.parent / 'site'
R = [r for r in json.loads((SITE / 'records.json').read_text(encoding='utf-8')) if r['status'] != 'Not launched']
M = json.loads((SITE / 'meta.json').read_text(encoding='utf-8'))
failed = []

def check(name, ok, detail=''):
    print('ok  ' if ok else 'FAIL', name, detail if not ok else '')
    if not ok: failed.append(name)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

async def main():
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(SITE)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url, errors = f'http://127.0.0.1:{server.server_port}/', []
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get('CHROME'), args=['--no-sandbox'] if os.name == 'posix' else [])
        g = await browser.new_page(viewport={'width': 1280, 'height': 900}); g.on('pageerror', lambda e: errors.append(str(e)))
        rows, ids = g.locator('.apps tbody tr'), {r['id'] for r in R}
        async def every():
            if await g.locator('[data-all]').count(): await g.click('[data-all]')
            return await rows.count()
        await g.goto(url); await g.wait_for_selector('.apps'); check('every app is listed', await every() == len(R))
        await g.fill('#q', 'ksrtc'); check('search', 0 < await every() < 10); await g.click('[data-clear]')
        await g.select_option('#dept', 'Forest'); check('department filter', await every() == sum(r['department'] == 'Forest' for r in R)); await g.click('[data-clear]')
        await g.select_option('#cost', 'Any public cost'); check('cost filter', await every() == len({i for m in M['money'] if m['scope'] != 'Shared budget' for i in [m['app_id'], *m.get('also', [])]} & ids))
        await g.select_option('#sort', 'cost');
        first = await rows.first.locator('a').get_attribute('href')
        FIRM = ['Spent', 'Owed', 'Contract', 'Tender', 'Sanction', 'Funds given', 'Budget', 'Stated cost', 'Estimate', 'Proposed', 'Disputed claim']
        firm = {i: min((m for m in M['money'] if m['app_id'] == i and m['counted'] and m['scope'] != 'Shared budget'), key=lambda m: (FIRM.index(m['stage']), -m['amount_inr'])) for i in {m['app_id'] for m in M['money'] if m['counted'] and m['scope'] != 'Shared budget'} & ids}  # the site ranks apps by their firmest figure
        check('highest cost first', first in ['#app-' + i for i, m in firm.items() if m['amount_inr'] == max(x['amount_inr'] for x in firm.values())]); await g.click('[data-clear]')
        for k in ('type', 'loads', 'rate', 'upd', 'maker'):      # the choices in each of these cover every app
            total = 0
            for o in (await g.locator(f'#{k} option').all_inner_texts())[1:]: await g.select_option(f'#{k}', o); total += await every()
            check(f'filter: {k}', total >= len(R), total); await g.click('[data-clear]')
        for h in ('dashboard', 'departments', *('dept-' + d['id'] for d in M['departments'])):
            await g.goto(url + '#' + h); await g.wait_for_timeout(60); body = await g.inner_text('main')
            if any(x in body for x in ('undefined', 'NaN', '[object', 'Infinity')): check(f'page: {h}', False)
        await g.goto(url + '#dashboard'); await g.wait_for_timeout(80); check('dashboard lists every cost', await g.locator('.ledger:not(.plan) tbody tr').count() == sum(m['app_id'] in ids for m in M['money']))
        async with g.expect_download() as d: await g.click('[data-csv]')
        check('costs CSV', (await d.value).suggested_filename.endswith('.csv'))
        check('dashboard lists every budget line', await g.locator('.plan tbody tr').count() == len(M['budgets']))
        await g.goto(url + '#about'); await g.wait_for_timeout(80); check('about', 'undefined' not in await g.inner_text('main'))
        broken = []
        for r in R:
            await g.evaluate('h => { location.hash = h }', 'app-' + r['id']); await g.wait_for_timeout(12); body = await g.inner_text('main')
            if await g.inner_text('h1') != r['name'] or any(x in body for x in ('undefined', 'NaN', '[object', 'null')): broken.append(r['id'])
        check('every app page opens', not broken, broken)
        check('the name links to the portfolio', await g.locator('footer a[href="https://sachinraj.com"]').count() == 1)
        for w in (360, 390, 700, 1000, 1280):
            v = await browser.new_page(viewport={'width': w, 'height': 800})
            for h in ('apps', 'dashboard', 'departments', 'dept-agri', 'dept-labour', 'about', 'app-kathir', 'app-k-smart', 'app-bevq', 'app-ente-ksrtc-neo-oprs'):
                await v.goto(url + '#' + h); await v.wait_for_timeout(80); over = await v.evaluate('document.documentElement.scrollWidth - innerWidth')
                if over > 0: check(f'no sideways scroll at {w}px on {h}', False, over)
        check('no script errors', not errors, errors[:3]); await browser.close()
    server.shutdown()
    print(f'\n{len(failed)} problem(s)' if failed else '\nAll checks passed'); sys.exit(bool(failed))

asyncio.run(main())
