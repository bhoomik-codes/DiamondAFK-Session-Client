import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import type {Server} from './types';
const bounded = (x:string|undefined, fallback:number,min:number,max:number) => {
  const n=x===undefined?fallback:Number(x); if(!Number.isInteger(n)||n<min||n>max) throw Error('Invalid numeric runtime setting'); return n;
};
// Release claims only protocol versions verified by local integration tests.
export const versions = ['1.16.5','1.21.4'] as const;
export function validateServers(raw:unknown, allowLocalTest=false):Server[]{
  if(!Array.isArray(raw)||raw.length>100) throw Error('servers.json must be a bounded array');
  const ids=new Set<string>();
  return raw.map(s=>{
    if(!s||typeof s!=='object')throw Error('Invalid server');
    const {id,label,host,port,version,authorization}=s;
    if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,48}$/.test(id)||ids.has(id)||typeof label!=='string'||label.length<1||label.length>80||typeof host!=='string'||!/^[a-zA-Z0-9.-]{1,253}$/.test(host)||!Number.isInteger(port)||port<1||port>65535||!versions.includes(version)||typeof authorization!=='string'||authorization.trim().length<10||authorization.length>500)throw Error('Invalid server configuration or missing documented authorization');
    if(s.testOnly===true&&(!allowLocalTest||host!=='127.0.0.1')) throw Error('Test-only servers must be explicitly enabled and loopback-only');
    for(const key of ['allowReconnect','allowChat','allowInventory','allowPlayerInfo','allowViewer']) if(s[key]!==undefined&&typeof s[key]!=='boolean')throw Error('Permission flags must be boolean');
    ids.add(id);return {id,label,host,port,version,authorization,allowReconnect:s.allowReconnect===true,allowChat:s.allowChat===true,allowInventory:s.allowInventory===true,allowPlayerInfo:s.allowPlayerInfo===true,allowViewer:s.allowViewer===true,testOnly:s.testOnly===true};
  });
}
export function config(env=process.env){
  const key=env.DIAMOND_STORAGE_KEY??''; if(!/^[a-fA-F0-9]{64}$/.test(key))throw Error('DIAMOND_STORAGE_KEY must be 32 random bytes in hex');
  const token=env.DIAMOND_ADMIN_TOKEN??''; if(!/^[a-fA-F0-9]{64}$/.test(token)||token===key)throw Error('DIAMOND_ADMIN_TOKEN must be an independent 32-byte random hex secret');
  const clientId=env.MICROSOFT_CLIENT_ID??'';
  if(clientId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientId))throw Error('MICROSOFT_CLIENT_ID must be your registered public-client application ID');
  const listen=env.DIAMOND_HOST??'127.0.0.1';
  if(!['127.0.0.1','0.0.0.0'].includes(listen))throw Error('Unsupported listener');
  if(listen==='0.0.0.0'&&env.DIAMOND_TRUST_PRIVATE_NETWORK!=='true')throw Error('Non-loopback listener requires explicit private-network deployment');
  return {key,token,clientId,listen,port:bounded(env.DIAMOND_PORT,8765,1,65535),dataDir:resolve(env.DIAMOND_DATA_DIR??'data'),maxAccounts:bounded(env.DIAMOND_MAX_ACCOUNTS,16,1,100),maxActive:bounded(env.DIAMOND_MAX_ACTIVE,4,1,16),maxWorkerRss:bounded(env.DIAMOND_WORKER_RSS_MB,384,128,1024)*1024*1024,retries:bounded(env.DIAMOND_RETRIES,2,0,5),servers:validateServers(JSON.parse(readFileSync(env.DIAMOND_SERVER_CONFIG??'servers.json','utf8')),env.DIAMOND_LOCAL_TEST==='true')};
}
export type Config=ReturnType<typeof config>;
