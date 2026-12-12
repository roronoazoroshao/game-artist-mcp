import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {boundedRead} from './bundle.mjs';
import {project} from './procedural.mjs';
const exec=promisify(execFile);
const script=fileURLToPath(new URL('./blender_asset.py',import.meta.url));
export async function blenderAvailable(){
 try{const r=await exec('blender',['--version'],{timeout:5000,maxBuffer:65536});return r.stdout.split('\n')[0];}catch{return null;}
}
export function inspectGlb(b){
 if(b.length<24||b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length)throw Error('BLENDER_INVALID GLB');
 const len=b.readUInt32LE(12);
 if(len>1024*1024||len+20>b.length||b.toString('ascii',16,20)!=='JSON')throw Error('BLENDER_INVALID GLB chunk');
 const d=JSON.parse(b.toString('utf8',20,20+len));
 if(!d.meshes?.length||!d.animations?.length||!d.scenes?.length||d.buffers?.some(x=>x.uri!==undefined)||d.images?.some(x=>x.uri!==undefined))throw Error('BLENDER_INVALID model/animation or external reference');
 return {meshes:d.meshes.length,animations:d.animations.length,asset_version:d.asset.version};
}
export async function blenderFiles(args){
 const version=await blenderAvailable();
 if(!version)throw Error('BLENDER_UNAVAILABLE: install Blender and put blender on PATH');
 const temp=await mkdtemp(join(tmpdir(),'game-artist-blender-'));
 try{
  try{await exec('blender',['--background','--factory-startup','--disable-autoexec','--threads','2','--python-exit-code','1','--python',script,'--',JSON.stringify({kind:args.kind,color:args.color,directory:temp})],{timeout:90000,killSignal:'SIGKILL',maxBuffer:1024*1024,env:{...process.env,OMP_NUM_THREADS:'2'}});}
  catch{throw Error('BLENDER_FAILED: trusted generator exited or exceeded budget');}
  const glb=await boundedRead(join(temp,'model.glb'));
  const blend=await boundedRead(join(temp,'model.blend'));
  const report=inspectGlb(glb);
  if(blend.length<100||(!blend.subarray(0,7).equals(Buffer.from('BLENDER'))&&!blend.subarray(0,4).equals(Buffer.from([0x28,0xb5,0x2f,0xfd]))))throw Error('BLENDER_INVALID editable source');
  const scene='[gd_scene load_steps=2 format=3]\n[ext_resource type="PackedScene" path="res://model.glb" id="1"]\n[node name="Preview" type="Node3D"]\n[node name="Model" parent="." instance=ExtResource("1")]\n[node name="Camera" type="Camera3D" parent="."]\nposition = Vector3(0, 0.7, 3.6)\ncurrent = true\n[node name="Light" type="DirectionalLight3D" parent="."]\nrotation_degrees = Vector3(-30,-30,0)\n';
  return new Map([['model.glb',glb],['model.blend',blend],['model.json',JSON.stringify({version,...report},null,2)],['project.godot',project('Blender Preview')+'\n[filesystem]\nimport/blender/enabled=false\n'],['main.tscn',scene]]);
 }finally{await rm(temp,{recursive:true,force:true});}
}
