#!/usr/bin/env node
// The transport is intentionally local. Do not expose it without TLS and
// a separately authorized secure proxy or MCP tunnel.
import {createRemoteBridge} from './http-bridge.mjs';
import {tools,callTool} from './server.mjs';

const host=process.env.GAME_ARTIST_REMOTE_BIND??'127.0.0.1';
const port=Number(process.env.GAME_ARTIST_REMOTE_PORT??'8789');
if(!['127.0.0.1','::1'].includes(host))throw Error('REMOTE_MCP_REJECTED: loopback only');
if(!Number.isSafeInteger(port)||port<0||port>65535)throw Error('REMOTE_MCP_REJECTED: invalid port');
const readOnly=[
 'health','asset_get','document_query','render_preview','render_cutout_preview','validate_asset','style_profile_get','style_validate',
 'asset_pipeline_status','asset_package_inspect','asset_package_preview'
];
const writable=['asset_create','document_apply_ops','generate_sprite','generate_texture','generate_3d_model','generate_comfy_image'];
const allowed=new Set([...readOnly,...writable]);
const registered=tools.filter(t=>allowed.has(t.name)).map(t=>({...t,annotations:{
 title:t.name,readOnlyHint:readOnly.includes(t.name),destructiveHint:false,
 idempotentHint:readOnly.includes(t.name),openWorldHint:false
}}));
const server=createRemoteBridge({
 token:process.env.GAME_ARTIST_REMOTE_BEARER_TOKEN,
 readOnlyToken:process.env.GAME_ARTIST_REMOTE_READONLY_TOKEN??null,
 readOnlyToolNames:readOnly,tools:registered,callTool,
 heavyToolNames:['render_preview','render_cutout_preview','generate_3d_model','generate_comfy_image'],
 maxConcurrent:1,maxCallsPerMinute:120,maxHeavyPerMinute:8,
 allowedOrigins:['https://chatgpt.com','https://chat.openai.com'],
 onAudit:x=>process.stderr.write('GAME_ARTIST_REMOTE_AUDIT '+JSON.stringify(x)+'\n')
});
server.listen(port,host,()=>process.stderr.write('GAME_ARTIST_REMOTE_READY '+JSON.stringify({bind:host,port:server.address().port,route:'/mcp',tools:registered.length,hasTLS:false})+'\n'));
