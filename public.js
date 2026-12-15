/* ===== public.js: načíst PO app.js a upgrade.js ===== */
(function(){
var D=['Po','Út','St','Čt','Pá','So','Ne'],DN=['pondělí','úterý','středu','čtvrtek','pátek','sobotu','neděli'];

/* stav "otevřeno / zavřeno" podle karty Otevřeno (např. "Pá–So od 22:00") */
function parseOpen(){
  var i=(site&&site.info||[]).filter(function(x){return /otev/i.test(x.l)})[0];if(!i)return null;
  var m=String(i.v).match(/(Po|Út|St|Čt|Pá|So|Ne)\s*[–-]\s*(Po|Út|St|Čt|Pá|So|Ne)[^\d]*(\d{1,2})(?::(\d{2}))?/);
  if(!m)return null;var a=D.indexOf(m[1]),b=D.indexOf(m[2]),days=[];
  for(var k=a;;k=(k+1)%7){days.push(k);if(k===b)break}
  return{days:days,h:+m[3],mi:+(m[4]||0)}}
function openStatus(){
  var el=$('hstat'),o=parseOpen();if(!el)return;if(!o){el.hidden=true;return}el.hidden=false;
  var n=new Date(),END=6,best=null,open=false;
  for(var d=-1;d<8;d++){var wd=(n.getDay()+6+d+7)%7;if(o.days.indexOf(wd)<0)continue;
    var s=new Date(n.getFullYear(),n.getMonth(),n.getDate()+d,o.h,o.mi),e=new Date(s.getFullYear(),s.getMonth(),s.getDate()+1,END);
    if(n>=s&&n<e){open=true;break}if(s>n&&!best)best=s}
  el.className='hstat '+(open?'open':'closed');
  if(open){el.innerHTML='<i></i>Právě otevřeno';return}
  if(!best){el.innerHTML='<i></i>Momentálně zavřeno';return}
  var mins=Math.round((best-n)/6e4);
  el.innerHTML='<i></i>'+(mins<60?'Otevíráme za '+mins+' min':mins<1440?'Otevíráme za '+Math.floor(mins/60)+' h '+(mins%60)+' min':'Otevíráme v '+DN[(best.getDay()+6)%7]+' '+String(best.getHours()).padStart(2,'0')+':'+String(best.getMinutes()).padStart(2,'0'))}

/* vložení nových prvků */
var h=$('hero');
h.querySelector('.eyebrow').insertAdjacentHTML('afterend','<p id="hstat" class="hstat" hidden></p>');
h.insertAdjacentHTML('afterend','<div class="marq" aria-hidden="true"><div>'+new Array(9).join('<span>Hudba</span><span>✦</span><span>VIP</span><span>✦</span><span>Bar</span><span>✦</span>')+'</div></div>');
document.querySelector('.pub nav a[href="#kontakt"]').insertAdjacentHTML('beforebegin','<a href="#faq">Dotazy</a>');
$('kontakt').insertAdjacentHTML('beforebegin','<section id="faq"><h2>Časté dotazy</h2><p class="lead">Než k nám dorazíš.</p><div class="faq">'+
 [['Jak si rezervuji VIP lóži?','Vyplň formulář níže, nebo se zastav na recepci u vchodu či zavolej na telefon ve hře. Ozveme se ti v IC.'],
  ['Platí dress code?','Ano, dbáme na elegantní oblečení. Ostraha může odmítnout vstup nevhodně oblečeným hostům.'],
  ['Kolik stojí vstup?','Aktuální vstupné najdeš v kartách nahoře a konkrétní ceny v ceníku.'],
  ['Pořádáte soukromé akce?','Ano. Vyber „Soukromá akce“ v rezervačním formuláři a napiš do poznámky, co plánuješ.'],
  ['Hledáte nové zaměstnance?','Ano, ozvi se na recepci nebo nám napiš přes rezervační formulář.']
 ].map(function(q){return '<details><summary>'+q[0]+'</summary><p>'+q[1]+'</p></details>'}).join('')+'</div></section>');
document.body.insertAdjacentHTML('beforeend','<div id="mbar"><a class="btn ghost" href="#listek">Ceník</a><a class="btn" href="#kontakt">Rezervace</a></div>');
var rd=$('rD'),nx=function(k){var d=new Date();d.setDate(d.getDate()+((k-d.getDay()+7)%7));return d};
rd.insertAdjacentHTML('afterend','<div class="qk"><button type="button" class="fc">Dnes 22:00</button><button type="button" class="fc">Pátek 22:00</button><button type="button" class="fc">Sobota 22:00</button></div>');
rd.parentNode.addEventListener('click',function(e){if(e.target.classList.contains('fc'))rd.value=e.target.textContent});

/* filtr ceníku */
function menuTools(){var b=$('menuBox'),cs=[].slice.call(b.querySelectorAll('.cat'));if(!cs.length)return;
  b.insertAdjacentHTML('afterbegin','<div id="mtools"><div class="chips"><button type="button" class="fc on" data-c="">Vše</button>'+cs.map(function(c){return '<button type="button" class="fc" data-c="'+esc(c.textContent)+'">'+esc(c.textContent)+'</button>'}).join('')+'</div><input id="mq" type="search" placeholder="Hledat v ceníku…" aria-label="Hledat v ceníku"></div>')}
function applyMenu(){var b=$('menuBox'),on=b.querySelector('.fc.on'),c=on?on.dataset.c:'',q=($('mq')||{value:''}).value.toLowerCase().trim();
  b.querySelectorAll('.cat').forEach(function(t){var g=t.nextElementSibling,vis=0;
    g.querySelectorAll('.pi').forEach(function(p){var ok=p.textContent.toLowerCase().indexOf(q)>=0;p.classList.toggle('off',!ok);if(ok)vis++});
    var show=(!c||t.textContent===c)&&vis>0;t.classList.toggle('off',!show);g.classList.toggle('off',!show)})}
$('menuBox').addEventListener('click',function(e){var f=e.target.closest('.fc');if(!f)return;
  $('menuBox').querySelectorAll('.fc').forEach(function(x){x.classList.toggle('on',x===f)});applyMenu()});
$('menuBox').addEventListener('input',function(e){if(e.target.id==='mq')applyMenu()});
var _rm=renderMenu;renderMenu=function(){_rm();menuTools()};
var _rs=renderSite;renderSite=function(){_rs();openStatus()};
renderMenu();openStatus();setInterval(openStatus,6e4);

/* světelný kurzor */
document.addEventListener('pointermove',function(e){var c=e.target.closest&&e.target.closest('#site .stat,#site .card2,#site .pi');
  if(c){var r=c.getBoundingClientRect();c.style.setProperty('--mx',e.clientX-r.left+'px');c.style.setProperty('--my',e.clientY-r.top+'px')}},{passive:true});
if(window.reveal)reveal();
})();
