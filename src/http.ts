import {createServer,type IncomingMessage,type ServerResponse} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {ClientError,Manager} from './manager';
const mime:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.json':'application/json'};
function json(res:ServerResponse,code:number,value:unknown){res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
async function body(req:IncomingMessage){
  if(!req.headers['content-type']?.startsWith('application/json'))throw new ClientError('JSON required',415);
  const chunks:Buffer[]=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>8192)throw new ClientError('Request too large',413);chunks.push(chunk)}try{const v=JSON.parse(Buffer.concat(chunks).toString());if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v}catch{throw new ClientError('Invalid JSON')}
}
export function http(manager:Manager,webRoot=resolve('web')){
  const token=Buffer.from('Bearer '+manager.cfg.token);
  let windowStart=Date.now(),requests=0;
  return createServer({requestTimeout:15000,headersTimeout:8000,maxHeaderSize:8192},async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    try{
      const host=req.headers.host??'';if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host))throw new ClientError('Use the local runtime address',403);
      const origin=req.headers.origin;if(origin&&origin!=='http://'+host&&origin!=='https://'+host)throw new ClientError('Cross-origin request rejected',403);
      const path=new URL(req.url??'/','http://localhost').pathname;
      if(path==='/healthz'&&req.method==='GET')return json(res,200,{ok:true});
      if(path==='/runtime-config.js'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});res.end('window.DIAMOND_LOCAL_RUNTIME=true;');return}
      if(path.startsWith('/api/')){
        if(Date.now()-windowStart>=60000){windowStart=Date.now();requests=0}if(++requests>600)throw new ClientError('Request limit reached',429);
        const supplied=Buffer.from(req.headers.authorization??'');if(supplied.length!==token.length||!timingSafeEqual(supplied,token))throw new ClientError('Local admin token required',401);
        if(req.method==='GET'&&path==='/api/status')return json(res,200,manager.status());
        if(req.method==='GET'&&path==='/api/servers')return json(res,200,{servers:manager.listServers()});
        if(req.method==='POST'&&path==='/api/accounts'){const b=await body(req);return json(res,201,{account:manager.create(b.label,b.serverId)})}
        const match=path.match(/^\/api\/accounts\/([a-f0-9-]{36})(?:\/(start|stop|history|chat|inventory|players|viewer))?$/);
        if(!match)throw new ClientError('Not found',404);const id=match[1]!;const action=match[2];
        if(req.method==='PATCH'&&!action){const b=await body(req);return json(res,200,{account:manager.assign(id,b.serverId)})}
        if(req.method==='POST'&&action==='start')return json(res,202,{account:manager.start(id)});
        if(req.method==='POST'&&action==='stop')return json(res,202,{account:manager.stop(id)});
        if(req.method==='GET'){
          if(action==='history')return json(res,200,manager.history(id));
          if(action==='chat')return json(res,200,manager.messages(id));
          if(action==='inventory')return json(res,200,manager.inventory(id));
          if(action==='players')return json(res,200,manager.playerList(id));
          if(action==='viewer')return json(res,200,manager.viewer(id));
        }
        throw new ClientError('Not found',404);
      }
      if(req.method!=='GET'&&req.method!=='HEAD')throw new ClientError('Method not allowed',405);
      const requested=decodeURIComponent(path==='/'?'/index.html':path);const file=resolve(webRoot,'.'+requested);if(!file.startsWith(webRoot+sep)||!mime[extname(file)])throw new ClientError('Not found',404);
      const info=await stat(file).catch(()=>null);if(!info?.isFile()||info.size>5_000_000)throw new ClientError('Not found',404);
      res.writeHead(200,{'Content-Type':mime[extname(file)]!,'Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:await readFile(file));
    }catch(e){if(!res.headersSent)json(res,e instanceof ClientError?e.status:500,{error:e instanceof ClientError?e.message:'Internal runtime error'});else res.end()}
  });
}
