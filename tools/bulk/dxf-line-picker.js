'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const picker=el('dxf-line-local'),panel=el('dxf-lines'),handle=el('f-entityHandle');
  const capture=el('f-capture'),list=el('dxf-options'),feedback=el('dxf-count');
  const prev=el('dxf-prev'),next=el('dxf-next'),pageSize=5;
  if(!panel||!picker||!handle||!capture||picker.disabled)return;
  let lines=[],start=0,source='';
  function clear(){
    lines=[];source='';start=0;
    panel.hidden=true;
    list.replaceChildren();
    feedback.textContent='';
  }
  function render(){
    list.replaceChildren();
    const end=Math.min(lines.length,start+pageSize);
    prev.disabled=start===0;
    next.disabled=end===lines.length;
    feedback.textContent='Model-space LINE records '+(start+1)+'–'+end+' of '+lines.length+'.';
    for(const line of lines.slice(start,end)){
      const row=document.createElement('li'),button=document.createElement('button');
      button.type='button';
      button.disabled=!line.h||!line.points;
      button.textContent=!line.h?'Missing handle':!line.points?'Incomplete LINE '+line.h:'Use '+line.h;
      button.addEventListener('click',()=>{
        if(!source||capture.value!==source){clear();return;}
        if(handle.value.trim().toUpperCase().replace(/^0+(?=.)/,'')!==line.h){
          for(const key of ['unit','approved','tolerance'])el('f-'+key).value='';
          handle.value=line.h;
          handle.dispatchEvent(new Event('input',{bubbles:true}));
        }
        handle.focus();
      });
      const coords=document.createElement('code');
      coords.textContent=line.points?'('+line.points.slice(0,3).join(', ')+') → ('+line.points.slice(3).join(', ')+')':'Missing or invalid endpoint coordinates.';
      row.append(button,document.createElement('br'),coords);
      list.append(row);
    }
  }
  picker.addEventListener('kit:local-loaded',()=>{
    clear();
    const data=JSON.parse(capture.value);
    if(data.lines.length<2)return;
    lines=data.lines;source=capture.value;
    panel.hidden=false;render();
  });
  capture.addEventListener('input',clear);
  for(const button of document.querySelectorAll('#tool-example,#tool-clear-example,[data-kit-demo]')){
    button.addEventListener('click',()=>{if(capture.value!==source)clear();});
  }
  prev.addEventListener('click',()=>{start=Math.max(0,start-pageSize);render();});
  next.addEventListener('click',()=>{if(start+pageSize<lines.length)start+=pageSize;render();});
})();
