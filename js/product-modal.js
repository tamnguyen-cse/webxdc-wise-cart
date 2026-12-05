/* ============ PRODUCT DIALOG ============
   Everything about one product in one place: its fields, the variations you can buy, the
   versions they are compared within, and every price recorded. Edits land in a draft —
   Save (⌘Enter) writes it and closes, Esc discards after asking — and the derived €/unit
   cells repaint without rebuilding the table, so typing a price never moves the caret. */
function blankProduct() {
  return {
    id: uid(),
    name: "",
    category: "",
    unit: "kg",
    amount: 1,
    notes: "",
    link: "",
    best: "",
    variations: [],
    versions: [],
    prices: [],
  };
}
function openProduct(id) {
  const p = id ? productById(id) : null;
  const draft = p
    ? {
        id: p.id,
        name: p.name || "",
        category: p.category || "",
        unit: normUnit(p.unit) || "piece",
        amount: p.amount === "" || p.amount == null ? "" : String(p.amount),
        notes: p.notes || "",
        link: p.link || "",
        best: p.best || "",
        variations: clone(variationsOf(p.id)),
        versions: clone(versionsOf(p.id)),
        prices: clone(pricesOf(p.id)),
      }
    : blankProduct();
  prodUI = { vEdit: false, draft: draft, stamp: "" };
  prodUI.stamp = JSON.stringify(productShape(draft)); // opening and closing changes nothing
  render();
}
/* The draft as it would be stored: blank rows dropped, ids kept, numbers coerced. */
function productShape(d) {
  const pUnit = normUnit(d.unit) || "piece";
  const variations = d.variations
    .filter((v) => String(v.name || "").trim())
    .map((v) => ({
      id: v.id,
      product: d.id,
      name: String(v.name).trim(),
      brand: String(v.brand || "").trim(),
      pack: numOrEmpty(v.pack),
      unit: normUnit(v.unit) || pUnit,
      notes: String(v.notes || "").trim(),
    }));
  const vids = {};
  variations.forEach((v) => (vids[v.id] = 1));
  const versions = d.versions
    .filter((v) => String(v.label || "").trim() || dateOr(v.date))
    .map((v) => ({
      id: v.id,
      product: d.id,
      label: String(v.label || "").trim(),
      date: dateOr(v.date),
      notes: String(v.notes || "").trim(),
    }));
  const rids = {};
  versions.forEach((v) => (rids[v.id] = 1));
  const prices = d.prices
    .filter((r) => vids[r.variation] && String(r.market || "").trim() && numOrEmpty(r.price) !== "" && numOrEmpty(r.pack) !== "")
    .map((r) => ({
      id: r.id,
      product: d.id,
      variation: r.variation,
      version: rids[r.version] ? r.version : "",
      market: String(r.market).trim(),
      date: dateOr(r.date) || today(),
      price: numOrEmpty(r.price),
      pack: numOrEmpty(r.pack),
      unit: normUnit(r.unit) || "piece",
      notes: String(r.notes || "").trim(),
    }));
  const rec = {
    id: d.id,
    name: String(d.name || "").trim(),
    category: String(d.category || "").trim(),
    unit: pUnit,
    amount: numOrEmpty(d.amount),
    notes: String(d.notes || "").trim(),
    link: String(d.link || "").trim(),
    best: vids[d.best] ? d.best : "",
    updated: 0, // stamped on write, so an unchanged draft never bumps the date
  };
  const empty =
    !rec.name && !rec.category && !rec.notes && !rec.link && !variations.length && !versions.length && !prices.length;
  return { empty: empty, rec: rec, variations: variations, versions: versions, prices: prices };
}
/* The same rows the comparison engine reads, but from the draft rather than the state. */
function draftPool(d) {
  const s = productShape(d);
  return { product: s.rec, variations: s.variations, versions: s.versions, prices: s.prices };
}
/* Write the draft to state, then close. Nothing exists until Save: a cancelled new product
   never gets created, and an unchanged draft keeps the old `updated`. */
