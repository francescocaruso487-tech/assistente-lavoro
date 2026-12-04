// Il mio assistente: versione autonoma (Gemini + voce di Chrome + dati nel telefono, sincronizzazione facoltativa con un Gist privato).
const $ = s => document.querySelector(s);
const BASE = ["Polo Campania","Polo Napoli","Polo Roma Nord","Polo Roma Sud","Polo Lazio","Polo Calabria","UT Caserta Nord","UT Caserta Centro","UT Napoli"];
const MODELLI = ["gemini-3.5-flash-lite","gemini-3.6-flash","gemini-3.8-flash","gemini-3.1-flash-lite","gemini-flash-latest"];
const K = {dati:"ass_dati", key:"ass_gemini_key", model:"ass_model", voce:"ass_voce", tok:"ass_gh_token", gist:"ass_gist_id", sync:"ass_last_sync"};
const GIST_FILE = "assistente-dati.json";

let items=[], people=[], poliExtra={lista:[],agg:0}, tab="Scadenze", speakOn=localStorage.getItem(K.voce)!=="0", history=[], busy=false, listening=false, loaded=false;
const conf = k => (localStorage.getItem(k)||"").trim();

function el(t,a={},...c){const e=document.createElement(t);for(const[k,v]of Object.entries(a)){if(k.startsWith("on"))e[k]=v;else if(k==="class")e.className=v;else e.setAttribute(k,v)}e.append(...c.filter(x=>x!=null&&x!==false));return e}
const vivi = l => l.filter(x=>!x.eliminata);
const poli=()=>[...new Set([...BASE,...poliExtra.lista,...vivi(items).map(i=>i.polo),...vivi(people).map(p=>p.polo)].filter(Boolean))];
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const today=()=>iso(new Date());
const fmt=s=>s?s.split("-").reverse().join("/"):"";
const when=t=>new Date(t).toLocaleString("it-IT",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
const norm=s=>String(s||"").toLowerCase().trim();
const status=m=>$("#status").textContent=m;
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
// ---------- Riconoscimento persone ----------
const senzaAccenti=s=>norm(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z' ]/g," ");
const parole=s=>senzaAccenti(s).split(/\s+/).filter(w=>w.length>1);
function dist(a,b){if(Math.abs(a.length-b.length)>1)return 9;const d=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let prev=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=t}}return d[b.length]}
const simile=(a,b)=>a===b||(a.length>=4&&b.length>=4&&dist(a,b)<=1); // tollera un errore di dettatura (Rosi/Rossi)
// Restituisce le persone della rubrica che corrispondono a un nome detto anche a metà (solo nome, solo cognome, ordine invertito)
function candidati(nome){
 const w=parole(nome);if(!w.length)return[];const pers=vivi(people);
 const esatti=pers.filter(p=>senzaAccenti(p.nome).trim()===w.join(" "));if(esatti.length)return esatti;
 const precisi=pers.filter(p=>{const pw=parole(p.nome);return w.every(x=>pw.includes(x))});if(precisi.length)return precisi; // prima le parole identiche (Simone ≠ Simona)
 return pers.filter(p=>{const pw=parole(p.nome);return w.every(x=>pw.some(y=>simile(x,y)))})}
function trovaPersona(nome){const c=candidati(nome);return c.length===1?c[0]:null}
// Cerca dentro una frase libera le persone citate (per il modulo manuale)
function personaInFrase(t){const w=parole(t);const pers=vivi(people);
 const piene=pers.filter(p=>{const pw=parole(p.nome);return pw.length&&pw.every(y=>w.some(x=>simile(x,y)))});if(piene.length===1)return piene[0];
 const parz=pers.filter(p=>parole(p.nome).some(y=>w.some(x=>simile(x,y))));return parz.length===1?parz[0]:null}
async function assicuraPersona(nome,polo,telefono,undo){ // una persona = una sola scheda in rubrica
 const p=trovaPersona(nome);
 if(p){if((telefono&&telefono!==p.telefono)||(!p.polo&&polo)){const old={...p};await save("persone",{...p,telefono:telefono||p.telefono,polo:p.polo||polo});undo&&undo.push(()=>save("persone",old))}return p}
 if(candidati(nome).length>1)return null;
 const n={id:newId(),nome:nome.trim(),polo:polo||"",telefono:telefono||""};await save("persone",n);undo&&undo.push(()=>remove("persone",n.id));return n}

