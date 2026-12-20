"""Build an offline player QA kit. Only include the explicitly named files."""
import hashlib
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]


def build(target):
    docs = ROOT / 'docs/sd-pixel-aspect'
    media = ROOT / 'public/collections/media'
    paths = [docs / 'index.html', docs / 'README.md', ROOT / 'LICENSE',
             ROOT / 'ops/check-sd-pixel-aspect.py', ROOT / 'ops/generate-sd-pixel-aspect.sh']
    paths += [media / f'sd-{ratio}.mp4' for ratio in ('1-1', '16-15', '64-45', 'unspecified')]
    files = {path.name: path.read_bytes() for path in paths}
    files['SHA256SUMS'] = ''.join(f'{hashlib.sha256(data).hexdigest()}  {name}\n'
                                  for name, data in files.items()).encode()
    with ZipFile(target, 'x') as out:
        for name, data in files.items():
            item = ZipInfo(name)
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            out.writestr(item, data, compress_type=ZIP_DEFLATED)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('Usage: python3 ops/build-sd-pixel-aspect.py OUTPUT.zip')
    build(sys.argv[1])
