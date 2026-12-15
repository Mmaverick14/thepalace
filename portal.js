/* ===== portal.js: načíst jako poslední ===== */
(function(){
/* toasty */
document.body.insertAdjacentHTML('beforeend','<div id="toasts" aria-live="polite"></div>');
window.toast=function(t,k){var d=document.createElement('div');d.className='toast '+(k||'ok');d.textContent=t;$('toasts').appendChild(d);setTimeout(function(){d.remove()},4200)};
new MutationObserver(function(ms){ms.forEach(function(m){
  var n=m.target.nodeType===3?m.target.parentNode:m.target;if(!n||!n.classList||!n.classList.contains('msg'))return;
  var ok=n.classList.contains('ok'),er=n.classList.contains('err'),t=n.textContent.trim();
  if(!ok&&!er){delete n.dataset.l;return}
  if(t&&n.dataset.l!==t+ok){n.dataset.l=t+ok;toast(t,ok?'ok':'err')}})
}).observe($('panel'),{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class']});

/* Ctrl+K */
document.body.insertAdjacentHTML('beforeend','<div class="modal" id="cmdk" hidden role="dialog" aria-modal="true" aria-label="Rychlé hledání"><div class="login cmdbox"><input id="cmdq" placeholder="Kam chceš jít…" autocomplete="off"><div id="cmdl"></div></div></div>');
var ci=0,cl=[];
function cmdDraw(){var q=$('cmdq').value.toLowerCase();
  cl=[].slice.call(document.querySelectorAll('#tabs button')).filter(function(b){return !b.hidden&&b.textContent.toLowerCase().indexOf(q)>=0});
  ci=Math.min(ci,Math.max(cl.length-1,0));
  $('cmdl').innerHTML=cl.map(function(b,i){return '<button type="button" class="'+(i===ci?'on':'')+'" data-t="'+b.dataset.t+'">'+b.innerHTML+'</button>'}).join('')||'<p class="empty">Nic nenalezeno.</p>'}
window.cmdOpen=function(){$('cmdq').value='';ci=0;$('cmdk').hidden=false;cmdDraw();$('cmdq').focus()};
function cmdGo(t){$('cmdk').hidden=true;go(t)}
$('cmdq').addEventListener('input',function(){ci=0;cmdDraw()});
$('cmdl').addEventListener('click',function(e){var b=e.target.closest('button');if(b)cmdGo(b.dataset.t)});
$('cmdk').addEventListener('click',function(e){if(e.target===this)this.hidden=true});
document.addEventListener('keydown',function(e){
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&S&&document.body.classList.contains('in')){e.preventDefault();$('cmdk').hidden?cmdOpen():$('cmdk').hidden=true;return}
  if($('cmdk').hidden)return;
  if(e.key==='Escape')$('cmdk').hidden=true;
  else if(e.key==='ArrowDown'){e.preventDefault();ci=Math.min(ci+1,cl.length-1);cmdDraw()}
  else if(e.key==='ArrowUp'){e.preventDefault();ci=Math.max(ci-1,0);cmdDraw()}
  else if(e.key==='Enter'&&cl[ci])cmdGo(cl[ci].dataset.t)});
document.querySelector('.me').insertAdjacentHTML('afterbegin','<button class="btn ghost" type="button" onclick="cmdOpen()" aria-label="Rychlé hledání">Hledat <span class="kbd">Ctrl K</span></button>');

/* karta docházky */
document.querySelector('#p-dash .quick').insertAdjacentHTML('beforebegin','<div class="card2 shiftcard" id="shiftCard"></div>');
document.querySelector('#p-dash #stats').insertAdjacentHTML('afterend','<div class="stats" id="xstats"></div>');
var sh={on:false,since:0},tick=null,PS=['Recepce','Bar','DJ','Ostraha','VIP obsluha','Úklid'];
async function drawShift(){
  var L=(await list('shift:')).filter(function(x){return x&&x.uid===S.user.id}).sort(function(a,b){return b.ts-a.ts}),l=L[0];
  sh.on=!!(l&&l.type==='in'&&Date.now()-l.ts<576e5);sh.since=sh.on?l.ts:0;
  var pos=sh.on?l.pos:(l&&l.pos)||(PS.indexOf(me.position)>=0?me.position:'Recepce');
  $('shiftCard').innerHTML='<div class="st"><b><span class="dot'+(sh.on?' on':'')+'"></span>'+(sh.on?'Jsi ve službě':'Mimo službu')+'</b><small>'+(sh.on?'Od '+new Date(sh.since).toLocaleTimeString('cs-CZ',{hour:'2-digit',minute:'2-digit'})+' · <span id="shT"></span>':'Odpracováno za posledních 7 dní: '+hrs(weekMs(L)))+'</small></div>'+
    '<select id="shPos" aria-label="Pozice"'+(sh.on?' disabled':'')+'>'+PS.map(function(p){return '<option'+(p===pos?' selected':'')+'>'+p+'</option>'}).join('')+'</select><button type="button" class="btn" id="shBtn">'+(sh.on?'Odchod':'Příchod')+'</button>';
  clearInterval(tick);if(sh.on){var u=function(){var s=Math.floor((Date.now()-sh.since)/1e3),e=$('shT');if(e)e.textContent=String(Math.floor(s/3600)).padStart(2,'0')+':'+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};u();tick=setInterval(u,1e3)}}
function weekMs(L){var from=Date.now()-6048e5,t=0,cur=0;L.slice().reverse().forEach(function(s){if(s.type==='in')cur=s.ts;else if(cur){if(s.ts>=from)t+=s.ts-Math.max(cur,from);cur=0}});return t}
$('shiftCard').addEventListener('click',async function(e){if(e.target.id!=='shBtn')return;
  var on=sh.on,pos=$('shPos').value,r={uid:S.user.id,name:myName(),type:on?'out':'in',pos:pos,note:'',ts:Date.now()};e.target.disabled=true;
  try{await setKey('shift:'+r.ts+':'+r.uid,r);
    hook('Docházka',0x6fbf8b,[{name:'Zaměstnanec',value:r.name,inline:true},{name:'Akce',value:on?'Odchod':'Příchod',inline:true},{name:'Pozice',value:pos,inline:true}],'shift');
    toast(on?'Odchod zapsán.':'Příchod zapsán. Pěknou směnu!')}
  catch(er){toast(er.message,'err')}
  drawShift()});

/* dodatečné statistiky + odznak žádostí */
function extra(){var d=dashData;if(!d)return;var n=new Date();n.setHours(0,0,0,0);var t0=+n,wk=t0-((n.getDay()+6)%7)*864e5,day={},td=0,w=0;
  d.mine.forEach(function(x){var a=Number(x.amount)||0,k=new Date(x.ts).toDateString();day[k]=(day[k]||0)+a;if(x.ts>=t0)td+=a;if(x.ts>=wk)w+=a});
  var best=Math.max.apply(null,Object.keys(day).map(function(k){return day[k]}).concat([0]));
  $('xstats').innerHTML=[['sale','Dnes',money(td)],['earn','Tento týden',money(w)],['star','Nejlepší den',money(best)]].map(function(s){return '<div class="stat"><span class="ib"><svg class="ic" data-i="'+s[0]+'"></svg></span><p>'+s[1]+'</p><b>'+s[2]+'</b></div>'}).join('');icons()}
async function badge(){if(!isMgr)return;var n=(await list('leave:')).filter(function(l){return l&&l.status==='pending'}).length,b=document.querySelector('#tabs [data-t=mgr]');
  var o=b.querySelector('.bdg');if(o)o.remove();if(n)b.insertAdjacentHTML('beforeend','<span class="bdg">'+n+'</span>')}
var _ld=loadDash;loadDash=async function(){await _ld();extra();drawShift();badge()};

/* rychlý prodej: dlaždice + součet */
var f=$('p-sale');f.querySelector('label').insertAdjacentHTML('beforebegin','<label>Rychlý výběr</label><div class="tiles" id="tiles"></div>');
f.querySelector('button.btn').insertAdjacentHTML('beforebegin','<p id="saleTot"></p>');
function tot(){var e=f.elements,i=e.pol.value,q=Math.max(1,+e.qty.value||1),it=i==='x'?null:menu[+i],a=it?Number(it.p)*q:+e.custom.value||0;
  $('saleTot').innerHTML='Celkem: <b>'+money(a)+'</b>';
  document.querySelectorAll('#tiles .tile').forEach(function(t){t.classList.toggle('on',t.dataset.i===i)})}
function tiles(){$('tiles').innerHTML=menu.map(function(i,x){return '<button type="button" class="tile" data-i="'+x+'">'+esc(i.n)+'<small>'+money(i.p)+'</small></button>'}).join('');tot()}
$('tiles').addEventListener('click',function(e){var t=e.target.closest('.tile');if(!t)return;var e2=f.elements;
  if(e2.pol.value===t.dataset.i)e2.qty.value=(+e2.qty.value||1)+1;else{e2.pol.value=t.dataset.i;e2.qty.value=1}tot()});
f.addEventListener('input',tot);f.addEventListener('change',tot);f.addEventListener('reset',function(){setTimeout(tot)});
var _fi=fillItems;fillItems=function(){_fi();tiles()};tiles();
})();
