import {createBot,type Bot} from 'mineflayer';
import {connect} from 'node:net';
import {Vault} from './vault';
import {MicrosoftDeviceAuth,type Identity} from './auth';
import type {WorkerInit,WorkerMessage,View} from './types';
let bot:Bot|undefined;let timer:NodeJS.Timeout|undefined;let stopping=false;let ended=false;let online=false;let transportReason:string|null=null;let kickedReason:string|null=null;let pending:WorkerInit|undefined;let identity:Identity|undefined;
const send=(msg:WorkerMessage)=>{if(process.connected)process.send!(msg)};
const clean=(s:unknown)=>String(s??'').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,350);
function end(reason:string,retryable=false){
  if(ended)return;ended=true;if(timer)clearInterval(timer);
  send({type:'end',reason:clean(reason),retryable:retryable&&!stopping&&!kickedReason});
  try{bot?.quit('Session closed')}catch{}
  setTimeout(()=>process.exit(0),150).unref();
}
function stop(){stopping=true;end('Stopped by operator')}
process.on('disconnect',stop);process.on('SIGTERM',stop);
process.on('uncaughtException',()=>end('Unexpected worker error'));process.on('unhandledRejection',()=>end('Unexpected worker rejection'));
const retryCodes=new Set(['ECONNRESET','ETIMEDOUT','EPIPE','ENETUNREACH','EHOSTUNREACH','ECONNREFUSED']);
async function authenticate(init:WorkerInit){
  pending=init;
  if(init.server.testOnly){
    if(init.server.host!=='127.0.0.1'||!init.testUsername)throw Error('Local-only test mode required');
    send({type:'profile',username:init.testUsername,profileId:'test:'+init.account.id});return;
  }
  const vault=new Vault(init.dataDir+'/credentials',Buffer.from(process.env.DIAMOND_STORAGE_KEY??'','hex'));
  identity=await new MicrosoftDeviceAuth(vault,init.clientId).authenticate(init.account.id,code=>send({type:'device',code}));
  if(stopping||ended)return;
  send({type:'profile',username:identity.profile.name,profileId:identity.profile.id});
}
function viewSnapshot(b:Bot):View|null{
  if(!b.entity)return null;
  const p=b.entity.position;const blocks:View['blocks']=[];const origin=p.floored();
  // Read actual loaded blocks only, never request movement or extra chunks.
  for(let x=-5;x<=5;x++)for(let y=-3;y<=4;y++)for(let z=-5;z<=5;z++){
    const block=b.blockAt(origin.offset(x,y,z));if(block&&block.boundingBox==='block')blocks.push({x:block.position.x,y:block.position.y,z:block.position.z,name:block.name});
  }
  return {capturedAt:new Date().toISOString(),position:{x:p.x,y:p.y,z:p.z},yaw:b.entity.yaw,pitch:b.entity.pitch,blocks};
}
function connectBot(init:WorkerInit){
  if(stopping||ended)return;
  send({type:'connecting'});const s=init.server;const i=identity;
  if(!s.testOnly&&!i)throw Error('Authentication not complete');
  // TCP explicitly targets the operator-approved address; no unreviewed SRV target.
  bot=createBot({host:s.host,port:s.port,version:s.version,username:s.testOnly?init.testUsername!:i!.profile.name,
    auth:s.testOnly?'offline':(client,options)=>{
      client.session={accessToken:i!.token,selectedProfile:i!.profile};
      Object.assign(client,i!.certificates);client.username=i!.profile.name;
      (options as typeof options & {haveCredentials:boolean}).haveCredentials=true;options.accessToken=i!.token;options.connect!(client);
    },
    connect:client=>{const socket=connect(s.port,s.host);client.setSocket(socket)},
    physicsEnabled:false,respawn:false,viewDistance:'tiny',hideErrors:true,logErrors:false});
  bot.on('error',err=>{const code=(err as NodeJS.ErrnoException).code;transportReason=code&&retryCodes.has(code)?code:null;send({type:'error',message:transportReason?'Network error: '+transportReason:'Protocol or authentication error'});end(transportReason??'Protocol or authentication error',!!transportReason)});
  bot.on('kicked',reason=>{kickedReason=clean(typeof reason==='string'?reason:JSON.stringify(reason));end('Server disconnected: '+kickedReason)});
  bot.on('end',reason=>end(kickedReason??transportReason??clean(reason||'Connection closed'),!!transportReason));
  bot.once('spawn',()=>{
    if(ended||!bot)return;online=true;send({type:'online',username:bot.username,version:bot.version});
    const report=()=>{
      if(!bot||!online||ended)return;
      const now=new Date().toISOString();const self=bot.players[bot.username];const mem=process.memoryUsage();
      send({type:'snapshot',latencyMs:typeof self?.ping==='number'&&self.ping>=0?self.ping:null,
        inventory:s.allowInventory?{capturedAt:now,items:bot.inventory.items().map(item=>({slot:item.slot,name:item.name,count:item.count,displayName:item.displayName}))}:null,
        players:s.allowPlayerInfo?{capturedAt:now,players:Object.values(bot.players).slice(0,250).map(p=>({username:p.username,ping:typeof p.ping==='number'&&p.ping>=0?p.ping:null}))}:null,
        view:s.allowViewer?viewSnapshot(bot):null,rssBytes:mem.rss,heapUsedBytes:mem.heapUsed});
    };report();timer=setInterval(report,2000);
  });
  bot.on('messagestr',message=>{if(s.allowChat&&online&&!ended)send({type:'chat',text:clean(message).slice(0,350)})});
}
process.on('message',async (m:any)=>{
  try{
    if(m.type==='init'&&!pending)await authenticate(m as WorkerInit);
    else if(m.type==='proceed'&&pending&&!bot)connectBot(pending);
    else if(m.type==='stop')stop();
  }catch{end('Authentication or connection setup failed; check app configuration and account access')}
});
