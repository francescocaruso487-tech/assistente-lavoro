// ---------- Notifiche con ntfy (gratis, arrivano anche ad app chiusa) ----------
// • Promemoria: per ogni cosa aperta con una data l'app programma una notifica su ntfy (al massimo 3 giorni prima:
//   quelle più lontane le programma man mano il dispositivo rimasto acceso, di solito il PC).
// • Romolo: quando gli affidi una cosa riceve "Francesco ti ha assegnato…" con il pulsante Fatto.
//   Se preme Fatto, a te arriva "Romolo ha fatto…" e l'app segna la cosa come fatta.
// • Ogni notifica ha un "sequence id" fisso (p-<id>, r-<id>…): se telefono e PC la mandano tutti e due,
//   la seconda sostituisce la prima, così non arrivano doppioni.
// • Microfono acceso all'apertura: "Ok Google, apri Agenda Gas" e poi parli subito.
const NT={server:"https://ntfy.sh",kf:"ass_ntfy_f",kr:"ass_ntfy_r",ora:"ass_ntfy_ora",prima:"ass_ntfy_prima",inviati:"ass_ntfy_inviati",ultimo:"ass_ntfy_ultimo",locali:"ass_ntfy_locali",mic:"ass_mic_auto",visti:"ass_ntfy_visti"};
const MAX_ANTICIPO=3*864e5-15*6e4; // ntfy.sh accetta al massimo 3 giorni
const isAndroid=/Android/i.test(navigator.userAgent);
const ntOn=k=>{const v=localStorage.getItem(k);return v==null?null:v==="1"};
const micAuto=()=>{const v=ntOn(NT.mic);return v==null?isAndroid:v};
const notificheLocali=()=>{const v=ntOn(NT.locali);return v==null?!isAndroid:v}; // sul telefono le mostra già l'app ntfy
const oraDefault=()=>conf(NT.ora)||"08:30";
const minutiPrima=()=>{const n=parseInt(conf(NT.prima),10);return isNaN(n)?30:n};
const topicF=()=>conf(NT.kf),topicR=()=>conf(NT.kr);
const baseApp=()=>location.origin+location.pathname;
const leggiJ=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||"")||d}catch(e){return d}};
const seqOk=s=>String(s).replace(/[^A-Za-z0-9_-]/g,"").slice(0,60);

// I nomi dei canali: se c'è il codice GitHub della sincronizzazione li ricavo da lui (uguali su telefono e PC
// senza fare niente), altrimenti li invento a caso. Il codice non si può ricavare dal nome.
async function creaCanali(forza){
 if(topicF()&&topicR()&&!forza)return;
 let seme=conf(K.tok);
 const h=async t=>{const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("").slice(0,22)};
 if(!seme||forza)seme=crypto.getRandomValues(new Uint32Array(4)).join("-");
 if(!topicF()||forza)localStorage.setItem(NT.kf,"assistente-"+await h(seme+":francesco"));
 if(!topicR()||forza)localStorage.setItem(NT.kr,"assistente-"+await h(seme+":romolo"))}

async function ntfyManda(m){ // m = {topic, title, message, delay, sequence_id, actions, click, tags, priority}
 const body=JSON.stringify({...m,sequence_id:m.sequence_id?seqOk(m.sequence_id):undefined});
 const r=await fetch(NT.server+"/",{method:"POST",body}); // testo semplice: niente richiesta preliminare CORS
 if(!r.ok)throw new Error("ntfy "+r.status);return r.json()}
const ntfyCancella=(topic,seq)=>fetch(`${NT.server}/${topic}/${seqOk(seq)}/delete`).catch(()=>{});

function quandoAvvisare(i){ // ms, oppure null
 if(!i.scadenza)return null;
 if(i.ora){const t=new Date(i.scadenza+"T"+i.ora).getTime();return i.tipo==="appuntamento"?t-minutiPrima()*6e4:t}
 return new Date(i.scadenza+"T"+oraDefault()).getTime()}
function testoCosa(i){return [i.cosa,i.persona&&"per "+i.persona,i.con&&"con "+i.con,i.polo,i.contratto].filter(Boolean).join(" · ")}
function quandoTesto(i){const q=i.scadenza?(i.tipo==="appuntamento"?"il ":"entro ")+fmt(i.scadenza)+(i.ora?" alle "+i.ora:""):"";return q}
const linkCosa=(i,extra="")=>`${baseApp()}?vedi=${encodeURIComponent(i.id)}${extra}`;
const linkRomoloApp=i=>baseApp().replace(/[^/]*$/,"")+"romolo/?vedi="+encodeURIComponent(i.id);
const azioniRomolo=i=>[{action:"view",label:"Apri app",url:linkRomoloApp(i),clear:true}]; // solo "Apri app" (scelta di Francesco): il Fatto si preme nell'app
function pulsanteFatto(i){return{action:"http",label:"Fatto",url:`${NT.server}/`,method:"POST",clear:true,
 body:JSON.stringify({topic:topicF(),title:"Romolo ha fatto",message:i.cosa,tags:["white_check_mark"],click:linkCosa(i,"&fatto=romolo")})}}

