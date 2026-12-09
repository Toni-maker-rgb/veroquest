/* VEROQUEST TOMBSTONES v1 · удаления не воскрешают при синхронизации (монолит) */
(function(){
'use strict';
if(window.__VQ_TOMB__)return;window.__VQ_TOMB__=true;
function st(){try{return typeof state!=='undefined'?state:null;}catch(e){return null;}}
function ensure(){var s=st();if(s&&(!s.deleted||typeof s.deleted!=='object'||Array.isArray(s.deleted)))s.deleted={};return s;}
function mark(ids){var s=ensure();if(!s)return;var t=Date.now();(Array.isArray(ids)?ids:[ids]).forEach(function(id){if(id)s.deleted[id]=t;});}
function wrap(name,fn){var o=window[name];if(typeof o!=='function'||o.__vqTomb)return;
var w=function(){var r=o.apply(this,arguments);try{fn.apply(null,arguments);}catch(e){}return r;};w.__vqTomb=true;window[name]=w;}
wrap('removeGoal',function(id){mark(id);});
wrap('bulkRemove',function(ids){mark(ids);});
wrap('removeHabit',function(id){mark(id);});
wrap('deleteNote',function(d,id){mark(id);});
var ou=window.showUndo;
if(typeof ou==='function'&&!ou.__vqTomb){
var wu=function(msg,fn){return ou(msg,function(){var r=fn&&fn();var s=ensure();
if(s){var live={};(s.goals||[]).forEach(function(g){live[g.id]=1;});(s.habits||[]).forEach(function(h){live[h.id]=1;});
Object.keys(s.days||{}).forEach(function(k){((s.days[k]||{}).notes||[]).forEach(function(n){live[n.id]=1;});});
Object.keys(s.deleted||{}).forEach(function(id){if(live[id])delete s.deleted[id];});}
return r;});};wu.__vqTomb=true;window.showUndo=wu;}
var om=window.mergeState;
if(typeof om==='function'&&!om.__vqTomb){
var wm=function(a,b){var out=om(a,b);var m=out&&out.merged?out.merged:out;
try{
var tomb={};
function add(src){if(src&&typeof src==='object')Object.keys(src).forEach(function(k){
if(k==='__proto__'||k==='constructor'||k==='prototype')return;tomb[k]=Math.max(tomb[k]||0,Number(src[k])||0);});}
add(a&&a.deleted);add(b&&b.deleted);
(m.goals||[]).forEach(function(g){if(tomb[g.id]&&(g.updatedAt||0)>tomb[g.id])delete tomb[g.id];});
(m.habits||[]).forEach(function(h){if(tomb[h.id]&&(h.updatedAt||0)>tomb[h.id])delete tomb[h.id];});
m.goals=(m.goals||[]).filter(function(g){return !tomb[g.id]||(g.updatedAt||0)>tomb[g.id];});
m.habits=(m.habits||[]).filter(function(h){return !tomb[h.id]||(h.updatedAt||0)>tomb[h.id];});
Object.keys(m.days||{}).forEach(function(k){var d=m.days[k];if(d&&d.notes)d.notes=d.notes.filter(function(n){return !tomb[n.id]||(n.ts||0)>tomb[n.id];});});
var ks=Object.keys(tomb);for(var i=5000;i<ks.length;i++)delete tomb[ks[i]];
m.deleted=tomb;
}catch(e){}
return out;};wm.__vqTomb=true;window.mergeState=wm;}
ensure();
})();