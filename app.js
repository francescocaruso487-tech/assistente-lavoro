// Il mio assistente: versione autonoma (Gemini + voce di Chrome + dati nel telefono, sincronizzazione facoltativa con un Gist privato).
const $ = s => document.querySelector(s);
const BASE = ["Polo Campania","Polo Napoli","Polo Lazio Sud","Polo Roma Nord","Polo Roma Sud","UT Caserta Nord","UT Caserta Centro","Polo Calabria"];
const MODELLI = ["gemini-3.6-flash","gemini-3.8-flash","gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-flash-latest"];
const K = {dati:"ass_dati", key:"ass_gemini_key", model:"ass_model", voce:"ass_voce", tok:"ass_gh_token", gist:"ass_gist_id", sync:"ass_last_sync"};
const GIST_FILE = "assistente-dati.json";

let items=[], people=[], cantieri=[], note=[], articoli=[], obiettivi=[], poliExtra={lista:[],agg:0}, tab="Scadenze", speakOn=localStorage.getItem(K.voce)!=="0", history=[], busy=false, listening=false, loaded=false;
const conf = k => (localStorage.getItem(k)||"").trim();

// Icone a linea (stile lucide, 1.5): una sola famiglia per tutta l'app, al posto delle emoji.
const ICO={key:'<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',chart:'<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',camera:'<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/>',bot:'<rect x="4" y="8" width="16" height="12" rx="2"/><path d="M12 8V4H8M2 14h2M20 14h2M15 13v2M9 13v2"/>',cal:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',file:'<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8M10 9H8"/>',building:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',alert:'<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3"/><path d="M12 9v4M12 17h.01"/>',book:'<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',note:'<path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5z"/><path d="M15 3v6h6"/>',x:'<path d="M18 6 6 18M6 6l12 12"/>'};
Object.assign(ICO,{speaker:'<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>',speakeroff:'<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="m17 9.5 5 5M22 9.5l-5 5"/>',mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4"/>',contrast:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/>',sync:'<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 12a8 8 0 0 1-14 5.3L4 15M20 4v5h-5M4 20v-5h5"/>',download:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',send:'<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'});
function ico(n,cl){const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("viewBox","0 0 24 24");s.setAttribute("class","ico"+(cl?" "+cl:""));s.setAttribute("aria-hidden","true");s.innerHTML=ICO[n]||"";return s}
function el(t,a={},...c){const e=document.createElement(t);for(const[k,v]of Object.entries(a)){if(k.startsWith("on"))e[k]=v;else if(k==="class")e.className=v;else e.setAttribute(k,v)}e.append(...c.filter(x=>x!=null&&x!==false));return e}
const vivi = l => l.filter(x=>!x.eliminata);
const UT_DI={}; // Poli e UT sono gruppi distinti (contratti diversi): nessuna UT sta dentro un Polo
const poloDi=x=>UT_DI[x]||x; // per una UT restituisce il suo Polo
const utDi=p=>Object.keys(UT_DI).filter(u=>UT_DI[u]===p);
const poliTutti=()=>[...new Set([...BASE,...poliExtra.lista,...vivi(items).map(i=>i.polo),...vivi(people).flatMap(poliDi)].filter(Boolean))];
const poli=()=>{const l=poliTutti();const out=[];for(const p of l.filter(x=>!UT_DI[x])){out.push(p);for(const u of l.filter(u=>UT_DI[u]===p))out.push(u)}return out}; // le UT subito dopo il loro Polo
const soloPoli=()=>poli().filter(p=>!UT_DI[p]);
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const today=()=>iso(new Date());
// Preferenze uguali su tutti i dispositivi: viaggiano con la sincronizzazione (vince l'ultima cambiata)
const PREF=["ass_aspetto","ass_ntfy_ora","ass_ntfy_prima"];
function prefLocali(){const v={};for(const k of PREF){const x=localStorage.getItem(k);if(x!=null)v[k]=x}return{v,agg:Number(localStorage.getItem("ass_pref_agg")||0)}}
function setPref(k,val){localStorage.setItem(k,val);localStorage.setItem("ass_pref_agg",String(Date.now()));pianificaSync()}
function applicaPref(p){if(!p||!p.v)return;const l=prefLocali();
 if((p.agg||0)>l.agg||(l.agg===0&&JSON.stringify(p.v)!==JSON.stringify(l.v))||((p.agg||0)===l.agg&&JSON.stringify(p.v)>JSON.stringify(l.v))){for(const k of PREF)if(p.v[k]!=null)localStorage.setItem(k,p.v[k]);localStorage.setItem("ass_pref_agg",String(p.agg||0));applicaAspetto()}}
function applicaAspetto(){const a=localStorage.getItem("ass_aspetto")||"scuro",d=a==="scuro"||(a==="auto"&&matchMedia("(prefers-color-scheme: dark)").matches);
 document.documentElement.classList.toggle("scuro",d);document.documentElement.classList.toggle("chiaro",!d);
 document.querySelectorAll('meta[name="theme-color"]').forEach(m=>m.content=d?"#0a111d":"#f4f4f6")}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",applicaAspetto);
function aggiornaVoce(){const b=$("#voice");if(!b)return;b.replaceChildren(ico(speakOn?"speaker":"speakeroff"),"Voce");b.classList.toggle("spenta",!speakOn);b.title=speakOn?"Risposte a voce accese":"Risposte a voce spente"}
const fmt=s=>s?s.split("-").reverse().join("/"):"";
const when=t=>new Date(t).toLocaleString("it-IT",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
const norm=s=>String(s||"").toLowerCase().trim();
const status=m=>$("#status").textContent=m;
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
// ---------- Riconoscimento persone ----------
const COLLEGA="Collega Campania Gas";
const ALTRA="Altra impresa Italgas"; // altre imprese che lavorano per Italgas (es. ritirano materiale da noi)
const RUOLI=["Responsabile Italgas","Tecnico Italgas","Focal point Italgas","Subappaltatore","Smaltimento amianto","Direzione lavori","Coord. sicurezza esecuzione (CSE)","Coord. sicurezza progettazione (CSP)",COLLEGA,ALTRA,"Altro"];
const ITALGAS=new Set(RUOLI.slice(0,3)); // queste figure stanno su un solo polo e si spostano trascinandole
const poliDi=p=>p.poli&&p.poli.length?p.poli:(p.polo?[p.polo]:[]);
const conPoli=(p,l)=>({...p,poli:l,polo:l[0]||""});
const senzaAccenti=s=>norm(s).normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z' ]/g," ");
const parole=s=>senzaAccenti(s).split(/\s+/).filter(w=>w.length>1);
function dist(a,b){if(Math.abs(a.length-b.length)>1)return 9;const d=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let prev=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=t}}return d[b.length]}
const simile=(a,b)=>a===b||(a.length>=4&&b.length>=4&&dist(a,b)<=1); // tollera un errore di dettatura (Rosi/Rossi)
const paroleNome=p=>parole([p.nome,...(p.alias||[])].join(" "));
// Restituisce le persone della rubrica che corrispondono a un nome detto anche a metà (solo nome, solo cognome, ordine invertito, nome della ditta)
function candidati(nome){
 const w=parole(nome);if(!w.length)return[];const pers=vivi(people);const tutto=w.join(" ");
 const esatti=pers.filter(p=>senzaAccenti(p.nome).trim().replace(/\s+/g," ")===tutto||(p.alias||[]).some(a=>parole(a).join(" ")===tutto));if(esatti.length)return esatti;
 const precisi=pers.filter(p=>{const pw=paroleNome(p);return w.every(x=>pw.includes(x))});if(precisi.length)return precisi; // prima le parole identiche (Simone ≠ Simona)
 const simili=pers.filter(p=>{const pw=paroleNome(p);return w.every(x=>pw.some(y=>simile(x,y)))});if(simili.length)return simili;
 return pers.filter(p=>{const pw=parole(p.azienda||"");return pw.length&&w.every(x=>pw.some(y=>simile(x,y)))})} // es. "Papaleo" = il referente della ditta
function trovaPersona(nome){const c=candidati(nome);return c.length===1?c[0]:null}
// Cerca dentro una frase libera le persone citate (per il modulo manuale)
function personaInFrase(t){const w=parole(t);const pers=vivi(people);
 const piene=pers.filter(p=>{const pw=parole(p.nome);return pw.length&&pw.every(y=>w.some(x=>simile(x,y)))});if(piene.length===1)return piene[0];
 const parz=pers.filter(p=>paroleNome(p).some(y=>y.length>2&&w.some(x=>simile(x,y))));return parz.length===1?parz[0]:null}
async function assicuraPersona(nome,polo,telefono,undo){ // una persona = una sola scheda in rubrica
 const p=trovaPersona(nome);
 if(p){if((telefono&&telefono!==p.telefono)||(!poliDi(p).length&&polo)){const old={...p};await save("persone",{...conPoli(p,poliDi(p).length?poliDi(p):[polo]),telefono:telefono||p.telefono||""});undo&&undo.push(()=>save("persone",old))}return p}
 if(candidati(nome).length>1)return null;
 const n={id:newId(),nome:nome.trim(),ruolo:"",azienda:"",poli:polo?[polo]:[],polo:polo||"",telefono:telefono||""};await save("persone",n);undo&&undo.push(()=>remove("persone",n.id));return n}

// ---------- Memoria del lavoro: cantieri, contratti, pratiche ----------
function trovaCantiere(nome){const w=parole(nome);if(!w.length)return null;const l=vivi(cantieri);
 const es=l.find(c=>parole(c.nome).join(" ")===w.join(" ")||(c.alias||[]).some(a=>parole(a).join(" ")===w.join(" ")));if(es)return es;
 const c=l.filter(c=>{const cw=parole([c.nome,...(c.alias||[])].join(" "));return w.filter(x=>x.length>2).every(x=>cw.some(y=>simile(x,y)))});return c.length===1?c[0]:null}
async function assicuraCantiere(nome,polo,extra={},undo){nome=String(nome||"").trim();if(!nome)return null;
 const c=trovaCantiere(nome);
 if(c){const n={...c};if(polo&&!c.polo)n.polo=polo;for(const k of ["tipo","note","contratto","attivita","inizio","fine","importo"])if(extra[k]&&!c[k])n[k]=extra[k];if(JSON.stringify(n)!==JSON.stringify(c)){await save("cantieri",n);undo&&undo.push(()=>save("cantieri",c))}return n}
 const n={id:newId(),nome,polo:polo||"",tipo:extra.tipo||"",contratto:extra.contratto||"",attivita:extra.attivita||"",note:extra.note||"",inizio:extra.inizio||"",fine:extra.fine||"",importo:extra.importo||"",alias:[]};await save("cantieri",n);undo&&undo.push(()=>remove("cantieri",n.id));return n}

// ---------- Collegamenti (memoria a grafo, idea presa da Graphify) ----------
// Tutto è collegato: persona ↔ ditta ↔ Polo/UT ↔ contratto/cantiere ↔ richieste ↔ note. Il grafo si ricava dai dati, non si salva.
const GENERICHE=new Set(["cantiere","contratto","pratica","via","polo","ut","del","della","di","da","per","con","lavori","nord","sud","centro"]);
const DITTE_COMUNI=new Set(["italgas","campania gas"]);
const tocca=(i,nome)=>{const n=norm(nome);return norm(i.persona)===n||norm(i.con).split(/,\s*/).includes(n)};
function collegamentiPersona(p){
 const tutte=vivi(items);const rich=tutte.filter(i=>tocca(i,p.nome));
 const cant=[...new Set(rich.map(i=>i.contratto).filter(Boolean))];
 const ditta=p.azienda&&!DITTE_COMUNI.has(norm(p.azienda))?vivi(people).filter(x=>x.id!==p.id&&norm(x.azienda)===norm(p.azienda)).map(x=>x.nome):[];
 const insieme={};for(const i of rich)for(const n of [i.persona,...String(i.con||"").split(/,\s*/)])if(n&&norm(n)!==norm(p.nome))insieme[n]=(insieme[n]||0)+1;
 const nt=vivi(note).filter(n=>(n.legati||[]).some(l=>norm(l)===norm(p.nome))||(p.azienda&&!DITTE_COMUNI.has(norm(p.azienda))&&norm(n.ditta)===norm(p.azienda)));
 return {rich,cant,ditta,insieme:Object.entries(insieme).sort((a,b)=>b[1]-a[1]).map(x=>x[0]).slice(0,6),note:nt}}
function collegamentiCantiere(c){
 const rich=vivi(items).filter(i=>i.contratto===c.nome);
 const pers={};for(const i of rich)for(const n of [i.persona,...String(i.con||"").split(/,\s*/)])if(n)pers[n]=(pers[n]||0)+1;
 const nt=vivi(note).filter(n=>norm(n.contratto)===norm(c.nome));
 return {rich,persone:Object.entries(pers).sort((a,b)=>b[1]-a[1]).map(x=>x[0]),note:nt}}
function collegamentiDitta(nome){
 const pers=vivi(people).filter(p=>norm(p.azienda)===norm(nome)||norm(p.nome)===norm(nome));const nomi=pers.map(p=>p.nome);
 const rich=vivi(items).filter(i=>nomi.some(n=>tocca(i,n)));
 const nt=vivi(note).filter(n=>norm(n.ditta)===norm(nome)||(n.legati||[]).some(l=>nomi.some(x=>norm(x)===norm(l))));
 return {persone:pers,poli:[...new Set(pers.flatMap(poliDi))],rich,cant:[...new Set(rich.map(i=>i.contratto).filter(Boolean))],note:nt}}
// Trova in una frase le persone, le ditte e i cantieri nominati
function nodiInFrase(t){
 const w=parole(t);const c=x=>w.some(y=>simile(x,y));const out={persone:[],ditte:[],cantieri:[]};
 const pers=vivi(people);const piene=pers.filter(p=>{const pw=parole(p.nome);return pw.length&&pw.every(c)});
 const parz=pers.filter(p=>!piene.includes(p)&&[...parole(p.nome).slice(-1),...parole((p.alias||[]).join(" "))].some(y=>y.length>3&&c(y)));
 out.persone=[...piene,...(parz.length<=3?parz:[])];
 const nomi=[...new Set(pers.map(p=>p.azienda).filter(a=>a&&!DITTE_COMUNI.has(norm(a))))];
 out.ditte=nomi.filter(a=>{const aw=parole(a).filter(x=>x.length>2&&!GENERICHE.has(x)&&!["srl","spa","snc","sas"].includes(x));return aw.length&&aw.every(c)});
 out.cantieri=vivi(cantieri).filter(k=>{const kw=parole([k.nome,...(k.alias||[])].join(" ")).filter(x=>x.length>2&&!GENERICHE.has(x));return kw.length&&kw.filter(c).length>=Math.max(1,Math.ceil(kw.length*.6))});
 return out}
const breveR=i=>({cosa:i.cosa,persona:i.persona||"attività mia",con:i.con||undefined,polo:i.polo,contratto:i.contratto||undefined,quando:i.scadenza||undefined,stato:i.fatta?"fatta il "+when(i.agg):"aperta",perche:i.perche||undefined,storia:i.storia&&i.storia.length?i.storia.slice(-4).map(s=>when(s.q)+": "+s.cosa+(s.perche?" perché "+s.perche:"")):undefined});
const breveN=n=>({il:when(n.creata),diario:n.diario||undefined,foto:n.foto&&n.foto.length?n.foto.length:undefined,nota:n.testo,trascrizione:n.trascrizione?n.trascrizione.slice(0,500):undefined,perche:n.perche||undefined,con:[...(n.legati||[]),n.ditta,n.contratto].filter(Boolean).join(", ")||undefined});
const ultime=(l,k)=>l.sort((a,b)=>(b.agg||b.creata||0)-(a.agg||a.creata||0)).slice(0,k);
// Scheda di tutto ciò che è collegato a quello che l'utente ha nominato (per "spiegami…" e per le domande)
let nodiRecenti={persone:[],ditte:[],cantieri:[]};
function dossier(t){
 let n=nodiInFrase(t);if(!n.persone.length&&!n.ditte.length&&!n.cantieri.length)n=nodiRecenti;else nodiRecenti=n;
 const out=[];
 for(const p of n.persone.slice(0,4)){const g=collegamentiPersona(p);
  out.push({persona:p.nome,ruolo:p.ruolo||undefined,ditta:p.azienda||undefined,poli:poliDi(p),telefono:p.telefono||undefined,stessa_ditta:g.ditta.length?g.ditta:undefined,lavora_spesso_con:g.insieme.length?g.insieme:undefined,cantieri:g.cant.length?g.cant:undefined,
   aperte:g.rich.filter(i=>!i.fatta).map(breveR),fatte:ultime(g.rich.filter(i=>i.fatta),8).map(breveR),note:ultime(g.note,10).map(breveN)})}
 for(const d of n.ditte.slice(0,3)){const g=collegamentiDitta(d);
  out.push({ditta:d,persone:g.persone.map(p=>p.nome+(p.ruolo?" ("+(SIGLA[p.ruolo]||p.ruolo)+")":"")),poli:g.poli,cantieri:g.cant.length?g.cant:undefined,aperte:g.rich.filter(i=>!i.fatta).map(breveR),fatte:ultime(g.rich.filter(i=>i.fatta),8).map(breveR),note:ultime(g.note,10).map(breveN)})}
 for(const c of n.cantieri.slice(0,3)){const g=collegamentiCantiere(c);
  out.push({cantiere:c.nome,polo:c.polo||undefined,tipo:c.tipo||undefined,attivita:c.attivita||undefined,numero:c.contratto||undefined,note_scheda:c.note||undefined,persone:g.persone,aperte:g.rich.filter(i=>!i.fatta).map(breveR),fatte:ultime(g.rich.filter(i=>i.fatta),8).map(breveR),note:ultime(g.note,10).map(breveN)})}
 return out}

const okData=d=>/^\d{4}-\d\d-\d\d$/.test(String(d||""))?d:"";
// ---------- Contratti: inizio, fine, importo e rinnovi ----------
const fineAttuale=c=>((c.rinnovi||[]).filter(r=>r.fine).slice(-1)[0]||{}).fine||c.fine||"";
// ---------- Obiettivi: cosa voglio ottenere entro una data; avviso se uno è fermo ----------
const ultimoAgg=o=>Math.max(o.creata||o.agg||0,...(o.agg_obiettivo||[]).map(a=>a.q||0));
const alN=n=>(/^8/.test(String(n))||String(n)==="11"?"all'":"al ")+n;
const fermoDa=o=>Math.floor((Date.now()-ultimoAgg(o))/864e5);
const eFermo=o=>!o.fatto&&fermoDa(o)>=14;
function trovaObiettivo(nome){const w=parole(nome).filter(x=>x.length>2);if(!w.length)return null;const l=vivi(obiettivi);
 return l.find(o=>norm(o.nome)===norm(nome))||l.map(o=>({o,n:parole(o.nome).filter(y=>w.some(x=>simile(x,y))).length})).filter(x=>x.n>=Math.max(1,Math.ceil(w.length*.6))).sort((a,b)=>b.n-a.n).map(x=>x.o)[0]||null}
const speso=c=>{const n=Number(String(c.speso||"").replace(/[^\d,.-]/g,"").replace(/\.(?=\d{3}(\D|$))/g,"").replace(",","."));return isFinite(n)?n:0};
const numEuro=x=>{const n=Number(String(x||"").replace(/[^\d,.-]/g,"").replace(/\.(?=\d{3}(\D|$))/g,"").replace(",","."));return isFinite(n)?n:0};
const percSpeso=c=>{const tot=numEuro(importoAttuale(c));return tot&&speso(c)?Math.round(speso(c)/tot*100):null};
const importoAttuale=c=>{const r=(c.rinnovi||[]).filter(r=>r.importo).slice(-1)[0];return r?r.importo:c.importo||""};
const giorniA=d=>d?Math.round((new Date(d+"T12:00")-new Date(today()+"T12:00"))/864e5):null;
function statoContratto(c){const f=fineAttuale(c);if(!f)return"";const g=giorniA(f);if(c.inizio&&c.inizio>today())return"parte il "+fmt(c.inizio);
 return g<0?"SCADUTO il "+fmt(f):g===0?"scade OGGI":g<=60?"scade tra "+g+" giorni ("+fmt(f)+")":"fino al "+fmt(f)}
const euro=x=>{const n=Number(String(x).replace(/[^\d,.-]/g,"").replace(/\.(?=\d{3}(\D|$))/g,"").replace(",","."));return isFinite(n)&&n?n.toLocaleString("it-IT",{style:"currency",currency:"EUR",maximumFractionDigits:0}):String(x||"")};
const contrattiDi=p=>vivi(cantieri).filter(c=>c.polo===p&&(c.tipo==="contratto"||c.fine||c.inizio||(c.rinnovi||[]).length));

// ---------- Magazzino: i miei articoli ----------
function trovaArticolo(nome){const w=parole(nome).filter(x=>x.length>1);if(!w.length)return null;const l=vivi(articoli);
 const es=l.find(a=>parole(a.nome).join(" ")===w.join(" ")||norm(a.codice)===norm(nome)||(a.alias||[]).some(x=>parole(x).join(" ")===w.join(" ")));if(es)return es;
 const c=l.filter(a=>{const aw=parole([a.nome,a.codice,...(a.alias||[])].join(" "));return w.every(x=>aw.some(y=>simile(x,y)||(x.length>3&&y.startsWith(x))))});return c.length===1?c[0]:null}
