/* ============ CURRENCY ============
   Every amount is stored and typed in euro. The display currency (EUR · USD · VND) is a
   per-browser view preference like the theme, so it never reaches state or a backup:
   amounts are converted only when shown, at the latest EUR rate. Rates come from the
   internet and are cached in localStorage, so the conversion keeps working offline; with no
   rate on record at all the screen stays in euro rather than show a made-up number. */
const CUR_KEY = "wise-cart-currency";
const FX_KEY = "wise-cart-fx";
const FX_MAX_AGE_MS = 12 * 3600 * 1000; // the sources publish once a day
const CURRENCIES = {
  EUR: { sym: "€", name: "Euro" },
  USD: { sym: "$", name: "US dollar" },
  VND: { sym: "₫", name: "Vietnamese dong" },
};
/* Tried in order; each read() returns { USD, VND, date } or null. */
const FX_SOURCES = [
  {
    name: "open.er-api.com",
    url: "https://open.er-api.com/v6/latest/EUR",
    read: (d) =>
      d && d.result === "success" && d.rates
        ? { USD: d.rates.USD, VND: d.rates.VND, date: new Date(d.time_last_update_unix * 1000).toISOString().slice(0, 10) }
        : null,
  },
  {
    name: "fawazahmed0/currency-api",
    url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json",
    read: (d) => (d && d.eur ? { USD: d.eur.usd, VND: d.eur.vnd, date: d.date } : null),
  },
];
/* fx = { rates: { USD, VND }, date, source, fetched } — the last good fetch, or null */
function loadFx() {
  try {
    const f = JSON.parse(localStorage.getItem(FX_KEY));
    return f && f.rates && f.rates.USD > 0 && f.rates.VND > 0 ? f : null;
  } catch (e) {
    return null;
  }
}
function loadCur() {
  try {
    const c = localStorage.getItem(CUR_KEY);
    return CURRENCIES[c] ? c : "EUR";
  } catch (e) {
    return "EUR";
  }
}
let fx = loadFx();
let curPick = loadCur();
let fxNote = "";
/* The currency actually on screen: the pick, unless there is no rate for it yet. */
const shownCur = () => (curPick !== "EUR" && fx && fx.rates[curPick] > 0 ? curPick : "EUR");
const curSym = () => CURRENCIES[shownCur()].sym;
/* Money: always with the symbol; comparable numbers always with their unit (€1.29/l).
   Unit prices run small (€0.029/pc), so `fine` keeps a third decimal below 1; the dong
   has no minor unit and is always whole. */
function fmtMoney(n, fine) {
  const c = shownCur();
  const v = Number(n) * (c === "EUR" ? 1 : fx.rates[c]);
  const dp = c === "VND" ? 0 : fine && Math.abs(v) < 1 ? 3 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: c,
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  }).format(v);
}
const money = (n) => fmtMoney(n, false);
const money3 = (n) => fmtMoney(n, true);
/* The comparable number, symbol and unit in one piece: "€1.19/l", "€0.299/pc". */
function unitText(up, unit) {
  return money3(up) + "/" + unitLabel(baseUnit(unit));
}
/* ============ CURRENCY MENU + RATES ============ */
/* "1 € = $1.1206 · ₫28,994 · rates of 2026-10-10 (open.er-api.com)" */
function fxLine() {
  if (!fx) return "No exchange rates yet — every amount is shown in euro.";
  return (
    "1 € = $" +
    fx.rates.USD.toFixed(4) +
    " · ₫" +
    Math.round(fx.rates.VND).toLocaleString("en-US") +
    " · rates of " +
    fx.date +
    " (" +
    fx.source +
    ")"
  );
}
const fxStatus = () => fxLine() + (fxNote ? " · " + fxNote : "");
/* The button shows the symbol on screen; the menu ticks the pick, which may be waiting for
   its first rate (then the title says so). */
function showCurChoice() {
  menuItems("cur").forEach((it) => it.setAttribute("aria-checked", String(it.dataset.curChoice === curPick)));
  $("#cur-btn").textContent = curSym();
  $("#cur-btn").title =
    "Currency: " +
    CURRENCIES[shownCur()].name +
    (shownCur() !== curPick ? " (" + curPick + " waits for exchange rates)" : "") +
    " · " +
    fxLine();
  const el = document.getElementById("dt-fx-line");
  if (el) el.textContent = fxStatus();
}
function chooseCur(c) {
  curPick = c;
  try {
    if (c === "EUR") localStorage.removeItem(CUR_KEY);
    else localStorage.setItem(CUR_KEY, c);
  } catch (e) {
    console.warn("Currency not saved (storage unavailable):", e);
  }
  closeMenu("cur");
  render();
  if (c !== "EUR") refreshFx(false);
}
/* Fetch today's EUR rates unless the cached ones are fresh; on any failure keep the cache
   and say so. `force` is the Settings page's Refresh button. */
async function refreshFx(force) {
  if (!force && fx && Date.now() - Date.parse(fx.fetched) < FX_MAX_AGE_MS) return;
  const errors = [];
  for (const src of FX_SOURCES) {
    try {
      const r = await fetch(src.url, { cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const got = src.read(await r.json());
      if (!got || !(got.USD > 0) || !(got.VND > 0)) throw new Error("no USD/VND rate in the reply");
      fx = { rates: { USD: got.USD, VND: got.VND }, date: got.date, source: src.name, fetched: new Date().toISOString() };
      fxNote = "";
      try {
        localStorage.setItem(FX_KEY, JSON.stringify(fx));
      } catch (e) {
        fxNote = "rates not cached (storage unavailable)";
      }
      render();
      return;
    } catch (e) {
      errors.push(src.name + ": " + (e && e.message ? e.message : e));
    }
  }
  console.warn("Exchange rates not refreshed —", errors.join("; "));
  fxNote = fx ? "offline — using the cached rates" : "could not fetch rates (offline?)";
  showCurChoice();
}
function bindCur() {
  menuItems("cur").forEach((it) => it.addEventListener("click", () => chooseCur(it.dataset.curChoice)));
  window.addEventListener("online", () => refreshFx(false));
  refreshFx(false);
}
