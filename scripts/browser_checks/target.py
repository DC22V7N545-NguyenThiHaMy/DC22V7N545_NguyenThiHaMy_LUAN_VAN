"""Where the browser checks point. They refuse anything but a running isolated_server.py, so a check that writes data
can never reach the shared database behind ports 8010/8011."""
import json
import os
import sys
import tempfile
from pathlib import Path

MARKER = Path(tempfile.gettempdir()) / 'nera-browser-checks' / 'server.json'


def isolated_base():
    try:
        server = json.loads(MARKER.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        sys.exit('Chưa chạy server cô lập: .venv\Scripts\python.exe scripts/browser_checks/isolated_server.py')
    port = int(os.environ.get('E2E_PORT', server['port']))
    if port != server['port']:
        sys.exit(f'Cổng {port} không phải server cô lập (cổng {server["port"]}).')
    return f'http://127.0.0.1:{port}'


OUT = Path(tempfile.gettempdir()) / 'nera-browser-checks' / 'out'
OUT.mkdir(parents=True, exist_ok=True)
