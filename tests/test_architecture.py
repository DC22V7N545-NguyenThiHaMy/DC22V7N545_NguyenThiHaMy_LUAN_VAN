"""The layering in .claude/rules/architecture.md: routes call services/repositories/ai, never the other way round."""
import re
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / 'app'
ROUTE_IMPORT = re.compile(r'^\s*(from|import)\s+app\.routes\b', re.MULTILINE)


def test_lower_layers_never_import_routes():
    offenders = [f'{path.relative_to(APP.parent)}:{text[:match.start()].count(chr(10)) + 1}'
                 for layer in ('services', 'repositories', 'ai', 'models', 'schemas')
                 for path in sorted((APP / layer).rglob('*.py'))
                 for text in [path.read_text(encoding='utf-8')]
                 for match in ROUTE_IMPORT.finditer(text)]
    assert offenders == [], 'Lớp dưới import ngược lên routes: ' + ', '.join(offenders)
