/* VEROQUEST · PWA UI guard — прячет установку внутри установленного окна */
(function(){
'use strict';
if(window.__VQ_PWA_UI__)return;window.__VQ_PWA_UI__=true;

function isInstalled(){
  try{if(localStorage.getItem('veroquest.installed')==='1')return true;}catch(e){}
  try{
    if(matchMedia('(display-mode: standalone)').matches)return true;
    if(matchMedia('(display-mode: minimal-ui)').matches)return true;
    if(matchMedia('(display-mode: window-controls-overlay)').matches)return true;
  }catch(e){}
  return navigator.standalone===true;
}

function hideInstall(){
  if(!isInstalled())return;
  var nodes=document.querySelectorAll('[data-a="install"],[data-action="install"],#install-btn');
  for(var i=0;i<nodes.length;i++){
    var n=nodes[i];
    if(!n||!n.style||n.style.display==='none')continue;
    n.style.display='none';
    var card=n.closest?n.closest('.card'):null;
    if(!card)continue;
    var others=card.querySelectorAll('button,a,input,select,textarea');
    var left=0;
    for(var j=0;j<others.length;j++){if(others[j].style.display!=='none')left++;}
    if(left===0)card.style.display='none';
  }
}

window.addEventListener('appinstalled',function(){
  try{localStorage.setItem('veroquest.installed','1');}catch(e){}
  hideInstall();
});

var pending=false;
function schedule(){
  if(pending)return;
  pending=true;
  requestAnimationFrame(function(){pending=false;hideInstall();});
}
try{new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});}catch(e){}
setInterval(hideInstall,600);
hideInstall();
})();