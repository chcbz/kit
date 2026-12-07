// Counts only tool/day/event; no cookies, storage, filenames, contents or third parties.
(() => {
 if(location.origin !== 'https://kit.chcbz.net' || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
 const sent = new Set();
 const hit=(tool,kind)=>{
  if(!['redirect-desk','print-size-check','srt-utf8','redirect-signoff'].includes(tool) || sent.has(tool+kind))return;
  sent.add(tool+kind);fetch('/api/event',{method:'POST',body:new URLSearchParams({tool,kind}),credentials:'omit',referrerPolicy:'no-referrer',keepalive:true}).catch(()=>{});
 };
 const tool=location.pathname.split('/')[1];
 const shopify=location.pathname==='/redirect-desk/check.html' &&
  location.search==='?example=map-findings&via=shopify-community';
 const designGuide=location.pathname==='/print-size-check/crop-guide.html' &&
  location.search==='?via=designer-news';
 const designTool=['/print-size-check/','/print-size-check/index.html'].includes(location.pathname) &&
  /^\?example=(frame-fit|frame-crop|mat-opening)&via=designer-news$/.test(location.search);
 const subtle=['/caption-preflight/utf8/','/caption-preflight/utf8/index.html'].includes(location.pathname) &&
  location.search==='?example=windows-1252&via=subtle';
 const signoff=['/redirect-desk/signoff/','/redirect-desk/signoff/index.html'].includes(location.pathname);
 // Only product landing pages count as visits; not the linked redirect checker.
 if([('/'+tool+'/'),('/'+tool+'/index.html')].includes(location.pathname)) hit(tool,'visit');
 if(location.pathname==='/print-size-check/crop-guide.html'){
  hit(tool,'guide');
  document.querySelectorAll('[data-crop-guide-demo]').forEach(link=>{
   link.addEventListener('click',()=>{
    hit(tool,'guide_click');
    if(designGuide)hit(tool,'designer_demo_click');
   });
  });
 }
 if(['/caption-preflight/utf8/','/caption-preflight/utf8/index.html'].includes(location.pathname)){
  const srtDemo=/^\?example=(utf16|utf8-bom|renamed-vtt|renamed-ass|bad-timecode|replacement|windows-1252|windows-1256|gb18030|late-accent)$/.test(location.search);
  hit('srt-utf8',subtle || srtDemo?'example_entry':'visit');
 }
 if(signoff){
  hit('redirect-signoff',new URLSearchParams(location.search).get('example')==='two-targets'?'example_entry':'visit');
 }
 if(shopify)hit('redirect-desk','shopify_demo_open');
 if(designGuide)hit('print-size-check','designer_guide_open');
 if(subtle)hit('srt-utf8','subtle_example_open');
 window.kitUsed=tool=>{
  hit(tool,'use');
  if(shopify && tool==='redirect-desk')hit(tool,'shopify_file_run');
  if(designTool && tool==='print-size-check')hit(tool,'designer_file_run');
  if(subtle && tool==='srt-utf8')hit(tool,'subtle_file_run');
 };
 if(shopify)window.kitShopifySignoffClick=()=>hit('redirect-desk','shopify_signoff_click');
 if(signoff)window.kitSignoffExport=()=>hit('redirect-signoff','file_export_click');
 if(['/print-size-check/','/print-size-check/index.html'].includes(location.pathname))
   window.kitManualPrintCheck=()=>hit('print-size-check','manual_size_check');
})();
