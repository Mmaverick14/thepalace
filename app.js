var SUPABASE_URL='https://cufbeahjechwpyvldztr.supabase.co';
var SUPABASE_ANON_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN1ZmJlYWhqZWNod3B5dmxkenRyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE2NjYwNjAsImV4cCI6MjEwNzI0MjA2MH0.CdFElIVzjhz6SRF__vypI8v9m3jghjtciWx62YkYCn4';
var TABLE='frakce_kv';
var WEBHOOK_FALLBACK='';
var DEF_MENU=[{c:'Bar',n:'Koktejl The Palace',p:45},{c:'Bar',n:'Whisky 12y',p:60},{c:'Bar',n:'Pivo',p:15},{c:'Bar',n:'Šampaňské (láhev)',p:300},{c:'VIP',n:'VIP lóže / noc',p:1500},{c:'VIP',n:'Stůl s lahví',p:800},{c:'Vstup',n:'Vstupné',p:100}];

var S=null,webhook='',menu=DEF_MENU,isMgr=false,draft=[],fmKey='',hooks={},site=null,wd=null,tm=[],me={},dashData=null;
var $=function(i){return document.getElementById(i)};
var KINDS={shift:{t:'Docházka',c:0x6fbf8b},sale:{t:'Tržba',c:0xc9a45c},off:{t:'Žádost o volno',c:0x7a1424}};

function H(x){var h={apikey:SUPABASE_ANON_KEY,'Content-Type':'application/json'};
  h.Authorization='Bearer '+(S?S.access_token:SUPABASE_ANON_KEY);for(var k in x)h[k]=x[k];return h}
function rest(q,o){return fetch(SUPABASE_URL+'/rest/v1/'+TABLE+q,o)}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function money(n){return '$'+Number(n).toLocaleString('cs-CZ')}
function val(v){if(typeof v==='string'){try{return JSON.parse(v)}catch(e){}}return v}
async function getKey(key){
  try{var r=await rest('?select=value&key=eq.'+encodeURIComponent(key),{headers:H()});
  if(!r.ok)return null;var j=await r.json();return j.length?val(j[0].value):null}catch(e){return null}}
async function list(prefix){
  try{var r=await rest('?select=value&key=like.'+encodeURIComponent(prefix)+'*&limit=5000',{headers:H()});
  if(!r.ok)return[];return(await r.json()).map(function(x){return val(x.value)})}catch(e){return[]}}
async function setKey(key,value,ign){
  var go=function(v){return rest('?on_conflict=key',{method:'POST',headers:H({Prefer:(ign?'resolution=ignore-duplicates':'resolution=merge-duplicates')+',return=minimal'}),body:JSON.stringify({key:key,value:v})})};
  var r=await go(value);if(r.status===400||r.status===422)r=await go(JSON.stringify(value));
  if(!r.ok)throw new Error('Uložení selhalo ('+r.status+'). Zkontroluj oprávnění (RLS) v Supabase.')}

/* navigation */
function showSite(){document.body.classList.remove('in')}
function openZone(e){e.preventDefault();document.body.classList.add('in');window.scrollTo(0,0)}
function logout(clear){if(clear){$('icModal').hidden=true;S=null;isMgr=false;localStorage.removeItem('palace_s');$('panel').style.display='none';$('loginBox').style.display='block'}showSite()}

/* login */
async function login(){
  var b=$('loginBtn'),m=$('loginMsg');m.className='msg';m.textContent='';b.disabled=true;
  try{
    var r=await fetch(SUPABASE_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:$('em').value.trim(),password:$('pw').value})});
    var j=await r.json();
    if(!r.ok)throw new Error(r.status===400?'Špatný e-mail nebo heslo.':(j.msg||'Přihlášení selhalo.'));
    S=j;try{localStorage.setItem('palace_s',JSON.stringify(j))}catch(e){}
    enter();
  }catch(e){m.className='msg err';m.textContent=e.message}
  b.disabled=false}
async function enter(){
  $('loginBox').style.display='none';$('panel').style.display='grid';
  var u=S.user||{},md=u.user_metadata||{},role=(u.app_metadata||{}).role||'';
  isMgr=role==='vedeni'||role==='admin';
  document.querySelectorAll('.mgr').forEach(function(e){e.hidden=!isMgr});
  await setKey('palace_user:'+u.id,{id:u.id,name:(u.email||'').split('@')[0],ic:md.name||'',position:md.position||'Zaměstnanec'},true).catch(function(){});
  me=(await getKey('palace_user:'+u.id))||{};setWho();
  if(!me.ic){$('icIn').value=md.name||'';$('icModal').hidden=false;$('icIn').focus()}
  var w=await getKey('palace_webhook');webhook=(typeof w==='string'&&w)||WEBHOOK_FALLBACK;
  var hs=await getKey('palace_webhooks');hooks=(hs&&typeof hs==='object')?hs:{};
  if(isMgr)fmKey=(await getKey('palace_fivemanage'))||'';
  await loadMenu();loadAnn();go('dash')}

/* announcements */
async function loadAnn(){
  var a=await getKey('palace_announcement'),t=typeof a==='string'?a:(a&&a.text)||'';
  $('annText').textContent=t||'Zatím žádná oznámení.';$('annIn').value=t;var d=$('dashAnn');d.hidden=!t;d.textContent=t}
async function saveAnn(){
  var m=$('annMsg');m.className='msg';
  try{await setKey('palace_announcement',$('annIn').value);m.className='msg ok';m.textContent='Uloženo.';loadAnn()}
  catch(e){m.className='msg err';m.textContent=e.message}}

/* menu (public + editor) */
async function loadMenu(){var m=await getKey('palace_menu');if(Array.isArray(m)&&m.length)menu=m;renderMenu();fillItems()}
function renderMenu(){var g={};menu.forEach(function(i){var c=i.c||'Ostatní';(g[c]=g[c]||[]).push(i)});
  $('menuBox').innerHTML=Object.keys(g).map(function(c){return '<h3 class="cat">'+esc(c)+'</h3><div class="pg">'+g[c].map(function(i){return '<div class="pi">'+(i.img?'<img src="'+esc(i.img)+'" alt="">':'<div class="ph"></div>')+'<div class="pt"><span>'+esc(i.n)+'</span><b>'+money(i.p)+'</b></div></div>'}).join('')+'</div>'}).join('')}
