/* VEROQUEST INSIGHTS v1 · главный Pro-avantage: 12 месяцев аналитики + объяснения (монолит) */
(function(){
'use strict';
if(window.__VQ_INS__)return;window.__VQ_INS__=true;
var W=365;
function st(){try{return typeof state!=='undefined'?state:null;}catch(e){return null;}}
function isPro(){var s=st();if(s&&s.pro&&s.pro.id)return true;
try{var p=JSON.parse(localStorage.getItem('veroquest.pro.v4')||'null');if(p&&p.id)return true;}catch(e){}
try{var q=JSON.parse(localStorage.getItem('veroquest.pro.v1')||'null');if(q&&q.id)return true;}catch(e){}
return false;}
function dayN(){return Math.floor((Date.now()-new Date().getTimezoneOffset()*60000)/86400000);}
function dOf(d){return new Date(d*86400000);}
function pct(a,b){return b>0?((a-b)/b)*100:(a>0?100:0);}
function r1(n){return Math.round(n*10)/10;}
function L(ru,en){var s=st();return s&&s.lang==='en'?en:ru;}
function compute(){
var s=st();if(!s)return null;
var today=dayN(),from=today-W+1,pTo=from-1,pFrom=today-2*W+1;
var m={};(s.asset.series||[]).forEach(function(e){m[e.d]=e.v;});
function valAt(day){var v=1000;Object.keys(m).forEach(function(k){if(Number(k)<=day)v=m[k];});return v;}
var MRU=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'],MEN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var labels=s.lang==='en'?MEN:MRU,months=[],lastV=valAt(from-1),mk='',mStart=lastV;
for(var d=from;d<=today;d++){var v=m[d]!==undefined?m[d]:lastV;var dt=dOf(d);var key=dt.getUTCFullYear()+'-'+dt.getUTCMonth();
if(key!==mk){if(mk)months.push({label:labels[Number(mk.split('-')[1])],pct:mStart?((lastV-mStart)/mStart)*100:0});mk=key;mStart=lastV;}lastV=v;}
if(mk)months.push({label:labels[Number(mk.split('-')[1])],pct:mStart?((lastV-mStart)/mStart)*100:0});
var start=valAt(from-1),end=valAt(today),idx=pct(end,start);
function counts(a,b){var o={};for(var x=a;x<=b;x++){var rec=s.days[String(x)];if(!rec||!rec.log)continue;rec.log.forEach(function(l){o[l.c]=(o[l.c]||0)+1;});}return o;}
var cur=counts(from,today),prev=counts(pFrom,pTo);
var CATS=['training','finance','reading','health','study'];
var total=CATS.reduce(function(a,c){return a+(cur[c]||0);},0);
var cats=CATS.map(function(c){return{cat:c,cur:cur[c]||0,prev:prev[c]||0,delta:pct(cur[c]||0,prev[c]||0),share:total?Math.round((cur[c]||0)/total*100):0};}).sort(function(a,b){return b.cur-a.cur;});
var goals=(s.goals||[]).filter(function(g){return g.status==='done'&&g.doneAt;}).map(function(g){
var doneDay=Math.floor((g.doneAt-new Date(g.doneAt).getTimezoneOffset()*60000)/86400000);var ahead=g.deadline-doneDay;
return{id:g.id,title:g.title,score:30+(ahead>=0?10:0),note:ahead>=0?L('закрыта за '+ahead+' дн. до дедлайна','closed '+ahead+'d early'):L('закрыта с опозданием на '+(-ahead)+' дн.','closed '+(-ahead)+'d late')};}).sort(function(a,b){return b.score-a.score;}).slice(0,5);
var pd=[];for(var dd=from;dd<=today;dd++){if((s.days[String(dd)]||{}).done>0)pd.push(dd);}
var gap=0;for(var i=1;i<pd.length;i++)gap+=pd[i]-pd[i-1];
var prod={days:pd.length,pct:Math.round(pd.length/W*100),avgGap:pd.length>1?Math.round(gap/(pd.length-1)*10)/10:0};
var habits=(s.habits||[]).map(function(h){var days=Object.keys(h.history||{}).filter(function(k){return h.history[k]===true;}).sort();
var longest=0,run=0,prevK=null;days.forEach(function(k){var d=Math.floor((Date.parse(k)-new Date(Date.parse(k)).getTimezoneOffset()*60000)/86400000);
run=(prevK!==null&&d===prevK+1)?run+1:1;if(run>longest)longest=run;prevK=d;});
var cur2=0,x=dayN();var has=function(y){return days.indexOf(dOf(y).getUTCFullYear()+'-'+String(dOf(y).getUTCMonth()+1).padStart(2,'0')+'-'+String(dOf(y).getUTCDate()).padStart(2,'0'))>=0;};
if(!has(x))x--;while(has(x)){cur2++;x--;}
return{name:h.name,emoji:h.emoji,longest:longest,current:cur2};}).sort(function(a,b){return b.longest-a.longest;});
var declines=cats.filter(function(c){return c.prev>=5&&c.delta<=-20;}).map(function(c){
var last=(s.cats[c.cat]||{}).lastDay||0;
return{cat:c.cat,delta:c.delta,reason:last<today-3?L('серия прервана больше 3 дней назад: верни минимум на звезду ниже','streak broken 3+ days: return one star lower'):L('темп упал без паузы: задачи стали дорогими по времени — снизи сложность','pace dropped without pause: tasks got time-costly — drop one star')};});
var tCur=total,tPrev=CATS.reduce(function(a,c){return a+(prev[c]||0);},0);
var trend=tCur-tPrev>0&&pct(tCur,tPrev)>=10?'up':(pct(tCur,tPrev)<=-10?'down':'flat');
var narrative=[];
narrative.push(L('За '+W+' дн. индекс прошёл '+start+' → '+end+' ('+(idx>=0?'+':'')+r1(idx)+'%). График честный: каждое падение — пропущенные дни, каждый подъём — действия.','Over '+W+'d the index went '+start+' → '+end+' ('+(idx>=0?'+':'')+r1(idx)+'%). The chart is honest: every drop is missed days, every rise is action.'));
if(cats[0]&&cats[0].cur>0)narrative.push(L('Точка роста: '+cats[0].share+'% прогресса дали категории-лидеры. Сильнее ты стал там, где действовал чаще.','Growth center: leaders hold '+cats[0].share+'% of progress. You got stronger where you acted more.'));
narrative.push(goals.length?L('Цель с наибольшим влиянием: «'+goals[0].title+'» ('+goals[0].note+'). Цели дают скачок, рутина — удержание.','Highest-impact goal: "'+goals[0].title+'" ('+goals[0].note+'). Goals jump the index; routine holds it.'):L('За период целей не закрыто: индекс держится на рутине. Это устойчивость, но без ступеней вверх.','No goals closed: the index rests on routine. Stable, but without steps up.'));
narrative.push(L('Продуктивных дней '+prod.days+' из '+W+' ('+prod.pct+'%). Средний разрыв '+prod.avgGap+' дн.'+(prod.avgGap>2?' Это главный источник просадок: пропуск стоит −6%.':' Паузы короткие — индекс успевает восстановиться.'),'Productive days: '+prod.days+' of '+W+' ('+prod.pct+'%). Average gap '+prod.avgGap+'d.'+(prod.avgGap>2?' That is the main drawdown source: a miss costs −6%.':' Gaps are short — the index recovers in time.')));
if(habits.length)narrative.push(L('Самая устойчивая привычка — «'+habits[0].name+'» ('+habits[0].longest+' дн. подряд). Новые привычки строй по её образу: короче и легче.','Most durable habit: "'+habits[0].name+'" ('+habits[0].longest+'d in a row). Build new habits in its image: shorter and lighter.'));
declines.slice(0,2).forEach(function(dc){narrative.push(L('Снижение: '+dc.cat+' '+Math.round(dc.delta)+'% к прошлому периоду. Причина: '+dc.reason+'.','Decline: '+dc.cat+' '+Math.round(dc.delta)+'% vs prev. Reason: '+dc.reason+'.'));});
narrative.push(L('Сравнение с предыдущим периодом: заданий '+(pct(tCur,tPrev)>=0?'+':'')+Math.round(pct(tCur,tPrev))+'%. Тренд: '+(trend==='up'?'ускорение':trend==='down'?'замедление':'стабилизация')+'.','Vs previous period: tasks '+(pct(tCur,tPrev)>=0?'+':'')+Math.round(pct(tCur,tPrev))+'%. Trend: '+(trend==='up'?'acceleration':trend==='down'?'slowdown':'stabilization')+'.'));
return{months:months,idx:idx,start:start,end:end,cats:cats,goals:goals,prod:prod,habits:habits,declines:declines,trend:trend,narrative:narrative};}
var CSS='.vqi-ov{position:fixed;inset:0;z-index:230;background:rgba(3,4,9,.8);backdrop-filter:blur(6px);display:flex;justify-content:flex-end}.vqi-panel{width:min(560px,100%);height:100%;overflow-y:auto;background:linear-gradient(180deg,#141a36,#0b0f20);border-left:1px solid #3a4788;padding:18px 18px 40px;display:flex;flex-direction:column;gap:12px}.vqi-h{display:flex;align-items:center;gap:10px;font-family:Unbounded,system-ui;font-weight:700;font-size:15px}.vqi-x{margin-left:auto;background:none;border:1px solid #3a4788;border-radius:10px;color:#939cc4;padding:6px 10px;cursor:pointer}.vqi-card{background:rgba(12,16,34,.7);border:1px solid #2a3462;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:8px}.vqi-t{font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#626c96}.vqi-row{display:flex;justify-content:space-between;gap:10px;font-size:12.5px}.vqi-row .v{font-family:"JetBrains Mono",monospace;font-weight:700}.up{color:#2dd4a0}.down{color:#ff4d6d}.vqi-bar{height:6px;background:rgba(4,5,11,.75);border-radius:5px;overflow:hidden}.vqi-bar i{display:block;height:100%;border-radius:5px}.vqi-n{font-size:12.5px;color:#939cc4;line-height:1.55;font-style:italic;border:1px dashed rgba(147,156,196,.36);border-radius:12px;padding:10px 12px}';
function open(){
var old=document.getElementById('vqi-ov');if(old)old.remove();
var ov=document.createElement('div');ov.id='vqi-ov';ov.className='vqi-ov';
var html='<div class="vqi-panel"><div class="vqi-h">📊 '+L('Инсайты','Insights')+'<button class="vqi-x" id="vqi-close">✕</button></div>';
if(!isPro()){
html+='<div class="vqi-card"><div class="vqi-t">🔭 '+L('Главное преимущество Pro','The headline Pro advantage')+'</div>'+
['📈 '+L('индекс за 12 месяцев','12-month index'),'🧭 '+L('где ты стал сильнее','where you got stronger'),'🎯 '+L('какие цели повлияли','which goals mattered'),'✅ '+L('продуктивные дни','productive days'),'🌱 '+L('устойчивость привычек','habit durability'),'📉 '+L('снижения и причины','declines & reasons'),'⚖️ '+L('сравнение периодов','period comparison')].map(function(x){return '<div class="vqi-row"><span>— '+x+'</span></div>';}).join('')+
'<div class="vqi-n">'+L('Insights объясняет, почему график выглядит именно так, а не просто рисует его.','Insights explains why the chart looks the way it does instead of merely drawing it.')+'</div>'+
'<button class="btn gold full" id="vqi-buy">🔑 '+L('Открыть с Pro','Unlock with Pro')+'</button></div>';
}else{
var r=compute();if(!r){html+='<div class="vqi-card">…</div>';}
else{
html+='<div class="vqi-card"><div class="vqi-t">'+L('Индекс','Index')+'</div><div class="vqi-row"><span>'+r.start+' → '+r.end+'</span><span class="v '+(r.idx>=0?'up':'down')+'">'+(r.idx>=0?'+':'')+r1(r.idx)+'%</span></div></div>';
html+='<div class="vqi-card"><div class="vqi-t">'+L('По месяцам','By month')+'</div>'+r.months.map(function(mo){return '<div class="vqi-row"><span>'+mo.label+'</span><span class="v '+(mo.pct>=0?'up':'down')+'">'+(mo.pct>=0?'+':'')+r1(mo.pct)+'%</span></div><div class="vqi-bar"><i style="width:'+Math.min(100,Math.abs(mo.pct))+'%;background:'+(mo.pct>=0?'#2dd4a0':'#ff4d6d')+'"></i></div>';}).join('')+'</div>';
html+='<div class="vqi-card"><div class="vqi-t">'+L('Категории','Areas')+'</div>'+r.cats.map(function(c){return '<div class="vqi-row"><span>'+c.cat+' · '+c.share+'%</span><span class="v '+(c.delta>=0?'up':'down')+'">'+c.cur+' ('+(c.delta>=0?'+':'')+Math.round(c.delta)+'%)</span></div>';}).join('')+'</div>';
if(r.goals.length)html+='<div class="vqi-card"><div class="vqi-t">'+L('Влияние целей','Goal impact')+'</div>'+r.goals.map(function(g){return '<div class="vqi-row"><span>🎯 '+g.title+'</span><span class="v up">+'+g.score+'</span></div><div class="vqi-row" style="font-size:11px;color:#626c96"><span>'+g.note+'</span></div>';}).join('')+'</div>';
html+='<div class="vqi-card"><div class="vqi-t">'+L('Продуктивность','Productivity')+'</div><div class="vqi-row"><span>'+L('дней','days')+'</span><span class="v">'+r.prod.days+'/'+W+' ('+r.prod.pct+'%)</span></div><div class="vqi-row"><span>'+L('средний разрыв','avg gap')+'</span><span class="v">'+r.prod.avgGap+' '+L('дн','d')+'</span></div></div>';
if(r.habits.length)html+='<div class="vqi-card"><div class="vqi-t">'+L('Привычки','Habits')+'</div>'+r.habits.map(function(h){return '<div class="vqi-row"><span>'+h.emoji+' '+h.name+'</span><span class="v">'+h.longest+' '+L('дн. рекорд','d best')+' · '+L('сейчас','now')+' '+h.current+'</span></div>';}).join('')+'</div>';
if(r.declines.length)html+='<div class="vqi-card"><div class="vqi-t">⚠️ '+L('Снижения','Declines')+'</div>'+r.declines.map(function(dc){return '<div class="vqi-row down"><span>'+dc.cat+' '+Math.round(dc.delta)+'%</span></div><div class="vqi-n">'+dc.reason+'</div>';}).join('')+'</div>';
html+='<div class="vqi-card"><div class="vqi-t">🪞 '+L('Что это значит','What it means')+'</div>'+r.narrative.map(function(n){return '<div class="vqi-n">'+n+'</div>';}).join('')+'</div>';
}
html+='</div>';
ov.innerHTML=html;document.body.appendChild(ov);
ov.addEventListener('click',function(e){if(e.target===ov)ov.remove();});
var cx=document.getElementById('vqi-close');if(cx)cx.onclick=function(){ov.remove();};
var buy=document.getElementById('vqi-buy');if(buy)buy.onclick=function(){ov.remove();try{ui.modal={type:'pro'};render();}catch(e){}};
}
}
if(!document.getElementById('vqi-css')){var stl=document.createElement('style');stl.id='vqi-css';stl.textContent=CSS;document.head.appendChild(stl);}
setInterval(function(){
var chips=document.querySelector('.range-chips');
if(chips&&!document.getElementById('vqi-btn')){var b=document.createElement('button');b.className='chip';b.id='vqi-btn';b.textContent='📊 '+L('Инсайты','Insights');b.onclick=open;chips.appendChild(b);}
var proRow=document.querySelector('.pro-card .set-row');
if(proRow&&!document.getElementById('vqi-btn2')){var b2=document.createElement('button');b2.className='btn ghost';b2.id='vqi-btn2';b2.style.flex='1';b2.textContent='📊 '+L('Инсайты (Pro)','Insights (Pro)');b2.onclick=open;proRow.appendChild(b2);}
},600);
window.VQ_openInsights=open;
})();