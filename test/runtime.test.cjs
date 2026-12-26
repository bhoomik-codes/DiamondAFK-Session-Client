const test=require('node:test'),assert=require('node:assert/strict');
const {mkdtempSync,rmSync,readFileSync,writeFileSync}=require('node:fs'),{tmpdir}=require('node:os'),{join}=require('node:path'),{randomBytes}=require('node:crypto'),{once}=require('node:events');
const {Vault}=require('../dist/vault'),{validateServers}=require('../dist/config'),{Store}=require('../dist/store'),{Manager}=require('../dist/manager'),{http}=require('../dist/http');
const net=require('node:net'),squid=require('flying-squid');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,timeout=20000){const t=Date.now();while(Date.now()-t<timeout){const result=fn();if(result)return result;await wait(75)}throw Error('Timed out waiting for observed event')}
function setup(servers){const dataDir=mkdtempSync(join(tmpdir(),'diamond-test-'));const cfg={key:randomBytes(32).toString('hex'),token:randomBytes(32).toString('hex'),clientId:'',listen:'127.0.0.1',port:0,dataDir,maxAccounts:8,maxActive:4,maxWorkerRss:600*1024*1024,retries:1,servers};const store=new Store(dataDir);const manager=new Manager(cfg,store);return {cfg,store,manager,async close(){await manager.shutdown();rmSync(dataDir,{recursive:true,force:true})}}}
const permit=(port,version='1.16.5',id='local',overrides={})=>({id,label:id,host:'127.0.0.1',port,version,authorization:'Local mock server owned by this test process',allowReconnect:false,allowChat:true,allowInventory:true,allowPlayerInfo:true,allowViewer:true,testOnly:true,...overrides});
async function localServer(version){const options=structuredClone(require('flying-squid/config/default-settings.json'));Object.assign(options,{host:'127.0.0.1',port:0,version,logging:false,worldFolder:undefined,'online-mode':false,'view-distance':2,'max-players':8,generation:{name:'diamond_square',options:{seed:2116746182,worldHeight:80}}});const server=squid.createMCServer(options);const [port]=await once(server,'listening');await server.waitForReady();return {server,port}}
test('AES-256-GCM cache encrypts, authenticates and isolates accounts',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'vault-'));try{const key=randomBytes(32),v=new Vault(dir,key);const a=v.cache('account-A')({cacheName:'msal',username:'unused'});const b=v.cache('account-B')({cacheName:'msal',username:'unused'});await a.setCached({access:'sensitive-value'});await a.setCachedPartial({refresh:'second-secret'});assert.deepEqual(await a.getCached(),{access:'sensitive-value',refresh:'second-secret'});assert.deepEqual(await b.getCached(),{});const blob=readFileSync(join(dir,'account-A_msal.enc'));assert.equal(blob.includes(Buffer.from('sensitive-value')),false);assert.throws(()=>new Vault(dir,randomBytes(32)).read('account-A_msal'));writeFileSync(join(dir,'account-B_msal.enc'),blob);await assert.rejects(b.getCached());blob[blob.length-1]^=1;writeFileSync(join(dir,'account-A_msal.enc'),blob);await assert.rejects(a.getCached());}finally{rmSync(dir,{recursive:true,force:true})}
});
test('allowlist rejects unauthorized/non-loopback test destinations',()=>{assert.throws(()=>validateServers([permit(25565,'1.16.5','bad',{authorization:''})],true));assert.throws(()=>validateServers([permit(25565,'1.16.5','bad',{host:'example.com'})],true));assert.throws(()=>validateServers([permit(25565)]));assert.equal(validateServers([permit(25565)],true)[0].allowReconnect,false)});
test('API authorization, request validation, account separation, and restart recovery',async()=>{
 const x=setup([permit(25565)]);const server=http(x.manager);server.listen(0,'127.0.0.1');await once(server,'listening');const url='http://127.0.0.1:'+server.address().port;const headers={Authorization:'Bearer '+x.cfg.token,'Content-Type':'application/json'};
 try{assert.equal((await fetch(url+'/api/status')).status,401);assert.equal((await fetch(url+'/api/status',{headers:{...headers,Origin:'https://external.example'}})).status,403);assert.equal((await fetch(url+'/healthz')).status,200);
 const create=async(label,serverId='local')=>fetch(url+'/api/accounts',{method:'POST',headers,body:JSON.stringify({label,serverId})});
 assert.equal((await create('Bad','unknown')).status,404);
 const a=(await (await create('Alpha')).json()).account,b=(await (await create('Beta')).json()).account;assert.notEqual(a.id,b.id);assert.equal(a.username,null);const status=await (await fetch(url+'/api/status',{headers})).json();assert.equal(status.accounts.length,2);assert.equal(status.accounts[0].state,'offline');assert.equal('profileId' in status.accounts[0],false);assert.equal(status.accounts[0].latencyMs,null);assert.equal((await fetch(url+'/api/accounts/'+a.id+'/viewer',{headers})).status,404);
 const stored=x.store.accounts()[0];x.store.put({...stored,state:'online'});const restarted=new Manager(x.cfg,x.store);assert.equal(restarted.account(stored.id).state,'offline');assert.match(restarted.account(stored.id).disconnectReason,/not automatically resumed/);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));await x.close()}
});
test('real loopback Java 1.16.5 two accounts, chat, inventory, POV, policy kick, cleanup', {timeout:65000},async()=>{
 const {server,port}=await localServer('1.16.5');const x=setup([permit(port,'1.16.5','local',{allowReconnect:true})]);
 try{
 const a=x.manager.create('Alpha','local'),b=x.manager.create('Beta','local');
 x.manager.start(a.id);await wait(500);x.manager.start(b.id);
 await until(()=>x.manager.account(a.id).state==='online'&&x.manager.account(b.id).state==='online',35000);
 assert.notEqual(x.manager.account(a.id).username,x.manager.account(b.id).username);assert.equal(x.manager.status().resources.activeWorkers,2);assert.equal(x.manager.account(a.id).version,'1.16.5');assert.ok(x.manager.account(a.id).lastConnectedAt);
 const p=server.players.find(p=>p.username===x.manager.account(a.id).username);assert.ok(p);p.chat('LOCAL_TEST_CHAT');
 // Server-owned fixture adds an actual inventory item, not generated client data.
 const Item=require('prismarine-item')('1.16.5');const itemData=require('minecraft-data')('1.16.5').itemsByName.diamond;p.inventory.updateSlot(36,new Item(itemData.id,3));
 await until(()=>x.manager.messages(a.id).messages.some(m=>m.text.includes('LOCAL_TEST_CHAT')));
 await until(()=>x.manager.inventory(a.id).items.some(i=>i.name==='diamond'&&i.count===3));assert.ok(!x.manager.inventory(b.id).items.some(i=>i.name==='diamond'));
 await until(()=>{try{return x.manager.viewer(a.id).blocks.length>0}catch{return false}});await until(()=>x.manager.playerList(a.id).players.length>=1);
 p.kick('Idle policy: no AFK reconnect');await until(()=>x.manager.account(a.id).state==='offline');assert.match(x.manager.account(a.id).disconnectReason,/Idle policy/);assert.equal(x.manager.account(b.id).state,'online');assert.equal(x.manager.inventory(a.id).capturedAt,null);
 x.manager.stop(b.id);await until(()=>x.manager.status().resources.activeWorkers===0);assert.equal(x.manager.account(b.id).state,'offline');assert.equal(x.manager.history(a.id).events.some(e=>e.type==='reconnect_scheduled'),false);
 }finally{await x.close();await wait(500);await server.quit()}
});
test('real loopback Java 1.21.4 spawn and stop',{timeout:55000},async()=>{
 const {server,port}=await localServer('1.21.4');const x=setup([permit(port,'1.21.4')]);
 try{const a=x.manager.create('Modern','local');x.manager.start(a.id);await until(()=>x.manager.account(a.id).state==='online',35000);assert.equal(x.manager.account(a.id).version,'1.21.4');await until(()=>x.manager.playerList(a.id).capturedAt);x.manager.stop(a.id);await until(()=>x.manager.status().resources.activeWorkers===0);assert.equal(x.manager.account(a.id).state,'offline')}finally{await x.close();await wait(500);await server.quit()}
});
test('real refused TCP triggers only bounded explicitly allowed retry; cancellation', {timeout:25000},async()=>{
 const listener=net.createServer();listener.listen(0,'127.0.0.1');await once(listener,'listening');const port=listener.address().port;await new Promise(r=>listener.close(r));
 const x=setup([permit(port,'1.16.5','local',{allowReconnect:true})]);
 try{const a=x.manager.create('Failure','local');x.manager.start(a.id);await until(()=>x.manager.account(a.id).state==='retry_wait',12000);assert.ok(x.manager.history(a.id).events.some(e=>e.type==='reconnect_scheduled'));x.manager.stop(a.id);await wait(3500);assert.equal(x.manager.account(a.id).state,'offline');assert.equal(x.manager.status().resources.activeWorkers,0);assert.equal(x.manager.history(a.id).events.filter(e=>e.type==='start_requested').length,1);
 await wait(500);x.manager.start(a.id);await until(()=>x.manager.history(a.id).events.filter(e=>e.type==='start_requested').length===3,20000);await until(()=>x.manager.status().resources.activeWorkers===0&&x.manager.account(a.id).state==='offline');assert.ok(x.manager.history(a.id).events.some(e=>e.type==='reconnect_disabled'));
 }finally{await x.close()}
});
test('Microsoft auth adapter device-code callback, encrypted token cache, profile validity and missing ID (mock provider only)',async()=>{
 const {MicrosoftDeviceAuth,normalizeDeviceCode}=require('../dist/auth');const dir=mkdtempSync(join(tmpdir(),'auth-unit-'));try{
 const v=new Vault(dir,randomBytes(32));let callback=null;
 const flow=(id,cache,clientId,onCode)=>({getMinecraftJavaToken:async options=>{
   assert.equal(clientId,'registered-id');assert.deepEqual(options,{fetchProfile:true,fetchCertificates:true,fetchEntitlements:true});
   onCode({userCode:'ABCD-EFGH',verificationUri:'https://www.microsoft.com/link',expiresIn:900,deviceCode:'must-not-surface'});
   await cache({username:id,cacheName:'msal'}).setCached({secret:'test-credential'});
   return {token:'mock-token',profile:{id:'profile-id',name:'TestPlayer'},certificates:{}};
 }});
 const result=await new MicrosoftDeviceAuth(v,'registered-id',flow).authenticate('account-id',code=>callback=code);
 assert.equal(result.profile.name,'TestPlayer');assert.equal(callback.userCode,'ABCD-EFGH');assert.equal('deviceCode' in callback,false);assert.ok(Date.parse(callback.expiresAt)>Date.now());
 assert.equal(readFileSync(join(dir,'account-id_msal.enc')).includes(Buffer.from('test-credential')),false);
 assert.equal(normalizeDeviceCode({user_code:'ABC123',verification_uri:'https://microsoft.com/link',expires_in:60}).userCode,'ABC123');
 assert.throws(()=>normalizeDeviceCode({userCode:'ABC123',verificationUri:'https://attacker.example/',expiresIn:60}));await assert.rejects(new MicrosoftDeviceAuth(v,'',flow).authenticate('account-id',()=>{}));
 }finally{rmSync(dir,{recursive:true,force:true})}
});
