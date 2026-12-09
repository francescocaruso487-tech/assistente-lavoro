// Agenda Romolo: la lavagna dei compiti che Francesco affida a Romolo.
// • I compiti arrivano da un Gist "segreto" che l'app di Francesco aggiorna da sola (file agenda-romolo.json).
//   Questa app lo legge e basta: niente account, niente chiavi.
// • "Fatto" manda un messaggio sul canale ntfy di Francesco (lo stesso del pulsante Fatto nella notifica):
//   l'app di Francesco segna la cosa come fatta e la toglie dalla lavagna.
// • Il collegamento si fa una volta sola, aprendo il link che prepara Francesco (#c=...).
const FILE = "agenda-romolo.json", NTFY = "https://ntfy.sh";
const K = {cfg:"rom_cfg", dati:"rom_dati", etag:"rom_etag", premuti:"rom_premuti", ultimo:"rom_ntfy_ultimo", pronto:"rom_pronto"};
const PRIO = {subito:"Subito", oggi:"Oggi", "":"Quando puoi", info:"Da sapere"};
const ORDINE = {subito:0, oggi:1, "":2, info:3};
const $ = s => document.querySelector(s);
const leggi = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "") || d } catch (e) { return d } };
const scrivi = (k, v) => localStorage.setItem(k, JSON.stringify(v));
function el(t, a = {}, ...c) { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) { if (k.startsWith("on")) e[k] = v; else if (k === "class") e.className = v; else e.setAttribute(k, v) } e.append(...c.filter(x => x != null && x !== false)); return e }
function ico(d, cl = "ico") { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", cl); s.setAttribute("aria-hidden", "true"); s.innerHTML = d; return s }
const SPUNTA = '<path d="M5 12.5l4.5 4.5L19 7.5"/>';
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const oggi = () => iso(new Date());
const fmt = s => s ? s.split("-").reverse().slice(0, 2).join("/") : "";
const ora = t => new Date(t).toLocaleTimeString("it-IT", {hour: "2-digit", minute: "2-digit"});
const stato = m => $("#stato").textContent = m || "";
const avviso = m => $("#avviso").textContent = m || "";

let cfg = leggi(K.cfg, null), dati = leggi(K.dati, {compiti: [], fatti: []}), premuti = leggi(K.premuti, {}), vista = "fare";
const timer = {}; // compiti appena premuti: 5 secondi per ripensarci

// ---------- Collegamento (link di Francesco) ----------
{const m = location.hash.match(/c=([^&]+)/);
 if (m) { try { const c = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
   if (c.g && c.f) { if (!cfg || cfg.g !== c.g) { localStorage.removeItem(K.etag); localStorage.removeItem(K.dati); dati = {compiti: [], fatti: []} } cfg = c; scrivi(K.cfg, c) } } catch (e) {}
  window.history.replaceState(null, "", location.pathname) }}

// Aperta dalla notifica ("Apri app"): ?vedi=<id> mostra subito quel compito evidenziato
let daVedere = new URLSearchParams(location.search).get("vedi");
if (daVedere) window.history.replaceState(null, "", location.pathname);
function evidenzia() {
 if (!daVedere) return; const c = document.querySelector(`[data-id="${CSS.escape(daVedere)}"]`); if (!c) return;
 daVedere = null; c.classList.add("evid"); c.scrollIntoView({behavior: "smooth", block: "center"}); setTimeout(() => c.classList.remove("evid"), 4000)
}
// ---------- Lettura dei compiti ----------
let scaricando = false;
async function scarica() {
 if (!cfg || scaricando || !navigator.onLine) return; scaricando = true;
 try {
  let testo = null;
  const h = {Accept: "application/vnd.github+json"}; const et = localStorage.getItem(K.etag); if (et) h["If-None-Match"] = et;
  const r = await fetch("https://api.github.com/gists/" + cfg.g, {headers: h, cache: "no-store"});
  if (r.status === 304) testo = null;
  else if (r.ok) { const g = await r.json(); const f = g.files && g.files[FILE]; if (!f) throw new Error("file mancante");
   testo = f.truncated ? await (await fetch(f.raw_url, {cache: "no-store"})).text() : f.content;
   const e = r.headers.get("ETag"); if (e) localStorage.setItem(K.etag, e) }
  else if (cfg.u) testo = await (await fetch(`https://gist.githubusercontent.com/${cfg.u}/${cfg.g}/raw/${FILE}?t=${Date.now()}`, {cache: "no-store"})).text(); // GitHub ha chiesto una pausa: copia pubblica
  else throw new Error("GitHub " + r.status);
  if (testo != null) { const d = JSON.parse(testo); if (Array.isArray(d.compiti)) { // il Gist può essere un attimo più vecchio del messaggio al volo
   dati = (d.agg || 0) >= (dati.agg || 0) ? d : {...dati, fatti: unisciFatti(dati.fatti, d.fatti)}; scrivi(K.dati, dati) } }
  pulisciPremuti(); avviso(""); render();
  stato("Aggiornato alle " + ora(Date.now()));
 } catch (e) { console.error(e); stato("Non riesco ad aggiornare, riprovo tra poco.") }
 finally { scaricando = false }
}

// Lavagna arrivata al volo su ntfy (messaggio muto dell'app di Francesco): più veloce del Gist
function unisciFatti(a = [], b = []) { const m = new Map(); for (const f of [...a, ...b]) m.set(f.id, f); return [...m.values()] }
function applicaLavagna(testo) {
 let d; try { d = JSON.parse(testo) } catch (e) { return false }
 if (!d || !d.lav || !Array.isArray(d.compiti) || (d.agg || 0) <= (dati.agg || 0)) return false;
 dati = {...dati, agg: d.agg, compiti: d.compiti, fatti: unisciFatti(dati.fatti, d.fatti)}; scrivi(K.dati, dati);
 pulisciPremuti(); render(); stato("Aggiornato alle " + ora(Date.now())); return true
}
async function leggiAlVolo() { // all'apertura: l'ultima lavagna mandata nelle ultime 12 ore
 if (!cfg || !cfg.r || !navigator.onLine) return;
 try { const t = await (await fetch(`${NTFY}/${cfg.r}-s/json?poll=1&since=12h`, {cache: "no-store"})).text();
  const righe = t.split("\n").filter(Boolean).map(r => { try { return JSON.parse(r) } catch (e) { return null } }).filter(m => m && m.event === "message");
  for (const m of righe.reverse()) if (m.message && m.message.startsWith("{")) { applicaLavagna(m.message); break } } catch (e) {}
}
// Un compito premuto resta nascosto finché l'app di Francesco non lo segna fatto.
// Se però Francesco lo cambia dopo (per esempio lo riapre), torna sulla lavagna.
function nascosto(c) { const p = premuti[c.id]; return p && !((c.agg || 0) > p.quando + 60000) }
function pulisciPremuti() {
 const fatti = new Set((dati.fatti || []).map(x => x.id)), aperti = new Set((dati.compiti || []).map(x => x.id));
 for (const [id, p] of Object.entries(premuti)) {
  if (timer[id]) continue;
  if (fatti.has(id) || (!aperti.has(id) && Date.now() - p.quando > 864e5)) delete premuti[id];
  else if (aperti.has(id) && !nascosto(dati.compiti.find(x => x.id === id)) && p.inviato) delete premuti[id] }
 scrivi(K.premuti, premuti)
}

// ---------- Fatto ----------
const appFrancesco = () => new URL("../", location.href).href;
function premi(c) {
 premuti[c.id] = {cosa: c.cosa, polo: c.polo || "", persona: c.persona || "", quando: Date.now(), inviato: false}; scrivi(K.premuti, premuti);
 timer[c.id] = setTimeout(() => { delete timer[c.id]; invia(c.id) }, 5000); render()
}
function annulla(id) { clearTimeout(timer[id]); delete timer[id]; delete premuti[id]; scrivi(K.premuti, premuti); render() }
async function invia(id) {
 const p = premuti[id]; if (!p || p.inviato) return render();
 try {
  const r = await fetch(NTFY + "/", {method: "POST", body: JSON.stringify({topic: cfg.f, title: "Romolo ha fatto", message: p.cosa, tags: ["white_check_mark"],
   click: `${appFrancesco()}?vedi=${encodeURIComponent(id)}&fatto=romolo`})});
  if (!r.ok) throw new Error("ntfy " + r.status);
  p.inviato = true; scrivi(K.premuti, premuti); avviso("Fatto. Francesco lo vede subito.")
 } catch (e) { avviso("Segnato. Manca la rete: lo mando a Francesco appena torna.") }
 render()
}
function rimandaInSospeso() { for (const [id, p] of Object.entries(premuti)) if (!p.inviato && !timer[id]) invia(id) }

// ---------- Notifiche ntfy: nuovi compiti e "Fatto" premuto dalla notifica ----------
let es = null;
function ascolta() {
 if (!cfg || !cfg.r || !("EventSource" in window)) return; if (es) es.close();
 const since = localStorage.getItem(K.ultimo) || "1m";
 es = new EventSource(`${NTFY}/${cfg.r},${cfg.f}/sse?since=${encodeURIComponent(since)}`);
 es.onmessage = e => {
  let m; try { m = JSON.parse(e.data) } catch (x) { return }
  if (m.event !== "message") return; localStorage.setItem(K.ultimo, m.id);
  if (m.topic === cfg.f) { // canale di Francesco: interessa solo il "Fatto" premuto dalla notifica
   let u; try { u = new URL(m.click || "", location.href) } catch (x) { return }
   const id = u.searchParams.get("vedi");
   if (u.searchParams.get("fatto") !== "romolo" || !id) return;
   if (!premuti[id]) { const c = (dati.compiti || []).find(x => x.id === id);
    premuti[id] = {cosa: c ? c.cosa : m.message || "", polo: c && c.polo || "", persona: c && c.persona || "", quando: m.time * 1000, inviato: true}; scrivi(K.premuti, premuti); render() } }
  // Francesco ha affidato o cambiato un compito: rileggo tra qualche secondo (il tempo che la sua app lo salvi)
  for (const t of [4000, 15000, 45000]) setTimeout(scarica, t) }
 // Campanello muto: l'app di Francesco ha appena aggiornato la lavagna, la rileggo subito
 if (esS) esS.close();
 esS = new EventSource(`${NTFY}/${cfg.r}-s/sse`);
 esS.onmessage = e => { try { const m = JSON.parse(e.data); if (m.event !== "message") return; if (!applicaLavagna(m.message || "")) { scarica(); setTimeout(scarica, 3000) } } catch (x) {} }
}
let esS = null;

// ---------- Disegno ----------
function quando(c) {
 if (!c.scadenza) return null; const t = oggi();
 const app = c.tipo === "appuntamento", o = c.ora ? " alle " + c.ora : "";
 if (c.scadenza < t) return {testo: "In ritardo: era " + (app ? "il " : "entro il ") + fmt(c.scadenza) + o, tardi: true};
 if (c.scadenza === t) return {testo: (app ? "Oggi" : "Entro oggi") + o, tardi: false};
 const dom = new Date(); dom.setDate(dom.getDate() + 1);
 if (c.scadenza === iso(dom)) return {testo: (app ? "Domani" : "Entro domani") + o};
 const g = new Date(c.scadenza + "T12:00").toLocaleDateString("it-IT", {weekday: "long", day: "numeric", month: "long"});
 return {testo: (app ? "" : "Entro ") + g + o};
}
function cartellino(c) {
 const pr = c.priorita || "", q = quando(c), p = premuti[c.id];
 const box = el("article", {class: "compito " + pr + (p ? " premuto" : ""), "data-id": c.id},
  el("span", {class: "chip " + (pr || "normale")}, PRIO[pr] || "Quando puoi"),
  el("strong", {class: "cosa"}, c.cosa),
  [c.persona && "per " + c.persona, c.con && "con " + c.con, c.polo].filter(Boolean).length ? el("div", {class: "meta"}, [c.persona && "per " + c.persona, c.con && "con " + c.con, c.polo].filter(Boolean).join(" · ")) : null,
  q ? el("div", {class: "meta" + (q.tardi ? " tardi" : "")}, q.testo) : null,
  c.avanzamento ? el("div", {class: "meta"}, "Nota: " + c.avanzamento) : null);
 if (p) box.append(el("button", {class: "annulla", onclick: () => annulla(c.id)}, "Annulla, non l'ho fatto"));
 else box.append(el("button", {class: "fatto", onclick: () => premi(c)}, ico(SPUNTA), "Fatto"));
 return box
}
function lavagna(v) {
 const l = (dati.compiti || []).filter(c => !nascosto(c) || timer[c.id])
  .sort((a, b) => (ORDINE[a.priorita || ""] ?? 2) - (ORDINE[b.priorita || ""] ?? 2) || (a.scadenza || "9999").localeCompare(b.scadenza || "9999") || (a.ora || "99").localeCompare(b.ora || "99") || (a.assegnata || 0) - (b.assegnata || 0));
 const aperti = l.filter(c => !premuti[c.id]).length; $("#quanti").textContent = aperti ? String(aperti) : "";
 if (!l.length) return v.append(el("div", {class: "vuota"}, ico('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/>'), el("strong", {}, "Niente da fare"), "Quando Francesco ti affida un compito, lo trovi qui e ti arriva una notifica."));
 v.append(el("h2", {}, aperti === 1 ? "1 compito da fare" : aperti + " compiti da fare"), el("div", {class: "lavagna"}, ...l.map(cartellino)))
}
// Calendario dei fatti: in ogni giorno quante cose ha fatto Romolo; toccando il giorno si vede cosa e a che ora
let calRif = new Date(), calSel = oggi();
function tuttiFatti() {
 const m = new Map(); for (const f of dati.fatti || []) m.set(f.id, f);
 for (const [id, p] of Object.entries(premuti)) if (!m.has(id) && !timer[id]) m.set(id, {id, cosa: p.cosa, polo: p.polo, persona: p.persona, quando: p.quando});
 return [...m.values()]
}
function calendario(v) {
 const per = {}; for (const f of tuttiFatti()) (per[iso(new Date(f.quando))] ||= []).push(f);
 const d0 = new Date(calRif.getFullYear(), calRif.getMonth(), 1), inizio = new Date(d0); inizio.setDate(1 - ((d0.getDay() + 6) % 7));
 const sposta = n => { calRif = new Date(d0.getFullYear(), d0.getMonth() + n, 1); render() };
 v.append(el("div", {class: "calbar"}, el("button", {onclick: () => sposta(-1), "aria-label": "Mese prima"}, "‹"), el("strong", {}, d0.toLocaleDateString("it-IT", {month: "long", year: "numeric"})), el("button", {onclick: () => sposta(1), "aria-label": "Mese dopo"}, "›")));
 const g = el("div", {class: "cal"}, ...["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map(n => el("div", {class: "dow"}, n)));
 for (let k = 0; k < 42; k++) { const d = new Date(inizio); d.setDate(inizio.getDate() + k); const s = iso(d), n = (per[s] || []).length;
  g.append(el("div", {class: "gg" + (s === oggi() ? " oggi" : "") + (s === calSel ? " scelto" : "") + (d.getMonth() !== d0.getMonth() ? " fuori" : ""), onclick: () => { calSel = s; render() }},
   el("div", {class: "num"}, String(d.getDate())), n ? el("span", {class: "n"}, String(n)) : null)) }
 v.append(g);
 const sel = (per[calSel] || []).sort((a, b) => a.quando - b.quando);
 v.append(el("h2", {}, new Date(calSel + "T12:00").toLocaleDateString("it-IT", {weekday: "long", day: "numeric", month: "long"})),
  sel.length ? el("div", {class: "giorno"}, ...sel.map(f => el("div", {class: "riga"}, el("span", {class: "ora"}, ora(f.quando)), el("div", {}, el("div", {}, f.cosa), [f.persona && "per " + f.persona, f.polo].filter(Boolean).length ? el("div", {class: "meta"}, [f.persona && "per " + f.persona, f.polo].filter(Boolean).join(" · ")) : null))))
   : el("p", {class: "nota"}, "Niente fatto in questo giorno."))
}
// Primo avvio: niente collegamento, oppure collegato ma da installare
let installa = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installa = e; render() });
function benvenuto(v) {
 if (!cfg) return v.append(el("div", {class: "primo"}, el("h2", {}, "Manca il collegamento"), el("p", {}, "Chiedi a Francesco il link di Agenda Romolo e aprilo da questo telefono. Basta farlo una volta.")));
 const standalone = matchMedia("(display-mode: standalone)").matches;
 v.append(el("div", {class: "primo"}, el("h2", {}, "Benvenuto, Romolo"),
  el("p", {}, "Qui trovi i compiti che ti affida Francesco. Quando ne finisci uno, premi Fatto."),
  !standalone ? el("p", {}, installa ? el("button", {class: "fatto", onclick: async () => { installa.prompt(); await installa.userChoice; installa = null; render() }}, "1. Metti l'app sul telefono") : "1. Dal menu di Chrome (i tre puntini) scegli «Aggiungi a schermata Home» o «Installa app».") : null,
  el("p", {}, el("a", {class: "fatto", style: "text-decoration:none", href: `ntfy://ntfy.sh/${cfg.r}?display=Agenda%20Romolo`}, (standalone ? "1" : "2") + ". Attiva le notifiche (app ntfy)")),
  el("button", {class: "annulla", onclick: () => { localStorage.setItem(K.pronto, "1"); render() }}, "Ho finito, mostrami i compiti")))
}
function render() {
 $("#oggi").textContent = new Date().toLocaleDateString("it-IT", {weekday: "long", day: "numeric", month: "long"});
 $("#b-fare").classList.toggle("sel", vista === "fare"); $("#b-fatti").classList.toggle("sel", vista === "fatti");
 const v = $("#vista"); v.replaceChildren();
 $("#nav").hidden = !cfg || !localStorage.getItem(K.pronto);
 if ($("#nav").hidden) return benvenuto(v);
 if (vista === "fatti") calendario(v); else { lavagna(v); setTimeout(evidenzia, 50) }
}
if (daVedere) vista = "fare";
$("#b-fare").onclick = () => { vista = "fare"; render(); tacca() };
$("#b-fatti").onclick = () => { vista = "fatti"; render(); tacca() };
// Tasto indietro di Android: da "Fatti" torna a "Da fare"; solo da "Da fare" chiude l'app.
let guardia = false, ignora = false;
function tacca() {
 if (ignora) return;
 if (vista === "fatti" && !guardia) { history.pushState({romolo: 1}, ""); guardia = true }
 else if (vista !== "fatti" && guardia) { guardia = false; ignora = true; history.back(); setTimeout(() => { ignora = false }, 600) }
}
window.addEventListener("popstate", () => { if (ignora) { ignora = false; return } guardia = false; if (vista !== "fare") { vista = "fare"; render() } });
document.addEventListener("keydown", e => { if (e.key === "Escape" && vista !== "fare") { vista = "fare"; render(); tacca() } });

// ---------- Avvio ----------
render(); leggiAlVolo().then(scarica); ascolta(); rimandaInSospeso();
setInterval(() => { if (document.visibilityState === "visible") scarica() }, 120000);
setInterval(rimandaInSospeso, 30000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { leggiAlVolo().then(scarica); ascolta(); rimandaInSospeso(); render() } });
window.addEventListener("online", () => { scarica(); ascolta(); rimandaInSospeso() });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
