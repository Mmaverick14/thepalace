/* ===== v5.js: načíst úplně poslední (po portal.js) ===== */
(function(){
var LS=function(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};

/* konfety */
window.confetti=function(){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  var c=document.createElement('canvas');c.id='cf';c.width=innerWidth;c.height=innerHeight;document.body.appendChild(c);
  var x=c.getContext('2d'),P=[],C=['#d9a521','#f0c14b','#35c98a','#fff'];
  for(var i=0;i<90;i++)P.push({x:innerWidth/2,y:innerHeight*.6,vx:(Math.random()-.5)*14,vy:-Math.random()*16-4,s:4+Math.random()*5,c:C[i%4],r:Math.random()*6});
  var t=0;(function f(){x.clearRect(0,0,c.width,c.height);
    P.forEach(function(p){p.vy+=.45;p.x+=p.vx;p.y+=p.vy;p.r+=.2;x.fillStyle=p.c;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.fillRect(-p.s/2,-p.s/2,p.s,p.s*.6);x.restore()});
    if(++t<110)requestAnimationFrame(f);else c.remove()})()};

/* ================= VEŘEJNÝ WEB ================= */

/* světlo v hero */
var hero=$('hero');
hero.addEventListener('pointermove',function(e){var r=hero.getBoundingClientRect();hero.style.setProperty('--hx',e.clientX-r.left+'px');hero.style.setProperty('--hy',e.clientY-r.top+'px')},{passive:true});

/* lightbox */
document.body.insertAdjacentHTML('beforeend','<div id="lb" hidden role="dialog" aria-label="Náhled obrázku"><img alt=""></div>');
document.addEventListener('click',function(e){var i=e.target;
  if(i.matches&&i.matches('#site .pi img,#site .cimg')){$('lb').querySelector('img').src=i.src;$('lb').hidden=false}
  else if($('lb').contains(i))$('lb').hidden=true});
document.addEventListener('keydown',function(e){if(e.key==='Escape')$('lb').hidden=true});

/* "Sestav si večer": košík v ceníku */
var bill={};
document.body.insertAdjacentHTML('beforeend','<div id="bill" role="region" aria-label="Tvůj večer"><div class="bt"><b id="billT"></b><small id="billL"></small></div><button type="button" class="btn ghost" id="billX">Vyprázdnit</button><button type="button" class="btn" id="billR">Rezervovat</button></div>');
function item(n){return menu.filter(function(i){return i.n===n})[0]}
function billSum(){var t=0,n=0,l=[];Object.keys(bill).forEach(function(k){var i=item(k);if(!i||!bill[k])return;t+=i.p*bill[k];n+=bill[k];l.push(k+' ×'+bill[k])});return{t:t,n:n,l:l}}
function billDraw(){var s=billSum();$('bill').classList.toggle('on',s.n>0);$('billT').textContent='Tvůj večer: '+money(s.t);$('billL').textContent=s.l.join(', ')}
function addBtns(){document.querySelectorAll('#menuBox .pi .pt').forEach(function(p){
  if(p.querySelector('.add'))return;p.insertAdjacentHTML('beforeend','<button type="button" class="add" aria-label="Přidat do mého večera">+</button>')})}
var _rm5=renderMenu;renderMenu=function(){_rm5();addBtns()};addBtns();
$('menuBox').addEventListener('click',function(e){var b=e.target.closest('.add');if(!b)return;
  var n=b.closest('.pi').querySelector('.pt span').textContent;bill[n]=(bill[n]||0)+1;
  b.classList.remove('pop');void b.offsetWidth;b.classList.add('pop');billDraw()});
$('billX').onclick=function(){bill={};billDraw()};
$('billR').onclick=function(){var s=billSum(),p=$('rP');
  p.value=('Chceme si objednat: '+s.l.join(', ')+' (celkem '+money(s.t)+')\n'+p.value).trim();
  $('kontakt').scrollIntoView({behavior:'smooth'});$('rN').focus({preventScroll:true})};

/* rezervace: pamatuj si jméno a telefon, oslav odeslání */
var rz=$('rez');
try{var sv=JSON.parse(LS('palace_guest')||'null');if(sv){if(!rz.n.value)rz.n.value=sv.n||'';if(!rz.t.value)rz.t.value=sv.t||''}}catch(e){}
rz.addEventListener('submit',function(){LS('palace_guest',JSON.stringify({n:rz.n.value,t:rz.t.value}));
  setTimeout(function(){if(rz.querySelector('.msg.ok'))confetti()},1500)});

/* ================= ZAMĚSTNANECKÁ ZÓNA ================= */

/* karta cíle + úroveň */
var LV=[[0,'Nováček'],[10000,'Profík'],[50000,'Elita'],[150000,'Legenda']];
document.querySelector('#p-dash .quick').insertAdjacentHTML('beforebegin','<div class="card2 goal" id="goalCard"></div>');
function todayKey(){return 'palace_goalhit_'+new Date().toDateString()}
function drawGoal(){var d=dashData;if(!d||!S)return;var uid=S.user.id,t0=new Date();t0.setHours(0,0,0,0);
  var td=0,tot=0,mine=d.all.filter(function(x){return x.uid===uid});
  mine.forEach(function(x){var a=Number(x.amount)||0;if(x.ts>=+t0)td+=a;if(x.ts>=d.since)tot+=a});
  var goal=+LS('palace_goal')||5000,pc=Math.min(100,Math.round(td/goal*100)),C=2*Math.PI*40;
  var g={};d.all.filter(function(x){return x.ts>=d.since}).forEach(function(x){g[x.uid]=(g[x.uid]||0)+(Number(x.amount)||0)});
  var arr=Object.keys(g).map(function(k){return g[k]}).sort(function(a,b){return b-a}),rank=arr.indexOf(g[uid])+1;
  var li=0;LV.forEach(function(l,i){if(tot>=l[0])li=i});var nx=LV[li+1],lp=nx?Math.round((tot-LV[li][0])/(nx[0]-LV[li][0])*100):100;
  $('goalCard').innerHTML='<div class="ring'+(pc>=100?' done':'')+'"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="40"/><circle class="fg" cx="50" cy="50" r="40" stroke-dasharray="'+C+'" stroke-dashoffset="'+(C*(1-pc/100))+'"/></svg><span>'+pc+' %</span></div>'+
   '<div><h3>Dnešní cíl: '+money(td)+' z '+money(goal)+'</h3><small style="color:var(--mute)">'+(pc>=100?'Splněno. Skvělá práce!':'Zbývá '+money(Math.max(0,goal-td)))+(rank&&arr.length>1?' · Jsi #'+rank+' z '+arr.length+' za období':'')+'</small>'+
   '<div class="lvl" aria-hidden="true"><i style="width:'+lp+'%"></i></div><small style="color:var(--mute)">Úroveň: <b style="color:var(--gold2)">'+LV[li][1]+'</b>'+(nx?' · do '+nx[1]+' chybí '+money(nx[0]-tot):'')+'</small>'+
   '<div class="row"><button type="button" class="btn ghost mini" id="goalSet">Změnit cíl</button><button type="button" class="btn mini" onclick="go(\'sale\')">+ Tržba</button></div></div>';
  if(pc>=100&&!LS(todayKey())){LS(todayKey(),'1');confetti();toast('Denní cíl splněn!')}}
$('goalCard').addEventListener('click',function(e){if(e.target.id!=='goalSet')return;
  var v=parseInt(prompt('Denní cíl tržby ($):',LS('palace_goal')||'5000'),10);if(v>0){LS('palace_goal',v);drawGoal()}});
var _ld5=loadDash;loadDash=async function(){await _ld5();drawGoal();sortTiles()};

/* dlaždice: oblíbené nahoře */
function sortTiles(){var d=dashData,t=$('tiles');if(!d||!t||!S)return;var c={};
  d.all.filter(function(x){return x.uid===S.user.id}).forEach(function(x){c[x.item]=(c[x.item]||0)+(x.qty||1)});
  var b=[].slice.call(t.children).sort(function(a,b){return(c[(menu[+b.dataset.i]||{}).n]||0)-(c[(menu[+a.dataset.i]||{}).n]||0)});
  b.forEach(function(el,i){t.appendChild(el);el.classList.toggle('fav',i<3&&(c[(menu[+el.dataset.i]||{}).n]||0)>0)})}
var _fi5=fillItems;fillItems=function(){_fi5();sortTiles()};

/* nástroje prodeje: zopakovat, vrátit */
var sf=$('p-sale');
sf.querySelector('#tiles').insertAdjacentHTML('afterend','<div class="sale-tools"><button type="button" class="btn ghost mini" id="sRep">Zopakovat poslední prodej</button><button type="button" class="btn ghost mini" id="sUndo">Vrátit poslední (do 10 min)</button></div>');
async function mySales(){return(await list('sale:')).filter(function(r){return r&&r.uid===S.user.id}).sort(function(a,b){return b.ts-a.ts})}
$('sRep').onclick=async function(){var l=(await mySales())[0];if(!l)return toast('Zatím nemáš žádný prodej.','err');
  var i=-1;menu.forEach(function(m,x){if(m.n===l.item)i=x});var e=sf.elements;
  if(i<0){e.pol.value='x';e.custom.value=l.amount}else{e.pol.value=i;e.qty.value=l.qty||1}
  e.customer.value=l.customer||'';sf.dispatchEvent(new Event('input'));toast('Vyplněno podle posledního prodeje.')};
$('sUndo').onclick=async function(){var l=(await mySales())[0];
  if(!l||Date.now()-l.ts>6e5)return toast('Není co vracet. Jde jen prodej mladší 10 minut.','err');
  if(!confirm('Vrátit prodej: '+l.item+' ('+money(l.amount)+')?'))return;
  try{await delKey('sale:'+l.ts+':'+l.uid);toast('Prodej vrácen.');hook('Tržba vrácena',0xe5646f,[{name:'Zaměstnanec',value:l.name,inline:true},{name:'Položka',value:l.item,inline:true},{name:'Částka',value:money(l.amount),inline:true}],'sale');personalPost({title:'Tržba vrácena',color:0xe5646f,fields:[{name:'Položka',value:l.item,inline:true},{name:'Částka',value:money(l.amount),inline:true}]},true);if(dashData)loadDash()}
  catch(e){toast(e.message,'err')}};
sf.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();sf.requestSubmit()}});

