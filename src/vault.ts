import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import type {CacheFactory} from 'prismarine-auth';
export class Vault{
  constructor(private root:string,private key:Buffer){if(key.length!==32)throw Error('Invalid encryption key');mkdirSync(root,{recursive:true,mode:0o700});}
  private file(scope:string){if(!/^[a-zA-Z0-9_-]{1,128}$/.test(scope))throw Error('Invalid cache scope');return join(this.root,scope+'.enc');}
  read(scope:string):any{
    let blob:Buffer;try{blob=readFileSync(this.file(scope));}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return {};throw e}
    if(blob.length<29||blob[0]!==1)throw Error('Unsupported encrypted cache');
    const d=createDecipheriv('aes-256-gcm',this.key,blob.subarray(1,13));d.setAAD(Buffer.from(scope));d.setAuthTag(blob.subarray(13,29));
    return JSON.parse(Buffer.concat([d.update(blob.subarray(29)),d.final()]).toString('utf8'));
  }
  write(scope:string,value:unknown){
    const file=this.file(scope);const nonce=randomBytes(12);const c=createCipheriv('aes-256-gcm',this.key,nonce);c.setAAD(Buffer.from(scope));
    const encrypted=Buffer.concat([c.update(JSON.stringify(value)),c.final()]);const tmp=file+'.'+randomBytes(6).toString('hex')+'.tmp';
    writeFileSync(tmp,Buffer.concat([Buffer.from([1]),nonce,c.getAuthTag(),encrypted]),{mode:0o600,flag:'wx'});renameSync(tmp,file);
  }
  cache(accountId:string):CacheFactory{return ({cacheName})=>{
    const scope=accountId+'_'+cacheName;return {getCached:async()=>this.read(scope),reset:async()=>this.write(scope,{}),setCached:async value=>this.write(scope,value),setCachedPartial:async value=>this.write(scope,{...this.read(scope),...value})};
  }}
}