function fillItems(){var s=document.querySelector('#p-sale [name=pol]');if(!s)return;
  s.innerHTML=menu.map(function(i,x){return '<option value="'+x+'">'+esc(i.n)+' ('+money(i.p)+')</option>'}).join('')+'<option value="x">Jiné (vlastní částka)</option>'}
function startEd(){draft=menu.map(function(i){return{c:i.c,n:i.n,p:i.p,img:i.img||''}});renderEd()}
$('edRows').addEventListener('input',function(e){var d=e.target.dataset;if(d.f)draft[d.x][d.f]=d.f==='p'?+e.target.value:e.target.value});
function addItem(){draft.push({c:draft.length?draft[draft.length-1].c:'',n:'',p:0,img:''});renderEd()}
async function saveMenu(){var m=$('edMsg');m.className='msg';
  var d=draft.filter(function(i){return String(i.n).trim()});
  try{await setKey('palace_menu',d);menu=d;renderMenu();fillItems();m.className='msg ok';m.textContent='Ceník uložen.'}
  catch(e){m.className='msg err';m.textContent=e.message}}

/* earnings */
async function loadEarn(){
  var o=$('earnOut');o.textContent='Načítám…';var since=0;
  if($('per').value==='last'){var p=await getKey('palace_payout');since=(p&&p.ts)||0}
  var cfg=await getKey('palace_settings'),pct=cfg&&cfg.commission!=null?+cfg.commission:20;$('pct').value=pct;
  var rows=(await list('sale:')).filter(function(r){return r&&r.ts>=since&&(isMgr||r.uid===S.user.id)});
  var g={};rows.forEach(function(r){var a=g[r.uid]=g[r.uid]||{name:r.name,n:0,t:0};a.n++;a.t+=Number(r.amount)||0});
  var L=Object.keys(g).map(function(k){return g[k]}).sort(function(a,b){return b.t-a.t});
  if(!L.length){o.innerHTML='<p class="lead">Za toto období zatím žádné prodeje.</p>';return}
  var T=0,E=0,h='<table class="tbl"><tr><th>Zaměstnanec</th><th>Prodejů</th><th>Tržba</th><th>Výdělek ('+pct+' %)</th></tr>'+
    L.map(function(a){var e=Math.round(a.t*pct)/100;T+=a.t;E+=e;return '<tr><td>'+esc(a.name)+'</td><td>'+a.n+'</td><td>'+money(a.t)+'</td><td>'+money(e)+'</td></tr>'}).join('');
  if(isMgr)h+='<tr><th>Celkem</th><th></th><th>'+money(T)+'</th><th>'+money(E)+'</th></tr>';
  o.innerHTML=h+'</table>'}
$('per').addEventListener('change',loadEarn);
async function savePct(){var m=$('earnMsg');m.className='msg';
  try{await setKey('palace_settings',{commission:+$('pct').value});m.className='msg ok';m.textContent='Provize uložena.';loadEarn()}
  catch(e){m.className='msg err';m.textContent=e.message}}
async function payout(){var m=$('earnMsg');
  if(!confirm('Uzavřít výplatu? Přehled „od poslední výplaty“ se vynuluje (data zůstanou uložena).'))return;
  try{await setKey('palace_payout',{ts:Date.now()});m.className='msg ok';m.textContent='Výplata uzavřena.';loadEarn()}
  catch(e){m.className='msg err';m.textContent=e.message}}

/* FiveManage upload */
function pickImage(cb){var i=$('urlIn'),o=$('urlMsg');i.value='';o.textContent='';$('urlModal').hidden=false;i.focus();
  $('urlOk').onclick=function(){var v=i.value.trim();if(!/^https:\/\/\S+$/i.test(v)){o.textContent='Vlož odkaz začínající https:// (z FiveManage).';return}$('urlModal').hidden=true;cb(v)};
  $('urlNo').onclick=function(e){e.preventDefault();$('urlModal').hidden=true}}
function pickImageOld(cb){var f=$('fileIn');f.value='';
  f.onchange=async function(){var file=f.files[0];if(!file)return;
    if(!fmKey){alert('Chybí API klíč FiveManage (v databázi klíč palace_fivemanage).');return}
    try{var fd=new FormData();fd.append('file',file);
      var r=await fetch('https://api.fivemanage.com/api/v3/file?apiKey='+encodeURIComponent(fmKey),{method:'POST',body:fd});
      var j=await r.json(),u=(j.data&&j.data.url)||j.url;
      if(!r.ok||!u)throw new Error(j.error||('chyba '+r.status));cb(u)
    }catch(e){alert('Nahrání obrázku selhalo: '+e.message)}};
  f.click()}

/* ceník: řádky s obrázkem */
function renderEd(){$('edRows').innerHTML=draft.map(function(i,x){var a=' data-x="'+x+'" ';
  return '<div class="edrow">'+(i.img?'<img class="th" src="'+esc(i.img)+'" alt="">':'<span class="th"></span>')+'<input'+a+'data-f="c" value="'+esc(i.c)+'" placeholder="Kategorie" aria-label="Kategorie"><input'+a+'data-f="n" value="'+esc(i.n)+'" placeholder="Název" aria-label="Název"><input'+a+'data-f="p" type="number" min="0" value="'+esc(i.p)+'" aria-label="Cena"><button type="button" class="btn ghost" data-up="'+x+'">Odkaz na obrázek</button><button type="button" class="btn ghost" data-del="'+x+'" aria-label="Smazat položku">×</button></div>'}).join('')}
$('edRows').addEventListener('click',function(e){var d=e.target.dataset;
  if(d.del!=null){draft.splice(+d.del,1);renderEd()}
  else if(d.up!=null)pickImage(function(u){draft[+d.up].img=u;renderEd()})});

/* obsah hlavní stránky */
var DEF_SITE={tag:'Noční klub v srdci města. Hudba, drinky a večer, na který se nezapomíná.',hero:'',
  contact:'Rezervace VIP lóží a soukromých akcí přes telefon ve hře nebo na recepci u vchodu. Hledáme nové zaměstnance.',
  info:[{l:'Otevřeno',v:'Pá–So od 22:00'},{l:'Dress code',v:'Elegantní'},{l:'Vstupné',v:'$100'},{l:'VIP lóže',v:'na rezervaci'}],
  svc:[{t:'Hlavní parket',d:'Rezidentní DJs, světelná show a nejlepší zvuk ve městě.',img:''},
  {t:'VIP lóže',d:'Soukromé lóže s vlastní obsluhou a lahvovým servisem.',img:''},
  {t:'Bar',d:'Autorské koktejly, whisky a šampaňské.',img:''}]};
