"""Check Kit's curated llms.txt subset against the published HTML inventory."""
from pathlib import Path
import re
import sys
from xml.etree import ElementTree

def links(text, canonical):
    lines = text.splitlines()
    if not text.startswith('# Kit\n\n> ') or len(lines)<4:
        raise ValueError('Expected Kit heading and short summary')
    seen = set()
    section = None
    count = 0
    for number, line in enumerate(lines[1:], 2):
        if not line:
            continue
        if line.startswith('## ') and line[3:].strip():
            if section and (not count or section == 'Optional'):
                raise ValueError(f'Empty section or content after Optional at line {number}')
            section, count = line[3:], 0
            continue
        if not section and not line.startswith(('#','-')) and '://' not in line:
            continue
        match = re.fullmatch(r'- \[[^\]]+\]\((https://kit[.]chcbz[.]net/[^\s?#)]*)\): \S.*',line)
        if not section or not match or match[1] not in canonical or match[1] in seen:
            raise ValueError(f'Malformed, duplicate or noncanonical entry at line {number}')
        seen.add(match[1])
        count += 1
    if section != 'Optional' or not count:
        raise ValueError('Missing final Optional directory links')
    return seen

if __name__ == '__main__':
    root = Path(sys.argv[1] if len(sys.argv)>1 else 'public')
    sitemap = ElementTree.parse(root/'sitemap.xml')
    urls = links((root/'llms.txt').read_text(encoding='utf8'),
                 {element.text for element in sitemap.iterfind('./{*}url/{*}loc')})
    print(f'llms.txt: {len(urls)} distinct canonical destinations')
