import {config} from './config';
import {Store} from './store';
import {Manager} from './manager';
import {http} from './http';
process.umask(0o077);
const cfg=config();const store=new Store(cfg.dataDir);const manager=new Manager(cfg,store);const server=http(manager);
let closing=false;
async function close(){if(closing)return;closing=true;server.close();server.closeAllConnections();await manager.shutdown();process.exit(0)}
process.on('SIGINT',close);process.on('SIGTERM',close);
server.listen(cfg.port,cfg.listen,()=>console.log(JSON.stringify({level:'info',message:'DiamondAFK local runtime listening',host:cfg.listen,port:cfg.port})));
