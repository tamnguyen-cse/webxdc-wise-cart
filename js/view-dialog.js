/* ============ VIEW DIALOG — read-only page for a list row ============
   Clicking a row opens this first, laid out for reading: the suggestion and the whole price log
   for a product, the lines and the cost for a basket. Edit and Delete live in its bar, E/Enter
   opens the editor, and closing that editor comes back here. */
function openView(kind, id) {
  viewUI = { kind: kind, id: id };
  render();
}
function viewItem(v) {
  return v.kind === "product" ? productById(v.id) : basketById(v.id);
}
function prop(label, value, icon) {
  return (
    '<div class="prop"><div class="prop-k">' +
    (icon ? "<i>" + icon + "</i>" : "") +
    label +
    '</div><div class="prop-v">' +
    (value || '<span class="hint">Empty</span>') +
    "</div></div>"
  );
}
/* A section heading in a view, with the count or the caveat next to it. */
function viewHead(title, hint) {
  return '<h3 class="view-h">' + esc(title) + (hint ? '<span class="hint">' + hint + "</span>" : "") + "</h3>";
}
const versionText = (vid) => {
  const v = state.versions.filter((x) => x.id === vid)[0];
  return v ? v.label || "version" : "no version";
};
/* A row of a list in a view: the thing, a muted "— detail", and its figure right-aligned
   (cooking-lab's ingredient list). main and sub are HTML; callers escape. */
function vrow(main, sub, amt) {
  return (
    '<li><span class="vl-main">' +
    main +
    (sub ? ' <span class="dim">— ' + sub + "</span>" : "") +
    "</span>" +
    (amt ? '<span class="vl-amt">' + amt + "</span>" : "") +
    "</li>"
  );
}
/* the cheapest variation / store, marked with a symbol; the word lives in its tooltip */
const cheapMark = (title) =>
  ' <span class="sym-cheap" title="' + title + '" aria-label="' + title + '">★</span>';
