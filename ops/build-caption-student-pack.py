"""Build the student-only offline SRT exercise from an explicit file list."""
from html import unescape
from pathlib import Path
import os
import re
from zipfile import ZipFile, ZipInfo

root = Path(os.environ.get('KIT_PORTAL_OUT', Path(__file__).resolve().parents[1] / 'public'))
base = root / 'caption-preflight'
page = (base / 'srt-delivery-student.html').read_text(encoding='utf-8')
page, removed = re.subn(r'<p class="screen" id="student-download">.*?</p>', '', page)
if removed != 1 or any(s in page.lower() for s in ('instructor key', 'srt-delivery-classroom', '<script', '<iframe')):
    raise ValueError('Unexpected worksheet content')
files = {'START-HERE.html': page.encode()}
for name in ('checklist-sample.srt', 'checklist-revised.srt'):
    files[name] = (base / name).read_bytes()
clips = [unescape(t).strip() for t in re.findall(r'<pre>(.*?)</pre>', page, re.S)]
if clips != [data.decode('utf-8-sig').replace('\r\n', '\n').strip() for data in list(files.values())[1:]]:
    raise ValueError('Printed and downloadable cues differ')
files['my-findings.txt'] = b"""SRT caption delivery | Student response

Open START-HERE.html in your browser for the brief and both excerpts.
Write your own results here. Save a copy for your instructor.

1. Longest line in draft cue 1: ____ characters
   Revised line lengths: ____ and ____
   What changed?

2. Cue 2 reading speed (characters / seconds):
   Draft: ____ / ____ = ____ CPS
   Revision: ____ / ____ = ____ CPS
   Which meets the brief?

3. Gap (second start minus first end):
   Draft: ____ ms
   Revision: ____ ms
   Which meets the brief?

4. Handoff:
   File checks passed or failed:
   Release decision and remaining checks:
"""
out = base / 'srt-student-exercise.zip'
tmp = out.with_suffix('.tmp-kit')
with ZipFile(tmp, 'w') as archive:
    for name, data in files.items():
        item = ZipInfo(name, date_time=(2026, 12, 13, 0, 0, 0))
        item.create_system = 3
        item.external_attr = 0o100644 << 16
        archive.writestr(item, data)
tmp.replace(out)
