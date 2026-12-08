// Tasto indietro di Android (e Esc o il tasto "indietro" del mouse sul PC): torna alla schermata precedente,
// un passo alla volta, fino al microfono. Solo dal microfono, con niente aperto, l'indietro chiude l'app.
// Ordine: finestra aperta (scheda, chiavi, firma…) → menu "Chi la fa" → impostazioni → pagina vista prima → microfono.
(function () {
  const H = window.history; // in app.js "history" è la conversazione
  let guardia = false, ignora = false, ultima = "", pagine = [], inRitorno = false, attesa = 0;
  const finestre = () => [...document.querySelectorAll(".modal")];
  const menuChi = () => document.querySelector(".chim");
  const impostazioniAperte = () => !$("#settings").hidden;
  const aCasa = () => ambiente === 1 && !finestre().length && !menuChi() && !impostazioniAperte();

  // Si ricorda le pagine viste (Scadenze → Rubrica → …): se torni a una già vista, il giro si accorcia.
  function seguiPagine() {
    if (ambiente !== 2) { pagine = []; ultima = tab; return; }
    if (!tab || tab === ultima) return;
    if (!inRitorno && ultima) { const i = pagine.indexOf(tab); pagine = i >= 0 ? pagine.slice(0, i) : [...pagine, ultima]; }
    ultima = tab;
  }

  // Un passo indietro. Vero se ha fatto qualcosa.
  function passo() {
    const f = finestre();
    if (f.length) { f[f.length - 1].remove(); return true; }
    const m = menuChi(); if (m) { m.remove(); return true; }
    if (impostazioniAperte()) { if ($("#settings").dataset.sotto) impostazioni(true); else $("#settings").hidden = true; return true; }
    if (ambiente === 2) {
      const p = pagine.pop();
      if (p && p !== tab && PAGINE.includes(p)) { inRitorno = true; vaiPagina(p, -1); ultima = tab; inRitorno = false; return true; }
      vaiAmbiente(1); return true;
    }
    return false;
  }

  // Tiene una "tacca" nella cronologia del browser solo quando non sei sul microfono:
  // così l'indietro torna a noi invece di chiudere l'app.
  function controlla() {
    attesa = 0; seguiPagine();
    if (ignora) return;
    const casa = aCasa();
    if (!casa && !guardia) { H.pushState({ agendaGas: 1 }, ""); guardia = true; }
    else if (casa && guardia) { guardia = false; ignora = true; H.back(); setTimeout(() => { ignora = false; }, 600); }
  }
  const presto = () => { if (!attesa) attesa = setTimeout(controlla, 30); };

  addEventListener("popstate", () => {
    if (ignora) { ignora = false; return; }
    guardia = false;
    passo();
    setTimeout(controlla, 0);
  });
  // PC: Esc fa lo stesso passo indietro (ma dentro una casella di testo sul microfono non fa nulla)
  addEventListener("keydown", e => {
    if (e.key !== "Escape" || aCasa()) return;
    e.preventDefault(); passo(); presto();
  });

  // Si accorge da solo di finestre aperte/chiuse, impostazioni, cambio pagina o ambiente
  new MutationObserver(presto).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });
  const va = vaiAmbiente, vp = vaiPagina;
  vaiAmbiente = function () { const r = va.apply(this, arguments); presto(); return r; };
  vaiPagina = function () { const r = vp.apply(this, arguments); presto(); return r; };
  controlla();
})();