function productSave() {
  if (!prodUI) return;
  if (prodUI.vEdit) productLinkCommit(); // a half-typed link goes with the rest
  const d = prodUI.draft;
  if (!String(d.name || "").trim()) {
    tell("Give it a name first.");
    return;
  }
  const s = productShape(d);
  const stamp = JSON.stringify(s);
  if (prodUI.stamp === stamp) {
    closeModal(); // nothing changed: close without bumping `updated`
    return;
  }
  prodUI.stamp = stamp;
  const id = s.rec.id;
  const cur = productById(id);
  const rec = Object.assign({}, s.rec, { updated: today() });
  listCategory(rec.category, cur && cur.category);
  if (cur) Object.assign(cur, rec);
  else state.products.push(rec);
  state.variations = state.variations.filter((v) => v.product !== id).concat(s.variations);
  state.versions = state.versions.filter((v) => v.product !== id).concat(s.versions);
  state.prices = state.prices.filter((r) => r.product !== id).concat(s.prices);
  sweepRefs();
  ui.reveal = id; // a new or renamed product may sort onto another page: turn to it
  saveState();
  closeModal();
}
/* Link field: shown as "↗ link" with Change / Remove, never as a raw URL. */
function productLinkHtml() {
  const d = prodUI.draft;
  if (prodUI.vEdit)
    return (
      '<span class="vref"><input id="pd-link" type="text" value="' +
      esc(d.link) +
      '" placeholder="Paste a link"><button class="btn sm" id="pd-link-ok">OK</button></span>'
    );
  if (!d.link) return '<span class="vref"><button class="btn sm" id="pd-link-edit">+ Add link</button></span>';
  return (
    '<span class="vref"><a class="vlink" href="' +
    esc(d.link) +
    '" target="_blank" rel="noopener">↗ link</a>' +
    '<button class="btn sm" id="pd-link-edit">Change</button>' +
    '<button class="btn sm danger" id="pd-link-del">Remove</button></span>'
  );
}
/* The suggested buy, in words, with what it beats. This is the sentence the whole app is
   for: which variation, at what unit price, in which store — and what the next best costs. */
