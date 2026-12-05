/* ============ ENTRY DIALOG — one purchase, logged ============
   The smallest editor in the app, because it gets used at the till: date, store,
   what it was, what it cost. Linking a product is optional but is what makes the
   spend count in plan-vs-actual; picking one fills in name and category. */
function blankEntry() {
  return { id: uid(), date: today(), store: "", product: "", name: "", category: "", qty: 1, amount: "", notes: "" };
}
function openEntry(id) {
  const e = id ? entryById(id) : null;
  const draft = e
    ? {
        id: e.id,
        date: e.date || today(),
        store: e.store || "",
        product: e.product || "",
        name: e.name || "",
        category: e.category || "",
        qty: e.qty === "" || e.qty == null ? "" : String(e.qty),
        amount: e.amount === "" || e.amount == null ? "" : String(e.amount),
        notes: e.notes || "",
      }
    : blankEntry();
  entUI = { draft: draft, stamp: "" };
  entUI.stamp = JSON.stringify(entryShape(draft));
  render();
}
function entryShape(d) {
  return {
    rec: {
      id: d.id,
      date: dateOr(d.date) || today(),
      store: String(d.store || "").trim(),
      product: String(d.product || ""),
      name: String(d.name || "").trim(),
      category: String(d.category || "").trim(),
      qty: numOrEmpty(d.qty),
      amount: numOrEmpty(d.amount),
      notes: String(d.notes || "").trim(),
    },
  };
}
/* Write the draft to state, then close. Nothing exists until Save — a cancelled
   entry never reaches the ledger, and an unchanged draft is a no-op. */
function entrySave() {
  if (!entUI) return;
  const d = entUI.draft;
  if (!(toNum(d.amount) > 0)) {
    tell("How much did it cost?");
    return;
  }
  const s = entryShape(d);
  const stamp = JSON.stringify(s);
  if (entUI.stamp === stamp) {
    closeModal();
    return;
  }
  const cur = entryById(s.rec.id);
  listCategory(s.rec.category, cur && cur.category);
  if (cur) Object.assign(cur, s.rec);
  else state.entries.push(s.rec);
  ui.reveal = s.rec.id; // a new or redated purchase may land on another page: turn to it
  saveState();
  closeModal();
}
async function deleteEntry(id) {
  const e = entryById(id);
  if (!e) return;
  const msg = 'Delete the purchase "' + entryName(e) + '" (' + money(toNum(e.amount) || 0) + ")?";
  if (!(await ask(msg, "Delete", true))) return;
  state.entries = state.entries.filter((x) => x.id !== id);
  saveState();
  closeModal();
}

function entryPlanHtml(d) {
  const p = productById(d.product);
  if (!p) return "";
  const pick = bestPickOf(poolOf(p));
  if (!pick) return "";
  return (
    '<div class="hint">The plan for ' +
    esc(p.name) +
    " is " +
    esc(unitText(pick.unitPrice, pick.offer.row.unit)) +
    " at " +
    esc(pick.offer.row.market || "anywhere") +
    (toNum(d.amount) > 0
      ? " — this purchase is " + esc(money(toNum(d.amount) / (toNum(d.qty) || 1))) + " per unit"
      : "") +
    ".</div>"
  );
}
function entryModalHtml() {
  const d = entUI.draft;
  const saved = entryById(d.id);
  const bar =
    (saved ? '<button class="btn ghost danger" id="en-del">Delete</button>' : "") +
    '<button class="btn primary" id="en-save">Save</button>';
  const p = productById(d.product);
  const h =
    '<div class="props">' +
    prop("Date", '<input id="en-date" aria-label="Date" type="date" value="' + esc(d.date) + '">', "◷") +
    prop(
      "Qty",
      '<input id="en-qty" aria-label="Qty" type="number" step="any" min="0" placeholder="1" value="' +
        esc(d.qty) +
        '">',
      "#",
    ) +
    prop(
      "Paid (€)",
      '<input id="en-amount" aria-label="Paid in euro" type="number" step="any" min="0" placeholder="0.00" value="' +
        esc(d.amount) +
        '">',
      "#",
    ) +
    prop(
      "Store",
      '<input id="en-store" aria-label="Store" list="market-options" placeholder="Where you bought it" value="' +
        esc(d.store) +
        '">',
      "≡",
    ) +
    prop(
      "Category",
      '<input id="en-cat" aria-label="Category" list="cat-options" placeholder="Optional" value="' +
        esc(d.category) +
        '">',
      "≡",
    ) +
    prop(
      "Linked product",
      '<select id="en-product" aria-label="Linked product"><option value="">— none, just the spend —</option>' +
        sortedProducts(d.product)
          .map(
            (x) =>
              '<option value="' +
              x.id +
              '"' +
              (d.product === x.id ? " selected" : "") +
              ">" +
              esc(productOptionName(x)) +
              "</option>",
          )
          .join("") +
        "</select>",
      "▾",
    ) +
    "</div>" +
    '<div class="hint">A linked purchase counts in plan-vs-actual and inherits the product\'s name and category.</div>' +
    '<h3 class="view-h">Notes</h3><textarea id="en-notes" class="blk-text" placeholder="Optional…">' +
    esc(d.notes) +
    "</textarea>" +
    '<div id="en-plan">' +
    entryPlanHtml(d) +
    "</div>";
  return modalWrap({
    crumb: "Log / " + (saved ? "Edit" : "New"),
    title: d.name,
    titleId: "en-name",
    placeholder: p ? p.name : "What did you buy?",
    body: h,
    bar: bar,
  });
}
function paintEntryPlan() {
  if (!entUI) return;
  const plan = modalRoot().querySelector("#en-plan");
  if (plan) plan.innerHTML = entryPlanHtml(entUI.draft);
}
function entryInput(e) {
  const el = e.target;
  const d = entUI.draft;
  if (el.id === "en-name") d.name = titleText(el); // the title is the name field
  else if (el.id === "en-date") d.date = el.value;
  else if (el.id === "en-store") d.store = el.value;
  else if (el.id === "en-cat") d.category = el.value;
  else if (el.id === "en-qty") {
    d.qty = el.value;
    paintEntryPlan();
  } else if (el.id === "en-amount") {
    d.amount = el.value;
    paintEntryPlan();
  } else if (el.id === "en-notes") d.notes = el.value;
}
function entryChange(e) {
  const el = e.target;
  const d = entUI.draft;
  if (el.id !== "en-product") return;
  d.product = el.value;
  // picking a product fills the blanks — name and category come from the library
  const p = productById(d.product);
  const fillName = !!(p && !String(d.name || "").trim());
  const fillCat = !!(p && !String(d.category || "").trim());
  if (fillName) d.name = p.name || "";
  if (fillCat) d.category = p.category || "";
  const root = modalRoot();
  const plan = root.querySelector("#en-plan");
  if (!plan) return renderModal();
  const title = root.querySelector("#en-name");
  if (title) {
    if (fillName) title.textContent = d.name;
    title.dataset.placeholder = p ? p.name : "What did you buy?";
  }
  const cat = root.querySelector("#en-cat");
  if (cat && fillCat) cat.value = d.category;
  plan.innerHTML = entryPlanHtml(d);
}
function entryClick(e) {
  const el = e.target;
  const d = entUI.draft;
  if (el.closest("#en-del")) return deleteEntry(d.id);
  if (el.closest("#en-save")) return entrySave();
}
