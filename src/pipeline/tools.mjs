const id={type:'string',pattern:'^[a-z0-9][a-z0-9_-]{0,63}$'};
const hash={type:'string',pattern:'^[a-f0-9]{64}$'};
const color={type:'string',pattern:'^#[0-9a-fA-F]{6}$',default:'#56b5a7'};
const seed={type:'integer',minimum:0,maximum:4294967295,default:0};
const choice=(values,defaultValue)=>({enum:values,...(defaultValue===undefined?{}:{default:defaultValue})});
const integer=(minimum,maximum,defaultValue)=>({type:'integer',minimum,maximum,default:defaultValue});
function tool(name,description,properties,required,readOnly=false){
 return {name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},
 annotations:{readOnlyHint:readOnly,destructiveHint:false,idempotentHint:readOnly,openWorldHint:false}};
}
export const pipelineTools=[
 tool('asset_pipeline_status','Report local procedural, Blender and configured ComfyUI capabilities. Does not claim live model inference.',{},[],true),
 tool('generate_sprite','Generate actual transparent procedural crystal, coin or potion PNG sprite/animated sheet; returns atlas metadata and runnable Godot project. Technical preview only.',{
  asset_id:id,kind:choice(['crystal','coin','potion']),color,seed,size:choice([32,64,128,256],64),frames:integer(1,16,1),fps:integer(1,24,8)
 },['asset_id','kind']),
 tool('generate_texture','Generate tileable procedural PBR albedo, normal, roughness PNG maps and a Godot material/project.',{
  asset_id:id,kind:choice(['stone','wood','metal']),color,seed,size:choice([64,128,256,512],128)
 },['asset_id','kind']),
 tool('generate_3d_model','Run installed Blender headlessly using a trusted crate/crystal/potion generator. Exports editable BLEND, animated GLB and Godot preview project; not prompt-to-mesh or rigging.',{
  asset_id:id,kind:choice(['crate','crystal','potion']),color
 },['asset_id','kind']),
 tool('generate_comfy_image','Generate an image from a text prompt with the operator-configured local ComfyUI checkpoint (no cloud provider or arbitrary workflow). May take up to 120 seconds; rights remain unverified.',{
  asset_id:id,prompt:{type:'string',minLength:1,maxLength:2000},negative:{type:'string',maxLength:1000,default:''},
  size:choice([256,512,768,1024],512),seed,steps:integer(1,40,20)
 },['asset_id','prompt']),
 tool('asset_package_inspect','Validate an immutable generated package and return exact file paths, byte lengths, hashes and review status.',{
  asset_id:id,package_sha256:hash
 },['asset_id','package_sha256'],true),
 tool('asset_package_preview','Read a package PNG only after verifying its byte hash, return MCP image content for visual review.',{
  asset_id:id,package_sha256:hash,file:{type:'string',maxLength:75,description:'Exact PNG filename in package manifest.'}
 },['asset_id','package_sha256','file'],true)
];
export async function callPipeline(pipeline,name,args){
 let data;
 switch(name){
  case 'asset_pipeline_status':
   if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length)throw Error('INVALID arguments');
   data=await pipeline.status();break;
  case 'generate_sprite':data=await pipeline.sprite(args);break;
  case 'generate_texture':data=await pipeline.texture(args);break;
  case 'generate_3d_model':data=await pipeline.blender(args);break;
  case 'generate_comfy_image':data=await pipeline.comfy(args);break;
  case 'asset_package_inspect':data=await pipeline.inspect(args);break;
  case 'asset_package_preview':{
   const result=await pipeline.preview(args);
   const {data:png,...meta}=result;
   return {content:[{type:'text',text:JSON.stringify(meta)},{type:'image',mimeType:'image/png',data:png.toString('base64')}],structuredContent:meta};
  }
  default:throw Error('INVALID pipeline tool');
 }
 return {content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data};
}