function pickBanner(pool) {
  const pick = bestPickOf(pool);
  const unit = pool.product.unit;
  let h = "";
  if (!pool.variations.length)
    h =
      "No variations yet — add one row per pack you can actually buy (store brand, other brands, other sizes). " +
      "Amounts are compared as " +
      perUnit(unit) +
      ", so a 400 g pack and a 1 kg pack compete fairly.";
  else if (!pick)
    h =
      "No comparable price yet. Prices are only compared inside one unit family — a product sold by " +
      esc(unitLabel(unit)) +
      " is ranked as " +
      perUnit(unit) +
      ", so record each price with the pack it came in.";
  else {
    const row = pick.offer.row;
    h =
      "Suggested buy: <b>" +
      esc(pick.variation.name) +
      "</b> — <b>" +
      unitText(pick.unitPrice, row.unit) +
      "</b> for a " +
      packText(row.pack, row.unit) +
      " at <b>" +
      esc(row.market || "—") +
      "</b>" +
      (dateOr(row.date) ? " (" + dateOr(row.date) + ")" : "");
    if (pick.compared > 1 && pick.dearest && pick.dearest.unitPrice - pick.unitPrice > 1e-9)
      h +=
        '<div class="hint">Cheapest of ' +
        plural(pick.compared, "priced variation") +
        " on the current version — the dearest is " +
        unitText(pick.dearest.unitPrice, pick.dearest.offer.row.unit) +
        " (" +
        esc(pick.dearest.variation.name) +
        "), " +
        unitText(pick.dearest.unitPrice - pick.unitPrice, row.unit) +
        " more.</div>";
    if (pick.pinned && pick.pinMissing) {
      const pin = pool.variations.filter((v) => v.id === pool.product.best)[0];
      h +=
        '<div class="hint">You pinned “' +
        esc((pin && pin.name) || "a variation") +
        '”, but it has no comparable price yet — showing the cheapest instead.</div>';
    } else if (pick.pinned && !pick.isCheapest && pick.cheapest)
      h +=
        '<div class="hint">Pinned by you. The cheapest is <b>' +
        esc(pick.cheapest.variation.name) +
        "</b> at " +
        unitText(pick.cheapest.unitPrice, pick.cheapest.offer.row.unit) +
        ", " +
        unitText(pick.unitPrice - pick.cheapest.unitPrice, row.unit) +
        " less. Use ↺ auto to follow the cheapest again.</div>";
    if (!pick.onNewest)
      h += '<div class="hint">The newest version has no price yet, so this is the newest version that has one.</div>';
  }
  return h;
}
/* <option> list of a product's variations, for the price rows' "Variation" cell. */
function varOptions(d, sel) {
  const list = d.variations.filter((v) => String(v.name || "").trim());
  if (!list.length) return '<option value="">— add a variation first —</option>';
  return list
    .map(
      (v) =>
        '<option value="' +
        v.id +
        '"' +
        (v.id === sel ? " selected" : "") +
        ">" +
        esc(String(v.name).trim() + (numOrEmpty(v.pack) !== "" ? " (" + packText(v.pack, v.unit) + ")" : "")) +
        "</option>",
    )
    .join("");
}
/* <option> list of the product's versions, newest first, plus "no version". */
function verOptions(d, sel) {
  return (
    '<option value=""' +
    (!sel ? " selected" : "") +
    ">— no version —</option>" +
    versionsSorted(d.versions)
      .map(
        (v) =>
          '<option value="' +
          v.id +
          '"' +
          (v.id === sel ? " selected" : "") +
          ">" +
          esc((String(v.label || "").trim() || "version") + (dateOr(v.date) ? " · " + dateOr(v.date) : "")) +
          "</option>",
      )
      .join("")
  );
}
/* ---- the three tables ---- */
function pdVarBestCellHtml(v, i, pool, pick) {
  const pinned = pool.product.best === v.id;
  const cheapest = !!pick && !pinned && pick.variation.id === v.id;
  return pinned
    ? '<button class="btn sm bv-auto" data-v="' +
        i +
        '" title="Follow the cheapest variation again">↺ auto</button><span class="pill tag-blue">pinned</span>'
    : '<button class="btn sm bv-best" data-v="' +
        i +
        '" title="Always buy this variation">Use</button>' +
        (cheapest ? cheapMark("Cheapest") : "");
}
function pdVarRowHtml(v, i, pool, pick) {
  const offer = offerFor(pool, v.id, "");
  return (
    '<tr><td><input class="pv-name" data-v="' +
    i +
    '" type="text" placeholder="e.g. Pirkka oat drink 1 l" value="' +
    esc(v.name || "") +
    '"></td>' +
    '<td><input class="pv-brand" data-v="' +
    i +
    '" type="text" placeholder="brand" value="' +
    esc(v.brand || "") +
    '"></td>' +
    '<td class="num"><input class="pv-pack" data-v="' +
    i +
    '" type="number" step="any" min="0" placeholder="1" value="' +
    esc(v.pack === "" || v.pack == null ? "" : v.pack) +
    '"></td>' +
    '<td><select class="pv-unit" data-v="' +
    i +
    '">' +
    unitOpts(v.unit, true) +
    "</select></td>" +
    '<td class="num ro" data-uv="' +
    i +
    '">' +
    (offer ? unitText(offer.unitPrice, offer.row.unit) : "—") +
    "</td>" +
    '<td class="ro" data-uw="' +
    i +
    '">' +
    esc(offer ? offer.row.market || "—" : "no price") +
    "</td>" +
    '<td data-vb="' +
    i +
    '">' +
    pdVarBestCellHtml(v, i, pool, pick) +
    "</td>" +
    '<td><button class="iconbtn pv-del" data-v="' +
    i +
    '" title="Remove variation">✕</button></td></tr>'
  );
}
function pdVarsInner(pool) {
  const d = prodUI.draft;
  const pick = bestPickOf(pool);
  let h = "";
  if (!d.variations.length)
    h +=
      '<div class="hint">None yet — store brand, other brands, other sizes. Each one is a separate row, and its ' +
      "price per " +
      (baseUnit(d.unit) || "unit") +
      " is what gets compared.</div>";
  else {
    h +=
      '<div class="tbl-wrap"><table class="ptable pt-var"><thead><tr><th>Variation</th><th>Brand</th><th class="num">Pack</th><th>Unit</th><th class="num">Unit price</th><th>Where</th><th>Best choice</th><th></th></tr></thead><tbody>' +
      d.variations.map((v, i) => pdVarRowHtml(v, i, pool, pick)).join("") +
      "</tbody></table></div>";
  }
  return h + '<button class="btn ghost add-row pd-addvar">+ Add variation</button>';
}
function pdVarSection(pool) {
  return viewHead("Variations", "one row per pack you can buy") + '<div id="pd-vars">' + pdVarsInner(pool) + "</div>";
}
function pdVerOrder(d) {
  return d.versions
    .map((v, i) => i)
    .sort(
      (a, b) =>
        dateOr(d.versions[b].date).localeCompare(dateOr(d.versions[a].date)) ||
        String(d.versions[a].label || "").localeCompare(String(d.versions[b].label || "")),
    );
}
function pdVerRowHtml(v, i, newestId) {
  return (
    '<tr><td><input class="vr-label" data-r="' +
    i +
    '" type="text" placeholder="e.g. 2026 recipe" value="' +
    esc(v.label || "") +
    '"></td>' +
    '<td><input class="vr-date" data-r="' +
    i +
    '" type="date" value="' +
    esc(dateOr(v.date)) +
    '"></td>' +
    '<td><input class="vr-notes" data-r="' +
    i +
    '" type="text" placeholder="what changed" value="' +
    esc(v.notes || "") +
    '"></td>' +
    '<td class="vr-new">' +
    (v.id === newestId ? '<span class="pill tag-blue">newest</span>' : "") +
    "</td>" +
    '<td><button class="iconbtn vr-del" data-r="' +
    i +
    '" title="Remove version">✕</button></td></tr>'
  );
}
function pdVersInner() {
  const d = prodUI.draft;
  const order = pdVerOrder(d);
  const newestId = order.length ? d.versions[order[0]].id : "";
  let h = "";
  if (!d.versions.length)
    h +=
      '<div class="hint">None yet. Add one when the product itself changes — a reformulation, a new pack size, a ' +
      "different supplier. Prices recorded without a version stay comparable.</div>";
  else {
    h +=
      '<div class="tbl-wrap"><table class="ptable"><thead><tr><th>Version</th><th>From</th><th>What changed</th><th></th><th></th></tr></thead><tbody>' +
      order.map((i) => pdVerRowHtml(d.versions[i], i, newestId)).join("") +
      "</tbody></table></div>" +
      '<div class="hint">Only the newest version is compared: once a product is reformulated, an old price is ' +
      "history, not an option. Its prices stay, and older versions are used only when the newest has none.</div>";
  }
  return h + '<button class="btn ghost add-row pd-addver">+ Add version</button>';
}
function pdVerSection() {
  return viewHead("Versions", "the product's own timeline") + '<div id="pd-vers">' + pdVersInner() + "</div>";
}
function pdPriceOrder(d) {
  return d.prices
    .map((r, i) => i)
    .sort(
      (a, b) =>
        dateOr(d.prices[b].date).localeCompare(dateOr(d.prices[a].date)) ||
        String(d.prices[a].market || "").localeCompare(String(d.prices[b].market || "")),
    );
}
function pdPriceRowHtml(r, i, d, fam, hasVer) {
  const up = unitPriceOf(r);
  const off = up != null && baseUnit(r.unit) !== fam;
  return (
    '<tr><td><input class="pp-date" data-p="' +
    i +
    '" type="date" value="' +
    esc(dateOr(r.date)) +
    '"></td>' +
    '<td><input class="pp-market" data-p="' +
    i +
    '" type="text" list="market-options" placeholder="store" value="' +
    esc(r.market || "") +
    '"></td>' +
    '<td><select class="pp-var" data-p="' +
    i +
    '">' +
    varOptions(d, r.variation) +
    "</select></td>" +
    (hasVer ? '<td><select class="pp-ver" data-p="' + i + '">' + verOptions(d, r.version) + "</select></td>" : "") +
    '<td class="nu pack"><input class="pp-pack" data-p="' +
    i +
    '" type="number" step="any" min="0" placeholder="1" value="' +
    esc(r.pack === "" || r.pack == null ? "" : r.pack) +
    '"><select class="pp-unit" data-p="' +
    i +
    '">' +
    unitOpts(r.unit, true) +
    "</select></td>" +
    '<td class="num paid"><span class="cur">€</span><input class="pp-price" data-p="' +
    i +
    '" type="number" step="0.01" min="0" placeholder="0.00" value="' +
    esc(r.price === "" || r.price == null ? "" : r.price) +
    '"></td>' +
    '<td class="num ro" data-up="' +
    i +
    '">' +
    (up == null ? "—" : unitText(up, r.unit) + (off ? " ≠" : "")) +
    "</td>" +
    '<td><input class="pp-note" data-p="' +
    i +
    '" type="text" placeholder="offer, club price…" value="' +
    esc(r.notes || "") +
    '"></td>' +
    '<td><button class="iconbtn pp-del" data-p="' +
    i +
    '" title="Remove price">✕</button></td></tr>'
  );
}
function pdMismatchHintHtml(d, fam) {
  const mismatch = d.prices.some((r) => {
    const up = unitPriceOf(r);
    return up != null && baseUnit(r.unit) !== fam;
  });
  return mismatch
    ? '<div class="hint" id="pd-mismatch">“≠” marks a price whose unit is a different family from the product\'s (' +
        esc(unitLabel(d.unit)) +
        " → " +
        perUnit(d.unit) +
        "). It is kept, but never compared.</div>"
    : "";
}
function pdPricesInner(pool) {
  const d = prodUI.draft;
  const fam = baseUnit(pool.product.unit);
  const order = pdPriceOrder(d);
  let h = "";
  if (!d.prices.length)
    h += '<div class="hint">No prices yet. A row is: what you paid, for which pack, in which store, on which day.</div>';
  else {
    const hasVer = d.versions.length > 0; // the Version column only once the product has versions
    h +=
      '<div class="tbl-wrap"><table class="ptable pt-price' +
      (hasVer ? " pt-ver" : "") +
      '"><thead><tr><th>Date</th><th>Store</th><th>Variation</th>' +
      (hasVer ? "<th>Version</th>" : "") +
      '<th class="pack">Pack</th><th>Paid</th><th class="num">Unit price</th><th>Note</th><th></th></tr></thead><tbody>' +
      order.map((i) => pdPriceRowHtml(d.prices[i], i, d, fam, hasVer)).join("") +
      "</tbody></table></div>" +
      pdMismatchHintHtml(d, fam);
  }
  return h + '<button class="btn ghost add-row pd-addprice">+ Add price</button>';
}
function pdPriceSection(pool) {
  return viewHead("Prices", "one row per receipt, newest first") + '<div id="pd-prices">' + pdPricesInner(pool) + "</div>";
}
function productModalHtml() {
  const d = prodUI.draft;
  const pool = draftPool(d);
  const saved = productById(d.id);
  const bar =
    (saved ? '<button class="btn ghost danger" id="pd-del">Delete</button>' : "") +
    '<button class="btn primary" id="pd-save">Save</button>';
  let h =
    '<div class="props">' +
    prop(
      "Category",
      '<input id="pd-cat" aria-label="Category" type="text" list="cat-options" placeholder="e.g. Dairy" value="' +
        esc(d.category) +
        '">',
      "≡",
    ) +
    prop("Unit", '<select id="pd-unit" aria-label="Unit">' + unitOpts(d.unit) + "</select>", "▾") +
    prop(
      "Usually bought",
      '<input id="pd-amount" aria-label="Usually bought" type="number" step="any" min="0" placeholder="1" value="' +
        esc(d.amount) +
        '">',
      "#",
    ) +
    prop("Link", productLinkHtml(), "↗") +
    "</div>" +
    '<h3 class="view-h">Notes</h3><textarea id="pd-notes" class="blk-text" placeholder="What you use it for, brand notes, what to check next time…">' +
    esc(d.notes) +
    "</textarea>" +
    viewHead("What to buy") +
    '<div class="view-p" id="pd-pick">' +
    pickBanner(pool) +
    "</div>";
  h += pdVarSection(pool) + pdVerSection() + pdPriceSection(pool);
  return modalWrap({
    crumb: "Products / " + (saved ? "Edit" : "New"),
    title: d.name,
    titleId: "pd-name",
    placeholder: "New product",
    body: h,
    bar: bar,
  });
}
/* Repaint only the link control in place so editing it never redraws the sheet. */
function productLinkRepaint() {
  const cur = modalRoot().querySelector(".vref");
  if (!cur) return renderModal();
  const next = htmlToEl(productLinkHtml());
  if (!next) return renderModal();
  cur.replaceWith(next);
}
/* Commit the link being edited: empty removes it, a bare domain gets https:// */
function productLinkCommit() {
  const inp = $("#pd-link");
  const v = inp ? inp.value.trim() : prodUI.draft.link;
  prodUI.draft.link = v && !/^https?:\/\//i.test(v) ? "https://" + v : v;
  prodUI.vEdit = false;
  productLinkRepaint();
}
function productLinkEdit(on) {
  prodUI.vEdit = on;
  productLinkRepaint();
  const inp = $("#pd-link");
  if (inp) inp.focus();
}
function productKey(e) {
  if (e.target.id !== "pd-link") return;
  if (e.key === "Enter") productLinkCommit();
  else if (e.key === "Escape") {
    e.stopPropagation(); // cancel the link edit only, keep the dialog open
    productLinkEdit(false);
  }
}
/* Decrement draft-index attributes on surviving rows after splicing an item out of an array. */
function shiftRowAttrs(scope, attrs, removedIdx) {
  attrs.forEach((attr) => {
    scope.querySelectorAll("[" + attr + "]").forEach((el) => {
      if (el.closest("tr[data-leaving]")) return;
      const n = +el.getAttribute(attr);
      if (n > removedIdx) el.setAttribute(attr, String(n - 1));
    });
  });
}
function syncVerBadges() {
  if (!prodUI) return;
  const d = prodUI.draft;
  const order = pdVerOrder(d);
  const newestId = order.length ? d.versions[order[0]].id : "";
  const box = modalRoot().querySelector("#pd-vers");
  if (!box) return;
  box.querySelectorAll("tbody tr:not([data-leaving])").forEach((tr) => {
    const inp = tr.querySelector(".vr-label");
    const cell = tr.querySelector(".vr-new");
    if (!inp || !cell) return;
    const v = d.versions[+inp.dataset.r];
    const next = v && v.id === newestId ? '<span class="pill tag-blue">newest</span>' : "";
    if (cell.innerHTML !== next) cell.innerHTML = next;
  });
}
function syncPriceVarOptions() {
  if (!prodUI) return;
  const d = prodUI.draft;
  modalRoot()
    .querySelectorAll("#pd-prices tbody tr:not([data-leaving]) .pp-var")
    .forEach((sel) => {
      const r = d.prices[+sel.dataset.p];
      sel.innerHTML = varOptions(d, r ? r.variation : "");
    });
}
function syncPriceVerOptions() {
  if (!prodUI) return;
  const d = prodUI.draft;
  modalRoot()
    .querySelectorAll("#pd-prices tbody tr:not([data-leaving]) .pp-ver")
    .forEach((sel) => {
      const r = d.prices[+sel.dataset.p];
      sel.innerHTML = verOptions(d, r ? r.version : "");
    });
}
function syncPriceMismatchHint(d, fam) {
  const box = modalRoot().querySelector("#pd-prices");
  if (!box) return;
  const cur = box.querySelector("#pd-mismatch");
  const nextHtml = pdMismatchHintHtml(d, fam);
  if (!nextHtml) {
    if (cur) cur.remove();
  } else if (cur) {
    cur.outerHTML = nextHtml;
  } else {
    const btn = box.querySelector(".pd-addprice");
    const next = htmlToEl(nextHtml);
    if (btn && next) btn.before(next);
  }
}
/* A blank price row, pre-filled from the newest version and the first variation so a
   receipt can be typed in without touching the selects. */
