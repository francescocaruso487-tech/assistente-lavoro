// IA con più fornitori gratuiti e rotazione automatica (stesso sistema dell'app Super Agente).
// Le chiavi restano SOLO in questo dispositivo (localStorage): non vanno mai su GitHub né nel Gist.
const IA_K = {key:"ass_gemini_key", okey:"ass_or_key", gkey:"ass_groq_key", skey:"ass_sn_key", ckey:"ass_co_key", omod:"ass_or_scelto", gmod:"ass_model"};
const FORN = [
 {id:"openrouter", nome:"OpenRouter", icona:"🟣", k:"okey", url:"https://openrouter.ai/api/v1", sito:"https://openrouter.ai/keys", ph:"Inizia con sk-or-", limite:"50 richieste al giorno (1000 dopo una ricarica di 10 $)", nota:"tanti modelli gratuiti, cambiano spesso"},
 {id:"groq", nome:"Groq", icona:"🟠", k:"gkey", url:"https://api.groq.com/openai/v1", sito:"https://console.groq.com/keys", ph:"Inizia con gsk_", limite:"circa 1000 al giorno per modello", nota:"velocissima"},
 {id:"sambanova", nome:"SambaNova", icona:"🟢", k:"skey", url:"https://api.sambanova.ai/v1", sito:"https://cloud.sambanova.ai/apis", ph:"Incolla la chiave SambaNova", limite:"circa 20 al giorno per modello", nota:"gpt-oss, DeepSeek, Llama"},
 {id:"cohere", nome:"Cohere", icona:"🟤", k:"ckey", url:"https://api.cohere.ai/compatibility/v1", sito:"https://dashboard.cohere.com/api-keys", ph:"Incolla la chiave Cohere (Trial)", limite:"circa 1000 al mese", nota:"Command"},
 {id:"google", nome:"Google Gemini", icona:"🔵", k:"key", sito:"https://aistudio.google.com/apikey", ph:"Inizia con AQ. o AIza", limite:"circa 20 al giorno per modello Flash", nota:"usata per ultima, per risparmiarla"}];
const GEMINI_MOD = ["gemini-3.6-flash","gemini-3.8-flash","gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-flash-latest"];
const GROQ_MOD = ["openai/gpt-oss-120b","llama-3.3-70b-versatile","qwen/qwen3.8-27b","openai/gpt-oss-20b"]; // di riserva: di solito l'elenco si legge online con la chiave
const SN_MOD = ["gpt-oss-120b","GLM-5.3","MiniMax-M3.1-Flash","gemma-4-31B-it"];
const CO_MOD = ["command-a-plus-05-2026","command-a-03-2025","command-r-plus-08-2024"];
const OR_AUTO = "openrouter/free", OR_RISERVA = ["deepseek/deepseek-chat-v3-0324:free","meta-llama/llama-3.3-70b-instruct:free","openai/gpt-oss-120b:free","google/gemma-4-31b-it:free",OR_AUTO];
const TENTATIVI = 6; // al massimo 6 tentativi per domanda tra le IA gratuite; poi Google
const iaGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const iaPut = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const chiave = f => (localStorage.getItem(IA_K[f.k]) || "").trim();
const haIA = () => FORN.some(f => chiave(f));
const fineChiave = f => { const c = chiave(f); return c ? "…" + c.slice(-4) : ""; };
const aPagamento = id => id && id !== OR_AUTO && !/:free$/.test(id);
const domaniUTC = () => { const d = new Date(); d.setUTCHours(24, 0, 5, 0); return d.getTime(); };

