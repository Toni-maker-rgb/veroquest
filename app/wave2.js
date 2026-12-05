/* VEROQUEST · WAVE 2 · ECDSA-лицензии + Badging + Share Target (additive) */
(function(){
'use strict';
if(window.__VQ_W2__)return;window.__VQ_W2__=true;
var PRO_PUB_JWK={kty:'EC',crv:'P-256',x:'cHJoczWD3CdZpQdLQ587tToq4PAoiNl6tUJlSb50aFY',y:'5qcWChL3qk1w1XmTcaNs1KSoEghOT1uhtJQz6HIcU3Y'};
function b64uBytes(s){s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var bin=atob(s);var b=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);return b;}
async function verifyV2(code){
var m=String(code).trim().match(/^VQPRO2\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/);if(!m)throw new Error('fmt');
if(!window.crypto||!crypto.subtle)throw new Error('nosubtle');
if(PRO_PUB_JWK.x==='REPLACE_X')throw new Error('nokey');
var key=await crypto.subtle.importKey('jwk',PRO_PUB_JWK,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
var ok=await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,b64uBytes(m[2]),b64uBytes(m[1]));
if(!ok)throw new Error('sig');
var p=JSON.parse(new TextDecoder().decode(b64uBytes(m[1])));
if(!p||!p.id||!p.sku)throw new Error('fmt');
return p;}
var legacyActivate=window.activatePro;
window.activatePro=async function(code){
code=String(code||'').trim();
if(code.indexOf('VQPRO2.')===0){
try{var p=await verifyV2(code);
state.pro=p;save();ui.modal=null;
if(typeof snd==='function')snd('goal');if(typeof burst==='function')burst(110);
toast(tx('🎉 Pro активирован · подпись ECDSA','🎉 Pro activated · ECDSA signature'),'gold');
if(typeof checkAch==='function')checkAch();render();
}catch(e){
var msg=e.message==='nokey'?tx('Ключ проверки не настроен — обнови приложение','Verification key missing — update the app'):
e.message==='nosubtle'?tx('Криптография недоступна в этом браузере','Crypto unavailable in this browser'):
tx('Подпись лицензии не совпала','License signature mismatch');
if(typeof snd==='function')snd('error');toast(msg,'error');}
return;}
if(typeof legacyActivate==='function')return legacyActivate(code);
toast(tx('Неизвестный формат лицензии','Unknown license format'),'error');};
/* Badging API: бейдж активных вызовов и просроченных целей на иконке PWA */
function badge(){try{
if(!('setAppBadge' in navigator))return;
var n=Object.keys(state.active||{}).length+(state.goals||[]).filter(function(g){return g.status==='active'&&g.deadline<dayNow();}).length;
if(n>0)navigator.setAppBadge(n);else navigator.clearAppBadge();
}catch(e){}}
setInterval(badge,5000);badge();
/* Share Target: фото из галереи (SW положил в IndexedDB) и текстовый шаринг */
try{
var q=new URLSearchParams(location.search);
var shared=parseInt(q.get('shared'),10);
if(!isNaN(shared)){
if(shared>0){var day=ensureDay(dayNow());day.photos=(day.photos||0)+shared;
state.counters.photos=(state.counters.photos||0)+shared;save();
if(typeof checkAch==='function')checkAch();
setTimeout(function(){toast(tx('📷 Фото из галереи добавлено: ','📷 Photos from gallery added: ')+shared,'success');},800);}
else setTimeout(function(){toast(tx('Не удалось принять фото','Could not accept the photo'),'error');},800);
history.replaceState(null,'',location.pathname);}
if(q.get('action')==='share'){
var txt=[q.get('title'),q.get('text'),q.get('url')].filter(Boolean).join(' — ');
if(txt){ensureDay(dayNow()).notes.unshift({id:uid(),text:txt.slice(0,2000),ts:Date.now()});save();
setTimeout(function(){toast(tx('📥 Заметка из «Поделиться» сохранена','📥 Shared note saved'),'success');},800);}
history.replaceState(null,'',location.pathname);}
}catch(e){}
})();