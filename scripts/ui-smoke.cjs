// Optional real-browser smoke test for the local dashboard; all traffic is loopback.
const {chromium}=require('playwright');
const {once}=require('node:events');
const {randomBytes}=require('node:crypto');
const {mkdtempSync,rmSync,readFileSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join,resolve}=require('node:path');
const assert=require('node:assert/strict');
const squid=require('flying-squid');
const {Manager}=require('../dist/manager'),{Store}=require('../dist/store'),{http}=require('../dist/http');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const folder=mkdtempSync(join(tmpdir(),'diamond-browser-'));let browser,app,fixture,manager;try{
 const options=structuredClone(require('flying-squid/config/default-settings.json'));
 Object.assign(options,{host:'127.0.0.1',port:0,version:'1.16.5',logging:false,worldFolder:undefined,'online-mode':false,'view-distance':2});
 fixture=squid.createMCServer(options);const [port]=await once(fixture,'listening');await fixture.waitForReady();
 const cfg={key:randomBytes(32).toString('hex'),token:randomBytes(32).toString('hex'),clientId:'',listen:'127.0.0.1',port:0,dataDir:folder,maxAccounts:8,maxActive:4,maxWorkerRss:600*1024*1024,retries:0,servers:[{id:'mock',label:'Local loopback fixture',host:'127.0.0.1',port,version:'1.16.5',authorization:'Owned local test fixture only',allowReconnect:false,allowChat:true,allowInventory:true,allowPlayerInfo:true,allowViewer:true,testOnly:true}]};
 manager=new Manager(cfg,new Store(folder));app=http(manager,resolve('web'));app.listen(0,'127.0.0.1');await once(app,'listening');const url='http://127.0.0.1:'+app.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:1440,height:900}});await context.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort());
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.waitForSelector('#hero-action');await page.locator('#hero-action').click();await page.locator('#token-input').fill(cfg.token);await page.locator('#token-form button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#runtime-label').textContent==='Runtime connected');
 await page.locator('[data-tab=accounts]').click();await page.locator('#new-account').click();await page.locator('#account-label').fill('Loopback smoke account');await page.locator('#account-server').selectOption('mock');await page.locator('#account-form button[type=submit]').click();
 await page.getByRole('button',{name:'Start',exact:true}).waitFor();await page.getByRole('button',{name:'Start',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#accounts-table').textContent.includes('online'),{},{timeout:35000});
 const account=[...manager.accounts.values()][0];assert.equal(account.state,'online');const player=fixture.players.find(p=>p.username===account.username);assert.ok(player);player.chat('BROWSER_SMOKE_CHAT');
 await page.locator('[data-detail=chat]').click();await page.waitForFunction(()=>document.querySelector('#detail-content').textContent.includes('BROWSER_SMOKE_CHAT'),{},{timeout:15000}).catch(async()=>{await page.locator('[data-detail=chat]').click();await page.waitForFunction(()=>document.querySelector('#detail-content').textContent.includes('BROWSER_SMOKE_CHAT'))});
 await page.locator('[data-detail=viewer]').click();await page.waitForFunction(()=>document.querySelector('#detail-content').textContent.includes('Block-based POV'),{},{timeout:15000});
 if(process.env.UI_SCREEN_DIR)await page.screenshot({path:join(process.env.UI_SCREEN_DIR,'diamond-desktop.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.locator('[data-tab=overview]').click();await sleep(500);const dimensions=await page.evaluate(()=>({inner:innerWidth,width:document.documentElement.scrollWidth}));assert.ok(dimensions.width<=dimensions.inner+1,JSON.stringify(dimensions));
 if(process.env.UI_SCREEN_DIR)await page.screenshot({path:join(process.env.UI_SCREEN_DIR,'diamond-mobile.png'),fullPage:true});
 await page.locator('[data-tab=accounts]').click();await page.getByRole('button',{name:'Stop',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#accounts-table').textContent.includes('offline'),{},{timeout:15000});
 assert.ok(errors.length===0,errors.join('\n'));
 console.log('PASS browser desktop + mobile: actual local API unlock, account creation, live spawn, chat, block POV, stop, no horizontal overflow or JS exceptions');
 // Test literal static preview fail-closed without using hosted login or production.
 const preview=await browser.newContext({viewport:{width:1440,height:900}});await preview.route('**/*',route=>{
 const dest=route.request().url();if(!dest.startsWith(url+'/'))return route.abort();
 if(dest===url+'/')return route.fulfill({contentType:'text/html',body:readFileSync('web/index.html','utf8').replace('content="local"','content="preview"')});
 if(dest.includes('/api/'))throw Error('Preview attempted API access');return route.continue();
 });const p=await preview.newPage();await p.goto(url);await p.waitForFunction(()=>document.querySelector('#runtime-label').textContent.includes('Preview'));
 assert.equal(await p.locator('#metric-online').textContent(),'—');await p.locator('#hero-action').click();assert.equal(await p.locator('#token-input').isVisible(),false);console.log('PASS static preview: disconnected, no credentials, no API');
 if(process.env.UI_SCREEN_DIR){await p.locator('[data-tab=overview]').click();await p.screenshot({path:join(process.env.UI_SCREEN_DIR,'diamond-preview.png'),fullPage:true})}
 } finally{
 if(browser)await browser.close();if(app){app.closeAllConnections();app.close()}if(manager)await manager.shutdown();if(fixture){await sleep(500);await fixture.quit()}rmSync(folder,{recursive:true,force:true})
 }
})().then(()=>process.exit(0),err=>{console.error(err);process.exit(1)});
