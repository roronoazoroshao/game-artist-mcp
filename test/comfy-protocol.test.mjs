import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PNG} from 'pngjs';
import {AssetPipeline} from '../src/pipeline/pipeline.mjs';
import {comfyConfig,normalizeComfyPng} from '../src/pipeline/comfy.mjs';

test('local ComfyUI protocol fixture: fixed graph, polling, PNG export and fail-closed output path',async t=>{
 const id='12345678-1234-1234-1234-123456789abc';
 const png=new PNG({width:256,height:256});png.data.fill(175);
 const bytes=PNG.sync.write(png);
 let submitted,reads=0,unsafe=false,viewed=0;
 const server=createServer(async(req,res)=>{
  const json=d=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(d));};
  if(req.url==='/prompt'&&req.method==='POST'){
   let body='';for await(const chunk of req)body+=chunk;submitted=JSON.parse(body);
   return json({prompt_id:id});
  }
  if(req.url==='/history/'+id){
   reads++;if(reads===1)return json({});
   return json({[id]:{status:{completed:true,status_str:'success'},outputs:{'7':{images:[{filename:unsafe?'../secret.png':'game-artist-mcp_00001_.png',subfolder:'',type:'output'}]}}}});
  }
  if(req.url.startsWith('/view?')){
   viewed++;assert.equal(new URL(req.url,'http://localhost').searchParams.get('filename'),'game-artist-mcp_00001_.png');
   res.setHeader('content-type','image/png');return res.end(bytes);
  }
  res.statusCode=404;res.end();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const root=await mkdtemp(join(tmpdir(),'comfy-fixture-'));
 t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true});});
 const p=new AssetPipeline(root,{env:{GAME_ARTIST_COMFY_URL:'http://127.0.0.1:'+server.address().port,GAME_ARTIST_COMFY_CHECKPOINT:'fixture.safetensors'},comfyOptions:{pollMs:5,timeoutMs:3000}});
 const args={asset_id:'comfy-fixture',prompt:'original gem',negative:'blur',size:256,seed:42,steps:7};
 const result=await p.comfy(args);
 assert.equal(submitted.prompt['1'].inputs.ckpt_name,'fixture.safetensors');
 assert.equal(submitted.prompt['2'].inputs.text,args.prompt);
 assert.equal(submitted.prompt['5'].inputs.seed,42);
 assert.equal(submitted.prompt['5'].inputs.steps,7);
 assert.equal(Object.keys(submitted.prompt).length,7);
 assert.ok(reads>=2);assert.equal(viewed,1);assert.equal(result.exportAllowed,false);
 assert.equal(result.rightsVerified,false);
 assert.equal(PNG.sync.read(await readFile(join(root,result.package,'image.png'))).width,256);
 assert.equal((await p.status()).comfyui.liveVerified,false);
 unsafe=true;await assert.rejects(p.comfy(args),/INVALID_OUTPUT_PATH/);assert.equal(viewed,1);
});
test('ComfyUI rejects external configuration and invalid PNG',()=>{
 assert.throws(()=>comfyConfig({GAME_ARTIST_COMFY_URL:'https://example.com',GAME_ARTIST_COMFY_CHECKPOINT:'model.safetensors'}),/loopback/);
 assert.throws(()=>comfyConfig({GAME_ARTIST_COMFY_URL:'http://127.0.0.1:8188',GAME_ARTIST_COMFY_CHECKPOINT:'../model.safetensors'}),/basename/);
 assert.throws(()=>normalizeComfyPng(Buffer.from('not a PNG'),256),/INVALID_PNG/);
});