function makePrice(d) {
  const v = d.variations.filter((x) => String(x.name || "").trim())[0] || null;
  const vers = versionsSorted(d.versions);
  return {
    id: uid(),
    product: d.id,
    variation: v ? v.id : "",
    version: vers.length ? vers[0].id : "",
    market: markets()[0] || "",
    date: today(),
    price: "",
    pack: v ? v.pack : numOrEmpty(d.amount),
    unit: v ? v.unit : normUnit(d.unit) || "piece",
    notes: "",
  };
}
async function removeVariation(i) {
  const d = prodUI.draft;
  const v = d.variations[i];
  if (!v) return;
  const n = d.prices.filter((r) => r.variation === v.id).length;
  const msg =
    'Remove "' +
    (String(v.name || "").trim() || "this variation") +
    '"?' +
    (n ? "\n\n" + plural(n, "price") + " recorded for it go too." : "");
  if (!(await ask(msg, "Remove", true))) return;
  const idx = d.variations.indexOf(v);
  if (idx < 0) return;
  d.variations.splice(idx, 1);
  const hadPrices = d.prices.some((r) => r.variation === v.id);
  d.prices = d.prices.filter((r) => r.variation !== v.id);
  if (d.best === v.id) d.best = "";
  const root = modalRoot();
  const box = root.querySelector("#pd-vars");
  if (!box) return renderModal();
  const pool = draftPool(d);
  if (!d.variations.length) {
    box.innerHTML = pdVarsInner(pool);
  } else {
    const tr = box.querySelector('tr:not([data-leaving]) .pv-name[data-v="' + idx + '"]')?.closest("tr");
    if (!tr) return renderModal();
    tr.dataset.leaving = "1";
    shiftRowAttrs(box, ["data-v", "data-uv", "data-uw", "data-vb"], idx);
    removeAnimated(tr);
  }
  const pbox = root.querySelector("#pd-prices");
  if (hadPrices && pbox) pbox.innerHTML = pdPricesInner(pool);
  else syncPriceVarOptions();
  paintProductDerived();
}
/* Removing a version keeps its prices (a receipt happened) but drops them to "no version",
   where they are no longer compared until a newer version is entered. */