// ---------- Dati (localStorage) ----------
function caricaLocale(){
 try{const d=JSON.parse(localStorage.getItem(K.dati)||"{}");items=d.richieste||[];people=d.persone||[];poliExtra=d.poli||{lista:[],agg:0}}catch(e){}
}
function salvaLocale(){localStorage.setItem(K.dati,JSON.stringify({richieste:items,persone:people,poli:poliExtra}))}
async function save(coll,obj){
 const list=coll==="richieste"?items:people;obj={...obj,agg:Date.now()};delete obj.eliminata;
 const i=list.findIndex(x=>x.id===obj.id);i<0?list.push(obj):list[i]=obj;salvaLocale();pianificaSync();render()}
async function remove(coll,id){
 const list=coll==="richieste"?items:people;const i=list.findIndex(x=>x.id===id);
 if(i>=0)list[i]={id,eliminata:true,agg:Date.now()};salvaLocale();pianificaSync();render()}
const safe=async f=>{try{await f();return true}catch(e){console.error(e);status("Salvataggio non riuscito. Riprova.");return false}};

// ---------- Sincronizzazione con Gist privato ----------
let syncTimer=null, syncing=false, ancora=false;
const syncMsg=m=>$("#sync").textContent=m;
function unisci(a=[],b=[]){const m=new Map();for(const x of [...a,...b]){const o=m.get(x.id);if(!o||(x.agg||0)>(o.agg||0))m.set(x.id,x)}return[...m.values()]}
function pianificaSync(){if(!conf(K.tok))return;clearTimeout(syncTimer);syncTimer=setTimeout(sincronizza,800)}
async function gh(path,opt={}){
 const r=await fetch("https://api.github.com"+path,{...opt,headers:{"Authorization":"Bearer "+conf(K.tok),"Accept":"application/vnd.github+json","Content-Type":"application/json"}});
 if(!r.ok){const e=new Error("GitHub "+r.status);e.status=r.status;throw e}return r.json()}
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
  items=unisci(items,remoto.richieste);people=unisci(people,remoto.persone);
  if(remoto.poli&&(remoto.poli.agg||0)>(poliExtra.agg||0))poliExtra=remoto.poli;
  salvaLocale();render();
  const body=JSON.stringify({richieste:items,persone:people,poli:poliExtra});
  if(body!==JSON.stringify({richieste:remoto.richieste||[],persone:remoto.persone||[],poli:remoto.poli||{lista:[],agg:0}})||!gid){
   if(gid)await gh("/gists/"+gid,{method:"PATCH",body:JSON.stringify({files:{[GIST_FILE]:{content:body}}})});
   else{const g=await gh("/gists",{method:"POST",body:JSON.stringify({description:"Dati de Il mio assistente (non cancellare)",public:false,files:{[GIST_FILE]:{content:body}}})});gid=g.id}
  }
  localStorage.setItem(K.gist,gid);localStorage.setItem(K.sync,Date.now());
  syncMsg("Sincronizzato alle "+new Date().toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"}));
 }catch(e){console.error(e);syncMsg(e.status===401?"Sincronizzazione: GitHub dice che il codice non è valido o è scaduto (errore 401). Ricrealo e incollalo in ⚙️.":(e.status===403||e.status===404)?"Sincronizzazione: il codice GitHub non ha il permesso per i Gist (errore "+e.status+"). Ricrealo spuntando \"gist\".":"Sincronizzazione non riuscita ("+(e.status?"errore "+e.status:"rete")+"), riprovo più tardi.")}
 finally{syncing=false;if(ancora)setTimeout(sincronizza,500)}
}

// ---------- Voce in uscita ----------
let voceIt=null;
function scegliVoce(){const v=speechSynthesis.getVoices().filter(v=>v.lang&&v.lang.toLowerCase().startsWith("it"));voceIt=v.find(x=>/google/i.test(x.name))||v[0]||null}
if("speechSynthesis" in window){scegliVoce();speechSynthesis.onvoiceschanged=scegliVoce}
function zitto(){if("speechSynthesis" in window)speechSynthesis.cancel()}
function say(t,dopo){if(!speakOn||!("speechSynthesis" in window)){if(dopo)setTimeout(dopo,300);return}zitto();const u=new SpeechSynthesisUtterance(t.slice(0,1500));u.lang="it-IT";if(voceIt)u.voice=voceIt;if(dopo){let fatto=false;const go=()=>{if(!fatto){fatto=true;setTimeout(dopo,250)}};u.onend=go;u.onerror=go}speechSynthesis.speak(u)}
let apriMic=null,daVoce=false;

