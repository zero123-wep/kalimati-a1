#!/usr/bin/env bash
# بناء index.html من المصادر — ناتج مطابق بايت-بايت للنسخة الحية 5.105.
# الاستخدام: ./build.sh [ملف-الخرج]   (من جذر المستودع)
set -euo pipefail
cd "$(dirname "$0")"

OUT="${1:-index.html}"
python3 - "$OUT" <<'PY'
import json, pathlib, sys

root = pathlib.Path('.')
out = pathlib.Path(sys.argv[1])

def compact(p):
    return json.dumps(json.loads(pathlib.Path(p).read_text(encoding='utf-8')),
                      ensure_ascii=False, separators=(',', ':'))

head = (root / 'head.html').read_text(encoding='utf-8')
app  = (root / 'app.js').read_text(encoding='utf-8')
cloud = (root / 'cloud.js').read_text(encoding='utf-8')
app = app + '\n' + cloud

js  = 'const WORDS=' + compact(root / 'words.json') + ';'
js += 'const REF=' + compact(root / 'ref.json') + ';'
js += 'const UNITS=' + compact(root / 'units.json') + ';'
js += 'const UCONTENT=' + compact(root / 'ucontent.json') + ';'

html = head + '\n<script>\n' + js + '\n</script>\n<script>\n' + app + '\n</script>\n</body>\n</html>\n'
out.write_text(html, encoding='utf-8')
print('built', out, len(html), 'chars')
PY