function articoliInFrase(t){const w=parole(t);if(!w.length)return[];return vivi(articoli).filter(a=>{const aw=parole([a.nome,a.codice,...(a.alias||[])].join(" ")).filter(x=>x.length>2);return aw.length&&aw.filter(y=>w.some(x=>simile(x,y))).length>=Math.max(1,Math.ceil(aw.length*.5))}).slice(0,15)}
const sottoScorta=a=>a.min!=null&&a.min!==""&&Number(a.qta||0)<=Number(a.min);
// ---------- Contatti di una persona: storico, da quanto non vi sentite, cose da dire ----------
const fa=q=>{const d=Math.floor((Date.now()-q)/864e5);return d<=0?"oggi":d===1?"ieri":d+" giorni fa"};
function storicoContatti(p){const ev=[];
 for(const i of vivi(items).filter(i=>tocca(i,p.nome))){if(i.creata)ev.push({q:i.creata,t:(i.tipo==="appuntamento"?"Appuntamento: ":"Richiesta: ")+i.cosa});if(i.fatta&&i.agg)ev.push({q:i.agg,t:"Fatta: "+i.cosa})}
 for(const n of vivi(note).filter(n=>(n.legati||[]).some(l=>norm(l)===norm(p.nome))))ev.push({q:n.creata,t:(n.diario?"Diario: ":"Nota: ")+n.testo});
 if(p.sentito)ev.push({q:p.sentito,t:"Sentito"});
 return ev.filter(e=>e.q&&e.q<=Date.now()+6e4).sort((a,b)=>b.q-a.q)}
const daDire=p=>(p&&p.dadire||[]).filter(d=>d&&d.testo);
// ---------- Diario automatico: a fine giornata l'app scrive da sola cosa è successo ----------
const nelGiorno=(q,d)=>q&&iso(new Date(q))===d;
function attivitaDelGiorno(d){const r=vivi(items);
 const segnate=r.filter(i=>nelGiorno(i.creata,d));const fatte=r.filter(i=>i.fatta&&nelGiorno(i.agg,d));
 const cambiate=r.flatMap(i=>(i.storia||[]).filter(s=>nelGiorno(s.q,d)&&s.cosa!=="fatta").map(s=>({cosa:i.cosa,cambio:s.cosa,perche:s.perche})));
 const appuntamenti=r.filter(i=>i.tipo==="appuntamento"&&i.scadenza===d).map(i=>(i.ora?i.ora+" ":"")+i.cosa);
 const noteG=vivi(note).filter(n=>!n.auto&&nelGiorno(n.creata,d)).map(n=>n.testo);
 const magazzino=vivi(articoli).flatMap(a=>(a.mov||[]).filter(m=>nelGiorno(m.q,d)&&m.d).map(m=>a.nome+" "+(m.d>0?"+":"")+m.d));
 const obiett=vivi(obiettivi).flatMap(o=>(o.agg_obiettivo||[]).filter(a=>nelGiorno(a.q,d)).map(a=>o.nome+" "+a.avanzamento+"%"+(a.testo?" ("+a.testo+")":"")));
 return {segnate,fatte,cambiate,appuntamenti,note:noteG,magazzino,obiettivi:obiett}}
function testoDiario(a){const nome=i=>i.cosa+(i.persona?" ("+i.persona+")":"");const f=[];
 if(a.appuntamenti.length)f.push("Appuntamenti: "+a.appuntamenti.join("; "));
 if(a.fatte.length)f.push("Fatte: "+a.fatte.map(i=>nome(i)+(i.chi?" [la faceva "+i.chi+"]":"")).join("; "));
 if(a.segnate.length)f.push("Segnate: "+a.segnate.map(nome).join("; "));
 if(a.cambiate.length)f.push("Cambiate: "+a.cambiate.map(c=>c.cosa+": "+c.cambio+(c.perche?" (perché "+c.perche+")":"")).join("; "));
 if(a.note.length)f.push("Note: "+a.note.join("; "));
 if(a.obiettivi.length)f.push("Obiettivi: "+a.obiettivi.join("; "));
 if(a.magazzino.length)f.push("Magazzino: "+a.magazzino.join(", "));
 return f.join("\n")}
async function faiDiario(d,forza){const a=attivitaDelGiorno(d);const tot=a.segnate.length+a.fatte.length+a.cambiate.length+a.note.length+a.magazzino.length+a.obiettivi.length;
 const id="diario-"+d;const c=note.find(n=>n.id===id);if(!tot||(c&&!forza&&!c.eliminata))return c||null;if(c&&c.eliminata&&!forza)return null;
 const g=new Date(d+"T12:00").toLocaleDateString("it-IT",{weekday:"long",day:"numeric",month:"long"});
 const n={id,auto:true,diario:true,testo:`Giornata di ${g}: ${[a.fatte.length&&a.fatte.length+(a.fatte.length>1?" fatte":" fatta"),a.segnate.length&&a.segnate.length+(a.segnate.length>1?" segnate":" segnata"),a.cambiate.length&&a.cambiate.length+(a.cambiate.length>1?" cambiate":" cambiata"),a.note.length&&a.note.length+(a.note.length>1?" note":" nota")].filter(Boolean).join(", ")||"poche novità"}`,trascrizione:testoDiario(a),legati:[],ditta:"",contratto:"",polo:"",creata:new Date(d+"T20:00").getTime()};
 if(c&&!c.eliminata&&c.trascrizione===n.trascrizione)return c;await save("note",n);return n}
