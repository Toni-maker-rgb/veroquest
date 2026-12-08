/* VEROQUEST SANITIZE v1 · защита импорта/синхронизации монолита: pollution, мусорные типы, бомбы размера */
(function(){
'use strict';
if(window.__VQ_SANITIZE__)return;window.__VQ_SANITIZE__=true;
var BAD={__proto__:1,constructor:1,prototype:1};
var CATS=['training','finance','reading','health','study'];
var GCATS={training:1,finance:1,reading:1,health:1,study:1,life:1};
var KINDS={up:1,crash:1,fail:1,break:1,goal:1,focus:1,tamper:1};
function strip(v,d){if(v===null||typeof v!=='object'||d>14)return v;
if(Array.isArray(v)){for(var i=0;i<v.length;i++)strip(v[i],d+1);return v;}
for(var k of Object.keys(v)){if(BAD[k]){delete v[k];continue;}strip(v[k],d+1);}return v;}
function isObj(v){return !!v&&typeof v==='object'&&!Array.isArray(v);}
function num(v,a,b,f){var n=typeof v==='number'?v:(typeof v==='string'&&v.trim()!==''?Number(v):NaN);return isFinite(n)?Math.min(b,Math.max(a,n)):f;}
function int(v,a,b,f){return Math.round(num(v,a,b,f));}
function str(v,m){return typeof v==='string'?v.slice(0,m):'';}
function bool(v){return v===true;}
function cap(a,m){if(a.length>m)a.length=m;return a;}
function sanitize(raw){
if(!isObj(raw))return raw;
var s=strip(raw,0),k,i,keys;
if(s.lang!==undefined)s.lang=s.lang==='en'?'en':'ru';
if(s.name!==undefined)s.name=str(s.name,40)||'Герой';
if(s.level!==undefined)s.level=int(s.level,1,999,1);
if(s.xp!==undefined)s.xp=int(s.xp,0,1e9,0);
if(s.coins!==undefined)s.coins=int(s.coins,0,1e9,0);
['onboarded','demo','sound'].forEach(function(k){if(s[k]!==undefined)s[k]=bool(s[k]);});
['freezes','shields'].forEach(function(k){if(s[k]!==undefined)s[k]=int(s[k],0,99,0);});
if(isObj(s.cats)){for(k of Object.keys(s.cats)){if(CATS.indexOf(k)<0||!isObj(s.cats[k])){delete s.cats[k];continue;}
var c=s.cats[k];c.cp=int(c.cp,0,9,0);c.done=int(c.done,0,1e9,0);c.streak=int(c.streak,0,1e6,0);c.lastDay=int(c.lastDay,0,1e7,0);}}
else if(s.cats!==undefined)delete s.cats;
if(isObj(s.days)){keys=Object.keys(s.days);for(i=5000;i<keys.length;i++)delete s.days[keys[i]];
for(i=0;i<Math.min(keys.length,5000);i++){k=keys[i];if(!/^\d{1,6}$/.test(k)||!isObj(s.days[k])){delete s.days[k];continue;}
var d=s.days[k];d.done=int(d.done,0,1e6,0);d.xp=int(d.xp,0,1e9,0);d.missed=int(d.missed,0,1e6,0);d.photos=int(d.photos,0,1e6,0);
d.crash=bool(d.crash);d.ts=num(d.ts,0,1e13,Date.now());d.mood=(d.mood==null)?null:int(d.mood,0,4,0);
d.notes=Array.isArray(d.notes)?cap(d.notes.filter(isObj).map(function(n){return{id:str(n.id,40),text:str(n.text,2000),ts:num(n.ts,0,1e13,0)};}),500):[];
d.log=Array.isArray(d.log)?cap(d.log.filter(isObj).map(function(l){return{n:str(l.n,200),c:str(l.c,20),x:int(l.x,0,1e6,0)};}),40):[];}}
else if(s.days!==undefined)delete s.days;
if(s.goals!==undefined){if(!Array.isArray(s.goals))delete s.goals;
else s.goals=cap(s.goals.filter(function(g){return isObj(g)&&g.id&&g.title;}).map(function(g){var t=num(g.target,1,1e9,1);
return{id:str(g.id,40),title:str(g.title,120),cat:GCATS[g.cat]?g.cat:'life',target:t,unit:str(g.unit,12)||'раз',
progress:num(g.progress,0,t,0),created:int(g.created,0,1e7,0),deadline:int(g.deadline,0,1e7,0),
status:g.status==='done'?'done':'active',linked:bool(g.linked),doneAt:num(g.doneAt,0,1e13,0),updatedAt:num(g.updatedAt,0,1e13,0)};}),1000);}
if(s.habits!==undefined){if(!Array.isArray(s.habits))delete s.habits;
else s.habits=cap(s.habits.filter(function(h){return isObj(h)&&h.id&&h.name;}).map(function(h){var hist={};
if(isObj(h.history)){Object.keys(h.history).slice(0,4000).forEach(function(k){if(/^\d{4}-\d{2}-\d{2}$/.test(k)&&h.history[k]===true)hist[k]=true;});}
return{id:str(h.id,40),emoji:str(h.emoji,8)||'🎯',name:str(h.name,60),history:hist};}),200);}
if(s.asset!==undefined){if(!isObj(s.asset))delete s.asset;else{var a=s.asset;
a.value=int(a.value,100,1e9,1000);a.peak=Math.max(a.value,int(a.peak,100,1e9,1000));
a.started=bool(a.started);a.crashedEver=bool(a.crashedEver);a.lastProcessed=int(a.lastProcessed,0,1e7,0);
a.series=Array.isArray(a.series)?cap(a.series.filter(isObj).map(function(p){return{d:int(p.d,0,1e7,0),v:int(p.v,0,1e9,1000)};}),760):[];
a.feed=Array.isArray(a.feed)?cap(a.feed.filter(isObj).map(function(f){return{ts:num(f.ts,0,1e13,0),d:int(f.d,0,1e7,0),
kind:KINDS[f.kind]?f.kind:'up',label:str(f.label,200),points:int(f.points,0,1e6,0),pct:num(f.pct,0,100,0)};}),80):[];}}
if(isObj(s.counters)){['challenges','fast','quests','goalsDone','focus','focusMin','syncs','photos','legacyTasks'].forEach(function(k){if(s.counters[k]!==undefined)s.counters[k]=int(s.counters[k],0,1e9,0);});
['freezeUsed','comeback'].forEach(function(k){if(s.counters[k]!==undefined)s.counters[k]=bool(s.counters[k]);});}
else if(s.counters!==undefined)delete s.counters;
if(isObj(s.streak)){s.streak.n=int(s.streak.n,0,1e6,0);s.streak.best=int(s.streak.best,0,1e6,0);s.streak.lastDay=int(s.streak.lastDay,0,1e7,0);}
else if(s.streak!==undefined)delete s.streak;
if(isObj(s.meta)){s.meta.deviceId=str(s.meta.deviceId,64);s.meta.deviceName=str(s.meta.deviceName,40);
if(isObj(s.meta.devices)){keys=Object.keys(s.meta.devices);for(i=50;i<keys.length;i++)delete s.meta.devices[keys[i]];
for(i=0;i<Math.min(keys.length,50);i++){k=keys[i];if(k.length>64||!isObj(s.meta.devices[k])){delete s.meta.devices[k];continue;}
s.meta.devices[k].name=str(s.meta.devices[k].name,40);s.meta.devices[k].lastSeen=num(s.meta.devices[k].lastSeen,0,1e13,0);}}
else s.meta.devices={};}
if(s.pro!==undefined&&s.pro!==null){if(!isObj(s.pro)||!s.pro.id)delete s.pro;
else{s.pro.id=str(s.pro.id,64);s.pro.sku=str(s.pro.sku,32);s.pro.name=str(s.pro.name,60);s.pro.issued=num(s.pro.issued,0,1e13,0);}}
return s;}
window.VQ_sanitizeState=sanitize;
window.VQ_stripDangerous=function(v){return strip(v,0);};

/* Обёртки известных горлышек (если объявлены как function — живут на window) */
function wrap(name,idx){var orig=window[name];
if(typeof orig!=='function'||orig.__vqSan)return;
var w=function(){var a=Array.prototype.slice.call(arguments);if(a[idx])a[idx]=sanitize(a[idx]);return orig.apply(this,a);};
w.__vqSan=true;window[name]=w;}
wrap('mergeState',1);wrap('hydrate',0);wrap('migrateV1',0);wrap('migrateV2',0);wrap('migrateV3',0);

/* Страж JSON.parse: ловит ЛЮБОЙ путь импорта/загрузки, включая неизвестные внутренние имена.
   Repair in-place: чистые данные не меняются → подписи конвертов остаются валидными. */
var origParse=JSON.parse;
JSON.parse=function(text,reviver){
var out=origParse(text,reviver);
try{
if(out&&typeof out==='object'){
if(out.app==='veroquest'&&isObj(out.data))sanitize(out.data);
else if(isObj(out.cats))sanitize(out);
}
}catch(e){}
return out;
};
})();