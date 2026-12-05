const EMPTY = { products: [], variations: [], versions: [], prices: [], baskets: [], entries: [] };
const isData = (d) => !!d && Array.isArray(d.products) && Array.isArray(d.prices);
const SEED = isData(window.MM_SEED) ? window.MM_SEED : clone(EMPTY);

/* ============ STATE + MIGRATIONS ============
   Every path that brings in outside data (first load, Restore a backup) goes through
   upgrade(). Add one migrateX() per data-model change, each guarded by its own
   version flag (`s._xV`) so it runs exactly once, and chain it here. */
let state;
function normalize(s) {
  s.products = Array.isArray(s.products) ? s.products : [];
  s.variations = Array.isArray(s.variations) ? s.variations : [];
  s.versions = Array.isArray(s.versions) ? s.versions : [];
  s.prices = Array.isArray(s.prices) ? s.prices : [];
  s.baskets = Array.isArray(s.baskets) ? s.baskets : [];
  s.entries = Array.isArray(s.entries) ? s.entries : [];
  s.settings = s.settings && typeof s.settings === "object" ? s.settings : {};
  const seenCat = {};
  s.settings.categories = (Array.isArray(s.settings.categories) ? s.settings.categories : [])
    .filter((t) => t && String(t.name || "").trim())
    .map((t) => ({ name: String(t.name).trim(), color: colourOf(t.color) }))
    .filter((t) => !seenCat[t.name.toLowerCase()] && (seenCat[t.name.toLowerCase()] = 1));
  // fill in the defaults the comparison needs, so half-typed or imported rows still rank
  s.products.forEach((p) => {
    p.unit = normUnit(p.unit) || "piece";
    p.amount = numOrEmpty(p.amount);
    p.best = p.best || "";
  });
  s.variations.forEach((v) => {
    const p = s.products.filter((x) => x.id === v.product)[0];
    v.unit = normUnit(v.unit) || (p ? p.unit : "piece");
    v.pack = numOrEmpty(v.pack);
  });
  s.prices.forEach((r) => {
    const v = s.variations.filter((x) => x.id === r.variation)[0];
    const p = s.products.filter((x) => x.id === r.product)[0];
    r.unit = normUnit(r.unit) || (v ? v.unit : p ? p.unit : "piece");
    r.pack = numOrEmpty(r.pack);
    r.price = numOrEmpty(r.price);
    r.market = String(r.market || "").trim();
    r.version = r.version || "";
    r.date = dateOr(r.date) || today();
  });
  s.baskets.forEach((b) => {
    b.items = Array.isArray(b.items) ? b.items : [];
    b.days = Math.max(1, parseInt(b.days, 10) || 7);
    b.store = String(b.store || "");
  });
  s.entries.forEach((e) => {
    e.date = dateOr(e.date) || today();
    e.store = String(e.store || "").trim();
    e.name = String(e.name || "").trim();
    e.category = String(e.category || "").trim();
    e.product = String(e.product || "");
    e.qty = numOrEmpty(e.qty);
    e.amount = numOrEmpty(e.amount);
    e.notes = String(e.notes || "");
  });
  sweepRefs(s);
  delete s._synced; // left behind by the old data/seed.js sync
  return s;
}
/* 2026-11-21: categories get a list of their own in state.settings, where the Settings page
   edits their colours. Older data starts with the categories it already uses, in the colour
   each was shown in, so nothing changes on screen; after that an emptied list stays empty. */
function migrateSettings(s) {
  if (s._settingsV) return s;
  s.settings = s.settings && typeof s.settings === "object" ? s.settings : {};
  if (!Array.isArray(s.settings.categories)) {
    const seen = {};
    (s.products || []).concat(s.entries || []).forEach((r) => {
      const c = String((r && r.category) || "").trim();
      if (c) seen[c] = 1;
    });
    s.settings.categories = Object.keys(seen)
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ name, color: hashColour(name) }));
  }
  s._settingsV = 1;
  return s;
}
function upgrade(s) {
  return normalize(migrateSettings(s && isData(s) ? s : clone(EMPTY)));
}
function loadState() {
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem(LS));
  } catch (e) {
    console.warn("Stored data unreadable, starting from seed:", e);
  }
  const local = isData(s) ? s : null;
  state = upgrade(clone(local || SEED));
}
function saveState() {
  localStorage.setItem(LS, JSON.stringify(state));
}


