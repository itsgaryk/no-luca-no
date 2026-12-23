#!/usr/bin/env python3
"""Puts a version, made from each file's contents, in the addresses that index.html gives them.

Browsers keep files for a while. Without versions, a visitor soon after an update can get some old scripts
with some new ones, and the game cannot start. Run this after changing a script, style.css or a pack.

    tools/stamp.py            write index.html
    tools/stamp.py --check    only say whether it is up to date
"""

import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / 'index.html'


def versioned(path):
    return f'{path}?v={hashlib.sha256((ROOT / path).read_bytes()).hexdigest()[:10]}'


def stamp(page):
    scripts = sorted(path.relative_to(ROOT).as_posix() for path in (ROOT / 'js').glob('*.js'))
    imports = json.dumps({'imports': {f'./{path}': f'./{versioned(path)}' for path in scripts}}, indent=4)
    imports = imports.replace('\n', '\n    ')
    page = re.sub(r'(<script type="importmap">).*?(</script>)', lambda m: m[1] + imports + m[2], page, flags=re.S)
    return re.sub(r'(["\'])(style\.css|\w+\.pack|js/main\.js)(\?v=\w+)?(?=\1)', lambda m: m[1] + versioned(m[2]), page)


page = PAGE.read_text()
stamped = stamp(page)
if '--check' in sys.argv:
    sys.exit(0 if page == stamped else 'index.html is out of date: run tools/stamp.py')
PAGE.write_text(stamped)
