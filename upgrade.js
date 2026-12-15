/* ===== upgrade.js: načíst PO app.js ===== */

/* 1) Pozice jako výběr ze seznamu */
var POS=['Zaměstnanec','Recepce','Bar','DJ','Ostraha','VIP obsluha','Úklid','Manažer','Vedení'];
renderTm=function(){
  $('tmRows').innerHTML=tm.map(function(p,x){
    var a=' data-x="'+x+'" ',cur=p.position||'Zaměstnanec',o=POS.slice();
    if(o.indexOf(cur)<0)o.push(cur);
    return '<div class="tmrow"><span class="acc">'+esc(p.name||'')+'</span>'+
      '<input'+a+'data-f="ic" value="'+esc(p.ic||'')+'" placeholder="IC jméno" aria-label="IC jméno">'+
      '<select'+a+'data-f="position" aria-label="Pozice"'+(isMgr?'':' disabled')+'>'+
      o.map(function(v){return '<option'+(v===cur?' selected':'')+'>'+esc(v)+'</option>'}).join('')+'</select></div>'
  }).join('')};

/* 2) Kalendář: intenzita dnů, tlačítko Dnes, legenda */
var _dc=drawCal;
drawCal=function(){_dc();
  document.querySelectorAll('#calGrid .cd').forEach(function(b){
    var e=b.querySelector('em');if(e){var n=+e.textContent;b.dataset.h=n>=5?3:n>=3?2:1}})};
function calToday(){var n=new Date();cal.y=n.getFullYear();cal.m=n.getMonth();cal.sel=ds(n);drawCal()}
(function(){
  var t=$('calTitle');
  if(t&&!$('calTodayBtn')){
    t.insertAdjacentHTML('afterend','<button type="button" id="calTodayBtn" class="btn ghost" style="font-size:.85rem" onclick="calToday()">Dnes</button>');
    var h=t.parentNode;
    h.insertAdjacentHTML('afterend','<div class="callegend"><span><i style="background:rgba(53,201,138,.3)"></i>Jsem zapsán</span><span><i style="background:rgba(217,165,33,.15)"></i>Někdo přijde</span><span><i style="background:rgba(217,165,33,.3)"></i>Hodně lidí</span></div>')}
})();

/* 3) Export tržeb do CSV (vedení) */
async function exportCsv(){
  var since=0;
  if($('per').value==='last'){var p=await getKey('palace_payout');since=(p&&p.ts)||0}
  var rows=(await list('sale:')).filter(function(r){return r&&r.ts>=since}).sort(function(a,b){return a.ts-b.ts});
  var q=function(v){v=String(v==null?'':v);if(/^[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  var csv='\uFEFFDatum;Zaměstnanec;Položka;Množství;Částka;Zákazník;Poznámka\n'+
    rows.map(function(r){return [new Date(r.ts).toLocaleString('cs-CZ'),r.name,r.item,r.qty,r.amount,r.customer,r.note].map(q).join(';')}).join('\n');
  var a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.download='trzby-'+ds(new Date())+'.csv';document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href)},1000)}
(function(){
  var b=document.querySelector('#p-earn .mgr .inl');
  if(b&&!$('expBtn'))b.insertAdjacentHTML('beforeend','<button type="button" id="expBtn" class="btn ghost exp" onclick="exportCsv()">Export CSV</button>')})();

/* 4) Živé hodiny v hlavičce portálu */
setInterval(function(){
  var t=$('today');if(!t||!S)return;
  t.textContent=new Date().toLocaleDateString('cs-CZ',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · '+
    new Date().toLocaleTimeString('cs-CZ',{hour:'2-digit',minute:'2-digit'})},20000);

/* 5) Veřejný web: scroll progress, odhalování, aktivní menu, nahoru, jiskry */
(function(){
  var pr=document.createElement('div');pr.id='prog';document.body.appendChild(pr);
  var tt=document.createElement('button');tt.id='toTop';tt.type='button';tt.setAttribute('aria-label','Nahoru');tt.textContent='↑';
  tt.onclick=function(){scrollTo({top:0,behavior:'smooth'})};document.body.appendChild(tt);
  addEventListener('scroll',function(){
    var h=document.documentElement,m=h.scrollHeight-h.clientHeight;
    pr.style.width=(m>0?scrollY/m*100:0)+'%';tt.classList.toggle('on',scrollY>600)},{passive:true});

  var io=('IntersectionObserver' in window)?new IntersectionObserver(function(es){
    es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12}):null;
  window.reveal=function(){
    document.querySelectorAll('#site section>h2,#site .lead,#site .stat,#site .card2,#site .pi,#site .cat,#site .rez').forEach(function(el,i){
      if(el.dataset.rv)return;el.dataset.rv=1;
      if(!io){return}
      el.classList.add('rv');el.style.transitionDelay=(i%4)*70+'ms';io.observe(el)})};
  ['renderSite','renderMenu'].forEach(function(n){var f=window[n];window[n]=function(){f.apply(this,arguments);reveal()}});
  var lt=window.loadTeam;window.loadTeam=async function(){await lt.apply(this,arguments);reveal()};
  reveal();

  var links=[].slice.call(document.querySelectorAll('.pub nav a[href^="#"]:not(.btn)'));
  if('IntersectionObserver' in window){
    var so=new IntersectionObserver(function(es){es.forEach(function(e){
      if(e.isIntersecting)links.forEach(function(a){a.classList.toggle('act',a.getAttribute('href')==='#'+e.target.id)})})},{rootMargin:'-40% 0px -55% 0px'});
    document.querySelectorAll('#site section[id]').forEach(function(s){so.observe(s)})}

  var hero=$('hero');
  if(hero){for(var i=0;i<14;i++){var s=document.createElement('span');s.className='spark';
    s.style.left=(Math.random()*90+5)+'%';s.style.top=(Math.random()*80+10)+'%';
    s.style.animationDelay=(Math.random()*4)+'s';s.style.animationDuration=(3+Math.random()*3)+'s';
    s.setAttribute('aria-hidden','true');hero.appendChild(s)}}
})();