const vlist = (rows) => '<ol class="vlist">' + rows.join("") + "</ol>";
/* One variation: what it is, the pack and store its best price came from, how it ranks. */
function variationLine(variant, pick, newestId) {
  const v = variant.variation;
  const main = esc(String(v.name || "(untitled)")) + (v.brand ? ' <span class="dim">(' + esc(v.brand) + ")</span>" : "");
  if (!variant.offer) return vrow(main, "no comparable price", "");
  const row = variant.offer.row;
  let sub = esc(packText(row.pack, row.unit) + " at " + (row.market || "—") + (dateOr(row.date) ? ", " + dateOr(row.date) : ""));
  if (pick && pick.variation.id === v.id)
    sub += pick.isCheapest ? cheapMark("Cheapest") : ' <span class="pill tag-blue">pinned</span>';
  else if (pick && pick.cheapest && pick.cheapest.variation.id === v.id) sub += cheapMark("Cheapest");
  if (variant.offer.version !== newestId) sub += ' <span class="pill tag-gray">older version</span>';
  return vrow(main, sub, esc(unitText(variant.unitPrice, row.unit)));
}
/* One price row: the receipt, read back — when and where, what was bought, what it cost. */
function priceLine(r) {
  const v = variationById(r.variation);
  const bits = [
    (v && v.name) || "(variation removed)",
    packText(r.pack, r.unit) + " for " + money3(r.price),
  ];
  if (r.version) bits.push(versionText(r.version));
  if (r.notes) bits.push(r.notes);
  const up = unitPriceOf(r);
  return vrow(
    esc((dateOr(r.date) || "no date") + " · " + (r.market || "no store")),
    esc(bits.join(" · ")),
    up == null ? "" : esc(unitText(up, r.unit)),
  );
}
function productViewHtml(p) {
  const pool = poolOf(p);
  const pick = bestPickOf(pool);
  const ranked = rankOf(pool, "");
  const newestId = (basisVersionsOf(pool)[0] || {}).id;
  const versions = versionsSorted(versionsOf(p.id));
  const prices = pricesOf(p.id)
    .slice()
    .sort(
      (a, b) =>
        dateOr(b.date).localeCompare(dateOr(a.date)) || String(a.market || "").localeCompare(String(b.market || "")),
    );
  const stores = {};
  prices.forEach((r) => {
    if (r.market) stores[r.market] = 1;
  });
  let h =
    '<div class="props">' +
    prop("Category", catPill(p.category), "≡") +
    prop("Unit", esc(unitLabel(p.unit)) + " — compared as " + esc(perUnit(p.unit)), "▾") +
    prop("Usually bought", toNum(p.amount) > 0 ? esc(packText(p.amount, p.unit)) : "", "#") +
    prop(
      "Prices",
      prices.length
        ? esc(
            plural(variationsOf(p.id).length, "variation") +
              " · " +
              plural(prices.length, "price") +
              " · " +
              plural(Object.keys(stores).length, "store"),
          )
        : "",
      "≡",
    ) +
    prop("Link", p.link && '<a class="vlink" href="' + esc(p.link) + '" target="_blank" rel="noopener">↗ link</a>', "↗") +
    prop("Updated", esc(p.updated || ""), "◷") +
    "</div>";
  h += viewHead("What to buy", pick ? "" : "nothing comparable yet");
  h += '<div class="view-p">' + pickBanner(pool) + "</div>";
  if (ranked.length) {
    h += viewHead("Variations", plural(ranked.length, "pack") + " to choose from");
    h += vlist(ranked.map((r) => variationLine(r, pick, newestId)));
  }
  if (versions.length) {
    h += viewHead("Versions", "only the newest is compared");
    h += vlist(
      versions.map((v, i) =>
        vrow(
          esc(v.label || "version") + (i === 0 ? ' <span class="pill tag-blue">newest</span>' : ""),
          esc(v.notes || ""),
          esc(dateOr(v.date) || "no date"),
        ),
      ),
    );
  }
  h += viewHead("Prices", prices.length ? "newest first" : "none yet");
  h += prices.length ? vlist(prices.map(priceLine)) : '<div class="view-p hint">No prices recorded yet.</div>';
  if (p.notes) h += viewHead("Notes") + '<div class="view-p">' + esc(p.notes) + "</div>";
  return h;
}
function basketLineView(r) {
  const amt = packText(r.need, r.product.unit);
  const name = esc(r.product.name || "Untitled");
  if (!r.offer) return vrow(name, esc(amt + " · no comparable price yet"), "");
  const sub =
    amt +
    " · " +
    (r.variation ? r.variation.name : "cheapest") +
    " at " +
    (r.market || "—") +
    " · " +
    unitText(r.unitPrice, r.offer.row.unit) +
    " · " +
    plural(r.packs, "pack") +
    " = " +
    money(r.packsCost) +
    (r.elsewhere ? " (bought elsewhere)" : "");
  return vrow(name, esc(sub), esc(money(r.cost)));
}
function basketViewHtml(b) {
  const est = estimateOf(basketShape(b));
  let h =
    '<div class="props">' +
    prop("Amounts are for", esc(plural(est.days, "day")), "#") +
    prop("Buy at", esc(est.chosen || "Anywhere — each line at its cheapest store"), "▾") +
    prop(
      "Total",
      est.rows.length
        ? esc(money(est.total) + " worth · " + money(est.packsCost) + " in whole packs" + (est.missing ? " · " + plural(est.missing, "line") + " without a price" : ""))
        : "",
      "#",
    ) +
    prop("Updated", esc(b.updated || ""), "◷") +
    "</div>";
  h += viewHead("Lines", est.rows.length ? plural(est.rows.length, "line") : "none yet");
  h += est.rows.length ? vlist(est.rows.map(basketLineView)) : '<div class="view-p hint">No products yet.</div>';
  h += viewHead("Estimate", "");
  h += basketEstHtml(est);
  if (b.notes) h += viewHead("Notes") + '<div class="view-p">' + esc(b.notes) + "</div>";
  return h;
}
function viewModalHtml() {
  if (!viewUI) return "";
  const x = viewItem(viewUI);
  if (!x) {
    viewUI = null;
    return "";
  }
  const bar = x.archived
    ? '<button class="btn ghost danger" id="view-del">Delete forever</button>' +
      '<button class="btn primary" id="view-restore" title="Restore (A)">Restore</button>'
    : '<button class="btn ghost" id="view-edit" title="Edit (E)">Edit</button>' +
      '<button class="btn ghost danger" id="view-del">Delete</button>';
  const banner = x.archived
    ? '<div class="card banner"><span class="pill tag-gray">Archived ' + esc(x.archived) + "</span>" +
      '<span class="hint">Hidden from lists and new use. Restore it to edit or use it again.</span></div>'
    : "";
  const product = viewUI.kind === "product";
  return modalWrap({
    crumb: (product ? "Products" : "Baskets") + (x.archived ? " / Archive" : ""),
    title: x.name || (product ? "Untitled product" : "Untitled basket"),
    body: banner + (product ? productViewHtml(x) : basketViewHtml(x)),
    bar,
  });
}
function viewClick(e) {
  const el = e.target;
  const v = viewUI;
  if (el.closest("#view-edit")) {
    viewUI = null;
    editFromView = v;
    if (v.kind === "product") openProduct(v.id);
    else openBasket(v.id);
  } else if (el.closest("#view-restore")) setArchived(viewItem(v), false);
  else if (el.closest("#view-del")) {
    if (v.kind === "product") deleteProduct(v.id);
    else deleteBasket(v.id);
  }
}
