"""Browser integration checks using a simulated GitHub API; never writes to GitHub.

Requires playwright and Chromium. Run: python tests/shared-storage.py
Set CHROMIUM_PATH if Chromium is not installed at /usr/bin/chromium.
"""
import base64
import copy
import functools
import json
import os
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
FAKE_TOKEN = 'test-token-used-only-by-the-simulated-api'


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def main():
    initial = json.loads((ROOT / 'restored-plan.json').read_text())
    shared = {'plan': copy.deepcopy(initial), 'revision': 1, 'offline': False, 'race': False, 'puts': 0}
    errors = []
    server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=ROOT))
    Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'

    def sha():
        return str(shared['revision']).zfill(40)

    def zone(zone_id):
        return next(z for z in shared['plan']['zones'] if z['id'] == zone_id)

    def api(route):
        request = route.request
        headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*',
                   'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS'}

        def respond(data, status=200):
            route.fulfill(status=status, headers=headers, content_type='application/json', body=json.dumps(data))

        if shared['offline']:
            route.abort('internetdisconnected')
        elif request.method == 'OPTIONS':
            respond({})
        elif '/contents/' not in request.url:
            respond({'permissions': {'push': True}})
        elif request.method == 'GET':
            encoded = base64.b64encode(json.dumps(shared['plan'], ensure_ascii=False).encode()).decode()
            respond({'type': 'file', 'encoding': 'base64', 'sha': sha(), 'content': encoded})
        elif request.method == 'PUT':
            assert request.headers.get('authorization') == f'Bearer {FAKE_TOKEN}'
            body = request.post_data_json
            if shared['race']:
                shared['race'] = False
                zone('ice')['name'] = '동시에 저장된 얼음 성'
                shared['revision'] += 1
            if body['sha'] != sha():
                respond({'message': 'SHA mismatch'}, 409)
            else:
                shared['plan'] = json.loads(base64.b64decode(body['content']).decode())
                shared['revision'] += 1
                shared['puts'] += 1
                respond({'content': {'sha': sha()}})
        else:
            raise AssertionError(request.method)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path=os.environ.get('CHROMIUM_PATH'))

        def client(mobile=False):
            context = browser.new_context(viewport={'width': 390 if mobile else 1360, 'height': 900})
            context.route('https://api.github.com/**', api)
            page = context.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('dialog', lambda dialog: dialog.accept())
            page.goto(url)
            expect(page.locator('#sync-status')).to_have_text('✓ 공동 계획과 같아요')
            return page

        def connect(page):
            page.locator('#sync-connect').click()
            page.locator('#sync-token').fill(FAKE_TOKEN)
            page.locator('#sync-connection-submit').click()
            expect(page.locator('#sync-connection')).not_to_be_visible()
            expect(page.locator('#sync-connect')).to_have_text('편집 연결됨')
            expect(page.locator('#sync-publish')).to_be_enabled()

        def refresh(page):
            page.locator('#sync-refresh').click()
            expect(page.locator('#sync-refresh')).to_be_enabled()

        def save(page):
            page.locator('#sync-publish').click()
            expect(page.locator('#sync-status')).to_have_text('✓ 공동 계획과 같아요')

        a, b = client(), client()
        connect(a)
        connect(b)
        a.locator('#note').fill('중앙에 빨간 꽃 🌹')
        b.locator('.node[data-id="ice"]').click()
        b.locator('#note').fill('빙하에 푸른 얼음 🧊')
        save(a)
        save(b)
        assert zone('rainbow')['note'] == '중앙에 빨간 꽃 🌹'
        assert zone('ice')['note'] == '빙하에 푸른 얼음 🧊'
        refresh(a)
        a.locator('.node[data-id="ice"]').click()
        expect(a.locator('#note')).to_have_value('빙하에 푸른 얼음 🧊')
        print('PASS: two independent browsers preserve both edits, including Korean and emoji')

        # Identical fields conflict; no write happens until the user chooses.
        a.locator('.node[data-id="rainbow"]').click()
        b.locator('.node[data-id="rainbow"]').click()
        a.locator('#note').fill('첫 번째 설계')
        b.locator('#note').fill('두 번째 설계')
        save(a)
        count = shared['puts']
        b.locator('#sync-publish').click()
        expect(b.locator('#sync-conflicts')).to_be_visible()
        assert shared['puts'] == count
        b.locator('#sync-conflict-list select').select_option('local')
        b.locator('#sync-apply-conflicts').click()
        expect(b.locator('#sync-status')).to_have_text('✓ 공동 계획과 같아요')
        assert zone('rainbow')['note'] == '두 번째 설계'
        print('PASS: conflicting notes require an explicit choice before saving')

        # A write that loses the race must refetch the SHA and merge again.
        refresh(a)
        a.locator('#note').fill('SHA 경합 후 남길 메모')
        shared['race'] = True
        save(a)
        assert zone('rainbow')['note'] == 'SHA 경합 후 남길 메모'
        assert zone('ice')['name'] == '동시에 저장된 얼음 성'
        print('PASS: a GitHub 409 race refetches and preserves the other writer')

        # A failed request must not discard drafts or persist credentials.
        a.locator('#note').fill('인터넷 없이 쓴 메모')
        remote_note = zone('rainbow')['note']
        shared['offline'] = True
        a.locator('#sync-publish').click()
        expect(a.locator('#sync-status')).to_have_text('공동 연결을 확인해주세요')
        assert zone('rainbow')['note'] == remote_note
        a.reload()
        expect(a.locator('#note')).to_have_value('인터넷 없이 쓴 메모')
        expect(a.locator('#sync-connect')).to_have_text('편집 연결')
        stored = a.evaluate('JSON.stringify({local: {...localStorage}, session: {...sessionStorage}})')
        assert FAKE_TOKEN not in stored
        shared['offline'] = False
        refresh(a)
        a.locator('#export').click()
        exported = a.locator('#transfer-text').input_value()
        assert '인터넷 없이 쓴 메모' in exported
        assert FAKE_TOKEN not in exported
        a.locator('#close-transfer').click()
        print('PASS: failed saves survive reload; tokens are absent from storage and backups')

        # Public readers receive saved changes, and shared text is never interpreted as HTML.
        zone('rainbow')['note'] = '<img src=x onerror="window.xss=1">'
        shared['revision'] += 1
        mobile = client(mobile=True)
        expect(mobile.locator('#note')).to_have_value('<img src=x onerror="window.xss=1">')
        assert mobile.evaluate('window.xss') is None
        assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
        mobile.locator('#sync-connect').click()
        expect(mobile.locator('#sync-connection')).to_be_visible()
        assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors, errors
        print('PASS: public reads, mobile layout, safe text rendering, and no JavaScript errors')
        browser.close()
    server.shutdown()


if __name__ == '__main__':
    main()
