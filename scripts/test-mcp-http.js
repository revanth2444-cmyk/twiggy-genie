import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';

// Run a built application against its own disposable local workspace.
await mkdir('work',{recursive:true});
const dir=await mkdtemp(join(process.cwd(),'work','mcp-http-'));
const listener=createServer();
await new Promise((resolve,reject)=>listener.once('error',reject).listen(0,'127.0.0.1',resolve));
const port=listener.address().port;
await new Promise(resolve=>listener.close(resolve));
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{
  windowsHide:true,stdio:['ignore','pipe','pipe'],
  env:{...process.env,DATABASE_URL:'',TWIGGY_MEMORY:'',TWIGGY_PGLITE:'',TWIGGY_DB_PATH:join(dir,'test.sqlite')}
});
let logs='';
child.stderr.on('data',b=>{logs=(logs+b).slice(-4000);});
const ready=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Local server did not start: '+logs)),60000);
  child.stdout.on('data',b=>{
    logs=(logs+b).slice(-4000);
    if(/Ready in|Ready on/i.test(logs)){clearTimeout(timer);resolve();}
  });
  child.once('error',e=>{clearTimeout(timer);reject(e);});
  child.once('exit',code=>{clearTimeout(timer);reject(Error('Local server exited '+code+': '+logs));});
});
const results=[];
let rpcId=0;
try {
  await ready;
  const tokenResponse=await fetch('http://127.0.0.1:'+port+'/api/eval/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({diet:'veg',allergens:[],city:'Hyderabad',budget:500})});
  assert.equal(tokenResponse.status,201,'Evaluation token endpoint must create a token');
  const tokenBody=await tokenResponse.json();
  assert.ok(tokenBody.token);
  const unauthorized=await fetch('http://127.0.0.1:'+port+'/mcp',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'unauthorized-test',version:'1'}}})});
  assert.equal(unauthorized.status,401,'MCP must reject requests without a bearer token');
  async function rpc(method,params={}) {
    const response=await fetch('http://127.0.0.1:'+port+'/mcp',{
      method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream','Authorization':'Bearer '+tokenBody.token},
      body:JSON.stringify({jsonrpc:'2.0',id:++rpcId,method,params})
    });
    const body=await response.json();
    assert.ok(response.ok,'HTTP '+response.status);
    assert.ok(!body.error,JSON.stringify(body.error));
    return body.result;
  }
  const init=await rpc('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'twiggy-local-test',version:'1'}});
  assert.ok(init.serverInfo);
  const list=await rpc('tools/list');
  const names=['search_restaurants','get_menu','add_to_cart','view_cart','preview_order','place_order','track_order','cancel_order'];
  assert.deepEqual(list.tools.map(t=>t.name).sort(),[...names].sort());
  async function tool(name,args={}) {
    const start=performance.now();
    const response=await rpc('tools/call',{name,arguments:args});
    assert.ok(!response.isError,JSON.stringify(response.content));
    assert.ok(response.structuredContent && 'result' in response.structuredContent);
    results.push({name,elapsedMs:Math.round(performance.now()-start)});
    return response.structuredContent.result;
  }
  const restaurants=await tool('search_restaurants',{city:'Hyderabad',diet:'veg',budget:500});
  assert.ok(restaurants.length);
  let selected;
  for(const r of restaurants) {
    const menu=await tool('get_menu',{restaurantId:r.id,compatibleOnly:true});
    selected=menu.find(d=>d.price+Math.round(d.price*.05)+35<=500);
    if(selected) break;
  }
  assert.ok(selected,'No matching dish in the supplied dataset');
  const added=await tool('add_to_cart',{dishId:selected.id,quantity:1});
  const cart=await tool('view_cart');
  assert.equal(cart.total,added.total);
  assert.equal(cart.items[0].id,selected.id);
  const preview=await tool('preview_order');
  assert.equal(preview.total,cart.total);
  const placed=await tool('place_order',{confirmationId:preview.confirmationId,confirmed:true,extra:preview.additionalConfirmation});
  const tracked=await tool('track_order',{orderId:placed.id});
  assert.equal(tracked.id,placed.id);
  const cancelled=await tool('cancel_order',{orderId:placed.id});
  assert.equal(cancelled.status,'CANCELLED');
  assert.ok(names.every(n=>results.some(r=>r.name===n)));
  await mkdir('docs',{recursive:true});
  await writeFile('docs/mcp-http-results.json',JSON.stringify({runAt:new Date().toISOString(),transport:'Streamable HTTP',scope:'Local isolated SQLite workspace',passed:true,tools:results},null,2));
  console.log('All eight MCP tools passed through local HTTP.',results);
} finally {
  if(child.exitCode===null) {
    const exited=new Promise(resolve=>child.once('exit',resolve));
    child.kill();await exited;
  }
}
