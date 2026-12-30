#!/usr/bin/env python3
"""Opens the built site in Chromium and checks that every list, every app and the search work.

    pip install playwright && playwright install chromium
    python3 tests/test_site.py

Set CHROME=/path/to/chrome to use a browser you already have.
"""
import asyncio, functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.async_api import async_playwright

SITE = Path(__file__).resolve().parent.parent / 'site'
R = [r for r in json.loads((SITE / 'records.json').read_text(encoding='utf-8')) if r['status'] != 'Not launched']
LISTS = {'all': None, 'major': {'Major'}, 'event': {'Event or one-time'}, 'other': {'Other ongoing', 'Unclear'}}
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
        rows = g.locator('.apps li')
        await g.goto(url); await g.wait_for_selector('.apps')
        for h, types in LISTS.items():
            await g.goto(url + '#' + h); await g.wait_for_timeout(80)
            if await g.locator('[data-all]').count(): await g.click('[data-all]')
            check(f'list: {h}', await rows.count() == sum(types is None or r['type'] in types for r in R), await rows.count())
        await g.goto(url + '#all'); await g.fill('#q', 'ksrtc'); check('search', 0 < await rows.count() < 10)
        await g.fill('#q', ''); await g.select_option('#dept', 'Forest'); check('department', await rows.count() == sum(r['department'] == 'Forest' for r in R))
        await g.goto(url + '#about'); await g.wait_for_timeout(80); check('about', 'undefined' not in await g.inner_text('main'))
        broken = []
        for r in R:
            await g.evaluate('h => { location.hash = h }', 'app-' + r['id']); await g.wait_for_timeout(12); body = await g.inner_text('#sheet')
            if r['name'] not in body or any(x in body for x in ('undefined', 'NaN', '[object', 'null')): broken.append(r['id'])
        check('every app opens', not broken, broken)
        for w in (360, 390, 700, 1000, 1280):
            v = await browser.new_page(viewport={'width': w, 'height': 800})
            for h in [*LISTS, 'about', 'app-k-smart']:
                await v.goto(url + '#' + h); await v.wait_for_timeout(80); over = await v.evaluate('document.documentElement.scrollWidth - innerWidth')
                if over > 0: check(f'no sideways scroll at {w}px on {h}', False, over)
        check('no script errors', not errors, errors[:3]); await browser.close()
    server.shutdown()
    print(f'\n{len(failed)} problem(s)' if failed else '\nAll checks passed'); sys.exit(bool(failed))

asyncio.run(main())