// Confronta lo stato delle richieste con quello che questo dispositivo ha già mandato e manda solo le differenze.
let pianT=null;
function pianificaNotifiche(){clearTimeout(pianT);pianT=setTimeout(()=>pianifica().catch(e=>console.error(e)),1500)}
async function pianifica(){
 if(!topicF()||!navigator.onLine)return;
 const inviati=leggiJ(NT.inviati,{}),ora=Date.now(),vuoi={};
 for(const i of vivi(items)){if(i.fatta)continue;const rom=i.chi==="Romolo"&&topicR();
  // promemoria
  const t=quandoAvvisare(i);
  if(t&&t>ora+2e4&&t<ora+MAX_ANTICIPO){const app=i.tipo==="appuntamento";
   vuoi["p-"+i.id]={firma:t+"|"+i.cosa+"|"+(rom?"R":"F"),msg:{topic:rom?topicR():topicF(),title:app?(i.ora?"Tra "+minutiPrima()+" minuti":"Oggi"):"Da fare oggi",
    message:testoCosa(i)+(i.ora&&!app?" · entro le "+i.ora:"")+(app&&i.ora?" · alle "+i.ora:""),delay:String(Math.floor(t/1000)),tags:[app?"calendar":"bell"],
    priority:i.priorita==="subito"?4:3,click:rom?linkRomoloApp(i):linkCosa(i),actions:rom?azioniRomolo(i):undefined},quando:t}}
  // compito affidato a Romolo: avviso subito (solo se affidato da poco, così un dispositivo nuovo non rimanda tutto)
  if(rom&&i.assegnata&&ora-i.assegnata<2*36e5)
   vuoi["r-"+i.id]={firma:"A|"+i.assegnata,msg:{topic:topicR(),title:"Francesco ti ha assegnato",message:testoCosa(i)+(quandoTesto(i)?" · "+quandoTesto(i):"")+(i.avanzamento?" · "+i.avanzamento:""),
    tags:["clipboard"],priority:i.priorita==="subito"?4:3,click:linkRomoloApp(i),actions:azioniRomolo(i)},once:true}}
 // manda le nuove o cambiate
 for(const [seq,v] of Object.entries(vuoi)){if(inviati[seq]&&inviati[seq].firma===v.firma)continue;
  if(inviati[seq]&&inviati[seq].topic!==v.msg.topic)ntfyCancella(inviati[seq].topic,seq); // passata da te a Romolo o viceversa
  try{await ntfyManda({...v.msg,sequence_id:seq});inviati[seq]={firma:v.firma,topic:v.msg.topic,quando:v.quando||0,once:!!v.once,t:ora}}catch(e){console.error(e);break}}
 // cancella quelle che non servono più (fatte, eliminate, spostate oltre i 3 giorni, riprese da Romolo)
 for(const [seq,v] of Object.entries(inviati)){if(vuoi[seq])continue;
  const id=seq.slice(2),it=items.find(x=>x.id===id);
  const finita=!it||it.eliminata||it.fatta||(seq.startsWith("r-")&&it.chi!=="Romolo");
  if(v.once&&!finita){if(ora-v.t>7*864e5)delete inviati[seq];continue} // avviso a Romolo già dato: resta finché non è fatta
  if(v.quando&&v.quando<ora&&!finita){delete inviati[seq];continue} // promemoria già suonato
  ntfyCancella(v.topic,seq);delete inviati[seq]}
 localStorage.setItem(NT.inviati,JSON.stringify(inviati))}

// Legge il tuo canale: quando Romolo preme Fatto l'app segna la cosa come fatta (e sul PC mostra la notifica).
function daLink(u){try{const x=new URL(u);return{id:x.searchParams.get("vedi"),fatto:x.searchParams.get("fatto")}}catch(e){return{}}}
async function segnaFattoDaRomolo(id,quando){const i=vivi(items).find(x=>x.id===id);if(!i||i.fatta)return false;
 await safe(()=>save("richieste",{...i,fatta:true,avanzamento:"fatta da Romolo",fattaDa:"Romolo",fattaIl:quando||Date.now(),storia:[...(i.storia||[]),{q:quando||Date.now(),cosa:"Romolo ha premuto Fatto",perche:""}].slice(-20)}));return true}
