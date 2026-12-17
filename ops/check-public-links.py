#!/usr/bin/env python3
"""Check same-origin HTML and Field Notes links, including virtual examples."""
import base64
import hashlib
import html
import json
import re
import sys
import subprocess
from collections import Counter, deque
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree

HOST = 'https://kit.chcbz.net'
TOPIC_FEED_ENTRIES = {
    'epub-field-notes': ('collections/print/epub-container-and-isbn-handoff.html', 'collections/print/epub-primary-reading-order.html', 'tools/epub-smil-audio-clip-continuity-review/index.html'),
    'print-field-notes': ('collections/print/font-and-spot-plate-handoff.html',),
    'migration-field-notes': ('redirect-desk/index.html', 'redirect-desk/check.html',
                              'collections/commerce/soft-404-after-migration.html'),
    'caption-field-notes': ('caption-preflight/index.html', 'caption-preflight/checklist-sample.html'),
    'bookkeeping-field-notes': ('receipt-gap-review/index.html', 'receipt-gap-review/month-end-receipt-exercise.html'),
    'python-field-notes': ('collections/commerce/csv-duplicate-header-case.html',
                           'collections/commerce/spreadsheet-export-readback.html'),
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
    'receipt-gap-review/month-end-receipt-worksheet.html',
)
RECEIPT_EXERCISE = 'receipt-gap-review/month-end-receipt-exercise.html'
RECEIPT_WORKSHEET = 'receipt-gap-review/month-end-receipt-worksheet.html'
RECEIPT_STUDENT_FILES = {
    'receipt-exercise-worksheet-letter.pdf', 'receipt-exercise-worksheet-a4.pdf',
    'example-bank-payments.csv', 'example-receipt-index.csv', 'reply-review-worksheet.csv',
}