site=DEF_SITE;
async function loadSite(){var s=await getKey('palace_site');if(s&&typeof s==='object'&&!Array.isArray(s))site=Object.assign({},DEF_SITE,s);renderSite()}
function renderSite(){$('heroP').textContent=site.tag;$('contactTxt').textContent=site.contact;
  var hb=$('hero').style;hb.backgroundImage=site.hero?'linear-gradient(rgba(7,7,7,.7),rgba(7,7,7,.93)),url("'+String(site.hero).replace(/["\\]/g,'')+'")':'';hb.backgroundSize=site.hero?'cover':'';hb.backgroundPosition='center';
  $('infoGrid').innerHTML=(site.info||[]).map(function(i,x){return '<div class="stat"><span class="ib"><svg class="ic" data-i="'+['clock','shirt','ticket','crown'][x%4]+'"></svg></span><p>'+esc(i.l)+'</p><b>'+esc(i.v)+'</b></div>'}).join('');
  $('svcGrid').innerHTML=site.svc.map(function(s){return '<div class="card2">'+(s.img?'<img class="cimg" src="'+esc(s.img)+'" alt="">':'')+'<h3 class="gt">'+esc(s.t)+'</h3><p>'+esc(s.d)+'</p></div>'}).join('');icons()}
function startWeb(){wd=JSON.parse(JSON.stringify(site));$('wTag').value=wd.tag;$('wContact').value=wd.contact;renderWeb()}
function renderWeb(){var hi=$('wHeroImg');hi.src=wd.hero||'';hi.hidden=!wd.hero;
  $('wInfo').innerHTML=wd.info.map(function(s,x){var a=' data-x="'+x+'" ';return '<div class="irow"><input'+a+'data-f="l" value="'+esc(s.l)+'" aria-label="Popisek"><input'+a+'data-f="v" value="'+esc(s.v)+'" aria-label="Hodnota"></div>'}).join('');
  $('wSvc').innerHTML=wd.svc.map(function(s,x){var a=' data-x="'+x+'" ';
  return '<div class="svrow">'+(s.img?'<img class="th" src="'+esc(s.img)+'" alt="">':'<span class="th"></span>')+'<input'+a+'data-f="t" value="'+esc(s.t)+'" placeholder="Název" aria-label="Název"><textarea'+a+'data-f="d" aria-label="Popis">'+esc(s.d)+'</textarea><button type="button" class="btn ghost" data-up="'+x+'">Odkaz na obrázek</button><button type="button" class="btn ghost" data-del="'+x+'" aria-label="Smazat">×</button></div>'}).join('')}
function upHero(){pickImage(function(u){wd.hero=u;renderWeb()})}
function addSvc(){wd.svc.push({t:'',d:'',img:''});renderWeb()}
$('wSvc').addEventListener('input',function(e){var d=e.target.dataset;if(d.f)wd.svc[d.x][d.f]=e.target.value});
$('wSvc').addEventListener('click',function(e){var d=e.target.dataset;
  if(d.del!=null){wd.svc.splice(+d.del,1);renderWeb()}
  else if(d.up!=null)pickImage(function(u){wd.svc[+d.up].img=u;renderWeb()})});
async function saveSite(){var m=$('webMsg');m.className='msg';wd.tag=$('wTag').value;wd.contact=$('wContact').value;
  wd.svc=wd.svc.filter(function(s){return String(s.t).trim()});
  try{await setKey('palace_site',wd);site=wd;renderSite();m.className='msg ok';m.textContent='Web uložen.'}
  catch(e){m.className='msg err';m.textContent=e.message}}

/* tým: IC jména */
async function loadTeam(){var P=(await list('palace_user:')).filter(function(p){return p&&p.ic}),g=$('teamGrid');
  g.innerHTML=P.length?P.map(function(p){return '<div class="card2 tm"><span class="av">'+esc(ini(p.ic))+'</span><div><h3 class="gt">'+esc(p.ic)+'</h3><small>'+esc(p.position||'')+'</small></div></div>'}).join(''):'<div class="card2"><small>Tým se připravuje.</small></div>'}
async function startTeam(){var all=await list('palace_user:');
  tm=all.filter(function(p){return p&&p.id&&(isMgr||p.id===S.user.id)});
  $('teamLead').textContent=isMgr?'Nastav IC jména a pozice. Kdo nemá IC jméno, se na webu nezobrazí.':'Nastav si své IC jméno. Na webu se zobrazí po uložení.';renderTm()}
function renderTm(){$('tmRows').innerHTML=tm.map(function(p,x){var a=' data-x="'+x+'" ';
  return '<div class="tmrow"><span class="acc">'+esc(p.name||'')+'</span><input'+a+'data-f="ic" value="'+esc(p.ic||'')+'" placeholder="IC jméno" aria-label="IC jméno"><input'+a+'data-f="position" value="'+esc(p.position||'')+'" placeholder="Pozice" aria-label="Pozice"'+(isMgr?'':' disabled')+'></div>'}).join('')}
$('tmRows').addEventListener('input',function(e){var d=e.target.dataset;if(d.f)tm[d.x][d.f]=e.target.value});
async function saveTeam(){var m=$('tmMsg');m.className='msg';
  try{for(var i=0;i<tm.length;i++){await setKey('palace_user:'+tm[i].id,tm[i]);if(tm[i].id===S.user.id){me=tm[i];setWho()}}m.className='msg ok';m.textContent='Uloženo.';loadTeam()}
  catch(e){m.className='msg err';m.textContent=e.message}}

/* tabs */
var ICON={dash:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
sale:'<path d="M6 2 4 6v14h16V6l-2-4z"/><path d="M4 6h16"/><path d="M16 10a4 4 0 0 1-8 0"/>',
shift:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
earn:'<path d="M12 2v20"/><path d="M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
team:'<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M17 4a4 4 0 0 1 0 8"/><path d="M22 21a7 7 0 0 0-4-6"/>',
off:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
ann:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>',
menu:'<path d="M4 6h16M4 12h16M4 18h10"/>',
web:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
shield:'<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/>',
set:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
star:'<path d="M12 2l3 7 7 .6-5.3 4.7 1.7 7.2L12 17.8l-6.4 3.7 1.7-7.2L2 9.6 9 9z"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
shirt:'<path d="M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
ticket:'<path d="M3 8a2 2 0 0 0 0 8v2h18v-2a2 2 0 0 1 0-8V6H3z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
crown:'<path d="M3 18h18l1-11-5 4-5-7-5 7-5-4z"/>',
cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 16l2 2 4-4"/>',
moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'};
function icons(){document.querySelectorAll('svg.ic').forEach(function(s){s.setAttribute('viewBox','0 0 24 24');s.innerHTML=ICON[s.dataset.i]||''})}
function ini(n){return String(n||'').trim().split(/\s+/).slice(0,2).map(function(w){return w[0]||''}).join('').toUpperCase()}
function myName(){var md=(S&&S.user&&S.user.user_metadata)||{};return me.ic||md.name||((S&&S.user&&S.user.email)||'').split('@')[0]}
function setWho(){var n=myName(),hr=new Date().getHours();$('hi').textContent=hr<5?'Dobrou noc':hr<11?'Dobré ráno':hr<18?'Dobré odpoledne':'Dobrý večer';$('who').textContent=n;$('av').textContent=ini(n);
  $('sideRole').textContent=(me.position||'Zaměstnanec')+(isMgr&&String(me.position||'').toLowerCase().indexOf('veden')<0?' · vedení':'');
  $('today').textContent=new Date().toLocaleDateString('cs-CZ',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}
function ago(ts){var m=Math.round((Date.now()-ts)/60000);return m<1?'právě teď':m<60?'před '+m+' min':m<1440?'před '+Math.round(m/60)+' h':'před '+Math.round(m/1440)+' d'}

/* navigace zaměstnanecké zóny */
function go(t){document.querySelectorAll('#tabs button').forEach(function(b){b.setAttribute('aria-selected',b.dataset.t===t)});
  document.querySelectorAll('.pane').forEach(function(p){p.classList.toggle('on',p.id==='p-'+t)});
  if(t==='dash')loadDash();if(t==='earn')loadEarn();if(t==='menu')startEd();if(t==='team')startTeam();if(t==='web')startWeb();if(t==='mgr')loadMgr();if(t==='set')startSet();if(t==='off')loadMyLeave();if(t==='cal')loadCal();window.scrollTo(0,0)}
$('tabs').addEventListener('click',function(e){var b=e.target.closest('button');if(b&&b.dataset.t)go(b.dataset.t)});
$('wInfo').addEventListener('input',function(e){var d=e.target.dataset;if(d.f)wd.info[d.x][d.f]=e.target.value});

/* dashboard */
var COL=['#c9961a','#3f8f7a','#9a9a9a','#2f73b8','#6b5a2a'];
async function loadDash(){
  var r=await Promise.all([getKey('palace_payout'),getKey('palace_settings'),list('sale:'),list('palace_user:')]),uid=S.user.id;
  var all=r[2].filter(function(x){return x&&x.ts});
  dashData={all:all,since:(r[0]&&r[0].ts)||0,pct:r[1]&&r[1].commission!=null?+r[1].commission:20,
    mine:all.filter(function(x){return isMgr||x.uid===uid}),people:r[3].filter(function(p){return p&&p.ic}).length};
  drawDash();loadToday()}
function smooth(p){var d='M'+p[0][0]+','+p[0][1],cl=function(y,u,v){return Math.min(Math.max(y,Math.min(u,v)),Math.max(u,v))};
  for(var i=0;i<p.length-1;i++){var a=p[i-1]||p[i],b=p[i],c=p[i+1],e=p[i+2]||c;
  d+=' C'+(b[0]+(c[0]-a[0])/6)+','+cl(b[1]+(c[1]-a[1])/6,b[1],c[1])+' '+(c[0]-(e[0]-b[0])/6)+','+cl(c[1]-(e[1]-b[1])/6,b[1],c[1])+' '+c[0]+','+c[1]}return d}
function lineSvg(a,b,lb){var W=900,Hh=300,L=56,R=14,Tp=12,Bt=28,n=a.length,mx=Math.max.apply(null,a.concat(b,[1])),k=Math.pow(10,Math.floor(Math.log10(mx))),q=[1,2,2.5,5,10].filter(function(f){return f*k*4>=mx})[0]*k;
  mx=q*4;
  var X=function(i){return L+(n>1?i*(W-L-R)/(n-1):0)},Y=function(v){return Tp+(Hh-Tp-Bt)*(1-v/mx)},g='';
  for(var i=0;i<=4;i++){var y=Y(mx*i/4);g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'" class="gl"/><text x="'+(L-8)+'" y="'+(y+4)+'" text-anchor="end">'+Math.round(mx*i/4).toLocaleString('cs-CZ')+'</text>'}
  var st=n>10?Math.ceil(n/7):1;lb.forEach(function(t,i){if(i%st===0||i===n-1)g+='<text x="'+X(i)+'" y="'+(Hh-8)+'" text-anchor="middle">'+t+'</text>'});
  var P=function(s){return s.map(function(v,i){return[X(i),Y(v)]})},dots=function(s,c){return n>14?'':P(s).map(function(p){return '<circle cx="'+p[0]+'" cy="'+p[1]+'" r="4" fill="#fff" stroke="'+c+'" stroke-width="2"/>'}).join('')};
  var pa=P(a),ar=smooth(pa)+' L'+pa[n-1][0]+','+Y(0)+' L'+pa[0][0]+','+Y(0)+' Z';
  return '<svg viewBox="0 0 '+W+' '+Hh+'" role="img" aria-label="Graf tržeb"><defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9a521" stop-opacity=".35"/><stop offset="1" stop-color="#d9a521" stop-opacity="0"/></linearGradient></defs>'+g+'<path d="'+ar+'" fill="url(#ag)"/>'+'<path d="'+smooth(P(b))+'" class="l2"/><path d="'+smooth(P(a))+'" class="l1"/>'+dots(b,'#aaa')+dots(a,'#d9a521')+'</svg>'}
function drawDash(){
  var d=dashData,uid=S.user.id,per=d.mine.filter(function(x){return x.ts>=d.since}),T=0;
  per.forEach(function(x){T+=Number(x.amount)||0});var E=Math.round(T*d.pct)/100,g={};
  d.all.filter(function(x){return x.ts>=d.since}).forEach(function(x){var a=g[x.uid]=g[x.uid]||{n:x.name,t:0};a.t+=Number(x.amount)||0});
  var B=Object.keys(g).map(function(k){return{id:k,n:g[k].n,t:g[k].t}}).sort(function(a,b){return b.t-a.t}),rk=0;B.forEach(function(b,i){if(b.id===uid)rk=i+1});
  var C=isMgr?[['sale','Prodejů',per.length],['earn','Tržba',money(T)],['dash','Výplaty zaměstnancům',money(E)],['team','Zaměstnanců v týmu',d.people]]
    :[['sale','Moje prodeje',per.length],['earn','Moje tržba',money(T)],['dash','Můj výdělek ('+d.pct+' %)',money(E)],['team','Průměr na prodej',money(Math.round(per.length?T/per.length:0))]];
  $('stats').innerHTML=C.map(function(s){return '<div class="stat"><span class="ib"><svg class="ic" data-i="'+s[0]+'"></svg></span><p>'+s[1]+'</p><b>'+s[2]+'</b></div>'}).join('');icons();
  var n=+$('rng').value,days=[],now=new Date();now.setHours(0,0,0,0);
  for(var i=n-1;i>=0;i--){var t=new Date(now);t.setDate(now.getDate()-i);days.push(t)}
  var v1=days.map(function(t){var a=+t,b=a+864e5,s=0;d.mine.forEach(function(x){if(x.ts>=a&&x.ts<b)s+=Number(x.amount)||0});return s}),v2=v1.map(function(v){return v*d.pct/100});
  $('lineBox').innerHTML=lineSvg(v1,v2,days.map(function(t){return t.getDate()+'.'+(t.getMonth()+1)+'.'}));
  var it={};per.forEach(function(x){it[x.item]=(it[x.item]||0)+(Number(x.amount)||0)});
  var I=Object.keys(it).map(function(k){return[k,it[k]]}).sort(function(a,b){return b[1]-a[1]}),top=I.slice(0,4),rest=I.slice(4).reduce(function(s,x){return s+x[1]},0);if(rest)top.push(['Ostatní',rest]);
  var CC=2*Math.PI*60,o=0;
  $('donutBox').innerHTML=T?'<svg viewBox="0 0 160 160" class="dn">'+top.map(function(x,i){var l=x[1]/T*CC,s='<circle cx="80" cy="80" r="60" fill="none" stroke="'+COL[i]+'" stroke-width="24" stroke-dasharray="'+l+' '+(CC-l)+'" stroke-dashoffset="'+(-o)+'" transform="rotate(-90 80 80)"/>';o+=l;return s}).join('')+'<text x="80" y="85" text-anchor="middle" class="dt">'+money(T)+'</text></svg><ul class="lg">'+top.map(function(x,i){return '<li><i style="background:'+COL[i]+'"></i>'+esc(x[0])+' <b>'+Math.round(x[1]/T*100)+' %</b></li>'}).join('')+'</ul>':'<p class="empty">Zatím žádná data.</p>';
  var L6=d.mine.slice().sort(function(a,b){return b.ts-a.ts}).slice(0,6);
  $('lastTbl').innerHTML=L6.length?'<tr><th>ID</th><th>Zaměstnanec</th><th>Položka</th><th>Částka</th><th>Čas</th></tr>'+L6.map(function(x){return '<tr><td class="g">#'+String(x.ts).slice(-5)+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.item)+(x.qty>1?' ×'+x.qty:'')+'</td><td>'+money(x.amount)+'</td><td>'+ago(x.ts)+'</td></tr>'}).join(''):'<tr><td class="empty">Zatím žádné prodeje.</td></tr>';
  $('board').innerHTML=B.length?B.slice(0,5).map(function(b,i){return '<div class="brow"><span class="av">'+esc(ini(b.n))+'</span><div><b>'+esc(b.n)+'</b><small>#'+(i+1)+'</small></div><span class="g">'+money(b.t)+'</span></div>'}).join(''):'<p class="empty">Zatím žádná data.</p>'}
/* první přihlášení: IC jméno */
async function saveIc(){var v=$('icIn').value.trim(),m=$('icMsg');m.className='msg';
  if(v.length<3){m.className='msg err';m.textContent='Zadej své IC jméno (alespoň 3 znaky).';return}
  try{var p=Object.assign({id:S.user.id,name:(S.user.email||'').split('@')[0],position:'Zaměstnanec'},me,{ic:v});
    await setKey('palace_user:'+S.user.id,p);me=p;setWho();$('icModal').hidden=true;loadTeam()}
  catch(e){m.className='msg err';m.textContent=e.message}}

/* nastavení: webhooky a FiveManage */
function hookUrl(k){return(hooks&&hooks[k])||webhook}
function okHook(u){return !u||/^https:\/\/([\w-]+\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+/.test(u)}
async function startSet(){var m=await getKey('palace_webhook'),hs=(await getKey('palace_webhooks'))||{};
  $('whMain').value=typeof m==='string'?m:'';$('whSale').value=hs.sale||'';$('whShift').value=hs.shift||'';$('whOff').value=hs.off||'';$('whCal').value=hs.cal||'';$('whWeb').value=(await getKey('palace_webhook_web'))||'';$('setMsg').textContent=''}
async function saveSettings(){var m=$('setMsg');m.className='msg';
  var main=$('whMain').value.trim(),hs={sale:$('whSale').value.trim(),shift:$('whShift').value.trim(),off:$('whOff').value.trim(),cal:$('whCal').value.trim()},web=$('whWeb').value.trim();
  if(![main,hs.sale,hs.shift,hs.off,hs.cal,web].every(okHook)){m.className='msg err';m.textContent='Webhook musí být odkaz z Discordu (https://discord.com/api/webhooks/...).';return}
  try{await setKey('palace_webhook',main);await setKey('palace_webhooks',hs);await setKey('palace_webhook_web',web);
    webhook=main;hooks=hs;m.className='msg ok';m.textContent='Nastavení uloženo.'}
  catch(e){m.className='msg err';m.textContent=e.message}}
async function testHook(){var m=$('setMsg'),u=$('whMain').value.trim();m.className='msg';
  if(!u||!okHook(u)){m.className='msg err';m.textContent='Vlož platný výchozí webhook.';return}
  try{var r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'The Palace',content:'Zkušební zpráva z webu The Palace. Webhook funguje.'})});
    if(!r.ok)throw new Error('Discord odmítl zprávu ('+r.status+').');m.className='msg ok';m.textContent='Zkušební zpráva odeslána.'}
  catch(e){m.className='msg err';m.textContent=e.message}}

