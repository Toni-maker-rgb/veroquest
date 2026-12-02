import crypto from 'node:crypto';
import fs from 'node:fs';
const KEYFILE='tools/pro-key.json';
let keys;
if(fs.existsSync(KEYFILE)){keys=JSON.parse(fs.readFileSync(KEYFILE,'utf8'));}
else{
const {publicKey,privateKey}=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'});
keys={pub:publicKey.export({format:'jwk'}),priv:privateKey.export({format:'pem',type:'pkcs8'})};
fs.writeFileSync(KEYFILE,JSON.stringify(keys,null,1));
console.log('Вставь x и y в PRO_PUB_JWK файла app/ny-pro.js:');
console.log(JSON.stringify({kty:keys.pub.kty,crv:keys.pub.crv,x:keys.pub.x,y:keys.pub.y}));
console.log('ВАЖНО: tools/pro-key.json — приватный ключ, не коммить!');
}
const sku=process.argv[2]||'pro';
const name=process.argv[3]||'';
const payload={id:'L'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),sku,name,issued:Date.now()};
const json=JSON.stringify(payload);
const b64u=b=>Buffer.from(b).toString('base64url');
const sig=crypto.sign('sha256',Buffer.from(json),crypto.createPrivateKey(keys.priv));
console.log('ЛИЦЕНЗИЯ:');
console.log('VQPRO1.'+b64u(json)+'.'+b64u(sig));