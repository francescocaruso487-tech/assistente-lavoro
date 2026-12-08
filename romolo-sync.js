// ---------- Agenda Romolo: la lavagna dei compiti affidati a Romolo ----------
// L'app di Romolo (cartella romolo/) non ha account né chiavi: legge un Gist "segreto" che questa app
// tiene aggiornato da sola (file agenda-romolo.json) con i compiti aperti affidati a Romolo e quelli che ha fatto.
// Il Gist lo crea il pulsante "Manda l'invito a Romolo"; dopo, ogni dispositivo con la sincronizzazione lo trova e lo aggiorna.
// Romolo preme Fatto -> messaggio sul tuo canale ntfy -> questa app segna la cosa fatta (notifiche.js).
const RG={file:"agenda-romolo.json",id:"ass_romolo_gist",owner:"ass_romolo_owner",firma:"ass_romolo_firma",cercato:"ass_romolo_cercato"};
const GIORNI_FATTI=120;
function lavagnaRomolo(){
 const t=Date.now()-GIORNI_FATTI*864e5,tutte=vivi(items);
 const compiti=tutte.filter(i=>!i.fatta&&i.chi==="Romolo").map(i=>({id:i.id,cosa:i.cosa,priorita:i.priorita||"",scadenza:i.scadenza||"",ora:i.ora||"",tipo:i.tipo||"",
  persona:i.persona||"",con:i.con||"",polo:i.polo||"",avanzamento:i.avanzamento||"",assegnata:i.assegnata||i.creata||0,agg:i.agg||0}));
 const fatti=tutte.filter(fattoDaRomolo).map(i=>({id:i.id,cosa:i.cosa,persona:i.persona||"",polo:i.polo||"",quando:quandoFatto(i)})).filter(f=>f.quando>=t).sort((a,b)=>a.quando-b.quando);
 return{v:1,compiti,fatti}}
async function trovaGistRomolo(forza){
 if(conf(RG.id))return conf(RG.id);
 if(!forza&&Date.now()-Number(conf(RG.cercato)||0)<36e5)return ""; // lo cerco al massimo una volta l'ora
 localStorage.setItem(RG.cercato,Date.now());
 const l=await gh("/gists?per_page=100");const g=l.filter(x=>x.files&&x.files[RG.file]).sort((a,b)=>a.created_at.localeCompare(b.created_at))[0];
 if(g){localStorage.setItem(RG.id,g.id);localStorage.setItem(RG.owner,(g.owner&&g.owner.login)||"");return g.id}
 return ""}
let romT=null,romInCorso=false;
function pianificaRomolo(){clearTimeout(romT);romT=setTimeout(()=>aggiornaRomolo().catch(e=>console.error(e)),2500)}
async function aggiornaRomolo(crea){
 if(!conf(K.tok)||!navigator.onLine||romInCorso)return;romInCorso=true;
 try{
  let gid=await trovaGistRomolo(crea);
  const dati=lavagnaRomolo(),firma=JSON.stringify(dati);
  if(!gid&&!crea)return;
  if(gid&&firma===conf(RG.firma))return gid;
  const content=JSON.stringify({...dati,agg:Date.now()});
  if(gid){try{await gh("/gists/"+gid,{method:"PATCH",body:JSON.stringify({files:{[RG.file]:{content}}})});if(topicR())ntfyManda({topic:topicR()+"-s",message:"agg",priority:1}).catch(()=>{})} // l'app di Romolo si aggiorna subito
   catch(e){if(e.status===404){localStorage.removeItem(RG.id);localStorage.removeItem(RG.firma);gid=""}else throw e}}
  if(!gid){if(!crea)return;const g=await gh("/gists",{method:"POST",body:JSON.stringify({description:"Agenda Romolo: compiti affidati (la legge l'app di Romolo, non cancellare)",public:false,files:{[RG.file]:{content}}})});
   gid=g.id;localStorage.setItem(RG.id,gid);localStorage.setItem(RG.owner,(g.owner&&g.owner.login)||"")}
  localStorage.setItem(RG.firma,firma);return gid}
 finally{romInCorso=false}}
// Link per il telefono di Romolo: apre la sua app già collegata (niente da configurare)
async function linkRomolo(){
 await creaCanali();const gid=await aggiornaRomolo(true);if(!gid)throw new Error("gist");
 const c=btoa(unescape(encodeURIComponent(JSON.stringify({g:gid,u:conf(RG.owner),f:topicF(),r:topicR()}))));
 return baseApp().replace(/[^/]*$/,"")+"romolo/#c="+encodeURIComponent(c)}
async function invitaRomolo(){
 if(!conf(K.tok)){status("Per l'app di Romolo serve la sincronizzazione con GitHub attiva (Impostazioni).");return}
 status("Preparo il link per Romolo…");let link;
 try{link=await linkRomolo()}catch(e){console.error(e);status("Non riesco a preparare il link: controlla la rete e riprova.");return}
 const testo=`Ciao Romolo, questa è la tua Agenda Romolo: qui trovi i compiti che ti affido.\n1. Apri questo link da Chrome sul telefono:\n${link}\n2. Tocca «Metti l'app sul telefono».\n3. Installa l'app "ntfy" dal Play Store e tocca «Attiva le notifiche».\nQuando finisci un compito premi Fatto. Francesco`;
 status("Link pronto.");
 if(navigator.share)navigator.share({text:testo}).catch(()=>copia(link));else window.open("https://wa.me/?text="+encodeURIComponent(testo),"_blank")}
// ogni salvataggio o sincronizzazione aggiorna anche la lavagna di Romolo (solo se è cambiato qualcosa che lo riguarda)
{const vecchio=salvaLocale;salvaLocale=function(){vecchio();pianificaRomolo()}}
pianificaRomolo();
