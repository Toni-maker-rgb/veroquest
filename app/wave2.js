/* VEROQUEST · WAVE 2 v4 · лицензии VQPRO2 (ECDSA) + VQPRO1 (legacy) · файл-активация · Badging · Share Target */
(function(){
'use strict';
if(window.__VQ_W2__)return;
window.__VQ_W2__=true;window.__VQ_W2_VER__=4;
var PRO_PUB_JWK={kty:'EC',crv:'P-256',x:'TNn7n9fA9t7Kja_UDFSye_0WAT0IRobFD55QFMw85ss',y:'cPPA2-2DzVGPBYrdWWFkwka1VO2vVFLyT0Sbh8CgioQ'};
var PUB=null;
fetch('pro-pub.json',{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(j){if(j&&j.x&&j.y)PUB=j;}).catch(function(){});

function L(ru,en){try{return (typeof tx==='function')?tx(ru,en):((typeof state!=='undefined'&&state.lang==='en')?en:ru);}catch(e){return ru;}}
function say(m,ty){try{toast(m,ty||'error');}catch(e){console.warn('[VQ]',m);}}
function clean(s){
s=String(s==null?'':s);
s=s.replace(/[\u200B-\u200D\uFEFF\u00A0]/g,'');
s=s.replace(/^\s*(LICENSE|ЛИЦЕНЗИЯ)\s*:\s*/i,'');
s=s.replace(/\s+/g,'');
s=s.replace(/^["'«]+/,'').replace(/["'»]+$/,'');
return s;}
function b64uBytes(s){s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var bin=atob(s);var b=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);return b;}
async function verifyV2(code){
var m=code.match(/^VQPRO2\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/);
if(!m)throw new Error(L('формат VQPRO2 нарушен — код обрезан','VQPRO2 format broken — code truncated'));
if(!PUB)throw new Error(L('публичный ключ не загружен (app/pro-pub.json)','public key not loaded (app/pro-pub.json)'));
if(!window.crypto||!crypto.subtle)throw new Error(L('криптография недоступна в этом браузере','crypto unavailable'));
var key=await crypto.subtle.importKey('jwk',PUB,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
var ok=await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,b64uBytes(m[2]),b64uBytes(m[1]));
if(!ok)throw new Error(L('подпись ECDSA не совпала','ECDSA signature mismatch'));
var p=JSON.parse(new TextDecoder().decode(b64uBytes(m[1])));
if(!p||!p.id||!p.sku)throw new Error(L('пустой payload','empty payload'));
return p;}
function verifyV1(code){
var m=code.match(/^VQPRO1\.([A-Za-z0-9_-]+)\.([a-f0-9]{16})$/);
if(!m)throw new Error(L('формат VQPRO1 нарушен','VQPRO1 format broken'));
if(typeof seal!=='function'||typeof PRO_SECRET==='undefined')throw new Error(L('ядро не готово для legacy-проверки','core not ready'));
if(seal(m[1]+PRO_SECRET)!==m[2])throw new Error(L('подпись VQPRO1 не совпала','VQPRO1 signature mismatch'));
var p=JSON.parse(new TextDecoder().decode(b64uBytes(m[1])));
if(!p||!p.id)throw new Error(L('пустой payload','empty payload'));
return p;}
function apply(p){
state.pro=p;save();ui.modal=null;
if(typeof snd==='function')snd('goal');
if(typeof burst==='function')burst(110);
say(L('🎉 Pro активирован','🎉 Pro activated'),'gold');
if(typeof checkAch==='function')checkAch();
render();}
async function handle(raw){
var code=clean(raw);
if(!code){say(L('Вставь код лицензии или загрузи файл','Paste the code or load a file'));return;}
try{
var p;
if(code.indexOf('VQPRO2.')===0)p=await verifyV2(code);
else if(code.indexOf('VQPRO1.')===0)p=verifyV1(code);
else throw new Error(L('код должен начинаться с VQPRO2. или VQPRO1., получено: ','code must start with VQPRO2. or VQPRO1., got: ')+code.slice(0,14)+'…');
apply(p);
}catch(e){say(L('Лицензия отклонена: ','License rejected: ')+(e&&e.message||'error'));}
}
window.activatePro=handle;
window.VQ_activateLicense=handle;

/* перехват клика «Активировать» в capture-фазе — ядро не успевает ответить «повреждён» */
document.addEventListener('click',function(e){
var el=e.target.closest&&e.target.closest('[data-a="pro-activate"],[data-action="pro-activate"]');
if(!el)return;
e.preventDefault();e.stopImmediatePropagation();
var ta=document.getElementById('pro-code');
handle(ta?ta.value:'');
},true);

/* кнопка «Загрузить файл лицензии» появляется сразу при открытии модалки */
function enhance(){
var ta=document.getElementById('pro-code');
if(!ta||ta.dataset.vqFile)return;
ta.dataset.vqFile='1';
var btn=document.createElement('button');
btn.type='button';btn.className='btn ghost full';btn.style.marginTop='8px';
btn.textContent='📄 '+L('Загрузить файл лицензии (без копирования)','Load license file (no copying)');
var inp=document.createElement('input');
inp.type='file';inp.accept='.txt,.vqlic,text/plain';inp.hidden=true;
btn.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();inp.click();});
inp.addEventListener('change',function(){
var f=inp.files&&inp.files[0];if(!f)return;
var rd=new FileReader();
rd.onload=function(){handle(String(rd.result||''));};
rd.readAsText(f);inp.value='';});
ta.parentNode.insertBefore(btn,ta.nextSibling);
ta.parentNode.insertBefore(inp,btn.nextSibling);
}
var pend=false;
function sched(){if(pend)return;pend=true;requestAnimationFrame(function(){pend=false;enhance();});}
try{new MutationObserver(sched).observe(document.body,{childList:true,subtree:true});}catch(e){}
setInterval(enhance,400);
enhance();

/* Badging API */
function badge(){try{
if(!('setAppBadge' in navigator))return;
var n=Object.keys(state.active||{}).length+(state.goals||[]).filter(function(g){return g.status==='active'&&g.deadline<dayNow();}).length;
if(n>0)navigator.setAppBadge(n);else navigator.clearAppBadge();
}catch(e){}}
setInterval(badge,5000);badge();

/* Share Target */
try{
var q=new URLSearchParams(location.search);
var shared=parseInt(q.get('shared'),10);
if(!isNaN(shared)){
if(shared>0){
var day=ensureDay(dayNow());day.photos=(day.photos||0)+shared;
state.counters.photos=(state.counters.photos||0)+shared;save();
if(typeof checkAch==='function')checkAch();
setTimeout(function(){toast(L('📷 Фото из галереи добавлено: ','📷 Photos added: ')+shared,'success');},800);
}else{
setTimeout(function(){toast(L('Не удалось принять фото','Could not accept the photo'),'error');},800);
}
history.replaceState(null,'',location.pathname);}
if(q.get('action')==='share'){
var txt=[q.get('title'),q.get('text'),q.get('url')].filter(Boolean).join(' — ');
if(txt){ensureDay(dayNow()).notes.unshift({id:uid(),text:txt.slice(0,2000),ts:Date.now()});save();
setTimeout(function(){toast(L('📥 Заметка из «Поделиться» сохранена','📥 Shared note saved'),'success');},800);}
history.replaceState(null,'',location.pathname);}
}catch(e){}
})();