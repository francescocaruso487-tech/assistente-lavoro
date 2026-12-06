// Documenti: moduli PDF tipo, compilati dall'assistente, firmati col dito e mandati (WhatsApp/email).
// Usa pdf-lib (MIT, https://pdf-lib.js.org) caricata solo quando serve. Idee prese da SignuDoc (MIT).
// I PDF restano su questo dispositivo (IndexedDB "ass_doc"); la firma è una firma semplice, non quella digitale qualificata.

let PDFLib_ = null;
function caricaPdfLib() {
  if (PDFLib_) return Promise.resolve(PDFLib_);
  return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "lib/pdf-lib.min.js"; s.onload = () => { PDFLib_ = window.PDFLib; ok(PDFLib_); }; s.onerror = () => ko(new Error("pdf-lib non caricata")); document.head.append(s); });
}
function docDb(op, val) {
  return new Promise((ok, ko) => {
    const r = indexedDB.open("ass_doc", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("moduli", { keyPath: "id" });
    r.onerror = () => ko(r.error);
    r.onsuccess = () => { const t = r.result.transaction("moduli", op === "get" || op === "all" ? "readonly" : "readwrite").objectStore("moduli");
      const q = op === "get" ? t.get(val) : op === "all" ? t.getAll() : op === "del" ? t.delete(val) : t.put(val);
      q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); };
  });
}
const tipoCampo = f => { const L = PDFLib_ || window.PDFLib || {}; const is = c => L[c] && f instanceof L[c]; return is("PDFTextField") ? "testo" : is("PDFCheckBox") ? "casella" : is("PDFDropdown") || is("PDFOptionList") ? "scelta" : is("PDFRadioGroup") ? "opzione" : is("PDFSignature") ? "firma" : "altro"; };
const eCampoFirma = (nome, tipo) => tipo === "firma" || /firm|sign/i.test(nome);

// Legge i campi compilabili di un PDF
async function campiPdf(bytes) {
  const { PDFDocument } = await caricaPdfLib();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const form = doc.getForm();
  return form.getFields().map(f => { const tipo = tipoCampo(f); let opzioni;
    try { if (tipo === "scelta" || tipo === "opzione") opzioni = f.getOptions(); } catch (e) {}
    return { nome: f.getName(), tipo, opzioni }; });
}

async function caricaModulo() {
  const i = el("input", { type: "file", accept: "application/pdf,.pdf" });
  i.onchange = async () => {
    const file = i.files[0]; if (!file) return;
    try {
      status("Leggo il modulo…");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const campi = await campiPdf(bytes);
      const m = { id: newId(), nome: file.name.replace(/\.pdf$/i, ""), bytes, campi, creato: Date.now() };
      await docDb("put", m);
      status(campi.length ? `Modulo salvato: ${campi.length} campi da compilare.` : "Modulo salvato, ma non ha campi compilabili: per ora posso aggiungerci solo la firma.");
      render();
    } catch (e) { console.error(e); status("Non riesco ad aprire questo PDF."); }
  };
  i.click();
}

// Sezione "Moduli" nella pagina Cantieri
async function vistaModuli(box) {
  let l = []; try { l = await docDb("all"); } catch (e) {}
  l.sort((a, b) => a.nome.localeCompare(b.nome));
  box.replaceChildren(el("h2", {}, "Moduli tipo"),
    l.length ? el("div", { class: "grid" }, ...l.map(m => {
      let sure = false; const del = el("button", { onclick: async () => { if (!sure) { sure = true; del.textContent = "Confermi?"; return; } await docDb("del", m.id); vistaModuli(box); } }, "Togli");
      return el("div", { class: "it" }, el("strong", { class: "conico" }, ico("file"), m.nome),
        el("div", { class: "meta" }, m.campi.length ? m.campi.length + " campi compilabili" : "senza campi compilabili (solo firma)"),
        el("div", { class: "row" }, el("button", { onclick: () => compilaModulo(m) }, "Compila"), del));
    })) : el("p", { class: "note" }, "Carica un modulo PDF che compili spesso: l'assistente lo riempie da solo con i dati del cantiere, tu controlli e firmi col dito. I moduli restano su questo dispositivo."),
    el("div", { class: "row" }, el("button", { onclick: caricaModulo }, "Carica modulo PDF")));
}

