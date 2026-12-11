'use strict';
// Node.js 18+. Fictional routes only; the server and every request use loopback.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {once}=require('node:events');

const approved=[
  ['/legal',200,'/legal',200,'terms-v2','PASS'],
  ['/old-guide',301,'/guides/setup',200,'setup-v2','PASS'],
  ['/retired',410,'/retired',410,null,'PASS'],
  ['/old-reference',301,'/guides/reference',200,'reference-v2','WRONG_DESTINATION'],
  ['/old-checklist',301,'/guides/checklist',200,'checklist-v2','EXTRA_HOP'],
  ['/old-faq',301,'/guides/faq',200,'faq-v2','WRONG_CONTENT'],
];
const responses=new Map([
  ['/legal',[200,'terms-v2']], ['/retired',[410,'Gone']],
  ['/old-guide',[301,'/guides/setup']], ['/guides/setup',[200,'setup-v2']],
  ['/old-reference',[301,'/']], ['/',[200,'homepage']],
  ['/old-checklist',[301,'/bridge']], ['/bridge',[302,'/guides/checklist']], ['/guides/checklist',[200,'checklist-v2']],
  ['/old-faq',[301,'/guides/faq']], ['/guides/faq',[200,'generic fallback']],
]);

async function main(){
  const server=createServer((req,res)=>{
    const [status,value]=responses.get(req.url)??[404,'Not found'];
    res.writeHead(status,[301,302].includes(status)?{Location:value}:{'Content-Type':'text/plain'});
    res.end([301,302].includes(status)?undefined:value);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try{
    const origin=`http://127.0.0.1:${server.address().port}`;
    console.log('source | observed statuses | observed final path | status-only | approved-outcome check');
    for(const [source,first,target,last,marker,expected] of approved){
      const chain=[];
      let url=new URL(source,origin), response;
      for(;;){
        assert.equal(url.origin,origin);
        response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(2500)});
        chain.push(response.status);
        if(![301,302].includes(response.status))break;
        await response.arrayBuffer();
        assert.ok(chain.length<=2,'Unexpected redirect in the bounded fixture');
        url=new URL(response.headers.get('location'),url);
      }
      const body=await response.text();
      const statusOnly=[200,410].includes(response.status);
      const expectedLength=first===301?2:1;
      const result=chain[0]!==first?'WRONG_FIRST_STATUS':chain.length!==expectedLength?'EXTRA_HOP':
        url.pathname!==target?'WRONG_DESTINATION':response.status!==last?'WRONG_FINAL_STATUS':
        marker!==null&&body!==marker?'WRONG_CONTENT':'PASS';
      assert.equal(statusOnly,true,source);
      assert.equal(result,expected,source);
      console.log([source,chain.join(' -> '),url.pathname,'PASS',result].join(' | '));
    }
  }finally{server.close();await once(server,'close');}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
