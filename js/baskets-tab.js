/* ============ BASKETS TAB — what a period of shopping costs ============
   A basket lists products with an amount for a period. Each line is priced from its own
   suggestion at that variation's cheapest store — or from the variation the line pins, and
   from the store the basket is pinned to. */
/* Products offered by a picker: the live ones, plus `keep` (the one a row already holds)
   even when it is archived, so an existing link never silently changes. */
const sortedProducts = (keep) =>
  state.products
    .filter((p) => !p.archived || p.id === keep)
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
const productOptionName = (p) => (p.name || "Untitled") + (p.archived ? " (archived)" : "");
function basketShape(b) {
  const items = [];
  const rows = [];
  (b.items || []).forEach((it, idx) => {
    if (!it.product || !productById(it.product)) return;
    const row = {
      src: idx, // position in the draft, so a table cell addresses the row it edits
      product: it.product,
      amount: numOrEmpty(it.amount),
      variation: it.variation && variationById(it.variation) ? it.variation : "",
    };
    rows.push(row);
    items.push({ product: row.product, amount: row.amount, variation: row.variation });
  });
  const rec = {
    id: b.id,
    name: String(b.name || "").trim(),
    days: Math.max(1, parseInt(b.days, 10) || 7),
    store: String(b.store || ""),
    notes: String(b.notes || "").trim(),
    updated: 0, // stamped on write, so an unchanged draft never bumps the date
  };
  return { empty: !rec.name && !items.length && !rec.notes, rec: rec, items: items, rows: rows };
}
/* The estimate. Two totals matter, and they differ: what the amount is *worth* at the best
   unit price, and what the till charges once you round up to whole packs. When the basket
   is pinned to one store every line is priced there, and a line that store does not carry
   is marked as coming from elsewhere rather than quietly dropped. */
function estimateOf(s) {
  const days = s.rec.days;
  const chosen = s.rec.store;
  const rows = [];
  let total = 0;
  let mixTotal = 0;
  let packsCost = 0;
  let missing = 0;
  s.rows.forEach((it) => {
    const p = productById(it.product);
    if (!p) return;
    const pool = poolOf(p);
    const need = toNum(it.amount) || 0;
    const needBase = need * unitScale(p.unit);
    const pinned = it.variation ? variationById(it.variation) : null;
    const own = pinned ? offerFor(pool, pinned.id, "") : null;
    const mix = own ? { variation: pinned, offer: own } : bestPickOf(pool, "");
    const atStore = chosen ? (pinned ? offerFor(pool, pinned.id, chosen) : bestPickOf(pool, chosen)) : null;
    const use = atStore && atStore.offer ? atStore : mix;
    const newest = basisVersionsOf(pool)[0];
    const row = {
      i: it.src,
      product: p,
      need: need,
      needBase: needBase,
      pinned: !!pinned,
      pinMissing: !!pinned && !own,
      variation: use ? use.variation : null,
      offer: use && use.offer ? use.offer : null,
      unitPrice: use && use.offer ? use.offer.unitPrice : null,
      market: use && use.offer ? use.offer.row.market : "",
      onNewest: !!(use && use.offer) && (!newest || use.offer.version === newest.id),
      cost: 0,
      packs: 0,
      packsCost: 0,
      mixCost: null,
      elsewhere: !!chosen && !atStore,
    };
    if (row.offer) {
      const packBase = toBase(row.offer.row.pack, row.offer.row.unit);
      row.cost = row.unitPrice * needBase;
      row.packs = needBase > 0 && packBase > 0 ? Math.ceil(needBase / packBase - 1e-9) : 0;
      row.packsCost = row.packs * (toNum(row.offer.row.price) || 0);
    }
    row.mixCost = mix && mix.offer ? mix.offer.unitPrice * needBase : null;
    if (row.mixCost != null) mixTotal += row.mixCost;
    if (row.offer) {
      total += row.cost;
      packsCost += row.packsCost;
    } else missing++;
    rows.push(row);
  });
  const stores = markets()
    .map((m) => {
      let t = 0;
      let here = 0;
      let away = 0;
      rows.forEach((r) => {
        const pool = poolOf(r.product);
        const o = r.pinned && r.variation ? offerFor(pool, r.variation.id, m) : bestPickOf(pool, m);
        if (o && o.offer) {
          t += o.unitPrice * r.needBase;
          here++;
        } else {
          t += r.mixCost || 0;
          away++;
        }
      });
      return { market: m, total: t, here: here, away: away };
    })
    .sort((a, b) => a.total - b.total);
  return {
    rows: rows,
    days: days,
    chosen: chosen,
    total: total,
    mixTotal: mixTotal,
    packsCost: packsCost,
    missing: missing,
    perDay: total / days,
    stores: stores,
  };
}
function renderBaskets() {
  const sec = $("#sec-baskets");
  const list = shelfList(state.baskets).sort(
    (a, b) =>
      String(b.updated || "").localeCompare(String(a.updated || "")) ||
      String(a.name || "").localeCompare(String(b.name || "")),
  );
  setTools(
    '<div class="filters">' +
      shelfSelect(state.baskets) +
      colsSelect() +
      "</div>" +
      (shelfOn() ? "" : '<button class="btn primary" id="bk-new">+ New basket</button>'),
  );
  let h = "";
  if (!list.length && shelfOn()) h += '<div class="card hint">Nothing archived.</div>';
  else if (!list.length)
    h +=
      '<div class="card hint">No baskets yet. A basket is a list of products with the amount you get through in a ' +
      "period; its cost is built from the prices recorded on each product, so it grows more accurate as prices come in.</div>";
  const { rows, pager } = paginate("baskets", list);
  h += gridOpen("baskets");
  rows.forEach((b) => {
    const est = estimateOf(basketShape(b));
    h +=
      '<div class="card rowcard" tabindex="0" data-bk="' +
      b.id +
      '"><div class="row-name">' +
      esc(b.name || "Untitled basket") +
      "</div>" +
      '<div class="pills">' +
      (b.store
        ? '<span class="pill tag-blue">' + esc(b.store) + "</span>"
        : '<span class="pill tag-gray">each line at its cheapest store</span>') +
      "</div>" +
      '<div class="hint">' +
      (est.rows.length
        ? "<b>" +
          money(est.total) +
          "</b> per " +
          plural(est.days, "day") +
          " · " +
          money(est.perDay) +
          "/day · " +
          money(est.packsCost) +
          " in whole packs" +
          (est.missing ? ' <span class="pill tag-orange">' + plural(est.missing, "line") + " without a price</span>" : "")
        : "no products yet") +
      "</div>" +
      '<div class="hint">' +
      plural((b.items || []).length, "line") +
      " · amounts for " +
      plural(est.days, "day") +
      esc(archivedNote(b)) +
      "</div>" +
      (b.notes ? '<div class="row-notes">' + esc(b.notes) + "</div>" : "") +
      '<button class="iconbtn row-del" data-bk="' +
      b.id +
      '" title="' +
      (b.archived ? "Delete forever" : "Delete") +
      '">✕</button></div>';
  });
  sec.innerHTML = h + "</div>" + pager;
  if (fitPage("baskets", sec.querySelector(".grid"))) return renderBaskets(); // page size follows the columns
}
function bindBaskets() {
  const sec = $("#sec-baskets");
  sec.addEventListener("click", (e) => {
    const el = e.target;
    const del = el.closest(".row-del");
    if (del) return deleteBasket(del.dataset.bk);
    const row = el.closest("[data-bk]");
    if (row) openView("basket", row.dataset.bk);
  });
}
