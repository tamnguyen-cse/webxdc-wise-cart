/* ============ STATS TAB — the analytics ============
   Everything here is computed from logged entries over a chosen range: what was
   spent, where, on what — and, per basket, what its plan said versus what the
   same products actually cost when bought for real. */
const RANGES = [["30", "Last 30 days"], ["90", "Last 90 days"], ["365", "Last year"], ["all", "All time"]];
function rangeFrom() {
  const r = String(ui.range || "30");
  if (r === "all") return "";
  const n = Math.max(1, parseInt(r, 10) || 30);
  const t = new Date();
  t.setHours(12, 0, 0, 0);
  t.setDate(t.getDate() - (n - 1));
  return t.toISOString().slice(0, 10);
}
/* Horizontal bar rows for one breakdown: label, bar sized against the biggest row, money. */
function barRows(title, rows, total) {
  let h = '<div class="card"><div class="stat-t">' + esc(title) + "</div>";
  if (!rows.length) return h + '<div class="hint">Nothing logged yet.</div></div>';
  const max = Math.max.apply(null, rows.map((r) => r.amount)) || 1;
  h += '<div class="bars">';
  rows.forEach((r) => {
    const pct = Math.max(2, Math.round((r.amount / max) * 100));
    h +=
      '<div class="bar-row"><span class="bar-lbl" title="' +
      esc(r.label) +
      '">' +
      esc(r.label) +
      '</span><div class="bar"><i style="width:' +
      pct +
      '%"></i></div><b>' +
      money(r.amount) +
      '</b><span class="hint">' +
      (total > 0 ? Math.round((r.amount / total) * 100) + "%" : "") +
      (r.hint ? " " + esc(r.hint) : "") +
      "</span></div>";
  });
  return h + "</div></div>";
}
function groupSum(list, keyOf) {
  const map = {};
  list.forEach((e) => {
    const k = keyOf(e);
    if (!k) return;
    map[k] = (map[k] || 0) + (toNum(e.amount) || 0);
  });
  return Object.keys(map)
    .map((k) => ({ label: k, amount: map[k] }))
    .sort((a, b) => b.amount - a.amount);
}
/* Plan versus reality, per basket: its estimate per day against what the basket's
   products were actually logged at, per logged day, in this range. Only entries
   linked to a product in the basket count — the caveat is shown, not hidden. */
function planVsActual(from) {
  const inRange = state.entries.filter((e) => !from || dateOr(e.date) >= from);
  const days = spanDays(inRange) || 1;
  return live(state.baskets).map((b) => {
    const est = estimateOf(basketShape(b));
    const pids = {};
    est.rows.forEach((r) => (pids[r.product.id] = 1));
    const linked = inRange.filter((e) => e.product && pids[e.product]);
    return {
      name: b.name || "Untitled basket",
      perDay: est.perDay,
      actual: entryTotal(linked) / days,
      linked: linked.length,
      missing: est.missing,
      rows: est.rows.length,
    };
  });
}

/* Dated purchase history across all logged entries for the month calendar (browsing months is
   independent of the chart date range). Clicking a row opens that purchase's editor. */
function purchaseHistoryDays() {
  const days = {};
  state.entries
    .slice()
    .sort((a, b) => dateOr(b.date).localeCompare(dateOr(a.date)) || String(b.id).localeCompare(String(a.id)))
    .forEach((e) => {
      const d = dateOr(e.date);
      if (!d) return;
      const bits = [entryName(e)];
      if (e.store) bits.push(e.store);
      (days[d] = days[d] || []).push({
        label: bits.join(" · "),
        right: money(toNum(e.amount) || 0),
        attrs: 'data-en="' + e.id + '"',
      });
    });
  return days;
}

