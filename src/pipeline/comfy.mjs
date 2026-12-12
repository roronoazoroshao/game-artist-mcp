import {randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {PNG} from 'pngjs';
import {sha} from './bundle.mjs';

export function comfyConfig(env=process.env){
 const endpoint=env.GAME_ARTIST_COMFY_URL;
 const checkpoint=env.GAME_ARTIST_COMFY_CHECKPOINT;
 if(!endpoint||!checkpoint)return null;
 // An operator—not MCP arguments—sets the trusted local service and checkpoint.
 const url=new URL(endpoint);
 if(url.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(url.hostname)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('COMFY_INVALID: only explicit loopback HTTP origin');
 if(!/^[A-Za-z0-9_. -]{1,160}\.safetensors$/.test(checkpoint))throw Error('COMFY_INVALID: checkpoint must be a local safetensors basename');
 return {origin:url.origin,checkpoint};
}
export function buildComfyGraph({prompt,negative='',seed,size,steps},checkpoint){
 return {
  '1':{class_type:'CheckpointLoaderSimple',inputs:{ckpt_name:checkpoint}},
  '2':{class_type:'CLIPTextEncode',inputs:{clip:['1',1],text:prompt}},
  '3':{class_type:'CLIPTextEncode',inputs:{clip:['1',1],text:negative}},
  '4':{class_type:'EmptyLatentImage',inputs:{width:size,height:size,batch_size:1}},
  '5':{class_type:'KSampler',inputs:{seed,steps,cfg:7,sampler_name:'euler',scheduler:'normal',denoise:1,model:['1',0],positive:['2',0],negative:['3',0],latent_image:['4',0]}},
  '6':{class_type:'VAEDecode',inputs:{samples:['5',0],vae:['1',2]}},
  '7':{class_type:'SaveImage',inputs:{images:['6',0],filename_prefix:'game-artist-mcp'}}
 };
}
async function readBounded(res,max){
 if(!res.ok)throw Error('COMFY_HTTP_'+res.status);
 if(Number(res.headers.get('content-length')||0)>max)throw Error('COMFY_RESPONSE_LIMIT');
 if(!res.body)throw Error('COMFY_EMPTY_RESPONSE');
 const chunks=[];let total=0;
 const reader=res.body.getReader();
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>max){await reader.cancel();throw Error('COMFY_RESPONSE_LIMIT');}chunks.push(Buffer.from(value));}}
 finally{reader.releaseLock();}
 return Buffer.concat(chunks,total);
}
export function normalizeComfyPng(bytes,size){
 const magic=Buffer.from([137,80,78,71,13,10,26,10]);
 if(bytes.length<57||bytes.length>4*1024*1024||!bytes.subarray(0,8).equals(magic)||bytes.readUInt32BE(8)!==13||bytes.toString('ascii',12,16)!=='IHDR'||bytes.readUInt32BE(16)!==size||bytes.readUInt32BE(20)!==size||bytes[24]!==8||![2,6].includes(bytes[25])||bytes[26]||bytes[27]||bytes[28])throw Error('COMFY_INVALID_PNG');
 const image=PNG.sync.read(bytes,{checkCRC:true});
 if(image.width!==size||image.height!==size)throw Error('COMFY_INVALID_PNG');
 return PNG.sync.write(image,{colorType:6});
}
export async function comfyImage(args,{config=comfyConfig(),timeoutMs=120000,pollMs=1000}={}){
 if(!config)throw Error('COMFY_UNAVAILABLE: configure GAME_ARTIST_COMFY_URL and GAME_ARTIST_COMFY_CHECKPOINT on the operator host');
 const {origin,checkpoint}=config;
 const graph=buildComfyGraph(args,checkpoint);
 const controller=AbortSignal.timeout(timeoutMs);
 const request=async(path,options={},limit=262144)=>readBounded(await fetch(origin+path,{...options,redirect:'error',signal:controller}),limit);
 const json=async(path,options)=>JSON.parse((await request(path,options)).toString('utf8'));
 const queued=await json('/prompt',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:graph,client_id:randomUUID()})});
 const id=queued.prompt_id;
 if(typeof id!=='string'||!/^[a-fA-F0-9-]{16,64}$/.test(id))throw Error('COMFY_INVALID_PROMPT_ID');
 for(;;){
  const history=await json('/history/'+id),entry=history[id];
  if(entry){
   if(entry.status?.status_str==='error')throw Error('COMFY_GENERATION_FAILED');
   if(entry.status?.completed){
    const list=entry.outputs?.['7']?.images;
    if(!Array.isArray(list)||list.length!==1)throw Error('COMFY_INVALID_OUTPUT');
    const {filename,subfolder,type}=list[0];
    if(typeof filename!=='string'||!/^game-artist-mcp_[\w-]+\.png$/.test(filename)||subfolder!==''||type!=='output')throw Error('COMFY_INVALID_OUTPUT_PATH');
    const query=new URLSearchParams({filename,subfolder,type});
    const raw=await request('/view?'+query,{},4*1024*1024),image=normalizeComfyPng(raw,args.size);
    return {image,meta:{checkpoint,prompt_id:id,source_sha256:sha(raw),workflow:graph}};
   }
  }
  await sleep(pollMs,undefined,{signal:controller});
 }
}