/* plovoucí tlačítko na mobilu */
document.body.insertAdjacentHTML('beforeend','<button type="button" class="btn" id="fab" onclick="go(\'sale\')">+ Tržba</button>');
var _go5=go;go=function(t){_go5(t);$('fab').hidden=(t==='sale');if(t==='team')startHk()};

/* automatická obnova + upozornění */
var snap=null,lastAnn=null;
async function poll(){if(!S||!document.body.classList.contains('in')||document.hidden)return;
  try{
    var L=(await list('leave:')).filter(function(l){return l&&l.uid===S.user.id}),m={};
    L.forEach(function(l){m[l.ts]=l.status;if(snap&&snap[l.ts]&&snap[l.ts]!==l.status&&l.status!=='pending')toast('Žádost o volno '+l.from+': '+(l.status==='approved'?'schválena':'zamítnuta'),l.status==='approved'?'ok':'err')});
    snap=m;
    var a=await getKey('palace_announcement'),t=typeof a==='string'?a:(a&&a.text)||'';
    if(lastAnn!==null&&t&&t!==lastAnn){toast('Nové oznámení od vedení.');loadAnn()}lastAnn=t;
    if($('p-dash').classList.contains('on'))loadDash();
  }catch(e){}}
setInterval(poll,45000);setTimeout(poll,4000);