async function removeVersion(i) {
  const d = prodUI.draft;
  const v = d.versions[i];
  if (!v) return;
  const n = d.prices.filter((r) => r.version === v.id).length;
  const msg =
    'Remove version "' +
    (String(v.label || "").trim() || dateOr(v.date) || "this version") +
    '"?' +
    (n ? "\n\nIts " + plural(n, "price") + ' stay, and fall back to “no version”.' : "");
  if (!(await ask(msg, "Remove", true))) return;
  const idx = d.versions.indexOf(v);
  if (idx < 0) return;
  d.versions.splice(idx, 1);
  d.prices.forEach((r) => {
    if (r.version === v.id) r.version = "";
  });
  const root = modalRoot();
  const box = root.querySelector("#pd-vers");
  if (!box) return renderModal();
  const pool = draftPool(d);
  if (!d.versions.length) {
    box.innerHTML = pdVersInner();
    const pbox = root.querySelector("#pd-prices");
    if (pbox) pbox.innerHTML = pdPricesInner(pool);
  } else {
    const tr = box.querySelector('tr:not([data-leaving]) .vr-label[data-r="' + idx + '"]')?.closest("tr");
    if (!tr) return renderModal();
    tr.dataset.leaving = "1";
    shiftRowAttrs(box, ["data-r"], idx);
    syncVerBadges();
    syncPriceVerOptions();
    removeAnimated(tr);
  }
  paintProductDerived();
}
/* Deleting a product takes its variations, versions and prices, and the basket lines that
   used it — so say so before doing it. */
