'use strict';
(() => {
  const page = document.querySelector('main[data-kit-id="pcb-placement-coordinate-readback"]');
  const form = page?.querySelector('#tool-form');
  const report = page?.querySelector('#tool-result');
  const output = page?.querySelector('#tool-output');
  if (!form || !report || !output) return;
  report.setAttribute('aria-label', 'PCB placement comparison results');
  // This fictional comparison must never replace the user's placement files.
  const panel=page.querySelector('#axis-tolerance');
  if(panel){
    const runAxis=x=>{
      const checker=globalThis.KitPack?.find(t=>t.id===page.dataset.kitId);
      if(!checker)return;
      const row=(x,y)=>'designator\tside\tx_mm\ty_mm\trotation_deg\nU2\tTop\t'+x+'\t'+y+'\t0';
      const result=checker.run({plan:row('0','0'),observed:row(x,'0.10'),xy:'0.10',angle:'3'});
      panel.querySelector('output').textContent='X '+x+' mm, Y 0.10 mm. '+result.split('\n').slice(2).join('. ');
    };
    for(const button of panel.querySelectorAll('button[data-axis-x]')){
      button.addEventListener('click',()=>runAxis(button.dataset.axisX));
      button.disabled=false;
    }
  }
  page.addEventListener('submit', event => {
    // The local form renders before this bubbling listener; demo submissions
    // should not move focus, and invalid comparisons have no visible result.
    if (event.target !== form || !event.isTrusted || report.hidden || !output.value) return;
    report.tabIndex = -1;
    report.focus({preventScroll: true});
    report.scrollIntoView({block: 'start'});
  });
})();