// ---------- Modulo manuale ----------
function form(d={},title="Controlla e salva"){
 const f={};const box=el("form",{class:"box"},el("strong",{},title));
 const field=(k,l,type="text")=>{f[k]=el("input",{type});f[k].value=d[k]||"";box.append(el("label",{},l,f[k]))};
 field("persona","Chi me l'ha chiesto");
 f.polo=el("select",{},el("option",{value:""},"Scegli…"),...poli().map(p=>el("option",{value:p},p)));f.polo.value=d.polo||"";box.append(el("label",{},"Polo / UT",f.polo));
 field("cosa","Cosa mi ha chiesto");field("contratto","Contratto o cantiere (facoltativo)");field("scadenza","Scadenza","date");field("ora","Ora (facoltativa)","time");
 const known=()=>{const p=trovaPersona(f.persona.value);if(p){f.persona.value=p.nome;if(!f.polo.value)f.polo.value=p.polo}};
 f.persona.onchange=known;known();
 box.append(el("div",{class:"row"},el("button",{class:"pri",type:"submit"},"Salva"),el("button",{type:"button",onclick:()=>box.remove()},"Annulla")));
 box.onsubmit=async ev=>{ev.preventDefault();
  const o={id:d.id||newId(),creata:d.creata||Date.now(),fatta:d.fatta||false};for(const k in f)o[k]=f[k].value.trim();
  if(!o.cosa||!o.polo){status("Servono almeno il polo e la richiesta.");return}
  const ok=await safe(async()=>{await save("richieste",o);
   if(o.persona)await assicuraPersona(o.persona,o.polo)});
  if(ok){box.remove();$("#text").value="";status("Segnato in "+o.polo+".");say("Fatto. Segnato in "+o.polo)}};
 return box}

function localParse(t){
 const n=norm(t);const p=personaInFrase(t);
 const polo=[...poli()].sort((a,b)=>b.length-a.length).find(x=>n.includes(norm(x)))||(p&&p.polo)||"";
 const d=new Date();let s="";if(/dopodomani/.test(n)){d.setDate(d.getDate()+2);s=iso(d)}else if(/domani/.test(n)){d.setDate(d.getDate()+1);s=iso(d)}else if(/stasera|oggi|stamattina/.test(n))s=iso(d);
 return{persona:p?p.nome:"",polo,cosa:t,scadenza:s}}

function bubble(t,me){const d=el("div",{class:me?"me":""},t);const c=$("#chat");c.append(d);while(c.children.length>8)c.firstChild.remove();d.scrollIntoView({block:"nearest"});return d}
const FIELDS=["persona","polo","cosa","contratto","scadenza","ora"];
function clean(x){const d={};for(const k of FIELDS)if(x[k]!=null&&x[k]!=="")d[k]=String(x[k]).trim();if(d.polo&&!poli().includes(d.polo))delete d.polo;if(d.scadenza&&!/^\d{4}-\d\d-\d\d$/.test(d.scadenza))delete d.scadenza;return d}
async function apply(actions,undo,lines){
 for(const x of actions){
  if(x.tipo==="contatto"){const nome=String(x.persona||"").trim();if(!nome)continue;const polo=poli().includes(x.polo)?x.polo:"";
   const prima=trovaPersona(nome);const p=await assicuraPersona(nome,polo,String(x.telefono||"").trim(),undo);
   if(p&&prima&&polo&&p.polo!==polo){const old={...p};await save("persone",{...p,polo});undo.push(()=>save("persone",old))}
   if(p)lines.push(`Rubrica: ${p.nome} · ${polo||p.polo||"polo da indicare"}${x.telefono?" · "+x.telefono:""}`);continue}
  if(x.tipo==="nuova"){const d=clean(x);
   if(d.persona){const p=trovaPersona(d.persona);if(p){d.persona=p.nome;if(!d.polo&&p.polo)d.polo=p.polo}}
   if(!d.cosa||!d.polo)continue;
   const o={persona:"",contratto:"",scadenza:"",ora:"",...d,id:newId(),creata:Date.now(),fatta:false};
   await save("richieste",o);undo.push(()=>remove("richieste",o.id));
   if(o.persona)await assicuraPersona(o.persona,o.polo,"",undo);
   lines.push(`Segnato: ${o.cosa} · ${[o.persona,o.polo,o.scadenza&&"entro "+fmt(o.scadenza),o.ora].filter(Boolean).join(" · ")}`)}
  else{const old=vivi(items).find(i=>i.id===x.id);if(!old)continue;
   const o=x.tipo==="completa"?{...old,fatta:true}:x.tipo==="modifica"?{...old,...clean(x)}:null;if(!o||!o.cosa||!o.polo)continue;
   await save("richieste",o);undo.push(()=>save("richieste",old));
   lines.push(`${x.tipo==="completa"?"Fatta":"Aggiornata"}: ${o.cosa} · ${[o.persona,o.polo,o.scadenza&&"entro "+fmt(o.scadenza),o.ora].filter(Boolean).join(" · ")}`)}
 }}

