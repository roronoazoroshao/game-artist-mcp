import {BundleStore,assetId,digest} from './bundle.mjs';
import {spriteFiles,textureFiles,staticImageFiles} from './procedural.mjs';
import {blenderFiles,blenderAvailable} from './blender.mjs';
import {comfyConfig,comfyImage} from './comfy.mjs';

function validate(args,rules,defaults={}){
 if(!args||typeof args!=='object'||Array.isArray(args))throw Error('INVALID arguments');
 for(const name of Object.keys(args))if(!Object.hasOwn(rules,name))throw Error('INVALID argument: '+name);
 const result={};
 for(const [name,check] of Object.entries(rules)){
  const value=Object.hasOwn(args,name)?args[name]:defaults[name];
  if(!check(value))throw Error('INVALID '+name);
  result[name]=value;
 }
 return result;
}
const id=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(v);
const color=v=>typeof v==='string'&&/^#[0-9a-fA-F]{6}$/.test(v);
const int=(a,b)=>v=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const oneOf=(...items)=>v=>items.includes(v);
const txt=(min,max)=>v=>typeof v==='string'&&v.length>=min&&v.length<=max&&!v.includes('\0');
const core={asset_id:id,color,seed:int(0,4294967295)};
const defaults={seed:0,color:'#56b5a7'};
export class AssetPipeline{
 constructor(root,{env=process.env,comfyOptions={}}={}){
  this.store=new BundleStore(root);this.env=env;this.comfyOptions=comfyOptions;
 }
 async status(){
  let comfy;
  try{const cfg=comfyConfig(this.env);comfy=cfg?{configured:true,liveVerified:false,checkpoint:cfg.checkpoint}:{configured:false,liveVerified:false};}
  catch{comfy={configured:false,liveVerified:false,error:'Invalid operator configuration'};}
  return {procedural:{available:true},blender:{version:await blenderAvailable(),minimumVersion:'4.3.2'},comfyui:comfy,paidApiCalls:false,artisticReview:'UNSCORED',rightsVerified:false,exportAllowed:false};
 }
 async sprite(args){
  const v=validate(args,{...core,kind:oneOf('crystal','coin','potion'),size:oneOf(32,64,128,256),frames:int(1,16),fps:int(1,24)},{...defaults,size:64,frames:1,fps:8});
  return this.store.publish(v.asset_id,'PROCEDURAL_SPRITE',v,spriteFiles(v));
 }
 async texture(args){
  const v=validate(args,{...core,size:oneOf(64,128,256,512),kind:oneOf('stone','wood','metal')},{...defaults,size:128});
  return this.store.publish(v.asset_id,'PROCEDURAL_TEXTURE',v,textureFiles(v));
 }
 async blender(args){
  const v=validate(args,{asset_id:id,kind:oneOf('crate','crystal','potion'),color},defaults);
  return this.store.publish(v.asset_id,'LOCAL_BLENDER',v,await blenderFiles(v));
 }
 async comfy(args){
  const v=validate(args,{asset_id:id,prompt:txt(1,2000),negative:txt(0,1000),size:oneOf(256,512,768,1024),seed:int(0,4294967295),steps:int(1,40)},{size:512,seed:0,steps:20,negative:''});
  const cfg=comfyConfig(this.env);
  const result=await comfyImage(v,{...this.comfyOptions,config:cfg});
  const files=staticImageFiles(result.image);
  files.set('source.json',JSON.stringify(result.meta,null,2));
  return this.store.publish(v.asset_id,'LOCAL_COMFYUI',v,files);
 }
 async inspect(args){
  const v=validate(args,{asset_id:id,package_sha256:v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)});
  return this.store.inspect(assetId(v.asset_id),digest(v.package_sha256));
 }
 async preview(args){
  const v=validate(args,{asset_id:id,package_sha256:v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),file:txt(1,75)});
  return this.store.readImage(v.asset_id,v.package_sha256,v.file);
 }
}
