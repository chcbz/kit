"""Print the static Field Notes supplement for RSS destinations absent from the article."""
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree
from html import escape
from html.parser import HTMLParser
import re

root = Path(__file__).resolve().parents[1] / 'public'
site = 'https://kit.chcbz.net'
start, end = '<!-- More RSS examples -->', '<!-- End RSS examples -->'

class Article(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            url = urlsplit(urljoin(site + '/invitations/', dict(attrs).get('href', '')))
            if url.hostname == 'kit.chcbz.net':
                self.paths.add(url.path)

def supplement():
    index = (root / 'invitations/index.html').read_text()
    article = Article()
    article.feed(re.sub(start + '.*?' + end, '', index, flags=re.S))
    sections = {name: (root / 'collections' / name / 'index.html').read_text()
                for name in ('media', 'print', 'commerce')}
    titles = {'media': 'Media', 'print': 'Print and design', 'commerce': 'Commerce and data'}
    groups = {name: {} for name in [*sections, 'other']}
    for item in ElementTree.parse(root / 'invitations/field-notes.rss').findall('./channel/item'):
        href = item.findtext('link')
        if not href.startswith(site + '/'):
            continue
        path = urlsplit(href).path
        if path in article.paths:
            continue
        group = next((k for k, html in sections.items() if path in html), 'other')
        groups[group][href[len(site):].replace('?via=kit-field-notes', '')] = item.findtext('title')
    lines = [start, '<section id="field-note-archive">', '<h2>More worked examples by topic</h2>']
    for group, entries in groups.items():
        if not entries:
            continue
        title = titles.get(group, 'Other examples')
        lines.append(f'<details><summary>{title} ({len(entries)})</summary><ul>')
        for link, label in sorted(entries.items(), key=lambda pair: pair[1].casefold()):
            lines.append(f'<li><a href="{escape(link)}">{escape(label)}</a></li>')
        lines.append('</ul></details>')
    return '\n'.join(lines + ['</section>', end])

if __name__ == '__main__':
    print(supplement())
