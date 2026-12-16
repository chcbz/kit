"""Reject lost URLs or regressed editorial dates before replacing Kit's sitemap."""
import argparse
import sys
from datetime import date
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

NS = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
HOST = 'kit.chcbz.net'


def read_sitemap(path):
    root = ET.parse(path).getroot()
    if root.tag != NS + 'urlset':
        raise ValueError(f'{path}: expected a sitemap urlset')
    entries = {}
    for node in root.findall(NS + 'url'):
        locs, stamps = node.findall(NS + 'loc'), node.findall(NS + 'lastmod')
        if len(locs) != 1 or not locs[0].text or len(stamps) > 1:
            raise ValueError(f'{path}: expected one URL and no more than one lastmod')
        loc = locs[0].text
        url = urlsplit(loc)
        if (url.scheme != 'https' or url.netloc != HOST or not url.path.startswith('/')
                or any(c.isspace() for c in loc) or '?' in loc or '#' in loc
                or loc in entries):
            raise ValueError(f'{path}: invalid or duplicate canonical URL: {loc!r}')
        stamp = None
        if stamps:
            value = stamps[0].text or ''
            try:
                stamp = date.fromisoformat(value)
            except ValueError:
                raise ValueError(f'{path}: invalid editorial date for {loc}: {value!r}') from None
            if stamp.isoformat() != value:
                raise ValueError(f'{path}: expected YYYY-MM-DD for {loc}: {value!r}')
        entries[loc] = stamp
    if not entries:
        raise ValueError(f'{path}: empty sitemap')
    return entries


def compare(published, candidate, expected_removed=()):
    issues = []
    removed = published.keys() - candidate.keys()
    for loc in sorted(removed - set(expected_removed)):
        issues.append(f'URL removed: {loc}')
    for loc in sorted(set(expected_removed) - removed):
        issues.append(f'Expected removal not found in this comparison: {loc}')
    for loc in sorted(published.keys() & candidate.keys()):
        before, after = published[loc], candidate[loc]
        if before and (after is None or after < before):
            issues.append(f'lastmod regressed: {loc} ({before} -> {after or "missing"})')
    return issues


def check_revisions(candidate, revisions):
    """Check only explicitly reviewed content edits, never file mtimes."""
    issues = []
    for stamp, loc in revisions:
        expected = date.fromisoformat(stamp)
        if expected.isoformat() != stamp:
            raise ValueError(f'Expected YYYY-MM-DD for {loc}: {stamp!r}')
        if loc not in candidate:
            issues.append(f'Revised URL missing: {loc}')
        elif candidate[loc] != expected:
            issues.append(f"Expected lastmod {expected} for {loc}, got {candidate[loc] or 'missing'}")
    return issues


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('published', help='Local snapshot of the current production sitemap')
    parser.add_argument('candidate', help='Sitemap from the staged release')
    parser.add_argument('--expect-revision', action='append', nargs=2, default=[],
                        metavar=('YYYY-MM-DD', 'URL'), help='Exact content revision date and canonical URL, repeatable')
    parser.add_argument('--expect-removed', action='append', default=[], metavar='URL',
                        help='Exact intentionally retired URL, repeatable')
    args = parser.parse_args()
    try:
        published, candidate = map(read_sitemap, (args.published, args.candidate))
        revisions = check_revisions(candidate, args.expect_revision)
    except (ValueError, OSError, ET.ParseError) as exc:
        print(exc, file=sys.stderr)
        return 2
    issues = compare(published, candidate, args.expect_removed) + revisions
    for issue in issues:
        print(issue, file=sys.stderr)
    if issues:
        print(f'Sitemap release check failed: {len(issues)} issue(s).', file=sys.stderr)
        return 1
    print(f'Sitemap release check passed: {len(published)} published, {len(candidate)} staged, '
          f'{len(candidate.keys() - published.keys())} new.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