async function deleteProduct(id) {
  const p = productById(id);
  if (!p) return;
  const vars = variationsOf(id).length;
  const ps = pricesOf(id).length;
  const used = state.baskets.filter((b) => (b.items || []).some((it) => it.product === id));
  const bought = state.entries.filter((e) => e.product === id).length;
  const uses = [used.length && plural(used.length, "basket"), bought && plural(bought, "logged purchase")]
    .filter(Boolean)
    .join(" and ");
  const detail =
    plural(vars, "variation") +
    ", " +
    plural(ps, "price") +
    (used.length ? " and " + plural(used.length, "basket line") + " go with it." : " go with it.") +
    (bought ? " Logged purchases stay, unlinked." : "");
  if (!(await confirmDelete(p, p.name || "this product", uses, detail))) return;
  state.products = state.products.filter((x) => x.id !== id);
  state.variations = state.variations.filter((v) => v.product !== id);
  state.versions = state.versions.filter((v) => v.product !== id);
  state.prices = state.prices.filter((r) => r.product !== id);
  state.baskets.forEach((b) => {
    b.items = (b.items || []).filter((it) => it.product !== id);
  });
  saveState();
  closeModal();
}
function productInput(e) {
  const el = e.target;
  const d = prodUI.draft;
  const vi = +el.dataset.v;
  const ri = +el.dataset.r;
  const pi = +el.dataset.p;
  const cls = el.className;
  if (el.id === "pd-name") d.name = titleText(el); // the title is the name field
  else if (el.id === "pd-cat") d.category = el.value;
  else if (el.id === "pd-amount") d.amount = el.value;
  else if (el.id === "pd-notes") d.notes = el.value;
  else if (el.id === "pd-link") d.link = el.value;
  else if (cls === "pv-name") {
    d.variations[vi].name = el.value;
    renameVariationOption(d.variations[vi]);
  } else if (cls === "pv-brand") d.variations[vi].brand = el.value;
  else if (cls === "pv-pack") d.variations[vi].pack = el.value;
  else if (cls === "vr-label") d.versions[ri].label = el.value;
  else if (cls === "vr-notes") d.versions[ri].notes = el.value;
  else if (cls === "pp-date") d.prices[pi].date = el.value;
  else if (cls === "pp-market") d.prices[pi].market = el.value;
  else if (cls === "pp-pack") d.prices[pi].pack = el.value;
  else if (cls === "pp-price") d.prices[pi].price = el.value;
  else if (cls === "pp-note") d.prices[pi].notes = el.value;
  else return;
  paintProductDerived();
}
function productChange(e) {
  const el = e.target;
  const d = prodUI.draft;
  const vi = +el.dataset.v;
  const pi = +el.dataset.p;
  if (el.id === "pd-unit") d.unit = el.value;
  else if (el.classList.contains("pv-unit")) d.variations[vi].unit = el.value;
  else if (el.classList.contains("vr-date")) {
    d.versions[+el.dataset.r].date = el.value;
    syncVerBadges();
    syncPriceVerOptions();
  }
  else if (el.classList.contains("pp-unit")) d.prices[pi].unit = el.value;
  else if (el.classList.contains("pp-var")) {
    d.prices[pi].variation = el.value;
    const v = d.variations.filter((x) => x.id === el.value)[0];
    if (v && numOrEmpty(d.prices[pi].pack) === "") {
      d.prices[pi].pack = v.pack;
      d.prices[pi].unit = v.unit;
    }
  } else if (el.classList.contains("pp-ver")) d.prices[pi].version = el.value;
  else return;
  paintProductDerived();
}
function productClick(e) {
  const el = e.target;
  const d = prodUI.draft;
  if (el.closest("#pd-del")) return deleteProduct(d.id);
  if (el.closest("#pd-save")) return productSave();
  if (el.closest("#pd-link-edit")) return productLinkEdit(true);
  if (el.closest("#pd-link-ok")) return productLinkCommit();
  if (el.closest("#pd-link-del")) {
    d.link = "";
    productLinkRepaint();
    return;
  }
  if (el.closest(".pd-addvar")) {
    const v = { id: uid(), product: d.id, name: "", brand: "", pack: "", unit: normUnit(d.unit) || "piece", notes: "" };
    d.variations.push(v);
    const idx = d.variations.length - 1;
    const pool = draftPool(d);
    const pick = bestPickOf(pool);
    const box = modalRoot().querySelector("#pd-vars");
    const tbody = box && box.querySelector("tbody");
    const row = tbody ? htmlToEl(pdVarRowHtml(v, idx, pool, pick)) : null;
    if (tbody && row) {
      tbody.appendChild(row);
      animateIn(row);
    } else if (box) {
      box.innerHTML = pdVarsInner(pool);
      animateIn(box.querySelector("tbody tr:last-child"));
    } else {
      renderModal();
    }
    focusField('.pv-name[data-v="' + idx + '"]');
    return;
  }
  if (el.closest(".pd-addver")) {
    const hadVer = d.versions.length > 0;
    const v = { id: uid(), product: d.id, label: "", date: today(), notes: "" };
    d.versions.push(v);
    const idx = d.versions.length - 1;
    const order = pdVerOrder(d);
    const newestId = order.length ? d.versions[order[0]].id : "";
    const box = modalRoot().querySelector("#pd-vers");
    const tbody = box && box.querySelector("tbody");
    const row = hadVer && tbody ? htmlToEl(pdVerRowHtml(v, idx, newestId)) : null;
    if (row) {
      const pos = order.indexOf(idx);
      const liveRows = [...tbody.querySelectorAll("tr:not([data-leaving])")];
      tbody.insertBefore(row, liveRows[pos] || null);
      animateIn(row);
      syncVerBadges();
      syncPriceVerOptions();
    } else if (box) {
      box.innerHTML = pdVersInner();
      animateIn(box.querySelector('.vr-label[data-r="' + idx + '"]')?.closest("tr"));
      const pbox = modalRoot().querySelector("#pd-prices");
      if (pbox) pbox.innerHTML = pdPricesInner(draftPool(d));
    } else {
      renderModal();
    }
    paintProductDerived();
    focusField('.vr-label[data-r="' + idx + '"]');
    return;
  }
  if (el.closest(".pd-addprice")) {
    const had = d.prices.length > 0;
    const r = makePrice(d);
    d.prices.push(r);
    const idx = d.prices.length - 1;
    const pool = draftPool(d);
    const fam = baseUnit(pool.product.unit);
    const box = modalRoot().querySelector("#pd-prices");
    const tbody = box && box.querySelector("tbody");
    const row = had && tbody ? htmlToEl(pdPriceRowHtml(r, idx, d, fam, d.versions.length > 0)) : null;
    if (row) {
      const pos = pdPriceOrder(d).indexOf(idx);
      const liveRows = [...tbody.querySelectorAll("tr:not([data-leaving])")];
      tbody.insertBefore(row, liveRows[pos] || null);
      animateIn(row);
    } else if (box) {
      box.innerHTML = pdPricesInner(pool);
      animateIn(box.querySelector('.pp-price[data-p="' + idx + '"]')?.closest("tr"));
    } else {
      renderModal();
    }
    paintProductDerived();
    focusField('.pp-price[data-p="' + idx + '"]');
    return;
  }
  const best = el.closest(".bv-best");
  if (best) {
    d.best = d.variations[+best.dataset.v].id;
    paintProductDerived();
    return;
  }
  if (el.closest(".bv-auto")) {
    d.best = "";
    paintProductDerived();
    return;
  }
  const vdel = el.closest(".pv-del");
  if (vdel) return removeVariation(+vdel.dataset.v);
  const rdel = el.closest(".vr-del");
  if (rdel) return removeVersion(+rdel.dataset.r);
  const pdel = el.closest(".pp-del");
  if (pdel) {
    const idx = +pdel.dataset.p;
    d.prices.splice(idx, 1);
    const box = modalRoot().querySelector("#pd-prices");
    if (!box) return renderModal();
    if (!d.prices.length) {
      box.innerHTML = pdPricesInner(draftPool(d));
    } else {
      const tr = pdel.closest("tr");
      if (!tr) return renderModal();
      tr.dataset.leaving = "1";
      shiftRowAttrs(box, ["data-p", "data-up"], idx);
      removeAnimated(tr);
    }
    paintProductDerived();
  }
}
const setText = (root, sel, text) => {
  const el = root.querySelector(sel);
  if (el) el.textContent = text;
};
function focusField(sel) {
  const el = modalRoot().querySelector(sel);
  if (el) el.focus();
}
/* Renaming a variation updates the price rows' selects in place, so no re-render (and no
   lost caret) is needed while typing. */