async function chiudiGiornate(){if(!loaded)return;for(let k=7;k>=1;k--){try{await faiDiario(iso(new Date(Date.now()-k*864e5)))}catch(e){console.error(e)}}}
const eGiornata=t=>/(com'?\s?è andata|chiudi (la )?giornata|cosa ho fatto oggi|diario di oggi|riassunto di oggi)/i.test(t);
// ---------- Buongiorno: tutto quello che serve sapere stamattina, calcolato qui (funziona anche senza IA) ----------
const ePerBuongiorno=t=>/\b(buon ?giorno|riepilogo|briefing)\b/i.test(t);
const nomeGiorno=d=>d===0?"oggi":d===1?"domani":new Date(Date.now()+d*864e5).toLocaleDateString("it-IT",{weekday:"long"});
function buongiorno(){const t=today();const ap=vivi(items).filter(i=>!i.fatta);const g=i=>giorniA(i.scadenza);
 const breve=i=>({id:i.id,priorita:PRIO[i.priorita],cosa:i.cosa,persona:i.persona||undefined,con:i.con||undefined,polo:i.polo||undefined,tipo:i.tipo||undefined,ora:i.ora||undefined,affidata_a:i.chi||undefined,avanzamento:i.avanzamento||undefined});
 const perData=(a,b)=>(a.scadenza+(a.ora||"99")).localeCompare(b.scadenza+(b.ora||"99"));
 const urgenti=ap.filter(i=>i.priorita==="subito").sort((a,b)=>key(a).localeCompare(key(b))).map(i=>({...breve(i),giorni_di_ritardo:i.scadenza&&g(i)<0?-g(i):undefined}));const nu=ap.filter(i=>i.priorita!=="subito");
 const in_ritardo=nu.filter(i=>i.scadenza&&g(i)<0).sort(perData).map(i=>({...breve(i),giorni_di_ritardo:-g(i)}));
 const oggi=nu.filter(i=>i.scadenza===t||(i.priorita==="oggi"&&!(i.scadenza&&g(i)<0))).sort(perData).map(breve);
 const prossimi_giorni=nu.filter(i=>{const d=g(i);return d>0&&d<=3&&i.priorita!=="oggi"}).sort(perData).map(i=>({...breve(i),giorno:nomeGiorno(g(i))}));
 const ferme_da_tempo=nu.filter(i=>i.priorita!=="info"&&i.priorita!=="oggi"&&!(i.scadenza&&g(i)<=3)&&Date.now()-(i.agg||i.creata||0)>10*864e5).sort((a,b)=>(a.agg||a.creata)-(b.agg||b.creata)).slice(0,5).map(i=>({...breve(i),ferma_da_giorni:Math.floor((Date.now()-(i.agg||i.creata))/864e5)}));
 const contratti_in_scadenza=vivi(cantieri).map(c=>({c,d:giorniA(fineAttuale(c))})).filter(x=>x.d!=null&&x.d>=0&&x.d<=60).sort((a,b)=>a.d-b.d).map(x=>({nome:x.c.nome,polo:x.c.polo||undefined,scade_tra_giorni:x.d}));
 const contratti_al_limite=vivi(cantieri).filter(c=>(percSpeso(c)||0)>=80).map(c=>({nome:c.nome,polo:c.polo||undefined,percentuale_usata:percSpeso(c)}));
 const obiettivi_fermi=vivi(obiettivi).filter(eFermo).map(o=>({nome:o.nome,polo:o.polo||undefined,avanzamento:o.avanzamento+"%",entro:o.fine?fmt(o.fine):undefined,fermo_da_giorni:fermoDa(o)}));
 const sotto_scorta=vivi(articoli).filter(sottoScorta).map(a=>a.nome).slice(0,10);
 const nomiOggi=new Set([...urgenti,...in_ritardo,...oggi].flatMap(i=>[i.persona,...String(i.con||"").split(/,\s*/)]).filter(Boolean).map(norm));
 const da_dire=vivi(people).filter(p=>daDire(p).length&&nomiOggi.has(norm(p.nome))).map(p=>({persona:p.nome,da_dire:daDire(p).map(d=>d.testo)}));
 return {urgenti,in_ritardo,oggi,prossimi_giorni,ferme_da_tempo,obiettivi_fermi,contratti_in_scadenza,contratti_al_limite,sotto_scorta,da_dire}}
function testoBuongiorno(b=buongiorno()){const chi=i=>[i.persona,i.affidata_a&&"la fa "+i.affidata_a].filter(Boolean).join(", ");const c=i=>i.cosa+(chi(i)?" ("+chi(i)+")":"");const f=[];
 if(b.urgenti.length)f.push("Subito: "+b.urgenti.map(i=>c(i)+(i.giorni_di_ritardo?", in ritardo da "+i.giorni_di_ritardo+" giorni":"")).join("; ")+".");
 if(b.in_ritardo.length)f.push("In ritardo: "+b.in_ritardo.slice(0,6).map(i=>c(i)+", da "+(i.giorni_di_ritardo===1?"ieri":i.giorni_di_ritardo+" giorni")).join("; ")+".");
 if(b.oggi.length)f.push("Oggi: "+b.oggi.map(i=>(i.ora?"alle "+i.ora+" ":"")+c(i)).join("; ")+".");
 if(b.prossimi_giorni.length)f.push("Nei prossimi giorni: "+b.prossimi_giorni.slice(0,6).map(i=>i.giorno+" "+c(i)).join("; ")+".");
 if(b.ferme_da_tempo.length)f.push("Ferme da tempo: "+b.ferme_da_tempo.map(i=>c(i)+", da "+i.ferma_da_giorni+" giorni").join("; ")+".");
 if(b.obiettivi_fermi.length)f.push("Obiettivi fermi: "+b.obiettivi_fermi.map(o=>o.nome+", "+alN(o.avanzamento)+", fermo da "+o.fermo_da_giorni+" giorni").join("; ")+".");
 if(b.contratti_al_limite.length)f.push("Contratti quasi finiti come importo: "+b.contratti_al_limite.map(c=>c.nome+" "+alN(c.percentuale_usata+"%")).join("; ")+".");
 if(b.contratti_in_scadenza.length)f.push("Contratti in scadenza: "+b.contratti_in_scadenza.map(x=>x.nome+(x.scade_tra_giorni===0?" oggi":" tra "+x.scade_tra_giorni+" giorni")).join("; ")+".");
 if(b.sotto_scorta.length)f.push("Sotto scorta: "+b.sotto_scorta.join(", ")+".");
 for(const d of b.da_dire)f.push("Con "+d.persona+" devi dire: "+d.da_dire.join("; ")+".");
 return f.length?f.join("\n"):"Niente in ritardo e niente in programma per oggi."}
function listaMancanti(){const l=vivi(articoli).filter(sottoScorta).sort((a,b)=>a.nome.localeCompare(b.nome));
 return l.length?"Articoli da riordinare:\n"+l.map(a=>`- ${a.nome}${a.codice?" ("+a.codice+")":""}: ne restano ${a.qta||0}${a.um?" "+a.um:""}, scorta minima ${a.min}`).join("\n"):""}
function mandaMancanti(){const t=listaMancanti();if(!t){status("Nessun articolo sotto la scorta minima.");return}
 if(navigator.share)navigator.share({text:t}).catch(()=>{});else window.open("https://wa.me/?text="+encodeURIComponent(t),"_blank")}

// ---------- Dati (localStorage) ----------
function caricaLocale(){
 try{const d=JSON.parse(localStorage.getItem(K.dati)||"{}");items=d.richieste||[];people=d.persone||[];cantieri=d.cantieri||[];note=d.note||[];articoli=d.articoli||[];obiettivi=d.obiettivi||[];poliExtra=d.poli||{lista:[],agg:0}}catch(e){}
}
function salvaLocale(){localStorage.setItem(K.dati,JSON.stringify({richieste:items,persone:people,cantieri,note,articoli,obiettivi,poli:poliExtra}))}
const lista=coll=>coll==="richieste"?items:coll==="cantieri"?cantieri:coll==="note"?note:coll==="articoli"?articoli:coll==="obiettivi"?obiettivi:people;
async function save(coll,obj){
 const list=lista(coll);obj={...obj,agg:Date.now()};delete obj.eliminata;
 const i=list.findIndex(x=>x.id===obj.id);i<0?list.push(obj):list[i]=obj;salvaLocale();pianificaSync();render()}
async function remove(coll,id){
 const list=lista(coll);const i=list.findIndex(x=>x.id===id);
 if(i>=0)list[i]={id,eliminata:true,agg:Date.now()};salvaLocale();pianificaSync();render()}
const safe=async f=>{try{await f();return true}catch(e){console.error(e);status("Salvataggio non riuscito. Riprova.");return false}};

// ---------- Sincronizzazione con Gist privato ----------
let syncTimer=null, syncing=false, ancora=false;
const syncMsg=m=>$("#sync").textContent=m;
// Unione deterministica: a parità di "agg" vince sempre la stessa versione e l'ordine è per id,
// così telefono e PC arrivano allo stesso identico contenuto e non si rimbalzano il Gist all'infinito.
function unisci(a=[],b=[]){const m=new Map();for(const x of [...a,...b]){const o=m.get(x.id);if(!o||(x.agg||0)>(o.agg||0)||((x.agg||0)===(o.agg||0)&&JSON.stringify(x)>JSON.stringify(o)))m.set(x.id,x)}return[...m.values()].sort((x,y)=>String(x.id)<String(y.id)?-1:String(x.id)>String(y.id)?1:0)}
function pianificaSync(){if(!conf(K.tok))return;clearTimeout(syncTimer);syncTimer=setTimeout(sincronizza,800)}
async function gh(path,opt={}){
 const r=await fetch("https://api.github.com"+path,{cache:"no-store",...opt,headers:{"Authorization":"Bearer "+conf(K.tok),"Accept":"application/vnd.github+json","Content-Type":"application/json"}});
 if(!r.ok){const e=new Error("GitHub "+r.status);e.status=r.status;e.pausa=r.status===429||(r.status===403&&(!!r.headers.get("retry-after")||r.headers.get("x-ratelimit-remaining")==="0"));throw e}return r.json()}
async function sincronizza(){
 if(!conf(K.tok)||!navigator.onLine)return;if(syncing){ancora=true;return}syncing=true;ancora=false;syncMsg("Sincronizzo…");
 try{
  let gid=conf(K.gist),remoto={};
  if(!gid){ // cerca un Gist già creato dall'altro dispositivo, altrimenti lo crea
   const l=await gh("/gists?per_page=100");const g=l.find(x=>x.files&&x.files[GIST_FILE]);
   if(g)gid=g.id;
  }
  if(gid){const g=await gh("/gists/"+gid);const f=g.files[GIST_FILE];
   if(f){let txt=f.content;if(f.truncated)txt=await (await fetch(f.raw_url)).text();try{remoto=JSON.parse(txt)}catch(e){}}}
  items=unisci(items,remoto.richieste);people=unisci(people,remoto.persone);cantieri=unisci(cantieri,remoto.cantieri);note=unisci(note,remoto.note);articoli=unisci(articoli,remoto.articoli);obiettivi=unisci(obiettivi,remoto.obiettivi);
  if(remoto.poli&&(remoto.poli.agg||0)>(poliExtra.agg||0))poliExtra=remoto.poli;
  applicaPref(remoto.pref);
  salvaLocale();render();
  const body=JSON.stringify({richieste:items,persone:people,cantieri,note,articoli,obiettivi,poli:poliExtra,pref:prefLocali()});
  if(body!==JSON.stringify({richieste:remoto.richieste||[],persone:remoto.persone||[],cantieri:remoto.cantieri||[],note:remoto.note||[],articoli:remoto.articoli||[],obiettivi:remoto.obiettivi||[],poli:remoto.poli||{lista:[],agg:0},pref:remoto.pref||{v:{},agg:0}})||!gid){
   if(gid){await gh("/gists/"+gid,{method:"PATCH",body:JSON.stringify({files:{[GIST_FILE]:{content:body}}})});if(typeof avvisaAltri==="function")avvisaAltri()} // gli altri dispositivi si aggiornano subito
   else{const g=await gh("/gists",{method:"POST",body:JSON.stringify({description:"Dati de Il mio assistente (non cancellare)",public:false,files:{[GIST_FILE]:{content:body}}})});gid=g.id}
  }
  localStorage.setItem(K.gist,gid);localStorage.setItem(K.sync,Date.now());setTimeout(chiudiGiornate,1000);
  syncMsg("Sincronizzato alle "+new Date().toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"}));
 }catch(e){console.error(e);if(e.pausa){syncMsg("Sincronizzazione in pausa: GitHub chiede di aspettare qualche minuto, riprovo da solo.");clearTimeout(syncTimer);syncTimer=setTimeout(sincronizza,5*6e4);return}syncMsg(e.status===401?"Sincronizzazione: GitHub dice che il codice non è valido o è scaduto (errore 401). Ricrealo e incollalo nelle impostazioni.":(e.status===403||e.status===404)?"Sincronizzazione: il codice GitHub non ha il permesso per i Gist (errore "+e.status+"). Ricrealo spuntando \"gist\".":"Sincronizzazione non riuscita ("+(e.status?"errore "+e.status:"rete")+"), riprovo più tardi.")}
 finally{syncing=false;if(ancora)setTimeout(sincronizza,500)}
}

// ---------- Voce in uscita ----------
let voceIt=null;
function scegliVoce(){const v=speechSynthesis.getVoices().filter(v=>v.lang&&v.lang.toLowerCase().startsWith("it"));voceIt=v.find(x=>/google/i.test(x.name))||v[0]||null}
if("speechSynthesis" in window){scegliVoce();speechSynthesis.onvoiceschanged=scegliVoce}
function zitto(){if("speechSynthesis" in window)speechSynthesis.cancel()}
function say(t,dopo){if(!speakOn||!("speechSynthesis" in window)){if(dopo)setTimeout(dopo,300);return}zitto();const u=new SpeechSynthesisUtterance(t.slice(0,1500));u.lang="it-IT";if(voceIt)u.voice=voceIt;if(dopo){let fatto=false;const go=()=>{if(!fatto){fatto=true;setTimeout(dopo,250)}};u.onend=go;u.onerror=go}speechSynthesis.speak(u)}
let apriMic=null,daVoce=false,micAutomatico=false;

// ---------- Modulo manuale ----------
function form(d={},title="Controlla e salva"){
 const f={};const box=el("form",{class:"box"},el("strong",{},title));
 const field=(k,l,type="text")=>{f[k]=el("input",{type});f[k].value=d[k]||"";box.append(el("label",{},l,f[k]))};
 field("persona","Chi me l'ha chiesto");
 f.polo=el("select",{},el("option",{value:""},"Scegli…"),...poli().map(p=>el("option",{value:p},p)));f.polo.value=d.polo||"";box.append(el("label",{},"Polo/UT",f.polo));
 field("cosa","Cosa mi ha chiesto");field("contratto","Contratto o cantiere (facoltativo)");f.tipo=el("select",{},el("option",{value:"scadenza"},"Scadenza (entro il…)"),el("option",{value:"appuntamento"},"Appuntamento (il giorno…)"));f.tipo.value=d.tipo||"scadenza";box.append(el("label",{},"Tipo",f.tipo));
 field("scadenza","Data","date");field("ora","Ora (facoltativa)","time");
 f.priorita=el("select",{},el("option",{value:""},"Normale"),...Object.entries(PRIO).map(([k,v])=>el("option",{value:k},v)));f.priorita.value=d.priorita||"";box.append(el("label",{},"Priorità",f.priorita));
 const known=()=>{const p=trovaPersona(f.persona.value);if(p){f.persona.value=p.nome;if(!f.polo.value&&poliDi(p).length===1)f.polo.value=poliDi(p)[0]}};
 f.persona.onchange=known;known();
 box.append(el("div",{class:"row"},el("button",{class:"pri",type:"submit"},"Salva"),el("button",{type:"button",onclick:()=>box.remove()},"Annulla")));
 box.onsubmit=async ev=>{ev.preventDefault();
  const o={...d,id:d.id||newId(),creata:d.creata||Date.now(),fatta:d.fatta||false};for(const k in f)o[k]=f[k].value.trim();
  if(!o.cosa||!o.polo){status("Servono almeno il polo e la richiesta.");return}
  const ok=await safe(async()=>{await save("richieste",o);
   if(o.persona)await assicuraPersona(o.persona,o.polo)});
  if(ok){box.remove();$("#text").value="";status("Segnato in "+o.polo+".");say("Fatto. Segnato in "+o.polo)}};
 return box}

function localParse(t){
 const n=norm(t);const p=personaInFrase(t);
 const polo=[...poli()].sort((a,b)=>b.length-a.length).find(x=>n.includes(norm(x)))||"";
 const d=new Date();let s="";if(/dopodomani/.test(n)){d.setDate(d.getDate()+2);s=iso(d)}else if(/domani/.test(n)){d.setDate(d.getDate()+1);s=iso(d)}else if(/stasera|oggi|stamattina/.test(n))s=iso(d);
 return{persona:p?p.nome:"",polo:polo||(p&&poliDi(p).length===1?poliDi(p)[0]:""),cosa:t,scadenza:s}}

// La conversazione sparisce da sola dopo un po' (resta di più se c'è il pulsante Annulla)
let pulisciT=null;function pulisciChat(ms){clearTimeout(pulisciT);pulisciT=setTimeout(()=>{if(busy||listening)return pulisciChat(4000);$("#chat").replaceChildren();status("")},ms)}
function bubble(t,me){clearTimeout(pulisciT);const d=el("div",{class:me?"me":""},t);const c=$("#chat");c.append(d);while(c.children.length>8)c.firstChild.remove();const cv=$("#conv");if(cv)requestAnimationFrame(()=>cv.scrollTo({top:cv.scrollHeight,behavior:"smooth"}));return d}
const FIELDS=["persona","con","polo","cosa","contratto","scadenza","ora","tipo","perche","chi","avanzamento","priorita"];
const PRIO={subito:"Subito",oggi:"Oggi",info:"Da sapere"};
const prioDa=v=>{const c=norm(v);return !c?undefined:/subit|urgen|immediat|alta/.test(c)?"subito":/oggi|giornata/.test(c)?"oggi":/sapere|info|conoscenza|bassa/.test(c)?"info":/normal|nessun|togli|^-$/.test(c)?"-":undefined};
const ESECUTORI=["","Romolo","Assistente"]; // a chi Francesco (sempre responsabile) affida la cosa: lui stesso (vuoto), Romolo, l'assistente dell'app
function clean(x){const d={};for(const k of FIELDS)if(x[k]!=null&&x[k]!=="")d[k]=String(x[k]).trim();delete d.chi;if(x.chi!=null&&String(x.chi).trim()){const c=norm(x.chi).trim();d.chi=/romol/.test(c)?"Romolo":/assist|^tu$|^te$/.test(c)?"Assistente":/^(io|me|francesco|nessuno|mia|mio)$/.test(c)?"-":undefined;if(d.chi===undefined)delete d.chi}delete d.priorita;if(x.priorita!=null){const pr=prioDa(x.priorita);if(pr)d.priorita=pr}if(d.polo==="Polo Lazio")d.polo="Polo Lazio Sud";if(d.polo&&!poli().includes(d.polo))delete d.polo;if(d.scadenza&&!/^\d{4}-\d\d-\d\d$/.test(d.scadenza))delete d.scadenza;delete d.tipo;const td=x.tipo_data||(["scadenza","appuntamento"].includes(x.tipo)?x.tipo:"");if(td)d.tipo=td==="appuntamento"?"appuntamento":"scadenza";return d}
async function apply(actions,undo,lines){
 for(const x of actions){
  if(x.tipo==="mostra"){const pg=PAGINE.find(n=>norm(n)===norm(x.pagina));if(pg){$("#search").value=String(x.cerca||"");tab="";vaiPagina(pg);setTimeout(()=>vaiAmbiente(2),400)}continue}
  if(x.tipo==="elimina"){const cosa=norm(x.oggetto||"richiesta");
   const lista=cosa.startsWith("artic")||cosa.startsWith("magaz")?"articoli":cosa.startsWith("pers")||cosa.startsWith("cont")?"persone":cosa.startsWith("cant")||cosa.startsWith("contr")||cosa.startsWith("prat")?"cantieri":cosa.startsWith("not")?"note":cosa.startsWith("obiet")?"obiettivi":"richieste";
   const arr=vivi(lista==="obiettivi"?obiettivi:lista==="articoli"?articoli:lista==="persone"?people:lista==="cantieri"?cantieri:lista==="note"?note:items);
   const o=arr.find(z=>z.id===x.id)||(lista==="persone"?trovaPersona(x.nome||x.persona||""):lista==="cantieri"?trovaCantiere(x.nome||x.contratto||""):lista==="articoli"?trovaArticolo(x.nome||""):lista==="obiettivi"?trovaObiettivo(x.nome||""):null);
   if(!o){lines.push("Non ho trovato cosa eliminare.");continue}
   await remove(lista,o.id);undo.push(()=>save(lista,o));lines.push("Eliminato: "+(o.cosa||o.nome||o.testo));continue}
  if(x.tipo==="dadire"){const nome=String(x.persona||"").trim();if(!nome)continue;let p=trovaPersona(nome);if(!p&&!(x.fatto===true||x.fatto==="true")){p=await assicuraPersona(nome,poli().includes(x.polo)?x.polo:"","",undo)}if(!p){lines.push("Non ho trovato "+nome+" in rubrica.");continue}
   const ora=vivi(people).find(z=>z.id===p.id)||p;const testo=String(x.testo||"").trim();const lista=daDire(ora);let nuova;
   if(x.fatto===true||x.fatto==="true"){const w=parole(testo);const resta=w.length?lista.filter(d=>{const dw=parole(d.testo).filter(y=>y.length>2);return !(dw.filter(y=>w.some(z=>simile(z,y))).length>=Math.max(1,Math.ceil(dw.length*.5)))}):[];nuova=resta;lines.push(`Detto a ${ora.nome}${resta.length?" · resta da dire: "+resta.map(d=>d.testo).join("; "):""}`)}
   else{if(!testo)continue;nuova=[...lista,{id:newId(),testo,q:Date.now()}];lines.push(`Da dire a ${ora.nome}: ${testo}`)}
   const n={...ora,dadire:nuova,sentito:x.fatto?Date.now():ora.sentito};await save("persone",n);undo.push(()=>save("persone",ora));continue}
  if(x.tipo==="documento"){const nome=String(x.nome||x.cosa||"").trim();const ok=nome&&await apriModuloDaVoce(nome,{cantiere:(trovaCantiere(x.contratto||"")||{}).nome||"",persona:x.persona||"",istruzioni:x.testo||x.note||""});
   lines.push(ok?"Apro il modulo "+ok+": lo compilo, tu controlla e firma.":"Non ho trovato il modulo \""+nome+"\". Caricalo nella pagina Cantieri, sezione Moduli tipo.");continue}
  if(x.tipo==="obiettivo"){const nome=String(x.nome||x.cosa||"").trim();if(!nome)continue;const vecchio=vivi(obiettivi).find(z=>z.id===x.id)||trovaObiettivo(nome);
   const o=vecchio?{...vecchio}:{id:newId(),nome:nome.charAt(0).toUpperCase()+nome.slice(1),polo:"",fine:"",avanzamento:0,fatto:false,agg_obiettivo:[],creata:Date.now()};
   if(x.nome_nuovo)o.nome=String(x.nome_nuovo).trim();if(poli().includes(x.polo))o.polo=x.polo;if(okData(x.fine))o.fine=okData(x.fine);
   const av=x.avanzamento===""||x.avanzamento==null?NaN:Number(String(x.avanzamento).replace(/[^\d.]/g,""));if(isFinite(av))o.avanzamento=Math.max(0,Math.min(100,Math.round(av)));
   if(x.fatto===true||x.fatto==="true"){o.fatto=true;o.avanzamento=100}
   const testo=String(x.testo||x.note||"").trim();if(vecchio)o.agg_obiettivo=[...(o.agg_obiettivo||[]),{q:Date.now(),avanzamento:o.avanzamento,testo}].slice(-30);else if(testo)o.note=testo;
   await save("obiettivi",o);undo.push(()=>vecchio?save("obiettivi",vecchio):remove("obiettivi",o.id));
   lines.push(`Obiettivo: ${o.nome} · ${[o.fatto?"raggiunto":o.avanzamento+"%",o.polo,o.fine&&"entro "+fmt(o.fine),testo].filter(Boolean).join(" · ")}`);continue}
  if(x.tipo==="rinnovo"){const c=vivi(cantieri).find(z=>z.id===x.id)||trovaCantiere(x.nome||x.contratto||"");if(!c){lines.push("Non ho trovato il contratto da rinnovare.");continue}
   const r={q:Date.now(),fine:okData(x.fine),importo:String(x.importo||"").trim(),nota:String(x.note||x.perche||"").trim()};if(!r.fine&&!r.importo)continue;
   const n={...c,tipo:c.tipo||"contratto",rinnovi:[...(c.rinnovi||[]),r]};await save("cantieri",n);undo.push(()=>save("cantieri",c));
   lines.push(`Rinnovo: ${c.nome}${r.fine?" · nuova scadenza "+fmt(r.fine):""}${r.importo?" · "+euro(r.importo):""}`);continue}
  if(x.tipo==="magazzino"){const nome=String(x.nome||x.cosa||"").trim();if(!nome)continue;let a=vivi(articoli).find(z=>z.id===x.id)||trovaArticolo(nome);const prima=a?{...a}:null;
   if(!a)a={id:newId(),nome:nome.charAt(0).toUpperCase()+nome.slice(1),codice:"",qta:0,min:"",um:"",alias:[],mov:[]};
   const n={...a};const delta=Number(x.quantita_cambio),tot=x.quantita_totale;
   if(isFinite(delta)&&delta)n.qta=Number(n.qta||0)+delta;if(tot!==undefined&&tot!==""&&isFinite(Number(tot)))n.qta=Number(tot);
   if(x.scorta_minima!==undefined&&x.scorta_minima!==""&&isFinite(Number(x.scorta_minima)))n.min=Number(x.scorta_minima);
   if(x.codice)n.codice=String(x.codice).trim();if(x.unita)n.um=String(x.unita).trim();if(x.nome_nuovo)n.nome=String(x.nome_nuovo).trim();
   if(n.qta!==Number(a.qta||0)||!prima)n.mov=[...(a.mov||[]),{q:Date.now(),d:n.qta-Number(a.qta||0),tot:n.qta,perche:String(x.perche||x.note||"").trim()}].slice(-30);
   await save("articoli",n);undo.push(()=>prima?save("articoli",prima):remove("articoli",n.id));
   lines.push(`Magazzino: ${n.nome} · ${n.qta}${n.um?" "+n.um:""}${isFinite(delta)&&delta?" ("+(delta>0?"+":"")+delta+")":""}${sottoScorta(n)?" · sotto scorta (min "+n.min+")":""}`);continue}
  if(x.tipo==="riapri"){const old=vivi(items).find(i=>i.id===x.id);if(!old)continue;const o={...old,fatta:false,storia:[...(old.storia||[]),{q:Date.now(),cosa:"riaperta",perche:String(x.perche||"")}].slice(-20)};
   await save("richieste",o);undo.push(()=>save("richieste",old));lines.push("Riaperta: "+o.cosa);continue}
  if(x.tipo==="scadenza"||x.tipo==="appuntamento"||!x.tipo){x.tipo_data=x.tipo_data||x.tipo;x.tipo=x.id&&vivi(items).some(i=>i.id===x.id)?"modifica":"nuova"} // Gemini a volte confonde i due "tipo"
  if(x.tipo==="contatto"){const nome=String(x.persona||"").trim();if(!nome)continue;const polo=poli().includes(x.polo)?x.polo:"";const ruolo=RUOLI.includes(x.ruolo)?x.ruolo:"";
   const prima=trovaPersona(nome);const p=await assicuraPersona(nome,polo,String(x.telefono||"").trim(),undo);if(!p)continue;
   const ora=vivi(people).find(z=>z.id===p.id)||p;let nuovo={...ora};
   if(ruolo)nuovo.ruolo=ruolo;if(x.nome_nuovo&&String(x.nome_nuovo).trim()){const vecchio=nuovo.nome;nuovo.nome=String(x.nome_nuovo).trim();for(const i of vivi(items).filter(i=>i.persona===vecchio)){await save("richieste",{...i,persona:nuovo.nome});undo.push(()=>save("richieste",i))}}if(x.togli_polo&&poliDi(nuovo).includes(x.togli_polo))nuovo=conPoli(nuovo,poliDi(nuovo).filter(z=>z!==x.togli_polo));if(x.azienda)nuovo.azienda=String(x.azienda).trim();if(nuovo.ruolo===COLLEGA){nuovo.azienda="Campania Gas";if(x.squadra)nuovo.squadra=String(x.squadra).trim()}
   if(prima&&polo&&!poliDi(ora).includes(polo))nuovo=conPoli(nuovo,ITALGAS.has(nuovo.ruolo)?[polo]:[...poliDi(ora),polo]); // Italgas: spostamento; ditte: polo in più
   if(x.sentito===true||x.sentito==="true")nuovo.sentito=Date.now();
   if(JSON.stringify(nuovo)!==JSON.stringify(ora)){await save("persone",nuovo);undo.push(()=>save("persone",ora))}
   lines.push(`Rubrica: ${nuovo.nome} · ${[nuovo.ruolo,nuovo.azienda,poliDi(nuovo).join(", ")||(nuovo.ruolo===ALTRA||nuovo.ruolo===COLLEGA?"":"polo da indicare"),nuovo.telefono].filter(Boolean).join(" · ")}`);continue}
  if(x.tipo==="cantiere"&&(x.id||x.nome_nuovo||x.aggiorna)){const c=vivi(cantieri).find(z=>z.id===x.id)||trovaCantiere(x.nome||x.contratto||"");
   if(c){const n={...c};if(x.nome_nuovo)n.nome=String(x.nome_nuovo).trim();if(poli().includes(x.polo))n.polo=x.polo;for(const [k,v] of [["tipo",x.categoria],["note",x.note],["contratto",x.numero],["attivita",x.attivita],["inizio",okData(x.inizio)],["fine",okData(x.fine)],["importo",x.importo],["speso",x.speso]])if(v)n[k]=String(v).trim();
    await save("cantieri",n);undo.push(()=>save("cantieri",c));if(n.nome!==c.nome)for(const i of vivi(items).filter(i=>i.contratto===c.nome)){await save("richieste",{...i,contratto:n.nome});undo.push(()=>save("richieste",i))}
    lines.push(`Aggiornato: ${n.nome}${n.polo?" · "+n.polo:""}${n.attivita?" · "+n.attivita:""}${statoContratto(n)?" · "+statoContratto(n):""}${percSpeso(n)!=null?" · usato "+percSpeso(n)+"% dell'importo":""}`);continue}}
  if(x.tipo==="cantiere"){const c=await assicuraCantiere(x.nome||x.contratto||x.cosa,poli().includes(x.polo)?x.polo:"",{tipo:x.categoria,note:x.note,contratto:x.numero,attivita:x.attivita,inizio:okData(x.inizio),fine:okData(x.fine),importo:x.importo,speso:x.speso},undo);
   if(c)lines.push(`Memoria: ${c.nome}${c.polo?" · "+c.polo:""}${c.tipo?" · "+c.tipo:""}`);continue}
  if(x.tipo==="nota"){const testo=String(x.testo||x.cosa||"").trim();if(!testo)continue;
   const legati=[x.persona,...String(x.con||"").split(/,| e /)].map(n=>String(n||"").trim()).filter(Boolean).map(n=>(trovaPersona(n)||{nome:n}).nome);
   const c=x.contratto?trovaCantiere(x.contratto):null;const ditta=String(x.azienda||"").trim();
   const n={id:newId(),diario:x.diario===true||x.diario==="true",testo,perche:String(x.perche||"").trim(),legati:[...new Set(legati)],ditta,contratto:c?c.nome:String(x.contratto||"").trim(),polo:poli().includes(x.polo)?x.polo:(c&&c.polo)||"",creata:Date.now()};
   await save("note",n);undo.push(()=>remove("note",n.id));
   lines.push(`${n.diario?"Diario":"Ricordo"}: ${n.testo}${n.perche?" (perché "+n.perche+")":""}${[...n.legati,n.ditta,n.contratto].filter(Boolean).length?" · "+[...n.legati,n.ditta,n.contratto].filter(Boolean).join(", "):""}`);continue}
  if(x.tipo==="nuova"){const d=clean(x);
   if(d.persona){const p=trovaPersona(d.persona);if(p){d.persona=p.nome;if(p.ruolo===COLLEGA){d.con=[d.con,p.nome].filter(Boolean).join(", ");d.persona=""}else if(!d.polo&&poliDi(p).length===1)d.polo=poliDi(p)[0];if(p.ruolo===ALTRA)d.altra=p.azienda||p.nome}}
   if(d.contratto){const c=trovaCantiere(d.contratto);if(c){d.contratto=c.nome;if(!d.polo&&c.polo)d.polo=c.polo}}
   if(d.con)d.con=d.con.split(/,| e /).map(n=>n.trim()).filter(Boolean).map(n=>(trovaPersona(n)||{nome:n}).nome).join(", ");
   if(!d.cosa)continue;let altra=d.altra;delete d.altra;
   if(!altra&&!d.polo&&x.ruolo===ALTRA&&d.persona){const az=String(x.azienda||d.persona).trim();const np=await assicuraPersona(d.persona,"","",undo);if(np){const pr=vivi(people).find(z=>z.id===np.id)||np;if(pr.ruolo!==ALTRA){await save("persone",{...pr,ruolo:ALTRA,azienda:pr.azienda||az});undo.push(()=>save("persone",pr))}altra=az}}
   if(d.chi==="-")d.chi="";if(d.priorita==="-")d.priorita="";const o={persona:"",con:"",contratto:"",scadenza:"",ora:"",chi:"",...d,id:newId(),creata:Date.now(),fatta:false};if(o.chi)o.assegnata=Date.now();
   await save("richieste",o);undo.push(()=>remove("richieste",o.id));
   if(o.persona)await assicuraPersona(o.persona,o.polo,"",undo);
   if(o.contratto)await assicuraCantiere(o.contratto,o.polo,{},undo);
   lines.push(`Segnato: ${o.cosa} · ${[PRIO[o.priorita],o.chi&&"affidata a "+o.chi,o.persona||"attività mia",o.con&&"con "+o.con,o.polo,o.scadenza&&(o.tipo==="appuntamento"?"il ":"entro ")+fmt(o.scadenza),o.ora].filter(Boolean).join(" · ")}`);for(const n of [o.persona,...String(o.con||"").split(/,\s*/)].filter(Boolean)){const pp=trovaPersona(n);if(pp&&daDire(pp).length)lines.push(`Ricorda, con ${pp.nome}: ${daDire(pp).map(d=>d.testo).join("; ")}`)}}
  else{const old=vivi(items).find(i=>i.id===x.id);if(!old)continue;
   const nuovi=clean(x);const perche=nuovi.perche||"";delete nuovi.perche;if(nuovi.chi==="-")nuovi.chi="";if(nuovi.priorita==="-")nuovi.priorita="";if(nuovi.chi!==undefined&&nuovi.chi!==(old.chi||""))nuovi.assegnata=Date.now();
   const o=x.tipo==="completa"?{...old,fatta:true}:x.tipo==="modifica"?{...old,...nuovi}:null;if(!o||!o.cosa||(!o.polo&&old.polo))continue;
   const cambi=x.tipo==="completa"?["fatta"]:Object.keys(nuovi).filter(k=>nuovi[k]!==old[k]).map(k=>k==="scadenza"?"data "+(old.scadenza?fmt(old.scadenza)+" → ":"")+fmt(nuovi.scadenza):k==="ora"?"ora "+nuovi.ora:k==="chi"?(nuovi.chi?"affidata a "+nuovi.chi:"la fai tu"):k==="assegnata"?"":k==="avanzamento"?"a che punto: "+nuovi.avanzamento:k==="priorita"?"priorità: "+(PRIO[nuovi.priorita]||"normale"):k+": "+nuovi[k]).filter(Boolean);
   if(cambi.length||perche)o.storia=[...(old.storia||[]),{q:Date.now(),cosa:cambi.join(", ")||"nota",perche}].slice(-20);
   await save("richieste",o);undo.push(()=>save("richieste",old));
   lines.push(`${x.tipo==="completa"?"Fatta":"Aggiornata"}: ${o.cosa} · ${[o.chi&&"affidata a "+o.chi,o.avanzamento&&"a che punto: "+o.avanzamento,o.persona,o.polo,o.scadenza&&"entro "+fmt(o.scadenza),o.ora,perche&&"perché "+perche].filter(Boolean).join(" · ")}`)}
 }}

// ---------- Gemini ----------
// Le chiamate all'IA (più fornitori gratuiti, rotazione, consumi) sono in ia.js

// ---------- 📷 Foto: si scattano o si scelgono, l'assistente le legge e restano nello storico (solo su questo dispositivo) ----------
let fotoInAttesa=[];
function fotoDb(op,val){return new Promise((ok,ko)=>{const r=indexedDB.open("ass_foto",1);r.onupgradeneeded=()=>r.result.createObjectStore("foto",{keyPath:"id"});
 r.onerror=()=>ko(r.error);r.onsuccess=()=>{const tx=r.result.transaction("foto",op==="get"?"readonly":"readwrite");const st=tx.objectStore("foto");
  const q=op==="get"?st.get(val):op==="del"?st.delete(val):st.put(val);q.onsuccess=()=>ok(q.result);q.onerror=()=>ko(q.error)}})}
async function comprimi(file){ // lato lungo massimo 1600 px, JPEG: una foto pesa circa 200-400 KB
 const img=await createImageBitmap(file).catch(async()=>{const u=URL.createObjectURL(file);const i=new Image();i.src=u;await i.decode();return i});
 const k=Math.min(1,1600/Math.max(img.width,img.height));const c=document.createElement("canvas");c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
 c.getContext("2d").drawImage(img,0,0,c.width,c.height);const url=c.toDataURL("image/jpeg",.72);const blob=await new Promise(ok=>c.toBlob(ok,"image/jpeg",.72));
 const km=Math.min(1,320/Math.max(c.width,c.height)),m=document.createElement("canvas");m.width=Math.round(c.width*km);m.height=Math.round(c.height*km);m.getContext("2d").drawImage(c,0,0,m.width,m.height); // miniatura piccola che va anche sul PC
 return {id:newId(),url,blob,mini:m.toDataURL("image/jpeg",.6)}}
function mostraAnteprime(){const a=$("#anteprime");if(!a)return;a.replaceChildren(...fotoInAttesa.map((f,i)=>el("div",{class:"ant"},el("img",{src:f.url,alt:"foto"}),el("button",{type:"button","aria-label":"Togli foto",onclick:()=>{fotoInAttesa.splice(i,1);mostraAnteprime()}},"✕"))));
 a.hidden=!fotoInAttesa.length;$("#hint").textContent=fotoInAttesa.length?"Aggiungi a voce o scrivendo cosa fare (es. «Romolo, questi sono i compiti»), poi Invia.":$("#hint").dataset.orig||$("#hint").textContent}
function scegliFoto(){const i=el("input",{type:"file",accept:"image/*",multiple:""});i.onchange=async()=>{for(const f of [...i.files].slice(0,6)){try{fotoInAttesa.push(await comprimi(f))}catch(e){status("Non riesco ad aprire questa foto.")}}mostraAnteprime()};i.click()}
function vediFoto(src){const ov=el("div",{class:"modal foto",onclick:()=>ov.remove()},el("img",{src,alt:"foto"}));document.body.append(ov)}
async function miniatureNota(n,box){for(const [k,id] of (n.foto||[]).entries()){let u=(n.mini||[])[k]||"";try{const f=await fotoDb("get",id);if(f&&f.blob)u=URL.createObjectURL(f.blob)}catch(e){}
  if(u)box.append(el("img",{src:u,alt:"foto",onclick:e=>{e.stopPropagation();vediFoto(u)}}));else box.append(el("span",{class:"meta"},"Foto sull'altro dispositivo"))}}

let attesaRete=false;
const asciutto=t=>t.replace(/\p{Extended_Pictographic}\uFE0F?/gu,"").replace(/!+/g,".").replace(/\.{2,}/g,".").replace(/[ \t]{2,}/g," ").trim();
async function ask(){
 if(busy)return;
 const foto=fotoInAttesa.slice();const text=$("#text").value.trim()||(foto.length?"(ti mando "+(foto.length>1?foto.length+" foto":"una foto")+": leggila e segna quello che serve)":"");if(!text){status("Dimmi o scrivi qualcosa.");return}
 const out=$("#out");out.replaceChildren();
 if(ePerBuongiorno(text)&&!foto.length&&(!haIA()||!navigator.onLine)){$("#text").value="";bubble(text,true);const b=testoBuongiorno();bubble(b);say(b,()=>pulisciChat(30000));if(!speakOn)pulisciChat(30000);return}
 if(!haIA()){bubble("Mi manca almeno una chiave delle IA: incollala nel pannello Chiavi e poi premi di nuovo Invia.");pannelloChiavi();return}
 if(!navigator.onLine){bubble("Sei senza rete: ho tenuto il testo e lo invio da solo appena torna la connessione.");attesaRete=true;return}
 if(eGiornata(text))await faiDiario(today(),true);
 busy=true;$("#send").disabled=true;$("#text").value="";const bu=bubble(text,true);if(foto.length)bu.prepend(el("div",{class:"miniature"},...foto.map(f=>el("img",{src:f.url,alt:"foto"}))));status("Sto pensando…");zitto();
 const undo=[],lines=[];
 try{
  const compatto=i=>{const o={id:i.id};for(const k of FIELDS)if(i[k])o[k]=i[k];o.segnata=when(i.creata);if(i.chi&&i.assegnata)o.affidata_il=when(i.assegnata);return o};
  const list=vivi(items).filter(i=>!i.fatta).sort((a,b)=>b.creata-a.creata).slice(0,200).map(compatto);
  const fatteRecenti=vivi(items).filter(i=>i.fatta&&Date.now()-(i.agg||0)<14*864e5).slice(-30).map(i=>({id:i.id,cosa:i.cosa,persona:i.persona||undefined,polo:i.polo,fatta_il:when(i.agg)}));
  const risp=await chiediIA(`Sei l'assistente personale di un impiegato tecnico che riceve molte telefonate. Parli in italiano, dai del tu, sei asciutto e preciso come un bravo collega d'ufficio: vai dritto al punto in 1-3 frasi brevi adatte a essere lette ad alta voce (per i riepiloghi fino a 6-8 frasi). Niente saluti (mai "Buongiorno Francesco"), niente complimenti, niente frasi di cortesia ("certo", "volentieri", "perfetto", "ottima domanda", "fammi sapere"), niente punti esclamativi, niente emoji. Per confermare basta poco: "Segnato.", "Fatto.", "Spostato a giovedì."; non ripetere quello che c'è già nella riga di conferma, aggiungi solo ciò che serve (una domanda, un'urgenza collegata). Registri tu le richieste, senza chiedere conferma.
Adesso è ${new Date().toLocaleString("it-IT",{weekday:"long",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})} (oggi=${today()}).
Poli/UT validi: ${JSON.stringify(poli())}
Rubrica (persone già note): ${JSON.stringify(vivi(people).map(p=>({nome:p.nome,ruolo:p.ruolo||undefined,ditta:p.azienda||undefined,poli:poliDi(p),altri_nomi:p.alias&&p.alias.length?p.alias:undefined,da_dire:daDire(p).length?daDire(p).map(d=>d.testo):undefined})))}
Cantieri, contratti e pratiche già noti (un contratto copre un tipo di attività su un polo o una UT): ${JSON.stringify(vivi(cantieri).map(c=>({id:c.id,nome:c.nome,polo:c.polo||undefined,tipo:c.tipo||undefined,numero:c.contratto||undefined,attivita:c.attivita||undefined,inizio:c.inizio||undefined,fine:fineAttuale(c)||undefined,importo:importoAttuale(c)||undefined,rinnovi:(c.rinnovi||[]).length||undefined,stato:statoContratto(c)||undefined,speso:c.speso||undefined,percentuale_usata:percSpeso(c)??undefined})))}
Obiettivi: ${JSON.stringify(vivi(obiettivi).map(o=>({id:o.id,nome:o.nome,polo:o.polo||undefined,entro:o.fine||undefined,avanzamento:o.avanzamento+"%",raggiunto:o.fatto||undefined,fermo_da_giorni:o.fatto?undefined:fermoDa(o),ultimi:(o.agg_obiettivo||[]).slice(-3).map(a=>when(a.q)+": "+(a.testo||a.avanzamento+"%"))})))}
Magazzino (${vivi(articoli).length} articoli; qui quelli nominati e quelli sotto scorta): ${JSON.stringify([...new Set([...articoliInFrase(text),...vivi(articoli).filter(sottoScorta).slice(0,30)])].map(a=>({id:a.id,nome:a.nome,codice:a.codice||undefined,qta:Number(a.qta||0),min:a.min===""?undefined:a.min,um:a.um||undefined})))}
Richieste aperte: ${JSON.stringify(list)}
Fatte negli ultimi 14 giorni: ${JSON.stringify(fatteRecenti)}
Note e decisioni ricordate (le più recenti): ${JSON.stringify(ultime(vivi(note),40).map(n=>({id:n.id,...breveN(n)})))}
COLLEGAMENTI di ciò che è nominato nel messaggio (persone, ditte, cantieri, con tutto quello che li riguarda, anche lo storico): ${JSON.stringify(dossier(text))}
Conversazione recente: ${JSON.stringify(history.slice(-8))}
${eGiornata(text)?`GIORNATA DI OGGI (già calcolata dall'app, salvata nel diario): ${testoDiario(attivitaDelGiorno(today()))||"nessuna attività segnata"}\n`:""}${ePerBuongiorno(text)?`BUONGIORNO (già calcolato dall'app, usa questi dati): ${JSON.stringify(buongiorno())}
`:""}Nuovo messaggio (può venire da dettatura, con errori): ${JSON.stringify(text)}${foto.length?`
FOTO ALLEGATE: ${foto.length}. Sono foto di fogli, appunti, tabelle, documenti o lavagne. Leggile con molta attenzione, anche se scritte a mano: nomi di cantieri e vie, comuni, date (inizio lavori, scadenze), numeri di contratto e di PDR, tipi di gruppo (GRF1, GRF2, GRFD…), quantità, persone. In "foto_testo" scrivi una trascrizione ordinata e breve di quello che c'è (punti separati da a capo). Poi crea le azioni giuste: una "nuova" per ogni cosa da fare (affidata a chi dice l'utente, es. "Romolo, questi sono i compiti" = "chi":"Romolo" per ognuna), "cantiere" per i cantieri e i loro dati, "magazzino" per i materiali contati. Se la foto non si legge bene dillo e chiedi.`:""}
Rispondi SOLO con JSON: {"azioni":[{"tipo":"nuova"|"completa"|"modifica"|"riapri"|"elimina"|"contatto"|"cantiere"|"rinnovo"|"magazzino"|"nota"|"dadire"|"obiettivo"|"documento"|"mostra","id":"","persona":"","con":"","polo":"","tipo_data":"scadenza"|"appuntamento","cosa":"","contratto":"","scadenza":"AAAA-MM-GG","ora":"HH:MM","telefono":"","ruolo":"","azienda":"","squadra":"","nome":"","categoria":"","numero":"","attivita":"","note":"","testo":"","perche":"","oggetto":"","nome_nuovo":"","togli_polo":"","aggiorna":false,"pagina":"","cerca":"","inizio":"AAAA-MM-GG","fine":"AAAA-MM-GG","importo":"","speso":"","quantita_cambio":0,"quantita_totale":"","scorta_minima":"","codice":"","unita":"","diario":false,"chi":"","avanzamento":"","priorita":"","fatto":false,"sentito":false}],"risposta":"","domanda":false,"foto_testo":""}
Regole:
- PERSONE: una persona della Rubrica è sempre la stessa persona. Riconoscila anche se l'utente dice solo il nome ("Simone"), solo il cognome ("Rossi"), nome e cognome invertiti o storpiati dalla dettatura ("Simone Rosi"). In "persona" scrivi SEMPRE il nome completo esattamente come in Rubrica. Se la persona ha un solo polo usalo senza chiederlo. Le figure Italgas (responsabile, tecnico, focal point) hanno un solo polo: quello attuale in Rubrica. Ditte, subappaltatori, amianto e direzione lavori possono coprire più poli: se ne copre più di uno e dal messaggio non si capisce quale, salva senza polo (non chiederlo). Si può riconoscere una persona anche dalla ditta (es. "quelli di Papaleo"). Se più persone della Rubrica possono corrispondere (es. due "Simone"), chiedi quale intende (domanda:true). Se nella conversazione recente si parlava già di una persona, "lui/lei" o il solo nome si riferiscono a quella.
- Se la persona non è in Rubrica, è nuova: scrivi nome e cognome come detti (iniziali maiuscole).
- "contatto": per salvare o aggiornare una persona in rubrica senza una richiesta (es. "salva Simone Rossi del Polo Napoli, numero 333...", oppure "Coscia ora è focal point di Napoli"): persona, polo, telefono, ruolo (uno di ${JSON.stringify(RUOLI)}), azienda. Se una figura Italgas cambia polo, indica il polo nuovo: le richieste già aperte restano sul polo vecchio.
- A domande sulla rubrica (es. "chi è il focal point di Napoli?", "chi fa l'amianto in Calabria?") rispondi usando la Rubrica.
- ALTRE IMPRESE: oltre a Campania Gas (l'impresa dell'utente) ci sono altre imprese che lavorano per Italgas, con cui a volte collabora: passa loro materiale, fanno qualche cantiere deciso da Italgas. Salvale come "contatto" con ruolo "${ALTRA}", "azienda" = nome dell'impresa e "persona" = il referente se detto, altrimenti il nome dell'impresa stessa. Non serve il polo. Se il nome è incerto ("MG o MG Impianti, non ricordo") usa quello più completo e riconoscilo poi anche detto a metà. Una cosa con loro (es. "settimana prossima viene MG Impianti a ritirare il materiale") è una "nuova" con "persona" = referente o impresa, polo solo se detto, e in "cosa" metti COSA devono prendere o portare, in modo preciso (es. "Ritiro materiale MG Impianti: 10 riduttori, 50 m tubo PE 63"). Se non ha detto quale materiale, salva comunque e chiedi cosa devono ritirare (domanda:true), poi aggiorna la richiesta con "modifica". "Settimana prossima" senza giorno = scadenza venerdì della settimana prossima. Il giorno del ritiro, chiudila con "completa". Nelle azioni metti il "contatto" PRIMA della "nuova". Nella "nuova" per un'altra impresa metti anche "ruolo":"${ALTRA}" e "azienda".
- "Lazio" o "Lazio Sud" = "Polo Lazio Sud".
- POLI E UT sono gruppi distinti, ognuno con i suoi contratti: con i Poli l'impresa lavora sugli IMPIANTI (es. sostituzione dei gruppi di riduzione), con le UT (UT Caserta Nord, UT Caserta Centro) sulla MANUTENZIONE. Il riepilogo di un Polo NON include le UT. Se dal tipo di lavoro o dal contratto si capisce il gruppo, usalo; se in zona Caserta non è chiaro se è Polo Campania o una UT, salva senza polo (lo sistemerà lui).
- "cosa" è l'OGGETTO della richiesta: riscrivilo tu in modo chiaro e breve, come un titolo (es. "Foto matricole dei gruppi di misura", "Preventivo allaccio via Roma 12"), correggendo gli errori di dettatura; non copiare la frase intera. I dettagli utili (indirizzi, numeri, quantità) restano dentro "cosa".
- Se l'oggetto non è chiaro (es. "vuole quella cosa"), NON creare l'azione e chiedi di cosa si tratta.
- SOCIETÀ: ogni persona appartiene a una società: Italgas (committente: responsabili, tecnici, focal point), Campania Gas (l'impresa dell'utente e i suoi colleghi), i subappaltatori, le ditte amianto e le direzioni lavori (che controllano i lavori, con CSE e CSP). Quando aggiungi un contatto indica la società in "azienda".
- COLLEGHI: l'utente lavora per l'impresa Campania Gas. I colleghi (ruolo "${COLLEGA}" in Rubrica, a volte con una squadra) non hanno un polo fisso. Se dice "lunedì vado con Antonio al Polo Napoli", è un'attività sua: "persona" VUOTA, "con" = nome completo del collega, polo/UT e data indicati. Se nomina qualcuno che non è in Rubrica in un contesto da collega ("vado con…", "la mia squadra", "un collega"), chiedi se è un collega di Campania Gas (domanda:true); se dice di sì, crea anche un "contatto" con ruolo "${COLLEGA}" (ed eventuale squadra). Non serve tenere uscite o presenze delle squadre.
- DATE: "entro venerdì", "per domani", "scade il 10" = "tipo_data":"scadenza" (data limite). "Lunedì alle 9 vado al cantiere", "riunione giovedì alle 15", "appuntamento con…", "sopralluogo martedì" = "tipo_data":"appuntamento" (giorno fissato, con "ora" se detta). Metti sempre la data in "scadenza" (AAAA-MM-GG), calcolandola da oggi.
- ATTIVITÀ MIE: non tutto arriva da una telefonata. Se l'utente dice cose che deve fare lui (es. "devo fare la contabilità del Polo Campania", "devo contabilizzare il cantiere di via Roma", "devo fare la pratica per l'UT Caserta Nord"), crea una "nuova" con "persona" VUOTA e il polo/UT indicato.
- Compili SEMPRE tu: non chiedere mai di compilare moduli. Chiedi a voce solo ciò che manca davvero e senza cui la cosa non ha senso (quasi mai: il polo/UT non va mai chiesto), una cosa per volta. Se puoi salvare, salva.
- "nuova": per ogni cosa da annotare. Serve solo "cosa": salva SUBITO, senza chiedere niente. Il "polo" è FACOLTATIVO: mettilo solo se la cosa riguarda un Polo/UT (detto nel messaggio, es. "i documenti della Campania" = Polo Campania, preso dalla rubrica se la persona è nota, o chiaro dal contratto o dal cantiere), usando esattamente uno dei Poli/UT validi. Molte cose sono dell'UFFICIO e NON hanno polo: acquisti (toner, rotoloni di carta, cancelleria), magazzino, riunioni interne di Campania Gas, pratiche generali: lasciale senza polo e non chiederlo mai. Se il polo è incerto, salva senza polo e non chiedere.
- "completa": ha fatto una richiesta aperta (indica id). "modifica": cambia una richiesta (id e solo i campi da cambiare).
- Se non è chiaro quale richiesta intende, chiedi.
- BUONGIORNO / RIEPILOGO: se c'è il blocco BUONGIORNO, rispondi senza azioni seguendo questo ordine e saltando in silenzio le parti vuote: cose da fare subito (urgenti), cose in ritardo (di' da quanti giorni), oggi (prima gli appuntamenti con l'ora, poi le scadenze), prossimi giorni, cose ferme da tempo (da quanti giorni), obiettivi fermi, contratti in scadenza o quasi finiti come importo, articoli sotto scorta, cose da dire alle persone che senti oggi. Di' chi la fa quando è affidata a Romolo o a te. Niente saluto iniziale e niente frase finale. Se è tutto vuoto di' solo che non c'è niente in ritardo né in programma.
- ALTRI RIEPILOGHI E DOMANDE ("cosa ho oggi/domani/questa settimana?", "cosa devo a Simona?", "cosa c'è sul Polo Napoli?"): rispondi senza azioni, usando richieste aperte, date e rubrica. Ordine: prima le cose scadute, poi gli appuntamenti con l'ora, poi le scadenze, raggruppando per giorno. Di' i giorni a parole ("domani", "giovedì"), non le date in cifre; nomi brevi; niente elenchi puntati, frasi naturali da ascoltare. Se una richiesta è legata a un cantiere o a una persona, citalo. Se non c'è niente, dillo.
- MEMORIA DEL LAVORO: in "contratto" metti il cantiere, contratto o pratica a cui si riferisce la richiesta (es. "Cantiere via Roma 12 Caserta", "Contratto rinnovo rete Napoli", "Pratica allaccio Rossi"); se è già tra quelli noti usa ESATTAMENTE quel nome, riconoscendolo anche se detto a metà. Un cantiere noto ti dice anche il polo. Usa l'azione "cantiere" (nome, polo, categoria: cantiere/contratto/pratica, numero, attivita: il tipo di lavoro del contratto es. "impianti", "manutenzione", "sostituzione gruppi di riduzione", note) quando l'utente ti dà informazioni su un cantiere/contratto senza una cosa da fare.
- CAPIRE BENE: il messaggio può essere lungo, confuso o dettato male e contenere PIÙ cose da segnare: crea un'azione per ciascuna. Correggi i nomi storpiati usando Rubrica e cantieri. IL LAVORO DELL'UTENTE: la sua attività principale, con i POLI, è la sostituzione dei gruppi di riduzione: da GRF (gruppo di riduzione finale, tipi GRF1, GRF2…) a GRFD (gruppo di riduzione finale digitalizzato), cioè la digitalizzazione della rete gas. Inoltre aiuta i colleghi nella MANUTENZIONE con le UT (es. costi della sicurezza di Galliano, UT Caserta Nord, di cui sta per diventare responsabile). Gergo che devi capire: GRF, GRFD, gruppo di riduzione, PDR (punto di riconsegna, "pi di erre"), matricola del contatore, gruppo di misura (GdM), allaccio/derivazione d'utenza, presa, colonna montante, riduttore, cabina REMI, rete in bassa/media pressione, rinnovo rete, scavo e ripristino stradale, occupazione suolo pubblico/permessi comunali, sopralluogo, collaudo, prova di tenuta, as-built, contabilità/contabilizzazione, SAL (stato avanzamento lavori), consuntivo, preventivo, ODL (ordine di lavoro), verbale, DL (direzione lavori), CSE, CSP, POS, PSC, DURC, autorizzazione al subappalto, smaltimento amianto (cemento-amianto), Italgas (committente), Campania Gas (impresa dell'utente).
- COLLEGAMENTI E "SPIEGAMI": per domande su una persona, una ditta o un cantiere/contratto ("spiegami Tecnoellesse", "cosa ho in ballo con Rossi?", "a che punto è il cantiere di via Roma?", "chi segue…", "con chi ho lavorato su…") usa i COLLEGAMENTI: di' chi è (ruolo, ditta, Polo/UT), cosa è aperto e con quale scadenza, le ultime cose fatte, i cantieri e le persone collegate, e le note importanti. Breve e parlato, fino a 6-8 frasi. Se l'utente dice "lui", "loro", "quel cantiere", si riferisce a ciò di cui si parlava prima.
- IL PERCHÉ: quando l'utente dà un motivo ("rinviamo a lunedì perché manca il permesso", "l'ho chiusa perché l'ha fatta Papaleo"), mettilo in "perche" dell'azione (nuova, modifica o completa). Se dice una decisione o un fatto da ricordare senza una cosa da fare ("ricordati che con Papaleo abbiamo deciso di fare gli scavi solo la mattina perché il comune non vuole", "il contratto manutenzione Caserta scade a giugno") usa l'azione "nota": "testo" = il fatto in breve, "perche" = il motivo se detto, "persona"/"con" = persone coinvolte (nome completo da Rubrica), "azienda" = ditta, "contratto" = cantiere o contratto noto, "polo". Alle domande "perché…?", "cosa avevamo deciso con…?" rispondi usando note, perche e storia delle richieste.
- CONTRATTI: ogni Polo/UT ha uno o più contratti (a volte uno finisce e ne parte un altro, per fine gara o scadenza). Salvali con "cantiere" ("categoria":"contratto", "nome" breve e chiaro es. "Contratto manutenzione UT Caserta Nord 2025", "numero" = numero di contratto, "polo", "attivita", "inizio", "fine" AAAA-MM-GG, "importo" in euro solo cifre). Per cambiare dati di un contratto esistente usa "cantiere" con "id" e "aggiorna":true. RINNOVO (proroga di tempo o aumento di importo): azione "rinnovo" con "id" o "nome", nuova "fine" e/o nuovo "importo" complessivo, "note" se detto. Alle domande ("quando scade il contratto di Napoli?", "quali contratti scadono?", "quanto vale…") rispondi con i dati dei contratti (usa "stato", "fine", "importo").
- MAGAZZINO (gli articoli di cui si occupa l'utente: riduttori, contatori, gruppi di misura, raccordi, tubi…): "ho preso / ho tolto / ho usato 5 riduttori" = azione "magazzino" con "nome" e "quantita_cambio": -5; "sono arrivati / ho caricato 20 contatori" = "quantita_cambio": 20; "ci sono 30 raccordi" (conta fatta) = "quantita_totale": 30; "scorta minima 10" = "scorta_minima": 10; anche "codice" e "unita" (pz, m, kg) se detti. Usa il nome esatto dell'articolo se è tra quelli del Magazzino, altrimenti crea l'articolo con un nome chiaro al singolare. Alle domande ("quanti riduttori ci sono?", "cosa manca?") rispondi con i dati del Magazzino; per la lista dei mancanti puoi usare "mostra" con "pagina":"Magazzino".
- MODULI PDF (moduli tipo caricati: ${JSON.stringify(moduliNomi)}): "compila il POS per il cantiere via Roma", "prepara il verbale per Bianchi" = azione "documento" con "nome" = nome del modulo tra quelli caricati, "contratto" = cantiere, "persona", "testo" = indicazioni utili per compilarlo. L'app apre il modulo, lo fa compilare e l'utente controlla e firma. Se il modulo non c'è, dillo.
- OBIETTIVI: risultati da raggiungere entro una data, di solito per Polo/UT (es. "obiettivo: 200 GRFD sul Polo Napoli entro marzo", "chiudere la contabilità UT Caserta Nord entro giugno"). Crea o aggiorna con l'azione "obiettivo": "nome" breve e chiaro, "polo", "fine" (AAAA-MM-GG), "avanzamento" (0-100, se dice "siamo a metà" = 50, "fatti 80 su 200" = 40), "testo" = cosa è successo, "fatto":true quando è raggiunto. Ogni aggiornamento rimette in moto l'obiettivo. Alle domande "come vanno gli obiettivi?", "a che punto è…" rispondi con avanzamento, scadenza e da quanti giorni è fermo.
- CONTRATTI, QUANTO È STATO USATO: "sul contratto Napoli abbiamo contabilizzato 120 mila", "siamo a 80.000 euro" = "cantiere" con "id"/"nome", "aggiorna":true e "speso" (solo cifre, totale contabilizzato finora). Se la percentuale usata supera l'80% o il contratto scade entro 60 giorni, dillo.
- PRIORITÀ ("priorita"): "è urgente", "subito", "corre", "prima di tutto" = "subito"; "entro oggi", "oggi stesso" = "oggi" (e "scadenza" di oggi); "solo per sapere", "per conoscenza", "ti informo che" = "info" (cosa da sapere, senza niente da fare). Se non lo dice lascia vuoto. Per cambiarla usa "modifica" con "id" e "priorita" ("normale" per toglierla). Alle domande "cosa è urgente?" rispondi con quelle "subito", poi "oggi".
- DA DIRE: "quando sento Rossi ricordami di chiedergli il DURC", "la prossima volta che chiamo Papaleo devo dirgli…" = azione "dadire" con "persona" (nome completo da Rubrica) e "testo" (breve). "Gliel'ho detto", "ho chiesto a Rossi del DURC" = "dadire" con "persona", "testo" (la cosa detta, o vuoto se ha detto tutto) e "fatto":true. Quando l'utente segna una telefonata o una cosa con una persona che in Rubrica ha "da_dire", ricordagliele nella risposta. "Ho sentito Rossi" senza altro = "contatto" con "persona" e "sentito":true. Alle domande "da quanto non sento…?" rispondi con le date dei COLLEGAMENTI.
- GIORNATA: "com'è andata oggi?", "chiudi la giornata" = rispondi senza azioni con un riassunto parlato del blocco GIORNATA DI OGGI (cosa hai fatto, cosa è arrivato, cosa è cambiato), 3-6 frasi; l'app lo ha già salvato nel diario. Ogni sera l'app scrive da sola il diario della giornata.
- DIARIO: "oggi è successo…", "segna nel diario…", "oggi ho chiesto a Romolo di…" = azione "nota" con "diario":true, "testo" breve e chiaro, "persona"/"con"/"azienda"/"contratto"/"polo" collegati. Se contiene anche una cosa da fare, crea anche la "nuova". Alle domande "cosa è successo oggi / questa settimana / con X?" rispondi usando note e diario.
- A CHI È AFFIDATA ("chi"): il responsabile è SEMPRE l'utente (Francesco): gestisce lui tutto, e anche voi due, cioè te (l'assistente dell'app) e Romolo. Tu aiuti sia lui sia Romolo e tieni tutto sincronizzato e sotto controllo. "chi" dice solo a chi ha affidato l'esecuzione. Vuoto = la fa lui stesso. "Romolo" = Romolo, il suo assistente in carne e ossa a cui dà compiti ("Romolo deve fare…", "dillo a Romolo", "l'ho fatta fare a Romolo", "la sta curando Romolo"): la cosa resta dell'utente (stesso polo, persona, scadenza) ma "chi":"Romolo". "Assistente" = TU, l'assistente dell'app ("fallo tu", "occupatene tu", "ricordatelo tu"). Per riassegnare una cosa esistente usa "modifica" con "id" e "chi" (per toglierla a Romolo "chi":"io"). Lo stato di avanzamento ("Romolo ha fatto metà", "manca il DURC", "è in attesa della firma") va in "avanzamento" con "modifica" (frase breve). Alle domande "cosa sta facendo Romolo?", "a che punto è Romolo?", "cosa deve fare Romolo questa settimana?" rispondi con le richieste aperte che hanno "chi":"Romolo" (scadenze, avanzamento, da quanto gliele hai date); "a che punto sei?", "cosa devi fare tu?" = quelle con "chi":"Assistente". Se una cosa per Romolo non ha scadenza, va bene lo stesso.
- SEI TU CHE COMANDI TUTTA L'APP: l'utente non deve mai toccare le pagine, puoi fare tutto a voce. Sposta un appuntamento o una scadenza = "modifica" (id, nuova "scadenza"/"ora", "perche" se detto). Cambia polo, persona, oggetto = "modifica". Ha fatto = "completa"; "riaprila", "non era fatta" = "riapri" (id). Cancella/togli = "elimina" con "oggetto": "richiesta"|"persona"|"cantiere"|"nota"|"obiettivo" e "id" (per persona o cantiere anche solo "nome"); chiedi conferma (domanda:true) prima di eliminare una persona o un cantiere, non per una richiesta. Persone: aggiungi o cambia ruolo, ditta, telefono, polo con "contatto"; rinomina con "nome_nuovo"; per toglierla da un polo usa "togli_polo". Cantieri e contratti: per cambiare dati esistenti usa "cantiere" con "id" (o "nome") e "aggiorna":true, "nome_nuovo" per rinominare. Note: "nota" per aggiungere, "elimina" per toglierle. Se chiede di vedere qualcosa ("aprimi il calendario", "fammi vedere la rubrica", "mostrami le cose di Papaleo") usa "mostra" con "pagina" (una di ${JSON.stringify(PAGINE)}) e, se serve, "cerca" (testo da cercare). Puoi mettere più azioni insieme.
- Non inventare dati. In "risposta" conferma cosa hai fatto e, se utile, ricorda urgenze collegate.
- Quando fai una domanda (polo, persona, oggetto o richiesta da chiarire) metti "domanda":true: l'utente ti risponderà a voce. Fai una sola domanda per volta, breve. Altrimenti "domanda":false.`,{passo:t=>status("Sto pensando… "+t),foto:foto.map(f=>f.url)});const r=risp.json;
  await apply(Array.isArray(r.azioni)?r.azioni:[],undo,lines);
  if(foto.length){fotoInAttesa=[];mostraAnteprime();const ids=[];for(const f of foto){try{await fotoDb("put",{id:f.id,blob:f.blob,creata:Date.now()});ids.push(f.id)}catch(e){console.error(e)}}
   const n={id:newId(),diario:true,foto:ids,mini:foto.map(f=>f.mini),testo:String(r.foto_testo||"").trim().split("\n")[0].slice(0,120)||("Foto del "+when(Date.now())),trascrizione:String(r.foto_testo||"").trim(),richiesta:text,legati:[],ditta:"",contratto:"",polo:"",creata:Date.now()};
   await save("note",n);undo.push(()=>remove("note",n.id));lines.push(`Foto conservata nello storico${ids.length>1?" ("+ids.length+")":""}`)}
  const a=asciutto(String(r.risposta||(lines.length?"Fatto.":"Non ho capito, me lo ripeti?")));
  history.push({utente:text+(r.foto_testo?" [nella foto: "+String(r.foto_testo).slice(0,600)+"]":"")},{assistente:a,registrato:lines});status("");
  const d=bubble([a,...lines].join("\n"));d.append(el("small",{class:"chi"},risp.fornitore+" · "+risp.modello));
  if(undo.length){const u=el("button",{onclick:async()=>{u.disabled=true;if(await safe(async()=>{while(undo.length){await undo[undo.length-1]();undo.pop()}})){u.textContent="Annullato";history.push({nota:"L'utente ha annullato l'ultima registrazione"})}else u.disabled=false}},"Annulla");d.append(u)}
  const riapri=daVoce&&apriMic&&(r.domanda===true||/\?\s*$/.test(a));
  const attesa=undo.length?20000:8000;
  say(a,riapri?()=>{if(!busy&&!listening)apriMic()}:()=>pulisciChat(attesa));if(!speakOn)pulisciChat(attesa)
 }catch(e){console.error(e);$("#text").value=text;
  if(undo.length){bubble(["Ho registrato solo in parte:",...lines].join("\n"));$("#text").value="";status("Controlla l'elenco.")}
  else if(ePerBuongiorno(text)&&!foto.length){$("#text").value="";status("");const b=testoBuongiorno();bubble(b);say(b);pulisciChat(30000)}
  else{status("");pulisciChat(30000);bubble(e.code==="chiave"?"Le chiavi delle IA non vengono accettate"+(e.dettaglio?" ("+e.dettaglio+")":"")+". Controllale nel pannello Chiavi con Prova. Il testo è rimasto qui sotto.":e.code==="limite"?"Tutte le IA hanno finito per ora le richieste gratuite o sono occupate. Il testo è rimasto qui sotto: riprova tra qualche minuto, oppure aggiungi un'altra chiave nel pannello Chiavi.":"Nessuna IA mi ha risposto adesso"+(e.dettaglio?" ("+e.dettaglio+")":"")+". Il testo è rimasto qui sotto: premi Invia per riprovare.")}}
 finally{busy=false;$("#send").disabled=false}}

// ---------- Viste ----------
// ---------- Quadro: numeri e un grafico per Polo/UT (PC da monitor, sul telefono in cima a Poli) ----------
function quadro(){const r=vivi(items),ap=r.filter(i=>!i.fatta),t=today(),now=Date.now(),W=7*864e5;
 const late=ap.filter(i=>i.scadenza&&i.scadenza<t),oggi=ap.filter(i=>i.scadenza===t),rom=ap.filter(i=>i.chi==="Romolo");
 const fatteSett=r.filter(i=>i.fatta&&now-(i.agg||0)<W).length,fattePrima=r.filter(i=>i.fatta&&now-(i.agg||0)>=W&&now-(i.agg||0)<2*W).length;
 const nuove=r.filter(i=>now-(i.creata||0)<W).length;
 const diff=(a,b,dopo)=>{const d=a-b;return d===0?"come "+dopo:(d>0?"+":"−")+Math.abs(d)+" rispetto al"+dopo.replace(/^la /,"la ")};
 const stat=(lab,num,sotto,cl)=>el("div",{class:"stat"+(cl?" "+cl:"")},el("div",{class:"lab"},lab),el("div",{class:"num"},String(num)),el("div",{class:"sotto"},sotto));
 const stats=el("div",{class:"stats"},stat("Aperte",ap.length,nuove+" nuove negli ultimi 7 giorni"),stat("In ritardo",late.length,late.length?"la più vecchia da "+Math.max(...late.map(i=>-giorniA(i.scadenza)))+" giorni":"niente in ritardo",late.length?"bad":""),
  stat("Oggi",oggi.length,oggi.filter(i=>i.tipo==="appuntamento").length+" appuntamenti"),stat("Fatte in 7 giorni",fatteSett,diff(fatteSett,fattePrima,"la settimana prima")),stat("A Romolo",rom.length,rom.filter(i=>i.scadenza&&i.scadenza<t).length+" in ritardo"));
 const gruppi=poli().map(p=>({p,n:ap.filter(i=>i.polo===p).length,l:ap.filter(i=>i.polo===p&&i.scadenza&&i.scadenza<t).length})).filter(g=>g.n);const senza=ap.filter(i=>!i.polo).length;if(senza)gruppi.push({p:"Ufficio e altro",n:senza,l:ap.filter(i=>!i.polo&&i.scadenza&&i.scadenza<t).length});
 gruppi.sort((a,b)=>b.n-a.n);const max=Math.max(1,...gruppi.map(g=>g.n));
 const grafico=el("div",{class:"graf"},el("div",{class:"gtit"},"Aperte per Polo/UT",el("span",{class:"leg"},el("i",{class:"lt"}),"in ritardo")),
  ...(gruppi.length?gruppi.map(g=>el("div",{class:"gr",onclick:()=>{$("#search").value=g.p==="Ufficio e altro"?"":g.p;tab="";vaiPagina("Scadenze");vaiAmbiente(2)}},el("span",{class:"gp"},g.p),el("span",{class:"gb"},el("i",{style:`width:${g.n/max*100}%`},el("b",{style:`width:${g.l/g.n*100}%`}))),el("span",{class:"gn"},g.l?g.n+" · "+g.l+" in ritardo":String(g.n)))):[el("div",{class:"meta"},"Nessuna richiesta aperta")]));
 const ob=vivi(obiettivi).filter(o=>!o.fatto).sort((a,b)=>(eFermo(b)-eFermo(a))||(a.fine||"9").localeCompare(b.fine||"9")).slice(0,5);
 const ctr=vivi(cantieri).map(c=>({c,d:giorniA(fineAttuale(c)),p:percSpeso(c)})).filter(x=>(x.d!=null&&x.d<=60)||(x.p||0)>=80).slice(0,5);
 const lato=el("div",{class:"lato"},
  ob.length?el("div",{},el("div",{class:"gtit"},"Obiettivi"),...ob.map(o=>el("div",{class:"ob"+(eFermo(o)?" fermo":"")},el("div",{class:"obr"},el("span",{},o.nome),el("span",{class:"gn"},o.avanzamento+"%")),el("div",{class:"barra"},el("i",{style:`width:${o.avanzamento||0}%`})),eFermo(o)?el("div",{class:"meta"},"fermo da "+fermoDa(o)+" giorni"):null))):null,
  ctr.length?el("div",{},el("div",{class:"gtit"},"Contratti da guardare"),...ctr.map(x=>el("div",{class:"meta ctr"+(x.d!=null&&x.d<0?" late":" today")},[x.c.nome,x.d!=null&&x.d<=60&&(x.d<0?"scaduto":"scade tra "+x.d+" giorni"),x.p!=null&&x.p>=80&&"usato "+x.p+"%"].filter(Boolean).join(" · ")))):null);
 return el("div",{class:"quadro"},stats,el("div",{class:"qcorpo"},grafico,lato.children.length?lato:null))}
function disegnaQuadro(){const q=$("#quadro1");if(!q||!loaded)return;if(!matchMedia("(min-width:1200px)").matches){q.replaceChildren();return}
 q.replaceChildren(el("div",{class:"qtop"},el("h2",{},"Quadro"),el("span",{class:"meta"},"aggiornato alle "+new Date().toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"}))),quadro())}
function cardObiettivo(o){const fermo=eFermo(o);const g=o.fine?giorniA(o.fine):null;
 return el("div",{class:"it obiettivo"+(o.fatto?" done":fermo?" today":"")},el("strong",{},o.nome),
  el("div",{class:"meta"},[o.polo,o.fine&&(g<0&&!o.fatto?"scaduto il ":"entro il ")+fmt(o.fine),o.fatto?"raggiunto":fermo?"fermo da "+fermoDa(o)+" giorni":"ultimo aggiornamento "+fa(ultimoAgg(o))].filter(Boolean).join(" · ")),
  el("div",{class:"barra"},el("i",{style:`width:${o.avanzamento||0}%`})),el("div",{class:"meta num"},(o.avanzamento||0)+"%"),
  ...(o.agg_obiettivo||[]).slice(-2).reverse().filter(a=>a.testo).map(a=>el("div",{class:"meta perche"},when(a.q).split(",")[0]+": "+a.testo)),
  el("div",{class:"row"},el("button",{onclick:()=>formObiettivo(o)},"Aggiorna")))}
function formObiettivo(o){const ov=el("div",{class:"modal",onclick:e=>{if(e.target===ov)ov.remove()}});
 const nome=el("input",{type:"text",placeholder:"Es. 200 GRFD Polo Napoli"});nome.value=o.nome||"";const polo=el("select",{},el("option",{value:""},"Scegli…"),...poli().map(p=>el("option",{value:p},p)));polo.value=o.polo||"";
 const fin=el("input",{type:"date"});fin.value=o.fine||"";const av=el("input",{type:"number",min:"0",max:"100",inputmode:"numeric"});av.value=o.avanzamento||0;const tx=el("input",{type:"text",placeholder:"Cosa è successo (facoltativo)"});
 let sure=false;const del=o.id?el("button",{type:"button",onclick:async()=>{if(!sure){sure=true;del.textContent="Confermi?";return}await safe(()=>remove("obiettivi",o.id));ov.remove()}},"Togli"):null;
 const f=el("form",{class:"box"},el("strong",{},o.id?"Aggiorna obiettivo":"Nuovo obiettivo"),el("label",{},"Obiettivo",nome),el("label",{},"Polo/UT",polo),el("div",{class:"row"},el("label",{},"Entro il",fin),el("label",{},"A che punto (%)",av)),el("label",{},"Novità",tx),
  el("div",{class:"row"},el("button",{class:"pri",type:"submit"},"Salva"),el("button",{type:"button",onclick:()=>ov.remove()},"Annulla"),del));
 f.onsubmit=async e=>{e.preventDefault();const n=nome.value.trim();if(!n)return;const a=Math.max(0,Math.min(100,Number(av.value)||0));
  const nuovo={fatto:false,agg_obiettivo:[],creata:Date.now(),...o,id:o.id||newId(),nome:n,polo:polo.value,fine:fin.value,avanzamento:a};nuovo.fatto=a>=100;
  if(o.id)nuovo.agg_obiettivo=[...(o.agg_obiettivo||[]),{q:Date.now(),avanzamento:a,testo:tx.value.trim()}].slice(-30);
  await safe(()=>save("obiettivi",nuovo));ov.remove()};
 ov.append(f);document.body.append(ov)}
let moduliNomi=[];const aggiornaModuli=async()=>{if(typeof nomiModuli==="function")moduliNomi=await nomiModuli()};
function vistaCantieri(v,q,tutte){
 const mb=el("div",{class:"moduli"});setTimeout(()=>{if(tab!=="Cantieri"||v.querySelector(".moduli"))return;v.append(mb);vistaModuli(mb);aggiornaModuli()},0);
 const ob=vivi(obiettivi).filter(o=>!q||norm([o.nome,o.polo].join(" ")).includes(q)).sort((a,b)=>(a.fatto-b.fatto)||(eFermo(b)-eFermo(a))||(a.fine||"9").localeCompare(b.fine||"9"));
 v.append(el("h2",{},"Obiettivi"),ob.length?el("div",{class:"grid"},...ob.map(cardObiettivo)):el("p",{class:"note"},"Nessun obiettivo. Di' per esempio: «obiettivo 200 GRFD sul Polo Napoli entro marzo»."),
  el("div",{class:"row"},el("button",{onclick:()=>formObiettivo({})},"Aggiungi obiettivo")),el("h2",{},"Contratti e cantieri"));
 const l=vivi(cantieri).filter(c=>!q||norm([c.nome,c.polo,c.tipo,c.contratto,c.note].join(" ")).includes(q));
 v.append(el("div",{class:"row"},el("button",{class:"pri",onclick:()=>formCantiere({id:newId(),nome:"",tipo:"contratto"})},"Aggiungi contratto / cantiere")),el("p",{class:"note"},"Si aggiungono anche da soli quando li nomini. Ogni contratto è legato a un Polo o a una UT e a un tipo di attività."));
 if(!l.length)return;
 const gruppi=[...new Set(l.map(c=>c.polo||""))].sort((a,b)=>(poli().indexOf(a)+99)%999-(poli().indexOf(b)+99)%999);
 v.append(el("div",{class:"grid"},...gruppi.map(p=>el("div",{},el("h2",{},p||"Polo/UT non indicato"),...l.filter(c=>(c.polo||"")===p).sort((a,b)=>a.nome.localeCompare(b.nome)).map(c=>{
  const aperte=tutte.filter(i=>!i.fatta&&i.contratto===c.nome).length;
  const st=statoContratto(c);
  return el("div",{class:"it"+(st.startsWith("SCADUTO")?" late":/scade/.test(st)||(percSpeso(c)||0)>=80?" today":"")},el("strong",{},c.nome),el("div",{class:"meta"},[c.tipo,c.attivita,c.contratto&&"n. "+c.contratto,aperte+" aperte"].filter(Boolean).join(" · ")),
   (st||importoAttuale(c))?el("div",{class:"meta"},[c.inizio&&"dal "+fmt(c.inizio),st,importoAttuale(c)&&euro(importoAttuale(c)),percSpeso(c)!=null&&"usato "+percSpeso(c)+"%",(c.rinnovi||[]).length&&(c.rinnovi.length+(c.rinnovi.length>1?" rinnovi":" rinnovo"))].filter(Boolean).join(" · ")):null,c.note?el("div",{class:"meta"},c.note):null,...(()=>{const g=collegamentiCantiere(c);return [g.persone.length?el("div",{class:"meta"},"Persone: "+g.persone.slice(0,5).join(", ")):null,...ultime(g.note,2).map(n=>el("div",{class:"meta perche"},n.testo+(n.perche?" — perché "+n.perche:"")))]})(),
   el("div",{class:"row"},el("button",{onclick:()=>{$("#search").value=c.nome;tab="Cronologia";render()}},"Richieste"),el("button",{onclick:()=>formCantiere(c)},"Modifica")))})))))}
function vistaMagazzino(v,q){
 const l=vivi(articoli).filter(a=>!q||norm([a.nome,a.codice,...(a.alias||[])].join(" ")).includes(q)).sort((a,b)=>(sottoScorta(b)-sottoScorta(a))||a.nome.localeCompare(b.nome));
 const nm=vivi(articoli).filter(sottoScorta).length;
 v.append(el("div",{class:"row"},el("button",{class:"pri",onclick:()=>formArticolo({})},"Aggiungi articolo"),el("button",{onclick:mandaMancanti},`Manda i mancanti${nm?" ("+nm+")":""}`)),
  el("p",{class:"note"},"Anche a voce: «ho preso 5 riduttori», «sono arrivati 20 contatori», «quanti raccordi ci sono?»."));
 if(!l.length)return v.append(el("p",{class:"note"},q?"Nessun articolo trovato.":"Nessun articolo ancora: aggiungili a voce man mano che li usi."));
 const passo=async(a,d)=>{const n={...a,qta:Number(a.qta||0)+d,mov:[...(a.mov||[]),{q:Date.now(),d,tot:Number(a.qta||0)+d,perche:"a mano"}].slice(-30)};await safe(()=>save("articoli",n))};
 v.append(el("div",{class:"grid"},...l.map(a=>el("div",{class:"it art"+(sottoScorta(a)?" late":"")},
  el("div",{class:"artrow"},el("div",{class:"nm",onclick:()=>formArticolo(a)},el("strong",{},a.nome),el("div",{class:"meta"},[a.codice,a.min!==""&&a.min!=null&&"minimo "+a.min,sottoScorta(a)&&"da riordinare"].filter(Boolean).join(" · ")||"Tocca per i dettagli")),
   el("div",{class:"qta"},el("button",{onclick:()=>passo(a,-1),"aria-label":"Togli uno"},"−"),el("b",{},String(a.qta||0)+(a.um?" "+a.um:"")),el("button",{onclick:()=>passo(a,1),"aria-label":"Aggiungi uno"},"+")))))))}
function formArticolo(a){
 const ov=el("div",{class:"modal",onclick:e=>{if(e.target===ov)ov.remove()}});
 const inp=(v,t="text",ph="")=>{const i=el("input",{type:t,placeholder:ph});i.value=v??"";return i};
 const nome=inp(a.nome),cod=inp(a.codice,"text","Facoltativo"),qta=inp(a.qta??0,"number"),min=inp(a.min??"","number","Facoltativa"),um=inp(a.um,"text","pz, m, kg"),alias=inp((a.alias||[]).join(", "),"text","Es. riduttore FE10");
 let sure=false;const del=el("button",{type:"button",onclick:async()=>{if(!sure){sure=true;del.textContent="Confermi?";return}await safe(()=>remove("articoli",a.id));ov.remove()}},"Togli");
 const mov=(a.mov||[]).slice(-6).reverse().map(m=>el("div",{class:"meta"},`${when(m.q)}: ${m.d>0?"+":""}${m.d} → ${m.tot}${m.perche?" · "+m.perche:""}`));
 const f=el("form",{class:"box"},el("strong",{},a.id?"Articolo":"Nuovo articolo"),el("label",{},"Nome",nome),el("label",{},"Codice",cod),el("div",{class:"row"},el("label",{},"Quantità",qta),el("label",{},"Scorta minima",min),el("label",{},"Unità",um)),el("label",{},"Altri nomi con cui lo chiami",alias),
  mov.length?el("div",{},el("div",{class:"tit"},"Ultimi movimenti"),...mov):null,
  el("div",{class:"row"},el("button",{class:"pri",type:"submit"},"Salva"),el("button",{type:"button",onclick:()=>ov.remove()},"Annulla"),a.id?del:null));
 f.onsubmit=async e=>{e.preventDefault();const n=nome.value.trim();if(!n)return;const q=Number(qta.value||0);
  const o={...a,id:a.id||newId(),nome:n,codice:cod.value.trim(),qta:q,min:min.value===""?"":Number(min.value),um:um.value.trim(),alias:alias.value.split(",").map(x=>x.trim()).filter(Boolean)};
  if(q!==Number(a.qta||0))o.mov=[...(a.mov||[]),{q:Date.now(),d:q-Number(a.qta||0),tot:q,perche:"a mano"}].slice(-30);
  await safe(()=>save("articoli",o));ov.remove()};
 ov.append(f);document.body.append(ov)}
function formCantiere(c){
 const ov=el("div",{class:"modal",onclick:e=>{if(e.target===ov)ov.remove()}});
 const nome=el("input",{type:"text"});nome.value=c.nome;const num=el("input",{type:"text"});num.value=c.contratto||"";const note=el("input",{type:"text"});note.value=c.note||"";const att=el("input",{type:"text",placeholder:"Es. impianti, manutenzione, sostituzione gruppi di riduzione"});att.value=c.attivita||"";
 const ini=el("input",{type:"date"});ini.value=c.inizio||"";const fin=el("input",{type:"date"});fin.value=c.fine||"";const imp=el("input",{type:"text",inputmode:"decimal",placeholder:"Es. 250000"});imp.value=c.importo||"";const spe=el("input",{type:"text",inputmode:"decimal",placeholder:"Contabilizzato finora"});spe.value=c.speso||"";
 const rinn=el("div",{},...(c.rinnovi||[]).map(r=>el("div",{class:"meta"},`Rinnovo del ${when(r.q)}: ${[r.fine&&"fino al "+fmt(r.fine),r.importo&&euro(r.importo),r.nota].filter(Boolean).join(" · ")}`)));
 const tipo=el("select",{},...["","Cantiere","Contratto","Pratica"].map(t=>el("option",{value:t.toLowerCase()},t||"Scegli…")));tipo.value=(c.tipo||"").toLowerCase();
 const polo=el("select",{},el("option",{value:""},"Scegli…"),...poli().map(p=>el("option",{value:p},p)));polo.value=c.polo||"";
 let sure=false;const del=el("button",{type:"button",onclick:async()=>{if(!sure){sure=true;del.textContent="Confermi?";return}await safe(()=>remove("cantieri",c.id));ov.remove()}},"Togli");
 const f=el("form",{class:"box"},el("strong",{},"Cantiere / contratto / pratica"),el("label",{},"Nome",nome),el("label",{},"Tipo",tipo),el("label",{},"Polo/UT",polo),el("label",{},"Tipo di attività",att),el("label",{},"Numero contratto o pratica",num),el("div",{class:"row"},el("label",{},"Inizio",ini),el("label",{},"Fine",fin)),el("div",{class:"row"},el("label",{},"Importo (€)",imp),el("label",{},"Usato finora (€)",spe)),rinn,el("label",{},"Note",note),
  el("div",{class:"row"},el("button",{class:"pri",type:"submit"},"Salva"),el("button",{type:"button",onclick:()=>ov.remove()},"Annulla"),del));
 f.onsubmit=async e=>{e.preventDefault();const n=nome.value.trim();if(!n)return;
  await safe(async()=>{await save("cantieri",{...c,nome:n,tipo:tipo.value,polo:polo.value,contratto:num.value.trim(),attivita:att.value.trim(),note:note.value.trim(),inizio:ini.value,fine:fin.value,importo:imp.value.trim(),speso:spe.value.trim()});
   if(n!==c.nome)for(const i of vivi(items).filter(i=>i.contratto===c.nome))await save("richieste",{...i,contratto:n})});ov.remove()};
 ov.append(f);document.body.append(ov)}
const giorno=s=>new Date(s+"T12:00").toLocaleDateString("it-IT",{weekday:"short",day:"2-digit",month:"2-digit"});
// ---------- Calendario (mese o settimana, puntini sui giorni) ----------
let calVista="mese",calRif=new Date(),calSel=today(),calRomolo=false;
// Cose fatte da Romolo (premendo Fatto nella sua app o nella notifica) e quando
const fattoDaRomolo=i=>i.fatta&&i.chi==="Romolo"&&(i.fattaDa==="Romolo"||i.avanzamento==="fatta da Romolo");
const quandoFatto=i=>i.fattaIl||((i.storia||[]).filter(x=>x.cosa==="Romolo ha premuto Fatto").pop()||{}).q||i.agg||i.creata;
function calendario(v,lista){
 const rom=calRomolo;if(rom)lista=vivi(items).filter(fattoDaRomolo);const giornoDi=i=>rom?iso(new Date(quandoFatto(i))):i.scadenza,oraDi=i=>rom?new Date(quandoFatto(i)).toTimeString().slice(0,5):i.ora||"99";
 const perGiorno={};for(const i of lista)(perGiorno[giornoDi(i)]=perGiorno[giornoDi(i)]||[]).push(i);
 const mese=calVista==="mese";const d0=new Date(calRif.getFullYear(),calRif.getMonth(),calRif.getDate());
 let inizio,giorni;
 if(mese){const primo=new Date(d0.getFullYear(),d0.getMonth(),1);inizio=new Date(primo);inizio.setDate(1-((primo.getDay()+6)%7));giorni=42}
 else{inizio=new Date(d0);inizio.setDate(d0.getDate()-((d0.getDay()+6)%7));giorni=7}
 const sposta=n=>{if(mese)calRif=new Date(d0.getFullYear(),d0.getMonth()+n,1);else{calRif=new Date(d0);calRif.setDate(d0.getDate()+7*n)}render()};
 const titolo=mese?d0.toLocaleDateString("it-IT",{month:"long",year:"numeric"}):"Settimana dal "+inizio.toLocaleDateString("it-IT",{day:"2-digit",month:"long"});
 v.append(el("div",{class:"calbar"},el("button",{onclick:()=>sposta(-1),"aria-label":"Precedente"},"‹"),el("strong",{},titolo),el("button",{onclick:()=>sposta(1),"aria-label":"Successivo"},"›")),
  el("div",{class:"row"},el("button",{class:mese?"sel":"",onclick:()=>{calVista="mese";render()}},"Mese"),el("button",{class:mese?"":"sel",onclick:()=>{calVista="settimana";render()}},"Settimana"),el("button",{onclick:()=>{calRif=new Date();calSel=today();render()}},"Oggi"),el("button",{class:rom?"sel":"",onclick:()=>{calRomolo=!calRomolo;render()}},"Fatti da Romolo")));
 const g=el("div",{class:"cal"+(mese?"":" sett")},...["Lun","Mar","Mer","Gio","Ven","Sab","Dom"].map(n=>el("div",{class:"dow"},n)));
 for(let k=0;k<giorni;k++){const d=new Date(inizio);d.setDate(inizio.getDate()+k);const s=iso(d);const l=(perGiorno[s]||[]).filter(i=>rom||!i.fatta);
  const cella=el("div",{class:"gg"+(s===today()?" oggi":"")+(s===calSel?" scelto":"")+(mese&&d.getMonth()!==d0.getMonth()?" fuori":""),onclick:()=>{calSel=s;render()}},el("div",{class:"num"},mese?String(d.getDate()):d.toLocaleDateString("it-IT",{weekday:"long",day:"numeric",month:"short"})));
  if(mese){const p=el("div",{class:"punti"});for(const i of l.slice(0,4))p.append(el("span",{class:"pt "+(rom?"fat":i.tipo==="appuntamento"?"app":"sca")}));cella.append(p)}
  else{for(const i of l.sort((a,b)=>oraDi(a).localeCompare(oraDi(b))))cella.append(el("div",{class:"ev "+(rom?"fat":i.tipo==="appuntamento"?"app":"sca")},(rom?oraDi(i)+" · ":i.ora?i.ora+" · ":"")+i.cosa+(i.polo?" · "+i.polo.replace(/^Polo /,""):"")));if(!l.length)cella.append(el("div",{class:"vuoto"},"—"))}
  g.append(cella)}
 v.append(g,rom?el("p",{class:"note"},el("span",{class:"pt fat"})," fatto da Romolo (giorno in cui ha premuto Fatto)"):el("p",{class:"note"},el("span",{class:"pt app"})," appuntamento   ",el("span",{class:"pt sca"})," scadenza"));
 const sel=(perGiorno[calSel]||[]).sort((a,b)=>oraDi(a).localeCompare(oraDi(b)));
 v.append(el("h2",{},new Date(calSel+"T12:00").toLocaleDateString("it-IT",{weekday:"long",day:"numeric",month:"long"})),sel.length?el("div",{class:"grid"},...sel.map(i=>{const c=card(i);if(rom)c.prepend(el("div",{class:"meta"},"Fatto da Romolo alle "+oraDi(i)));return c})):el("p",{class:"note"},rom?"Romolo non ha segnato niente in questo giorno.":"Niente in questo giorno."))}
// "Chi la fa": un pallino nell'angolo della scheda (🙋 io, 👤 Romolo, 🤖 assistente). Al tocco si apre un mini menu e si sceglie.
// Francesco resta sempre il responsabile.
const CHI_ICO={"":()=>"F","Romolo":()=>"R","Assistente":()=>ico("bot")},CHI_NOME={"":"Io","Romolo":"Romolo","Assistente":"Assistente"};
function selettoreChi(i){const att=i.chi||"";const w=el("div",{class:"chiw"});
 const b=el("button",{type:"button",class:"chib chib-"+(norm(att)||"io"),title:"Chi la fa: "+CHI_NOME[att],"aria-label":"Chi la fa: "+CHI_NOME[att]+". Tocca per cambiare",onclick:e=>{e.stopPropagation();
  const aperto=w.querySelector(".chim");document.querySelectorAll(".chim").forEach(m=>m.remove());if(aperto)return;
  const m=el("div",{class:"chim",role:"menu"});
  for(const v of ["","Romolo","Assistente"])m.append(el("button",{type:"button",class:v===att?"on":"",role:"menuitem",onclick:ev=>{ev.stopPropagation();m.remove();if(v===att)return;
   safe(()=>save("richieste",{...i,chi:v,assegnata:Date.now(),storia:[...(i.storia||[]),{q:Date.now(),cosa:v==="Assistente"?"affidata all'assistente":v?"affidata a "+v:"ripresa da me",perche:""}].slice(-20)}));
   status(`Spostata a ${v==="Assistente"?"l'assistente":v||"te"}: ${i.cosa}`)}},el("span",{class:"chiav chib-"+(norm(v)||"io")},CHI_ICO[v]()),CHI_NOME[v]));
  w.append(m);setTimeout(()=>document.addEventListener("click",()=>m.remove(),{once:true}),0)}},CHI_ICO[att]());
 w.append(b);return w}
function card(i){
 const cls=i.fatta?"done":i.scadenza&&i.scadenza<today()?"late":i.scadenza===today()?"today":"";
 const app=i.tipo==="appuntamento";const due=i.scadenza?(app?(cls==="today"?"Oggi, ":"")+giorno(i.scadenza):(cls==="late"?"Scaduta il ":cls==="today"?"Oggi, ":"Entro il ")+fmt(i.scadenza))+(i.ora?" "+i.ora:""):"Senza scadenza";
 const c=el("div",{class:"it "+cls+(i.chi?" chi-"+norm(i.chi):"")},el("div",{},!i.fatta&&PRIO[i.priorita]?el("span",{class:"chip prio "+i.priorita},PRIO[i.priorita]):null,i.chi&&i.fatta?el("span",{class:"chip chi"},i.chi==="Romolo"?"Fatta da Romolo":"Fatta dall'assistente"):null,el("strong",{},i.cosa)),
  i.avanzamento?el("div",{class:"meta avz"},"A che punto: "+i.avanzamento):null,el("div",{class:"meta"},[i.persona||"Attività mia",i.con&&"con "+i.con,i.polo,i.contratto].filter(Boolean).join(" · ")),el("div",{class:"meta"},`${due} · segnata il ${when(i.creata)}`),
  i.perche?el("div",{class:"meta perche"},"Perché: "+i.perche):null,
  i.storia&&i.storia.length?el("div",{class:"meta perche"},i.storia.slice(-2).map(x=>when(x.q)+": "+x.cosa+(x.perche?" — perché "+x.perche:"")).join(" · ")):null);
 if(!i.fatta)c.prepend(selettoreChi(i));
 let sure=false;const del=el("button",{onclick:()=>{if(!sure){sure=true;del.textContent="Confermi?";return}safe(()=>remove("richieste",i.id))}},"Elimina");
 c.append(el("div",{class:"row"},el("button",{onclick:()=>safe(()=>save("richieste",i.fatta?{...i,fatta:false,fattaDa:"",fattaIl:0,avanzamento:i.avanzamento==="fatta da Romolo"?"":i.avanzamento}:{...i,fatta:true}))},i.fatta?"Riapri":"Fatta"),el("button",{onclick:()=>{$("#out").replaceChildren(form(i,"Modifica"));vaiAmbiente(1);setTimeout(()=>{const cv=$("#conv");cv.scrollTo({top:$("#out").offsetTop-cv.offsetTop-8,behavior:"smooth"})},350)}},"Modifica"),del));
 return c}
function cardNota(n){const chi=[...(n.legati||[]),n.ditta,n.contratto,n.polo].filter(Boolean).join(" · ");
 const c=el("div",{class:"it nota"},el("div",{},el("strong",{class:"conico"},ico(n.foto&&n.foto.length?"camera":n.diario?"book":"note"),n.testo)),
  n.foto&&n.foto.length?(()=>{const b=el("div",{class:"miniature"});miniatureNota(n,b);return b})():null,
  n.trascrizione?el("details",{class:"trasc"},el("summary",{},n.auto?"Dettagli della giornata":"Cosa c'è scritto"),el("div",{class:"meta",style:"white-space:pre-wrap"},n.trascrizione)):null,n.perche?el("div",{class:"meta perche"},"Perché: "+n.perche):null,el("div",{class:"meta"},[chi,"il "+when(n.creata)].filter(Boolean).join(" · ")));
 let sure=false;const del=el("button",{onclick:()=>{if(!sure){sure=true;del.textContent="Confermi?";return}safe(()=>remove("note",n.id))}},"Elimina");c.append(el("div",{class:"row"},del));return c}
const key=i=>({subito:"0",oggi:"1",info:"3"}[i.priorita]||"2")+(i.scadenza||"9999")+(i.ora||"99");
// Icone semplici disegnate a linee per la barra in basso
const svg=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONE={Scadenze:svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),Calendario:svg('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>'),
 Poli:svg('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),Cantieri:svg('<path d="M3 20h18M5 20V10l7-5 7 5v10M9 20v-5h6v5"/>'),
 Cronologia:svg('<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/><path d="M12 8v4l2.5 2"/>'),Rubrica:svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .7 3.2 2.6 3.5 5.5"/>'),
 Magazzino:svg('<path d="M3 9l9-5 9 5v11H3z"/><path d="M7 20v-7h10v7M7 16h10"/>'),
 Fatte:svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/>')};
let filtroChi="tutte";
function render(){
 const tp=$("#titpag");if(tp)tp.textContent=tab;const pl=$("#pallini");if(pl)pl.innerHTML=PAGINE.map(p=>`<i class="${p===tab?"on":""}"></i>`).join("");
 const og=$("#oggi");if(og)og.textContent=new Date().toLocaleDateString("it-IT",{weekday:"long",day:"numeric",month:"long"});
 const nav=$("#nav");nav.replaceChildren(...PAGINE.map(n=>{const b=el("button",{class:n===tab?"sel":"",onclick:()=>vaiPagina(n)});b.innerHTML=ICONE[n]||"";b.append(n);return b}));
 if(!loaded)return;
 disegnaQuadro();
 const tutte=vivi(items),pers=vivi(people);
 const q=norm($("#search").value);const match=i=>!q||norm([i.persona,i.con,i.polo,i.cosa,i.contratto].join(" ")).includes(q);
 const open=tutte.filter(i=>!i.fatta&&match(i));const v=$("#view");v.replaceChildren();
 const empty=m=>v.append(el("p",{class:"note"},m));
 if(tab==="Calendario")return calendario(v,tutte.filter(i=>i.scadenza&&match(i)));
 if(tab==="Cantieri")return vistaCantieri(v,q,tutte);
 if(tab==="Magazzino")return vistaMagazzino(v,q);
 if(tab==="Scadenze"){if(!open.length)return empty("Nessuna richiesta aperta.");
  const quante=f=>open.filter(i=>f==="tutte"||(f==="mie"?!i.chi:i.chi===f)).length;
  v.append(el("div",{class:"filtri"},...[["tutte","Tutte"],["mie","Le faccio io"],["Romolo","Romolo"],["Assistente","Assistente"]].map(([f,t])=>el("button",{class:filtroChi===f?"on":"",onclick:()=>{filtroChi=f;render()}},`${t} ${quante(f)}`))));
  const l=open.filter(i=>filtroChi==="tutte"||(filtroChi==="mie"?!i.chi:i.chi===filtroChi));
  if(!l.length)return empty(filtroChi==="Romolo"?"Niente affidato a Romolo. Di' per esempio: «Romolo deve fare il POS per via Europa a Caivano».":filtroChi==="Assistente"?"Niente affidato all'assistente.":"Niente qui.");
  v.append(el("h2",{},`${l.length} aperte, prima le più urgenti`),el("div",{class:"grid"},...l.sort((a,b)=>key(a).localeCompare(key(b))).map(card)))}
 else if(tab==="Poli"){v.append(el("div",{class:"quadro-poli"},quadro()));v.append(el("div",{class:"grid"},...soloPoli().map(p=>{const l=open.filter(i=>poloDi(i.polo)===p).sort((a,b)=>a.creata-b.creata);const ut=utDi(p);
  const ctr=contrattiDi(p);return el("div",{},el("h2",{},p,el("span",{class:"conta"},String(l.length))),...ctr.map(c=>el("div",{class:"meta ctr"+(statoContratto(c).startsWith("SCADUTO")?" late":/scade/.test(statoContratto(c))?" today":"")},[c.contratto?"n. "+c.contratto:c.nome,c.attivita,statoContratto(c)].filter(Boolean).join(" · "))),...(ut.length?[...l.filter(i=>i.polo===p).map(card),...ut.flatMap(u=>{const lu=l.filter(i=>i.polo===u);return lu.length?[el("div",{class:"tit"},u),...lu.map(card)]:[]})]:l.map(card)))}),...(()=>{const l=open.filter(i=>!i.polo).sort((a,b)=>key(a).localeCompare(key(b)));return l.length?[el("div",{},el("h2",{},`Ufficio, magazzino e altre imprese (${l.length})`),...l.map(card))]:[]})()))}
 else if(tab==="Cronologia"||tab==="Fatte"){const l=tutte.filter(i=>match(i)&&(tab==="Cronologia"||i.fatta));
  const nt=tab==="Cronologia"?vivi(note).filter(n=>!q||norm([n.testo,n.perche,...(n.legati||[]),n.ditta,n.contratto,n.polo].join(" ")).includes(q)):[];
  const tutto=[...l.map(i=>({t:i.creata,e:card(i)})),...nt.map(n=>({t:n.creata,e:cardNota(n)}))].sort((a,b)=>b.t-a.t);
  if(!tutto.length)return empty("Ancora niente qui.");v.append(el("div",{class:"grid"},...tutto.map(x=>x.e)))}
 else{const l=pers.filter(p=>!q||norm([p.nome,p.ruolo,p.azienda,...poliDi(p),...(p.alias||[])].join(" ")).includes(q));
  v.append(el("div",{class:"row"},el("button",{class:"pri",onclick:()=>scheda({})},"Aggiungi contatto")),
   el("p",{class:"note"},"Tocca un nome per aprire la sua scheda. Per spostare una figura Italgas tieni premuto ⠿ e trascinala su un altro polo: le richieste già aperte restano sul vecchio polo."));
  if(!pers.length)return empty("La rubrica si riempie da sola quando salvi una richiesta, oppure aggiungi i contatti a mano.");
  const colleghi=l.filter(x=>x.ruolo===COLLEGA);const imprese=l.filter(x=>x.ruolo===ALTRA);const altriL=l.filter(x=>x.ruolo!==COLLEGA&&x.ruolo!==ALTRA);
  const inCol=(x,p)=>poliDi(x).some(z=>poloDi(z)===p);
  const colonne=[...soloPoli(),""].filter(p=>p?(!q||altriL.some(x=>inCol(x,p))):altriL.some(x=>!poliDi(x).length));
  const org=el("div",{class:"org"});
  for(const p of colonne){
   const qui=altriL.filter(x=>p?inCol(x,p):!poliDi(x).length);
   const col=el("div",{class:"col","data-polo":p},el("h3",{},p||"Polo non indicato"));
   for(const [titolo,ruoli] of SEZIONI){const g=qui.filter(x=>ruoli.includes(x.ruolo||"")).sort((a,b)=>ruoli.indexOf(a.ruolo||"")-ruoli.indexOf(b.ruolo||"")||a.nome.localeCompare(b.nome));
    col.append(el("div",{class:"sez"},el("div",{class:"tit"},titolo),...(g.length?perSocieta(g,ruoli,p,tutte):[el("div",{class:"vuoto"},"—")])))}
   if(p)col.append(el("button",{class:"piu",onclick:()=>scheda({poli:[p],polo:p})},"+ Aggiungi persona"));
   org.append(col)}
  if(!q||colleghi.length){ // gruppo a parte: i colleghi della mia impresa, divisi per squadra
   const cg=el("div",{class:"col cg"},el("h3",{},"Campania Gas"));const sq=[...new Set(colleghi.map(x=>x.squadra||""))].sort((a,b)=>(a===""?1:0)-(b===""?1:0)||a.localeCompare(b));
   if(!colleghi.length)cg.append(el("div",{class:"vuoto"},"I colleghi si aggiungono da soli quando li nomini, oppure con Aggiungi contatto."));
   for(const s of sq)cg.append(el("div",{class:"sez"},el("div",{class:"tit"},s?"Squadra "+s:(sq.length>1?"Senza squadra":"Colleghi")),...colleghi.filter(x=>(x.squadra||"")===s).sort((a,b)=>a.nome.localeCompare(b.nome)).map(x=>riga(x,"",tutte))));
   org.append(cg)}
  if(!q||imprese.length){ // altre imprese Italgas: una per ditta con i suoi referenti
   const ai=el("div",{class:"col cg"},el("h3",{},"Altre imprese"));
   ai.append(...(imprese.length?perSocieta(imprese,[ALTRA],"",tutte):[el("div",{class:"vuoto"},"Dimmi per esempio: «settimana prossima viene MG Impianti a ritirare 10 riduttori, il referente è Mario».")]));
   ai.append(el("button",{class:"piu",onclick:()=>scheda({ruolo:ALTRA})},"+ Aggiungi impresa"));org.append(ai)}
  // sul telefono: barra con i nomi dei gruppi, si tocca per andare alla colonna
  const cols=[...org.children];const tabs=el("div",{class:"org-tabs"});
  const bt=cols.map((c,i)=>el("button",{onclick:()=>vaiCol(org,i)},(c.querySelector("h3")||{}).textContent||""));tabs.append(...bt);
  const segna=()=>{const i=colCorrente(org);if(i===orgIdx&&bt[i]&&bt[i].classList.contains("on"))return;orgIdx=i;bt.forEach((b,k)=>b.classList.toggle("on",k===i));const b=bt[i];if(b)tabs.scrollTo({left:b.offsetLeft-tabs.clientWidth/2+b.offsetWidth/2,behavior:"smooth"})};
  org.addEventListener("scroll",()=>requestAnimationFrame(segna),{passive:true});
  v.append(tabs,org);
  const ultimo=Math.min(orgIdx,cols.length-1);if(ultimo>0&&cols[ultimo])org.scrollLeft=cols[ultimo].offsetLeft-org.offsetLeft;orgIdx=-1;segna()}
}
// Sezioni di ogni colonna, nell'ordine dell'organigramma
const SEZIONI=[["Responsabile",["Responsabile Italgas"]],["Tecnici",["Tecnico Italgas"]],["Focal point",["Focal point Italgas"]],["Subappaltatore",["Subappaltatore"]],["Smaltimento amianto",["Smaltimento amianto"]],
 ["Direzione lavori",["Coord. sicurezza esecuzione (CSE)","Direzione lavori","Coord. sicurezza progettazione (CSP)"]],["Altri",["Altro",""]]];
const SIGLA={"Coord. sicurezza esecuzione (CSE)":"CSE","Coord. sicurezza progettazione (CSP)":"CSP"};
// Dentro una sezione raggruppa le persone per società (es. Enereco → le sue persone); le figure Italgas restano in elenco semplice
function perSocieta(g,ruoli,polo,tutte){
 if(ruoli.some(r=>ITALGAS.has(r)))return g.map(x=>riga(x,polo,tutte));
 const soc=x=>x.azienda||x.nome;const nomi=[...new Set(g.map(soc))].sort((a,b)=>a.localeCompare(b));const out=[];
 for(const n of nomi){const del=g.filter(x=>soc(x)===n);const ditta=del.find(x=>senzaAccenti(x.nome)===senzaAccenti(n));const persone=del.filter(x=>x!==ditta);
  if(!persone.length&&ditta){out.push(riga(ditta,polo,tutte));continue}
  out.push(el("div",{class:"soc",onclick:()=>ditta&&scheda(ditta)},n));out.push(...persone.map(x=>riga(x,polo,tutte)))}
 return out}
function riga(x,polo,tutte){
 const altri=poliDi(x).filter(p=>poloDi(p)!==polo);const suUT=poliDi(x).filter(p=>UT_DI[p]&&UT_DI[p]===polo);const aperte=tutte.filter(i=>!i.fatta&&(norm(i.persona)===norm(x.nome)||norm(i.con).includes(norm(x.nome)))).length;
 const sotto=[...suUT,SIGLA[x.ruolo],(x.ruolo===COLLEGA||!ITALGAS.has(x.ruolo))?"":x.azienda,altri.length?"anche "+altri.map(a=>a.replace(/^Polo /,"")).join(", "):"",aperte?aperte+" aperte":""].filter(Boolean).join(" · ");
 const r=el("div",{class:"pers"});
 if(ITALGAS.has(x.ruolo)){const h=el("span",{class:"handle",title:"Tieni premuto e trascina su un altro polo","aria-label":"Sposta "+x.nome},"⠿");h.onpointerdown=ev=>trascina(ev,x,r);r.append(h)}
 r.append(el("div",{class:"nm",onclick:()=>scheda(x)},el("strong",{},x.nome),sotto?el("div",{class:"meta"},sotto):""));
 return r}
// Schedina della persona: si apre sopra la pagina, con i campi modificabili
function scheda(x){
 const ov=el("div",{class:"modal",onclick:e=>{if(e.target===ov)ov.remove()}});const chiudi=()=>ov.remove();
 const f=formContatto(x,chiudi);
 if(x.id){const az=el("div",{class:"row"});let sure=false;
  const del=el("button",{type:"button",onclick:async()=>{if(!sure){sure=true;del.textContent="Confermi?";return}await safe(()=>remove("persone",x.id));chiudi()}},"Togli");
  if(x.telefono)az.append(el("button",{type:"button",onclick:()=>location.href="tel:"+x.telefono.replace(/[^\d+]/g,"")},"Chiama"));
  az.append(el("button",{type:"button",onclick:()=>{chiudi();$("#search").value=x.nome;tab="Cronologia";render()}},"Vedi richieste"),del);
  f.insertBefore(az,f.children[1])}
 if(x.id){const g=collegamentiPersona(x);const ap=g.rich.filter(i=>!i.fatta);const righe=[
   g.ditta.length&&["Stessa ditta",g.ditta.join(", ")],g.insieme.length&&["Lavora spesso con",g.insieme.join(", ")],g.cant.length&&["Cantieri e contratti",g.cant.join(", ")],
   ["Richieste",ap.length+" aperte, "+(g.rich.length-ap.length)+" fatte"],...ultime(g.note,3).map(n=>["Nota del "+when(n.creata),n.testo+(n.perche?" — perché "+n.perche:"")])].filter(Boolean);
  f.insertBefore(el("div",{class:"colleg"},el("div",{class:"tit"},"Collegamenti"),...righe.map(([k,v])=>el("div",{class:"meta"},el("b",{},k+": "),v))),f.children[2]||null);
  // Da dire la prossima volta + ultimi contatti
  const dd=el("div",{class:"colleg dadire"});const disegnaDD=()=>{const p=vivi(people).find(z=>z.id===x.id)||x;const l=daDire(p);
   const inp=el("input",{type:"text",placeholder:"Aggiungi cosa dirgli",enterkeyhint:"done"});
   const agg=async()=>{const t=inp.value.trim();if(!t)return;const q=vivi(people).find(z=>z.id===x.id)||x;await safe(()=>save("persone",{...q,dadire:[...daDire(q),{id:newId(),testo:t,q:Date.now()}]}));disegnaDD()};
   inp.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();agg()}};
   dd.replaceChildren(el("div",{class:"tit"},"Da dire la prossima volta"),
    ...(l.length?l.map(d=>el("div",{class:"dd"},el("span",{},d.testo),el("button",{type:"button",class:"mini",onclick:async()=>{const q=vivi(people).find(z=>z.id===x.id)||x;await safe(()=>save("persone",{...q,dadire:daDire(q).filter(z=>z.id!==d.id),sentito:Date.now()}));disegnaDD()}},"Detto"))):[el("div",{class:"meta vuoto"},"Niente in sospeso")]),
    el("div",{class:"dd add"},inp,el("button",{type:"button",class:"mini",onclick:agg},"Aggiungi")))};disegnaDD();
  const st=storicoContatti(x);
  const sc=el("div",{class:"colleg"},el("div",{class:"tit"},"Contatti"),el("div",{class:"meta"},el("b",{},"Ultimo: "),st.length?fa(st[0].q)+" ("+when(st[0].q).split(",")[0]+")":"nessuno segnato"),
   ...st.slice(0,6).map(e=>el("div",{class:"meta st"},el("span",{class:"q"},when(e.q).split(",")[0]),e.t)));
  f.insertBefore(dd,f.children[2]||null);f.insertBefore(sc,f.children[3]||null)}
 ov.append(f);document.body.append(ov)}
// Colonna visibile della rubrica (ricordata quando la pagina si ridisegna)
let orgIdx=0;
function colCorrente(org){const c=[...org.children];const m=org.scrollLeft+org.clientWidth/2;let best=0,d=1e9;c.forEach((x,i)=>{const dd=Math.abs(x.offsetLeft-org.offsetLeft+x.offsetWidth/2-m);if(dd<d){d=dd;best=i}});return best}
function vaiCol(org,i){const c=org.children[i];if(c)org.scrollTo({left:c.offsetLeft-org.offsetLeft,behavior:"smooth"})}
// Trascinamento col dito (o col mouse) da un polo all'altro
function trascina(ev,p,card){
 ev.preventDefault();const h=ev.currentTarget;try{h.setPointerCapture(ev.pointerId)}catch(e){}
 const r=card.getBoundingClientRect();const g=card.cloneNode(true);g.classList.add("ghost");g.style.width=r.width+"px";document.body.append(g);
 let x=ev.clientX,y=ev.clientY,dx=x-r.left,dy=y-r.top,meta=null,vivo=true,attesa=0;card.style.opacity=".35";
 const pos=()=>{g.style.left=(x-dx)+"px";g.style.top=(y-dy)+"px";g.style.display="none";const t=document.elementFromPoint(x,y);g.style.display="";const c=t&&t.closest(".col");
  if(c!==meta){meta&&meta.classList.remove("drop");meta=c;meta&&meta.classList.add("drop")}};
 const org=card.closest(".org");
 const giro=()=>{if(!vivo)return;const pg=$("#pagina");if(y<pg.getBoundingClientRect().top+50)pg.scrollBy(0,-14);else if(y>pg.getBoundingClientRect().bottom-50)pg.scrollBy(0,14);
  if(org){const tel=innerWidth<700;
   if(tel){ // telefono: tenendo la persona sul bordo si passa alla colonna accanto
    const bordo=x<40?-1:x>innerWidth-40?1:0;const ora=performance.now();
    if(!bordo)attesa=0;else if(!attesa)attesa=ora;else if(ora-attesa>800){attesa=ora;const i=colCorrente(org)+bordo;if(i>=0&&i<org.children.length)vaiCol(org,i)}}
   else if(x<50)org.scrollLeft-=16;else if(x>innerWidth-50)org.scrollLeft+=16} // PC: colonne che scorrono di lato
  pos();requestAnimationFrame(giro)};
 const move=e=>{x=e.clientX;y=e.clientY};
 const fine=()=>{vivo=false;h.removeEventListener("pointermove",move);h.removeEventListener("pointerup",fine);h.removeEventListener("pointercancel",fine);g.remove();card.style.opacity="";
  if(meta){meta.classList.remove("drop");const nuovo=meta.dataset.polo;if(nuovo&&!poliDi(p).some(z=>poloDi(z)===nuovo))sposta(p,nuovo)}};
 h.addEventListener("pointermove",move);h.addEventListener("pointerup",fine);h.addEventListener("pointercancel",fine);pos();giro()}
async function sposta(p,nuovo){
 const old={...p},da=poliDi(p).join(", ")||"nessun polo";await safe(()=>save("persone",conPoli(p,[nuovo])));
 const u=el("button",{onclick:async()=>{await safe(()=>save("persone",old));box.remove();status(p.nome+" riportato su "+da+".")}},"Annulla");
 const box=el("div",{class:"box"},`${p.nome} ora è su ${nuovo} (prima: ${da}). Le richieste già aperte restano dove sono nate; le nuove andranno su ${nuovo}.`,el("div",{class:"row"},u,el("button",{onclick:()=>box.remove()},"Ok")));
 $("#out").replaceChildren(box);history.push({nota:`${p.nome} (${p.ruolo}) spostato da ${da} a ${nuovo}`})}

function formContatto(d={},chiudi){
 const nome=el("input",{type:"text"});nome.value=d.nome||"";const tel=el("input",{type:"tel"});tel.value=d.telefono||"";
 const azienda=el("input",{type:"text",list:"elenco-societa",placeholder:"Es. Italgas, Enereco, Papaleo"});azienda.value=d.azienda||(ITALGAS.has(d.ruolo)?"Italgas":"");
 const dl=el("datalist",{id:"elenco-societa"},...[...new Set(["Italgas","Campania Gas",...vivi(people).map(p=>p.azienda).filter(Boolean)])].sort().map(n=>el("option",{value:n})));const squadra=el("input",{type:"text",placeholder:"Es. 1, Napoli, Antonio"});squadra.value=d.squadra||"";const alias=el("input",{type:"text",placeholder:"Es. Tecno LS, Tecnoellesse"});alias.value=(d.alias||[]).join(", ");
 const ruolo=el("select",{},el("option",{value:""},"Scegli…"),...RUOLI.map(r=>el("option",{value:r},r)));ruolo.value=d.ruolo||"";ruolo.onchange=()=>{if(ITALGAS.has(ruolo.value)&&!azienda.value)azienda.value="Italgas";if(ruolo.value===COLLEGA)azienda.value="Campania Gas"};
 const mie=new Set(poliDi(d));const spunte=poli().map(p=>{const c=el("input",{type:"checkbox",value:p,style:"width:auto;margin-right:6px"});c.checked=mie.has(p);return el("label",{style:"display:inline-flex;align-items:center;margin-right:12px;color:var(--ink)"},c,p)});
 const box=el("form",{class:"box"},el("strong",{},d.id?"Modifica contatto":"Nuova persona"+(d.polo?" · "+d.polo:"")),el("label",{},"Nome e cognome (o nome della ditta)",nome),el("label",{},"Ruolo",ruolo),el("label",{},"Società",azienda),dl,
  el("label",{},"Polo/UT (uno per le figure Italgas; anche più di uno per subappalti, amianto e DL)"),el("div",{},...spunte),
  el("label",{},"Squadra (solo per i colleghi Campania Gas, facoltativa)",squadra),el("label",{},"Telefono (facoltativo)",tel),el("label",{},"Altri nomi con cui lo chiami (facoltativo)",alias),
  el("div",{class:"row"},el("button",{class:"pri",type:"submit"},"Salva"),el("button",{type:"button",onclick:()=>fine()},"Annulla")));
 const fine=()=>chiudi?chiudi():box.remove();
 box.onsubmit=async e=>{e.preventDefault();const n=nome.value.trim();if(!n){status("Scrivi almeno il nome.");return}
  const scelti=spunte.map(l=>l.firstChild).filter(c=>c.checked).map(c=>c.value);
  if(ITALGAS.has(ruolo.value)&&scelti.length>1){status("Le figure Italgas stanno su un solo polo: lasciane spuntato uno.");return}
  const doppio=vivi(people).find(p=>p.id!==d.id&&senzaAccenti(p.nome).trim()===parole(n).join(" "));if(doppio){status(n+" è già in rubrica: usa Modifica su quella scheda.");return}
  await safe(async()=>{await save("persone",{...d,...(d.id?{dadire:(vivi(people).find(z=>z.id===d.id)||d).dadire,sentito:(vivi(people).find(z=>z.id===d.id)||d).sentito}:{}),id:d.id||newId(),nome:n,ruolo:ruolo.value,azienda:ruolo.value===COLLEGA?"Campania Gas":azienda.value.trim(),squadra:ruolo.value===COLLEGA?squadra.value.trim():"",poli:scelti,polo:scelti[0]||"",telefono:tel.value.trim(),alias:alias.value.split(",").map(s=>s.trim()).filter(Boolean)});
   if(d.id&&d.nome&&d.nome!==n)for(const i of vivi(items).filter(i=>i.persona===d.nome))await save("richieste",{...i,persona:n})}); // rinomina anche nelle richieste
  fine();status("Contatto salvato.")};
 return box}

// ---------- Impostazioni ----------
// ---------- Impostazioni: pagina intera, a gruppi ----------
// Le sottopagine (Sincronizzazione, Copie) tornano qui col tasto indietro.
const ultimaSync=()=>{const t=Number(conf(K.sync)||0);return t?new Date(t).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"}):""};
function statoSync(){if(!conf(K.tok))return{c:"spenta",t:"Sincronizzazione spenta: i dati restano solo qui"};const m=$("#sync").textContent||"";
 if(/non |errore|scadut/i.test(m))return{c:"ferma",t:"Sincronizzazione ferma: tocca per vedere"};if(syncing)return{c:"lavora",t:"Allineo PC, telefono e Romolo…"};
 return{c:"",t:ultimaSync()?"Tutto allineato · alle "+ultimaSync():"In attesa della prima sincronizzazione"}}
function testataImp(tit,indietro){const s=$("#settings");return el("div",{class:"itop"},
 indietro?el("button",{type:"button","aria-label":"Indietro",onclick:()=>impostazioni(true)},"‹"):null,el("h2",{},tit),
 el("button",{type:"button","aria-label":"Chiudi",onclick:()=>{s.hidden=true}},"×"))}
function rigaImp(icona,colore,tit,sotto,azione,destra){return el(azione?"button":"div",{type:"button",class:"irow",onclick:azione||null},
 el("span",{class:"iq",style:"background:"+colore},ico(icona)),el("span",{class:"itx"},el("span",{},tit),sotto?el("small",{},sotto):""),destra===undefined?el("span",{class:"ivai"},"›"):destra)}
function interruttore(acceso,cambia){const c=el("input",{type:"checkbox",class:"sw"});c.checked=acceso;c.onchange=()=>cambia(c.checked);c.onclick=e=>e.stopPropagation();return c}
function impostazioni(principale){
 const s=$("#settings");if(principale!==true&&!s.hidden&&!s.dataset.sotto){s.hidden=true;return}
 delete s.dataset.sotto;
 const st=statoSync(),asp=conf("ass_aspetto")||"scuro";
 const seg=el("div",{class:"seg"},...[["chiaro","Chiaro"],["auto","Auto"],["scuro","Scuro"]].map(([v,n])=>el("button",{type:"button",class:v===asp?"on":"",onclick:e=>{e.stopPropagation();setPref("ass_aspetto",v);applicaAspetto();impostazioni(true)}},n)));
 const g=(t,...r)=>[el("div",{class:"igrp"},t),el("div",{class:"ilist"},...r)];
 const n=typeof usoOggi==="function"?usoOggi().n:0;
 s.replaceChildren(testataImp("Impostazioni"),
  ...g("Sincronizzazione",el("button",{type:"button",class:"irow istato "+st.c,onclick:()=>impSync()},el("i"),el("span",{class:"itx"},el("span",{},st.t),el("small",{},"PC, telefono e Romolo si aggiornano da soli appena salvi")),el("span",{class:"ivai"},"›"))),
  ...g("Generale",
   rigaImp("speaker","#2563eb","Risposte a voce","L'assistente ti risponde parlando",null,interruttore(speakOn,v=>{speakOn=v;localStorage.setItem(K.voce,v?"1":"0");aggiornaVoce();if(!v)zitto()})),
   rigaImp("mic","#0891b2","Microfono acceso all'apertura","Per «Hi Bixby, apri Agenda Gas»",null,interruttore(typeof micAuto==="function"?micAuto():false,v=>localStorage.setItem("ass_mic_auto",v?"1":"0"))),
   rigaImp("bell","#f59e0b","Notifiche e Romolo","Promemoria alle "+(conf("ass_ntfy_ora")||"08:30")+", invito e canale di Romolo",()=>{if(typeof pannelloNotifiche==="function"){pannelloNotifiche();s.dataset.sotto="1"}}),
   rigaImp("contrast","#8b5cf6","Aspetto","Uguale su PC e telefono",null,seg)),
  ...g("Intelligenza artificiale",
   rigaImp("key","#0ea5e9","Chiavi delle IA","Gemini, OpenRouter, Groq, SambaNova, Cohere",()=>pannelloChiavi()),
   rigaImp("chart","#64748b","Consumi",n+(n===1?" richiesta oggi":" richieste oggi"),()=>pannelloUso())),
  ...g("Dati",
   rigaImp("sync","#334155","Codice GitHub e altri dispositivi","Collega il PC o un telefono nuovo",()=>impSync()),
   rigaImp("download","#334155","Copie dei dati","Salva o ripristina una copia",()=>impCopie())),
  el("p",{class:"ipiede"},"Agenda Gas · "+(navigator.serviceWorker&&navigator.serviceWorker.controller?"":"")+"aggiornata da sola"));
 s.hidden=false}
function impSync(){const s=$("#settings");s.dataset.sotto="1";
 const tok=el("input",{type:"text",placeholder:"Codice GitHub (ghp_…)",autocomplete:"off",autocapitalize:"off",spellcheck:"false","data-lpignore":"true",name:"x"+Math.random().toString(36).slice(2),style:"-webkit-text-security:disc"});tok.value=conf(K.tok);tok.dataset.orig=tok.value;
 const st=statoSync();
 const f=el("form",{class:"box",autocomplete:"off"},el("div",{class:"istato "+st.c,style:"padding:0 0 6px"},el("i"),el("span",{},st.t)),
  $("#sync").textContent&&st.c==="ferma"?el("small",{},$("#sync").textContent):null,
  el("label",{},"Codice GitHub per la sincronizzazione",tok),el("small",{},"Un codice che può solo gestire i Gist. Lo stesso su telefono e PC."),
  el("div",{class:"row"},el("button",{class:"pri",type:"submit"},"Salva"),el("button",{type:"button",onclick:()=>{status("Sincronizzo…");sincronizza()}},"Sincronizza ora")),
  el("label",{},"Collegare un altro dispositivo"),
  el("div",{class:"row"},el("button",{type:"button",onclick:linkConfig},"Copia link di configurazione")),
  el("small",{},"Il link contiene le chiavi delle IA e il codice: aprilo sull'altro dispositivo per configurarlo in un colpo. Non condividerlo."));
 f.onsubmit=e=>{e.preventDefault();
  if(tok.value!==tok.dataset.orig){const nuovo=tok.value.replace(/\s+/g,"");if(nuovo!==conf(K.tok)){localStorage.setItem(K.tok,nuovo);localStorage.removeItem(K.gist)}}
  const tk=conf(K.tok);if(tk.startsWith("ghp_")&&tk.length!==40){status("Il codice GitHub sembra incompleto ("+tk.length+" caratteri invece di 40): ricopialo col tasto Copia di GitHub.");return}
  status("Impostazioni salvate.");if(conf(K.tok))sincronizza();else syncMsg("");impostazioni(true)};
 s.replaceChildren(testataImp("Sincronizzazione",true),f);s.hidden=false}
function impCopie(){const s=$("#settings");s.dataset.sotto="1";
 s.replaceChildren(testataImp("Copie dei dati",true),el("div",{class:"box"},el("small",{},"Una copia di sicurezza di richieste, rubrica, cantieri, magazzino e note, in un file sul dispositivo."),
  el("div",{class:"row"},el("button",{type:"button",onclick:esportaBackup},"Salva copia dei dati"),el("button",{type:"button",onclick:importaBackup},"Ripristina copia"))));s.hidden=false}
function scarica(nome,testo,tipo){const a=el("a",{href:URL.createObjectURL(new Blob([testo],{type:tipo})),download:nome});document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
async function linkConfig(){
 const c=btoa(unescape(encodeURIComponent(JSON.stringify({k:conf(K.key),t:conf(K.tok),m:conf(K.model),o:conf(IA_K.okey),g:conf(IA_K.gkey),s:conf(IA_K.skey),c:conf(IA_K.ckey),nf:conf("ass_ntfy_f"),nr:conf("ass_ntfy_r"),no:conf("ass_ntfy_ora")}))));
 const u=location.origin+location.pathname+"#cfg="+encodeURIComponent(c);
 try{await navigator.clipboard.writeText(u);status("Link copiato. Incollalo nel browser dell'altro dispositivo.")}catch(e){prompt("Copia questo link:",u)}}
function esportaBackup(){scarica(`assistente-backup-${today()}.json`,JSON.stringify({richieste:items,persone:people,cantieri,note,articoli,obiettivi,poli:poliExtra}),"application/json")}
// Unisce un elenco di persone senza creare doppioni: se il nome c'è già, completa la scheda esistente
function importaPersone(lista=[]){let nuove=0,aggiornate=0;
 for(let x of lista){if(x.eliminata){people=unisci(people,[x]);continue}x=conPoli(x,poliDi(x).map(z=>z==="Polo Lazio"?"Polo Lazio Sud":z));const gia=vivi(people).find(p=>p.id===x.id||senzaAccenti(p.nome).trim()===senzaAccenti(x.nome).trim());
  if(!gia){people.push({...x,agg:Date.now()});nuove++;continue}
  if(gia.id===x.id&&(gia.agg||0)>=(x.agg||0))continue;
  const unito={...gia,ruolo:gia.ruolo||x.ruolo||"",azienda:gia.azienda||x.azienda||"",telefono:gia.telefono||x.telefono||"",alias:[...new Set([...(gia.alias||[]),...(x.alias||[])])],agg:Date.now()};
  const lp=poliDi(gia).length?poliDi(gia):poliDi(x);Object.assign(unito,conPoli(unito,lp));
  people[people.findIndex(p=>p.id===gia.id)]=unito;aggiornate++}
 return{nuove,aggiornate}}
function importaBackup(){const i=el("input",{type:"file",accept:".json,application/json"});i.onchange=async()=>{try{const d=JSON.parse(await i.files[0].text());
 items=unisci(items,d.richieste);cantieri=unisci(cantieri,d.cantieri);note=unisci(note,d.note);articoli=unisci(articoli,d.articoli);obiettivi=unisci(obiettivi,d.obiettivi);const r=importaPersone(d.persone);if(d.persone&&!d.richieste){salvaLocale();pianificaSync();tab="Rubrica";render();status(`Rubrica caricata: ${r.nuove} contatti nuovi, ${r.aggiornate} completati.`);return}if(d.poli&&(d.poli.agg||0)>(poliExtra.agg||0))poliExtra=d.poli;salvaLocale();pianificaSync();render();status("Copia ripristinata.")}catch(e){status("File non valido.")}};i.click()}

// ---------- Dettatura (Web Speech API di Chrome) ----------
function microfono(){
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return;
 const m=$("#mic");m.hidden=false;$("#hint").textContent="Tocca Parla: quando fai una pausa, invio da solo.";
 let rec=null,base="",auto=false,t;
 const ui=()=>{m.classList.toggle("on",listening);m.textContent=listening?"Ascolto…":"Parla"};
 const wait=()=>{clearTimeout(t);t=setTimeout(fine,3500)};
 const fine=()=>{clearTimeout(t);if(!auto)return;auto=false;try{rec&&rec.stop()}catch(e){}listening=false;ui();if($("#text").value.trim()){daVoce=true;ask()}else status("")};
 const avvia=()=>{rec=new SR();rec.lang="it-IT";rec.continuous=true;rec.interimResults=true;
  rec.onresult=ev=>{let fin="",par="";for(let i=ev.resultIndex;i<ev.results.length;i++){const r=ev.results[i];r.isFinal?fin+=r[0].transcript:par+=r[0].transcript}
   if(fin)base=(base+" "+fin).trim();$("#text").value=(base+" "+par).trim();wait()};
  rec.onerror=ev=>{if(ev.error==="not-allowed"||ev.error==="service-not-allowed"){auto=false;listening=false;ui();status(micAutomatico?"Tocca Parla per parlare.":"Permesso microfono negato: attivalo dalle impostazioni del sito in Chrome.")}micAutomatico=false};
  rec.onend=()=>{if(auto){try{rec.start()}catch(e){}}else{listening=false;ui()}}; // Android chiude spesso da solo: riapro finché non c'è la pausa
  rec.start()};
 apriMic=()=>{zitto();base=$("#text").value.trim();auto=true;listening=true;ui();status("Ti ascolto…");
  try{avvia();clearTimeout(t);t=setTimeout(fine,7000)}catch(e){auto=false;listening=false;ui();status("Microfono non disponibile: usa quello della tastiera.")}};
 m.onclick=()=>{micAutomatico=false;if(listening){daVoce=false;fine();return}if(busy)return;apriMic()};
}

// ---------- Avvio ----------
$("#search").oninput=render;$("#riep").onclick=()=>{if(busy)return;const h=new Date().getHours();$("#text").value=h<13?"Buongiorno":"Fammi il riepilogo di domani e del resto della settimana.";daVoce=true;ask()};$("#send").onclick=()=>{daVoce=false;ask()};$("#opt").onclick=impostazioni;
aggiornaVoce();
$("#voice").onclick=()=>{if(!("speechSynthesis" in window)){status("La risposta vocale non è disponibile qui.");return}speakOn=!speakOn;localStorage.setItem(K.voce,speakOn?"1":"0");aggiornaVoce();if(!speakOn)zitto()};
$("#addpolo").onclick=()=>{const i=el("input",{placeholder:"Nome del polo o UT"});const f=el("form",{class:"box"},i,el("div",{class:"row"},el("button",{class:"pri"},"Aggiungi")));f.onsubmit=e=>{e.preventDefault();const n=i.value.trim();if(!n)return;poliExtra={lista:[...new Set([...poliExtra.lista,n])],agg:Date.now()};salvaLocale();pianificaSync();render();f.remove()};$("#extra").replaceChildren(f)};
$("#csv").onclick=()=>{const c=v=>{v=String(v??"");if(/^[=+\-@]/.test(v))v="'"+v;return'"'+v.replace(/"/g,'""')+'"'};
 const rows=[["Segnata il","Persona","Polo/UT","Richiesta","Contratto","Scadenza","Ora","Stato"],...vivi(items).sort((a,b)=>a.creata-b.creata).map(i=>[new Date(i.creata).toLocaleString("it-IT"),i.persona,i.polo,i.cosa,i.contratto,fmt(i.scadenza),i.ora,i.fatta?"Fatta":"Aperta"])];
 scarica("richieste.csv","﻿"+rows.map(r=>r.map(c).join(";")).join("\r\n"),"text/csv;charset=utf-8")};

// ---------- Due ambienti: sopra il microfono, sotto le pagine (si passa col dito verso l'alto) ----------
const PAGINE=["Scadenze","Calendario","Poli","Cantieri","Magazzino","Cronologia","Rubrica","Fatte"];
function vaiAmbiente(n){ambiente=n;const a=$("#amb");a.scrollTo({top:n===2?$("#amb2").offsetTop:0,behavior:"smooth"})}
function vaiPagina(n,dir){if(tab===n)return;const v=$("#view");const da=PAGINE.indexOf(tab),a=PAGINE.indexOf(n);tab=n;render();$("#pagina").scrollTop=0;
 v.classList.remove("da-destra","da-sinistra");void v.offsetWidth;v.classList.add((dir||(a>da?1:-1))>0?"da-destra":"da-sinistra")}
$("#giu").onclick=()=>vaiAmbiente(2);$("#foto").onclick=scegliFoto;$("#hint").dataset.orig=$("#hint").textContent;$("#su").onclick=()=>vaiAmbiente(1);
// Gesti "blindati": ogni movimento parte solo dalla sua zona.
// • Microfono → pagine: solo trascinando verso l'alto la maniglia in basso (quella con la freccetta), o toccandola.
// • Pagine → microfono: solo trascinando verso il basso la barra in alto (freccia e titolo), o toccando la freccia.
// • Cambio pagina: solo scorrendo a destra/sinistra sulla barra in alto o sulla barra delle pagine in basso.
// • Nel resto dello schermo su/giù scorre solo il contenuto e destra/sinistra non cambia pagina (le colonne della Rubrica scorrono come prima).
// • La direzione si blocca dopo i primi 12 px: o verticale o orizzontale, mai tutte e due.
let ambiente=1;
{const amb=$("#amb"),v=$("#view"),top2=()=>$("#amb2").offsetTop;
 const torna=()=>{v.style.transition="transform .2s ease-out";v.style.transform="";setTimeout(()=>v.style.transition="",220)};
 const zona=(el,cosa)=>{let x0=0,y0=0,t0=0,asse="",attivo=false;
  el.addEventListener("touchstart",e=>{if(e.touches.length!==1)return;const t=e.touches[0];x0=t.clientX;y0=t.clientY;t0=Date.now();asse="";attivo=true;amb.style.scrollBehavior="auto"},{passive:true});
  el.addEventListener("touchmove",e=>{if(!attivo)return;const t=e.touches[0],dx=t.clientX-x0,dy=t.clientY-y0;
   if(!asse){if(Math.hypot(dx,dy)<12)return;asse=Math.abs(dy)>=Math.abs(dx)?"y":"x"}
   if(e.cancelable)e.preventDefault();
   if(asse==="y"&&cosa.verticale){const d=cosa.verticale==="su"?Math.max(0,-dy):Math.max(0,dy);amb.scrollTop=cosa.verticale==="su"?Math.min(top2(),d):Math.max(0,top2()-d)}
   if(asse==="x"&&cosa.pagine){const i=PAGINE.indexOf(tab)+(dx<0?1:-1);v.style.transform=`translateX(${dx*(i<0||i>=PAGINE.length?.15:.45)}px)`}},{passive:false});
  const fine=e=>{if(!attivo)return;attivo=false;amb.style.scrollBehavior="";const t=e.changedTouches[0],dx=t.clientX-x0,dy=t.clientY-y0,dt=Date.now()-t0;
   if(asse==="y"&&cosa.verticale){const d=cosa.verticale==="su"?-dy:dy;const va=d>Math.min(140,innerHeight*.18)||(d>40&&dt<280);vaiAmbiente(cosa.verticale==="su"?(va?2:1):(va?1:2))}
   else if(asse==="x"&&cosa.pagine){v.style.transform="";const i=PAGINE.indexOf(tab)+(dx<0?1:-1);
    if(Math.abs(dy)<=Math.abs(dx)*.58&&(Math.abs(dx)>innerWidth*.22||(Math.abs(dx)>50&&dt<280))&&i>=0&&i<PAGINE.length)vaiPagina(PAGINE[i],dx<0?1:-1);else torna()}
   asse=""};
  el.addEventListener("touchend",fine,{passive:true});el.addEventListener("touchcancel",()=>{attivo=false;asse="";torna();vaiAmbiente(ambiente)},{passive:true})};
 zona($("#giu"),{verticale:"su"});
 zona($(".amb2top"),{verticale:"giu",pagine:true});
 zona($("#nav"),{pagine:true});
 // PC: rotellina solo sulle maniglie, oppure i tasti Pagina giù / Pagina su
 $("#giu").addEventListener("wheel",e=>{if(e.deltaY>0){e.preventDefault();vaiAmbiente(2)}},{passive:false});
 $(".amb2top").addEventListener("wheel",e=>{if(e.deltaY<0){e.preventDefault();vaiAmbiente(1)}},{passive:false});
 addEventListener("keydown",e=>{if(e.target.closest&&e.target.closest("input,textarea,select"))return;if(e.key==="PageDown"&&ambiente===1){e.preventDefault();vaiAmbiente(2)}else if(e.key==="PageUp"&&ambiente===2&&$("#pagina").scrollTop<5){e.preventDefault();vaiAmbiente(1)}});
 addEventListener("resize",()=>{amb.scrollTop=ambiente===2?top2():0});}
// 🔑 e 📊 accanto alla ricerca
{const cs=$("#search");const riga=el("div",{class:"cercariga"});cs.replaceWith(riga);riga.append(cs,el("button",{id:"bkey",type:"button","aria-label":"Chiavi delle IA",onclick:pannelloChiavi},ico("key")),el("button",{id:"buso",type:"button","aria-label":"Consumi delle IA",onclick:pannelloUso},ico("chart"),el("span",{},String(usoOggi().n))))}
// Link di configurazione: #cfg=... salva chiave e codice in un colpo (utile se il browser cancella i dati alla chiusura)
try{const m=location.hash.match(/cfg=([^&]+)/);if(m){const c=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
 if(c.k)localStorage.setItem(K.key,c.k);if(c.t){if(c.t!==conf(K.tok))localStorage.removeItem(K.gist);localStorage.setItem(K.tok,c.t)}if(c.m)localStorage.setItem(K.model,c.m);for(const [x,k] of [["o",IA_K.okey],["g",IA_K.gkey],["s",IA_K.skey],["c",IA_K.ckey]])if(c[x])localStorage.setItem(k,c[x]);for(const [x,k] of [["nf","ass_ntfy_f"],["nr","ass_ntfy_r"],["no","ass_ntfy_ora"]])if(c[x])localStorage.setItem(k,c[x]);
 window.history.replaceState(null,"",location.pathname+location.search)}}catch(e){}
caricaLocale();
if(!localStorage.getItem("ass_lazio_sud")){const L="Polo Lazio",N="Polo Lazio Sud",t=Date.now(); // rinomina una volta sola, anche nei dati sincronizzati
 for(const i of items)if(i.polo===L){i.polo=N;i.agg=t}for(const c of cantieri)if(c.polo===L){c.polo=N;c.agg=t}
 for(const p of people)if(poliDi(p).includes(L)){Object.assign(p,conPoli(p,poliDi(p).map(x=>x===L?N:x)));p.agg=t}
 if(poliExtra.lista.includes(L)){poliExtra={lista:poliExtra.lista.map(x=>x===L?N:x),agg:t}}localStorage.setItem("ass_lazio_sud","1");salvaLocale()}
if(!localStorage.getItem("ass_mod_v2")){if(conf(K.model)==="gemini-3.5-flash-lite")localStorage.setItem(K.model,MODELLI[0]);localStorage.setItem("ass_mod_v2","1")} // modello più bravo a capire, con ripiego automatico
for(const p of people){if(p.azienda==="Cogigas"){p.azienda="Congigas";p.agg=Date.now()}if(p.azienda==="S.E. Servizi Ecologici srl"){p.azienda="S.E. Servizi Ecologici";p.agg=Date.now()}} // nome corretto della ditta
for(const p of people)if(!p.eliminata&&ITALGAS.has(p.ruolo)&&!p.azienda){p.azienda="Italgas";p.agg=Date.now()} // le figure Italgas appartengono a Italgas
// Link della rubrica: #rubrica=... carica l'organigramma senza scaricare file
try{const m=location.hash.match(/rubrica=([^&]+)/);if(m){const lista=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
 const pers=lista.map(a=>({id:"org"+parole(a[0]).join(""),nome:a[0],ruolo:a[1]||"",azienda:a[2]||"",poli:a[3]||[],polo:(a[3]||[])[0]||"",telefono:"",alias:a[4]||[]}));
 const r=importaPersone(pers);salvaLocale();tab="Rubrica";setTimeout(()=>{status(`Rubrica caricata: ${r.nuove} contatti nuovi, ${r.aggiornate} completati.`);pianificaSync()},500);
 window.history.replaceState(null,"",location.pathname+location.search)}}catch(e){console.error(e)}
loaded=true;render();microfono();chiudiGiornate();aggiornaModuli();setInterval(chiudiGiornate,36e5);setInterval(disegnaQuadro,3e5);matchMedia("(min-width:1200px)").addEventListener("change",disegnaQuadro);
if(!haIA()){status("Primo avvio: tocca la chiave accanto alla ricerca e incolla almeno una chiave delle IA.");pannelloChiavi()}
if(conf(K.tok))sincronizza();
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")sincronizza()});
window.addEventListener("online",()=>{sincronizza();if(attesaRete&&$("#text").value.trim()){attesaRete=false;ask()}});window.addEventListener("focus",sincronizza);
setInterval(sincronizza,2*60*1000); // sincronizzazione automatica ogni 2 minuti, anche con l'app lasciata aperta
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{}); // chiede al browser di non cancellare i dati
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
