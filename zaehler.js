// Besucherzähler ohne Cookies (GoatCounter). Überträgt nur, dass die App geöffnet wurde und über welche Website oder welchen Link.
// Nie etwas aus der Liste. Abschaltbar unter „Datenschutz und Impressum“; ohne Internet passiert nichts.
{
const ZIEL="https://blackout-list.goatcounter.com/count",SEITE='blackout-list.github.io';
let aus=false;try{aus=localStorage.getItem('nv-nichtzaehlen')==='1'}catch(e){}
// Eigene Links wie https://blackout-list.github.io/?ref=facebook zeigen, welcher Beitrag Besucher bringt
const q=new URLSearchParams(location.search),ref=(q.get('ref')||'').toLowerCase();let her=/^[a-z0-9-]{1,30}$/.test(ref)?ref:'';
if(q.has('ref'))history.replaceState(null,'',location.pathname+location.hash);
if(!her)try{const h=new URL(document.referrer).hostname;if(h!==SEITE)her=h}catch(e){}
const los=()=>{
  if(document.visibilityState!=='visible')return;
  document.removeEventListener('visibilitychange',los);
  const p=new URLSearchParams({p:'/',t:'Blackout-List',rnd:Math.random().toString(36).slice(2,8)});if(her)p.set('r',her);
  fetch(ZIEL+'?'+p,{mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true}).catch(()=>{});
};
if(ZIEL&&!aus&&location.hostname===SEITE){document.addEventListener('visibilitychange',los);los()}
}
