/* ============ PRODUCTS TAB — the library ============
   One card per product: what to buy, at what unit price, and in which store. */
function productMeta(p) {
  const bits = [
    plural(variationsOf(p.id).length, "variation"),
    plural(pricesOf(p.id).length, "price"),
  ];
  if (toNum(p.amount) > 0) bits.push("usually " + packText(p.amount, p.unit));
  bits.push("updated " + (dateOr(p.updated) || "—"));
  return bits.join(" · ");
}
/* "<b>€1.29/l</b> · Pirkka oat drink 1 l @ Lidl", plus why it is the suggestion */
function pickLine(p) {
  const pick = bestPickOf(poolOf(p));
  if (!pick) return '<span class="dim">no comparable price yet</span>';
  const row = pick.offer.row;
  let h =
    "<b>" +
    unitText(pick.unitPrice, row.unit) +
    "</b> · " +
    esc(pick.variation.name) +
    " (" +
    packText(row.pack, row.unit) +
    ") @" +
    esc(row.market || "—");
  if (pick.pinned && pick.isCheapest) h += ' <span class="pill tag-blue">pinned</span>';
  else if (pick.pinned) h += ' <span class="pill tag-orange">pinned, not the cheapest</span>';
  if (!pick.onNewest) h += ' <span class="pill tag-gray">older version</span>';
  return h;
}
function bestUnitPrice(p) {
  const pick = bestPickOf(poolOf(p));
  return pick ? pick.unitPrice : null;
}
const priceSorted = (v) => (v == null ? Infinity : v);
const SORTS = [
  ["name", "Sort: name"],
  ["price", "Sort: cheapest unit price"],
  ["price-desc", "Sort: dearest unit price"],
  ["category", "Sort: category"],
  ["updated", "Sort: recently updated"],
];
const stat = (n, label) => '<div class="stat"><b>' + esc(n) + "</b><span>" + esc(label) + "</span></div>";
function renderProductsList() {
  const sec = $("#sec-products");
  const q = (ui.q || "").trim().toLowerCase();
  let list = shelfList(state.products);
  if (ui.cat) list = list.filter((p) => (p.category || "") === ui.cat);
  if (q) list = list.filter((p) => productHay(p).indexOf(q) >= 0);
  const byName = (a, b) => String(a.name || "").localeCompare(String(b.name || ""));
  if (ui.sort === "price")
    list.sort((a, b) => priceSorted(bestUnitPrice(a)) - priceSorted(bestUnitPrice(b)) || byName(a, b));
  else if (ui.sort === "price-desc")
    list.sort(
      (a, b) =>
        (bestUnitPrice(b) == null ? -1 : bestUnitPrice(b)) -
          (bestUnitPrice(a) == null ? -1 : bestUnitPrice(a)) || byName(a, b),
    );
  else if (ui.sort === "category")
    list.sort((a, b) => String(a.category || "").localeCompare(String(b.category || "")) || byName(a, b));
  else if (ui.sort === "updated")
    list.sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")) || byName(a, b));
  else list.sort(byName);
  let h = "";
  if (!list.length)
    h +=
      '<div class="card hint">' +
      (q || ui.cat
        ? "Nothing matches “" + esc(ui.q || ui.cat) + "”."
        : shelfOn()
          ? "Nothing archived."
          : "Nothing here yet — add a product you buy often, then record what it costs in the stores you use.") +
      "</div>";
  const { rows, pager } = paginate("products", list);
  h += gridOpen("products");
  rows.forEach((p) => {
    h +=
      '<div class="card rowcard" tabindex="0" data-pd="' +
      p.id +
      '"><div class="row-name">' +
      esc(p.name || "Untitled") +
      (p.link ? ' <a class="vlink" href="' + esc(p.link) + '" target="_blank" rel="noopener">↗ link</a>' : "") +
      "</div>" +
      (p.category ? '<div class="pills">' + catPill(p.category) + "</div>" : "") +
      '<div class="hint">' +
      pickLine(p) +
      "</div>" +
      '<div class="hint">' +
      esc(productMeta(p) + archivedNote(p)) +
      "</div>" +
      (p.notes ? '<div class="row-notes">' + esc(p.notes) + "</div>" : "") +
      '<button class="iconbtn row-del" data-pd="' +
      p.id +
      '" title="' +
      (p.archived ? "Delete forever" : "Delete") +
      '">✕</button></div>';
  });
  sec.innerHTML = h + "</div>" + pager;
  if (fitPage("products", sec.querySelector(".grid"))) return renderProductsList(); // page size follows the columns
}
function renderProducts() {
  const cats = categories();
  /* toolbar controls live in the tab bar, so they survive scrolling a long list */
  setTools(
    '<input id="q" class="q" type="search" placeholder="Search…" title="Search products, brands, stores" value="' +
      esc(ui.q) +
      '">' +
      '<div class="filters">' +
      (cats.length
        ? '<select id="f-cat" title="Filter by category"><option value="">All categories</option>' +
          cats
            .map(
              (c) =>
                '<option value="' + esc(c) + '"' + (ui.cat === c ? " selected" : "") + ">" + esc(c) + "</option>",
            )
            .join("") +
          "</select>"
        : "") +
      '<select id="f-sort" title="Sort">' +
      SORTS.map(
        ([v, t]) => '<option value="' + v + '"' + (ui.sort === v ? " selected" : "") + ">" + esc(t) + "</option>",
      ).join("") +
      "</select>" +
      shelfSelect(state.products) +
      colsSelect() +
      "</div>" +
      (shelfOn() ? "" : '<button class="btn primary" id="pd-new">+ New product</button>'),
  );
  renderProductsList();
  renderDatalists();
}
/* Suggestions only: the categories and stores actually recorded, nothing invented. */
function renderDatalists() {
  const cats = document.getElementById("cat-options");
  if (cats) cats.innerHTML = categories().map((c) => '<option value="' + esc(c) + '">').join("");
  const mk = document.getElementById("market-options");
  if (mk) mk.innerHTML = markets().map((m) => '<option value="' + esc(m) + '">').join("");
}
function bindProducts() {
  const sec = $("#sec-products");
  sec.addEventListener("click", (e) => {
    const el = e.target;
    const del = el.closest(".row-del");
    if (del) return deleteProduct(del.dataset.pd);
    if (el.closest("a")) return; // links open in a new tab, not the dialog
    const row = el.closest("[data-pd]");
    if (row) openView("product", row.dataset.pd);
  });
}