function renderStats() {
  const sec = $("#sec-stats");
  const from = rangeFrom();
  const list = state.entries.filter((e) => !from || dateOr(e.date) >= from);
  const total = entryTotal(list);
  const days = spanDays(list);
  setTools(
    '<div class="filters"><select id="f-range" title="Range the figures cover">' +
      RANGES.map(
        (r) => '<option value="' + r[0] + '"' + (String(ui.range) === r[0] ? " selected" : "") + ">" + r[1] + "</option>",
      ).join("") +
      "</select></div>",
  );
  const byCat = groupSum(list, (e) => String(e.category || "").trim());
  const byStore = groupSum(list, (e) => String(e.store || "").trim());
  const byProduct = groupSum(list, (e) => {
    const p = productById(e.product);
    return p ? p.name : "";
  });
  const byMonth = groupSum(list, (e) => String(dateOr(e.date)).slice(0, 7)).sort((a, b) => a.label.localeCompare(b.label));
  let h = "";
  if (!list.length)
    h +=
      '<div class="card hint">Nothing logged in this range yet. Log a purchase on the Log tab and its store, category and products turn into the breakdowns below — and your baskets get measured against what they really cost.</div>';
  h +=
    '<div class="statgrid">' +
    stat(money(total), from ? "spent since " + from : "spent, all time") +
    stat(plural(list.length, "purchase"), days ? "over " + plural(days, "logged day") : "no days yet") +
    stat(days ? money(total / days) : "—", "per logged day") +
    stat(byCat.length ? byCat[0].label : "—", byCat.length ? "top category · " + money(byCat[0].amount) : "no categories yet") +
    "</div>";
  h += barRows("By month", byMonth, total);
  h += barRows("By category", byCat, total);
  h += barRows("By store", byStore, total);
  h += barRows("Top products", byProduct.slice(0, 8), total);
  const pva = planVsActual(from);
  h += '<div class="card"><div class="stat-t">Plan vs actual <span class="hint">each basket\'s estimate per day against what its products were really logged at</span></div>';
  if (!pva.length)
    h += '<div class="hint">No baskets yet — build one on the Baskets tab to compare its estimate with real spending.</div>';
  else {
    h +=
      '<div class="tbl-wrap"><table class="ptable"><thead><tr><th>Basket</th><th class="num">Planned / day</th><th class="num">Logged / day</th><th>Based on</th></tr></thead><tbody>';
    pva.forEach((r) => {
      const diff = r.actual - r.perDay;
      let note;
      if (!r.linked) note = '<span class="hint">no linked purchases in range</span>';
      else
        note =
          plural(r.linked, "linked purchase") +
          (Math.abs(diff) < 0.005 ? "" : diff > 0 ? ' <span class="pill tag-orange">' + money(diff) + " over plan</span>" : ' <span class="pill tag-green">' + money(-diff) + " under plan</span>");
      h +=
        "<tr><td>" +
        esc(r.name) +
        (r.missing ? ' <span class="pill tag-orange">' + plural(r.missing, "line") + " unpriced</span>" : "") +
        '</td><td class="num">' +
        (r.rows ? money(r.perDay) : "—") +
        '</td><td class="num">' +
        (r.linked ? money(r.actual) : "—") +
        "</td><td>" +
        note +
        "</td></tr>";
    });
    h +=
      "</tbody></table></div>" +
      '<div class="hint">Logged per day counts only purchases linked to a product in that basket, spread over the logged days in this range — a basket is measured by the products it contains, not by the whole shop.</div>';
  }
  h += "</div>";
  h +=
    '<div class="card"><div class="stat-t">Purchase history</div>' +
    historyCalendar("purchases", purchaseHistoryDays(), "purchase") +
    "</div>";
  sec.innerHTML = h;
}
function bindStats() {
  const sec = $("#sec-stats");
  sec.addEventListener("click", (e) => {
    const row = e.target.closest && e.target.closest(".hist-row[data-en]");
    if (row) openEntry(row.dataset.en);
  });
  sec.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const row = e.target.closest && e.target.closest(".hist-row[data-en]");
    if (!row) return;
    e.preventDefault();
    openEntry(row.dataset.en);
  });
}
