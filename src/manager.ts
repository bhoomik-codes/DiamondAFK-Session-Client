import {fork,type ChildProcess} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import type {Config} from './config';
import type {Account,Server,WorkerMessage,SessionEvent,Snapshot,Players,View} from './types';
import {Store} from './store';
type Live={child:ChildProcess;timeout:NodeJS.Timeout;startedAt:number|null;attempt:number;ending:boolean;reportedEnd:boolean;retryable:boolean;rssBytes:number;heapUsedBytes:number};
export class ClientError extends Error{constructor(message:string,readonly status=400){super(message)}}
export class Manager{
  readonly accounts=new Map<string,Account>();private readonly lives=new Map<string,Live>();private readonly retryTimers=new Map<string,NodeJS.Timeout>();private readonly chat=new Map<string,{at:string;text:string}[]>();private readonly snapshots=new Map<string,Snapshot>();private readonly players=new Map<string,Players>();private readonly views=new Map<string,View>();private shuttingDown=false;private lastStart=0;
  constructor(readonly cfg:Config,readonly store:Store){
    for(const a of store.accounts()){
      const s=cfg.servers.find(s=>s.id===a.serverId);const interrupted=!['offline','error'].includes(a.state);
      const account:Account={...a,state:interrupted?'offline':a.state,server:s?this.address(s):'Unconfigured',version:s?.version??'Unknown',uptimeMs:0,latencyMs:null,playerCount:null};
      this.accounts.set(a.id,account);if(interrupted){account.disconnectReason='Runtime restarted; session not automatically resumed';this.event(account,'recovery',account.disconnectReason)}
    }
  }
  private address(s:Server){return s.host+':'+s.port}
  server(id:string){const s=this.cfg.servers.find(s=>s.id===id);if(!s)throw new ClientError('Server is not in the authorized allowlist',404);return s}
  account(id:string){const a=this.accounts.get(id);if(!a)throw new ClientError('Account not found',404);return a}
  publicAccount(a:Account){const {profileId,...safe}=a;return {...safe,uptimeMs:this.lives.get(a.id)?.startedAt&&a.state==='online'?Date.now()-this.lives.get(a.id)!.startedAt!:0}}
  status(){const m=process.memoryUsage();return {accounts:[...this.accounts.values()].map(a=>this.publicAccount(a)),resources:{rssBytes:m.rss+[...this.lives.values()].reduce((n,w)=>n+w.rssBytes,0),heapUsedBytes:m.heapUsed+[...this.lives.values()].reduce((n,w)=>n+w.heapUsedBytes,0),uptimeSec:process.uptime(),activeWorkers:this.lives.size,maxActive:this.cfg.maxActive},events:this.store.events()}}
  listServers(){return this.cfg.servers.map(({authorization,...s})=>s)}
  create(label:unknown,serverId:unknown){
    if(this.shuttingDown)throw new ClientError('Runtime stopping',503);
    if(typeof label!=='string'||label.trim().length<1||label.length>80||/[\u0000-\u001f]/.test(label)||typeof serverId!=='string')throw new ClientError('Enter a valid account label and server');
    if(this.accounts.size>=this.cfg.maxAccounts)throw new ClientError('Account limit reached',429);
    const s=this.server(serverId);const a:Account={id:randomUUID(),label:label.trim(),serverId,server:this.address(s),version:s.version,username:null,profileId:null,state:'offline',uptimeMs:0,latencyMs:null,lastConnectedAt:null,disconnectReason:null,lastError:null,playerCount:null};
    this.accounts.set(a.id,a);this.store.put(a);this.event(a,'created','Account configured');return this.publicAccount(a);
  }
  assign(id:string,serverId:unknown){const a=this.account(id);if(this.lives.has(id)||this.retryTimers.has(id))throw new ClientError('Stop the account before reassignment',409);if(typeof serverId!=='string')throw new ClientError('Server is required');const s=this.server(serverId);a.serverId=s.id;a.server=this.address(s);a.version=s.version;a.state='offline';this.clearSnapshots(a);this.event(a,'assigned','Assigned to '+s.label);return this.publicAccount(a)}
  private event(a:Account,type:string,message:string){
    const e:SessionEvent={at:new Date().toISOString(),accountId:a.id,type,message:message.slice(0,350)};
    this.store.put(a);this.store.record(e);console.log(JSON.stringify({level:'info',...e}));
  }
  private clearSnapshots(a:Account){delete a.deviceCode;a.latencyMs=null;a.playerCount=null;this.snapshots.delete(a.id);this.players.delete(a.id);this.views.delete(a.id);this.chat.delete(a.id)}
  start(id:string,attempt=0){
    const a=this.account(id);const s=this.server(a.serverId);
    if(this.shuttingDown)throw new ClientError('Runtime stopping',503);
    if(this.lives.has(id)||this.retryTimers.has(id))throw new ClientError('Session already active',409);
    if(this.lives.size+this.retryTimers.size>=this.cfg.maxActive)throw new ClientError('Concurrent session limit reached',429);
    if(!s.testOnly&&!this.cfg.clientId)throw new ClientError('Microsoft application ID is not configured',503);
    // Global rate limit applies to explicit and recovery starts.
    if(Date.now()-this.lastStart<400)throw new ClientError('Wait before starting another session',429);
    this.lastStart=Date.now();this.clearSnapshots(a);a.lastError=null;a.disconnectReason=null;a.state=s.testOnly?'connecting':'authenticating';
    const child=fork(join(__dirname,'worker.js'),[],{execArgv:['--max-old-space-size=192'],env:{PATH:process.env.PATH,HOME:process.env.HOME,LANG:'C.UTF-8',DIAMOND_STORAGE_KEY:this.cfg.key},stdio:['ignore','ignore','ignore','ipc']});
    const w:Live={child,timeout:setTimeout(()=>this.fail(a,'Authentication timed out'),600_000),startedAt:null,attempt,ending:false,reportedEnd:false,retryable:false,rssBytes:0,heapUsedBytes:0};this.lives.set(id,w);
    this.event(a,'start_requested','Session start requested');
    child.on('message',(m:WorkerMessage)=>{if(this.lives.get(id)===w&&!w.ending)this.receive(a,w,m)});
    child.once('error',()=>{if(this.lives.get(id)===w)this.fail(a,'Worker process error')});
    child.once('exit',(code,signal)=>{this.exited(a,w,code,signal)});
    child.send({type:'init',account:a,server:s,dataDir:this.cfg.dataDir,clientId:this.cfg.clientId,testUsername:s.testOnly?'Test_'+a.id.replace(/-/g,'').slice(0,10):undefined},e=>{if(e)this.fail(a,'Worker IPC error')});
    return this.publicAccount(a);
  }
  private deadline(a:Account,w:Live,ms:number,message:string){clearTimeout(w.timeout);w.timeout=setTimeout(()=>this.fail(a,message),ms)}
  private fail(a:Account,reason:string){const w=this.lives.get(a.id);if(!w||w.ending)return;w.ending=true;w.reportedEnd=true;a.state='error';a.lastError=reason;a.disconnectReason=reason;this.clearSnapshots(a);this.event(a,'error',reason);w.child.kill('SIGKILL');}
  private receive(a:Account,w:Live,m:WorkerMessage){
    switch(m.type){
      case 'device':a.deviceCode=m.code;this.event(a,'auth_required','Microsoft device sign-in required');break;
      case 'profile':
        delete a.deviceCode;
        if((a.profileId&&a.profileId!==m.profileId)||[...this.accounts.values()].some(x=>x.id!==a.id&&x.profileId===m.profileId)){
          this.fail(a,'Account identity differs or is already registered');return;
        }
        a.profileId=m.profileId;a.username=m.username;this.event(a,this.server(a.serverId).testOnly?'test_identity':'authenticated',this.server(a.serverId).testOnly?'Local test identity resolved; no Microsoft login':'Minecraft profile resolved');w.child.send({type:'proceed'},err=>{if(err)this.fail(a,'Worker IPC error')});break;
      case 'connecting':a.state='connecting';this.event(a,'connecting','Connecting to approved server');this.deadline(a,w,30_000,'Connection timed out');break;
      case 'online':a.state='online';a.username=m.username;a.version=m.version;a.lastConnectedAt=new Date().toISOString();w.startedAt=Date.now();this.event(a,'online','Server spawn confirmed');this.deadline(a,w,15_000,'Worker heartbeat timed out');break;
      case 'error':a.lastError=m.message;this.event(a,'runtime_error',m.message);break;
      case 'end':
        w.reportedEnd=true;w.retryable=m.retryable;a.disconnectReason=m.reason;a.state='offline';this.clearSnapshots(a);this.event(a,'disconnected',m.reason);this.deadline(a,w,1000,'Worker did not exit');break;
      case 'chat':{
        const lines=this.chat.get(a.id)??[];lines.push({at:new Date().toISOString(),text:m.text});if(lines.length>100)lines.shift();this.chat.set(a.id,lines);break;
      }
      case 'snapshot':
        if(a.state!=='online')return;
        a.latencyMs=m.latencyMs;a.playerCount=m.players?.players.length??null;if(m.players)this.players.set(a.id,m.players);if(m.inventory)this.snapshots.set(a.id,m.inventory);if(m.view)this.views.set(a.id,m.view);w.rssBytes=m.rssBytes;w.heapUsedBytes=m.heapUsedBytes;
        if(m.rssBytes>this.cfg.maxWorkerRss){this.fail(a,'Worker exceeded memory budget');return}
        this.deadline(a,w,15_000,'Worker heartbeat timed out');break;
    }
  }
  private exited(a:Account,w:Live,code:number|null,signal:NodeJS.Signals|null){
    if(this.lives.get(a.id)!==w)return;clearTimeout(w.timeout);this.lives.delete(a.id);this.clearSnapshots(a);
    if(w.ending||this.shuttingDown){if(a.state==='stopping'){a.state='offline';this.event(a,'stopped','Worker stopped')}return}
    if(!w.reportedEnd){a.state='error';a.lastError='Worker exited unexpectedly';a.disconnectReason=a.lastError;this.event(a,'crash',a.lastError);return}
    if(w.retryable&&this.server(a.serverId).allowReconnect&&w.attempt<this.cfg.retries){
      a.state='retry_wait';const wait= Math.min(30_000,3000*2**w.attempt);this.event(a,'reconnect_scheduled','Transport recovery in '+wait/1000+' seconds');
      const timer=setTimeout(()=>{this.retryTimers.delete(a.id);if(this.shuttingDown)return;try{this.start(a.id,w.attempt+1)}catch{a.state='offline';this.event(a,'reconnect_skipped','Capacity or rate limit; manual start required')}},wait);this.retryTimers.set(a.id,timer);
    }else if(w.retryable){this.event(a,'reconnect_disabled','Transport recovery not permitted or retry limit reached')}
  }
  stop(id:string){const a=this.account(id);const r=this.retryTimers.get(id);if(r){clearTimeout(r);this.retryTimers.delete(id)}const w=this.lives.get(id);
    if(w){w.ending=true;a.state='stopping';a.disconnectReason='Stopped by operator';this.clearSnapshots(a);this.event(a,'stop_requested','Operator requested shutdown');clearTimeout(w.timeout);w.timeout=setTimeout(()=>w.child.kill('SIGKILL'),1500);w.child.send({type:'stop'},err=>{if(err)w.child.kill('SIGKILL')});}
    else{a.state='offline';a.disconnectReason='Stopped by operator';this.clearSnapshots(a);this.event(a,'stopped','Stopped by operator')}return this.publicAccount(a);
  }
  history(id:string){this.account(id);return {events:this.store.events(id)}}
  messages(id:string){const a=this.account(id);if(!this.server(a.serverId).allowChat)throw new ClientError('Chat monitoring is not permitted',403);return {messages:this.chat.get(id)??[]}}
  inventory(id:string){const a=this.account(id);if(!this.server(a.serverId).allowInventory)throw new ClientError('Inventory monitoring is not permitted',403);return this.snapshots.get(id)??{capturedAt:null,items:[]}}
  playerList(id:string){const a=this.account(id);if(!this.server(a.serverId).allowPlayerInfo)throw new ClientError('Player-list monitoring is not permitted',403);return this.players.get(id)??{capturedAt:null,players:[]}}
  viewer(id:string){const a=this.account(id);if(!this.server(a.serverId).allowViewer)throw new ClientError('Viewer is not permitted',403);const v=this.views.get(id);if(!v)throw new ClientError('No live world snapshot',404);return v}
  async shutdown(){this.shuttingDown=true;for(const id of this.accounts.keys())if(this.lives.has(id)||this.retryTimers.has(id))this.stop(id);const start=Date.now();while(this.lives.size&&Date.now()-start<2500)await new Promise(r=>setTimeout(r,50));for(const w of this.lives.values()){clearTimeout(w.timeout);w.child.kill('SIGKILL')}if(this.lives.size){await new Promise(r=>setTimeout(r,300));}this.store.close();}
}
