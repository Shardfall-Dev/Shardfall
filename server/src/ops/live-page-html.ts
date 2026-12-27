/* The live page as it is sent (ops/live-page.ts): one small page without any data, which asks for the password and then for the
   numbers every 15 seconds while it is on the screen. Everything a player could have written is put in as text, never as HTML. */
import crypto = require('node:crypto');

const css = `
:root{color-scheme:light dark;--bg:#f4f1ea;--card:#fffdf8;--ink:#26221b;--soft:#6b6252;--line:#ddd5c4;--gold:#8a5a12;--on:#2f7d3b;--idle:#a86a00;--bad:#a3271c}
@media(prefers-color-scheme:dark){:root{--bg:#15130f;--card:#211d17;--ink:#eee6d6;--soft:#a99e88;--line:#3a342a;--gold:#e0b25c;--on:#6cc479;--idle:#e2a84a;--bad:#ff8d80}}
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;padding:max(16px,env(safe-area-inset-top)) 16px 40px}
main,header{max-width:760px;margin:0 auto}h1{font-size:20px;margin:0}h2{font-size:16px;margin:28px 0 8px}
header{display:flex;justify-content:space-between;align-items:baseline;gap:12px}#when{color:var(--soft);font-size:13px;text-align:right}#when.bad{color:var(--bad)}
#now{font-size:15px;margin:12px 0 10px}#now b{font-size:30px;line-height:1;margin-right:2px}
.p{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:0 0 10px}
.p.ours{opacity:.72;border-style:dashed}.top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.name{font-weight:650;font-size:17px;overflow-wrap:anywhere}
.tag{font-size:12px;border:1px solid var(--line);border-radius:99px;padding:1px 8px;color:var(--soft)}
.st{margin-left:auto;font-size:13px;font-weight:600;color:var(--on)}.st.idle{color:var(--idle)}.st.off{color:var(--soft)}
dl{display:grid;grid-template-columns:84px 1fr;gap:3px 10px;margin:8px 0 0;font-size:14.5px}dt{color:var(--soft)}dd{margin:0;overflow-wrap:anywhere}
.none{color:var(--soft);margin:0 0 10px}
.wrap{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:12px}table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}
th,td{padding:7px 8px;text-align:right;white-space:nowrap}th{color:var(--soft);font-weight:500;font-size:12.5px}th:first-child,td:first-child{text-align:left}tr+tr td{border-top:1px solid var(--line)}
form{max-width:320px;margin:18vh auto 0;display:grid;gap:12px}label{font-weight:600}
input,button{font:inherit;padding:12px 14px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);width:100%}
button{background:var(--gold);color:var(--bg);border:0;font-weight:650}input:focus-visible,button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}#err{color:var(--bad);margin:0;min-height:1.45em}`;

