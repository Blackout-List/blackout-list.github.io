// Erstellt PDF und Excel-Datei aus der Liste, ganz auf dem Gerät und ohne Internet. Keine fremden Bibliotheken.
{
const utf8=s=>new TextEncoder().encode(s);
const packen=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());

// ---------- PDF ----------
// Liest aus der TrueType-Schrift, was das PDF braucht: Zeichen -> Glyphe, Breiten, Maße
function schrift(buf){
  const d=new DataView(buf),t={};
  for(let i=0;i<d.getUint16(4);i++){const o=12+16*i;t[String.fromCharCode(...new Uint8Array(buf,o,4))]=d.getUint32(o+8)}
  const em=d.getUint16(t.head+18),k=1000/em,anz=d.getUint16(t.hhea+34),map=new Map();
  let c=0;for(let i=0;i<d.getUint16(t.cmap+2);i++){const o=t.cmap+d.getUint32(t.cmap+8+8*i);if(d.getUint16(o)===4)c=o}
  const sx=d.getUint16(c+6),ende=c+14,an=ende+sx+2,dl=an+sx,ro=dl+sx;
  for(let i=0;i<sx;i+=2)for(let z=d.getUint16(an+i);z<=d.getUint16(ende+i)&&z<0xffff;z++){
    const r=d.getUint16(ro+i);let g=r?d.getUint16(ro+i+r+2*(z-d.getUint16(an+i))):z;
    if(g||!r)g=(g+d.getInt16(dl+i))&0xffff;if(g)map.set(z,g)}
  return{buf,map,weg:new Map(),b:g=>d.getUint16(t.hmtx+4*Math.min(g,anz-1))*k,
    box:[36,38,40,42].map(o=>Math.round(d.getInt16(t.head+o)*k)),auf:Math.round(d.getInt16(t.hhea+4)*k),ab:Math.round(d.getInt16(t.hhea+6)*k)};
}
let geladen;
const schriften=()=>geladen||(geladen=Promise.all(['pdf-400.ttf','pdf-600.ttf'].map(async f=>{const r=await fetch(f);if(!r.ok)throw new Error(f);return r.arrayBuffer()})).catch(e=>{geladen=null;throw e}));
// Emojis und unsichtbare Steuerzeichen weglassen, sie fehlen in der Schrift
const sauber=s=>String(s??'').normalize('NFC').replace(/\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200b-\u200f\u20e3\u2060\ufe0e\ufe0f\ufeff]/gu,m=>/[©®™]/.test(m)?m:'').replace(/\u202f/g,'\u00a0');

