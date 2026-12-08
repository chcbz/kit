'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const file=el('manifest-sizes-file'),pick=el('manifest-sizes-icon'),status=el('manifest-sizes-status'),sizes=el('f-sizes');
  const tool=globalThis.KitPack?.find(t=>t.id==='web-manifest-icon-png-sizes-check');
  if(!tool||!file||!pick||!status||!sizes)return;
  let version=0,choices=[];
  function resetChoices(){
    choices=[];
    pick.replaceChildren(new Option('Choose the icon entry that matches your PNG',''));
    pick.disabled=true;
  }
  function setSizes(value){
    sizes.value=value;
    sizes.dispatchEvent(new Event('input',{bubbles:true}));
  }
  resetChoices();
  file.addEventListener('change',async()=>{
    const manifest=file.files?.[0];
    if(!manifest)return;
    file.value='';
    const token=++version;
    resetChoices();
    setSizes('');
    status.textContent='Reading the manifest locally…';
    try{
      const result=await tool.readManifestChoices(manifest);
      if(token!==version)return;
      choices=result.choices;
      for(const item of choices){
        const short=item.src.length>110?item.src.slice(0,107)+'…':item.src;
        pick.add(new Option('Icon '+item.position+': '+short,String(item.position)));
      }
      pick.disabled=false;
      status.textContent='Choose the icon entry manually; no PNG is matched or fetched.'+
        (result.ignored?' Skipped '+result.ignored+' invalid icon entr'+(result.ignored===1?'y.':'ies.'):'');
    }catch(error){
      if(token===version)status.textContent=error instanceof TypeError?'The manifest must be valid UTF-8.':error.message;
    }
  });
  pick.addEventListener('change',()=>{
    const item=choices.find(x=>String(x.position)===pick.value);
    setSizes(item?.sizes??'');
    status.textContent=item?(item.sizes===null?'Selected icon has no sizes declaration.':'Copied sizes from icon '+item.position+'. Check that your PNG matches before running.'):'No icon selected.';
  });
  sizes.addEventListener('input',event=>{
    if(!event.isTrusted)return;
    ++version;
    resetChoices();
    status.textContent='';
  });
  el('tool-example').addEventListener('click',()=>{
    ++version;
    resetChoices();
    status.textContent='';
  });
  const panel=el('manifest-sizes-local');
  function revealManifest(){
    if(panel&&['#manifest-sizes-local','#manifest-sizes-file'].includes(location.hash))panel.open=true;
  }
  el('manifest-sizes-start')?.addEventListener('click',()=>{
    if(panel)panel.open=true;
  });
  window.addEventListener('hashchange',revealManifest);
  file.disabled=false;
  revealManifest();
})();
