"""Verify the two public MP3 fixtures locally, or also sample the Kit host with --live."""
import argparse
from pathlib import Path
from urllib.request import Request, urlopen
from xml.etree import ElementTree

folder = Path(__file__).resolve().parents[1] / 'public/collections/media'
base = 'https://kit.chcbz.net/collections/media/'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--live', action='store_true', help='contact only kit.chcbz.net')
args = parser.parse_args()


def require(condition, label):
    if not condition:
        raise SystemExit('Unexpected ' + label)


raw = (folder / 'kit-tone-untagged.mp3').read_bytes()
tagged = (folder / 'kit-tone-tagged.mp3').read_bytes()
feed = (folder / 'kit-tone-size-lab.rss').read_bytes()
first, control = ElementTree.fromstring(feed).findall('channel/item')
entry = first.find('enclosure')
url = base + 'kit-tone-tagged.mp3'
require(entry.attrib == dict(url=url, length=str(len(raw)), type='audio/mpeg'), 'RSS fields')
require(control.find('enclosure') is None, 'control')
require(len(raw) == 12384 and tagged[32:] == raw, 'MPEG frame bytes')
require(tagged[:32] == b'ID3\x03\x00\x00\x00\x00\x00\x16TIT2\x00\x00\x00\x0b\x00\x00\x00Kit sample\x00', 'ID3v2.3 title')
print('RSS 12384; tagged file 12416; identical MPEG frames after the 32-byte tag.')


def check(name, method, status, expected, partial=False):
    target = base + name
    headers = {'Accept-Encoding': 'identity'}
    if partial:
        headers['Range'] = 'bytes=0-1'
    with urlopen(Request(target, method=method, headers=headers), timeout=12) as response:
        require(response.url == target and response.status == status, name + ' response')
        if name.endswith('.mp3'):
            require(response.headers.get_content_type() == 'audio/mpeg', 'MIME type')
            require(response.headers.get('Content-Length') == str(len(expected)), 'length')
        if partial:
            require(response.headers.get('Content-Range') == 'bytes 0-1/12416', 'range')
        require(response.read(len(expected)+1) == (b'' if method == 'HEAD' else expected), 'body')
        print(method, name, response.status, response.headers.get('Content-Range', ''))


if args.live:
    check('kit-tone-size-lab.rss', 'GET', 200, feed)
    check('kit-tone-untagged.mp3', 'GET', 200, raw)
    check('kit-tone-tagged.mp3', 'HEAD', 200, tagged)
    check('kit-tone-tagged.mp3', 'GET', 200, tagged)
    check('kit-tone-tagged.mp3', 'GET', 206, tagged[:2], True)
