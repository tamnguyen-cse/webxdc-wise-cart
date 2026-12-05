/* ============ LOG TAB — what was actually spent ============
   Baskets are the plan; this is the reality: one row per purchase as it happened,
   grouped by day with the day's total. An entry links to the library when it can
   (`product`), which is what plan-vs-actual in Stats is built on — but a spend
   without a link still counts everywhere money is summed. */
function entryById(id) {
  return state.entries.filter((x) => x.id === id)[0];
}
/* What an entry is called when read back: its own name, else the linked product, else a word. */
function entryName(e) {
  return String(e.name || "").trim() || (productById(e.product) || {}).name || "Purchase";
}
function entryHay(e) {
  return [e.name, e.store, e.category, e.notes, (productById(e.product) || {}).name]
    .map((x) => String(x == null ? "" : x))
    .join(" ")
    .toLowerCase();
}
const entryTotal = (list) => list.reduce((s, e) => s + (toNum(e.amount) || 0), 0);
const WDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/* "Tue 2026-09-22" for a day heading; the raw value when it cannot be parsed. */
function dayLabel(d) {
  if (!d) return "No date";
  const t = Date.parse(d + "T00:00:00");
  if (isNaN(t)) return d;
  return WDAYS[new Date(t).getDay()] + " " + d;
}
/* Inclusive number of calendar days the list spans, for per-day averages. */
function spanDays(list) {
  const dates = list.map((e) => dateOr(e.date)).filter(Boolean).sort();
  if (!dates.length) return 0;
  const a = Date.parse(dates[0] + "T00:00:00");
  const b = Date.parse(dates[dates.length - 1] + "T00:00:00");
  if (isNaN(a) || isNaN(b)) return 1;
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}
/* One logged purchase as a row: what, how much, where, and which product it belongs to. */
function entryRow(e) {
  const p = productById(e.product);
  const qty = toNum(e.qty);
  const bits = ["<b>" + money(toNum(e.amount) || 0) + "</b>"];
  if (qty > 1) bits.push(qty + " pc");
  if (e.store) bits.push(esc(e.store));
  if (e.category) bits.push(catPill(e.category));
  // the link is news only when the entry is named differently from its product
  if (p && entryName(e) !== p.name)
    bits.push('<span class="pill tag-green" title="Linked to the library">→ ' + esc(p.name) + "</span>");
  if (e.notes) bits.push(esc(e.notes));
  return (
    '<div class="card rowcard" tabindex="0" data-en="' +
    e.id +
    '"><div class="row-name">' +
    esc(entryName(e)) +
    "</div>" +
    '<div class="hint">' +
    bits.join(" · ") +
    "</div>" +
    '<button class="iconbtn row-del" data-en="' +
    e.id +
    '" title="Delete">✕</button></div>'
  );
}
function renderLogList() {
  const sec = $("#sec-log");
  const q = (ui.lq || "").trim().toLowerCase();
  let list = state.entries.slice().sort(
    (a, b) => dateOr(b.date).localeCompare(dateOr(a.date)) || String(b.id).localeCompare(String(a.id)),
  );
  if (ui.store) list = list.filter((e) => (e.store || "") === ui.store);
  if (q) list = list.filter((e) => entryHay(e).indexOf(q) >= 0);
  let h = "";
  if (!list.length)
    h +=
      '<div class="card hint">' +
      (state.entries.length
        ? "Nothing matches this filter."
        : "No purchases logged yet. Log what you actually bought — the date, the store, what it was and what you paid. Baskets are the plan; this is the record the Stats tab measures the plan against.") +
      "</div>";
  // group this page's entries by day, newest day first; each heading carries that day's shown total
  const { rows, pager } = paginate("log", list);
  const groups = [];
  let cur = null;
  rows.forEach((e) => {
    const d = dateOr(e.date);
    if (!cur || cur.date !== d) {
      cur = { date: d, rows: [] };
      groups.push(cur);
    }
    cur.rows.push(e);
  });
  groups.forEach((g) => {
    h +=
      '<div class="day-head">' +
      esc(dayLabel(g.date)) +
      '<span class="hint">' +
      money(entryTotal(g.rows)) +
      "</span></div>";
    h += g.rows.map(entryRow).join("");
  });
  if (list.length)
    h +=
      '<div class="day-head total"><b>Total shown</b><span class="hint">' +
      plural(list.length, "purchase") +
      " · " +
      money(entryTotal(list)) +
      "</span></div>";
  sec.innerHTML = h + pager;
}
function renderLog() {
  const storeList = markets().filter((m) => state.entries.some((e) => (e.store || "") === m));
  setTools(
    '<input id="lq" class="q" type="search" placeholder="Search…" title="Search purchases (/)" value="' +
      esc(ui.lq || "") +
      '">' +
      '<div class="filters">' +
      '<select id="f-store" title="Filter by store"><option value="">All stores</option>' +
      storeList
        .map((m) => '<option value="' + esc(m) + '"' + (ui.store === m ? " selected" : "") + ">" + esc(m) + "</option>")
        .join("") +
      "</select>" +
      "</div>" +
      '<button class="btn primary" id="en-new">+ Log purchase</button>',
  );
  renderLogList();
}
function bindLog() {
  const sec = $("#sec-log");
  sec.addEventListener("click", (e) => {
    const el = e.target;
    const del = el.closest(".row-del");
    if (del) return deleteEntry(del.dataset.en);
    const row = el.closest("[data-en]");
    if (row) openEntry(row.dataset.en);
  });
}
