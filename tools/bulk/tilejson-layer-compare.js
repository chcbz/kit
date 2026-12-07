'use strict';
(()=>{
  const section=document.getElementById('layer-zoom-compare');
  const button=section?.querySelector('button'),result=section?.querySelector('[role=status]');
  const tool=globalThis.KitPack?.find(t=>t.id==='tilejson-vector-layer-zoom-check');
  if(!button||!result||!tool)return;
  button.addEventListener('click',async()=>{
    button.disabled=true;
    result.textContent='Checking the two built-in responses…';
    try{
      const [before,after]=await Promise.all([tool.fixture,tool.repairedFixture].map(async text=>{
        const capture=await tool.readLocal(new Blob([text]));
        return tool.run({capture}).split('\n').slice(0,3).join('\n');
      }));
      result.textContent='Mismatch · first layer maxzoom 14\n'+before+
        '\n\nAligned · first layer maxzoom 12\n'+after;
    }catch{result.textContent='Could not run the built-in comparison. The JSON samples are still available to download.';}
    finally{button.disabled=false;}
  });
  button.disabled=false;
})();