/* vedení */
var mg=null;
async function delKey(k){var r=await rest('?key=eq.'+encodeURIComponent(k),{method:'DELETE',headers:H()});if(!r.ok)throw new Error('Smazání selhalo ('+r.status+').')}
function hook(t,c,f,kind){var wu=hookUrl(kind||'off');if(!wu)return;fetch(wu,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'The Palace',embeds:[{title:t,color:c,fields:f,timestamp:new Date().toISOString()}]})}).catch(function(){})}
function hoursBy(sh,since){var g={},cur={};sh.slice().sort(function(a,b){return a.ts-b.ts}).forEach(function(s){
  if(s.type==='in')cur[s.uid]=s.ts;else if(cur[s.uid]){if(s.ts>=since)g[s.uid]=(g[s.uid]||0)+s.ts-cur[s.uid];cur[s.uid]=0}});return{h:g,on:cur}}
function hrs(ms){return(ms/36e5).toFixed(1).replace('.',',')+' h'}
async function loadMgr(){
  var r=await Promise.all([getKey('palace_payout'),getKey('palace_settings'),list('sale:'),list('shift:'),list('leave:'),list('palace_user:')]);
  mg={since:(r[0]&&r[0].ts)||0,pct:r[1]&&r[1].commission!=null?+r[1].commission:20,sales:r[2].filter(Boolean),shifts:r[3].filter(Boolean),leaves:r[4].filter(Boolean),people:r[5].filter(function(p){return p&&p.id})};
  var o=$('nSel');if(!o.options.length){o.innerHTML=mg.people.map(function(p){return '<option value="'+esc(p.id)+'">'+esc(p.ic||p.name)+'</option>'}).join('');loadNote()}
  drawMgr()}
