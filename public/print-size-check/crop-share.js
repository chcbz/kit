// Preserve only the public cohort label; never pass through arbitrary query parameters.
if(location.search==='?via=designer-news'){
  for(const link of document.querySelectorAll('[data-crop-guide-demo]')){
    const url=new URL(link.href);
    if(url.origin===location.origin && url.pathname==='/print-size-check/' && url.hash==='#result' &&
       /^\?example=(frame-fit|frame-crop|mat-opening)$/.test(url.search)){
      url.searchParams.set('via','designer-news');
      link.href=url.href;
    }
  }
}