// Firma col dito: si disegna una volta e si riusa
function padFirma(dopo) {
  const ov = el("div", { class: "modal" });
  const cv = el("canvas", { class: "firma", width: "900", height: "300" });
  const ctx = cv.getContext("2d"); ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#111";
  let giu = false, vuota = true;
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  cv.onpointerdown = e => { giu = true; vuota = false; cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); };
  cv.onpointermove = e => { if (!giu) return; ctx.lineTo(...pos(e)); ctx.stroke(); };
  cv.onpointerup = cv.onpointercancel = () => { giu = false; };
  const f = el("div", { class: "box" }, el("strong", {}, "Firma col dito"), el("p", { class: "note" }, "La salvo su questo dispositivo e la riuso nei prossimi moduli."), cv,
    el("div", { class: "row" },
      el("button", { class: "pri", type: "button", onclick: () => { if (vuota) return; const u = cv.toDataURL("image/png"); localStorage.setItem("ass_firma", u); ov.remove(); dopo(u); } }, "Usa questa firma"),
      el("button", { type: "button", onclick: () => { ctx.clearRect(0, 0, cv.width, cv.height); vuota = true; } }, "Rifai"),
      el("button", { type: "button", onclick: () => ov.remove() }, "Annulla")));
  ov.append(f); document.body.append(ov);
}

// Chiede all'IA i valori dei campi, partendo da cantiere/persona/polo
async function proponiValori(m, ctx) {
  const c = ctx.cantiere ? vivi(cantieri).find(x => x.nome === ctx.cantiere) : null;
  const p = ctx.persona ? trovaPersona(ctx.persona) : null;
  const dati = { oggi: today(), compilatore: "Francesco, Campania Gas", polo: ctx.polo || (c && c.polo) || (p && poliDi(p)[0]) || "",
    cantiere: c ? { nome: c.nome, numero: c.contratto, attivita: c.attivita, inizio: c.inizio, fine: fineAttuale(c), importo: importoAttuale(c), note: c.note } : ctx.cantiere || undefined,
    persona: p ? { nome: p.nome, ruolo: p.ruolo, ditta: p.azienda, telefono: p.telefono } : ctx.persona || undefined,
    collegati: c ? collegamentiCantiere(c).persone.slice(0, 8).map(n => { const q = trovaPersona(n) || { nome: n }; return { nome: q.nome, ruolo: q.ruolo, ditta: q.azienda }; }) : undefined,
    istruzioni: ctx.istruzioni || undefined };
  const campi = m.campi.filter(x => !eCampoFirma(x.nome, x.tipo));
  const r = await chiediIA(`Compila un modulo PDF di lavoro (impresa gas Campania Gas, committente Italgas). Modulo: ${JSON.stringify(m.nome)}.
Campi del modulo (nome tecnico, tipo, eventuali opzioni): ${JSON.stringify(campi)}
Dati disponibili: ${JSON.stringify(dati)}
Regole: metti un valore SOLO se lo sai dai dati; altrimenti lascia "". Date nel formato GG/MM/AAAA. Caselle: true o false. Per scelta/opzione usa esattamente una delle opzioni. Non inventare numeri, importi o nomi.
Rispondi SOLO con JSON: {"valori":{"<nome campo>":"valore"},"mancano":["campi importanti che non sai compilare"]}`);
  return r.json || {};
}

