const $ = id => document.getElementById(id);
const secure = location.protocol === 'https:' || ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const hosted = document.querySelector('meta[name="diamondafk-runtime"]').content === 'preview' || location.hostname.endsWith('.chatgpt.site') || window.DIAMOND_LOCAL_RUNTIME !== true || !secure;
const activeStates = new Set(['authenticating','connecting','online','retry_wait','stopping']);
let token = '', data = null, servers = [], selectedAccount = null, selectedDetail = 'chat', currentTab='overview', fetching=false, generation=0, toastTimer, viewerCleanup=null, detailRequest=0, detailBusy=false, detailIdentity='', detailSignature='', serverLoaded=false;
const navNames={overview:'Overview',accounts:'Accounts',servers:'Servers',events:'Event log',setup:'Setup guide'};
const connected=()=>!hosted && !!token && data!==null;
const set=(id,text)=>{ $(id).textContent=text; };
function el(tag,text,cls){const x=document.createElement(tag);if(text!==undefined&&text!==null)x.textContent=String(text);if(cls)x.className=cls;return x;}
function toast(message,error=false){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').classList.toggle('error',error);$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,5500);}
function empty(parent,title,description){parent.replaceChildren();const e=$('empty-template').content.cloneNode(true);e.querySelector('strong').textContent=title;e.querySelector('p').textContent=description;parent.append(e);}
function noRuntime(parent,title='No runtime data'){empty(parent,title,hosted?'This hosted preview is disconnected. Launch the independent runtime locally.':'Unlock the local console to read actual session events.');}
async function api(path,method='GET',body){
 if(hosted||!token)throw Error('Runtime not connected.');
 const opts={method,headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(8000)};
 if(body!==undefined){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(body);}
 const res=await fetch(path,opts);const ct=res.headers.get('content-type')||'';
 if(res.status===401){throw Error('Operator authorization required. Check your runtime token.');}
 if(!ct.includes('json'))throw Error('The runtime returned an unexpected response ('+res.status+').');
 const j=await res.json();if(!res.ok)throw Error(j.error||'Runtime request failed ('+res.status+').');return j;
}
function duration(ms){if(ms==null||!Number.isFinite(ms)||ms<0)return '—';let n=Math.floor(ms/1000);const h=Math.floor(n/3600),m=Math.floor(n/60)%60,s=n%60;return h+'h '+String(m).padStart(2,'0')+'m '+String(s).padStart(2,'0')+'s';}
function when(str){if(!str)return '—';const t=new Date(str);return Number.isFinite(t.getTime())?t.toLocaleString():'—';}
function memory(v){return Number.isFinite(v)?Math.round(v/1048576)+' MB':'—';}
function latency(v){return Number.isFinite(v)?Math.round(v)+' ms':'—';}
function statePill(s){const x=el('span',s||'unknown','state');x.dataset.state=s||'';return x;}
function makeTable(parent,cols,rows){parent.replaceChildren();const table=el('table');const thead=el('thead'),tr=el('tr');for(const name of cols){let th=el('th',name);th.scope='col';tr.append(th);}thead.append(tr);table.append(thead);const tbody=el('tbody');for(const row of rows){const tr=el('tr');for(const value of row){const td=el('td');if(value instanceof Node)td.append(value);else td.textContent=String(value??'—');tr.append(td);}tbody.append(tr);}table.append(tbody);parent.append(table);}
function action(text,fn,primary=false){const button=el('button',text,primary?'primary':'secondary');button.type='button';button.addEventListener('click',fn);return button;}
function showTab(tab){if(!Object.hasOwn(navNames,tab))tab='overview';currentTab=tab;for(const id of Object.keys(navNames)){ $('view-'+id).hidden=id!==tab;const b=document.querySelector('[data-tab="'+id+'"]');b.classList.toggle('active',id===tab);if(id===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current'); }set('page-crumb',navNames[tab]);if(tab!=='accounts'){detailRequest++;detailBusy=false;detailIdentity='';detailSignature='';disposeViewer();}if(tab==='accounts'&&selectedAccount)renderDetail();if(location.hash!=='#'+tab)history.replaceState(null,'','#'+tab);}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>showTab(b.dataset.tab));
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>showTab(b.dataset.go));window.addEventListener('hashchange',()=>showTab(location.hash.slice(1)));
function renderStatus(){
 const ok=connected(), accounts=data?.accounts??[], resource=data?.resources||{}, events=data?.events??[];
 set('runtime-label',ok?'Runtime connected':hosted?'Preview / disconnected':'Runtime not connected');$('runtime-dot').classList.toggle('connected',ok);set('mode-label',hosted?'HOSTED PREVIEW':'LOCAL CONSOLE');
 set('hero-label',ok?'LIVE TELEMETRY':hosted?'READ-ONLY PREVIEW':'CONSOLE READY');
 set('hero-text',ok?'Control authorized sessions and observe real network events. All displayed metrics originate in your runtime.':hosted?'Explore the monitoring console. The Minecraft runtime runs independently on your own authorized host.':'Connect the independent runtime to monitor authorized accounts, network health and session events.');
 set('hero-action',ok?'Manage accounts':'Open runtime setup');set('hero-note',ok?'Observed events only.':hosted?'No accounts or tokens connected.':'No simulated online states.');$('hero-action').onclick=()=>showTab(ok?'accounts':'setup');
 $('runtime-auth').hidden=hosted;$('preview-guide').hidden=!hosted;$('new-account').hidden=!ok;$('refresh-events').disabled=!ok;
 if(!ok){set('checked-at','Waiting for runtime');['metric-online','metric-accounts','metric-latency','metric-memory'].forEach(id=>set(id,'—'));set('metric-online-note','Runtime unavailable');set('metric-accounts-note','Awaiting account list');noRuntime($('overview-accounts'),'No session data');noRuntime($('accounts-table'),'Account registry unavailable');noRuntime($('overview-events'),'No events available');noRuntime($('event-table'),'No runtime log');noRuntime($('server-table'),'Allowlist unavailable');set('account-panel-caption','Connect the runtime to see account details.');$('account-form').hidden=true;$('account-details').hidden=true;detailRequest++;detailBusy=false;detailIdentity='';detailSignature='';disposeViewer();return;}
 const online=accounts.filter(a=>a.state==='online');const lat=online.map(a=>a.latencyMs).filter(Number.isFinite);set('metric-online',online.length);set('metric-online-note',accounts.length+' accounts tracked');set('metric-accounts',accounts.length);set('metric-accounts-note',accounts.length?'Registered in runtime':'Add your first account');set('metric-latency',lat.length?latency(lat.reduce((a,b)=>a+b,0)/lat.length):'—');set('metric-memory',memory(resource.rssBytes));set('checked-at','Updated '+new Date().toLocaleTimeString());set('account-panel-caption',accounts.length+' registered account'+(accounts.length===1?'':'s'));
 if(!accounts.length){empty($('overview-accounts'),'No accounts yet','Add your first account in the Accounts tab.');empty($('accounts-table'),'No accounts registered','Choose an approved server and add an account.');}
 else{
  const accountName=a=>{const span=el('span');span.append(el('strong',a.username||a.label),el('small',a.username?a.label:'Awaiting verified identity'));return span;};
  makeTable($('overview-accounts'),['Account','State','Latency'],accounts.slice(0,6).map(a=>[accountName(a),statePill(a.state),latency(a.latencyMs)]));
  makeTable($('accounts-table'),['Account','Server / Version','State','Uptime','Latency','Actions'],accounts.map(a=>{
   const server=el('span');server.append(el('strong',a.server||'—'),el('small',a.version||'—'));const actions=el('div',null,'row-actions');const running=activeStates.has(a.state);const button=action(running?'Stop':'Start',()=>runCommand(a.id,running?'stop':'start'),!running);if(a.state==='stopping')button.disabled=true;actions.append(button,action('Details',()=>openDetails(a.id)));return[accountName(a),server,statePill(a.state),duration(a.uptimeMs),latency(a.latencyMs),actions];
  }));
 }
 renderEvents(events);renderServers();
 if(selectedAccount&&currentTab==='accounts'&&!$('detail-summary').contains(document.activeElement))updateDetailHeader();
}
function renderEvents(events=data?.events??[]){const ordered=[...events].sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));const list=$('overview-events');list.replaceChildren();if(!ordered.length){empty(list,'No events recorded','Events appear here after the runtime observes activity.');}else for(const row of ordered.slice(0,4)){const node=el('div',null,'event-row');node.append(el('span',null,'event-mark'));const col=el('div');col.append(el('strong',row.type||'Event'),el('time',when(row.at)),el('p',row.message||'—'));node.append(col);list.append(node);}
 const filter=$('event-filter').value.toLowerCase().trim();const filtered=ordered.filter(e=>[e.type,e.accountId,e.message].some(s=>String(s||'').toLowerCase().includes(filter)));
 if(!filtered.length)empty($('event-table'),filter?'No matching events':'No events recorded','The log contains only observed runtime events.');else makeTable($('event-table'),['Observed at','Account','Type','Message'],filtered.map(e=>{const message=el('span',e.message||'—');message.style.whiteSpace='normal';message.style.overflowWrap='anywhere';return[when(e.at),e.accountId,e.type,message];}));
}
function renderServers(){if(!connected())return;const parent=$('server-table');if(!serverLoaded){empty(parent,'Allowlist unavailable','The runtime has not returned a server list.');return;}if(!servers.length)empty(parent,'No approved servers','Configure server permissions in the runtime and restart as documented.');else makeTable(parent,['Server','Address','Version','Reconnect','Chat / Inventory / POV'],servers.map(s=>[s.label||s.id,s.host+':'+s.port,s.version||'—',s.allowReconnect?'Permitted':'Disabled',[s.allowChat?'Chat':'—',s.allowInventory?'Inventory':'—',s.allowViewer?'POV':'—'].join(' / ')]));const select=$('account-server');const old=select.value;select.replaceChildren(new Option('Choose a server',''));for(const s of servers)select.append(new Option(s.label||s.id,s.id));if(servers.some(s=>s.id===old))select.value=old;}
$('event-filter').oninput=()=>{if(connected())renderEvents();};$('refresh-events').onclick=()=>refresh(true);
async function refresh(manual=false){ if(hosted||!token||fetching)return;const g=generation;fetching=true;try{
 const current=await api('/api/status');if(g!==generation)return;if(!Array.isArray(current.accounts)||!Array.isArray(current.events)||!current.resources)throw Error('Unexpected runtime status format.');data=current;try{const result=await api('/api/servers');if(g!==generation)return;if(!Array.isArray(result.servers))throw Error('Invalid server list');servers=result.servers;serverLoaded=true;}catch(_){if(g!==generation)return;servers=[];serverLoaded=false;}renderStatus();if(currentTab==='accounts'&&selectedAccount)void renderDetail(true);if(manual)toast('Observed runtime state updated.');
 }catch(e){if(g!==generation)return;data=null;serverLoaded=false;servers=[];renderStatus();if(manual)toast(e.message,true);}finally{fetching=false;}
}
function reset(){generation++;token='';data=null;servers=[];serverLoaded=false;selectedAccount=null;detailRequest++;detailBusy=false;detailIdentity='';detailSignature='';disposeViewer();$('token-input').value='';renderStatus();}
$('token-form').onsubmit=async e=>{e.preventDefault();if(hosted)return;generation++;token=$('token-input').value.trim();$('token-input').value='';data=null;renderStatus();await refresh(true);if(connected())showTab('overview');};$('lock-runtime').onclick=()=>{reset();toast('Local console locked.');};
$('new-account').onclick=()=>{if(!connected())return;$('account-form').hidden=false;$('account-label').focus();};$('cancel-account').onclick=()=>$('account-form').hidden=true;
$('account-form').onsubmit=async e=>{e.preventDefault();const label=$('account-label').value.trim(),serverId=$('account-server').value;if(!connected()||!label||!serverId)return;const b=e.submitter;b.disabled=true;try{await api('/api/accounts','POST',{label,serverId});$('account-form').reset();$('account-form').hidden=true;toast('Account added to registry.');await refresh();}catch(err){toast(err.message,true);}finally{b.disabled=false;}};
async function runCommand(id,command){if(!connected())return;try{await api('/api/accounts/'+encodeURIComponent(id)+'/'+command,'POST');toast(command==='start'?'Start accepted. Waiting for real session events.':'Stop accepted. Waiting for runtime confirmation.');if(command==='start'){selectedAccount=id;selectedDetail='chat';showTab('accounts');}await refresh();if(selectedAccount===id&&currentTab==='accounts')renderDetail();}catch(err){toast(err.message,true);}}
function openDetails(id){selectedAccount=id;selectedDetail='chat';renderDetail();$('account-details').scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});}
function updateDetailHeader(){const a=data?.accounts.find(x=>x.id===selectedAccount);if(!a){$('account-details').hidden=true;return;}const visible=a.deviceCode&&a.state==='authenticating';$('account-details').hidden=false;set('detail-title',a.username||a.label);set('detail-subtitle',(a.server||'No server')+' / '+(a.version||'Version unavailable'));
 const id= 'detail-summary',prev=$(id);const serverChoice=prev.querySelector('select')?.value;
 const fields=[['State',a.state],['Uptime',duration(a.uptimeMs)],['Latency',latency(a.latencyMs)],['Last connection',when(a.lastConnectedAt)],['Disconnect reason',a.disconnectReason||'—'],['Runtime error',a.lastError||'—'],['Observed players',a.playerCount??'—']];
 prev.replaceChildren();for(const [k,v] of fields){const div=el('div');div.append(el('dt',k),el('dd',v));prev.append(div);}
 if(serverLoaded&&!activeStates.has(a.state)&&servers.length){const div=el('div');const label=el('label','Assign approved server');const select=el('select');select.setAttribute('aria-label','Assign approved server');for(const s of servers)select.append(new Option(s.label||s.id,s.id));select.value=servers.some(s=>s.id===serverChoice)?serverChoice:a.serverId;const submit=action('Change',async ()=>{const newId=select.value;if(!newId||newId===a.serverId)return;try{await api('/api/accounts/'+encodeURIComponent(a.id),'PATCH',{serverId:newId});toast('Server assignment updated.');await refresh();}catch(e){toast(e.message,true);}});div.append(label,select,submit);prev.append(div);}
 if(visible){const div=el('div',null,'device-code');const code=a.deviceCode;div.append(el('strong','Microsoft device sign-in'),el('p','Open the official Microsoft device login page and enter this code. Never send passwords to DiamondAFK.'),el('code',code.userCode||'Unavailable'),el('p','Expires: '+when(code.expiresAt)));try{const u=new URL(code.verificationUri);const approved=['microsoft.com','www.microsoft.com','login.microsoftonline.com','login.live.com','aka.ms'];if(u.protocol==='https:'&&approved.includes(u.hostname)){const link=el('a','Open Microsoft sign-in');link.href=u.toString();link.target='_blank';link.rel='noopener noreferrer';div.append(link);}}catch(_){}prev.append(div);}
}
function disposeViewer(){if(viewerCleanup){viewerCleanup();viewerCleanup=null;}}
async function renderDetail(quiet=false){
 if(!connected()||!selectedAccount||currentTab!=='accounts')return;
 if(quiet&&detailBusy)return;
 if(!quiet||!$('detail-summary').contains(document.activeElement))updateDetailHeader();
 if($('account-details').hidden)return;
 const panel=$('detail-content'),id=selectedAccount,kind=selectedDetail,identity=id+':'+kind;
 const same=detailIdentity===identity,q=++detailRequest;detailBusy=true;
 if(!same||!quiet){
   if(!same){disposeViewer();detailIdentity=identity;detailSignature='';panel.replaceChildren(el('p','Loading observed '+kind+'…','notice'));}
   document.querySelectorAll('[data-detail]').forEach(b=>b.classList.toggle('active',b.dataset.detail===kind));
 }
 const current=()=>q===detailRequest&&id===selectedAccount&&kind===selectedDetail&&connected()&&currentTab==='accounts';
 try{
   const result=await api('/api/accounts/'+encodeURIComponent(id)+'/'+kind);if(!current())return;
   const signature=JSON.stringify(result);
   if(detailSignature===signature)return;
   const scroll=panel.scrollTop;
   if(kind==='chat'){if(!Array.isArray(result.messages)||!result.messages.length)empty(panel,'No chat messages','Chat appears only if allowed and received by the protocol.');else makeTable(panel,['Received at','Message'],result.messages.map(m=>{const msg=el('span',m.text);msg.style.whiteSpace='normal';msg.style.overflowWrap='anywhere';return[when(m.at),msg];}));}
   if(kind==='inventory'){if(!Array.isArray(result.items)||!result.items.length)empty(panel,'No inventory items','Snapshot '+(result.capturedAt?when(result.capturedAt):'not received')+'. Inventory snapshots require server permission.');else{makeTable(panel,['Slot','Item','Count'],result.items.map(i=>[i.slot,i.displayName||i.name,i.count]));panel.prepend(el('p','Captured '+when(result.capturedAt),'notice'));}}
   if(kind==='players'){if(!Array.isArray(result.players)||!result.players.length)empty(panel,'No player snapshot','Player data has not been received.');else{makeTable(panel,['Username','Ping'],result.players.map(p=>[p.username,latency(p.ping)]));panel.prepend(el('p','Captured '+when(result.capturedAt),'notice'));}}
   if(kind==='history'){if(!Array.isArray(result.events)||!result.events.length)empty(panel,'No session history','History is recorded from real connection events.');else makeTable(panel,['Observed at','Type','Message'],[...result.events].sort((a,b)=>String(b.at).localeCompare(String(a.at))).map(m=>{const msg=el('span',m.message);msg.style.whiteSpace='normal';msg.style.overflowWrap='anywhere';return[when(m.at),m.type,msg];}));}
   if(kind==='viewer'){
     if(!Array.isArray(result.blocks)||!result.capturedAt||!result.position){disposeViewer();empty(panel,'POV snapshot unavailable','No permitted live block snapshot was returned.');}
     else{
       const notice='Block-based POV • Captured '+when(result.capturedAt)+' • Not a pixel-exact game screenshot.';
       if(viewerCleanup?.update?.(result)){panel.querySelector('p.notice').textContent=notice;}
       else{const m=await import('./viewer.js');if(!current())return;disposeViewer();panel.replaceChildren(el('p',notice,'notice'));const holder=el('div',null,'viewer-canvas');panel.append(holder);viewerCleanup=m.renderViewer(holder,result);}
     }
   }
   panel.scrollTop=scroll;detailSignature=signature;
 }catch(err){
   if(!current())return;
   const signature='error:'+err.message;
   if(detailSignature!==signature){disposeViewer();empty(panel,'Snapshot unavailable',err.message);detailSignature=signature;}
 }finally{if(q===detailRequest)detailBusy=false;}
}
$('close-detail').onclick=()=>{selectedAccount=null;detailRequest++;detailBusy=false;detailIdentity='';detailSignature='';disposeViewer();$('account-details').hidden=true;};document.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>{selectedDetail=b.dataset.detail;renderDetail();});
document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copy);toast('Command copied.');}catch(_){toast('Select the command and copy it manually.',true);}});
showTab(location.hash.slice(1));renderStatus();setInterval(()=>{if(!document.hidden&&token)refresh();},5000);
if(!matchMedia('(prefers-reduced-motion: reduce)').matches)import('./scene.js').then(m=>m.mountScene($('voxel-scene'))).catch(()=>{});
