'use strict';
(()=>{
function index29(value){
  const m=/^([01]\d|2[0-3]):([0-5]\d):([0-5]\d);([0-2]\d)$/.exec(value.trim());
  if(!m)throw Error('Use HH:MM:SS;FF with hours 00–23 and frames 00–29. Use a semicolon before the frames.');
  const minutes=Number(m[1])*60+Number(m[2]),sec=Number(m[3]),frame=Number(m[4]);
  if(minutes%10&&sec===0&&frame<2)throw Error('This minute skips ;00 and ;01. The first valid label is '+m[1]+':'+m[2]+':00;02.');
  return (minutes*60+sec)*30+frame-2*(minutes-Math.floor(minutes/10));
}
if(typeof module==='object'&&module.exports){module.exports=index29;return;}
const get=id=>document.getElementById(id);
const label=get('df-label'),input=get('f-frame'),status=get('df-status'),run=get('tool-run');
if(!label||!input||!status||!run||run.disabled)return;
let syncing=false;
function reset(){
  if(syncing)return;
  label.value='';label.removeAttribute('aria-invalid');status.textContent='';run.disabled=false;
}
input.addEventListener('input',reset);
get('tool-example')?.addEventListener('click',reset);
label.addEventListener('input',event=>{
  // Forward only the normalized frame change to the shared form runner.
  event.stopPropagation();
  let message='',error=false;
  try{
    input.value=label.value.trim()?String(index29(label.value)):'';
    if(input.value)message='Zero-based frame '+input.value+'. Select Run to verify the label.';
  }catch(e){input.value='';message=e.message;error=true;}
  syncing=true;
  try{input.dispatchEvent(new Event('input',{bubbles:true}));}finally{syncing=false;}
  label.setAttribute('aria-invalid',String(error));
  status.textContent=message;run.disabled=error;
});
label.disabled=false;
})();