async function compilaModulo(m, ctx = {}) {
  const ov = el("div", { class: "modal", onclick: e => { if (e.target === ov) ov.remove(); } });
  const cant = el("select", {}, el("option", { value: "" }, "Nessuno"), ...vivi(cantieri).sort((a, b) => a.nome.localeCompare(b.nome)).map(c => el("option", { value: c.nome }, c.nome))); cant.value = ctx.cantiere || "";
  const pers = el("input", { type: "text", placeholder: "Persona o ditta (facoltativo)" }); pers.value = ctx.persona || "";
  const ist = el("input", { type: "text", placeholder: "Es. scavo dal 10 al 14, squadra di Antonio" }); ist.value = ctx.istruzioni || "";
  const lista = el("div", { class: "campi" });
  const valori = {}; let firma = localStorage.getItem("ass_firma") || "";
  const campi = m.campi.filter(x => !eCampoFirma(x.nome, x.tipo));
  const disegna = (mancano = []) => {
    lista.replaceChildren(...campi.map(x => {
      let inp;
      if (x.tipo === "casella") { inp = el("input", { type: "checkbox" }); inp.checked = valori[x.nome] === true || valori[x.nome] === "true"; inp.onchange = () => valori[x.nome] = inp.checked; }
      else if (x.opzioni && x.opzioni.length) { inp = el("select", {}, el("option", { value: "" }, "—"), ...x.opzioni.map(o => el("option", { value: o }, o))); inp.value = valori[x.nome] || ""; inp.onchange = () => valori[x.nome] = inp.value; }
      else { inp = el("input", { type: "text" }); inp.value = valori[x.nome] || ""; inp.oninput = () => valori[x.nome] = inp.value; }
      return el("label", { class: mancano.includes(x.nome) ? "manca" : "" }, x.nome, inp);
    }));
  };
  const stato = el("div", { class: "note" });
  const vediFirma = el("div", { class: "firma-mini" });
  const mostraFirma = () => vediFirma.replaceChildren(firma ? el("img", { src: firma, alt: "firma" }) : el("span", { class: "meta" }, "Nessuna firma"));
  mostraFirma();
  const auto = el("button", { type: "button", class: "pri", onclick: async () => {
    if (!haIA()) { stato.textContent = "Serve una chiave delle IA (pannello Chiavi)."; return; }
    auto.disabled = true; stato.textContent = "L'assistente sta compilando…";
    try { const r = await proponiValori(m, { cantiere: cant.value, persona: pers.value.trim(), istruzioni: ist.value.trim() });
      for (const [k, v] of Object.entries(r.valori || {})) if (campi.some(x => x.nome === k) && v !== "" && v != null) valori[k] = v;
      const mancano = (r.mancano || []).filter(Boolean);
      disegna(mancano.filter(n => campi.some(x => x.nome === n)));
      stato.textContent = mancano.length ? "Controlla i campi evidenziati: mancano " + mancano.join(", ") + "." : "Compilato. Controlla e poi crea il PDF.";
    } catch (e) { console.error(e); stato.textContent = "L'IA non ha risposto, riprova."; }
    auto.disabled = false; } }, "Fai compilare all'assistente");
  const crea = el("button", { type: "button", class: "pri", onclick: async () => {
    crea.disabled = true; stato.textContent = "Preparo il PDF…";
    try { const out = await creaPdf(m, valori, firma);
      const nome = `${m.nome}${cant.value ? " - " + cant.value : ""} ${today()}.pdf`.replace(/[\\/:*?"<>|]/g, "-");
      const file = new File([out], nome, { type: "application/pdf" });
      await save("note", { id: newId(), diario: true, testo: `Compilato il modulo ${m.nome}${cant.value ? " per " + cant.value : ""}${firma ? ", firmato" : ""}`, legati: pers.value.trim() ? [(trovaPersona(pers.value) || { nome: pers.value.trim() }).nome] : [], ditta: "", contratto: cant.value, polo: (vivi(cantieri).find(c => c.nome === cant.value) || {}).polo || "", creata: Date.now() });
      stato.textContent = "PDF pronto.";
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: nome }); } catch (e) {} }
      else scarica(nome, out, "application/pdf");
    } catch (e) { console.error(e); stato.textContent = "Non sono riuscito a creare il PDF."; }
    crea.disabled = false; } }, "Crea PDF e manda");
  const f = el("div", { class: "box" }, el("strong", {}, "Compila: " + m.nome),
    el("label", {}, "Cantiere o contratto", cant), el("label", {}, "Persona o ditta", pers), el("label", {}, "Indicazioni per l'assistente", ist),
    campi.length ? el("div", { class: "row" }, auto) : el("p", { class: "note" }, "Questo PDF non ha campi compilabili: aggiungo solo la firma in fondo all'ultima pagina."),
    stato, lista,
    el("div", { class: "firmarow" }, el("span", {}, "Firma"), vediFirma, el("button", { type: "button", onclick: () => padFirma(u => { firma = u; mostraFirma(); }) }, firma ? "Rifai firma" : "Firma col dito"),
      firma ? el("button", { type: "button", onclick: () => { firma = ""; mostraFirma(); } }, "Senza firma") : null),
    el("div", { class: "row" }, crea, el("button", { type: "button", onclick: () => ov.remove() }, "Chiudi")));
  disegna(); ov.append(f); document.body.append(ov);
  if (ctx.auto && campi.length && haIA()) auto.click();
}