/* ===== odstranění zdvojených prvků (když se public.js načte dvakrát) + FAQ ===== */
function dedupe(){['#faq','.marq','#hstat','#mbar','#mtools','a[href="#faq"]','#shiftCard','#xstats','#toasts','#cmdk','.me .btn[onclick="cmdOpen()"]'].forEach(function(q){var n=document.querySelectorAll(q);for(var i=1;i<n.length;i++)n[i].remove()})}
function faqInit(){dedupe();var f=document.querySelector('#faq .faq');if(!f||f.dataset.v5)return;f.dataset.v5=1;
  f.addEventListener('toggle',function(e){if(e.target.open)f.querySelectorAll('details[open]').forEach(function(d){if(d!==e.target)d.open=false})},true);
  f.insertAdjacentHTML('afterend','<p class="faqcta">Nenašel jsi odpověď? <a class="g" href="#kontakt">Zeptej se v rezervačním formuláři</a>.</p>')}
function faqPrice(){var i=(site.info||[]).filter(function(x){return /vstup/i.test(x.l)})[0],p=document.querySelector('#faq details:nth-child(3) p');
  if(i&&p)p.textContent='Vstupné je '+i.v+'. Ceny drinků a VIP najdeš v ceníku.'}
var _rs5=renderSite;renderSite=function(){_rs5();dedupe();faqPrice()};
var _rm6=renderMenu;renderMenu=function(){_rm6();dedupe()};
faqInit();faqPrice();

