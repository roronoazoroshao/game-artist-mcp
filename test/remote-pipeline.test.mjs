import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

test('real HTTP MCP process generates, inspects and previews package with distinct auth scopes',async t=>{
 const workspace=await mkdtemp(join(tmpdir(),'artist-http-'));
 const write='w'.repeat(64),read='r'.repeat(64);
 const child=spawn(process.execPath,[fileURLToPath(new URL('../src/mcp/remote-server.mjs',import.meta.url)),'--workspace',workspace],{
  env:{...process.env,GAME_ARTIST_REMOTE_BEARER_TOKEN:write,GAME_ARTIST_REMOTE_READONLY_TOKEN:read,GAME_ARTIST_REMOTE_PORT:'0',GAME_ARTIST_REMOTE_BIND:'127.0.0.1'},
  stdio:['ignore','ignore','pipe']
 });
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}await rm(workspace,{recursive:true,force:true});});
 const url=await new Promise((resolve,reject)=>{
  let log='';
  const timeout=setTimeout(()=>reject(Error('remote startup timeout '+log)),5000);
  child.on('error',e=>{clearTimeout(timeout);reject(e);});
  child.on('exit',()=>{clearTimeout(timeout);reject(Error('remote exited '+log));});
  child.stderr.on('data',chunk=>{
   log+=chunk;const match=log.match(/GAME_ARTIST_REMOTE_READY (.*)\n/);
   if(match){clearTimeout(timeout);resolve('http://127.0.0.1:'+JSON.parse(match[1]).port+'/mcp');}
  });
 });
 let id=0;
 async function call(token,method,params={}){
  const res=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+token,accept:'application/json, text/event-stream','content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params})});
  assert.equal(res.status,200);return res.json();
 }
 const init=await call(write,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}});
 assert.equal(init.result.protocolVersion,'2025-11-25');
 const writer=await call(write,'tools/list'),reader=await call(read,'tools/list');
 assert.equal(writer.result.tools.length,17);
 assert.equal(reader.result.tools.length,11);
 assert.ok(!writer.result.tools.some(x=>x.name==='export_asset'));
 const args={asset_id:'remote-coin',kind:'coin',frames:4};
 const denied=await call(read,'tools/call',{name:'generate_sprite',arguments:args});assert.equal(denied.error.code,-32602);
 const gen=await call(write,'tools/call',{name:'generate_sprite',arguments:args});assert.ok(!gen.result.isError,JSON.stringify(gen));
 const m=gen.result.structuredContent;
 const lookup={asset_id:args.asset_id,package_sha256:m.package_sha256};
 const inspect=await call(read,'tools/call',{name:'asset_package_inspect',arguments:lookup});assert.equal(inspect.result.structuredContent.package_sha256,m.package_sha256);
 const png=await call(read,'tools/call',{name:'asset_package_preview',arguments:{...lookup,file:'sprite.png'}});
 assert.equal(png.result.content[1].mimeType,'image/png');
 assert.ok(Buffer.from(png.result.content[1].data,'base64').subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
});
