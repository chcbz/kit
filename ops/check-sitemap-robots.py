"""Check each published sitemap URL against the bundled Googlebot rule matcher."""
import json
from pathlib import Path
import subprocess
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
NS = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
NODE = """
require('./tools/bulk/free-http-delivery.js');
const tool=globalThis.KitPack.find(t=>t.id==='googlebot-robots-path-match');
const {source,urls}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
for(let i=0;i<urls.length;i+=25){
 const csv=tool.reviewCsv({origin:'https://kit.chcbz.net',source,urls:urls.slice(i,i+25).join('\\n')});
 const lines=csv.trim().split(/\\r?\\n/);
 if(lines.shift()!=='url_row,finding,before_rule_line,current_rule_line')throw Error('Unexpected report format');
 for(const line of lines){
  const [row,issue,,rule]=line.split(',');
  console.log('sitemap URL '+(i+Number(row))+': '+issue+(rule?' by robots.txt line '+rule:''));
 }
}
"""


def check(sitemap, robots):
    tree = ElementTree.parse(sitemap)
    urls = [node.findtext(NS+'loc') for node in tree.findall(NS+'url')]
    if not urls or not all(url and not any(c.isspace() for c in url) for url in urls):
        raise ValueError('Expected nonempty sitemap entries with one URL each')
    data = {'source': robots.read_text(encoding='utf-8-sig'), 'urls': urls}
    result = subprocess.run(['node', '-e', NODE], input=json.dumps(data), text=True,
                            cwd=ROOT, stdout=subprocess.PIPE, check=True)
    if result.stdout:
        raise ValueError(result.stdout.strip())
    return len(urls)


if __name__ == '__main__':
    count = check(ROOT/'public/sitemap.xml', ROOT/'public/robots.txt')
    print(f'Saved Googlebot policy: {count} sitemap URLs allowed (not an index check).')