/* plain old script, for whatever browser the owner opens it in */
const js = `(function(){
var $=function(i){return document.getElementById(i)},timer=0,last=0,busy=false,all=false;
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function mins(m){return m<1?'under a minute':m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':'')}
function ago(iso,now){var m=Math.max(0,Math.floor((now-Date.parse(iso))/6e4));return m<1?'just now':m<1440?mins(m)+' ago':Math.floor(m/1440)+(m<2880?' day ago':' days ago')}
function at(iso,now){var d=new Date(iso),t=d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});return d.toDateString()===new Date(now).toDateString()?t:d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})+', '+t}
function row(dl,k,v){if(v){dl.appendChild(el('dt','',k));dl.appendChild(el('dd','',v))}}
function played(p){return (p.more&&p.minutes>0?'at least ':'')+mins(p.minutes)}
function quests(q){return (q.done?q.done+' done':'none done')+(q.now.length?', now '+q.now.slice(0,3).join(', ')+(q.now.length>3?' and '+(q.now.length-3)+' more':''):'')}
function whence(p){return [p.from||'site not known',p.country,p.device].filter(Boolean).join(' · ')}
function card(name,tags,cls){var c=el('div','p'+(cls||'')),t=el('div','top');t.appendChild(el('span','name',name));tags.forEach(function(x){t.appendChild(el('span','tag',x))});c.appendChild(t);return c}
function draw(d){
 var now=Date.parse(d.at),box=$('online'),n=d.online.filter(function(p){return !p.ours}).length;box.textContent='';$('now').textContent='';
 $('now').appendChild(el('b','',n));$('now').appendChild(document.createTextNode(n===1?' player in the world now':' players in the world now'));
 if(!d.online.length)box.appendChild(el('p','none','Nobody is in the world.'));
 d.online.slice().sort(function(a,b){return a.ours-b.ours}).forEach(function(p){
  var quiet=p.acted?Math.floor((now-Date.parse(p.acted))/6e4):0,idle=quiet>=3,c=card(p.name,(p.ours?['yours or a test']:[]).concat([p.guest?'guest':'signed up']),p.ours?' ours':'');
  c.firstChild.appendChild(el('span','st'+(!p.connected?' off':idle?' idle':''),!p.connected?'left, still standing there':idle?'idle '+mins(quiet):'playing'));
  var dl=el('dl');row(dl,'Where',p.place+(p.ghost?' (dead, a ghost)':''));row(dl,'Online',ago(p.since,now)==='just now'?'just came in':'since '+at(p.since,now));
  row(dl,'Played',played(p)+' in all'+(p.joined?', joined '+at(p.joined,now):''));row(dl,'Quests',quests(p.quests));row(dl,'From',whence(p));c.appendChild(dl);box.appendChild(c)});
 box=$('people');box.textContent='';if(!d.people.length)box.appendChild(el('p','none','No new players yet.'));
 (all?d.people:d.people.slice(0,8)).forEach(function(p){var c=card(p.names.join(', '),[p.guest?'guest':'signed up']),dl=el('dl');row(dl,'Joined',at(p.joined,now));row(dl,'Played',played(p)+' in all, last '+ago(p.played,now));row(dl,'Quests',quests(p.quests));row(dl,'Last seen',p.place);row(dl,'From',whence(p));c.appendChild(dl);box.appendChild(c)});
 if(!all&&d.people.length>8){var m=el('button','more','Show all '+d.people.length);m.onclick=function(){all=true;draw(d)};box.appendChild(m)}
 var t=$('days');t.textContent='';var h=el('tr');['Day','Opened','Play','Entered','5 min','30 min'].forEach(function(x){h.appendChild(el('th','',x))});t.appendChild(h);
 d.days.forEach(function(x){var s=x.steps,r=el('tr');r.appendChild(el('td','',new Date(x.day+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})));
  ['open','play','world','min5','min30'].forEach(function(k){r.appendChild(el('td','',s[k]||0))});t.appendChild(r)});
 sums('sites',d,'from');sums('lands',d,'land');sums('devices',d,'on')}
function sums(id,d,kind){var sum={},t=$(id);t.textContent='';d.days.forEach(function(x){var f=x.from[kind];Object.keys(f).forEach(function(k){var a=sum[k]=sum[k]||{open:0,play:0,world:0,min5:0};Object.keys(a).forEach(function(s){a[s]+=f[k][s]||0})})});
 var keys=Object.keys(sum).sort(function(a,b){return sum[b].open-sum[a].open||sum[b].world-sum[a].world}),h=el('tr');[{from:'Site',land:'Country',on:'Device'}[kind],'Opened','Play','Entered','5 min'].forEach(function(x){h.appendChild(el('th','',x))});t.appendChild(h);
 if(!keys.length){var r=el('tr'),c=el('td','','Nothing counted yet');c.colSpan=5;r.appendChild(c);t.appendChild(r)}
 keys.slice(0,20).forEach(function(k){var r=el('tr');r.appendChild(el('td','',d.names[k]||k));['open','play','world','min5'].forEach(function(s){r.appendChild(el('td','',sum[k][s]))});t.appendChild(r)})}
function show(inside){$('login').hidden=inside;$('page').hidden=!inside}
function note(){if(!last)return;var s=Math.round((Date.now()-last)/1000);$('when').textContent=s<40?'live, updated '+at(last,last):'no answer since '+at(last,last);$('when').className=s<40?'':'bad'}
function load(){if(busy)return;busy=true;clearTimeout(timer);
 fetch('/api/players/live',{credentials:'same-origin',cache:'no-store'}).then(function(r){
  if(r.status===401){show(false);last=0;return}if(!r.ok)throw 0;
  return r.json().then(function(d){last=Date.now();show(true);draw(d);note()})}).catch(function(){if(!last){show(true);$('when').textContent='The server does not answer. Trying again.';$('when').className='bad'}note()})
 .then(function(){busy=false;if(!document.hidden&&$('login').hidden)timer=setTimeout(load,15000)})}
$('login').addEventListener('submit',function(e){e.preventDefault();$('err').textContent='';
 fetch('/api/players/login',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-shardfall':'1'},body:JSON.stringify({password:$('pw').value})}).then(function(r){
  if(r.status===204){$('pw').value='';load();return}
  return r.json().then(function(j){$('err').textContent=r.status===429?'Too many tries. Wait a while, then try again.':r.status===401?'That is not the password.':(j.error&&j.error.message)||'That did not work.'})}).catch(function(){$('err').textContent='The server does not answer. Try again.'})});
document.addEventListener('visibilitychange',function(){if(document.hidden)clearTimeout(timer);else if(last||!$('page').hidden)load()});
setInterval(note,5000);load()})();`;

export const livePageHtml = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow,noarchive"><title>Who is playing</title><style>${css}</style></head>
<body><form id="login" hidden><label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" autocapitalize="none" required maxlength="100"><button>Open</button><p id="err" role="alert"></p></form>
<div id="page" hidden><header><h1>Who is playing</h1><span id="when" role="status"></span></header>
<main><p id="now"></p><div id="online"></div><h2>New players, last 30 days</h2><div id="people"></div>
<h2>Each day</h2><div class="wrap"><table id="days"></table></div><h2>Where visitors come from, 14 days</h2><div class="wrap"><table id="sites"></table></div>
<h2>Countries, 14 days</h2><div class="wrap"><table id="lands"></table></div><h2>Phone or computer, 14 days</h2><div class="wrap"><table id="devices"></table></div></main></div>
<script>${js}</script></body></html>
`;
const hash = (s: string) => `'sha256-${crypto.createHash('sha256').update(s).digest('base64')}'`;
/* nothing from elsewhere, and no script but this one */
export const livePagePolicy = `default-src 'none'; script-src ${hash(js)}; style-src ${hash(css)}; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`;