async function pdf(m){
  const[R,B]=(await schriften()).map(schrift),W=595.28,H=841.89,L=40,RE=W-40,UNTEN=H-46;
  const z=x=>String(Math.round(x*100)/100),gl=(f,s)=>[...s].map(c=>{const g=f.map.get(c.codePointAt(0))||f.map.get(63);f.weg.set(g,f.map.has(c.codePointAt(0))?c:'?');return g});
  const breite=(f,g,s)=>gl(f,s).reduce((a,x)=>a+f.b(x),0)*g/1000;
  const umbruch=(f,g,s,w)=>{const out=[];
    for(const abs of sauber(s).split('\n')){let zl='';
      for(let wort of abs.split(/[ \t\r]+/).filter(Boolean)){
        const neu=zl?zl+' '+wort:wort;if(breite(f,g,neu)<=w){zl=neu;continue}
        if(zl)out.push(zl);
        while(breite(f,g,wort)>w){const c=[...wort];let n=c.length-1;while(n>1&&breite(f,g,c.slice(0,n).join(''))>w)n--;out.push(c.slice(0,n).join(''));wort=c.slice(n).join('')}
        zl=wort}
      if(zl)out.push(zl)}
    return out};
  const seiten=[];let s,y;
  const neu=()=>{s=[];seiten.push(s);y=40};
  const farbe=h=>[1,3,5].map(i=>z(parseInt(h.slice(i,i+2),16)/255)).join(' ');
  const text=(f,g,x,yy,t,c='#1d1613')=>s.push(`BT ${farbe(c)} rg /${f===R?'R':'B'} ${g} Tf ${z(x)} ${z(H-yy)} Td <${gl(f,t).map(n=>n.toString(16).padStart(4,'0')).join('')}> Tj ET`);
  const rechts=(f,g,x,yy,t,c)=>text(f,g,x-breite(f,g,t),yy,t,c);
  const flaeche=(x,yy,w,h,c)=>s.push(`${farbe(c)} rg ${z(x)} ${z(H-yy-h)} ${z(w)} ${z(h)} re f`);
  const linie=(yy,c='#d9cfc9')=>s.push(`${farbe(c)} RG 0.5 w ${z(L)} ${z(H-yy)} m ${z(RE)} ${z(H-yy)} l S`);
  const GRAU='#5c504a';
  neu();
  text(B,22,L,y+18,sauber(m.titel));rechts(R,10,RE,y+18,sauber(m.stand),GRAU);y+=34;
  for(const t of m.summe)for(const t2 of umbruch(R,11,t,RE-L)){text(R,11,L,y+10,t2);y+=15}
  y+=6;
  const balken=(t,voll)=>{
    const zus=voll?t.zeilen.flatMap(x=>umbruch(R,9.5,x,RE-L-20)):[],h=24+(zus.length?zus.length*13+4:0);
    flaeche(L,y,RE-L,h,t.farbe);text(B,14,L+10,y+17,sauber(t.name),'#ffffff');
    zus.forEach((x,i)=>text(R,9.5,L+10,y+32+13*i,x,'#ffffff'));y+=h};
  const TX=L+20,TB=RE-TX-122;
  for(const t of m.teile){
    let erst=true;
    const kopf=(k,h)=>{   // Zeitraum und Kategorie nie allein unten auf der Seite
      if(y+(erst?24+4+13*t.zeilen.length+10:0)+26+h>UNTEN&&y>60){neu();balken(t,erst);erst=false}
      else if(erst){y+=10;balken(t,true);erst=false}
      text(B,11.5,L,y+18,sauber(k),GRAU);y+=25};
    for(const k of t.kats){
      const rows=k.rows.map(r=>{const n=umbruch(B,10.5,r.n,TB),u=[r.meta,r.h].flatMap(x=>x?umbruch(R,9,x,RE-TX):[]),w=r.warn?umbruch(B,9,r.warn,RE-TX):[];return{r,n,u,w,h:9+n.length*13+(u.length+w.length)*11.5}});
      kopf(k.name,Math.min(rows[0].h,300));
      for(const{r,n,u,w,h}of rows){
        if(y+Math.min(h,300)>UNTEN){neu();balken(t,false);kopf(k.name,0)}
        linie(y);
        s.push(`${farbe('#5c504a')} RG 0.9 w ${z(L+.5)} ${z(H-y-15)} 10 10 re S`);
        if(r.ok)s.push(`${farbe('#1746b5')} RG 1.8 w 1 J 1 j ${z(L+2.5)} ${z(H-y-10.5)} m ${z(L+5)} ${z(H-y-13)} l ${z(L+10)} ${z(H-y-6)} l S 0 J 0 j`);
        rechts(R,10,RE-58,y+14,sauber(r.menge));rechts(R,10,RE,y+14,sauber(r.preis));
        y+=4;const zeile=(f,g,a,x,c)=>{if(y+a>UNTEN+8){neu();y+=4}text(f,g,TX,y+a-3,x,c);y+=a};
        n.forEach(x=>zeile(B,10.5,13,x));w.forEach(x=>zeile(B,9,11.5,x,'#b3200a'));u.forEach(x=>zeile(R,9,11.5,x,GRAU));y+=5;
      }
    }
    y+=8;
  }
  if(!m.teile.length)text(R,11,L,y+20,sauber(m.leer));
  seiten.forEach((p,i)=>{s=p;text(R,8.5,L,H-24,sauber(m.fuss),GRAU);rechts(R,8.5,RE,H-24,sauber(m.seite(i+1,seiten.length)),GRAU)});
  // Datei zusammensetzen
  const teile=[],pos=[];let len=0;const weg=x=>{const b=typeof x==='string'?utf8(x):x;teile.push(b);len+=b.length};
  const obj=(n,t)=>{pos[n]=len;weg(`${n} 0 obj\n${t}\nendobj\n`)};
  const strom=async(n,b,extra='')=>{let f='';try{b=await packen(b);f='/Filter/FlateDecode'}catch(e){}pos[n]=len;weg(`${n} 0 obj\n<<${extra}${f}/Length ${b.length}>>\nstream\n`);weg(b);weg('\nendstream\nendobj\n')};
  const hex=t=>'<FEFF'+[...Array(t.length).keys()].map(i=>t.charCodeAt(i).toString(16).padStart(4,'0')).join('')+'>';
  const S0=14,N=S0+2*seiten.length;
  weg('%PDF-1.5\n');weg(new Uint8Array([37,226,227,207,211,10]));
  obj(1,`<</Type/Catalog/Pages 2 0 R/Lang(${m.sprache})/ViewerPreferences<</DisplayDocTitle true>>>>`);
  obj(2,`<</Type/Pages/Count ${seiten.length}/Kids[${seiten.map((_,i)=>S0+2*i+' 0 R').join(' ')}]>>`);
  obj(3,`<</Title${hex(sauber(m.titel+' '+m.stand))}/Producer(Blackout-List)>>`);
  for(const[f,o,name]of[[R,4,'AAAAAA+FiraSansCondensed-Regular'],[B,9,'AAAAAB+FiraSansCondensed-SemiBold']]){
    const g=[...f.weg].sort((a,b)=>a[0]-b[0]),cm=[];
    obj(o,`<</Type/Font/Subtype/Type0/BaseFont/${name}/Encoding/Identity-H/DescendantFonts[${o+1} 0 R]/ToUnicode ${o+4} 0 R>>`);
    obj(o+1,`<</Type/Font/Subtype/CIDFontType2/BaseFont/${name}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/CIDToGIDMap/Identity/FontDescriptor ${o+2} 0 R/DW 500/W[${g.map(([n])=>`${n}[${Math.round(f.b(n))}]`).join('')}]>>`);
    obj(o+2,`<</Type/FontDescriptor/FontName/${name}/Flags 4/FontBBox[${f.box.join(' ')}]/ItalicAngle 0/Ascent ${f.auf}/Descent ${f.ab}/CapHeight 689/StemV ${f===R?80:120}/FontFile2 ${o+3} 0 R>>`);
    await strom(o+3,new Uint8Array(f.buf),`/Length1 ${f.buf.byteLength}`);
    for(let i=0;i<g.length;i+=100){const q=g.slice(i,i+100);cm.push(`${q.length} beginbfchar\n${q.map(([n,c])=>`<${n.toString(16).padStart(4,'0')}> <${c.codePointAt(0).toString(16).padStart(4,'0')}>`).join('\n')}\nendbfchar`)}
    await strom(o+4,utf8(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n${cm.join('\n')}\nendcmap CMapName currentdict /CMap defineresource pop end end`));
  }
  for(let i=0;i<seiten.length;i++){
    obj(S0+2*i,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</R 4 0 R/B 9 0 R>>>>/Contents ${S0+2*i+1} 0 R>>`);
    await strom(S0+2*i+1,utf8(seiten[i].join('\n')));
  }
  const x=len;
  weg(`xref\n0 ${N}\n0000000000 65535 f \n${[...Array(N-1).keys()].map(i=>String(pos[i+1]).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<</Size ${N}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF\n`);
  return new Blob(teile,{type:'application/pdf'});
}

// ---------- Excel ----------
const CRC=(()=>{const t=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[i]=c}return t})();
const crc=b=>{let c=-1;for(const x of b)c=CRC[(c^x)&255]^(c>>>8);return(c^-1)>>>0};
function zip(dateien){
  const d=new Date(),zt=d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1,dt=(d.getFullYear()-1980)<<9|(d.getMonth()+1)<<5|d.getDate(),out=[],verz=[];let pos=0;
  const kopf=(n,f)=>{const b=new DataView(new ArrayBuffer(n));f.forEach(([o,w,v])=>w===2?b.setUint16(o,v,true):b.setUint32(o,v,true));return new Uint8Array(b.buffer)};
  for(const[name,inhalt]of Object.entries(dateien)){
    const n=utf8(name),b=utf8(inhalt),c=crc(b);
    out.push(kopf(30,[[0,4,0x04034b50],[4,2,20],[6,2,0x800],[10,2,zt],[12,2,dt],[14,4,c],[18,4,b.length],[22,4,b.length],[26,2,n.length]]),n,b);
    verz.push(kopf(46,[[0,4,0x02014b50],[4,2,20],[6,2,20],[8,2,0x800],[12,2,zt],[14,2,dt],[16,4,c],[20,4,b.length],[24,4,b.length],[28,2,n.length],[42,4,pos]]),n);
    pos+=30+n.length+b.length;
  }
  const vl=verz.reduce((a,x)=>a+x.length,0),n=Object.keys(dateien).length;
  return[...out,...verz,kopf(22,[[0,4,0x06054b50],[8,2,n],[10,2,n],[12,4,vl],[16,4,pos]])];
}
const xml=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g,'').slice(0,32000).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
// m.spalten: [Überschrift, Breite, Art]; Art: s Text, n Zahl, e Euro, d Datum (JJJJ-MM-TT), l Link ([Text, Adresse]); sum = Summe unten
function xlsx(m){
  const K='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',NS='http://schemas.openxmlformats.org/',sp=i=>String.fromCharCode(65+i),texte=new Map(),links=[];
  const st=(ref,t,f)=>{t=xml(t);if(!texte.has(t))texte.set(t,texte.size);return`<c r="${ref}" t="s" s="${f}"><v>${texte.get(t)}</v></c>`};
  const ART={s:2,n:3,e:4,d:5,l:6},ende=m.zeilen.length+1;
  const zelle=(v,i,r)=>{const a=m.spalten[i][2],ref=sp(i)+r;
    if(v===''||v==null||v===0)return`<c r="${ref}" s="${ART[a]}"/>`;
    if(a==='d'){const[j,mo,t]=v.split('-');return`<c r="${ref}" s="5"><v>${Date.UTC(j,mo-1,t)/864e5+25569}</v></c>`}
    if(a==='l'){let u='';try{u=new URL(v[1]).href}catch(e){}if(!u||u.length>2000)return`<c r="${ref}" s="6"/>`;links.push([ref,u]);return st(ref,v[0],6)}
    return a==='s'?st(ref,v,2):`<c r="${ref}" s="${ART[a]}"><v>${Number(v)}</v></c>`};
  let d=`<row r="1" ht="32" customHeight="1">${m.spalten.map((x,i)=>st(sp(i)+1,x[0],1)).join('')}</row>`;
  m.zeilen.forEach((z,j)=>d+=`<row r="${j+2}">${z.map((v,i)=>zelle(v,i,j+2)).join('')}</row>`);
  if(m.zeilen.length)d+=`<row r="${ende+1}">${m.spalten.map(([,,a,sum],i)=>{const ref=sp(i)+(ende+1);
    return i===1?st(ref,m.gesamt,7):sum?`<c r="${ref}" s="${a==='e'?8:9}"><f>SUBTOTAL(109,${sp(i)}2:${sp(i)}${ende})</f><v>${Math.round(m.zeilen.reduce((s,z)=>s+(Number(z[i])||0),0)*1e4)/1e4}</v></c>`:`<c r="${ref}" s="7"/>`}).join('')}</row>`;
  const l=sp(m.spalten.length-1),voll=m.zeilen.length>0,blatt=m.blatt.replace(/[\\/?*[\]:']/g,' ').slice(0,31);
  const sheet=`${K}<worksheet xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="C2" sqref="C2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${m.spalten.map((x,i)=>`<col min="${i+1}" max="${i+1}" width="${x[1]}" customWidth="1"/>`).join('')}</cols><sheetData>${d}</sheetData><autoFilter ref="A1:${l}${ende}"/>${voll?`<conditionalFormatting sqref="A2:${l}${ende}"><cfRule type="expression" dxfId="0" priority="1"><formula>$A2="${xml(m.ja)}"</formula></cfRule></conditionalFormatting><dataValidations count="1"><dataValidation type="list" allowBlank="1" sqref="A2:A${ende}"><formula1>"${xml(m.ja)},${xml(m.nein)}"</formula1></dataValidation></dataValidations>`:''}${links.length?`<hyperlinks>${links.map(([r],i)=>`<hyperlink ref="${r}" r:id="rId${i+1}"/>`).join('')}</hyperlinks>`:''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  const f=(x='')=>`<font>${x}<sz val="11"/>`,xf=(nf,fo,fi,bo,al)=>`<xf numFmtId="${nf}" fontId="${fo}" fillId="${fi}" borderId="${bo}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"${al||''}/></xf>`;
  const styles=`${K}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts><fonts count="4">${f()}<name val="Calibri"/></font>${f('<b/>')}<color rgb="FFFFFFFF"/><name val="Calibri"/></font>${f('<u/>')}<color rgb="FF1746B5"/><name val="Calibri"/></font>${f('<b/>')}<name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1B56A8"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"><color auto="1"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(0,1,2,0,' horizontal="left" indent="1" wrapText="1"')}${xf(0,0,0,0,' horizontal="left" indent="1" wrapText="1"')}${xf(0,0,0,0)}${xf(164,0,0,0)}${xf(14,0,0,0)}${xf(0,2,0,0)}${xf(0,3,0,1)}${xf(164,3,0,1)}${xf(0,3,0,1)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="1"><dxf><font><color rgb="FF6B6B6B"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFE4E4E4"/><bgColor rgb="FFE4E4E4"/></patternFill></fill></dxf></dxfs></styleSheet>`;
  const R=`${NS}officeDocument/2006/relationships/`,P=`${NS}package/2006/`,A='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  return new Blob(zip({
    '[Content_Types].xml':`${K}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${A}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${A}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${A}styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${A}sharedStrings+xml"/></Types>`,
    '_rels/.rels':`${K}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':`${K}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${R.slice(0,-1)}"><sheets><sheet name="${xml(blatt)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xml(blatt)}'!$A$1:$${l}$${ende}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'${xml(blatt)}'!$1:$1</definedName></definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels':`${K}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}styles" Target="styles.xml"/><Relationship Id="rId3" Type="${R}sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml':sheet,
    ...(links.length?{'xl/worksheets/_rels/sheet1.xml.rels':`${K}<Relationships xmlns="${P}relationships">${links.map(([,u],i)=>`<Relationship Id="rId${i+1}" Type="${R}hyperlink" Target="${xml(u)}" TargetMode="External"/>`).join('')}</Relationships>`}:{}),
    'xl/styles.xml':styles,
    'xl/sharedStrings.xml':`${K}<sst xmlns="${NS}spreadsheetml/2006/main" uniqueCount="${texte.size}">${[...texte.keys()].map(t=>`<si><t xml:space="preserve">${t}</t></si>`).join('')}</sst>`
  }),{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
window.NV_EXPORT={pdf,xlsx,schriften};
}
