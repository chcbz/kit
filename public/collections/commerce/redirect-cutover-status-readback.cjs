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
  ['/old-reference',[301,'/']],
  ['/old-checklist',[301,'/bridge']], ['/bridge',[302,'/guides/checklist']], ['/guides/checklist',[200,'checklist-v2']],
  ['/old-faq',[301,'/guides/faq']], ['/guides/faq',[200,'generic fallback']],
]);

async function main(){
  const exportCaptures=process.argv[2]==='--captures';
  const fixtureOrigin='https://cutover.invalid';
  // Two independent responses for the same homepage alias. A canonical link
  // can be present even when the server sends no redirect at all.
  let redirectAlias=false;
  const home='<!doctype html><link rel="canonical" href="/"><title>Fictional home</title>';
  const server=createServer((req,res)=>{
    if(req.url==='/index.html' && redirectAlias){
      res.writeHead(301,{Location:'/'});res.end();return;
    }
    if(req.url==='/' || req.url==='/index.html'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(home);return;
    }
    const [status,value]=responses.get(req.url)??[404,'Not found'];
    res.writeHead(status,[301,302].includes(status)?{Location:value}:{'Content-Type':'text/plain'});
    res.end([301,302].includes(status)?undefined:value);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try{
    const origin=`http://127.0.0.1:${server.address().port}`;
    if(!exportCaptures)console.log('source | observed statuses | observed final path | status-only | approved-outcome check');
    for(const [source,first,target,last,marker,expected] of approved){
      const chain=[],requests=[];
      let url=new URL(source,origin), response;
      for(;;){
        assert.equal(url.origin,origin);
        response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(2500)});
        chain.push(response.status);
        const record={url:fixtureOrigin+url.pathname,status:response.status};
        if(response.headers.has('location'))record.location=response.headers.get('location');
        requests.push(record);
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
      if(exportCaptures)console.log(JSON.stringify({source,approved:fixtureOrigin+target,requests,result}));
      else console.log([source,chain.join(' -> '),url.pathname,'PASS',result].join(' | '));
    }
    if(exportCaptures)return;
    console.log('Homepage alias: first GET | Location | final canonical | required 301');
    const get=path=>fetch(origin+path,{redirect:'manual',signal:AbortSignal.timeout(2500)});
    for(const enabled of [false,true]){
      redirectAlias=enabled;
      const first=await get('/index.html');
      const location=first.headers.get('location');
      assert.equal(first.status,enabled?301:200);
      assert.equal(location,enabled?'/':null);
      const firstBody=await first.text();
      const root=await get('/');
      assert.equal(root.status,200);
      const body=await root.text();
      assert.equal(body,home);
      if(!enabled)assert.equal(firstBody,body);
      const passed=first.status===301 && location==='/' && root.status===200;
      assert.equal(passed,enabled);
      console.log([first.status,location??'none','/',passed?'PASS':'MISSING_REDIRECT'].join(' | '));
    }
  }finally{server.close();await once(server,'close');}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
