"""Single read-only 06:45 spot check of Dribbble buyer listings. No auth or proposals."""
import datetime as dt,json,re,sys
from pathlib import Path
from urllib.parse import urljoin
import requests
from bs4 import BeautifulSoup as B
stamp=dt.datetime.now(dt.timezone(dt.timedelta(hours=8)))
if not (stamp.date().isoformat()=='2026-12-02' and stamp.hour==6 and 45<=stamp.minute<49): raise SystemExit('outside assigned 06:45–06:48 real-time check window')
out=Path(__file__).with_name('public-dribbble-0645.json')
if out.exists():raise SystemExit('existing snapshot; do not overwrite')
sess=requests.Session();sess.headers['User-Agent']='KIT public-brief research (read-only)'
def fetch(u,params=None):
 r=sess.get(u,params=params,timeout=7);r.raise_for_status();return r.url,B(r.content,'html.parser')
root='https://dribbble.com'
record={'actual_bjt':stamp.isoformat(),'channel':'Dribbble','errors':[],'public_print_briefs':[],'job_queries':[]}
try:
 url,s=fetch(root+'/browse-project-briefs',{'categories[]':'print'})
 record['print_index']=url;record['filter_verified']=bool(s.select_one('input[name=categories][value=print][checked]'))
 links={}
 for a in s.select('a[href^="/browse-project-briefs/"]'):
  href=a['href']
  if re.fullmatch(r'/browse-project-briefs/\d+',href):links[href]=a.get_text(' ',strip=True) or links.get(href,'')
 record['listing_count_visible']=len(links)
 for href,title in list(links.items())[:8]:
  u,detail=fetch(urljoin(root,href)); body=' '.join((detail.find('main')or detail).stripped_strings)
  m=re.search(r'\b(?:Create|Design|Develop|Prepare|Build|Looking for|Seeking|Seeking to)\b',body[body.find('Posted')+6:],re.I)
  desc=body[body.find('Posted')+6:][m.start():] if m else ''
  # Only a short business requirement blurb, not hiring contact information.
  loc=re.search(r'We are seeking|Create a |Design a |I need ',desc,re.I)
  if loc: desc=desc[loc.start():]
  record['public_print_briefs'].append({'title':title,'url':u,'requirement_excerpt':desc[:165],'size_guide_phrase_in_visible_brief':bool(re.search(r'(?:print|size|frame|sizing) (?:size )?(?:guide|chart)|existing (?:artworks?|files)',body,re.I))})
except Exception as e:record['errors'].append(type(e).__name__+' in Print category')
for query in ['wall art','printable','size guide']:
 try:
  u,s=fetch(root+'/jobs',{'keyword':query});visible=' '.join(s.stripped_strings)
  matches=sorted({a['href'].split('?')[0] for a in s.select('a[href^="/jobs/"]') if re.match(r'/jobs/\d+-',a['href'])})
  record['job_queries'].append({'term':query,'url':u,'public_roles':len(matches),'explicit_no_matches':bool(re.search('find any matches',visible,re.I)),'links':matches[:4]})
 except Exception as e:record['errors'].append(type(e).__name__+' in '+query)
out.write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(record,ensure_ascii=False))