// ---------- Gemini ----------
async function gemini(prompt){
 const key=conf(K.key);const scelto=conf(K.model);
 const lista=[...new Set([scelto,...MODELLI].filter(Boolean))];let ultimo;
 for(const m of lista){
  const url=`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`;
  const body=JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{temperature:0.2,responseMimeType:"application/json"}});
  let r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},body});
  if(r.status===401||r.status===403)r=await fetch(url+"?key="+encodeURIComponent(key),{method:"POST",headers:{"Content-Type":"application/json"},body}); // chiavi nuove "AQ." e vecchie "AIza"
  if(r.ok){const j=await r.json();const t=(j.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("");
   const s=t.indexOf("{"),e=t.lastIndexOf("}");return JSON.parse(t.slice(s,e+1))}
  ultimo=r.status;if(r.status===400||r.status===401||r.status===403){const e=new Error("chiave");e.code="chiave";throw e}
  // 404 = modello non disponibile, 429 = limite raggiunto, 5xx = sovraccarico: provo il modello successivo
 }
 const e=new Error("gemini "+ultimo);e.code=ultimo===429?"limite":"rete";throw e}

async function ask(){
 if(busy)return;
 const text=$("#text").value.trim();if(!text){status("Dimmi o scrivi qualcosa.");return}
 const out=$("#out");out.replaceChildren();
 if(!conf(K.key)){status("Manca la chiave Gemini (⚙️ in alto): intanto compila a mano.");out.append(form(localParse(text)));return}
 if(!navigator.onLine){status("Sei offline: compila a mano, si sincronizza dopo.");out.append(form(localParse(text)));return}
 busy=true;$("#send").disabled=true;$("#text").value="";bubble(text,true);status("Sto pensando…");zitto();
 const undo=[],lines=[];
 try{
  const list=vivi(items).filter(i=>!i.fatta).sort((a,b)=>b.creata-a.creata).slice(0,150).map(i=>({id:i.id,...Object.fromEntries(FIELDS.map(k=>[k,i[k]])),segnata:when(i.creata)}));
  const r=await gemini(`Sei l'assistente personale di un impiegato tecnico che riceve molte telefonate. Parli in italiano, dai del tu, sei cordiale, sveglio e breve (1-3 frasi, adatte a essere lette ad alta voce). Registri tu le richieste, senza chiedere conferma.
Adesso è ${new Date().toLocaleString("it-IT",{weekday:"long",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})} (oggi=${today()}).
Poli/UT validi: ${JSON.stringify(poli())}
Rubrica (persone già note): ${JSON.stringify(vivi(people).map(p=>({nome:p.nome,polo:p.polo})))}
Richieste aperte: ${JSON.stringify(list)}
Conversazione recente: ${JSON.stringify(history.slice(-8))}
Nuovo messaggio (può venire da dettatura, con errori): ${JSON.stringify(text)}
Rispondi SOLO con JSON: {"azioni":[{"tipo":"nuova"|"completa"|"modifica"|"contatto","id":"","persona":"","polo":"","cosa":"","contratto":"","scadenza":"AAAA-MM-GG","ora":"HH:MM","telefono":""}],"risposta":"","domanda":false}
Regole:
- PERSONE: una persona della Rubrica è sempre la stessa persona. Riconoscila anche se l'utente dice solo il nome ("Simone"), solo il cognome ("Rossi"), nome e cognome invertiti o storpiati dalla dettatura ("Simone Rosi"). In "persona" scrivi SEMPRE il nome completo esattamente come in Rubrica e usa il suo polo, senza chiederlo. Se più persone della Rubrica possono corrispondere (es. due "Simone"), chiedi quale intende (domanda:true). Se nella conversazione recente si parlava già di una persona, "lui/lei" o il solo nome si riferiscono a quella.
- Se la persona non è in Rubrica, è nuova: scrivi nome e cognome come detti (iniziali maiuscole).
- "contatto": per salvare o aggiornare una persona in rubrica senza una richiesta (es. "salva Simone Rossi del Polo Napoli, numero 333..."): persona, polo, telefono.
- "cosa" è l'OGGETTO della richiesta: riscrivilo tu in modo chiaro e breve, come un titolo (es. "Foto matricole dei gruppi di misura", "Preventivo allaccio via Roma 12"), correggendo gli errori di dettatura; non copiare la frase intera. I dettagli utili (indirizzi, numeri, quantità) restano dentro "cosa".
- Se l'oggetto non è chiaro (es. "vuole quella cosa"), NON creare l'azione e chiedi di cosa si tratta.
- "nuova": per ogni cosa da annotare. Servono "cosa" e "polo" (preso dalla rubrica se la persona è nota; usa esattamente uno dei Poli/UT validi). Se il polo manca o è ambiguo NON creare l'azione: chiedilo in "risposta"; quando risponde, crea la richiesta usando la conversazione.
- "completa": ha fatto una richiesta aperta (indica id). "modifica": cambia una richiesta (id e solo i campi da cambiare).
- Se non è chiaro quale richiesta intende, chiedi.
- A domande (scadenze, cosa chiede una persona o un polo, riepiloghi) rispondi usando solo le richieste aperte, senza azioni.
- Non inventare dati. In "risposta" conferma cosa hai fatto e, se utile, ricorda urgenze collegate.
- Quando fai una domanda (polo, persona, oggetto o richiesta da chiarire) metti "domanda":true: l'utente ti risponderà a voce. Fai una sola domanda per volta, breve. Altrimenti "domanda":false.`);
  await apply(Array.isArray(r.azioni)?r.azioni:[],undo,lines);
  const a=String(r.risposta||(lines.length?"Fatto.":"Non ho capito, me lo ripeti?"));
  history.push({utente:text},{assistente:a,registrato:lines});status("");
  const d=bubble([a,...lines].join("\n"));
  if(undo.length){const u=el("button",{onclick:async()=>{u.disabled=true;if(await safe(async()=>{while(undo.length){await undo[undo.length-1]();undo.pop()}})){u.textContent="Annullato";history.push({nota:"L'utente ha annullato l'ultima registrazione"})}else u.disabled=false}},"Annulla");d.append(u)}
  const riapri=daVoce&&apriMic&&(r.domanda===true||/\?\s*$/.test(a));
  say(a,riapri?()=>{if(!busy&&!listening)apriMic()}:null)
 }catch(e){console.error(e);$("#text").value=text;
  if(undo.length){bubble(["Ho registrato solo in parte:",...lines].join("\n"));$("#text").value="";status("Controlla l'elenco.")}
  else{status(e.code==="chiave"?"La chiave Gemini non funziona: controllala in ⚙️. Intanto compila a mano.":e.code==="limite"?"Limite gratuito di Gemini raggiunto per ora: compila a mano.":"Non sono riuscito a segnarlo: riprova o compila a mano.");out.append(form(localParse(text)))}}
 finally{busy=false;$("#send").disabled=false}}

