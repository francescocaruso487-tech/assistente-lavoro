// Grafica "Centro di comando": spia della sincronizzazione, numeri del giorno, icone sui pulsanti.
// Stessa schermata su PC e telefono (sul PC largo i numeri stanno nel Quadro a destra).
(function () {
  const h1 = document.querySelector("header h1"); if (h1) h1.textContent = "Agenda Gas";
  // Icone sui pulsanti sotto il testo
  for (const [id, n] of [["send", "send"], ["riep", "list"]]) { const b = $("#" + id); if (b && !b.querySelector(".ico")) b.prepend(ico(n)); }
  // Spia: Tutto allineato / Allineo… / Ferma
  const spia = el("button", { id: "spia", type: "button", onclick: () => { impostazioni(true); impSync(); } }, el("i"), el("span"));
  const sotto = $("#oggi"); if (sotto) sotto.after(spia);
  function aggiornaSpia() {
    const st = statoSync(); spia.hidden = st.c === "spenta";
    spia.className = st.c; spia.lastChild.textContent = st.c === "" && ultimaSync() ? "Tutto allineato · " + ultimaSync() : st.t;
  }
  // Numeri del giorno: in ritardo, oggi, a Romolo. Toccandoli apri le Scadenze.
  const mini = el("div", { id: "mini" }); $("header").after(mini);
  function aggiornaMini() {
    const ap = vivi(items).filter(i => !i.fatta), t = today();
    const n = [["r", ap.filter(i => i.scadenza && i.scadenza < t).length, "in ritardo"], ["y", ap.filter(i => i.scadenza === t).length, "oggi"], ["c", ap.filter(i => i.chi === "Romolo").length, "a Romolo"]];
    mini.replaceChildren(...n.map(([c, v, l]) => el("button", { type: "button", class: c, onclick: () => { $("#search").value = ""; tab = ""; vaiPagina("Scadenze"); vaiAmbiente(2); } }, el("b", {}, String(v)), el("span", {}, l))));
  }
  const r0 = render; render = function () { const r = r0.apply(this, arguments); try { aggiornaMini(); aggiornaSpia(); } catch (e) { console.error(e); } return r; };
  new MutationObserver(aggiornaSpia).observe($("#sync"), { childList: true, characterData: true, subtree: true });
  setInterval(aggiornaSpia, 5000); aggiornaMini(); aggiornaSpia(); applicaAspetto();
})();
