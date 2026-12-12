import {PNG} from 'pngjs';

const clamp=n=>Math.max(0,Math.min(255,Math.round(n)));
const tint=(rgb,f)=>rgb.map(n=>clamp(n*f));
const rgba=(rgb,a=255)=>[...rgb,a];
const rgbOf=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const set=(im,x,y,c)=>{
 if(x<0||y<0||x>=im.width||y>=im.height)return;
 const i=(y*im.width+x)*4;
 im.data.set(c,i);
};
const png=im=>PNG.sync.write(im,{colorType:6});
function polygon(im,pts,c){
 const minX=Math.max(0,Math.floor(Math.min(...pts.map(p=>p[0]))));
 const maxX=Math.min(im.width-1,Math.ceil(Math.max(...pts.map(p=>p[0]))));
 const minY=Math.max(0,Math.floor(Math.min(...pts.map(p=>p[1]))));
 const maxY=Math.min(im.height-1,Math.ceil(Math.max(...pts.map(p=>p[1]))));
 for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
  let inside=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
   const a=pts[i],b=pts[j];
   if((a[1]>y+.5)!==(b[1]>y+.5)&&x+.5<(b[0]-a[0])*(y+.5-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  if(inside)set(im,x,y,c);
 }
}
function ellipse(im,cx,cy,rx,ry,c){
 for(let y=Math.floor(cy-ry);y<=Math.ceil(cy+ry);y++)for(let x=Math.floor(cx-rx);x<=Math.ceil(cx+rx);x++){
  if(((x+.5-cx)/rx)**2+((y+.5-cy)/ry)**2<=1)set(im,x,y,c);
 }
}
function spriteFrame({kind,size,frames,color,seed},i) {
 const im=new PNG({width:size,height:size});
 const base=rgbOf(color),phase=2*Math.PI*i/frames,scale=size/64;
 const bob=frames===1?0:Math.sin(phase)*3;
 const cx=32,cy=31+bob;
 const x=v=>v*scale,y=v=>v*scale;
 const poly=(pts,c)=>polygon(im,pts.map(([a,b])=>[x(a),y(b+bob)]),rgba(c));
 const oval=(a,b,w,h,c,alpha=255)=>ellipse(im,x(a),y(b+bob),x(w),y(h),rgba(c,alpha));
 // Transparent surrounding pixels; shaded facets are fixed authored vector shapes.
 if(kind==='crystal'){
  poly([[32,7],[47,25],[42,45],[32,56],[20,45],[17,25]],tint(base,.26));
  poly([[32,10],[44,26],[39,44],[32,52],[32,25]],tint(base,.75));
  poly([[32,10],[20,26],[25,44],[32,52],[32,25]],tint(base,1.22));
  poly([[32,10],[20,26],[32,25],[44,26]],tint(base,1.48));
  poly([[20,26],[32,25],[27,43]],tint(base,1.1));
  poly([[32,25],[44,26],[39,44],[32,52]],tint(base,.64));
  const sparkle=1.2+(.5+.5*Math.sin(phase+seed%7));
  oval(26,22,sparkle,sparkle,[255,255,255],220);
 }else if(kind==='coin'){
  let r=frames===1?21:8+13*Math.abs(Math.cos(phase));
  oval(cx,cy-bob,r+2,24,tint(base,.35));
  oval(cx,cy-bob,r,21,tint(base,.87));
  oval(cx,cy-bob,Math.max(2,r-3),18,tint(base,1.25));
  oval(cx,cy-bob,Math.max(1,r-6),15,tint(base,.8));
  poly([[32,19],[32+r*.35,31],[32,43],[32-r*.35,31]],tint(base,1.5));
 }else{
  poly([[25,8],[39,8],[39,20],[47,30],[47,44],[42,53],[22,53],[17,44],[17,30],[25,20]],tint(base,.3));
  poly([[27,19],[37,19],[44,31],[44,43],[40,50],[24,50],[20,43],[20,31]],tint(base,1.12));
  const level=frames===1?34:33+Math.sin(phase)*2;
  poly([[21,level],[32,level+1],[43,level],[43,43],[39,49],[25,49],[21,43]],tint(base,.7));
  poly([[26,9],[38,9],[38,18],[26,18]],[146,99,60]);
  poly([[24,28],[27,26],[27,40],[24,43]],tint(base,1.65));
 }
 return im;
}
const project=(name)=>'config_version=5\n\n[application]\nconfig/name="'+name+'"\nrun/main_scene="res://main.tscn"\n[rendering]\nrenderer/rendering_method="gl_compatibility"\n';
export function spriteFiles(args){
 const {size,frames,fps}=args,cols=Math.min(4,frames),rows=Math.ceil(frames/cols);
 const out=new PNG({width:size*cols,height:size*rows}),rects=[];
 for(let i=0;i<frames;i++){
  const frame=spriteFrame(args,i),x=(i%cols)*size,y=Math.floor(i/cols)*size;
  PNG.bitblt(frame,out,0,0,size,size,x,y);
  rects.push({index:i,x,y,width:size,height:size});
 }
 let scene='[gd_scene load_steps='+ (frames+3) +' format=3]\n\n[ext_resource type="Texture2D" path="res://sprite.png" id="1"]\n';
 for(const f of rects) scene+='\n[sub_resource type="AtlasTexture" id="Atlas_'+f.index+'"]\natlas = ExtResource("1")\nregion = Rect2('+[f.x,f.y,size,size].join(', ')+')\n';
 scene+='\n[sub_resource type="SpriteFrames" id="Frames"]\nanimations = [{"frames": ['+
 rects.map(f=>'{"duration": 1.0, "texture": SubResource("Atlas_'+f.index+'")}').join(', ')+
 '], "loop": true, "name": &"idle", "speed": '+fps+'.0}]\n\n[node name="AssetPreview" type="Node2D"]\n\n[node name="Sprite" type="AnimatedSprite2D" parent="."]\nposition = Vector2(160, 120)\ntexture_filter = 1\nsprite_frames = SubResource("Frames")\nanimation = &"idle"\nautoplay = "idle"\n';
 return new Map([['sprite.png',png(out)],['atlas.json',JSON.stringify({schemaVersion:1,frames:rects,fps,loop:true,pivot:{x:.5,y:.5}},null,2)],['project.godot',project('Sprite Preview')],['main.tscn',scene]]);
}
export function textureFiles({kind,size,color,seed}){
 const base=rgbOf(color),out=new PNG({width:size,height:size}),normal=new PNG({width:size,height:size}),rough=new PNG({width:size,height:size});
 const phase=seed*.61803398875;
 const field=(x,y)=>{
  const a=x/size*Math.PI*2,b=y/size*Math.PI*2;
  const noise=.5+.22*Math.sin(a*3+b*2+phase)+.14*Math.cos(a*7-b*5+phase)+.08*Math.sin(a*13+b*11+phase);
  if(kind==='wood')return .5+.28*Math.sin(a*6+Math.sin(b*2+phase)*1.2)+.17*(noise-.5);
  if(kind==='metal')return .5+.08*Math.sin(a*20+phase)+.09*(noise-.5);
  return noise;
 };
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const h=field(x,y),dx=(field(x+1,y)-field(x-1,y))*2.5,dy=(field(x,y+1)-field(x,y-1))*2.5,len=Math.hypot(dx,dy,1);
  set(out,x,y,rgba(tint(base,.62+h*.76)));
  set(normal,x,y,rgba([clamp(127.5*(-dx/len+1)),clamp(127.5*(-dy/len+1)),clamp(127.5*(1/len+1))]));
  const r=clamp((kind==='metal'?.28:kind==='wood'?.66:.78)*255+(h-.5)*58);
  set(rough,x,y,[r,r,r,255]);
 }
 const material='[gd_resource type="StandardMaterial3D" load_steps=4 format=3]\n\n[ext_resource type="Texture2D" path="res://albedo.png" id="1"]\n[ext_resource type="Texture2D" path="res://normal.png" id="2"]\n[ext_resource type="Texture2D" path="res://roughness.png" id="3"]\n\n[resource]\nalbedo_texture = ExtResource("1")\nnormal_enabled = true\nnormal_texture = ExtResource("2")\nroughness_texture = ExtResource("3")\nmetallic = '+(kind==='metal'?'0.85':'0.0')+'\n';
 const scene='[gd_scene load_steps=3 format=3]\n\n[ext_resource type="Material" path="res://material.tres" id="1"]\n[sub_resource type="BoxMesh" id="Mesh"]\nmaterial = ExtResource("1")\n\n[node name="Preview" type="Node3D"]\n[node name="Mesh" type="MeshInstance3D" parent="."]\nmesh = SubResource("Mesh")\n[node name="Camera" type="Camera3D" parent="."]\nposition = Vector3(0, 0, 3)\ncurrent = true\n[node name="Light" type="DirectionalLight3D" parent="."]\nrotation_degrees = Vector3(-30,-30,0)\n';
 return new Map([['albedo.png',png(out)],['normal.png',png(normal)],['roughness.png',png(rough)],['material.tres',material],['project.godot',project('Material Preview')],['main.tscn',scene]]);
}
export function staticImageFiles(bytes){
 return new Map([['image.png',bytes],['project.godot',project('AI Image Preview')],
 ['main.tscn','[gd_scene load_steps=2 format=3]\n[ext_resource type="Texture2D" path="res://image.png" id="1"]\n[node name="Preview" type="Node2D"]\n[node name="Image" type="Sprite2D" parent="."]\nposition = Vector2(320,240)\ntexture = ExtResource("1")\n']]);
}
export {project};
