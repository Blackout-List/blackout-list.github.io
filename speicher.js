// Speichert Änderungen, Häkchen und Bilder nur auf diesem Gerät (IndexedDB)
{
const docs={liste:{},infos:{}},urls={},subs={};
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const base=(()=>{const r=indexedDB.open('notfallvorrat',1);r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('bilder')};return req(r)})();
const tx=async(store,fn)=>{const t=(await base).transaction(store,'readwrite');fn(t.objectStore(store));return new Promise((ok,no)=>{t.oncomplete=()=>ok();t.onerror=t.onabort=()=>no(t.error)})};
const geladen=(async()=>{
  const d=await base,rd=async n=>{const s=d.transaction(n).objectStore(n);return Promise.all([req(s.getAllKeys()),req(s.getAll())])};
  const [k,v]=await rd('docs');k.forEach((x,i)=>{const[a,b]=x.split('/');if(docs[a])docs[a][b]=v[i]});
  const [bk,bv]=await rd('bilder');bk.forEach((x,i)=>{urls[x]=URL.createObjectURL(new Blob([bv[i]],{type:'image/jpeg'}))});
})();
window.NV_BLOB=id=>urls[id]||'';
const snap=v=>({metadata:{fromCache:false},docs:Object.keys(docs[v]).map(id=>({id,data:()=>docs[v][id]}))});
const put=async(k,d)=>{const[a,b]=k.split('/');await tx('docs',s=>s.put(d,k));docs[a][b]=d;(subs[a]||[]).forEach(f=>f(snap(a)));navigator.storage?.persist?.().catch(()=>{})};
const db={doc:k=>({set:d=>put(k,d),update:d=>{const[a,b]=k.split('/');return put(k,{...docs[a][b],...d})}}),
  collection:v=>({onSnapshot(f,err){(subs[v]=subs[v]||[]).push(f);geladen.then(()=>f(snap(v)),e=>err&&err(e))}})};
const assets={async upload(b){const id=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join(''),buf=await b.arrayBuffer();
    await tx('bilder',s=>s.put(buf,id));urls[id]=URL.createObjectURL(b);return{id}},
  async delete(id){await tx('bilder',s=>s.delete(id));if(urls[id]){URL.revokeObjectURL(urls[id]);delete urls[id]}}};
window.NV_SPEICHER={
  async bilder(um){const d=await base,s=d.transaction('bilder').objectStore('bilder'),[k,v]=await Promise.all([req(s.getAllKeys()),req(s.getAll())]),o={};
    const an=new Set(Object.values(docs.liste).flatMap(x=>[x.bild,x.klein]));for(let i=0;i<k.length;i++)if(an.has(k[i]))o[k[i]]=await um(new Blob([v[i]]));return o},
  // alles in einem Schritt: entweder ist die ganze Datei geladen oder nichts
  async schreiben(neu,weg,bilder){const t=(await base).transaction(['docs','bilder'],'readwrite'),a=t.objectStore('docs'),b=t.objectStore('bilder');
    for(const k of weg)a.delete(k);for(const c in neu)for(const i in neu[c])a.put(neu[c][i],c+'/'+i);for(const i in bilder)b.put(bilder[i],i);
    await new Promise((ok,no)=>{t.oncomplete=()=>ok();t.onerror=t.onabort=()=>no(t.error)});
    for(const k of weg){const[c,i]=k.split('/');delete docs[c][i]}for(const c in neu)Object.assign(docs[c],neu[c]);
    for(const i in bilder){if(urls[i])URL.revokeObjectURL(urls[i]);urls[i]=URL.createObjectURL(new Blob([bilder[i]],{type:'image/jpeg'}))}
    for(const c in neu)(subs[c]||[]).forEach(f=>f(snap(c)));navigator.storage?.persist?.().catch(()=>{})}};
window.claude={use:async n=>n==='db'?db:n==='assets'?assets:null};
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
}
