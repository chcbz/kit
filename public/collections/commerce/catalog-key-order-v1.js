'use strict';
(() => {
  const box=document.getElementById('catalog-order-test');
  if(!box)return;
  const result=box.querySelector('[role=status]');
  // Only the 00105 + front.jpg group. Never inspect or modify the CSV form.
  const base=[['supplier','Mug','Front view'],['store','Café mug','']];
  const extra=['store','Travel mug',''];
  function inspect(rows){
    const values=[],ties=[];
    for(const field of [1,2]){
      for(const source of ['store','supplier']){
        const choices=rows.filter(row=>row[0]===source&&row[field]).map(row=>row[field]);
        if(!choices.length)continue;
        if(new Set(choices).size>1)ties.push(field===1?'title':'alt');
        values.push(choices[0]);
        break;
      }
    }
    return {values,ties};
  }
  const tie=box.querySelector('#catalog-extra'),reverse=box.querySelector('#catalog-reverse');
  function update(){
    const rows=tie.checked?[...base,extra]:[...base];
    if(reverse.checked)rows.reverse();
    const {values:[title,alt],ties}=inspect(rows);
    result.textContent='Title: '+title+'. Alt: '+alt+'. '+(ties.length?
      'Conflicting store '+ties.join(' and ')+': review before import.':'No same-priority conflict in this group.');
  }
  tie.onchange=reverse.onchange=update;
  update();
  box.querySelector('fieldset').hidden=false;
})();
