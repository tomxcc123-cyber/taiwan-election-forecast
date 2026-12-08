"""Exercise real built V6 pages with Chromium, including failure states."""
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
QA = Path(os.environ.get('V6_QA_DIR', ROOT / 'qa' / 'v6-browser'))
QA.mkdir(parents=True, exist_ok=True)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(DIST)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as playwright:
            options = {'headless': True}
            if os.environ.get('V6_CHROMIUM_PATH'):
                options['executable_path'] = os.environ['V6_CHROMIUM_PATH']
            browser = playwright.chromium.launch(**options)
            for width, height, label in [(1366, 900, 'desktop'), (390, 844, 'mobile')]:
                page = browser.new_page(viewport={'width': width, 'height': height}, accept_downloads=True)
                errors = []
                bad_responses = []
                page.on('pageerror', lambda exc: errors.append(str(exc)))
                page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
                page.on('response', lambda response: bad_responses.append((response.status, response.url)) if response.status >= 400 else None)
                page.goto(base + '/index.html', wait_until='networkidle')
                assert page.locator('a[href="post-election-audit.html"]').count() >= 1
                # The existing homepage requests third-party map tiles; restricted
                # networks may refuse them. Record those separately from local
                # resource errors and keep the V6 page checks strict.
                external_failures = [e for e in errors if 'ERR_NETWORK_ACCESS_DENIED' in e]
                unexpected = [e for e in errors if 'ERR_NETWORK_ACCESS_DENIED' not in e]
                assert not unexpected, unexpected
                assert not bad_responses, bad_responses
                if external_failures:
                    print(f'{label}: homepage has {len(external_failures)} external tile network errors')
                errors.clear()
                for filename, mime in [('post-election-audit.mjs', 'javascript'),
                                       ('cec-2026-observed.json', 'application/json'),
                                       ('vendor/counties.json', 'application/json')]:
                    response = page.request.get(base + '/' + filename)
                    assert response.ok and mime in response.headers.get('content-type', ''), (filename, response.status, response.headers)
                page.goto(base + '/post-election-audit.html', wait_until='networkidle')
                page.wait_for_selector('#official:not([disabled])')
                assert page.title().startswith('選後核驗')
                assert page.locator('#observedRows tr').count() == 81
                assert page.locator('#profileRows tr').count() == 22
                assert page.locator('#rows tr').count() == 81
                assert '22/22' in page.locator('#metrics').inner_text()
                assert '待核' in page.locator('#profileRows').inner_text()
                assert page.locator('#snapshot option').count() > 0
                page.select_option('#snapshot', index=1)
                assert page.locator('#fingerprint').inner_text()
                page.select_option('#snapshot', index=0)
                with page.expect_download() as download:
                    page.locator('#template').click()
                assert download.value.suggested_filename.endswith('.json')
                page.locator('#upload').set_input_files({'name': 'bad.json', 'mimeType': 'application/json', 'buffer': b'{invalid'})
                page.wait_for_function("document.querySelector('#status').textContent.includes('匯入失敗')")
                assert '匯入失敗' in page.locator('#status').inner_text()
                page.locator('#official').click()
                assert page.locator('#rows tr').count() == 81
                page.screenshot(path=str(QA / f'audit-{label}.png'))

                page.goto(base + '/post-election-map.html', wait_until='networkidle')
                page.wait_for_selector('body[data-ready="true"]')
                assert page.locator('#map path.county').count() == 22
                assert page.locator('#mapRows tr').count() == 22
                for layer in ['result', 'margin', 'runner', 'turnout', 'historical_mae', 'historical_max', 'historical_signed']:
                    page.select_option('#layer', layer)
                    assert page.locator('#layerNote').inner_text()
                assert page.locator('#map path.county[fill="#d0d5da"]').count() == 0  # signed error has complete data
                page.select_option('#layer', 'turnout')
                assert page.locator('#map path.county[fill="#d0d5da"]').count() == 20
                page.select_option('#county', label='金門縣')
                assert '金門縣' in page.locator('#detail h2').inner_text()
                target = page.locator('#map path.county[role="button"]').first
                target.focus()
                page.keyboard.press('Enter')
                assert target.get_attribute('aria-pressed') == 'true'
                page.screenshot(path=str(QA / f'map-{label}.png'))

                page.goto(base + '/subcounty-archive.html', wait_until='networkidle')
                page.wait_for_selector('body[data-ready="true"]')
                assert page.locator('#map path.county').count() == 29
                assert page.locator('#rows tr').count() == 29
                assert page.locator('#districtCount').inner_text() == '29'
                assert '未收錄' in page.locator('.warning').inner_text()
                option = page.locator('#district option').nth(1)
                page.select_option('#district', option.get_attribute('value'))
                assert page.locator('#detail h2').inner_text() == option.inner_text()
                assert page.locator('#rows tr.selected').count() == 1
                page.screenshot(path=str(QA / f'subcounty-{label}.png'))
                assert not errors, errors
                assert not bad_responses, bad_responses
                print(f'{label}: audit, map, subcounty and interactions passed')
                page.close()

            page = browser.new_page()
            page.route('**/cec-2026-new-taipei-districts.json', lambda route: route.fulfill(status=503, body='unavailable'))
            page.goto(base + '/subcounty-archive.html', wait_until='networkidle')
            assert '資料載入失敗' in page.locator('#status').inner_text()
            assert page.locator('#district').is_disabled()
            page.close()
            browser.close()
            print('network failure: clear error and disabled selection passed')
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    main()
