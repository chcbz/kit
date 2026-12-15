"""Verify that a clean sitemap build reproduces the staged release, without fetching anything."""
import os
from pathlib import Path
from runpy import run_path
import subprocess
import sys
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
GUARD = run_path(str(ROOT / 'ops/check-sitemap-release.py'))


def images(path):
    return {(row.findtext('{*}loc'), image.text)
            for row in ET.parse(path).getroot()
            for image in row.findall('{*}image/{*}loc')}


def main():
    public = ROOT / 'public'
    actual = public / 'sitemap.xml'
    staged = GUARD['read_sitemap'](actual)
    with TemporaryDirectory() as tmp:
        out = Path(tmp)
        # --sitemap-only reads the existing manifest and guide/image inventory.
        # The destination root has no sitemap, so no dates can be inherited.
        for entry in public.iterdir():
            if entry.is_dir():
                (out / entry.name).symlink_to(entry, target_is_directory=True)
        command = [sys.executable, ROOT / 'portal/build.py', '--sitemap-only']
        env = dict(os.environ, KIT_PORTAL_OUT=str(out))
        subprocess.run(command, env=env, check=True)
        fresh = out / 'sitemap.xml'
        rebuilt = GUARD['read_sitemap'](fresh)
        problems = GUARD['compare'](staged, rebuilt) + GUARD['compare'](rebuilt, staged)
        if images(fresh) != images(actual):
            problems.append('Instructional image URLs differ between clean and staged sitemaps.')
        first = fresh.read_bytes()
        subprocess.run(command, env=env, check=True)
        if first != fresh.read_bytes():
            problems.append('A second sitemap build changed the bytes without any input change.')
        if problems:
            raise SystemExit('Sitemap rebuild failed:\n' + '\n'.join(problems))
    print(f'Clean sitemap rebuild: {len(staged)} URLs, dates and image references agree; repeat build identical.')


if __name__ == '__main__':
    main()
