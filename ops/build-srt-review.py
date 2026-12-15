"""Build a deterministic, offline SRT review worksheet and worked example."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo
from html import escape
import os

base = Path(os.environ.get('KIT_PORTAL_OUT',Path(__file__).resolve().parents[1]/'public'))/'caption-preflight'
rows = [
    ('File', 'SRT blocks, timestamps and overlaps'),
    ('File', 'Line lengths and lines per cue'),
    ('File', 'Reading speed, durations and gaps'),
    ('File', 'Original bytes: encoding and BOM'),
    ('Media', 'Approved picture and subtitle versions match'),
    ('Media', 'Speech sync, cuts and final cue playback'),
    ('Media', 'Names, numbers and approved wording'),
    ('Media', 'Wrapping and visibility in the target player'),
]
def field(label,limit):
    return f'<label>{escape(label)}<input maxlength="{limit}" autocomplete="off" spellcheck="false"></label>'
def check(i,group,label):
    return f"""<div class="check"><label for="c{i}"><b>{group}</b> {escape(label)}</label>
<select id="c{i}"><option>Not checked</option><option>Pass</option><option>Fail</option><option>Not required</option></select></div>"""

sheet = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>English SRT delivery review | Kit</title>
<style>
*{{box-sizing:border-box}}body{{max-width:50rem;margin:auto;padding:1rem;color:#142f30;font:1rem/1.4 system-ui,sans-serif}}
h1{{margin:0;font-size:1.7em}}h2{{font-size:1.1em;margin:.8em 0 .25em}}p{{margin:.4em 0}}
label{{display:block}}input,select{{display:block;width:100%;min-width:0;color:inherit;background:white;border:1px solid #657476;border-radius:.22em;padding:.35em;font:inherit}}
input{{font-family:monospace}}.pair,.check{{display:grid;gap:.45em;align-items:center}}.check{{border-top:1px solid #a0afaf;padding:.3em 0}}b{{color:#125858}}
.screen{{padding:.55em;background:#f0f5ed}}.decision{{border:2px solid;padding:.55em;margin-top:.7em}}
@media(min-width:38rem),print{{.pair{{grid-template-columns:1fr 1fr}}.check{{grid-template-columns:1fr 10em}}}}
@page{{margin:13mm}}
@media print{{.screen{{display:none}}body{{padding:0;font:10pt/1.23 Arial,sans-serif;max-width:none;color:black}}
input,select{{appearance:none;border:0;border-bottom:1px solid #aaa;border-radius:0;padding:.15em 0;font:10pt monospace}}
.check{{padding:.21em 0}}.decision{{break-inside:avoid}}}}
</style></head><body>
<main>
<h1>English SRT delivery review</h1>
<p class="screen">One copy per delivery. Nothing is submitted or saved automatically. Use Print → Save as PDF before closing. Check the preview for clipped text. Use short local identifiers, not confidential details.</p>
<div class="pair">{field('Brief / revision',24)}{field('Reviewer / date',24)}{field('SRT revision',24)}{field('Approved video revision',24)}</div>
<h2>01 · Record the agreed limits</h2>
<div class="pair">{field('Characters per line / lines per cue',24)}{field('Characters per second / duration',24)}{field('Gap in ms or frames at specified fps',24)}{field('Encoding / BOM policy',24)}</div>
<h2>02 · Check each item against the same brief</h2>
<p>Only use “Not required” if the brief excludes the check. Record why below.</p>
{''.join(check(i,*row) for i,row in enumerate(rows))}
<h2>03 · Record the evidence</h2>
{field('Cue / finding / measured value or exclusion',48)}
{field('Owner / next action / retest',48)}
<div class="decision"><strong>Decision: HOLD unless every required check passes.</strong>
<p>A clean file report alone cannot confirm timing or wording against the video.</p>
{field('Reviewer decision and initials',48)}</div>
</main><footer><p>Kit · kit.chcbz.net/caption-preflight/ · Working record, not certification</p></footer>
</body></html>
"""
files = {'review.html':sheet.encode(), 'worked-example.txt':(base/'srt-delivery-review-example.txt').read_bytes(),
         'blank-review.txt':(base/'srt-delivery-review.txt').read_bytes()}
out = base/'srt-delivery-review.zip'
with ZipFile(out.with_suffix('.tmp-zip'),'w') as archive:
    for name,data in files.items():
        item=ZipInfo(name,(2026,12,15,0,0,0))
        item.create_system=3
        item.external_attr=0o100644<<16
        archive.writestr(item,data)
out.with_suffix('.tmp-zip').replace(out)