async function mostraNotifica(titolo,testo,url){if(!notificheLocali()||!("Notification" in window)||Notification.permission!=="granted")return;
 try{const r=await navigator.serviceWorker.getRegistration();if(r){r.showNotification(titolo,{body:testo,icon:"icons/icon-192.png",data:{url},tag:url||titolo});return}}catch(e){}
 try{const n=new Notification(titolo,{body:testo,icon:"icons/icon-192.png"});n.onclick=()=>{focus();n.close()}}catch(e){}}
async function gestisciMessaggio(m,dalVivo){
 if(!m||m.event!=="message")return;const visti=leggiJ(NT.visti,[]);if(visti.includes(m.id))return;
 visti.push(m.id);localStorage.setItem(NT.visti,JSON.stringify(visti.slice(-200)));localStorage.setItem(NT.ultimo,m.id);
 const l=daLink(m.click||"");
 if(l.fatto==="romolo"&&l.id){const ok=await segnaFattoDaRomolo(l.id,m.time*1000);if(ok)status("Romolo ha fatto: "+(m.message||""))}
 if(dalVivo||Date.now()/1000-m.time<600)mostraNotifica(m.title||"Il mio assistente",m.message||"",m.click)}
let ntES=null;
async function ascoltaCanale(){
 if(!topicF())return;if(ntES){ntES.close();ntES=null}
 const since=conf(NT.ultimo)||"12h";
 try{const r=await fetch(`${NT.server}/${topicF()}/json?poll=1&since=${encodeURIComponent(since)}`);const t=await r.text();
  for(const riga of t.split("\n").filter(Boolean)){try{await gestisciMessaggio(JSON.parse(riga),false)}catch(e){}}}catch(e){}
 if(!("EventSource" in window))return;
 ntES=new EventSource(`${NT.server}/${topicF()}/sse?since=${encodeURIComponent(conf(NT.ultimo)||"1m")}`);
 ntES.onmessage=e=>{try{gestisciMessaggio(JSON.parse(e.data),true)}catch(x){}}
 ascoltaAltri()}

// ---------- Sincronizzazione al volo tra PC, telefono e Romolo ----------
// Appena un dispositivo salva i dati su GitHub, manda un "campanello" muto su un canale ntfy a parte
// (nessuna app ntfy lo segue, quindi non suona mai): gli altri dispositivi aperti lo sentono e si aggiornano subito.
const topicS=()=>topicF()?topicF()+"-s":"";
const DISP=conf("ass_disp")||(()=>{const x="d"+Math.random().toString(36).slice(2,10);localStorage.setItem("ass_disp",x);return x})();
let ultimoAvviso=0,avvisoT=null; // al massimo un campanello ogni 15 secondi
function avvisaAltri(){if(!topicS()||!navigator.onLine)return;clearTimeout(avvisoT);const att=Math.max(0,ultimoAvviso+15000-Date.now());
 avvisoT=setTimeout(()=>{ultimoAvviso=Date.now();ntfyManda({topic:topicS(),message:DISP,priority:1}).catch(()=>{})},att)}
let ntS=null;
function ascoltaAltri(){
 if(!topicS()||!("EventSource" in window))return;if(ntS)ntS.close();
 ntS=new EventSource(`${NT.server}/${topicS()}/sse`);
 ntS.onmessage=e=>{try{const m=JSON.parse(e.data);if(m.event==="message"&&m.message!==DISP)pianificaSync()}catch(x){}}}