// ---------- Viste ----------
function card(i){
 const cls=i.fatta?"done":i.scadenza&&i.scadenza<today()?"late":i.scadenza===today()?"today":"";
 const due=i.scadenza?(cls==="late"?"SCADUTA ":cls==="today"?"OGGI ":"Entro ")+fmt(i.scadenza)+(i.ora?" "+i.ora:""):"Senza scadenza";
 const c=el("div",{class:"it "+cls},el("div",{},el("strong",{},i.cosa)),el("div",{class:"meta"},[i.persona||"Persona non indicata",i.polo,i.contratto].filter(Boolean).join(" · ")),el("div",{class:"meta"},`${due} · segnata il ${when(i.creata)}`));
 let sure=false;const del=el("button",{onclick:()=>{if(!sure){sure=true;del.textContent="Confermi?";return}safe(()=>remove("richieste",i.id))}},"Elimina");
 c.append(el("div",{class:"row"},el("button",{onclick:()=>safe(()=>save("richieste",{...i,fatta:!i.fatta}))},i.fatta?"Riapri":"Fatta"),el("button",{onclick:()=>{$("#out").replaceChildren(form(i,"Modifica"));$("#out").scrollIntoView()}},"Modifica"),del));
 return c}
const key=i=>(i.scadenza||"9999")+(i.ora||"99");
function render(){
 const nav=$("#nav");nav.replaceChildren(...["Scadenze","Poli","Cronologia","Rubrica","Fatte"].map(n=>el("button",{class:n===tab?"sel":"",onclick:()=>{tab=n;render()}},n)));
 if(!loaded)return;
 const tutte=vivi(items),pers=vivi(people);
 const q=norm($("#search").value);const match=i=>!q||norm([i.persona,i.polo,i.cosa,i.contratto].join(" ")).includes(q);
 const open=tutte.filter(i=>!i.fatta&&match(i));const v=$("#view");v.replaceChildren();
 const empty=m=>v.append(el("p",{class:"note"},m));
 if(tab==="Scadenze"){if(!open.length)return empty("Nessuna richiesta aperta.");v.append(el("h2",{},`${open.length} aperte, prima le più urgenti`),el("div",{class:"grid"},...open.sort((a,b)=>key(a).localeCompare(key(b))).map(card)))}
 else if(tab==="Poli"){v.append(el("div",{class:"grid"},...poli().map(p=>{const l=open.filter(i=>i.polo===p).sort((a,b)=>a.creata-b.creata);return el("div",{},el("h2",{},`${p} (${l.length})`),...l.map(card))})))}
 else if(tab==="Cronologia"||tab==="Fatte"){const l=tutte.filter(i=>match(i)&&(tab==="Cronologia"||i.fatta)).sort((a,b)=>b.creata-a.creata);if(!l.length)return empty("Ancora niente qui.");v.append(el("div",{class:"grid"},...l.map(card)))}
 else{const l=pers.filter(p=>!q||norm(p.nome+" "+p.polo).includes(q));
  v.append(el("div",{class:"row"},el("button",{class:"pri",onclick:()=>{$("#out").replaceChildren(formContatto());$("#out").scrollIntoView()}},"Aggiungi contatto")));
  if(!l.length)return empty("La rubrica si riempie da sola quando salvi una richiesta, oppure aggiungi i contatti a mano.");
  const gruppi=[...poli(),""];
  v.append(el("div",{class:"grid"},...gruppi.filter(p=>l.some(x=>(x.polo||"")===p)).map(p=>el("div",{},el("h2",{},p||"Polo non indicato"),...l.filter(x=>(x.polo||"")===p).sort((a,b)=>a.nome.localeCompare(b.nome)).map(x=>{
   const tel=el("input",{type:"tel",placeholder:"Telefono","aria-label":"Telefono di "+x.nome});tel.value=x.telefono||"";tel.onchange=()=>safe(()=>save("persone",{...x,telefono:tel.value}));
   let sure=false;const del=el("button",{onclick:()=>{if(!sure){sure=true;del.textContent="Confermi?";return}safe(()=>remove("persone",x.id))}},"Togli");
   const btn=[el("button",{onclick:()=>{$("#search").value=x.nome;tab="Cronologia";render()}},"Vedi richieste"),el("button",{onclick:()=>{$("#out").replaceChildren(formContatto(x));$("#out").scrollIntoView()}},"Modifica")];
   if(x.telefono)btn.unshift(el("button",{onclick:()=>location.href="tel:"+x.telefono.replace(/[^\d+]/g,"")},"Chiama"));
   return el("div",{class:"it"},el("strong",{},x.nome),el("div",{class:"meta"},`${tutte.filter(i=>!i.fatta&&norm(i.persona)===norm(x.nome)).length} richieste aperte`),tel,el("div",{class:"row"},...btn,del))})))))}
}

