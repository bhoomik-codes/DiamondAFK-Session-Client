const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');const moduleRoot=path.dirname(require.resolve('three'));
fs.mkdirSync(path.join(root,'web/assets'),{recursive:true});
for(const f of ['three.module.min.js','three.core.min.js'])fs.copyFileSync(path.join(moduleRoot,f),path.join(root,'web/assets',f));