// ---------- Pannello ----------
function pannelloNotifiche(){
 const s=$("#settings");
 const disegna=()=>{
  const ora=el("input",{type:"time",value:oraDefault()}),prima=el("input",{type:"number",min:"0",max:"240",step:"5",value:String(minutiPrima()),style:"max-width:90px"});
  const chk=(k,val,testo)=>{const c=el("input",{type:"checkbox"});c.checked=val;c.onchange=()=>{localStorage.setItem(k,c.checked?"1":"0");if(k===NT.locali&&c.checked&&"Notification" in window)Notification.requestPermission().then(()=>disegna())};return el("label",{class:"chk"},c," ",testo)};
  const box=el("div",{class:"box"},el("strong",{},"Notifiche e Romolo"),
   el("small",{},"Le notifiche passano da ntfy (gratis). Funzionano anche con l'app chiusa."),
   el("label",{},"Il tuo canale",el("input",{type:"text",readonly:"",value:topicF()})),
   el("div",{class:"row"},el("a",{class:"btn",href:`ntfy://ntfy.sh/${topicF()}?display=Il%20mio%20assistente`},"Aggiungilo all'app ntfy"),
    el("button",{type:"button",onclick:()=>copia(topicF())},"Copia nome"),
    el("button",{type:"button",onclick:()=>prova(topicF(),"Prova: le notifiche funzionano.")},"Prova")),
   el("small",{},"Sul telefono: tocca «Aggiungilo all'app ntfy». Se non si apre, in ntfy tocca + e incolla il nome. Sul PC le mostra l'app stessa (spunta qui sotto)."),
   el("label",{},"Canale di Romolo",el("input",{type:"text",readonly:"",value:topicR()})),
   el("div",{class:"row"},el("button",{type:"button",onclick:()=>invitaRomolo()},"Manda l'invito a Romolo"),
    el("button",{type:"button",onclick:()=>prova(topicR(),"Prova da Francesco: se la vedi, funziona.")},"Prova Romolo")),
   el("label",{},"Ora dei promemoria quando non dici l'ora",ora),
   el("label",{},"Appuntamenti: avvisami minuti prima",prima),
   chk(NT.mic,micAuto(),"Microfono acceso quando apro l'app (per «Ok Google, apri Agenda Gas»)"),
   chk(NT.locali,notificheLocali(),"Mostra le notifiche anche da questa app (consigliato sul PC)"+("Notification" in window&&Notification.permission==="denied"?" · bloccate nel browser: sbloccale dal lucchetto":"")),
   notificheLocali()&&"Notification" in window&&Notification.permission==="default"?el("div",{class:"row"},el("button",{type:"button",onclick:()=>Notification.requestPermission().then(()=>disegna())},"Attiva le notifiche su questo dispositivo")):null,
   el("div",{class:"row"},el("button",{class:"pri",type:"button",onclick:()=>{setPref(NT.ora,ora.value||"08:30");setPref(NT.prima,String(parseInt(prima.value,10)||0));
     localStorage.removeItem(NT.inviati);pianificaNotifiche();s.hidden=true;status("Notifiche salvate.")}},"Salva"),
    el("button",{type:"button",onclick:()=>s.hidden=true},"Chiudi")),
   el("details",{},el("summary",{},"Cambia i canali"),el("small",{},"Solo se qualcuno ha scoperto il nome. Poi vanno riaggiunti in ntfy su tutti i telefoni e sul PC rifai il link di configurazione."),
    el("button",{type:"button",onclick:async()=>{await creaCanali(true);localStorage.removeItem(NT.inviati);localStorage.removeItem(NT.ultimo);ascoltaCanale();disegna()}},"Crea canali nuovi")));
  s.replaceChildren(box);s.hidden=false};
 creaCanali().then(disegna)}
async function copia(t){try{await navigator.clipboard.writeText(t);status("Copiato.")}catch(e){prompt("Copia:",t)}}
async function prova(topic,testo){try{await ntfyManda({topic,title:"Il mio assistente",message:testo,tags:["bell"]});status("Notifica di prova mandata.")}catch(e){status("Non riesco a mandare la notifica: controlla la rete.")}}

// ---------- Avvio ----------
{const vecchio=salvaLocale;salvaLocale=function(){vecchio();pianificaNotifiche()}} // ogni salvataggio o sincronizzazione ricontrolla le notifiche
// Link da una notifica: ?vedi=<id> apre la cosa; &fatto=romolo la segna fatta
let apertoDaNotifica=false;
{const p=new URLSearchParams(location.search);const id=p.get("vedi");
 if(id){apertoDaNotifica=true;setTimeout(async()=>{if(p.get("fatto")==="romolo")await segnaFattoDaRomolo(id);const i=vivi(items).find(x=>x.id===id);
  if(i){tab=i.fatta?"Fatte":"Scadenze";$("#search").value=i.cosa.slice(0,40);render();vaiAmbiente(2);status((i.fatta?"Fatta: ":"")+i.cosa)}},400);
  window.history.replaceState(null,"",location.pathname)}}
// Microfono acceso all'apertura (e quando torni all'app dopo un po', es. "Ok Google, apri Agenda Gas")
function micDaSolo(){if(!apriMic||busy||listening||!$("#settings").hidden)return;vaiAmbiente(1);micAutomatico=true;apriMic()}
{const p=new URLSearchParams(location.search);const forza=p.get("parla")==="1";if(forza)window.history.replaceState(null,"",location.pathname);
 if((forza||micAuto())&&!apertoDaNotifica)setTimeout(micDaSolo,700);
 let via=0;document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"){via=Date.now();return}
  if(micAuto()&&via&&Date.now()-via>20000)setTimeout(micDaSolo,400);ascoltaCanale()})}
creaCanali().then(()=>{pianificaNotifiche();ascoltaCanale()});
setInterval(pianificaNotifiche,30*6e4); // il PC acceso programma man mano i promemoria più lontani
window.addEventListener("online",ascoltaCanale);
