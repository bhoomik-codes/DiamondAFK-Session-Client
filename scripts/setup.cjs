const {randomBytes}=require('node:crypto'),{existsSync,writeFileSync,readFileSync}=require('node:fs');
process.umask(0o077);
if(!existsSync('.env')){
 const env=readFileSync('.env.example','utf8').replace('DIAMOND_STORAGE_KEY=','DIAMOND_STORAGE_KEY='+randomBytes(32).toString('hex')).replace('DIAMOND_ADMIN_TOKEN=','DIAMOND_ADMIN_TOKEN='+randomBytes(32).toString('hex'));
 writeFileSync('.env',env,{flag:'wx',mode:0o600});console.log('Created private .env. Read the operator token locally; never share it.');
}else console.log('.env already exists; not changed.');
if(!existsSync('servers.json')){writeFileSync('servers.json','[]\n',{flag:'wx',mode:0o600});console.log('Created empty server allowlist. Add only authorized servers.');}
