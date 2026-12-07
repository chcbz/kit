"""One manual read-only market snapshot (no scheduler or outbound contact)."""
import datetime as dt, json, pathlib, re, subprocess, sys
from urllib.parse import urlparse
import requests
from bs4 import BeautifulSoup

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OBS = ROOT / 'operations/night-20261202'
CN = dt.timezone(dt.timedelta(hours=8))
now = dt.datetime.now(CN)
slot = sys.argv[1]
expected = dt.datetime.strptime('2026-12-02 '+slot,'%Y-%m-%d %H:%M').replace(tzinfo=CN)
if not 0 <= (now - expected).total_seconds() <= 240:
    raise SystemExit('Refusing to label measurements outside the assigned real-time window.')
out=HERE/('public-scan-'+slot.replace(':','')+'.json')
if out.exists(): raise SystemExit('Existing snapshot; inspect instead of overwriting.')
def rows(name):
    return [json.loads(s) for s in (OBS/name).read_text().splitlines() if s.strip()]
def read_status():
    r=subprocess.run(['systemctl','--user','is-active','kit-night-20261202-market.service'],stdout=subprocess.PIPE,universal_newlines=True)
    return r.stdout.strip()
result={'checkpoint_bjt':slot,'actual_bjt':now.isoformat(),'existing_market_service':read_status()}
result['market_poll']=next((r for r in reversed(rows('buyer-polls.jsonl')) if r.get('tool')=='print-size-check'),None)
result['market_candidates']=[r for r in rows('buyer-candidates.jsonl') if r.get('tool')=='print-size-check']
obs=rows('observations.jsonl')[-1]; result['existing_aggregate_observation']={'utc':obs['utc'],'print_only':next((l for l in obs['summary'].splitlines() if l.startswith('print-size-check')),'missing')}
sess=requests.Session();sess.headers['User-Agent']='KIT public marketplace research; read-only'
checks=[]
for label,u in [('Resources For Designer','https://resourcesfordesigner.com/?s=Print+Size+Check'),('TOOOLS','https://www.toools.design/finder?query=Print+Size+Check')]:
    data={'directory':label,'url':u}
    try:
        r=sess.get(u,timeout=7);data['http']=r.status_code;r.raise_for_status()
        soup=BeautifulSoup(r.content,'html.parser')
        data['direct_tool_links']=[a['href'] for a in soup.select('a[href]') if urlparse(a['href']).netloc.lower()=='kit.chcbz.net' and urlparse(a['href']).path.rstrip('/')=='/print-size-check'][:3]
        txt=' '.join(soup.stripped_strings);data['explicit_no_results']='no results found' in txt.lower()
        data['scope']='Only inspectable public search HTML was checked; absence is not editorial rejection or proof of non-indexing.'
    except Exception as e:data['error']=type(e).__name__
    checks.append(data)
result['directory_checks']=checks
result['receipts']={name:next((v for k,v in json.loads((ROOT/'outreach'/name).read_text()).items() if k in ('status','state')),None) for name in ['print-resourcesfordesigner-first.json','toools-print-editorial.json']}
out.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
print(json.dumps(result,ensure_ascii=False))