function renameVariationOption(v) {
  const d = prodUI && prodUI.draft;
  if (!d) return;
  const trimmed = String(v.name || "").trim();
  const label = trimmed + (numOrEmpty(v.pack) === "" ? "" : " (" + packText(v.pack, v.unit) + ")");
  let synced = false;
  modalRoot()
    .querySelectorAll(".pp-var")
    .forEach((sel) => {
      const opt = [...sel.options].find((o) => o.value === v.id);
      if (opt && trimmed) opt.textContent = label;
      else synced = true;
    });
  if (synced) syncPriceVarOptions();
}
/* Repaint only what is derived — the €/unit cells, the "where" cells, best-choice badges
   and the suggestion banner. Never the inputs, so typing a price never moves the caret. */
function paintProductDerived() {
  if (!prodUI) return;
  const root = modalRoot();
  const d = prodUI.draft;
  const pool = draftPool(d);
  const pick = bestPickOf(pool);
  const banner = root.querySelector("#pd-pick");
  if (banner) banner.innerHTML = pickBanner(pool);
  const fam = baseUnit(pool.product.unit);
  d.variations.forEach((v, i) => {
    const offer = offerFor(pool, v.id, "");
    setText(root, '#pd-vars tr:not([data-leaving]) [data-uv="' + i + '"]', offer ? unitText(offer.unitPrice, offer.row.unit) : "—");
    setText(root, '#pd-vars tr:not([data-leaving]) [data-uw="' + i + '"]', offer ? offer.row.market || "—" : "no price");
    const cell = root.querySelector('#pd-vars tr:not([data-leaving]) [data-vb="' + i + '"]');
    if (cell) {
      const next = pdVarBestCellHtml(v, i, pool, pick);
      if (cell.innerHTML !== next) cell.innerHTML = next;
    }
  });
  d.prices.forEach((r, i) => {
    const up = unitPriceOf(r);
    setText(
      root,
      '#pd-prices tr:not([data-leaving]) [data-up="' + i + '"]',
      up == null ? "—" : unitText(up, r.unit) + (baseUnit(r.unit) === fam ? "" : " ≠"),
    );
  });
  syncPriceMismatchHint(d, fam);
}