// Riempie i campi, mette la firma e restituisce i byte del nuovo PDF
async function creaPdf(m, valori, firma) {
  const { PDFDocument } = await caricaPdfLib();
  const doc = await PDFDocument.load(m.bytes, { ignoreEncryption: true });
  const form = doc.getForm();
  for (const f of form.getFields()) {
    const n = f.getName(), t = tipoCampo(f), v = valori[n];
    try {
      if (t === "testo" && v != null && v !== "") f.setText(String(v));
      else if (t === "casella") { if (v === true || v === "true") f.check(); else if (v === false || v === "false") f.uncheck(); }
      else if ((t === "scelta" || t === "opzione") && v) f.select(String(v));
    } catch (e) { console.warn("campo", n, e); }
  }
  // posti della firma (prima di "appiattire" il modulo, poi la firma va sopra a tutto)
  const posti = [];
  for (const f of form.getFields()) { if (!eCampoFirma(f.getName(), tipoCampo(f))) continue;
    for (const w of f.acroField.getWidgets()) { const pgRef = w.P(); posti.push({ r: w.getRectangle(), pg: doc.getPages().find(p => pgRef && p.ref === pgRef) || doc.getPages()[doc.getPageCount() - 1] }); } }
  try { form.updateFieldAppearances(); form.flatten(); } catch (e) { console.warn(e); } // il PDF mandato non si può più modificare
  if (firma) {
    const img = await doc.embedPng(firma);
    for (const { r, pg } of posti) { const s = Math.min(r.width / img.width, r.height / img.height);
      pg.drawImage(img, { x: r.x + (r.width - img.width * s) / 2, y: r.y + (r.height - img.height * s) / 2, width: img.width * s, height: img.height * s }); }
    if (!posti.length) { const pg = doc.getPages()[doc.getPageCount() - 1]; const { width } = pg.getSize(); const w = 160, h = w * img.height / img.width;
      pg.drawImage(img, { x: width - w - 40, y: 40, width: w, height: h }); }
  }
  return await doc.save();
}

// A voce: "compila il modulo POS per il cantiere via Roma"
async function apriModuloDaVoce(nome, ctx) {
  let l = []; try { l = await docDb("all"); } catch (e) {}
  const w = parole(nome);
  const m = l.find(x => norm(x.nome) === norm(nome)) || l.map(x => ({ x, n: parole(x.nome).filter(y => w.some(z => simile(z, y))).length })).filter(o => o.n).sort((a, b) => b.n - a.n).map(o => o.x)[0];
  if (!m) return false;
  compilaModulo(m, { ...ctx, auto: true }); return m.nome;
}
async function nomiModuli() { try { return (await docDb("all")).map(m => m.nome); } catch (e) { return []; } }
