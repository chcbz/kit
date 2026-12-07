'use strict';
(()=>{
  const picker=document.getElementById('gltf-folder'),listing=document.getElementById('f-listing');
  const entry=document.getElementById('f-entryPath'),status=document.getElementById('gltf-folder-status');
  if(!picker||!listing||!entry||!status||!('webkitdirectory' in picker))return;
  picker.disabled=false;
  picker.addEventListener('change',()=>{
    const files=picker.files;
    if(!files.length)return;
    if(files.length>5000){
      picker.value='';status.textContent='Choose a delivery folder with at most 5,000 files. Previous list unchanged.';return;
    }
    const names=Array.from(files,f=>f.webkitRelativePath);
    picker.value='';
    const paths=names.map(n=>n.slice(n.indexOf('/')+1));
    const text=paths.sort().join('\n');
    if(names.some(n=>!n.includes('/'))||paths.some(p=>!p||p.length>1024||/[\\\u0000-\u001f\u007f]/.test(p))||text.length>240000){
      status.textContent='Folder paths could not be read within the text limit. Previous list unchanged.';return;
    }
    listing.value=text;listing.dispatchEvent(new Event('input',{bubbles:true}));
    const candidates=paths.filter(p=>/\.gltf$/i.test(p));
    if(candidates.length===1&&!candidates.includes(entry.value)){
      entry.value=candidates[0];entry.dispatchEvent(new Event('input',{bubbles:true}));
    }
    status.textContent=paths.length+' file paths listed. No file contents were opened. Confirm the .gltf path before running.';
  });
})();
