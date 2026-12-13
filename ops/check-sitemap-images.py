"""Check Kit's image extension against the actual article images, not OG metadata."""
from html.parser import HTMLParser
from pathlib import Path
from struct import unpack
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree as ET
import sys

origin = 'https://kit.chcbz.net/'
ns = {'s': 'http://www.sitemaps.org/schemas/sitemap/0.9',
      'i': 'http://www.google.com/schemas/sitemap-image/1.1'}


class Images(HTMLParser):
    def __init__(self):
        super().__init__()
        self.items = {}

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'img' and a.get('src') and a.get('alt', '').strip() and 'hidden' not in a:
            self.items[a['src']] = (int(a['width']), int(a['height']))


def check(root):
    tree = ET.parse(root / 'sitemap.xml')
    pages = count = 0
    for node in tree.findall('s:url', ns):
        images = node.findall('i:image', ns)
        if not images:
            continue
        page = node.findtext('s:loc', namespaces=ns)
        if not page.startswith(origin):
            raise ValueError(page)
        file = root / urlsplit(page).path.lstrip('/')
        parser = Images()
        parser.feed((file / 'index.html' if page.endswith('/') else file).read_text(encoding='utf-8'))
        sizes = {urljoin(page, src): size for src, size in parser.items.items()}
        seen = set()
        for image in images:
            urls = image.findall('i:loc', ns)
            url = urls[0].text if len(urls) == 1 else None
            if not url or url in seen or not url.startswith(origin) or url not in sizes:
                raise ValueError(f'{page}: invalid, duplicate or missing illustrated image {url}')
            seen.add(url)
            png = (root / urlsplit(url).path.lstrip('/')).read_bytes()
            if png[:8] != b'\x89PNG\r\n\x1a\n' or unpack('>II', png[16:24]) != sizes[url]:
                raise ValueError(f'{url}: invalid PNG or mismatched dimensions')
        count += len(seen)
        pages += 1
    if count < 5 or pages < 3:
        raise ValueError('Missing instructional images or landing pages')
    print(f'{count} image entries across {pages} HTML pages; distinct per page, alt text and PNG dimensions checked.')


if __name__ == '__main__':
    check(Path(sys.argv[1] if len(sys.argv) > 1 else 'public'))