// ---------- modelli: OpenRouter scarica ogni giorno l'elenco dei gratuiti (pubblico, senza chiave) ----------
const OR_PREF = [/deepseek/, /qwen-?3|qwen-?4/, /llama-?4|llama-3\.3-70b/, /gpt-oss-120b/, /nemotron.*(ultra|super)/, /kimi|glm-?[45]|minimax/, /gemma-?[34]/, /mistral/];
async function modelliOR(forza) {
 const c = iaGet("ass_or_modelli", null);
 if (!forza && c && Date.now() - c.t < 864e5 && (c.auto || []).length) return c;
 const r = await conTempo("https://openrouter.ai/api/v1/models", {}, 20000); if (!r.ok) throw new Error("rete " + r.status);
 const dati = (await r.json()).data || [];
 const pt = id => { const i = OR_PREF.findIndex(x => x.test(id)); return i < 0 ? 99 : i; };
 const testo = m => ((m.architecture || {}).output_modalities || ["text"]).includes("text");
 const taglia = id => { const m = id.match(/(\d+(?:\.\d+)?)b(?![a-z])/i); return m ? +m[1] : 0; };
 const tutti = dati.filter(m => /:free$/.test(m.id) && testo(m) && !/guard|embed|rerank|moderation/i.test(m.id))
  .sort((a, b) => pt(a.id) - pt(b.id) || (b.context_length || 0) - (a.context_length || 0))
  .map(m => ({id: m.id, nome: (m.name || m.id).replace(/\s*\(free\)\s*$/i, ""), ctx: m.context_length || 0}));
 if (!tutti.length) throw new Error("nessun modello gratuito");
 // giro automatico: niente modelli piccoli, solo-codice o solo-immagini; contesto di almeno 32 mila
 const auto = tutti.filter(m => m.ctx >= 32000 && !/coder|code|vl\b|-vl|vision|omni|nano|tiny/i.test(m.id) && !(taglia(m.id) && taglia(m.id) < 20)).map(m => m.id).slice(0, 10);
 auto.push(OR_AUTO);
 const FAM = [["Claude", /^anthropic\/claude/], ["GPT", /^openai\/(gpt|o\d)/], ["Gemini", /^google\/gemini/], ["DeepSeek", /^deepseek\//], ["Llama", /^meta(-llama)?\//], ["Qwen", /^qwen\//], ["Mistral", /^mistralai\//]];
 const prezzo = m => +((m.pricing || {}).prompt || 0) * 1e6;
 const paga = [];
 for (const [fam, re] of FAM) dati.filter(m => re.test(m.id) && !/:free$|:extended$|:thinking$|guard|embed|image|audio|realtime|search/i.test(m.id) && prezzo(m) > 0 && testo(m))
  .sort((a, b) => (b.created || 0) - (a.created || 0)).slice(0, 3).forEach(m => paga.push({id: m.id, fam, nome: (m.name || m.id).replace(/^[^:]+:\s*/, ""), pin: prezzo(m), pout: +((m.pricing || {}).completion || 0) * 1e6}));
 // modelli gratuiti che sanno leggere le foto (per le foto dei fogli quando Google non risponde)
 const visione = dati.filter(m => /:free$/.test(m.id) && testo(m) && ((m.architecture || {}).input_modalities || []).includes("image")).sort((a, b) => pt(a.id) - pt(b.id) || (b.context_length || 0) - (a.context_length || 0)).map(m => m.id).slice(0, 4);
 const o = {t: Date.now(), auto, tutti, paga, visione}; iaPut("ass_or_modelli", o); return o;
}
async function modelliDi(f) {
 if (f.id === "openrouter") { const el = await modelliOR().catch(() => ({auto: OR_RISERVA})); const sc = localStorage.getItem(IA_K.omod) || ""; return sc ? [sc, ...el.auto.filter(x => x !== sc)] : el.auto; }
 if (f.id === "groq") return modelliForn(f, GROQ_MOD, [/gpt-oss-120b/i, /qwen/i, /llama-3\.3-70b|llama-4|maverick/i, /kimi|glm|minimax|deepseek|muse/i, /gpt-oss-20b/i]);
 if (f.id === "sambanova") return modelliForn(f, SN_MOD, [/gpt-oss-120b/i, /deepseek/i, /glm/i, /minimax/i, /qwen/i, /llama/i, /gemma/i]);
 if (f.id === "cohere") return modelliForn(f, CO_MOD, [/command-a-plus/i, /^command-a-\d/i, /command-a/i, /command-r-plus/i, /command-r/i]).then(l => l.slice(0, 3));
 const sc = localStorage.getItem(IA_K.gmod) || ""; return [...new Set([sc, ...GEMINI_MOD].filter(Boolean))];
}

// Groq, SambaNova e Cohere: l'elenco dei modelli si legge online con la tua chiave (cambia spesso), un giorno in memoria
async function modelliForn(f, riserva, pref) {
 const k = chiave(f), c = iaGet("ass_modelli_" + f.id, null);
 if (c && c.k === k.slice(-6) && Date.now() - c.t < 864e5 && c.lista.length) return c.lista;
 try {
  const url = f.id === "cohere" ? "https://api.cohere.com/v1/models?endpoint=chat&page_size=100" : f.url + "/models";
  const r = await conTempo(url, {headers: {Authorization: "Bearer " + k}}, 15000); if (!r.ok) throw new Error();
  const d = await r.json(); const ids = (d.data || d.models || []).map(m => m.id || m.name).filter(Boolean);
  const pt = x => { const i = pref.findIndex(re => re.test(x)); return i < 0 ? 99 : i; };
  const lista = ids.filter(x => !/embed|whisper|rerank|guard|tts|audio|image|vision|transcribe|orpheus|playai|compound|-vl|r7b|-instant|(^|[^0-9.])(1|3|7|8)b\b|nightly/i.test(x) && pt(x) < 99).sort((a, b) => pt(a) - pt(b)).slice(0, 5);
  if (!lista.length) throw new Error();
  iaPut("ass_modelli_" + f.id, {k: k.slice(-6), t: Date.now(), lista}); return lista;
 } catch (e) { return riserva; }
}

// ---------- chiamate ----------
function conTempo(url, opz, ms) {
 const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
 return fetch(url, {...opz, signal: c.signal}).catch(e => { const x = new Error(e.name === "AbortError" ? "troppo lenta" : "rete"); x.stato = e.name === "AbortError" ? 408 : 0; throw x; }).finally(() => clearTimeout(t));
}
async function chiamaOAI(f, k, modello, prompt, maxTok, foto) {
 const h = {"Content-Type": "application/json", Authorization: "Bearer " + k};
 if (f.id === "openrouter") { h["HTTP-Referer"] = location.origin + location.pathname; h["X-Title"] = "Il mio assistente"; }
 const r = await conTempo(f.url + "/chat/completions", {method: "POST", headers: h, body: JSON.stringify({model: modello, messages: [{role: "user", content: foto && foto.length ? [{type: "text", text: prompt}, ...foto.map(u => ({type: "image_url", image_url: {url: u}}))] : prompt}], temperature: 0.2, max_tokens: maxTok || 4096})}, 60000);
 const d = await r.json().catch(() => ({}));
 contaUso(f.nome, modello, r.status, (d.usage || {}).total_tokens);
 const err = d.error || (((d.choices || [])[0] || {}).error) || (!r.ok && d.message ? {message: d.message} : null);
 if (!r.ok || err) { const em = err && (err.message || err); const e = new Error(typeof em === "string" ? em : "errore " + r.status); e.stato = r.ok ? +((err || {}).code) || 500 : r.status; throw e; }
 return ((((d.choices || [])[0] || {}).message || {}).content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}
async function chiamaGoogle(k, modello, prompt, foto) {
 const url = `https://generativelanguage.googleapis.com/v1beta/models/${modello}:generateContent`;
 const parti = [...(foto || []).map(u => ({inline_data: {mime_type: u.slice(5, u.indexOf(";")), data: u.slice(u.indexOf(",") + 1)}})), {text: prompt}];
 const body = JSON.stringify({contents: [{role: "user", parts: parti}], generationConfig: {temperature: 0.2, responseMimeType: "application/json"}});
 let r = await conTempo(url, {method: "POST", headers: {"Content-Type": "application/json", "x-goog-api-key": k}, body}, 60000);
 if (r.status === 401 || r.status === 403) r = await conTempo(url + "?key=" + encodeURIComponent(k), {method: "POST", headers: {"Content-Type": "application/json"}, body}, 60000); // chiavi nuove "AQ." e vecchie "AIza"
 const d = await r.json().catch(() => ({}));
 contaUso("Google Gemini", modello, r.status, (d.usageMetadata || {}).totalTokenCount);
 if (!r.ok) { const e = new Error(((d.error || {}).status || "") + " " + ((d.error || {}).message || "errore " + r.status)); e.stato = r.status === 400 && /api key|API_KEY/i.test(JSON.stringify(d)) ? 401 : r.status; throw e; }
 return ((d.candidates || [])[0] || {}).content?.parts?.map(p => p.text || "").join("") || "";
}
function leggiJSON(t) { const s = t.indexOf("{"), e = t.lastIndexOf("}"); if (s < 0 || e < s) { const x = new Error("risposta non in JSON"); x.stato = 422; throw x; } try { return JSON.parse(t.slice(s, e + 1)); } catch (err) { const x = new Error("JSON non valido"); x.stato = 422; throw x; } }

// Fa la domanda: prima le IA gratuite (OpenRouter → Groq → SambaNova → Cohere), Google per ultima.
// Se un modello è occupato o ha finito le richieste passa al successivo; il modello bloccato si salta per 1 ora.
async function chiediIA(prompt, opz = {}) {
 const salta = iaGet("ass_ia_skip", {}), ora = Date.now(), sk = (x, ms) => { salta[x] = ms; iaPut("ass_ia_skip", salta); };
 const libere = FORN.filter(f => f.id !== "google" && chiave(f) && !(salta[f.id] > ora) && (!opz.solo || opz.solo === f.id));
 const google = FORN.find(f => f.id === "google");
 let n = 0, ultimo = null; const errori = [];
 const giro = async (f, max) => {
  const k = chiave(f);
  const lista = (opz.foto && f.id === "openrouter" ? ((await modelliOR().catch(() => ({}))).visione || []) : await modelliDi(f)).filter(m => !(salta[f.id + ":" + m] > Date.now()));
  for (const m of lista) {
   if (n >= max) return null; n++;
   if (opz.passo) opz.passo(`${f.nome} (${m.replace(/:free$/, "")})…`);
   try {
    const t = f.id === "google" ? await chiamaGoogle(k, m, prompt, opz.foto) : await chiamaOAI(f, k, m, prompt, opz.maxTok, opz.foto);
    return {json: leggiJSON(t), fornitore: f.nome, modello: m === OR_AUTO ? "scelta di OpenRouter" : m.replace(/:free$/, "")};
   } catch (e) {
    ultimo = e; e.modello = m.replace(/:free$/, ""); errori.push(e.stato); const s = e.stato, msg = e.message || "";
    if (s === 401 || (s === 403 && f.id !== "openrouter")) { sk(f.id, Date.now() + 36e5); return null; } // chiave non valida: salto l'IA per un'ora
    if (s === 402) { if (aPagamento(m)) { sk(f.id + ":" + m, Date.now() + 6 * 36e5); continue; } sk(f.id, domaniUTC()); return null; }
    if (s === 429 && f.id === "openrouter" && /per.?day|daily|giorn/i.test(msg)) { sk(f.id, domaniUTC()); return null; }
    if (s === 429 && /per.?min|per minute|tpm|rpm/i.test(msg)) { sk(f.id, Date.now() + 65000); return null; } // limite al minuto: si aspetta un minuto, non si bruciano i modelli
    if (s === 429 && f.id === "cohere" && /month|trial|quota/i.test(msg)) { sk(f.id, domaniUTC()); return null; }
    if (s === 0 && f.id !== "google") { sk(f.id, Date.now() + 36e5); return null; } // il telefono non la raggiunge
    if (s === 404) sk(f.id + ":" + m, Date.now() + 7 * 864e5);
    else if (s === 400) sk(f.id + ":" + m, Date.now() + 864e5);
    else if (s === 422) sk(f.id + ":" + m, Date.now() + 36e5); // non sa rispondere nel formato giusto
    else sk(f.id + ":" + m, Date.now() + 36e5); // occupato, limite, troppo lento, domanda troppo lunga: salto il modello per 1 ora
   }
  }
  return null;
 };
 if (opz.foto && opz.foto.length) { // le foto le legge prima Google (è la più brava), poi i modelli gratuiti di OpenRouter che vedono le immagini
  if (chiave(google) && !(salta.google > ora)) { const r = await giro(google, 3); if (r) return r; }
  const orf = libere.find(f => f.id === "openrouter"); if (orf) { n = 0; const r = await giro(orf, 3); if (r) return r; }
 } else {
 for (const f of libere) { const r = await giro(f, TENTATIVI); if (r) return r; if (n >= TENTATIVI) break; }
 if (chiave(google) && !(salta.google > ora) && (!opz.solo || opz.solo === "google")) { n = 0; const r = await giro(google, 3); if (r) return r; }
 }
 const e = new Error("nessuna IA ha risposto"); e.dettaglio = ultimo ? (ultimo.modello ? ultimo.modello + ": " : "") + (ultimo.stato ? "errore " + ultimo.stato + " " : "") + String(ultimo.message || "").slice(0, 140) : "";
 e.code = errori.length && errori.every(s => s === 0) ? "browser" : !haIA() ? "nochiave" : errori.length && errori.every(s => s === 401 || s === 403) ? "chiave" : errori.length && errori.every(s => s === 429 || s === 402) ? "limite" : !errori.length ? "limite" : "rete";
 throw e;
}

// ---------- 📊 consumi (solo su questo dispositivo) ----------
const giornoK = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
function contaUso(forn, modello, stato, tok) {
 const st = iaGet("ass_ia_uso", {}), g = (st[giornoK(new Date())] = st[giornoK(new Date())] || {}), x = (g[forn] = g[forn] || [0, 0, 0]);
 x[0]++; x[1] += +tok || 0; if (stato === 429) x[2]++;
 const ks = Object.keys(st).sort(); while (ks.length > 100) delete st[ks.shift()];
 iaPut("ass_ia_uso", st); const b = document.getElementById("buso"); if (b) b.textContent = "📊 " + usoOggi().n;
}
function sommaUso(da, a) { const r = {}; for (const [d, g] of Object.entries(iaGet("ass_ia_uso", {}))) if (d >= da && d <= a) for (const [f, v] of Object.entries(g)) { const x = (r[f] = r[f] || [0, 0, 0]); x[0] += v[0]; x[1] += v[1]; x[2] += v[2] || 0; } return r; }
function usoOggi() { const o = sommaUso(giornoK(new Date()), giornoK(new Date())); return {n: Object.values(o).reduce((a, x) => a + x[0], 0), q: Object.values(o).reduce((a, x) => a + x[2], 0)}; }
const nTok = t => !t ? "—" : t >= 1e6 ? (t / 1e6).toLocaleString("it-IT", {maximumFractionDigits: 1}) + " mln" : t >= 1000 ? Math.round(t / 1000).toLocaleString("it-IT") + " mila" : String(t);

function foglio(titolo, ...corpo) {
 const ov = el("div", {class: "modal", onclick: e => { if (e.target === ov) ov.remove(); }});
 const box = el("div", {class: "box iabox"}, el("div", {class: "iatop"}, el("strong", {}, titolo), el("button", {type: "button", class: "x", "aria-label": "Chiudi", onclick: () => ov.remove()}, "✕")), ...corpo);
 ov.append(box); document.body.append(ov); return {ov, box};
}
function pannelloUso() {
 const oggi = giornoK(new Date()), d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
 const O = sommaUso(oggi, oggi), W = sommaUso(giornoK(d), oggi), M = sommaUso(oggi.slice(0, 7) + "-01", oggi);
 const cella = x => el("span", {}, el("b", {}, String((x || [0])[0])), el("small", {}, nTok((x || [0, 0])[1]) + " tok"));
 const righe = el("div", {class: "usot"}, el("div", {class: "usoh"}, el("span", {}), el("span", {}, "Oggi"), el("span", {}, "Settimana"), el("span", {}, "Mese")),
  ...FORN.map(f => el("div", {class: "usor"}, el("span", {}, el("b", {}, f.icona + " " + f.nome), chiave(f) ? null : el("small", {class: "manca"}, "senza chiave"), (O[f.nome] || [])[2] ? el("small", {class: "warn"}, "⚠️ limite " + O[f.nome][2] + "×") : null), cella(O[f.nome]), cella(W[f.nome]), cella(M[f.nome]))));
 const st = iaGet("ass_ia_uso", {}), giorni = [];
 for (let i = 6; i >= 0; i--) { const g = new Date(); g.setDate(g.getDate() - i); const k = giornoK(g), v = st[k] || {}; giorni.push([g.toLocaleDateString("it-IT", {weekday: "short", day: "numeric"}), Object.values(v).reduce((a, x) => a + x[0], 0), v]); }
 const max = Math.max(1, ...giorni.map(g => g[1]));
 const barre = el("div", {class: "usog"}, el("b", {}, "Ultimi 7 giorni"), ...giorni.map(([n, tot, v]) => el("div", {class: "usob"}, el("span", {}, n), el("span", {class: "usobar"}, ...FORN.map(f => (v[f.nome] || [0])[0] ? el("i", {class: "u-" + f.id, style: `width:${(v[f.nome][0] / max * 100).toFixed(1)}%`, title: f.nome + ": " + v[f.nome][0]}) : null)), el("span", {}, String(tot)))),
  el("div", {class: "usoleg"}, ...FORN.map(f => el("span", {}, el("i", {class: "u-dot u-" + f.id}), f.nome))));
 const limiti = el("details", {}, el("summary", {}, "Limiti gratuiti di ogni IA"), ...FORN.map(f => el("div", {class: "comp"}, el("span", {}, f.icona + " " + f.nome), el("span", {}, f.limite))));
 const attive = FORN.filter(f => f.id !== "google" && chiave(f)).map(f => f.nome);
 const u = usoOggi();
 foglio("📊 Consumi delle IA", el("p", {}, `Oggi ${u.n} richieste da questo dispositivo.` + (u.q ? ` ${u.q} volte un'IA ha detto «limite raggiunto»: l'app è passata da sola alla successiva.` : "")),
  el("p", {class: "note"}, "🔁 Ordine: prima le gratuite (" + (attive.join(" → ") || "nessuna chiave ancora") + "), Google per ultima."), righe, barre, limiti,
  el("p", {class: "note"}, "Token = pezzetti di testo letti e scritti dall'IA. Sui piani gratuiti conta soprattutto il numero di richieste. La settimana parte dal lunedì. I conteggi sono di questo dispositivo."));
}

// ---------- 🔑 chiavi ----------
function pannelloChiavi() {
 const campi = {}, badge = {};
 // la chiave si salva DA SOLA appena la incolli, e resta finché non ne incolli una nuova (o tocchi «Togli»)
 const salvaChiave = (f, v) => { v = String(v || "").replace(/\s+/g, ""); if (v.length < 10 || v === chiave(f)) return;
  localStorage.setItem(IA_K[f.k], v); const s = iaGet("ass_ia_skip", {}); for (const k of Object.keys(s)) if (k === f.id || k.startsWith(f.id + ":")) delete s[k]; iaPut("ass_ia_skip", s);
  campi[f.id].value = ""; campi[f.id].placeholder = "Salvata (" + fineChiave(f) + "): incolla qui solo per cambiarla"; badge[f.id].className = "ok"; badge[f.id].textContent = "✅ salvata " + fineChiave(f);
  if (typeof status === "function") status(f.nome + ": chiave salvata."); };
 const prova = async (f, out) => {
  const v = campi[f.id].value.replace(/\s+/g, "");
  if (!v && !chiave(f)) { out.textContent = "Prima incolla la chiave."; return; }
  if (v) salvaChiave(f, v);
  const salta = iaGet("ass_ia_skip", {}); for (const k of Object.keys(salta)) if (k === f.id || k.startsWith(f.id + ":")) delete salta[k]; iaPut("ass_ia_skip", salta); localStorage.removeItem("ass_modelli_" + f.id);
  out.textContent = "⏳ Provo…"; const t0 = Date.now();
  try { const r = await chiediIA('Rispondi solo con questo JSON: {"ok":true}', {solo: f.id, maxTok: 1000}); out.textContent = `✅ Funziona: ha risposto ${r.modello} in ${((Date.now() - t0) / 1000).toFixed(1)} s.`; }
  catch (e) { const det = e.dettaglio ? " Dice: «" + e.dettaglio + "»" : "";
   out.textContent = "❌ " + (e.code === "chiave" ? "La chiave non viene accettata: ricopiala dal sito (tutta, senza spazi)." : e.code === "limite" ? "Richieste finite o occupata in questo momento: riprova più tardi." : e.code === "browser" ? "Il telefono non riesce a collegarsi a " + f.nome + " (rete o blocco del browser)." : "Non risponde.") + det; }
 };
 const blocchi = FORN.map(f => {
  const i = el("input", {type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "data-lpignore": "true", name: "k" + Math.random().toString(36).slice(2), style: "-webkit-text-security:disc", placeholder: chiave(f) ? "Salvata (" + fineChiave(f) + "): incolla qui solo per cambiarla" : f.ph});
  campi[f.id] = i; const out = el("small", {class: "iaout"});
  i.addEventListener("input", () => salvaChiave(f, i.value)); i.addEventListener("change", () => salvaChiave(f, i.value));
  badge[f.id] = el("span", {class: chiave(f) ? "ok" : "manca"}, chiave(f) ? "✅ salvata " + fineChiave(f) : "❌ manca");
  const togli = el("button", {type: "button", onclick: () => { if (togli.dataset.sure) { localStorage.removeItem(IA_K[f.k]); badge[f.id].className = "manca"; badge[f.id].textContent = "❌ manca"; i.placeholder = f.ph; togli.textContent = "Tolta"; } else { togli.dataset.sure = 1; togli.textContent = "Confermi?"; } }}, "Togli");
  const extra = [];
  if (f.id === "openrouter") {
   const s = el("select", {}); const riempi = () => { const c = iaGet("ass_or_modelli", null), sc = localStorage.getItem(IA_K.omod) || ""; s.replaceChildren(
     el("option", {value: ""}, "🔄 Automatico: sceglie l'app e cambia se uno è occupato"), el("option", {value: OR_AUTO}, "🎲 Lascia scegliere a OpenRouter"),
     el("optgroup", {label: `🆓 Gratuiti (${((c || {}).tutti || []).length})`}, ...((c || {}).tutti || []).map(m => el("option", {value: m.id}, m.nome + (m.ctx ? " · " + Math.round(m.ctx / 1000) + "k" : "")))),
     ...(((c || {}).paga || []).length ? [el("optgroup", {label: "💰 A pagamento: si usano solo se li scegli tu (servono crediti)"}, ...c.paga.map(m => el("option", {value: m.id}, `💰 ${m.fam} · ${m.nome} · ${m.pin.toFixed(2)}/${m.pout.toFixed(2)} $ per milione`)))] : [])); s.value = sc; };
   riempi(); s.dataset.ia = "omod"; campi.omod = s; s.onchange = () => localStorage.setItem(IA_K.omod, s.value);
   if (!iaGet("ass_or_modelli", null) || Date.now() - iaGet("ass_or_modelli", {}).t > 864e5) modelliOR(true).then(riempi).catch(() => {});
   extra.push(el("label", {}, "Modello", s), el("div", {class: "row"}, el("button", {type: "button", onclick: async ev => { ev.target.textContent = "Aggiorno…"; try { await modelliOR(true); riempi(); ev.target.textContent = "✓ Elenco aggiornato"; } catch (e) { ev.target.textContent = "Elenco non raggiungibile"; } }}, "🔄 Aggiorna l'elenco")));
  }
  if (f.id === "google") { const s = el("select", {}, ...GEMINI_MOD.map(m => el("option", {value: m}, m))); s.value = localStorage.getItem(IA_K.gmod) || GEMINI_MOD[0]; campi.gmod = s; s.onchange = () => localStorage.setItem(IA_K.gmod, s.value); extra.push(el("label", {}, "Modello preferito", s)); }
  return el("div", {class: "iaf"},
   el("div", {class: "iah"}, el("b", {}, f.icona + " " + f.nome), badge[f.id]),
   el("small", {}, f.nota + " · " + f.limite), i,
   el("div", {class: "row"}, el("a", {class: "btnlink", href: f.sito, target: "_blank", rel: "noopener"}, "Prendi la chiave sul sito"), el("button", {type: "button", onclick: () => prova(f, out)}, "🧪 Prova"), togli), out, ...extra);
 });
 const {ov} = foglio("🔑 Chiavi delle IA",
  el("p", {class: "note"}, "Incolla la chiave: si salva da sola e resta salvata finché non ne incolli una nuova. Ordine: OpenRouter → Groq → SambaNova → Cohere, Google per ultima. Se un modello è occupato o ha finito le richieste passo al successivo (al massimo 6 tentativi), e quel modello lo salto per un'ora. Le chiavi restano solo su questo dispositivo: non vanno su GitHub."),
  ...blocchi,
  el("div", {class: "row"}, el("button", {class: "pri", type: "button", onclick: () => {
   for (const f of FORN) salvaChiave(f, campi[f.id].value);
   if (campi.omod) localStorage.setItem(IA_K.omod, campi.omod.value); if (campi.gmod) localStorage.setItem(IA_K.gmod, campi.gmod.value);
   ov.remove(); if (typeof status === "function") status("Chiavi salvate.");
  }}, "Salva"), el("button", {type: "button", onclick: () => ov.remove()}, "Chiudi")));
}
