/* VEROQUEST PRO v8 · единый модуль активации для app/ · ECDSA P-256 (P1363) · ключ вшивает tools/sync-pro.mjs */
(function(){
'use strict';
if(window.__VQ_PRO__)return;
window.__VQ_PRO__=true;window.__VQ_PRO_VER__=8;

if(typeof Node!=='undefined'&&!Node.prototype.closest){
Node.prototype.closest=function(sel){
var n=this;
while(n&&n.nodeType!==1)n=n.parentNode;
while(n){if(n.nodeType===1&&n.matches&&n.matches(sel))return n;n=n.parentElement||n.parentNode;}
return null;};
}

var PUB=/*VQ_PUB_START*/{"kty":"EC","crv":"P-256","x":"69KyVcbWFNOLVYwFk6APyFx93Imtxn9KtklD8ONUSYU","y":"WBPpy4Ua_I1RmdydlJUTN0PxzXunbaZAbD1ZcoQfmvM"}/*VQ_PUB_END*/;

function L(ru,en){try{return (typeof tx==='function')?tx(ru,en):((typeof state!=='undefined'&&state.lang==='en')?en:ru);}catch(e){return ru;}}
function say(m,ty){try{toast(m,ty||'error');}catch(e){console.warn('[VQ-PRO]',m);}}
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
if(!m)throw new Error(L('формат кода нарушен — он обрезан или скопирован не целиком','code format broken'));
if(!PUB||!PUB.x)throw new Error(L('публичный ключ не встроен — выполни node tools/sync-pro.mjs','public key not embedded'));
if(!window.crypto||!crypto.subtle)throw new Error(L('криптография недоступна в этом браузере','crypto unavailable'));
var key=await crypto.subtle.importKey('jwk',PUB,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
var ok=await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,b64uBytes(m[2]),new TextEncoder().encode(m[1]));
if(!ok)throw new Error(L('подпись не совпала — код выдан другим ключом','signature mismatch'));
var p=JSON.parse(new TextDecoder().decode(b64uBytes(m[1])));
if(!p||!p.id||!p.sku)throw new Error(L('пустое содержимое лицензии','empty payload'));
return p;}
function verifyV1(code){
var m=code.match(/^VQPRO1\.([A-Za-z0-9_-]+)\.([a-f0-9]{16})$/);
if(!m)throw new Error(L('формат VQPRO1 нарушен','VQPRO1 format broken'));
if(typeof seal!=='function'||typeof PRO_SECRET==='undefined')throw new Error(L('ядро не поддерживает legacy-коды','core lacks legacy support'));
if(seal(m[1]+PRO_SECRET)!==m[2])throw new Error(L('подпись VQPRO1 не совпала','VQPRO1 signature mismatch'));
var p=JSON.parse(new TextDecoder().decode(b64uBytes(m[1])));
if(!p||!p.id)throw new Error(L('пустое содержимое лицензии','empty payload'));
return p;}
function apply(p,code){
try{if(typeof state!=='undefined'&&state)state.pro=p;}catch(e){}
try{localStorage.setItem('veroquest.pro.v4',JSON.stringify(p));localStorage.setItem('veroquest.pro.v1',JSON.stringify(p));if(code)localStorage.setItem('veroquest.pro.code',code);}catch(e){}
try{if(typeof save==='function')save();}catch(e){}
try{if(typeof ui!=='undefined'&&ui)ui.modal=null;}catch(e){}
if(typeof snd==='function')snd('goal');
if(typeof burst==='function')burst(110);
if(typeof confetti==='function')confetti(110);
say(L('🎉 Pro активирован','🎉 Pro activated'),'gold');
if(typeof checkAch==='function')checkAch();
if(typeof render==='function')render();
}
async function handle(raw){
var code=clean(raw);
if(!code){say(L('Вставь код лицензии или загрузи файл','Paste the code or load a file'));return false;}
try{
var p=code.indexOf('VQPRO2.')===0?await verifyV2(code):code.indexOf('VQPRO1.')===0?verifyV1(code):null;
if(!p)throw new Error(L('код должен начинаться с VQPRO2. или VQPRO1.','code must start with VQPRO2. or VQPRO1.'));
apply(p,code);return true;
}catch(e){say(L('Лицензия отклонена: ','License rejected: ')+(e&&e.message||'error'));return false;}
}
window.activatePro=handle;
window.VQ_activateLicense=handle;

document.addEventListener('click',function(e){
var t=e.target;
var el=(t&&t.closest)?t.closest('[data-a="pro-activate"],[data-action="pro-activate"]'):null;
if(!el)return;
e.preventDefault();e.stopImmediatePropagation();
var ta=document.getElementById('pro-code');
handle(ta?ta.value:'');
},true);

function enhance(){
var ta=document.getElementById('pro-code');
if(!ta){
var cands=document.querySelectorAll('dialog textarea, .modal textarea');
for(var i=0;i<cands.length;i++){var ph=cands[i].placeholder||'';if(ph.indexOf('VQPRO')===0){ta=cands[i];break;}}
}
if(!ta||ta.dataset.vqPro)return;
ta.dataset.vqPro='1';
if(!ta.id)ta.id='pro-code';
if(!ta.name)ta.name='license-code';
var btn=document.createElement('button');
btn.type='button';btn.className='btn ghost full';btn.style.marginTop='8px';
btn.textContent='📄 '+L('Загрузить файл лицензии (без копирования)','Load license file (no copying)');
var inp=document.createElement('input');
inp.type='file';inp.accept='.txt,.vqlic,text/plain';inp.hidden=true;
inp.id='vq-license-file';inp.name='license-file';
inp.setAttribute('aria-label',L('Файл лицензии','License file'));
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

function badge(){try{
if(!('setAppBadge' in navigator))return;
var n=0;
try{n=Object.keys(state.active||{}).length+(state.goals||[]).filter(function(g){return g.status==='active'&&g.deadline<dayNow();}).length;}catch(e){}
if(n>0)navigator.setAppBadge(n);else navigator.clearAppBadge();
}catch(e){}}
setInterval(badge,5000);badge();

(async function restore(){
try{
if(typeof state==='undefined'||!state)return;
if(state.pro&&state.pro.id)return;
var code=localStorage.getItem('veroquest.pro.code');
if(!code)return;
var p=await verifyV2(clean(code));
state.pro=p;
if(typeof save==='function')save();
if(typeof render==='function')render();
}catch(e){}
})();
})();