function drawMgr(){var d=mg,now=Date.now(),per=d.sales.filter(function(x){return x.ts>=d.since}),hh=hoursBy(d.shifts,d.since),T=0,ms=0,nm={};
  var pend=d.leaves.filter(function(l){return l.status==='pending'});
  per.forEach(function(x){T+=Number(x.amount)||0});Object.keys(hh.h).forEach(function(k){ms+=hh.h[k]});
  var on=Object.keys(hh.on).filter(function(u){return hh.on[u]&&now-hh.on[u]<576e5});
  d.people.forEach(function(p){nm[p.id]=p.ic||p.name});
  $('mgStats').innerHTML=[['shift','Ve službě teď',on.length],['off','Čekající žádosti',pend.length],['earn','Tržba za období',money(T)],['shift','Odpracováno za období',hrs(ms)]].map(function(s){return '<div class="stat"><span class="ib"><svg class="ic" data-i="'+s[0]+'"></svg></span><p>'+s[1]+'</p><b>'+s[2]+'</b></div>'}).join('');icons();
  var R=d.people.map(function(p){var t=0,n=0;per.forEach(function(x){if(x.uid===p.id){t+=Number(x.amount)||0;n++}});return{p:p,n:n,t:t,h:hh.h[p.id]||0}}).sort(function(a,b){return b.t-a.t});
  $('mgEmp').innerHTML='<tr><th>Zaměstnanec</th><th>Pozice</th><th>Prodejů</th><th>Tržba</th><th>Výdělek ('+d.pct+' %)</th><th>Hodiny</th></tr>'+R.map(function(x){return '<tr><td>'+esc(x.p.ic||x.p.name)+(x.p.ic?'':' <small>(bez IC)</small>')+'</td><td>'+esc(x.p.position||'')+'</td><td>'+x.n+'</td><td>'+money(x.t)+'</td><td class="g">'+money(Math.round(x.t*d.pct)/100)+'</td><td>'+hrs(x.h)+'</td></tr>'}).join('');
  $('mgOn').innerHTML=on.length?on.map(function(u){return '<span class="chip">'+esc(nm[u]||'?')+' · od '+new Date(hh.on[u]).toLocaleTimeString('cs-CZ',{hour:'2-digit',minute:'2-digit'})+'</span>'}).join(''):'<p class="empty">Nikdo není ve službě.</p>';
  var LV=d.leaves.slice().sort(function(a,b){return((a.status==='pending')?0:1)-((b.status==='pending')?0:1)||b.ts-a.ts}).slice(0,10);
  $('mgLeaves').innerHTML=LV.length?LV.map(function(l){var k=l.ts+':'+l.uid;return '<div class="lrow"><div><b>'+esc(nm[l.uid]||l.name)+'</b> · '+esc(l.from)+' – '+esc(l.to)+'<small>'+esc(l.reason||'')+'</small></div>'+(l.status==='pending'?'<div><button class="btn" data-a="approved" data-k="'+k+'">Schválit</button><button class="btn ghost" data-a="denied" data-k="'+k+'">Zamítnout</button></div>':'<span class="bd '+(l.status==='approved'?'ok':'no')+'">'+(l.status==='approved'?'Schváleno':'Zamítnuto')+'</span>')+'</div>'}).join(''):'<p class="empty">Žádné žádosti.</p>';
  var S10=d.sales.slice().sort(function(a,b){return b.ts-a.ts}).slice(0,10);
  $('mgSales').innerHTML=S10.length?S10.map(function(x){return '<div class="lrow"><div><b>'+esc(nm[x.uid]||x.name)+'</b> · '+esc(x.item)+(x.qty>1?' ×'+x.qty:'')+' · '+money(x.amount)+'<small>'+ago(x.ts)+(x.customer?' · '+esc(x.customer):'')+'</small></div><button class="btn ghost" data-k="'+x.ts+':'+x.uid+'">Storno</button></div>'}).join(''):'<p class="empty">Žádné prodeje.</p>'}
