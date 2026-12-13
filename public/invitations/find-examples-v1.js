'use strict';
(() => {
  const box = document.getElementById('find-examples');
  const input = box.querySelector('input');
  const list = box.querySelector('ul');
  const status = box.querySelector('output');
  const normalize = text => text.toLowerCase().replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  // Index only public links already present. No user query in URLs, storage or analytics.
  const entries = [];
  for (const link of document.querySelectorAll('article section a[href]:not([download])')) {
    if (link.origin !== location.origin || /\.rss$/.test(link.pathname)) continue;
    const label = link.textContent.trim();
    if (!label) continue;
    const group = link.closest('section').querySelector('h2')?.textContent || '';
    const local = link.closest('li,p')?.textContent || '';
    entries.push({label, href:link.href, title:normalize(label), path:normalize(link.pathname + ' ' + link.hash),
      context:normalize(local + ' ' + group)});
  }
  function render() {
    const query = normalize(input.value);
    const terms = query.split(' ');
    list.replaceChildren();
    status.textContent = '';
    if (!query) return;
    const hits = new Map();
    for (const {label,href,title,path,context} of entries) {
      let score = title.includes(query) ? 10 : 0;
      for (const term of terms) {
        if (title.includes(term)) score += 5;
        else if (path.includes(term)) score += 3;
        else if (context.includes(term)) score++;
        else {score = 0; break;}
      }
      if (score && score > (hits.get(href)?.score || 0)) hits.set(href,{label,href,score});
    }
    const ranked = [...hits.values()].sort((a,b)=>b.score-a.score);
    status.textContent = !ranked.length ? 'No match. Try fewer words or browse below.' :
      ranked.length > 8 ? 'Top 8 of '+ranked.length+' matches. Add a word to narrow the list.' :
      ranked.length === 1 ? '1 match' : ranked.length+' matches';
    for (const {label,href} of ranked.slice(0,8)) {
      const item = document.createElement('li'), a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      item.append(a);
      list.append(item);
    }
  }
  input.addEventListener('input',render);
  input.addEventListener('keydown',event=>{
    if (event.isComposing) return;
    if (event.key === 'Escape') {input.value = ''; render();}
    if (event.key === 'Enter') {event.preventDefault(); list.querySelector('a')?.focus();}
  });
  box.hidden = false;
  render();
})();
