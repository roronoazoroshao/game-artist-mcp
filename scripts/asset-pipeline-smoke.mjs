import assert from 'node:assert/strict';
import {mkdtemp,cp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {AssetPipeline} from '../src/pipeline/pipeline.mjs';
const exec=promisify(execFile);
const root=await mkdtemp(join(tmpdir(),'asset-native-smoke-'));
process.env.GAME_ARTIST_BLENDER_DIAGNOSTICS='1';
const p=new AssetPipeline(root);
const godot=process.env.GODOT_BIN||'godot';
const env={...process.env,GODOT_SILENCE_ROOT_WARNING:'1'};
async function runGodot(args){
 const result=await exec(godot,args,{env,timeout:90000,maxBuffer:2*1024*1024});
 const log=result.stdout+result.stderr;
 assert.doesNotMatch(log,/SCRIPT ERROR|Parse Error|ERROR:/,log);
 return log;
}
async function preview(result,kind,checks){
 const path=join(root,'preview-'+kind);
 await cp(join(root,result.package),path,{recursive:true});
 await runGodot(['--headless','--path',path,'--editor','--import','--quit']);
 const probe=`extends SceneTree
func _initialize():
 var instance = load("res://main.tscn").instantiate()
 root.add_child.call_deferred(instance)
 await process_frame
 await process_frame
 ${checks}
 print("GAME_ARTIST_PIPELINE_OK")
 quit()
`;
 await writeFile(join(path,'probe.gd'),probe);
 const log=await runGodot(['--headless','--path',path,'--quit-after','120','--script','res://probe.gd']);
 assert.match(log,/GAME_ARTIST_PIPELINE_OK/);
 console.log(kind+': Godot import and runtime OK');
}
try{
 const status=await p.status(); console.log(JSON.stringify(status));
 const sprite=await p.sprite({asset_id:'native-sprite',kind:'potion',frames:8});
 await preview(sprite,'sprite','var sprite = instance.get_node("Sprite")\n assert(sprite.sprite_frames.get_frame_count("idle") == 8)\n assert(sprite.is_playing())');
 const texture=await p.texture({asset_id:'native-texture',kind:'metal'});
 await preview(texture,'texture','var material = instance.get_node("Mesh").mesh.material\n assert(material.normal_enabled and material.albedo_texture != null and material.roughness_texture != null)');
 if(!status.blender.version)throw Error('Install Blender 4.3.2 or newer to run required native pipeline smoke');
 const model=await p.blender({asset_id:'native-model',kind:'crate'});
 await preview(model,'blender','var players = instance.find_children("*", "AnimationPlayer", true, false)\n assert(players.size() > 0)\n assert(players[0].get_animation_list().size() > 0)\n players[0].play(players[0].get_animation_list()[0])\n assert(players[0].is_playing())');
 console.log('Native pipeline smoke passed; ComfyUI inference not exercised.');
}finally{await rm(root,{recursive:true,force:true});}
