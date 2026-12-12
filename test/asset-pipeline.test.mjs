import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PNG} from 'pngjs';
import {supportedBlenderVersion} from '../src/pipeline/blender.mjs';
import {AssetPipeline} from '../src/pipeline/pipeline.mjs';

async function fixture(t) {
 const root=await mkdtemp(join(tmpdir(),'artist-pipeline-test-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 return {root,p:new AssetPipeline(root)};
}
test('procedural sprites are real alpha PNG, deterministic and export animated Godot scene', async t=>{
 const {root,p}=await fixture(t);
 const args={asset_id:'ember',kind:'crystal',size:64,frames:8,seed:9,color:'#7be6d7',fps:12};
 const result=await p.sprite(args);
 const again=await p.sprite(args);
 assert.equal(again.package_sha256,result.package_sha256);
 assert.equal(result.exportAllowed,false);
 const path=join(root,result.package);
 const image=PNG.sync.read(await readFile(join(path,'sprite.png')));
 assert.equal(image.width,256);assert.equal(image.height,128);
 assert.ok(image.data.some((v,i)=>i%4===3&&v===0));
 assert.ok(image.data.some((v,i)=>i%4===3&&v===255));
 const atlas=JSON.parse(await readFile(join(path,'atlas.json'),'utf8'));
 assert.equal(atlas.frames.length,8);
 assert.equal(atlas.fps,12);
 assert.match(await readFile(join(path,'main.tscn'),'utf8'),/AnimatedSprite2D/);
 const preview=await p.preview({asset_id:'ember',package_sha256:result.package_sha256,file:'sprite.png'});
 assert.equal(preview.data.length>0,true);
 await writeFile(join(path,'sprite.png'),'modified');
 await assert.rejects(p.preview({asset_id:'ember',package_sha256:result.package_sha256,file:'sprite.png'}),/CORRUPT/);
});
test('textures produce matching-size actual albedo, normal and roughness images',async t=>{
 const {root,p}=await fixture(t);
 const args={asset_id:'stone',kind:'stone',size:64,seed:42,color:'#778899'};
 const r=await p.texture(args);
 assert.equal((await p.texture(args)).package_sha256,r.package_sha256);
 for(const f of ['albedo.png','normal.png','roughness.png']){
  const im=PNG.sync.read(await readFile(join(root,r.package,f)));
  assert.equal(im.width,64);assert.equal(im.height,64);
  assert.equal(im.data[3],255);
 }
 assert.match(await readFile(join(root,r.package,'material.tres'),'utf8'),/normal_enabled = true/);
});
test('path and numeric bounds reject invalid requests and pre-existing symlinks',async t=>{
 const {root,p}=await fixture(t);
 const valid={asset_id:'ok',kind:'coin',size:64,frames:4,seed:1,color:'#ffaa33',fps:8};
 for(const patch of [{asset_id:'../evil'},{size:8192},{seed:-1},{frames:0},{kind:'python'},{color:'not-a-color'},{fps:0},{path:'/tmp'}]){
  await assert.rejects(p.sprite({...valid,...patch}),/INVALID/);
 }
 await symlink('/tmp',join(root,'factory'));
 await assert.rejects(p.sprite(valid),/UNSAFE/);
});
test('missing ComfyUI is honest and rejects arbitrary endpoints or workflows',async t=>{
 const {p}=await fixture(t);
 await assert.rejects(p.comfy({asset_id:'ai',prompt:'a gem',size:512,seed:1}),/UNAVAILABLE/);
 await assert.rejects(p.comfy({asset_id:'ai',prompt:'a gem',size:512,seed:1,workflow:{}}),/INVALID/);
});

test('Blender version gate requires 4.3.2 or newer',()=>{
 for(const v of ['Blender 4.0.2','Blender 4.3.1','Blender 3.6.9','invalid',null])assert.equal(supportedBlenderVersion(v),false);
 for(const v of ['Blender 4.3.2','Blender 4.4.0','Blender 5.0.0'])assert.equal(supportedBlenderVersion(v),true);
});