/* ===== osobní Discord kanál zaměstnance (klíč palace_hook:<uid>) ===== */
var myHook=null,_hu=hookUrl;
async function loadMyHook(){if(myHook===null&&S){var h=await getKey('palace_hook:'+S.user.id);myHook=(typeof h==='string'&&okHook(h))?h:''}return myHook}
hookUrl=function(k){var u=_hu(k);return(!u&&k==='sale'&&myHook)?myHook:u};
async function personalPost(o,force){
  try{var u=await loadMyHook();if(!u)return;if(!force&&_hu('sale')===u)return;
    var t0=new Date();t0.setHours(0,0,0,0);var f=o.fields.slice();
    if(!force){var td=0;(await list('sale:')).forEach(function(r){if(r&&r.uid===S.user.id&&r.ts>=+t0)td+=Number(r.amount)||0});f.push({name:'Dnes celkem',value:money(td),inline:true})}
    var r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'The Palace',allowed_mentions:{parse:[]},embeds:[{title:o.title,color:o.color,fields:[{name:'Zaměstnanec',value:myName(),inline:true}].concat(f),timestamp:new Date().toISOString()}]})});
    if(!r.ok)throw new Error('Discord odmítl zprávu ('+r.status+').')}
  catch(e){toast('Do tvého Discord kanálu se tržba neodeslala: '+e.message,'err')}}
var _sk=setKey;setKey=async function(key,value,ign){
  await _sk(key,value,ign);
  if(/^sale:/.test(key)&&value&&S&&value.uid===S.user.id){await loadMyHook();
    var f=[{name:'Položka',value:String(value.item),inline:true},{name:'Množství',value:String(value.qty),inline:true},{name:'Částka',value:money(value.amount),inline:true}];
    if(value.customer)f.push({name:'Zákazník',value:String(value.customer).slice(0,200),inline:true});
    if(value.note)f.push({name:'Poznámka',value:String(value.note).slice(0,500)});
    personalPost({title:'Tržba',color:0xc9a45c,fields:f})}};

/* UI v záložce Tým */
$('p-team').insertAdjacentHTML('beforeend','<div id="hkBox" class="hkbox"><h3>Discord kanál zaměstnance</h3><p class="sub">Tržby, které si zaměstnanec zapíše, se pošlou i do jeho vlastního kanálu. Webhook vytvoříš v nastavení kanálu: Integrace, Webhooky, Nový webhook, Kopírovat URL.</p>'+
 '<label for="hkSel">Zaměstnanec</label><select id="hkSel"></select><label for="hkIn">Webhook jeho kanálu</label><input id="hkIn" placeholder="https://discord.com/api/webhooks/..." autocomplete="off">'+
 '<p class="msg" id="hkMsg" role="status"></p><button type="button" class="btn" id="hkSave">Uložit kanál</button> <button type="button" class="btn ghost" id="hkTest">Poslat zkušební zprávu</button></div>');
var hkP=[];
async function hkLoad(){var id=$('hkSel').value;$('hkIn').value=id?((await getKey('palace_hook:'+id))||''):'';$('hkMsg').textContent=''}
async function startHk(){hkP=(await list('palace_user:')).filter(function(p){return p&&p.id&&(isMgr||p.id===S.user.id)});
  $('hkSel').innerHTML=hkP.map(function(p){return '<option value="'+esc(p.id)+'"'+(p.id===S.user.id?' selected':'')+'>'+esc(p.ic||p.name)+'</option>'}).join('');
  $('hkSel').parentNode;$('hkSel').previousElementSibling.hidden=$('hkSel').hidden=!isMgr;hkLoad()}
$('hkSel').addEventListener('change',hkLoad);
$('hkSave').onclick=async function(){var m=$('hkMsg'),u=$('hkIn').value.trim();m.className='msg';
  if(u&&!okHook(u)){m.className='msg err';m.textContent='Webhook musí být odkaz z Discordu (https://discord.com/api/webhooks/...).';return}
  try{await _sk('palace_hook:'+$('hkSel').value,u);if($('hkSel').value===S.user.id)myHook=u;m.className='msg ok';m.textContent=u?'Kanál uložen.':'Kanál odebrán.'}
  catch(e){m.className='msg err';m.textContent=e.message}};
$('hkTest').onclick=async function(){var m=$('hkMsg'),u=$('hkIn').value.trim();m.className='msg';
  if(!u||!okHook(u)){m.className='msg err';m.textContent='Vlož platný webhook.';return}
  try{var r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'The Palace',content:'Zkušební zpráva: sem budou chodit tržby zaměstnance.'})});
    if(!r.ok)throw new Error('Discord odmítl zprávu ('+r.status+').');m.className='msg ok';m.textContent='Zkušební zpráva odeslána.'}
  catch(e){m.className='msg err';m.textContent=e.message}};
})();
