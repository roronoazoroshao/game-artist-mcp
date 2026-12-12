import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,mkdir,mkdtemp,open,rename,rm,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';

export const sha=b=>createHash('sha256').update(b).digest('hex');
export const MAX_FILE=16*1024*1024;
const NAME=/^[a-z][a-z0-9_-]{0,63}\.[a-z0-9]{2,8}$/;
const ID=/^[a-z0-9][a-z0-9_-]{0,63}$/;
const DIGEST=/^[a-f0-9]{64}$/;
export function assetId(value){if(typeof value!=='string'||!ID.test(value))throw Error('INVALID asset_id');return value;}
export function digest(value){if(typeof value!=='string'||!DIGEST.test(value))throw Error('INVALID package_sha256');return value;}
async function directory(path,create=false){
 if(create)try{await mkdir(path,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
 const s=await lstat(path);if(!s.isDirectory()||s.isSymbolicLink())throw Error('UNSAFE directory');return path;
}
export async function boundedRead(path,limit=MAX_FILE){
 const s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.size>limit)throw Error('UNSAFE file or byte budget');
 const h=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const info=await h.stat();if(!info.isFile()||info.size>limit)throw Error('UNSAFE file or byte budget');
  const result=Buffer.alloc(info.size+1);
  let offset=0;
  while(offset<result.length){const {bytesRead}=await h.read(result,offset,result.length-offset,null);if(!bytesRead)break;offset+=bytesRead;}
  if(offset!==info.size)throw Error('UNSAFE file changed during read');return result.subarray(0,offset);
 }finally{await h.close();}
}
async function syncedFile(path,bytes){
 const file=await open(path,'wx',0o600);try{await file.writeFile(bytes);await file.sync();}finally{await file.close();}
}
async function syncedDir(path){const h=await open(path,'r');try{await h.sync();}finally{await h.close();}}
function manifestBytes(meta){return Buffer.from(JSON.stringify(meta,null,2)+'\n');}
function hashFor(meta){return sha(manifestBytes(meta));}
export class BundleStore {
 constructor(root){this.root=resolve(root);}
 async base(id,create=false){
  await directory(this.root);
  const factory=await directory(join(this.root,'factory'),create);
  return directory(join(factory,assetId(id)),create);
 }
 async publish(id,origin,parameters,files){
  assetId(id);
  if(!(files instanceof Map)||files.size<1||files.size>16)throw Error('INVALID files');
  let total=0;const entries=[];
  for(const [file,value] of files){
   if(!NAME.test(file)||file==='manifest.json')throw Error('INVALID filename');
   const data=Buffer.isBuffer(value)?value:Buffer.from(value);
   total+=data.length;
   if(data.length===0||data.length>MAX_FILE||total>32*1024*1024)throw Error('INVALID package byte budget');
   entries.push({file,sha256:sha(data),bytes:data.length});
  }
  entries.sort((a,b)=>a.file.localeCompare(b.file,'en'));
  const meta={schemaVersion:1,asset_id:id,origin,parameters,artisticReview:'UNSCORED',rightsVerified:false,exportAllowed:false,files:entries};
  const key=hashFor(meta);
  const base=await this.base(id,true),target=join(base,key);
  let stage=await mkdtemp(join(base,'.stage-'));
  try{
   for(const [name,data] of files)await syncedFile(join(stage,name),data);
   await syncedFile(join(stage,'manifest.json'),manifestBytes(meta));
   await syncedDir(stage);
   try{await rename(stage,target);stage=null;await syncedDir(base);}
   catch(e){if(!['EEXIST','ENOTEMPTY'].includes(e.code))throw e;}
   return await this.inspect(id,key);
  }finally{if(stage)await rm(stage,{recursive:true,force:true});}
 }
 async inspect(id,key){
  const base=await this.base(id),path=await directory(join(base,digest(key)));
  const bytes=await boundedRead(join(path,'manifest.json'),65536);
  if(sha(bytes)!==key)throw Error('CORRUPT manifest');
  const meta=JSON.parse(bytes.toString('utf8'));
  if(meta.asset_id!==id||!Array.isArray(meta.files)||meta.files.length>16||meta.rightsVerified!==false||meta.exportAllowed!==false||meta.artisticReview!=='UNSCORED')throw Error('CORRUPT manifest');
  const expected=['manifest.json',...meta.files.map(e=>e.file)].sort();
  if(JSON.stringify((await readdir(path)).sort())!==JSON.stringify(expected))throw Error('CORRUPT package entries');
  for(const entry of meta.files){
   if(!NAME.test(entry.file)||entry.file==='manifest.json')throw Error('CORRUPT filename');
   const data=await boundedRead(join(path,entry.file));
   if(data.length!==entry.bytes||sha(data)!==entry.sha256)throw Error('CORRUPT package bytes');
  }
  return {...meta,package_sha256:key,package:'factory/'+id+'/'+key};
 }
 async readImage(id,key,file){
  if(typeof file!=='string'||!NAME.test(file)||!file.endsWith('.png'))throw Error('INVALID preview file (PNG only)');
  const m=await this.inspect(id,key),entry=m.files.find(e=>e.file===file);
  if(!entry)throw Error('INVALID preview file not in package');
  const data=await boundedRead(join(this.root,m.package,file),4*1024*1024);
  if(sha(data)!==entry.sha256)throw Error('CORRUPT preview bytes');
  return {data,sha256:entry.sha256,bytes:data.length};
 }
}