/* ---- ui state: one object per dialog, null when closed ---- */
// cols: gallery layout (loadCols) · shelf: tab → Archive open · page/pageCols/reveal: PAGINATION · cal: HISTORY CALENDAR
const ui = {
  tab: "products",
  q: "",
  cat: "",
  sort: "name",
  lq: "",
  store: "",
  range: "30",
  cols: "",
  shelf: {},
  page: {},
  pageCols: {},
  reveal: "",
  cal: {},
};
let prodUI = null; // { draft, vEdit, stamp }  — the product editor
let baskUI = null; // { draft, stamp }         — the basket editor
let entUI = null;  // { draft, stamp }         — the expense-entry editor
let helpUI = false; // keyboard-shortcut reference dialog
let infoUI = ""; // "about" | "help" — Settings info sheet
let viewUI = null; // { kind: "product" | "basket", id } — read-only view of a list row
let editFromView = null; // the view an editor was opened from; closing the editor returns there
function modalOpen() {
  return !!(prodUI || baskUI || entUI || helpUI || infoUI || viewUI);
}

/* ---- lookups + derived rows ---- */
function productById(id) {
  return state.products.filter((x) => x.id === id)[0];
}
function variationById(id) {
  return state.variations.filter((x) => x.id === id)[0];
}
function variationsOf(pid) {
  return state.variations.filter((v) => v.product === pid);
}
function versionsOf(pid) {
  return state.versions.filter((v) => v.product === pid);
}
function pricesOf(pid) {
  return state.prices.filter((r) => r.product === pid);
}
function basketById(id) {
  return state.baskets.filter((b) => b.id === id)[0];
}
function versionsSorted(list) {
  return list
    .slice()
    .sort(
      (a, b) =>
        dateOr(b.date).localeCompare(dateOr(a.date)) ||
        String(a.label || "").localeCompare(String(b.label || "")),
    );
}
/* Everything a product can be found by — its brands and the stores its prices were seen in,
   so "lidl" or "oatly" finds the product, not just its name. */
function productHay(p) {
  return [
    p.name,
    p.category,
    p.notes,
    variationsOf(p.id)
      .map((v) => (v.name || "") + " " + (v.brand || ""))
      .join(" "),
    pricesOf(p.id)
      .map((r) => r.market || "")
      .join(" "),
  ]
    .map((x) => String(x == null ? "" : x))
    .join(" ")
    .toLowerCase();
}
function markets() {
  const seen = {};
  state.prices.forEach((r) => {
    const m = String(r.market || "").trim();
    if (m) seen[m] = 1;
  });
  state.entries.forEach((e) => {
    const m = String(e.store || "").trim();
    if (m) seen[m] = 1;
  });
  return Object.keys(seen).sort((a, b) => a.localeCompare(b));
}
/* Category suggestions: the Settings list in its own order, then any other category a record
   carries (one removed from the list, or typed in before it was added). */
function categories() {
  const seen = {};
  state.products.forEach((p) => {
    const c = String(p.category || "").trim();
    if (c) seen[c] = 1;
  });
  state.entries.forEach((e) => {
    const c = String(e.category || "").trim();
    if (c) seen[c] = 1;
  });
  const listed = catNames();
  const rest = Object.keys(seen).filter((c) => !listed.includes(c));
  return listed.concat(rest.sort((a, b) => a.localeCompare(b)));
}
/* A category's pill colour: the one set on the Settings page, or — for a category not in that
   list — a Notion tag colour derived from its name, stable per name. */
const COLOURS = ["gray", "brown", "orange", "yellow", "green", "cyan", "blue", "purple", "pink", "red"];
const colourOf = (c) => (COLOURS.includes(c) ? c : "gray");
const catNames = () => state.settings.categories.map((t) => t.name);
function catColour(text) {
  const t = state.settings.categories.find((x) => x.name === String(text || "").trim());
  return t ? t.color : hashColour(text);
}
const PILL_COLOURS = ["gray", "blue", "green", "purple", "orange", "red", "yellow"];
function hashColour(text) {
  const s = String(text || "");
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
  return PILL_COLOURS[h % PILL_COLOURS.length];
}
const catPill = (text) =>
  text ? '<span class="pill tag-' + catColour(text) + '">' + esc(text) + "</span>" : "";
/* A pool is one product with its variations, versions and prices. The ranking functions are
   pure over a pool, so the same code serves the saved state and a dialog's unsaved draft. */
function poolOf(p) {
  return p ? { product: p, variations: variationsOf(p.id), versions: versionsOf(p.id), prices: pricesOf(p.id) } : null;
}
/* Drop references that no longer resolve: a basket line pinned to a removed variation falls
   back to the suggestion, and a line whose product is gone is dropped. An expense entry is
   history — deleting a product keeps the money spent, so its link is cleared and the name
   and category snapshotted on the entry carry it. */
function sweepRefs(s) {
  s = s || state;
  const ids = {};
  s.variations.forEach((v) => (ids[v.id] = 1));
  s.baskets.forEach((b) =>
    (b.items || []).forEach((it) => {
      if (it.variation && !ids[it.variation]) it.variation = "";
    }),
  );
  const pids = {};
  s.products.forEach((p) => (pids[p.id] = 1));
  s.entries.forEach((e) => {
    if (e.product && !pids[e.product]) e.product = "";
  });
}