function formContatto(d={}){
 const nome=el("input",{type:"text"});nome.value=d.nome||"";const tel=el("input",{type:"tel"});tel.value=d.telefono||"";
 const polo=el("select",{},el("option",{value:""},"Scegli…"),...poli().map(p=>el("option",{value:p},p)));polo.value=d.polo||"";
 const box=el("form",{class:"box"},el("strong",{},d.id?"Modifica contatto":"Nuovo contatto"),el("label",{},"Nome e cognome",nome),el("label",{},"Polo / UT",polo),el("label",{},"Telefono (facoltativo)",tel),
  el("div",{class:"row"},el("button",{class:"pri",type:"submit"},"Salva"),el("button",{type:"button",onclick:()=>box.remove()},"Annulla")));
 box.onsubmit=async e=>{e.preventDefault();const n=nome.value.trim();if(!n){status("Scrivi almeno il nome.");return}
  const doppio=vivi(people).find(p=>p.id!==d.id&&senzaAccenti(p.nome).trim()===parole(n).join(" "));if(doppio){status(n+" è già in rubrica: usa Modifica su quella scheda.");return}
  await safe(async()=>{await save("persone",{id:d.id||newId(),nome:n,polo:polo.value,telefono:tel.value.trim()});
   if(d.id&&d.nome&&d.nome!==n)for(const i of vivi(items).filter(i=>i.persona===d.nome))await save("richieste",{...i,persona:n})}); // rinomina anche nelle richieste
  box.remove();status("Contatto salvato.")};
 return box}

