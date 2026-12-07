"""Browser end-to-end checks, inside pytest. Off by default (they need Chrome and take a minute or two):

    RUN_E2E=1 python -m pytest -q tests/test_browser_e2e.py            (PowerShell: $env:RUN_E2E='1'; ...)

Starts scripts/browser_checks/isolated_server.py on a free port (a throwaway SQLite database, seeded like the tests,
external services blanked or replaced with local fixtures), then runs structure, two-role acceptance and shopping checks. The shared
database behind ports 8010/8011 is never touched. E2E_BROWSER_CHANNEL='' uses Playwright's own Chromium instead of Chrome."""
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
CHECKS = ROOT / 'scripts' / 'browser_checks'
MARKER = Path(tempfile.gettempdir()) / 'hyma-browser-checks' / 'server.json'

pytestmark = pytest.mark.skipif(os.environ.get('RUN_E2E') != '1', reason='Set RUN_E2E=1 to run the browser end-to-end checks.')


def _free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


@pytest.fixture(scope='module')
def isolated_server():
    port = _free_port()
    env = {**os.environ, 'E2E_PORT': str(port), 'PYTHONIOENCODING': 'utf-8', 'E2E_FOLLOWUP_FIXTURES': '1'}
    env.pop('DATABASE_URL', None)  # the server sets its own throwaway database
    # The server's output goes to a file: an unread pipe fills up and freezes the server mid-run.
    log_path = Path(tempfile.gettempdir()) / 'hyma-browser-checks' / f'server-{port}.log'
    log_path.parent.mkdir(parents=True, exist_ok=True)
    log = log_path.open('w', encoding='utf-8')
    server = subprocess.Popen([sys.executable, str(CHECKS / 'isolated_server.py')], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT)
    try:
        deadline = time.time() + 180
        while time.time() < deadline:
            if server.poll() is not None:
                pytest.fail('isolated server exited:\n' + log_path.read_text(encoding='utf-8', errors='replace'))
            try:
                ready = json.loads(MARKER.read_text(encoding='utf-8')).get('port') == port
                if ready and urllib.request.urlopen(f'http://127.0.0.1:{port}/', timeout=2).status == 200:
                    break
            except (OSError, ValueError):
                pass
            time.sleep(1)
        else:
            pytest.fail('isolated server did not start within 180 s')
        yield env
    finally:
        server.terminate()
        try:
            server.wait(timeout=20)
        except subprocess.TimeoutExpired:
            server.kill()
        MARKER.unlink(missing_ok=True)
        log.close()


def _run(script, env):
    done = subprocess.run([sys.executable, str(CHECKS / script)], cwd=ROOT, env=env, capture_output=True, text=True,
                          encoding='utf-8', timeout=900)
    report = done.stdout + done.stderr
    assert done.returncode == 0, f'{script} failed:\n{report}'
    return report


def test_site_structure(isolated_server):
    """Read-only first, before e2e_flows changes the demo account and settings."""
    assert 'FAIL' not in _run('site_checks.py', isolated_server)


def test_two_role_followup(isolated_server):
    report = _run('two_role_followup.py', isolated_server)
    assert 'PASS 1440px' in report and 'PASS 390px' in report


def test_shopping_and_admin_flows(isolated_server):
    assert 'FAIL' not in _run('e2e_flows.py', isolated_server)
