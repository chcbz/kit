#!/usr/bin/env python3
"""Check same-origin HTML and Field Notes links, including virtual examples."""
import re
import sys
from collections import Counter, deque
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree

HOST = 'https://kit.chcbz.net'
TOPIC_FEED_ENTRIES = {
    'caption-field-notes': ('caption-preflight/index.html', 'caption-preflight/checklist-sample.html'),
    'bookkeeping-field-notes': ('receipt-gap-review/index.html', 'receipt-gap-review/month-end-receipt-exercise.html'),
}
ALTERNATE = {
    'mixed-case-example': 'supplier-case-order',
    'repeat-lines-example': 'pick-wave-totals',
    'binder-width-example': 'perfect-bind-cover-spine',
    'booklet-stock-example': 'print-run-paper-mass',
    'akeneo-resolved-example': 'catalog-category-remap',
}
NON_SEARCH_PAGE = (
    'inquire/index.html', 'inquire/thanks.html',
    'portal-assets/tool-analytics-frame-v1.html', 'receipt-gap-review/respond.html',
)


class Page(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.ids = set()
        self.links = []
        self.tool = None
        self.fields = []
        self.runner = False
        self.csv_header_runner = False
        # HTML permits omitted head tags when the metadata precedes the body.
        self.in_head = True
        self.title_parts = None
        self.titles = []
        self.descriptions = []
        self.canonicals = []
        self.rss_alternates = []
        self.noindex = False
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if self.in_head and tag not in {'html', 'head', 'base', 'title', 'meta', 'link', 'style', 'script', 'noscript', 'template'}:
            self.in_head = False
        if self.in_head and tag == 'title':
            self.title_parts = []
        if self.in_head and tag == 'link' and 'canonical' in (attrs.get('rel') or '').lower().split():
            self.canonicals.append(attrs.get('href'))
        if (self.in_head and tag == 'link' and (attrs.get('type') or '').lower() == 'application/rss+xml'
                and 'alternate' in (attrs.get('rel') or '').lower().split()):
            self.rss_alternates.append((attrs.get('href'), (attrs.get('title') or '').strip()))
        if self.in_head and tag == 'meta':
            name, content = (attrs.get('name') or '').lower(), attrs.get('content') or ''
            if name == 'description':
                self.descriptions.append(' '.join(content.split()))
            if name in {'robots', 'googlebot', 'bingbot'}:
                self.noindex |= bool({'noindex', 'none'} & set(content.replace(',', ' ').lower().split()))
        if attrs.get('id'):
            self.ids.add(attrs['id'])
        if tag == 'a':
            if attrs.get('name'):
                self.ids.add(attrs['name'])
            if attrs.get('href'):
                self.links.append((self.getpos()[0], attrs['href']))
        if tag == 'main':
            self.tool = attrs.get('data-kit-id')
        if 'data-field' in attrs:
            self.fields.append(attrs)
        if tag == 'script':
            script = urlsplit(attrs.get('src', '') or '')
            if not script.netloc and not script.scheme:
                self.runner |= script.path == '/portal-assets/tool-runner.js'
                self.csv_header_runner |= bool(re.fullmatch(r'/portal-assets/csv-header-runner-[a-f0-9]{12}\.js', script.path))

    def handle_data(self, data):
        if self.title_parts is not None:
            self.title_parts.append(data)

    def handle_endtag(self, tag):
        if tag == 'title' and self.title_parts is not None:
            self.titles.append(' '.join(''.join(self.title_parts).split()))
            self.title_parts = None
        if tag == 'head':
            self.in_head = False

    def has_fragment(self, fragment):
        if fragment in self.ids or fragment.startswith(':~:'):
            return True
        runner = self.runner or (self.csv_header_runner and self.tool == 'csv-import-header-collision-review')
        if not (runner and self.tool and self.fields):
            return False
        if fragment == 'example':
            return True
        if fragment == 'worked-example':
            return all('data-guide-value' in field for field in self.fields)
        return ALTERNATE.get(fragment) == self.tool and all('data-alternate-guide-value' in field for field in self.fields)


def main(root):
    pages = {path.relative_to(root).as_posix(): Page(path.read_text(encoding='utf-8'))
             for path in sorted(root.rglob('*.html'))}
    checked = 0
    failures = set()
    for topic, entries in TOPIC_FEED_ENTRIES.items():
        feed = 'invitations/' + topic + '.rss'
        absolute = HOST + '/' + feed
        for entry in entries:
            page = pages.get(entry)
            if not page or len(page.rss_alternates) != 1 or page.rss_alternates[0][0] != absolute or not page.rss_alternates[0][1]:
                failures.add((entry, 0, absolute, 'expected one titled topical RSS alternate in the head'))
            if not page or not any(urljoin(HOST + '/' + entry, href) == absolute for _, href in page.links):
                failures.add((entry, 0, absolute, 'missing topical RSS subscription link'))
            if not (root / feed).is_file():
                failures.add((entry, 0, absolute, 'missing expected topical RSS file'))
    for rel in NON_SEARCH_PAGE:
        if rel not in pages or not pages[rel].noindex:
            failures.add((rel, 0, '', 'expected a non-search utility page with meta noindex'))
    graph = {page: set() for page in pages}
    sources = [(rel, page.links) for rel, page in pages.items()]
    feeds = sorted((root / 'invitations').glob('*.rss'))
    for path in feeds:
        feed_name = path.relative_to(root).as_posix()
        try:
            feed = ElementTree.parse(root / feed_name)
            channel = feed.getroot().find('channel')
            if channel is None:
                failures.add((feed_name, 0, '', 'missing RSS channel'))
            else:
                item_links, seen = [], set()
                items = channel.findall('item')
                if not items:
                    failures.add((feed_name, 0, '', 'RSS channel contains no items'))
                for number, item in enumerate(items, 1):
                    guid = (item.findtext('guid') or '').strip()
                    href = (item.findtext('link') or '').strip()
                    if not guid or guid in seen:
                        failures.add((feed_name, number, guid, 'missing or repeated RSS item GUID'))
                    seen.add(guid)
                    if not href or urlsplit(href).scheme != 'https' or urlsplit(href).netloc != urlsplit(HOST).netloc:
                        failures.add((feed_name, number, href, 'RSS item link must be a same-origin HTTPS URL'))
                    else:
                        item_links.append((number, href))
                sources.append((feed_name, item_links))
                print(f'{feed_name}: {len(seen)} distinct GUIDs, {len(item_links)} same-origin item links')
        except ElementTree.ParseError as error:
            failures.add((feed_name, error.position[0], str(error), 'invalid RSS XML'))
    for rel, links in sources:
        source = rel[:-len('index.html')] if Path(rel).name == 'index.html' else rel
        for line, href in links:
            target = urlsplit(urljoin(f'{HOST}/{source}', href))
            if target.scheme not in ('https', 'http') or target.netloc != urlsplit(HOST).netloc:
                continue
            checked += 1
            path = root / unquote(target.path).lstrip('/')
            if path.is_dir():
                path /= 'index.html'
            # Encoded traversal and links outside the site are not public targets.
            if not path.resolve().is_relative_to(root) or not path.is_file():
                failures.add((rel, line, href, 'missing path'))
            elif target.fragment and (destination := pages.get(path.relative_to(root).as_posix())):
                if not destination.has_fragment(unquote(target.fragment)):
                    failures.add((rel, line, href, 'missing fragment'))
            if path.resolve().is_relative_to(root):
                key = path.relative_to(root).as_posix()
                if rel in graph and key in pages and key != rel:
                    graph[rel].add(key)
    if (root / 'sitemap.xml').is_file():
        entries = ElementTree.parse(root / 'sitemap.xml').findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc')
        depth = {'index.html': 0, **({'zh/index.html': 0} if 'zh/index.html' in pages else {})}
        pending = deque(depth)
        while pending:
            start = pending.popleft()
            for target in graph[start] - depth.keys():
                depth[target] = depth[start] + 1
                pending.append(target)
        visible = Counter()
        known_urls, snippets = set(), {'title': {}, 'description': {}}
        for loc in entries:
            target = urlsplit(loc.text or '')
            if target.netloc != urlsplit(HOST).netloc:
                failures.add(('sitemap.xml', 0, loc.text or '', 'not a same-origin sitemap URL'))
                continue
            if target.scheme != 'https' or target.query or target.fragment or loc.text in known_urls:
                failures.add(('sitemap.xml', 0, loc.text or '', 'not a unique, bare HTTPS URL'))
            known_urls.add(loc.text)
            path = unquote(target.path).lstrip('/')
            key = path + 'index.html' if target.path.endswith('/') else path
            if key in pages:
                page = pages[key]
                if page.canonicals != [loc.text]:
                    failures.add((key, 0, loc.text or '', 'missing, multiple or incorrect sitemap canonical'))
                if page.noindex:
                    failures.add((key, 0, loc.text or '', 'sitemap page has meta noindex'))
                for field, values in [('title', page.titles), ('description', page.descriptions)]:
                    if len(values) != 1 or not values[0]:
                        failures.add((key, 0, loc.text or '', 'expected one nonempty '+field))
                        continue
                    normalized = values[0].casefold()
                    prior = snippets[field].setdefault(normalized, key)
                    if prior != key:
                        failures.add((key, 0, loc.text or '', 'duplicate '+field+' also used by '+prior))
            if key not in depth:
                failures.add(('sitemap.xml', 0, target.path, 'not reachable using HTML links from either homepage'))
            else:
                visible[depth[key]] += 1
        print(f'Sitemap SEO metadata: {len(known_urls)} bare URLs checked')
        print('Sitemap HTML path depth from homepages: '+', '.join(f'{n} click(s): {count}' for n, count in sorted(visible.items())))
    for rel, line, href, reason in sorted(failures):
        print(f'{rel}:{line}: {reason}: {href}')
    print(f'{len(pages)} pages, {checked} same-origin links, {len(failures)} unresolved')
    return bool(failures)


if __name__ == '__main__':
    root = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public').resolve()
    if not (root / 'index.html').is_file():
        sys.exit(f'No index.html in {root}')
    sys.exit(main(root))