class Page(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.ids = set()
        self.element_ids = set()
        self.duplicate_ids = []
        self.links = []
        self.tool = None
        self.analytics = False
        self.measured = False
        self.fields = []
        self.runner = False
        self.csv_header_runner = False
        self.concat_runner = False
        self.pdfimages_runner = False
        self.ttml_runner = False
        # HTML permits omitted head tags when the metadata precedes the body.
        self.in_head = True
        self.title_parts = None
        self.titles = []
        self.descriptions = []
        self.canonicals = []
        self.preview = {}
        self.rss_alternates = []
        self.script_hash_policies = []
        self.inline_scripts = []
        self.inline_script = None
        self.noindex = False
        self.active_content = False
        self.example_stack = []
        self.example_errors = []
        self.feed(source)
        self.example_errors.extend((line, 'unclosed <' + tag + '>') for tag, line in self.example_stack)

    def handle_starttag(self, tag, attrs):
        if tag in ('section', 'pre', 'code'):
            self.example_stack.append((tag, self.getpos()[0]))
        attrs = dict(attrs)
        self.active_content |= tag in {'script', 'iframe', 'object', 'embed', 'img', 'form'}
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
            prop = (attrs.get('property') or '').lower()
            key = 'twitter:card' if name == 'twitter:card' else prop
            if key in ('og:type', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt', 'twitter:card'):
                self.preview.setdefault(key, []).append(content.strip())
            if (attrs.get('http-equiv') or '').lower() == 'content-security-policy':
                directives = {}
                for part in content.split(';'):
                    words = part.lower().split()
                    if words:
                        directives.setdefault(words[0], part.split()[1:])
                rules = next((directives[key] for key in ('script-src-elem', 'script-src', 'default-src')
                              if key in directives), [])
                hashes = {token[1:-1] for token in rules
                          if re.fullmatch(r"'sha(?:256|384|512)-[A-Za-z0-9+/=]+'", token)}
                if hashes:
                    self.script_hash_policies.append((*self.getpos(), hashes))
            if name == 'description':
                self.descriptions.append(' '.join(content.split()))
            if name in {'robots', 'googlebot', 'bingbot'}:
                self.noindex |= bool({'noindex', 'none'} & set(content.replace(',', ' ').lower().split()))
        if attrs.get('id'):
            # Legacy anchor names can share a fragment with an element ID.
            if attrs['id'] in self.element_ids:
                self.duplicate_ids.append((self.getpos()[0], attrs['id']))
            self.element_ids.add(attrs['id'])
            self.ids.add(attrs['id'])
        if tag == 'a':
            if attrs.get('name'):
                self.ids.add(attrs['name'])
            if attrs.get('href'):
                self.links.append((self.getpos()[0], attrs['href']))
        if tag == 'main':
            self.tool = attrs.get('data-kit-id')
            self.measured = 'data-ga4' in attrs
        if 'data-field' in attrs:
            self.fields.append(attrs)
        if tag == 'script':
            script = urlsplit(attrs.get('src', '') or '')
            kind = (attrs.get('type') or '').strip().lower()
            if 'src' not in attrs and kind in {'', 'module', 'text/javascript', 'application/javascript',
                                               'importmap', 'speculationrules'}:
                self.inline_script = [self.getpos(), []]
            if not script.netloc and not script.scheme:
                self.analytics |= script.path == '/portal-assets/tool-analytics-v1.js'
                self.runner |= script.path == '/portal-assets/tool-runner.js'
                self.csv_header_runner |= bool(re.fullmatch(r'/portal-assets/csv-header-runner-[a-f0-9]{12}\.js', script.path))
                self.concat_runner |= bool(re.fullmatch(r'/portal-assets/concat-runner-[a-f0-9]{12}\.js', script.path))
                self.pdfimages_runner |= bool(re.fullmatch(r'/portal-assets/pdfimages-runner-[a-f0-9]{12}\.js', script.path))
                self.ttml_runner |= bool(re.fullmatch(r'/portal-assets/ttml-runner-[a-f0-9]{12}\.js', script.path))

    def handle_data(self, data):
        if self.title_parts is not None:
            self.title_parts.append(data)
        if self.inline_script is not None:
            self.inline_script[1].append(data)

    def handle_endtag(self, tag):
        if tag in ('section', 'pre', 'code'):
            if self.example_stack and self.example_stack[-1][0] == tag:
                self.example_stack.pop()
            else:
                self.example_errors.append((self.getpos()[0], 'unexpected </' + tag + '>'))
        if tag == 'script' and self.inline_script is not None:
            position, parts = self.inline_script
            self.inline_scripts.append((position, ''.join(parts)))
            self.inline_script = None
        if tag == 'title' and self.title_parts is not None:
            self.titles.append(' '.join(''.join(self.title_parts).split()))
            self.title_parts = None
        if tag == 'head':
            self.in_head = False

    def preview_failures(self, root, url):
        for key in ('og:type', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt', 'twitter:card'):
            values = self.preview.get(key, [])
            if len(values) != 1 or not values[0]:
                yield 'expected one nonempty ' + key
            elif key == 'og:url' and values[0] != url:
                yield 'og:url differs from sitemap URL'
            elif key == 'og:image':
                image = urlsplit(values[0])
                file = (root / unquote(image.path).lstrip('/')).resolve()
                if (not values[0].startswith(HOST + '/') or image.query or image.fragment
                        or root not in file.parents or not file.is_file() or not file.stat().st_size):
                    yield 'missing or invalid same-origin share image'

    def inline_hash_failures(self):
        """Check executable inline blocks covered by this site's hash-based meta policies."""
        for policy_line, policy_column, hashes in self.script_hash_policies:
            for (line, column), source in self.inline_scripts:
                if (line, column) <= (policy_line, policy_column) or not source.strip():
                    continue
                for algorithm in {entry.split('-', 1)[0] for entry in hashes}:
                    digest = hashlib.new(algorithm, source.encode('utf-8')).digest()
                    if algorithm + '-' + base64.b64encode(digest).decode('ascii') in hashes:
                        break
                else:
                    yield line, 'inline script does not match the CSP hash'

    def has_fragment(self, fragment):
        if fragment in self.ids or fragment.startswith(':~:'):
            return True
        runner = self.runner or (self.csv_header_runner and self.tool == 'csv-import-header-collision-review') or (self.concat_runner and self.tool == 'concat-list-builder') or (self.pdfimages_runner and self.tool == 'pdfimages-effective-ppi-review') or (self.ttml_runner and self.tool == 'ttml-media-frame-multiplier-readback')
        if not (runner and self.tool and self.fields):
            return False
        if fragment == 'example':
            return True
        if fragment == 'worked-example':
            return all('data-guide-value' in field for field in self.fields)
        return ALTERNATE.get(fragment) == self.tool and all('data-alternate-guide-value' in field for field in self.fields)


def tool_breadcrumb_failures(source, name, url):
    """Check both outputs of the generated tool template against its manifest."""
    navs = re.findall(r'<nav class="breadcrumbs" aria-label="Breadcrumb">(.*?)</nav>', source, re.S)
    visible = [html.unescape(label) for nav in navs
               for label in re.findall(r'<li aria-current="page">([^<]*)</li>', nav)]
    if len(navs) != 1 or visible != [name]:
        yield 'visible tool breadcrumb differs from manifest'
    trails = []
    for raw in re.findall(r'<script type="application/ld\+json">(.*?)</script>', source, re.S):
        try:
            data = json.loads(raw)
        except ValueError:
            yield 'invalid tool JSON-LD'
            continue
        if isinstance(data, dict) and data.get('@type') == 'BreadcrumbList':
            items = data.get('itemListElement')
            last = items[-1] if isinstance(items, list) and items else None
            if not isinstance(last, dict):
                yield 'invalid tool breadcrumb list'
                continue
            trails.append((last.get('name'), last.get('item')))
    if trails != [(name, url)]:
        yield 'structured tool breadcrumb differs from manifest'


def main(root, check_entries=False):
    pages = {path.relative_to(root).as_posix(): Page(path.read_text(encoding='utf-8'))
             for path in sorted(root.rglob('*.html'))}
    checked = 0
    failures = {(rel, line, '', reason) for rel, page in pages.items()
                for line, reason in [*page.inline_hash_failures(), *page.example_errors]}
    failures.update((rel, line, value, 'duplicate HTML id')
                    for rel, page in pages.items() for line, value in page.duplicate_ids)
    print(f'Hash-based inline script policies: {sum(len(p.script_hash_policies) for p in pages.values())} checked')
    manifest = root / 'portal-assets/tools-manifest.json'
    for item in json.loads(manifest.read_text(encoding='utf-8')):
        key = item['slug'] + '/index.html'
        if key not in pages:
            failures.add((key, 0, '', 'missing generated tool page'))
            continue
        url = HOST + '/' + item['slug'] + '/'
        reasons = tool_breadcrumb_failures((root / key).read_text(encoding='utf-8'), item['name'], url)
        failures.update((key, 0, url, reason) for reason in reasons)
    # Include landing pages referenced by the topical feeds as well as permanent entry points.
    topics_by_page = {}
    for topic, entries in TOPIC_FEED_ENTRIES.items():
        feed = 'invitations/' + topic + '.rss'
        if not (root / feed).is_file():
            failures.add((feed, 0, '', 'missing expected topical RSS file'))
        for entry in entries:
            topics_by_page.setdefault(entry, set()).add(HOST + '/' + feed)
    for rel in NON_SEARCH_PAGE:
        if rel not in pages or not pages[rel].noindex:
            failures.add((rel, 0, '', 'expected a non-search utility page with meta noindex'))
    instructor = pages.get(RECEIPT_EXERCISE)
    worksheet = pages.get(RECEIPT_WORKSHEET)
    worksheet_url = HOST + '/' + RECEIPT_WORKSHEET
    if not instructor or not any(urljoin(HOST + '/' + RECEIPT_EXERCISE, href) == worksheet_url
                                 for _, href in instructor.links):
        failures.add((RECEIPT_EXERCISE, 0, worksheet_url, 'missing the public learner worksheet link'))
    if worksheet and (worksheet.active_content or 'answer-key' in worksheet.ids
                      or Counter(href for _, href in worksheet.links) != Counter(RECEIPT_STUDENT_FILES)):
        failures.add((RECEIPT_WORKSHEET, 0, '', 'learner worksheet must expose only its five files, no answers or active content'))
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
                        if path.stem in TOPIC_FEED_ENTRIES:
                            entry = urlsplit(href).path.lstrip('/')
                            if entry.endswith('/'):
                                entry += 'index.html'
                            topics_by_page.setdefault(entry, set()).add(HOST + '/' + feed_name)
                sources.append((feed_name, item_links))
                print(f'{feed_name}: {len(seen)} distinct GUIDs, {len(item_links)} same-origin item links')
        except ElementTree.ParseError as error:
            failures.add((feed_name, error.position[0], str(error), 'invalid RSS XML'))
    for entry, urls in topics_by_page.items():
        page = pages.get(entry)
        actual = [urljoin(HOST + '/' + entry, href) for href, title in page.rss_alternates if title] if page else []
        expected = set(urls)
        general = HOST + '/invitations/field-notes.rss'
        if general in actual:
            expected.add(general)
        if not page or len(page.rss_alternates) != len(expected) or Counter(actual) != Counter(sorted(expected)):
            failures.add((entry, 0, ', '.join(sorted(urls)), 'incorrect titled topical RSS alternates in head'))
        for url in urls:
            if not page or not any(urljoin(HOST + '/' + entry, href) == url for _, href in page.links):
                failures.add((entry, 0, url, 'missing topical RSS subscription link'))
    print(f'Topical RSS: {len(topics_by_page)} landing and entry pages checked')
    entry_ids, entry_sources = {}, {}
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
                if (check_entries and key in pages and target.path.startswith('/tools/')
                        and target.path.endswith('/') and not href.startswith('#') and (pages[key].analytics or pages[key].measured)):
                    if not pages[key].analytics:
                        failures.add((key, 0, '', 'missing analytics script on measured tool'))
                    url = target.geturl()
                    entry_ids[url] = pages[key].tool
                    entry_sources.setdefault(url, (rel, line))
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
                for reason in page.preview_failures(root, loc.text):
                    failures.add((key, 0, loc.text or '', reason))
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
    if check_entries:
        if not entry_ids:
            sys.exit('No measured tool entries found')
        checker = Path(__file__).with_name('check-tool-entry-views.cjs')
        missing = json.loads(subprocess.check_output(['node', str(checker)], input=json.dumps(entry_ids).encode()))
        for url in missing:
            failures.add((*entry_sources[url], url, 'expected one canonical view from a measured tool link'))
        print(f'HTML and RSS tool entries: {len(entry_ids)} distinct URLs including exclusions, {len(missing)} missing views')
    for rel, line, href, reason in sorted(failures):
        print(f'{rel}:{line}: {reason}: {href}')
    print(f'{len(pages)} pages, {checked} same-origin links, {len(failures)} unresolved')
    return bool(failures)


if __name__ == '__main__':
    check_entries = sys.argv[1:] == ['--check-tool-entries']
    root = Path(sys.argv[1] if len(sys.argv) > 1 and not check_entries else Path(__file__).resolve().parent.parent / 'public').resolve()
    if not (root / 'index.html').is_file():
        sys.exit(f'No index.html in {root}')
    sys.exit(main(root, check_entries))