$('mgLeaves').addEventListener('click',async function(e){var b=e.target.closest('button');if(!b||!b.dataset.a)return;
  var l=mg.leaves.filter(function(x){return x.ts+':'+x.uid===b.dataset.k})[0];if(!l)return;
  try{l.status=b.dataset.a;await setKey('leave:'+b.dataset.k,l);
    hook('Žádost o volno: '+(l.status==='approved'?'schváleno':'zamítnuto'),l.status==='approved'?0x35c98a:0xe5646f,[{name:'Zaměstnanec',value:l.name,inline:true},{name:'Termín',value:l.from+' – '+l.to,inline:true},{name:'Rozhodl',value:myName(),inline:true}]);drawMgr()}
  catch(er){l.status='pending';alert(er.message)}});
$('mgSales').addEventListener('click',async function(e){var b=e.target.closest('button');if(!b||!b.dataset.k)return;
  if(!confirm('Stornovat tento prodej? Smaže se z tržeb a výdělků.'))return;
  try{await delKey('sale:'+b.dataset.k);mg.sales=mg.sales.filter(function(x){return x.ts+':'+x.uid!==b.dataset.k});drawMgr()}catch(er){alert(er.message)}});
async function loadNote(){var u=$('nSel').value;$('nTxt').value=u?(await getKey('mgr:note:'+u))||'':''}
$('nSel').addEventListener('change',loadNote);
async function saveNote(){var m=$('nMsg');m.className='msg';
  try{await setKey('mgr:note:'+$('nSel').value,$('nTxt').value);m.className='msg ok';m.textContent='Poznámka uložena.'}catch(e){m.className='msg err';m.textContent=e.message}}
