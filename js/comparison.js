/* ============ THE COMPARISON ============
   The basis is the unit price, and the only version that competes is the **newest** one:
   once a product is reformulated, an old price is history, not an option. Older versions
   are walked only as a fallback, so a product whose newest version has no prices yet still
   gets a suggestion (marked "older version"). A price whose unit is a different family —
   a 1 l bottle set against a 500 g pack — never takes part. Within a store, only the latest
   observation counts (a stale row must not undercut a fresh one); between stores the
   cheapest wins, because which store to buy in is part of the answer. */
function unitPriceOf(row) {
  const b = toBase(row.pack, row.unit);
  const price = toNum(row.price);
  if (!(b > 0) || !(price > 0)) return null;
  return price / b;
}
function basisVersionsOf(pool) {
  const list = versionsSorted(pool.versions).map((v) => ({
    id: v.id,
    label: v.label || "version",
    date: dateOr(v.date),
  }));
  // prices recorded before the product had any version still count, after the dated ones
  if (pool.prices.some((r) => !r.version)) list.push({ id: "", label: "no version", date: "" });
  return list;
}
/* The price a variation is compared on. For each store, only the **latest** observation of
   that version counts — a price has a date, so a stale row must never undercut the current
   one — and then the cheapest of those stores wins, because buying it where it is cheapest
   is part of the answer. */
function offerFor(pool, variationId, market) {
  const fam = baseUnit(pool.product.unit);
  const basis = basisVersionsOf(pool);
  for (let i = 0; i < basis.length; i++) {
    const latest = {};
    pool.prices.forEach((r) => {
      if (r.variation !== variationId || (r.version || "") !== basis[i].id) return;
      if (market && (r.market || "") !== market) return;
      const up = unitPriceOf(r);
      if (up == null || baseUnit(r.unit) !== fam) return;
      const key = r.market || "";
      const cur = latest[key];
      if (!cur || dateOr(r.date) >= dateOr(cur.row.date))
        latest[key] = { row: r, unitPrice: up, version: basis[i].id };
    });
    let best = null;
    Object.keys(latest).forEach((k) => {
      if (!best || latest[k].unitPrice < best.unitPrice - 1e-9) best = latest[k];
    });
    if (best) return best;
  }
  return null;
}
/* Every variation ranked by unit price; ones without a comparable price go last. */
function rankOf(pool, market) {
  return pool.variations
    .map((v) => {
      const offer = offerFor(pool, v.id, market);
      return { variation: v, offer: offer, unitPrice: offer ? offer.unitPrice : null };
    })
    .sort(
      (a, b) =>
        (a.unitPrice == null ? 1 : 0) - (b.unitPrice == null ? 1 : 0) ||
        (a.unitPrice || 0) - (b.unitPrice || 0) ||
        String(a.variation.name || "").localeCompare(String(b.variation.name || "")),
    );
}
/* The default answer: the cheapest variation among the newest versions, at its cheapest
   store — unless the product pins another variation, in which case the user's choice wins
   and the banner says what it costs them. */
function bestPickOf(pool, market) {
  if (!pool || !pool.variations.length) return null;
  const ranked = rankOf(pool, market);
  const priced = ranked.filter((r) => r.unitPrice != null);
  const cheapest = priced[0] || null;
  const pinnedRow = pool.product.best ? ranked.filter((r) => r.variation.id === pool.product.best)[0] : null;
  const pick = pinnedRow && pinnedRow.unitPrice != null ? pinnedRow : cheapest;
  if (!pick || !pick.offer) return null;
  const newest = basisVersionsOf(pool)[0];
  return {
    variation: pick.variation,
    offer: pick.offer,
    unitPrice: pick.unitPrice,
    pinned: !!pinnedRow,
    pinMissing: !!pinnedRow && pinnedRow.unitPrice == null,
    isCheapest: !!cheapest && cheapest.variation.id === pick.variation.id,
    cheapest: cheapest,
    dearest: priced.length ? priced[priced.length - 1] : null,
    compared: priced.length,
    onNewest: !newest || pick.offer.version === newest.id,
  };
}