// ---------- Impostazioni ----------
function impostazioni(){
 const s=$("#settings");if(!s.hidden){s.hidden=true;return}
 const inp=(k,ph)=>{const i=el("input",{type:"text",placeholder:ph,autocomplete:"off",autocapitalize:"off",spellcheck:"false","data-lpignore":"true",name:"x"+Math.random().toString(36).slice(2),style:"-webkit-text-security:disc"});i.value=conf(k);i.dataset.orig=i.value;return i};
 const key=inp(K.key,"Incolla qui la chiave (inizia con AQ. o AIza)");
 const mod=el("select",{},...MODELLI.map(m=>el("option",{value:m},m)));mod.value=conf(K.model)||MODELLI[0];
 const tok=inp(K.tok,"Facoltativo: codice GitHub (ghp_…)");
 const f=el("form",{class:"box",autocomplete:"off"},el("strong",{},"Impostazioni"),
  el("label",{},"Chiave Gemini (Google AI Studio)",key),el("small",{},"La prendi gratis su ",el("a",{href:"https://aistudio.google.com/apikey",target:"_blank",rel:"noopener"},"aistudio.google.com/apikey"),". Resta solo su questo dispositivo."),
  el("label",{},"Modello",mod),el("small",{},"Se uno non risponde o finisce il limite, provo da solo il successivo."),
  el("label",{},"Sincronizzazione telefono/PC",tok),el("small",{},"Con un codice GitHub che può solo gestire i Gist, i dati restano uguali su tutti i dispositivi. Usa lo stesso codice su telefono e PC."),
  el("div",{class:"row"},el("button",{class:"pri",type:"submit"},"Salva"),el("button",{type:"button",onclick:()=>s.hidden=true},"Chiudi")),
  el("div",{class:"row"},el("button",{type:"button",onclick:linkConfig},"Copia link di configurazione")),
  el("small",{},"Il link contiene chiave e codice: aprilo su un altro dispositivo per configurarlo in un colpo. Non condividerlo."),
  el("div",{class:"row"},el("button",{type:"button",onclick:esportaBackup},"Salva copia dei dati"),el("button",{type:"button",onclick:importaBackup},"Ripristina copia")));
 f.onsubmit=e=>{e.preventDefault();
  // salvo solo i campi che hai davvero cambiato, così un riempimento automatico del browser non sovrascrive nulla
  if(key.value!==key.dataset.orig)localStorage.setItem(K.key,key.value.trim());localStorage.setItem(K.model,mod.value);
  if(tok.value!==tok.dataset.orig){const nuovo=tok.value.replace(/\s+/g,"");if(nuovo!==conf(K.tok)){localStorage.setItem(K.tok,nuovo);localStorage.removeItem(K.gist)}}
  const tk=conf(K.tok);if(tk.startsWith("ghp_")&&tk.length!==40){status("Il codice GitHub sembra incompleto ("+tk.length+" caratteri invece di 40): ricopialo col tasto Copia di GitHub.");return}
  s.hidden=true;status("Impostazioni salvate.");if(conf(K.tok))sincronizza();else syncMsg("")};
 s.replaceChildren(f);s.hidden=false}