async function loadMyLeave(){var L=(await list('leave:')).filter(function(l){return l&&l.uid===S.user.id}).sort(function(a,b){return b.ts-a.ts}).slice(0,8);
  $('myLeave').innerHTML=L.length?'<label>Moje žádosti</label>'+L.map(function(l){var s=l.status;return '<div class="lrow"><div>'+esc(l.from)+' – '+esc(l.to)+'<small>'+esc(l.reason||'')+'</small></div><span class="bd '+(s==='approved'?'ok':s==='denied'?'no':'wt')+'">'+(s==='approved'?'Schváleno':s==='denied'?'Zamítnuto':'Čeká')+'</span></div>'}).join(''):''}
$('rng').addEventListener('change',function(){if(dashData)drawDash()});
icons();

window.addEventListener('scroll',function(){document.querySelector('.pub').classList.toggle('sc',scrollY>8)},{passive:true});
/* kalendář přítomnosti */
var cal={y:0,m:0,sel:'',rows:[]};
function ds(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
async function loadCal(){if(!cal.y){var n=new Date();cal.y=n.getFullYear();cal.m=n.getMonth();cal.sel=ds(n)}
  cal.rows=(await list('avail:')).filter(function(r){return r&&r.date});drawCal()}
function calNav(k){var d=new Date(cal.y,cal.m+k,1);cal.y=d.getFullYear();cal.m=d.getMonth();drawCal()}
function drawCal(){var f=new Date(cal.y,cal.m,1),off=(f.getDay()+6)%7,n=new Date(cal.y,cal.m+1,0).getDate(),t=ds(new Date()),h='';
  $('calTitle').textContent=f.toLocaleDateString('cs-CZ',{month:'long',year:'numeric'});
  ['Po','Út','St','Čt','Pá','So','Ne'].forEach(function(w){h+='<b class="wd">'+w+'</b>'});
  for(var i=0;i<off;i++)h+='<span></span>';
  for(var d=1;d<=n;d++){var k=ds(new Date(cal.y,cal.m,d)),L=cal.rows.filter(function(r){return r.date===k}),mine=L.some(function(r){return r.uid===S.user.id});
    h+='<button type="button" class="cd'+(k===t?' td':'')+(mine?' mine':'')+(k===cal.sel?' sel':'')+'" data-d="'+k+'" aria-label="'+d+'. '+(cal.m+1)+'., zapsáno '+L.length+'"><span>'+d+'</span>'+(L.length?'<em>'+L.length+'</em>':'')+'</button>'}
  $('calGrid').innerHTML=h;drawDay()}
function drawDay(){var L=cal.rows.filter(function(r){return r.date===cal.sel}).sort(function(a,b){return String(a.from).localeCompare(String(b.from))}),
  my=L.filter(function(r){return r.uid===S.user.id})[0]||{},dt=new Date(cal.sel+'T12:00:00').toLocaleDateString('cs-CZ',{weekday:'long',day:'numeric',month:'long'});
  $('calDay').innerHTML='<div class="ch"><h3>'+dt+'</h3></div>'+(L.length?L.map(function(r){return '<div class="lrow"><div><b>'+esc(r.name)+'</b> · '+esc(r.from)+'–'+esc(r.to)+(r.note?'<small>'+esc(r.note)+'</small>':'')+'</div>'+(r.uid===S.user.id||isMgr?'<button type="button" class="btn ghost" data-del="'+esc(r.uid)+'" aria-label="Odebrat">×</button>':'')+'</div>'}).join(''):'<p class="empty">Zatím se nikdo nezapsal.</p>')+
  '<div class="two"><div><label for="cF">Od</label><input id="cF" type="time" value="'+esc(my.from||'21:00')+'"></div><div><label for="cT">Do</label><input id="cT" type="time" value="'+esc(my.to||'03:00')+'"></div></div><label for="cN">Poznámka</label><input id="cN" value="'+esc(my.note||'')+'" placeholder="např. Bar"><p class="msg" id="calMsg" role="status"></p><button type="button" class="btn" data-save="1">'+(my.uid?'Upravit mou přítomnost':'Budu přítomen')+'</button>'}
$('calGrid').addEventListener('click',function(e){var b=e.target.closest('button');if(b&&b.dataset.d){cal.sel=b.dataset.d;drawCal()}});
$('calDay').addEventListener('click',async function(e){var b=e.target.closest('button');if(!b)return;
  try{if(b.dataset.save){var rec={uid:S.user.id,name:myName(),date:cal.sel,from:$('cF').value,to:$('cT').value,note:$('cN').value,ts:Date.now()};
      if(!rec.from||!rec.to)throw new Error('Vyplň čas od a do.');
      await setKey('avail:'+rec.date+':'+rec.uid,rec);cal.rows=cal.rows.filter(function(r){return !(r.date===rec.date&&r.uid===rec.uid)});cal.rows.push(rec);drawCal();
      $('calMsg').className='msg ok';$('calMsg').textContent='Uloženo.';
      hook('Přítomnost',0x6fbf8b,[{name:'Zaměstnanec',value:rec.name,inline:true},{name:'Den',value:rec.date,inline:true},{name:'Čas',value:rec.from+' – '+rec.to,inline:true}].concat(rec.note?[{name:'Poznámka',value:rec.note.slice(0,500)}]:[]),'cal')}
    else if(b.dataset.del){var id=b.dataset.del;await delKey('avail:'+cal.sel+':'+id);cal.rows=cal.rows.filter(function(r){return !(r.date===cal.sel&&r.uid===id)});drawCal()}}
  catch(er){var m=$('calMsg');m.className='msg err';m.textContent=er.message}});
async function loadToday(){var t=ds(new Date()),L=(await list('avail:')).filter(function(r){return r&&r.date===t}).sort(function(a,b){return String(a.from).localeCompare(String(b.from))});
  $('todayBox').innerHTML=L.length?L.map(function(r){return '<div class="lrow"><div><b>'+esc(r.name)+'</b><small>'+esc(r.note||'')+'</small></div><span class="g">'+esc(r.from)+'–'+esc(r.to)+'</span></div>'}).join(''):'<p class="empty">Na dnešek se zatím nikdo nezapsal. <a href="#" class="g" onclick="go(\'cal\');return false">Zapsat se</a></p>'}

/* veřejná rezervace -> webhook pro web */
$('rez').addEventListener('submit',async function(e){e.preventDefault();var f=e.target,m=f.querySelector('.msg'),b=f.querySelector('button'),el=f.elements;m.className='msg';
  var last=0;try{last=+localStorage.getItem('palace_rez')||0}catch(x){}
  if(Date.now()-last<60000){m.className='msg err';m.textContent='Chvilku počkej před další rezervací.';return}
  b.disabled=true;
  try{var u=await getKey('palace_webhook_web');if(!u||!okHook(u))throw new Error('Rezervace přes web jsou dočasně nedostupné. Zkus recepci ve hře.');
    var fl=[{name:'IC jméno',value:el.n.value.slice(0,60),inline:true},{name:'Telefon',value:el.t.value.slice(0,30),inline:true},{name:'Rezervace',value:el.k.value,inline:true},{name:'Kdy',value:el.d.value.slice(0,60),inline:true}];
    if(el.p.value.trim())fl.push({name:'Poznámka',value:el.p.value.slice(0,500)});
    var r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'The Palace Web',allowed_mentions:{parse:[]},embeds:[{title:'Nová rezervace z webu',color:0xc9a45c,fields:fl,timestamp:new Date().toISOString()}]})});
    if(!r.ok)throw new Error('Odeslání se nepovedlo ('+r.status+').');
    try{localStorage.setItem('palace_rez',Date.now())}catch(x){}
    m.className='msg ok';m.textContent='Rezervace odeslána. Ozveme se ti ve hře.';f.reset()}
  catch(er){m.className='msg err';m.textContent=er.message}
  b.disabled=false});

