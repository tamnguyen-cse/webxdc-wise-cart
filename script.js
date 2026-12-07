/* ============================================================
   Wise Cart — app logic
   Template: sync-app-style 2026-12-07.7 (upgrades: the skill's references/changelog.md)
   Data model (localStorage key LS in js/helpers.js, seeded from data/seed.js):
     products   : [{ id, name, category, unit, amount, notes, link, best, updated, archived? }]
     variations : [{ id, product, name, brand, pack, unit, notes }]
     versions   : [{ id, product, label, date, notes }]
     prices     : [{ id, product, variation, version, market, date, price, pack, unit, notes }]
     baskets    : [{ id, name, days, store, notes, items: [{ product, amount, variation }], updated, archived? }]
     entries    : [{ id, date, store, product, name, category, qty, amount, notes }]
     settings   : { categories: [{ name, color }] }  — the Category values, edited on Settings

   A product is the thing you buy ("Oat milk"); a variation is one concrete pack of it you
   can put in the trolley; a version is a dated generation of the product (a reformulation,
   a new pack size); a price is one dated observation of one variation, at one store, for
   one version. Variations, versions and prices belong to their product by id and are
   edited inside its dialog — an edit there is the only place they exist.
   A basket is a **plan** (what a period should cost); an entry is what you **actually**
   paid, logged on the day. `entries.product` links to the library when there is one —
   category and a comparable unit price come from that — but an entry stands alone as a
   free-text expense, so life outside the library is loggable too. `qty` is in the linked
   product's own unit, so amount/qty compares with the recorded prices.
   Everything comparable is compared as a **unit price** (€/kg · €/l · €/pc), and only
   within the product's own unit family. `product.best` pins a variation the user prefers
   over the computed cheapest one. See "THE COMPARISON" below.
   `archived: "YYYY-MM-DD"` retires a product or basket (see ARCHIVE). Entries have no
   archive: a purchase is history, and hiding one would change what Stats says was spent.
   Code: one file per section in js/, loaded as classic scripts in the order index.html
   lists them, all sharing one global scope. This file loads last and only starts the
   app: a top-level statement in js/ may use only what an earlier file declared.
   ============================================================ */
/* ============ INIT ============ */
function init() {
  loadState();
  ui.cols = loadCols();
  document.querySelectorAll(".tab").forEach((b) =>
    b.addEventListener("click", () => {
      if (modalOpen()) return; // a dialog is modal: tabs stay put until it closes
      ui.tab = b.dataset.t;
      render();
    }),
  );
  document.addEventListener("keydown", onShortcut);
  $("#kbd-help").addEventListener("click", openHelp);
  bindTools();
  bindProducts();
  bindBaskets();
  bindLog();
  bindStats();
  bindSettings();
  bindPagers();
  bindCalendars();
  bindModal();
  bindMenus();
  bindCur();
  bindKeyboardReset();
  bindBarScroll();
  bindTitleBar();
  bindSwipe();
  bindViewSwipe();
  render();
}
init();
