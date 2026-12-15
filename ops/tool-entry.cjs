'use strict';
// Leave dedicated upload, comparison and demo controls alone. Reuse tool-runner's
// existing fictional example path so a shortcut never becomes a trusted run.
module.exports=function toolEntry(html){
 const heading='<h2 id="input-heading">Inputs</h2>';
 const workflow=html.indexOf('<section id="maintenance-workflow">');
 if(workflow<0||workflow>html.indexOf(heading)||html.includes('href="#input-heading"'))return html;
 const head=html.match(/<header>([\s\S]*?)<\/header>/)?.[1];
 if(!head)return html;
 const input='<a class="tool-input-link" href="#input-heading">Go to inputs</a>';
 const quick='<p class="tool-quick-start">';
 let next;
 if(!html.includes('tool-quick-start')&&!head.includes('href="')&&!html.includes('id="tool-quick-example"')&&
    /id="tool-example-link" href="[^"#]+#example"/.test(html)){
  next=html.replace('</header>',quick+input+' <a id="tool-quick-example" href="#example" target="_blank" rel="noopener noreferrer">Run example</a></p></header>');
 }else if(/<p class="tool-quick-start"><a id="tool-quick-example" href="#(?:worked-)?example" target="_blank" rel="noopener noreferrer">Run the fictional example<\/a><\/p>/.test(head)){
  next=html.replace(quick,quick+input+' ');
 }else return html;
 return next.replace(heading,'<h2 id="input-heading" tabindex="-1">Inputs</h2>');
};