/* forms -> (database) + discord */
document.querySelectorAll('form.pane').forEach(function(f){f.addEventListener('submit',async function(e){
  e.preventDefault();var m=f.querySelector('.msg'),b=f.querySelector('button'),kind=f.dataset.kind,k=KINDS[kind];
  var u=S.user||{},md=u.user_metadata||{},nm=myName();
  var fields=[{name:'Zaměstnanec',value:nm,inline:true}];m.className='msg';b.disabled=true;
  try{
    if(kind==='sale'){
      var el=f.elements,qty=Math.max(1,+el.qty.value||1),it=el.pol.value==='x'?null:menu[+el.pol.value];
      var amount=it?Number(it.p)*qty:+el.custom.value,label=it?it.n:'Jiné';
      if(!(amount>0))throw new Error('Zadej vlastní částku.');
      var rec={uid:u.id,name:nm,item:label,qty:qty,amount:amount,customer:el.customer.value,note:el.note.value,ts:Date.now()};
      await setKey('sale:'+rec.ts+':'+u.id,rec);
      fields.push({name:'Položka',value:label,inline:true},{name:'Množství',value:String(qty),inline:true},{name:'Částka',value:money(amount),inline:true});
      if(rec.customer)fields.push({name:'Zákazník',value:rec.customer,inline:true});
      if(rec.note)fields.push({name:'Poznámka',value:rec.note.slice(0,1000)});
    }else{var fd0=new FormData(f);
      if(kind==='shift')await setKey('shift:'+Date.now()+':'+u.id,{uid:u.id,name:nm,type:fd0.get('Akce')==='Příchod'?'in':'out',pos:fd0.get('Pozice'),note:fd0.get('Poznámka'),ts:Date.now()});
      if(kind==='off'){await setKey('leave:'+Date.now()+':'+u.id,{uid:u.id,name:nm,from:fd0.get('Od'),to:fd0.get('Do'),reason:fd0.get('Důvod'),status:'pending',ts:Date.now()});loadMyLeave()}
      fd0.forEach(function(v,n){if(String(v).trim())fields.push({name:n,value:String(v).slice(0,1000),inline:n!=='Poznámka'&&n!=='Důvod'})})}
    var wu=hookUrl(kind);if(!wu)throw new Error((kind==='sale'?'Tržba je uložena, ale webhook':'Webhook')+' není nastaven (vedení ho přidá v záložce Nastavení).');
    var r=await fetch(wu,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'The Palace',embeds:[{title:k.t,color:k.c,fields:fields,timestamp:new Date().toISOString()}]})});
    if(!r.ok)throw new Error('Discord odmítl zprávu ('+r.status+').');
    m.className='msg ok';m.textContent=kind==='sale'?'Uloženo a odesláno na Discord.':'Odesláno na Discord.';f.reset();
  }catch(er){m.className='msg err';m.textContent=er.message}
  b.disabled=false})});

/* team = registered accounts (palace_user:*) */

renderMenu();
(async function(){
  loadSite();await loadMenu();loadTeam();
  try{var s=JSON.parse(localStorage.getItem('palace_s')||'null');if(s&&s.expires_at*1000>Date.now()){S=s;enter()}}catch(e){}
})();
