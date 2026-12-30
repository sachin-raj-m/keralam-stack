#!/usr/bin/env python3
"""Opens the built site in Chromium and checks that every page and the main controls work.

    pip install playwright && playwright install chromium
    python3 tests/test_site.py

Set CHROME=/path/to/chrome to use a browser you already have.
"""
import asyncio, csv, functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.async_api import async_playwright

SITE = Path(__file__).resolve().parent.parent / 'site'
R, M = (json.loads((SITE / f).read_text(encoding='utf-8')) for f in ('records.json', 'meta.json'))
# Stands in for Claude on the Ask page: cites two real ids and one invented one, and tries to inject markup.
MOCK = '''window.claude={use:async n=>n!=="sample"?null:async(q,o)=>{window.__size=new Blob([q]).size;const t="**K-FON** [k-fon, s:hc-kfon]. <img src=x onerror=window.__xss=1> [not-a-real-id]";o.onText({text:t,delta:t});return{text:t,truncated:false}}}'''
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
        async def page(w=1360, h=900, script=None, **k):
            g = await (await browser.new_context(viewport={'width': w, 'height': h}, **k)).new_page()
            g.on('pageerror', lambda e: errors.append(str(e)))
            if script: await g.add_init_script(script)
            return g
        g = await page()
        async def at(h): await g.goto(url + '#' + h); await g.wait_for_timeout(80)
        text = g.inner_text

        await g.goto(url); await g.wait_for_selector('.map')
        check('home shows every department', await g.locator('.map .row').count() == len(M['departments']))
        check('home shows every initiative', await g.locator('.cell').count() == len(R))
        for d in M['departments']:
            await at('dept-' + d['id']); body = await text('main')
            check('department ' + d['id'], await text('h1') == d['name'] and 'undefined' not in body and 'NaN' not in body)
        for o in M['organisations']:
            await at('org-' + o['id']); check('organisation ' + o['id'], await text('h1') == o['name'] and 'undefined' not in await text('main'))
        broken = []
        for r in R:
            await g.evaluate('h => { location.hash = h }', 'record-' + r['id']); await g.wait_for_timeout(12); body = await text('#sheet')
            if r['name'] not in body or any(x in body for x in ('undefined', 'NaN', '[object')): broken.append(r['id'])
        check('every record opens', not broken, broken); await g.keyboard.press('Escape')

        for old, new in (('overview', 'departments'), ('apps', 'initiatives'), ('overlaps', 'gaps'), ('spending', 'money')):
            await at(old); check(f'old link #{old}', await g.locator('.oy-side nav [aria-current]').get_attribute('href') == '#' + new)
        await at('initiatives'); await g.click('[data-open]'); await g.check('#f-status-1'); await g.click('#filters .close')
        want = sum(r['status'] == 'Rolling out' for r in R); check('a filter narrows the list', await g.locator('.list-t tbody tr').count() == want)
        await g.click('main [data-clear]')
        for kind, view, want in (('records', 'initiatives', len(R)), ('money', 'money', len(M['money']))):
            await at(view)
            async with g.expect_download() as d: await g.click(f'[data-csv="{kind}"]')
            with open(await (await d.value).path(), encoding='utf-8-sig', newline='') as f: rows = list(csv.reader(f))
            check(f'{kind} CSV', len(rows) == want + 1 and len({len(r) for r in rows}) == 1, len(rows))

        await at('ask'); check('Ask without Claude hides the box', await g.locator('#askform').is_hidden())
        a = await page(390, 844, MOCK); await a.goto(url + '#ask'); await a.wait_for_selector('#askform:not([hidden])')
        await a.fill('#askq', 'What did K-FON cost?'); await a.click('#askgo'); await a.wait_for_selector('.refs'); html = await a.inner_html('#answer')
        check('Ask links its citations', await a.locator('.cite').count() == 2); check('Ask drops invented ids', 'not-a-real-id' not in html)
        check('Ask escapes the answer', not await a.evaluate('window.__xss') and '&lt;img' in html); check('Ask stays under the size limit', await a.evaluate('window.__size') < 262144)

        for w in (360, 390, 700, 1100, 1360):
            v = await page(w, 800)
            for h in ('departments', 'initiatives', 'compare', 'money', 'builders', 'timeline', 'gaps', 'ask', 'method', 'dept-finance', 'org-nic', 'record-ifms-k'):
                await v.goto(url + '#' + h); await v.wait_for_timeout(70); over = await v.evaluate('document.documentElement.scrollWidth - innerWidth')
                if over > 0: check(f'no sideways scroll at {w}px on {h}', False, over)
        check('no script errors', not errors, errors[:3]); await browser.close()
    server.shutdown()
    print(f'\n{len(failed)} problem(s)' if failed else '\nAll checks passed'); sys.exit(bool(failed))

asyncio.run(main())
