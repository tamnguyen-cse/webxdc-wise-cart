/* ============ BASKET DIALOG ============ */
function blankBasket() {
  return { id: uid(), name: "", days: 7, store: "", notes: "", items: [] };
}
function openBasket(id) {
  const b = id ? basketById(id) : null;
  const draft = b
    ? {
        id: b.id,
        name: b.name || "",
        days: String(b.days == null ? 7 : b.days),
        store: b.store || "",
        notes: b.notes || "",
        items: clone(b.items || []),
      }
    : blankBasket();
  baskUI = { draft: draft, stamp: "" };
  baskUI.stamp = JSON.stringify(basketShape(draft));
  render();
}
/* Write the draft to state, then close. Nothing exists until Save: a cancelled new basket
   never gets created, and an unchanged draft keeps the old `updated`. */
function basketSave() {
  if (!baskUI) return;
  const d = baskUI.draft;
  if (!String(d.name || "").trim()) {
    tell("Give it a name first.");
    return;
  }
  const s = basketShape(d);
  const stamp = JSON.stringify(s);
  if (baskUI.stamp === stamp) {
    closeModal(); // nothing changed: close without bumping `updated`
    return;
  }
  baskUI.stamp = stamp;
  const cur = basketById(s.rec.id);
  const rec = Object.assign({}, s.rec, { updated: today() });
  rec.items = s.items;
  if (cur) Object.assign(cur, rec);
  else state.baskets.push(rec);
  ui.reveal = rec.id; // a new or updated basket may sort onto another page: turn to it
  saveState();
  closeModal();
}
async function deleteBasket(id) {
  const b = basketById(id);
  if (!b) return;
  const detail = "The products and prices behind it stay.";
  if (!(await confirmDelete(b, b.name || "this basket", "", detail))) return;
  state.baskets = state.baskets.filter((x) => x.id !== id);
  saveState();
  closeModal();
}
function productSelect(i, sel) {
  return (
    '<select class="bl-product" data-i="' +
    i +
    '"><option value="">— pick a product —</option>' +
    sortedProducts(sel)
      .map(
        (p) =>
          '<option value="' +
          p.id +
          '"' +
          (p.id === sel ? " selected" : "") +
          ">" +
          esc(productOptionName(p)) +
          "</option>",
      )
      .join("") +
    "</select>"
  );
}
/* Per line, which variation to buy: the suggestion, or one the user prefers here. */
function useSelect(i, p, sel) {
  return (
    '<select class="bl-use" data-i="' +
    i +
    '"><option value=""' +
    (!sel ? " selected" : "") +
    ">Cheapest (auto)</option>" +
    variationsOf(p.id)
      .map(
        (v) =>
          '<option value="' +
          v.id +
          '"' +
          (v.id === sel ? " selected" : "") +
          ">" +
          esc(String(v.name || "(untitled)").trim()) +
          "</option>",
      )
      .join("") +
    "</select>"
  );
}
function basketEstHtml(est) {
  let h =
    '<div class="props">' +
    prop("For " + esc(plural(est.days, "day")), "<b>" + money(est.total) + "</b>", curSym()) +
    prop("Per day", money(est.perDay), curSym()) +
    prop("≈ Per 30 days", money(est.perDay * 30), curSym()) +
    prop("In whole packs", money(est.packsCost), curSym()) +
    "</div>" +
    '<div class="hint">“Worth” values the amount at the best unit price; “whole packs” is what the till charges ' +
    "once you round up to packs you can actually buy.</div>";
  if (est.missing)
    h +=
      '<div class="hint">' +
      plural(est.missing, "line") +
      " with no usable price: " +
      esc(
        est.rows
          .filter((r) => !r.offer)
          .map((r) => r.product.name || "Untitled")
          .join(", "),
      ) +
      "</div>";
  const away = est.rows.filter((r) => r.elsewhere);
  if (est.chosen && away.length)
    h +=
      '<div class="hint">' +
      esc(est.chosen) +
      " does not carry " +
      plural(away.length, "line") +
      " (" +
      esc(
        away
          .map((r) => r.product.name || "Untitled")
          .join(", "),
      ) +
      "), so those are priced at their cheapest store.</div>";
  h +=
    '<h4 class="sub-h">' +
    (est.chosen ? "What " + esc(est.chosen) + " would charge" : "Cost per store") +
    "</h4>";
  if (!est.stores.length) return h + '<div class="hint">No store has a price for these products yet.</div>';
  h +=
    '<div class="tbl-wrap"><table class="ptable"><thead><tr><th>Store</th><th class="num">Cost</th><th>Coverage</th></tr></thead><tbody>';
  est.stores.forEach((st, k) => {
    const tag =
      st.market === est.chosen
        ? ' <span class="pill tag-blue">chosen</span>'
        : k === 0
          ? cheapMark("Cheapest store")
          : "";
    h +=
      "<tr><td>" +
      esc(st.market) +
      tag +
      '</td><td class="num">' +
      money(st.total) +
      '</td><td class="hint">' +
      st.here +
      " of " +
      est.rows.length +
      " here" +
      (st.away ? " · " + st.away + " elsewhere" : "") +
      "</td></tr>";
  });
  if (est.stores.length > 1) {
    const saving = est.stores[0].total - est.mixTotal;
    h +=
      '<tr><td><b>Each line at its cheapest store</b></td><td class="num"><b>' +
      money(est.mixTotal) +
      '</b></td><td class="hint">' +
      (saving > 0.005 ? "saves " + money(saving) + " vs " + esc(est.stores[0].market) + " alone" : "about the same as one store") +
      "</td></tr>";
  }
  return h + "</tbody></table></div>";
}
function basketLineRowHtml(r, d) {
  const src = (d.items[r.i] || {}).amount;
  return (
    "<tr><td>" +
    productSelect(r.i, r.product.id) +
    "</td>" +
    '<td class="num nu"><input class="bl-amount" data-i="' +
    r.i +
    '" type="number" step="any" min="0" placeholder="' +
    esc(r.product.amount === "" || r.product.amount == null ? "" : r.product.amount) +
    '" value="' +
    esc(src == null ? "" : src) +
    '"><span class="hint bl-unit">' +
    esc(unitLabel(r.product.unit)) +
    "</span></td>" +
    "<td>" +
    useSelect(r.i, r.product, d.items[r.i] ? d.items[r.i].variation : "") +
    "</td>" +
    '<td class="num ro" data-bu="' +
    r.i +
    '">' +
    (r.offer ? unitText(r.unitPrice, r.offer.row.unit) : "—") +
    "</td>" +
    '<td class="num ro" data-bw="' +
    r.i +
    '">' +
    (r.offer ? money(r.cost) : "—") +
    "</td>" +
    '<td class="num ro" data-bp="' +
    r.i +
    '">' +
    (r.offer ? r.packs : "—") +
    "</td>" +
    '<td class="num ro" data-bc="' +
    r.i +
    '">' +
    (r.offer ? money(r.packsCost) : "—") +
    "</td>" +
    '<td class="ro" data-bm="' +
    r.i +
    '">' +
    esc(r.offer ? r.market || "—" : "no price") +
    "</td>" +
    '<td><button class="iconbtn bl-del" data-i="' +
    r.i +
    '" title="Remove line">✕</button></td></tr>'
  );
}
function basketLinesInner(d, s, est) {
  let h = "";
  if (!d.items.length)
    h +=
      '<div class="hint">Nothing yet — add the products you get through in ' +
      plural(s.rec.days, "day") +
      ", with the amount for that period.</div>";
  else {
    h +=
      '<div class="tbl-wrap"><table class="ptable pt-basket"><thead><tr><th>Product</th><th class="num">Amount</th><th>Use</th><th class="num">Unit price</th><th class="num">Worth</th><th class="num">Packs</th><th class="num">Packs cost</th><th>Store</th><th></th></tr></thead><tbody>' +
      est.rows.map((r) => basketLineRowHtml(r, d)).join("") +
      "</tbody></table></div>";
  }
  return h + '<button class="btn ghost add-row bk-addline">+ Add product</button>';
}
function basketModalHtml() {
  const d = baskUI.draft;
  const s = basketShape(d);
  const est = estimateOf(s);
  const saved = basketById(d.id);
  const bar =
    (saved ? '<button class="btn ghost danger" id="bk-del">Delete</button>' : "") +
    '<button class="btn primary" id="bk-save">Save</button>';
  const stores = markets();
  let h =
    '<div class="props">' +
    prop(
      "Days",
      '<input id="bk-days" aria-label="Days" type="number" min="1" value="' + esc(d.days) + '">',
      "#",
    ) +
    prop(
      "Buy at",
      '<select id="bk-store" aria-label="Buy at"><option value="">Anywhere — each line at its cheapest store</option>' +
        stores
          .map((m) => '<option value="' + esc(m) + '"' + (d.store === m ? " selected" : "") + ">" + esc(m) + "</option>")
          .join("") +
        "</select>",
      "▾",
    ) +
    "</div>" +
    '<h3 class="view-h">Notes</h3><textarea id="bk-notes" class="blk-text" placeholder="What this basket is for…">' +
    esc(d.notes) +
    "</textarea>";
  h +=
    viewHead("Products", "amount for the period, in each product's own unit") +
    '<div id="bk-lines">' +
    basketLinesInner(d, s, est) +
    "</div>";
  h += viewHead("Estimate") + '<div id="bk-est">' + basketEstHtml(est) + "</div>";
  return modalWrap({
    crumb: "Baskets / " + (saved ? "Edit" : "New"),
    title: d.name,
    titleId: "bk-name",
    placeholder: "New basket",
    body: h,
    bar: bar,
  });
}
function basketInput(e) {
  const el = e.target;
  const d = baskUI.draft;
  if (el.id === "bk-name") d.name = titleText(el); // the title is the name field
  else if (el.id === "bk-days") d.days = el.value;
  else if (el.id === "bk-notes") d.notes = el.value;
  else if (el.classList.contains("bl-amount")) d.items[+el.dataset.i].amount = el.value;
  else return;
  paintBasketDerived();
}
function basketChange(e) {
  const el = e.target;
  const d = baskUI.draft;
  const i = +el.dataset.i;
  if (el.id === "bk-store") d.store = el.value;
  else if (el.classList.contains("bl-product")) {
    d.items[i].product = el.value;
    d.items[i].variation = "";
    const p = productById(el.value);
    const tr = el.closest("tr");
    if (p && tr) {
      const amt = tr.querySelector(".bl-amount");
      if (amt) amt.placeholder = p.amount === "" || p.amount == null ? "" : String(p.amount);
      const unit = tr.querySelector(".bl-unit");
      if (unit) unit.textContent = unitLabel(p.unit);
      const use = tr.querySelector(".bl-use");
      const next = htmlToEl(useSelect(i, p, ""));
      if (use && next) use.replaceWith(next);
      paintBasketDerived();
      return;
    }
    renderModal();
    return;
  } else if (el.classList.contains("bl-use")) d.items[i].variation = el.value;
  else return;
  paintBasketDerived();
}
function basketClick(e) {
  const el = e.target;
  const d = baskUI.draft;
  if (el.closest("#bk-del")) return deleteBasket(d.id);
  if (el.closest("#bk-save")) return basketSave();
  if (el.closest(".bk-addline")) {
    const first = sortedProducts()[0];
    const had = d.items.length > 0;
    d.items.push({ product: first ? first.id : "", amount: "", variation: "" });
    const idx = d.items.length - 1;
    const s = basketShape(d);
    const est = estimateOf(s);
    const r = est.rows.find((x) => x.i === idx);
    const box = modalRoot().querySelector("#bk-lines");
    const tbody = box && box.querySelector("tbody");
    const row = had && tbody && r ? htmlToEl(basketLineRowHtml(r, d)) : null;
    if (row) {
      tbody.appendChild(row);
      animateIn(row);
    } else if (box) {
      box.innerHTML = basketLinesInner(d, s, est);
      animateIn(box.querySelector("tbody tr:last-child"));
    } else {
      renderModal();
    }
    paintBasketDerived();
    focusField('.bl-amount[data-i="' + idx + '"]');
    return;
  }
  const del = el.closest(".bl-del");
  if (del) {
    const idx = +del.dataset.i;
    d.items.splice(idx, 1);
    const box = modalRoot().querySelector("#bk-lines");
    if (!box) return renderModal();
    if (!d.items.length) {
      const s = basketShape(d);
      box.innerHTML = basketLinesInner(d, s, estimateOf(s));
    } else {
      const tr = del.closest("tr");
      if (!tr) return renderModal();
      tr.dataset.leaving = "1";
      shiftRowAttrs(box, ["data-i", "data-bu", "data-bw", "data-bp", "data-bc", "data-bm"], idx);
      removeAnimated(tr);
    }
    paintBasketDerived();
  }
}
/* Repaint only what is derived: the per-line figures and the estimate card. The inputs are
   left alone, so typing an amount never moves the caret. */
function paintBasketDerived() {
  if (!baskUI) return;
  const root = modalRoot();
  const est = estimateOf(basketShape(baskUI.draft));
  const box = root.querySelector("#bk-est");
  if (box) box.innerHTML = basketEstHtml(est);
  est.rows.forEach((r) => {
    setText(root, '#bk-lines tr:not([data-leaving]) [data-bu="' + r.i + '"]', r.offer ? unitText(r.unitPrice, r.offer.row.unit) : "—");
    setText(root, '#bk-lines tr:not([data-leaving]) [data-bw="' + r.i + '"]', r.offer ? money(r.cost) : "—");
    setText(root, '#bk-lines tr:not([data-leaving]) [data-bp="' + r.i + '"]', r.offer ? String(r.packs) : "—");
    setText(root, '#bk-lines tr:not([data-leaving]) [data-bc="' + r.i + '"]', r.offer ? money(r.packsCost) : "—");
    setText(root, '#bk-lines tr:not([data-leaving]) [data-bm="' + r.i + '"]', r.offer ? r.market || "—" : "no price");
  });
}