function scarica(nome,testo,tipo){const a=el("a",{href:URL.createObjectURL(new Blob([testo],{type:tipo})),download:nome});document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
async function linkConfig(){
 const c=btoa(unescape(encodeURIComponent(JSON.stringify({k:conf(K.key),t:conf(K.tok),m:conf(K.model)}))));
 const u=location.origin+location.pathname+"#cfg="+encodeURIComponent(c);
 try{await navigator.clipboard.writeText(u);status("Link copiato. Incollalo nel browser dell'altro dispositivo.")}catch(e){prompt("Copia questo link:",u)}}
function esportaBackup(){scarica(`assistente-backup-${today()}.json`,JSON.stringify({richieste:items,persone:people,poli:poliExtra}),"application/json")}
function importaBackup(){const i=el("input",{type:"file",accept:".json,application/json"});i.onchange=async()=>{try{const d=JSON.parse(await i.files[0].text());
 items=unisci(items,d.richieste);people=unisci(people,d.persone);if(d.poli&&(d.poli.agg||0)>(poliExtra.agg||0))poliExtra=d.poli;salvaLocale();pianificaSync();render();status("Copia ripristinata.")}catch(e){status("File non valido.")}};i.click()}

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
  rec.onerror=ev=>{if(ev.error==="not-allowed"||ev.error==="service-not-allowed"){auto=false;listening=false;ui();status("Permesso microfono negato: attivalo dalle impostazioni del sito in Chrome.")}};
  rec.onend=()=>{if(auto){try{rec.start()}catch(e){}}else{listening=false;ui()}}; // Android chiude spesso da solo: riapro finché non c'è la pausa
  rec.start()};
 apriMic=()=>{zitto();base=$("#text").value.trim();auto=true;listening=true;ui();status("Ti ascolto…");
  try{avvia();clearTimeout(t);t=setTimeout(fine,7000)}catch(e){auto=false;listening=false;ui();status("Microfono non disponibile: usa quello della tastiera.")}};
 m.onclick=()=>{if(listening){daVoce=false;fine();return}if(busy)return;apriMic()};
}

// ---------- Avvio ----------
$("#search").oninput=render;$("#send").onclick=()=>{daVoce=false;ask()};$("#opt").onclick=impostazioni;
$("#manual").onclick=()=>$("#out").replaceChildren(form(localParse($("#text").value.trim()),"Nuova richiesta"));
$("#voice").textContent="Voce: "+(speakOn?"accesa":"spenta");
$("#voice").onclick=()=>{if(!("speechSynthesis" in window)){status("La risposta vocale non è disponibile qui.");return}speakOn=!speakOn;localStorage.setItem(K.voce,speakOn?"1":"0");$("#voice").textContent="Voce: "+(speakOn?"accesa":"spenta");if(!speakOn)zitto()};
$("#addpolo").onclick=()=>{const i=el("input",{placeholder:"Nome del polo o UT"});const f=el("form",{class:"box"},i,el("div",{class:"row"},el("button",{class:"pri"},"Aggiungi")));f.onsubmit=e=>{e.preventDefault();const n=i.value.trim();if(!n)return;poliExtra={lista:[...new Set([...poliExtra.lista,n])],agg:Date.now()};salvaLocale();pianificaSync();render();f.remove()};$("#extra").replaceChildren(f)};
$("#csv").onclick=()=>{const c=v=>{v=String(v??"");if(/^[=+\-@]/.test(v))v="'"+v;return'"'+v.replace(/"/g,'""')+'"'};
 const rows=[["Segnata il","Persona","Polo/UT","Richiesta","Contratto","Scadenza","Ora","Stato"],...vivi(items).sort((a,b)=>a.creata-b.creata).map(i=>[new Date(i.creata).toLocaleString("it-IT"),i.persona,i.polo,i.cosa,i.contratto,fmt(i.scadenza),i.ora,i.fatta?"Fatta":"Aperta"])];
 scarica("richieste.csv","﻿"+rows.map(r=>r.map(c).join(";")).join("\r\n"),"text/csv;charset=utf-8")};

// Link di configurazione: #cfg=... salva chiave e codice in un colpo (utile se il browser cancella i dati alla chiusura)
try{const m=location.hash.match(/cfg=([^&]+)/);if(m){const c=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
 if(c.k)localStorage.setItem(K.key,c.k);if(c.t){if(c.t!==conf(K.tok))localStorage.removeItem(K.gist);localStorage.setItem(K.tok,c.t)}if(c.m)localStorage.setItem(K.model,c.m);
 window.history.replaceState(null,"",location.pathname+location.search)}}catch(e){}
caricaLocale();loaded=true;render();microfono();
if(!conf(K.key)){status("Primo avvio: tocca ⚙️ in alto e incolla la chiave Gemini.");impostazioni()}
if(conf(K.tok))sincronizza();
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")sincronizza()});
window.addEventListener("online",sincronizza);window.addEventListener("focus",sincronizza);
setInterval(sincronizza,2*60*1000); // sincronizzazione automatica ogni 2 minuti, anche con l'app lasciata aperta
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{}); // chiede al browser di non cancellare i dati
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
