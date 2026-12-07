/* Wise Cart — self-check for the app scripts.   Run it: node tests/app-selfcheck.js

   Why this file exists: the whole value of the app is its arithmetic — the unit price, the
   newest-version rule, the per-store estimate. This loads tests/selfcheck-fixture.js (the fixed
   example data; data/seed.js holds real prices and changes) and the real
   app scripts (in index.html load order) into a minimal DOM under Node's vm, drives the app's own functions, asserts on the
   results and then checks that every view it renders has balanced markup. It is the evidence
   behind "checked 2026-09-29, 208 assertions" in notes.md, and a way to re-prove the maths
   after any change. Nothing loads it at runtime — index.html never references it.

   The checks have to run *inside* the vm, in the same script as script.js (its top-level consts
   only exist for that one script), so they live in checks() below and are passed in as
   source. Add to it rather than loosening it.
*/

/* Environment for the self-check.
   No browser is available here, so this runs the real script.js inside a vm with a minimal DOM
   and localStorage, then asserts on the comparison maths, the estimate, the dialog HTML and
   the render output. Run: node /tmp/mm_test.js */
const fs = require("fs");
const vm = require("vm");
const DIR = require("path").join(__dirname, "..");

/* ---------- minimal DOM ---------- */
class ElementStub {}
function mkEl(tag) {
  const e = Object.assign(new ElementStub(), {
    tagName: String(tag || "div").toUpperCase(),
    _html: "",
    _text: "",
    _value: "",
    _ls: {},
    dataset: {},
    style: {},
    options: [],
    children: [],
    childNodes: [],
    firstElementChild: null,
    scrollTop: 0,
    clientHeight: 800,
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); },
      toggle(c, force) {
        if (force === undefined) {
          if (this._s.has(c)) this._s.delete(c);
          else this._s.add(c);
        } else if (force) this._s.add(c);
        else this._s.delete(c);
      },
    },
    addEventListener(type, fn) {
      (this._ls[type] = this._ls[type] || []).push(fn);
    },
    removeEventListener(type, fn) {
      if (!this._ls[type]) return;
      this._ls[type] = this._ls[type].filter((f) => f !== fn);
    },
    _emit(type, ev) {
      (this._ls[type] || []).slice().forEach((fn) => fn(ev));
    },
    setAttribute() {},
    removeAttribute() {},
    getAttribute() { return null; },
    hasAttribute() { return false; },
    appendChild(c) { this.children.push(c); return c; },
    prepend(...c) { this.children.unshift(...c); },
    insertBefore(c) { this.children.push(c); return c; },
    replaceChildren(...c) { this.children = c; this.childNodes = c; },
    replaceWith() {},
    before() {},
    cloneNode() { return mkEl(this.tagName); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    focus() {},
    blur() {},
    click() {},
    closest() { return null; },
    contains() { return false; },
    setSelectionRange() {},
    remove() {},
  });
  Object.defineProperty(e, "innerHTML", { get() { return this._html; }, set(v) { this._html = String(v); } });
  Object.defineProperty(e, "textContent", { get() { return this._text; }, set(v) { this._text = String(v); } });
  Object.defineProperty(e, "value", { get() { return this._value; }, set(v) { this._value = String(v); } });
  Object.defineProperty(e, "className", {
    get() { return [...this.classList._s].join(" "); },
    set(v) { this.classList._s = new Set(String(v || "").split(/\s+/).filter(Boolean)); },
  });
  if (e.tagName === "TEMPLATE") e.content = mkEl("fragment");
  return e;
}
const els = {};
const documentStub = {
  body: mkEl("body"),
  documentElement: mkEl("html"),
  activeElement: null,
  createElement: (t) => mkEl(t),
  getElementById: (id) => (els["#" + id] = els["#" + id] || mkEl("div")),
  querySelector: (sel) => (els[sel] = els[sel] || mkEl("div")),
  querySelectorAll: () => [],
  addEventListener() {},
};
const store = {};
const localStorageStub = {
  get length() { return Object.keys(store).length; },
  key: (i) => Object.keys(store)[i] ?? null,
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

const ctx = {
  document: documentStub,
  Element: ElementStub,
  MutationObserver: class { constructor(cb) { this.cb = cb; } observe() {} },
  ResizeObserver: class { constructor(cb) { this.cb = cb; } observe() {} },
  requestAnimationFrame: (cb) => setTimeout(cb, 0),
  localStorage: localStorageStub,
  location: { reload() { ctx.__reloaded = true; } },
  scrollTo() {},
  navigator: { platform: "MacIntel" },
  innerHeight: 852,
  __media: { "(max-width: 760px)": false, "(prefers-reduced-motion: reduce)": false },
  matchMedia: (q) => ({ matches: !!ctx.__media[q] }),
  console: console,
  setTimeout: setTimeout,
  clearTimeout: clearTimeout,
  /* the app must never use these — they show nothing in Delta Chat on iOS (ASK replaces them) */
  alert: () => { throw new Error("window.alert called — use tell()"); },
  confirm: () => { throw new Error("window.confirm called — use ask()"); },
  indexedDB: { open: () => ({}) },
  addEventListener() {},
  /* offline: every rate fetch fails, so the app must fall back to its cache or to euro */
  fetch: () => Promise.reject(new Error("offline (self-check)")),
};
ctx.window = ctx;
ctx.__els = els;
vm.createContext(ctx);


/* ---------- the checks ---------- */
async function checks() {
/* ---------- assertions ---------- */
__checks = 0;
__fails = 0;
/* The in-app ASK dialog, answered by the harness: a one-button notice is recorded as
   __lastAlert; a question as __lastConfirm, answered Yes ("delete" where Delete/Archive is
   offered, or __askPick when set) unless __confirmAnswer is false. The real dialog needs a
   DOM, so it is checked in a browser, not here. */
const settle = () => new Promise((r) => setTimeout(r, 0));
choose = (msg, buttons) => {
  if (buttons.length === 1) {
    __lastAlert = msg;
    return Promise.resolve("ok");
  }
  __lastConfirm = msg;
  if (window.__confirmAnswer === false) return Promise.resolve(null);
  const keys = buttons.map((b) => b[0]);
  if (window.__askPick && keys.includes(window.__askPick)) return Promise.resolve(window.__askPick);
  return Promise.resolve(keys.includes("delete") ? "delete" : "ok");
};
function eq(actual, expected, label) {
  __checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    __fails++;
    console.log("FAIL  " + label + "\n        expected " + JSON.stringify(expected) + "\n        actual   " + JSON.stringify(actual));
  } else console.log("ok    " + label);
}
function ok(cond, label) {
  eq(!!cond, true, label);
}
function near(a, b, label) {
  __checks++;
  if (a == null || Math.abs(a - b) > 0.005) {
    __fails++;
    console.log("FAIL  " + label + "\n        expected ~" + b + "\n        actual   " + a);
  } else console.log("ok    " + label);
}
function has(hay, needle, label) {
  __checks++;
  if (String(hay).indexOf(needle) < 0) {
    __fails++;
    console.log("FAIL  " + label + "\n        " + JSON.stringify(needle) + " not found");
  } else console.log("ok    " + label);
}
function lacks(hay, needle, label) {
  __checks++;
  if (String(hay).indexOf(needle) >= 0) {
    __fails++;
    console.log("FAIL  " + label + "\n        " + JSON.stringify(needle) + " should not be there");
  } else console.log("ok    " + label);
}

/* ---------- 1. load ---------- */
eq(state.products.length, 3, "seed loads three products");
eq(state.prices.length, 12, "seed loads twelve prices");
eq(state.baskets.length, 1, "seed loads one basket");
eq(markets(), ["K-Citymarket", "Lidl", "Prisma"], "stores are derived from the prices");
eq(categories(), ["Coffee & tea", "Dairy & eggs", "Dairy alternatives", "Household"], "categories are derived — from products and from logged purchases");

/* ---------- 2. unit prices ---------- */
near(unitPriceOf({ price: 1.19, pack: 1, unit: "l" }), 1.19, "€/l from a 1 l pack");
near(unitPriceOf({ price: 2.99, pack: 10, unit: "piece" }), 0.299, "€/piece from a 10-pack");
near(unitPriceOf({ price: 5.49, pack: 0.5, unit: "kg" }), 10.98, "€/kg from a 500 g pack");
eq(unitPriceOf({ price: 1.19, pack: "", unit: "l" }), null, "no pack size → no unit price");
eq(unitPriceOf({ price: "", pack: 1, unit: "l" }), null, "no price → no unit price");
eq(normUnit("KPL"), "piece", "unit aliases: KPL → piece");
eq(unitText(0.299, "piece"), "€0.299/pc", "a piece price is shown per pc");
eq(packText(10, "piece"), "10 pc", "a piece pack is shown as pc");
eq(perUnit("piece"), "€/pc", "…and compared as €/pc");
eq(normUnit("kilograms"), "kg", "unit aliases: kilograms → kg");
eq(toBase(500, "g"), 0.5, "500 g is 0.5 kg");
eq(toBase("1,5", "kg"), 1.5, "a comma decimal (Finnish style) is read as 1.5");
eq(toBase("", "kg"), null, "an empty amount has no base amount");

/* ---------- 3. the default pick: cheapest variation, newest version ---------- */
const oat = bestPickOf(poolOf(productById("p-oat")));
eq(oat.variation.id, "v-oat-pirkka", "oat milk picks the Pirkka carton");
near(oat.unitPrice, 1.19, "…at €1.19/l");
eq(oat.offer.row.market, "Lidl", "…bought at Lidl");
eq(oat.onNewest, true, "…on the newest version");
eq(oat.compared, 3, "…against 3 priced variations");
near(oat.dearest.unitPrice, 2.49, "…the dearest being Oatly at €2.49/l");
eq(offerFor(poolOf(productById("p-oat")), "v-oat-pirkka", "K-Citymarket").unitPrice, 1.35, "the same carton is €1.35/l at K-Citymarket");
eq(offerFor(poolOf(productById("p-oat")), "v-oat-pirkka", "Prisma"), null, "…and unpriced at Prisma");
ok(offerFor(poolOf(productById("p-oat")), "v-oat-pirkka").version === "ve-oat-2026", "the old 2025 carton price never wins");

const eggs = bestPickOf(poolOf(productById("p-eggs")));
eq(eggs.variation.id, "v-eggs-freeway", "eggs pick the Lidl 10-pack");
near(eggs.unitPrice, 0.299, "…at €0.299/egg");
eq(eggs.onNewest, true, "…with no versions defined at all");
eq(offerFor(poolOf(productById("p-eggs")), "v-eggs-kotimaista", "Prisma").unitPrice, 0.329, "the newer Prisma row supersedes the August one");

const coffee = bestPickOf(poolOf(productById("p-coffee")));
eq(coffee.variation.id, "v-cof-xtra", "coffee picks the Xtra bag");
near(coffee.unitPrice, 10.98, "…at €10.98/kg");

/* ---------- 4. a unit from another family never competes ---------- */
state.prices.push({ id: "tmp-ml", product: "p-coffee", variation: "v-cof-xtra", version: "ve-cof-2026", market: "Lidl", date: "2026-09-22", price: 1, pack: 500, unit: "ml" });
const coffee2 = bestPickOf(poolOf(productById("p-coffee")));
near(coffee2.unitPrice, 10.98, "a 500 ml price does not enter the €/kg comparison");
eq(coffee2.offer.row.id, "r10", "…the pick is unchanged");
state.prices = state.prices.filter((r) => r.id !== "tmp-ml");

/* ---------- 5. the newest version is a fallback, not a wall ---------- */
state.versions.push({ id: "ve-eggs-2026", product: "p-eggs", label: "2026 pack", date: "2026-05-01", notes: "" });
const eggs2 = bestPickOf(poolOf(productById("p-eggs")));
ok(eggs2 && eggs2.unitPrice, "a version with no prices does not kill the suggestion");
eq(eggs2.onNewest, false, "…and the pick says it is not on the newest version");
state.versions = state.versions.filter((v) => v.id !== "ve-eggs-2026");

/* ---------- 6. pinning a variation overrides the cheapest ---------- */
productById("p-coffee").best = "v-cof-juhla";
const pinned = bestPickOf(poolOf(productById("p-coffee")));
eq(pinned.pinned, true, "a pinned variation is used");
eq(pinned.variation.id, "v-cof-juhla", "…the pinned one");
near(pinned.unitPrice, 14.98, "…at its own price");
eq(pinned.isCheapest, false, "…and it is not the cheapest");
near(pinned.cheapest.unitPrice, 10.98, "…the cheapest is still reported");
productById("p-coffee").best = "";

/* ---------- 7. the basket estimate ---------- */
const bEst = estimateOf(basketShape(basketById("b-weekly")));
eq(bEst.rows.length, 3, "the basket prices three lines");
near(bEst.total, 16.583, "worth of the amounts at unit prices");
near(bEst.packsCost, 21.72, "cost once rounded up to whole packs");
near(bEst.perDay, 2.369, "per day");
eq(bEst.days, 7, "the period is the basket's");
eq(bEst.stores.map((s) => s.market), ["Lidl", "Prisma", "K-Citymarket"], "stores ranked cheapest first");
near(bEst.stores[0].total, 16.583, "Lidl lands at the mix price");
eq(bEst.stores[0].here, 2, "Lidl carries 2 of the 3 lines");
eq(bEst.stores[0].away, 1, "…and the coffee comes from elsewhere");
near(bEst.stores[1].total, 17.343, "Prisma at €17.34");
near(bEst.stores[2].total, 18.573, "K-Citymarket at €18.57");
near(bEst.mixTotal, 16.583, "the best mix equals the cheapest store here");
eq(bEst.missing, 0, "nothing is missing a price");
eq(bEst.rows[1].packs, 2, "12 eggs → 2 packs of 10");

/* a line pinned to a variation overrides the suggestion inside the basket too */
const pinEst = estimateOf(
  basketShape({ id: "b-pin", name: "Pinned", days: 7, store: "", notes: "", items: [{ product: "p-coffee", amount: 1, variation: "v-cof-juhla" }] }),
);
near(pinEst.total, 14.98, "a pinned line is priced as pinned (1 kg of Juhla Mokka)");

/* a store pin prices everything there, and flags what that store does not carry */
const sEst = estimateOf(
  basketShape({
    id: "b-store",
    name: "Lidl only",
    days: 7,
    store: "Lidl",
    notes: "",
    items: [{ product: "p-oat", amount: 2, variation: "" }, { product: "p-coffee", amount: 0.5, variation: "" }],
  }),
);
near(sEst.total, 2 * 1.19 + 0.5 * 10.98, "the chosen store prices what it has, elsewhere the rest");
eq(sEst.rows[1].elsewhere, true, "the coffee line is flagged as coming from elsewhere");

/* ---------- 8. drafts: what gets stored, and what does not ---------- */
const draftShape = productShape({
  id: "d1", name: "  Test  ", category: "", unit: "kg", amount: "1,5", notes: "", link: "", best: "v1",
  variations: [{ id: "v1", name: "  Real pack  ", pack: "1", unit: "kg" }, { id: "v2", name: "   ", pack: "", unit: "" }],
  versions: [{ id: "x1", label: "v1", date: "2026-01-01", notes: "" }, { id: "x2", label: "", date: "", notes: "" }],
  prices: [
    { id: "r1", variation: "v1", version: "x1", market: " Lidl ", date: "2026-09-22", price: "2,50", pack: "1", unit: "kg" },
    { id: "r2", variation: "v1", version: "x1", market: "", date: "", price: "9", pack: "1", unit: "kg" },
    { id: "r3", variation: "v2", version: "", market: "Lidl", date: "", price: "1", pack: "1", unit: "kg" },
  ],
});
eq(draftShape.variations.length, 1, "a nameless variation is dropped");
eq(draftShape.versions.length, 1, "an empty version is dropped");
eq(draftShape.prices.length, 1, "a price with no store, or on a dropped variation, is dropped");
eq(draftShape.rec.name, "Test", "names are trimmed");
eq(draftShape.rec.amount, 1.5, "a comma decimal is stored as 1.5");
eq(draftShape.prices[0].price, 2.5, "…and so is a price");
eq(draftShape.prices[0].market, "Lidl", "store names are trimmed");
eq(draftShape.rec.best, "v1", "the pin survives when its variation does");
eq(productShape({ id: "d2", name: "", category: "", unit: "kg", amount: "", notes: "", link: "", best: "", variations: [], versions: [], prices: [] }).empty, true, "an untouched dialog is empty");
eq(productShape({ id: "d3", name: "x", category: "", unit: "kg", amount: "", notes: "", link: "", best: "gone", variations: [], versions: [], prices: [] }).rec.best, "", "a pin to a variation that is gone is cleared");

/* ---------- 9. Save: writes once, closes, and stores nothing without a name ---------- */
const oatUpdated = productById("p-oat").updated;
openProduct("p-oat");
eq(editorDirty(), false, "an untouched editor is not dirty");
productSave();
eq(prodUI, null, "Save on an unchanged draft closes the dialog");
eq(productById("p-oat").updated, oatUpdated, "…and does not bump its updated date");

openProduct("p-oat");
prodUI.draft.notes = "edited by the harness";
eq(editorDirty(), true, "a changed draft is dirty");
productSave();
eq(prodUI, null, "Save closes the editor");
eq(productById("p-oat").notes, "edited by the harness", "an edit is written through");
ok(productById("p-oat").updated !== oatUpdated, "…and stamps a new date");

openProduct(null);
const newId = prodUI.draft.id;
productSave();
has(String(__lastAlert), "Give it a name first", "Save without a name asks for one");
eq(productById(newId), undefined, "…and stores nothing");
eq(prodUI && prodUI.draft.id, newId, "…leaving the editor open");
prodUI.draft.name = "Rice";
prodUI.draft.amount = "1";
prodUI.draft.variations.push({ id: "vr-new", product: newId, name: "Basmati 1 kg", brand: "", pack: "1", unit: "kg", notes: "" });
prodUI.draft.prices.push({ id: "pr-new", product: newId, variation: "vr-new", version: "", market: "Prisma", date: "2026-09-22", price: "2.49", pack: "1", unit: "kg", notes: "" });
productSave();
const rice = productById(newId);
ok(rice, "a named product is created by Save");
eq(prodUI, null, "…which then closes");
eq(variationsOf(newId).length, 1, "with its variation");
eq(pricesOf(newId).length, 1, "and its price");
near(bestPickOf(poolOf(rice)).unitPrice, 2.49, "the new product gets a pick straight away");
eq(bestPickOf(poolOf(rice)).offer.row.market, "Prisma", "…from the store on its price row");

/* ---------- 10. the two tabs render ---------- */
renderProducts();
has(__els["#sec-products"].innerHTML, "Oat milk", "Products tab lists the product");
has(__els["#sec-products"].innerHTML, "€1.19/l", "Products tab shows the best unit price");
has(__els["#sec-products"].innerHTML, "@Lidl", "Products tab names the store");
has(__els["#sec-products"].innerHTML, "3 variations", "Products tab counts the variations");
renderBaskets();
has(__els["#sec-baskets"].innerHTML, "Weekly basics", "Baskets tab lists the basket");
has(__els["#sec-baskets"].innerHTML, "€16.58", "Baskets tab shows the period cost");
has(__els["#sec-baskets"].innerHTML, "in whole packs", "Baskets tab shows the packs cost");

/* ---------- 11. the two dialogs render ---------- */
openProduct("p-oat");
const pdHtml = productModalHtml();
has(pdHtml, "Pirkka oat drink 1 l", "product dialog: variation row");
has(pdHtml, "Suggested buy", "product dialog: the suggestion banner");
has(pdHtml, "€1.19/l", "product dialog: the variation's unit price");
has(pdHtml, "2026 recipe", "product dialog: version rows");
has(pdHtml, '<span class="pill tag-blue">newest</span>', "product dialog: the newest version is marked");
has(pdHtml, "2025-01-15", "product dialog: the old version's date is shown");
has(pdHtml, "Old carton", "product dialog: the old price row is listed");
lacks(pdHtml, "add a variation first", "product dialog: price rows have variations to choose from");
prodUI.draft.best = "v-oat-oatly";
const pdPinned = productModalHtml();
has(pdPinned, "Pinned by you", "product dialog: a pinned pick explains what it costs");
has(pdPinned, "↺ auto", "product dialog: the pin can be cleared");
prodUI.draft.best = "";

openBasket("b-weekly");
const bkHtml = basketModalHtml();
has(bkHtml, "Weekly basics", "basket dialog: the name field");
has(bkHtml, "Each line at its cheapest store", "basket dialog: the mix row in the store table");
has(bkHtml, "Lidl", "basket dialog: the stores");
has(bkHtml, "€16.58", "basket dialog: the period total");
has(bkHtml, "€21.72", "basket dialog: the whole-packs total");
has(bkHtml, 'id="bk-est"', "basket dialog: the repaintable estimate block exists");

/* ---------- 12. the import / load path ---------- */
eq(upgrade({ items: [{ id: "legacy" }] }).products.length, 0, "a foreign backup imports as an empty state, not a crash");
const norm1 = normalize({ products: [{ id: "a", name: "n", unit: "kg" }], variations: [{ id: "v", product: "a", pack: 1 }], prices: [{ id: "r", product: "a", variation: "v", market: " Lidl ", price: 3, pack: 1 }] });
eq(norm1.variations[0].unit, "kg", "a variation without a unit adopts the product's");
eq(norm1.prices[0].unit, "kg", "a price without a unit adopts it too");
eq(norm1.prices[0].market, "Lidl", "store names are trimmed on load");
const norm2 = normalize({ products: [{ id: "a", name: "n" }], variations: [], prices: [], baskets: [{ id: "b", days: "x", items: [{ product: "a", variation: "gone" }] }] });
eq(norm2.baskets[0].items[0].variation, "", "a stale pinned variation is dropped on load");
eq(norm2.baskets[0].days, 7, "a broken period falls back to 7 days");

/* ---------- 13. deleting a product takes what hangs off it ---------- */
const before = {
  products: state.products.length,
  lines: basketById("b-weekly").items.length,
};
await deleteProduct("p-eggs");
eq(state.products.length, before.products - 1, "the product is gone");
eq(pricesOf("p-eggs").length, 0, "its prices are gone");
eq(basketById("b-weekly").items.length, before.lines - 1, "its basket line is gone");
ok(String(__lastConfirm).indexOf("4 prices") >= 0, "the confirm named what went with it: " + __lastConfirm);
eq(state.versions.length > 0, true, "another product's versions stay");

/* ---------- 14. JSON backup round-trip and _synced stripping (2026-11-22.7) ---------- */
const snapJson = JSON.stringify(Object.assign({ _synced: "2026-10-01T00:00:00Z" }, state));
const parsedSnap = JSON.parse(snapJson);
const reimported = upgrade(parsedSnap);
eq(reimported.products.length, state.products.length, "the JSON backup has every product");
eq(reimported.baskets.length, state.baskets.length, "…and every basket");
eq(reimported.prices.length, state.prices.length, "…and every price");
eq(reimported._synced, undefined, "normalize strips legacy _synced from old backups");
const beforeRestore = state.products.length;
await importBackup("{bad json");
eq(state.products.length, beforeRestore, "malformed JSON backup is rejected");
await importBackup(JSON.stringify({ baskets: [] }));
eq(state.products.length, beforeRestore, "backup without products array is rejected");
window.__confirmAnswer = false;
await importBackup(JSON.stringify({ products: [], variations: [], versions: [], prices: [], baskets: [], entries: [] }));
window.__confirmAnswer = undefined;
eq(state.products.length, beforeRestore, "cancelling Restore keeps current state");


/* ---------- 15. the read-only view (template 2026-10-01) ---------- */
openView("product", "p-oat");
eq(viewUI.kind, "product", "a product row opens the view");
eq(viewUI.id, "p-oat", "…for the row that was clicked");
eq(prodUI, null, "…and not the editor");
eq(modalOpen(), true, "the view is a modal dialog");
const pv = viewModalHtml();
has(pv, 'class="modal-bar"', "the view has the page-peek bar");
has(pv, 'class="modal-crumb"', "…with a breadcrumb on the left");
has(pv, 'class="modal-title"', "…and the record name as the page title");
has(pv, "Products", "…the crumb names the page");
has(pv, 'id="view-edit"', "the view offers Edit");
has(pv, 'id="view-del"', "…and Delete");
has(pv, 'class="btn ghost danger"', "…as ghost buttons in the bar");
has(pv, 'title="Close (Esc)"', "…next to the ✕");
has(pv, "Suggested buy", "the product view leads with the suggestion");
has(pv, "Pirkka oat drink 1 l", "…then the variations");
has(pv, "2026 recipe", "…the versions");
has(pv, "Old carton", "…and every receipt");
has(pv, "€1.19/l", "…each as a unit price");
eq(modalKey(), "view:product:p-oat", "the view has its own dialog key");

/* E edits from a view; Enter does too, unless a button in the view has focus */
eq(isViewEditKey({ key: "E" }), true, "E edits from a view");
eq(isViewEditKey({ key: "e" }), true, "…lowercase too");
eq(isViewEditKey({ key: "Enter", target: { closest: () => null } }), true, "Enter edits from a view");
eq(isViewEditKey({ key: "Enter", target: { closest: () => ({}) } }), false, "…unless a button has focus");

/* Edit hands over to the editor, and closing the editor comes back to the view */
const fakeClick = (sel) => ({ target: { closest: (s) => (s === sel ? {} : null) } });
const wasView = viewUI;
viewClick(fakeClick("#view-edit"));
eq(viewUI, null, "Edit closes the view");
eq(prodUI && prodUI.draft.id, "p-oat", "…and opens the editor on the same record");
eq(JSON.stringify(editFromView), JSON.stringify(wasView), "…remembering where it came from");
closeModal();
eq(prodUI, null, "closing the editor leaves it");
eq(viewUI && viewUI.id, "p-oat", "…and goes back to the view, as promised in the bar");
closeModal();
eq(viewUI, null, "closing the view goes back to the list");
eq(modalOpen(), false, "…with nothing open");

/* the basket view shows the same estimate the tab and the editor show */
openView("basket", "b-weekly");
const bv = viewModalHtml();
has(bv, "Weekly basics", "the basket view has its name");
has(bv, "Baskets", "…its crumb");
has(bv, "Amounts are for", "…its period");
has(bv, "Estimate", "…an Estimate section");
has(bv, money(estimateOf(basketShape(basketById("b-weekly"))).total), "…the period cost it computes");
has(bv, "at Lidl", "…and where each line is bought");
eq(modalKey(), "view:basket:b-weekly", "…and its own dialog key");

/* deleting from a view uses the same confirm as the editor, then returns to the list */
state.products.push({ id: "throw-1", name: "Throwaway", category: "", unit: "kg", amount: "", notes: "", link: "", best: "", updated: today() });
openView("product", "throw-1");
viewClick(fakeClick("#view-del"));
await settle(); // the click handler does not return the ask's promise
eq(productById("throw-1"), undefined, "Delete in the view removes the record");
eq(viewUI, null, "…and closes the dialog");
has(String(__lastConfirm), "Throwaway", "…after naming what would go: " + String(__lastConfirm).split("\n")[0]);

/* a view of a record that is already gone closes itself instead of rendering an empty page */
openView("product", "gone");
eq(viewUI, null, "opening a view on a missing record closes it again");
eq(viewModalHtml(), "", "…and it renders nothing");
eq(modalOpen(), false, "…so the page behind stays usable");

/* ---------- 16. title-as-name, explicit Save, cancel (template 2026-10-06 pass) ---------- */
eq(SAVE_IDS, ["pd-save", "bk-save", "en-save"], "⌘Enter presses Save in every editor");
eq(DELETE_IDS, ["pd-del", "bk-del", "en-del", "view-del"], "⌘⌫ still finds Delete");

/* the name lives in the page title, not in a field */
openProduct("p-oat");
const pdNamed = productModalHtml();
has(pdNamed, '<h1 class="modal-title" id="pd-name"', "the product title is the editable name field");
has(pdNamed, 'contenteditable="plaintext-only"', "…plain-text only");
lacks(pdNamed, '<input id="pd-name"', "…with no name input left in the form");
has(pdNamed, 'id="pd-save"', "the bar offers Save");
lacks(pdNamed, "Changes save automatically", "…and no longer claims to autosave");
lacks(pdNamed, 'id="pd-done"', "…nor a Done button");
/* an input event on the title renames the draft through the same handler */
productInput({ target: { id: "pd-name", dataset: {}, className: "", textContent: "Renamed  by title" } });
eq(prodUI.draft.name, "Renamed by title", "typing in the title renames the draft, spaces collapsed");
prodUI.draft.name = "Oat milk";
closeModal(); // no Save: the record never sees the rename
eq(productById("p-oat").name, "Oat milk", "closing without Save leaves the record alone");

openBasket("b-weekly");
const bkNamed = basketModalHtml();
has(bkNamed, '<h1 class="modal-title" id="bk-name"', "the basket title is the editable name field");
has(bkNamed, 'id="bk-save"', "the basket bar offers Save");
lacks(bkNamed, "Changes save automatically", "…and no autosave claim");
lacks(bkNamed, '<input id="bk-name"', "…with no name input left in the form");

/* Esc / ✕ / the backdrop cancel: ask only when something would be lost */
openProduct("p-oat");
eq(editorDirty(), false, "an untouched editor has nothing to discard");
await cancelModal();
eq(prodUI, null, "cancel on an untouched editor closes without prompting");
openProduct("p-oat");
prodUI.draft.notes = "unsaved";
eq(editorDirty(), true, "a changed draft is dirty");
window.__confirmAnswer = false;
await cancelModal();
eq(prodUI && prodUI.draft.id, "p-oat", "answering No to the discard keeps the editor open");
eq(productById("p-oat").notes, "edited by the harness", "…and the record unchanged");
window.__confirmAnswer = true;
await cancelModal();
eq(prodUI, null, "answering Yes closes it");
eq(productById("p-oat").notes, "edited by the harness", "…dropping the unsaved edit");

/* Escape routes through cancelModal too */
openProduct("p-oat");
prodUI.draft.notes = "unsaved again";
window.__confirmAnswer = false;
await onDialogKey({ key: "Escape", metaKey: false, ctrlKey: false });
eq(prodUI && prodUI.draft.id, "p-oat", "Escape on a dirty editor asks first");
window.__confirmAnswer = true;
await onDialogKey({ key: "Escape", metaKey: false, ctrlKey: false });
eq(prodUI, null, "…and closes on Yes");

/* a half-typed link goes with the rest of the Save */
openProduct("p-oat");
prodUI.vEdit = true;
$("#pd-link").value = "example.com";
productSave();
eq(prodUI, null, "Save with the link editor open still closes");
eq(productById("p-oat").link, "https://example.com", "…committing the open link editor first");

/* the basket editor saves the same way */
openBasket("b-weekly");
baskUI.draft.notes = "edited by the harness";
basketSave();
eq(baskUI, null, "basket Save closes the editor");
eq(basketById("b-weekly").notes, "edited by the harness", "…writing the draft through");
openBasket(null);
const nbId = baskUI.draft.id;
basketSave();
has(String(__lastAlert), "Give it a name first", "Save on an unnamed basket asks for one");
eq(basketById(nbId), undefined, "…and stores nothing");
closeModal();

/* the tab toolbars live in the tab bar, not above the list */
renderProducts();
has(__els["#tab-tools"].innerHTML, 'id="pd-new"', "the Products toolbar sits in #tab-tools");
has(__els["#tab-tools"].innerHTML, 'id="q"', "…holding the search box");
lacks(__els["#sec-products"].innerHTML, 'id="q"', "…which is no longer inside the section");
renderBaskets();
has(__els["#tab-tools"].innerHTML, 'id="bk-new"', "the Baskets toolbar sits in #tab-tools too");
const tabBefore = ui.tab;
ui.tab = "settings";
render();
eq(__els["#tab-tools"].innerHTML, "", "the Settings page shows no toolbar");
ui.tab = tabBefore;
render();

/* ---------- 17. Log, Stats and the entry editor (the ledger) ---------- */
eq(TAB_KEYS, ["products", "baskets", "log", "stats"], "four number keys switch tabs; Settings is not a tab");
const en0 = state.entries.length;

/* the ledger: day groups, day totals, the toolbar */
ui.tab = "log";
ui.lq = "";
ui.store = "";
render();
has(__els["#tab-tools"].innerHTML, 'id="en-new"', "the Log toolbar offers + Log purchase");
has(__els["#tab-tools"].innerHTML, 'id="f-store"', "…and a store filter");
has(__els["#sec-log"].innerHTML, "day-head", "entries are grouped under day headings");
has(__els["#sec-log"].innerHTML, "Total shown", "…and the list ends with what is shown");
has(__els["#sec-log"].innerHTML, "Dishwasher tablets", "a spend with no product link is listed by its own name");
has(__els["#sec-log"].innerHTML, "€5.37", "a day heading carries that day's total");
has(__els["#sec-log"].innerHTML, ">Oat milk</div>", "an unnamed linked purchase is titled by its product");
lacks(__els["#sec-log"].innerHTML, "→ Oat milk", "…without repeating the product as a link pill");

/* search and the store filter narrow it */
ui.lq = "dishwasher";
render();
lacks(__els["#sec-log"].innerHTML, "Oat milk", "the search narrows the ledger");
ui.lq = "";
ui.store = "Prisma";
render();
lacks(__els["#sec-log"].innerHTML, "Dishwasher tablets", "the store filter narrows the ledger");
ui.store = "";
render();

/* the editor: nothing exists until Save */
openEntry(null);
eq(modalKey(), "entry:" + entUI.draft.id, "the entry dialog keys on its draft id");
const enHtml = entryModalHtml();
has(enHtml, 'id="en-save"', "the entry editor offers Save");
has(enHtml, '<h1 class="modal-title" id="en-name"', "its title is the name field");
lacks(enHtml, 'id="en-del"', "…and a new entry has nothing to delete yet");
eq(editorDirty(), false, "an untouched entry editor is clean");
entrySave();
has(String(__lastAlert), "How much did it cost", "Save without an amount asks what it cost");
eq(state.entries.length, en0, "…and stores nothing");
entUI.draft.amount = "4.50";
entUI.draft.store = "Lidl";
entUI.draft.name = "Bread";
eq(editorDirty(), true, "filling it in makes it dirty");
const enNewId = entUI.draft.id;
entrySave();
eq(entUI, null, "Save closes the editor");
eq(state.entries.filter((e) => e.id === enNewId).length, 1, "…and the purchase is in the ledger");

/* a cancelled entry never happens */
openEntry(null);
entUI.draft.amount = "9";
eq(editorDirty(), true, "a changed entry draft is dirty");
closeModal();
eq(entUI, null, "closing drops the draft");
eq(state.entries.length, en0 + 1, "…and the un-saved entry was never created");

/* deleting asks, then goes */
window.__confirmAnswer = false;
await deleteEntry(enNewId);
eq(state.entries.filter((e) => e.id === enNewId).length, 1, "answering No keeps the purchase");
window.__confirmAnswer = true;
await deleteEntry(enNewId);
eq(state.entries.length, en0, "answering Yes removes it");

/* picking a product fills name and category from the library */
openEntry(null);
entryChange({ target: { id: "en-product", value: "p-oat" } });
eq(entUI.draft.name, "Oat milk", "picking a product fills the name");
eq(entUI.draft.category, "Dairy alternatives", "…and the category");
closeModal();

/* Stats: range, breakdowns, plan vs actual */
ui.tab = "stats";
ui.range = "all";
render();
has(__els["#tab-tools"].innerHTML, 'id="f-range"', "the Stats toolbar picks the range");
const stHtml = __els["#sec-stats"].innerHTML;
has(stHtml, "By month", "spend is broken down by month");
has(stHtml, "By category", "…by category");
has(stHtml, "By store", "…and by store");
has(stHtml, "Plan vs actual", "each basket is measured against real spending");
has(stHtml, "Weekly basics", "…naming the basket");
has(stHtml, "linked purchase", "…with the evidence it is based on");
has(stHtml, "€24.24", "the all-time total sums the ledger");
ui.range = "30";
render();
has(__els["#sec-stats"].innerHTML, "spent since", "a dated range says what it covers");

/* Tag balance for every view this app renders. */
function balance(html, label) {
  ["table", "thead", "tbody", "tr", "td", "th", "div", "select", "span", "button", "label"].forEach((tag) => {
    const open = (String(html).match(new RegExp("<" + tag + "(\\s|>)", "g")) || []).length;
    const close = (String(html).match(new RegExp("</" + tag + ">", "g")) || []).length;
    __checks++;
    if (open !== close) {
      __fails++;
      console.log("FAIL  " + label + ": <" + tag + "> " + open + " open / " + close + " close");
    } else console.log("ok    " + label + ": <" + tag + "> balanced (" + open + ")");
  });
}
openProduct("p-oat");
balance(productModalHtml(), "product dialog");
openProduct(null);
balance(productModalHtml(), "product dialog (new)");
prodUI.draft.variations.push({ id: "vz", product: prodUI.draft.id, name: "", brand: "", pack: "", unit: "kg", notes: "" });
balance(productModalHtml(), "product dialog (empty draft)");
openBasket("b-weekly");
balance(basketModalHtml(), "basket dialog");
openBasket(null);
balance(basketModalHtml(), "basket dialog (new)");
renderProducts();
balance(__els["#sec-products"].innerHTML, "products tab");
renderBaskets();
balance(__els["#sec-baskets"].innerHTML, "baskets tab");
renderSettings();
balance(__els["#sec-settings"].innerHTML, "settings page");
openHelp();
balance(helpModalHtml(), "shortcut dialog");
openView("product", "p-oat");
balance(viewModalHtml(), "product view");
closeModal();
openView("basket", "b-weekly");
balance(viewModalHtml(), "basket view");
closeModal();
renderLog();
balance(__els["#sec-log"].innerHTML, "log tab");
renderStats();
balance(__els["#sec-stats"].innerHTML, "stats tab");
openEntry(null);
balance(entryModalHtml(), "entry dialog (new)");
closeModal();
openEntry(state.entries[0].id);
balance(entryModalHtml(), "entry dialog (edit)");
closeModal();

/* ---------- currency: stored in euro, shown in EUR / USD / VND ---------- */
eq(shownCur(), "EUR", "with nothing picked the screen is in euro");
curPick = "USD";
fx = null;
eq(shownCur(), "EUR", "USD picked but no rate on record: stays in euro, no invented number");
eq(money(1.19), "€1.19", "…so amounts still read in euro");
localStorage.setItem(FX_KEY, "{not json");
eq(loadFx(), null, "a corrupt rate cache is ignored, not trusted");
localStorage.setItem(FX_KEY, JSON.stringify({ rates: { USD: 1.1 }, date: "2026-10-10" }));
eq(loadFx(), null, "a cache missing the VND rate is ignored");
fx = { rates: { USD: 1.1, VND: 29000 }, date: "2026-10-10", source: "test", fetched: new Date().toISOString() };
localStorage.setItem(FX_KEY, JSON.stringify(fx));
eq(loadFx().rates.VND, 29000, "a good cache loads — the offline path");
eq(shownCur(), "USD", "with a USD rate the pick takes effect");
eq(money(10), "$11.00", "€10 shows as $11.00 at 1.1");
eq(money3(0.299), "$0.329", "a small unit price keeps its third decimal in USD");
eq(perUnit("piece"), "$/pc", "comparisons are labelled in the shown currency");
renderProducts();
has(__els["#sec-products"].innerHTML, "$1.31/l", "Products tab converts the best unit price (€1.19/l)");
lacks(__els["#sec-products"].innerHTML, "€1.19/l", "…and no euro figure is left behind");
curPick = "VND";
eq(money(1.19), "₫34,510", "the dong is whole, with thousands grouped");
eq(unitText(0.299, "piece"), "₫8,671/pc", "…unit prices too: no third decimal for VND");
renderSettings();
has(__els["#sec-settings"].innerHTML, "Refresh rates", "Settings offers a manual rate refresh");
has(__els["#sec-settings"].innerHTML, "rates of 2026-10-10", "…and says which day's rates are in use");
ok(!("wise-cart-currency" in state) && JSON.stringify(state).indexOf("29000") < 0, "the currency never enters the data");
eq(
  FX_SOURCES[0].read({ result: "success", time_last_update_unix: 1791590400, rates: { USD: 1.12, VND: 28993 } }),
  { USD: 1.12, VND: 28993, date: "2026-10-10" },
  "open.er-api.com reply is read",
);
eq(
  FX_SOURCES[1].read({ date: "2026-10-09", eur: { usd: 1.1238, vnd: 29034.5 } }),
  { USD: 1.1238, VND: 29034.5, date: "2026-10-09" },
  "fallback currency-api reply is read",
);
eq(FX_SOURCES[0].read({ result: "error" }), null, "an error reply from the primary source yields no rates");
curPick = "EUR";
fx = null;

/* ---------- archive: retire a product or basket without losing it ---------- */
ui.tab = "products";
ui.shelf = {};
setArchived(productById("p-coffee"), true);
eq(productById("p-coffee").archived, today(), "Archive stamps the date");
renderProducts();
lacks(__els["#sec-products"].innerHTML, "Ground coffee", "an archived product leaves the Products list");
has(__els["#tab-tools"].innerHTML, "Archive (1)", "…and the shelf select counts it");
has(__els["#tab-tools"].innerHTML, 'id="pd-new"', "the Active shelf offers + New");
chooseShelf("1");
has(__els["#sec-products"].innerHTML, "Ground coffee", "the Archive shelf lists it");
has(__els["#sec-products"].innerHTML, "archived " + today(), "…with its archive date");
has(__els["#sec-products"].innerHTML, "Delete forever", "…and its ✕ deletes forever");
lacks(__els["#tab-tools"].innerHTML, 'id="pd-new"', "…and no + New there");
chooseShelf("");
openView("product", "p-coffee");
const archView = viewModalHtml();
has(archView, "Archived " + today(), "its view shows the archived banner");
has(archView, 'id="view-restore"', "…Restore");
lacks(archView, 'id="view-edit"', "…and no Edit: an archived record is read-only");
closeModal();
lacks(productSelect(0, "").replace(/<[^>]+>/g, " "), "Ground coffee", "an archived product is not offered for a new basket line");
has(productSelect(0, "p-coffee"), "Ground coffee (archived)", "…but a line that holds it keeps it, labelled");
ok(estimateOf(basketShape(basketById("b-weekly"))).rows.some((r) => r.product.id === "p-coffee"),
  "a basket that uses it still costs it");
openView("product", "p-coffee");
viewClick(fakeClick("#view-restore"));
eq(productById("p-coffee").archived, undefined, "Restore in the view brings it back");
openView("product", "p-coffee");
lacks(viewModalHtml(), ">Archive<", "an active product's view has no Archive button (Delete offers it)");
closeModal();

/* Delete on a product that baskets use offers Archive first */
window.__askPick = "archive";
await deleteProduct("p-coffee");
window.__askPick = "";
ok(productById("p-coffee") && productById("p-coffee").archived, "choosing Archive keeps the product, archived");
has(String(__lastConfirm), "is used by 1 basket", "…after saying what uses it");
await deleteProduct("p-coffee");
eq(productById("p-coffee"), undefined, "deleting an archived product removes it");
has(String(__lastConfirm), "forever", "…and the question says forever");

/* Delete on a record nothing uses still offers Archive */
const basketsBefore = state.baskets.length;
window.__confirmAnswer = false;
await deleteBasket("b-weekly");
window.__confirmAnswer = undefined;
eq(state.baskets.length, basketsBefore, "Cancel in the Delete dialog keeps the basket");
has(String(__lastConfirm), "Archive it", "…and the dialog offered Archive");

/* an archived basket leaves plan vs actual; its view is read-only too */
ui.tab = "baskets";
setArchived(basketById("b-weekly"), true);
renderBaskets();
lacks(__els["#sec-baskets"].innerHTML, "Weekly basics", "an archived basket leaves the Baskets list");
eq(planVsActual("").length, 0, "…and plan vs actual");
await deleteBasket("b-weekly");
eq(basketById("b-weekly"), undefined, "Delete forever removes an archived basket");
ui.tab = "products";

/* ---------- Settings: the Category list ---------- */
eq(state._settingsV, 1, "the settings migration ran once on load");
eq(catNames(), ["Coffee & tea", "Dairy & eggs", "Dairy alternatives", "Household"], "…seeding the list from the categories in use, sorted");
ok(catNames().includes("Household"), "…including a category only a logged purchase carries");
ok(state.settings.categories.every((t) => t.color === hashColour(t.name)), "…each in the colour it was shown in before");
const migrated = upgrade({ products: [{ id: "a", name: "A", category: "Snacks" }], prices: [], entries: [] });
eq(migrated.settings.categories, [{ name: "Snacks", color: hashColour("Snacks") }], "old data gets its categories once");
const emptied = upgrade({ products: [{ id: "a", name: "A", category: "Snacks" }], prices: [], entries: [], settings: { categories: [] }, _settingsV: 1 });
eq(emptied.settings.categories, [], "…and an emptied list stays empty");
eq(upgrade({ products: [], prices: [], settings: { categories: [{ name: " X ", color: "nope" }, { name: "x", color: "red" }, { name: "Y", color: "default" }, { name: "" }] }, _settingsV: 1 }).settings.categories,
  [{ name: "X", color: "gray" }, { name: "Y", color: "gray" }], "normalize trims names, drops blanks and duplicates, and maps unknown or legacy default colours to gray");
eq(COLOURS, ["gray", "brown", "orange", "yellow", "green", "cyan", "blue", "purple", "pink", "red"], "ten pill colours place cyan between green and blue");
ui.tab = "settings";
render();
has(__els["#sec-settings"].innerHTML, 'id="cat-add"', "Settings has the add-category field");
has(__els["#sec-settings"].innerHTML, "Make a backup", "…above the Data list");
const nCat = catNames().length;
addCat("Snacks");
eq(catNames().length, nCat + 1, "Add puts a new category in the list");
addCat("snacks");
eq(catNames().length, nCat + 1, "…and refuses a duplicate, whatever its case");
const si = catNames().indexOf("Snacks");
setCatColour(si, "cyan");
eq(catColour("Snacks"), "cyan", "cyan is selectable on Settings");
has(catPill("Snacks"), "tag-cyan", "…and renders tag-cyan");
setCatColour(si, "pink");
eq(catColour("Snacks"), "pink", "a colour picked on Settings is the pill's colour");
has(catPill("Snacks"), "tag-pink", "…and the pill shows it");
setCatColour(si, "neon");
eq(catColour("Snacks"), "pink", "an unknown colour is ignored");
window.__confirmAnswer = undefined;
__lastConfirm = null;
await removeCat(si);
ok(!catNames().includes("Snacks"), "removing an unused category takes it off the list");
eq(__lastConfirm, null, "…without asking");
const hi = catNames().indexOf("Household");
window.__confirmAnswer = false;
await removeCat(hi);
ok(catNames().includes("Household"), "Cancel keeps a used category");
has(String(__lastConfirm), "1 record use it", "…and the question says how many records use it");
window.__confirmAnswer = undefined;
await removeCat(catNames().indexOf("Household"));
ok(!catNames().includes("Household"), "confirming removes it from the list");
eq(state.entries.filter((e) => e.category === "Household").length, 1, "…while the purchase keeps its category");
ok(categories().includes("Household"), "…which stays among the editor suggestions");
listCategory("Household", "Household");
ok(!catNames().includes("Household"), "re-saving a record with a removed category does not bring it back");
listCategory("Bakery", "");
ok(catNames().includes("Bakery"), "a category new to the list joins it on Save");
listCategory("bakery", "");
eq(catNames().filter((c) => c.toLowerCase() === "bakery").length, 1, "…once, whatever its case");
eq(categories().slice(0, catNames().length), catNames(), "suggestions list the Settings order first");
eq(SHORTCUTS[0][1].filter((r) => r[0] === ",").length, 1, "the shortcut list names , for Settings");
ui.tab = "products";

/* ---------- 12. phone view-sheet swipe-down to close (2026-11-22) ---------- */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const root = modalRoot();
const origQuery = root.querySelector;
let fakeBg, fakeModal, fakeBody, fakeBar, fakeContent;
function mountFakeSheet(scrollTop) {
  fakeBg = document.createElement("div");
  fakeModal = document.createElement("div");
  fakeModal.clientHeight = 840;
  fakeBody = document.createElement("div");
  fakeBody.scrollTop = scrollTop || 0;
  fakeBar = document.createElement("div");
  fakeContent = document.createElement("div");
  fakeBar.closest = (s) => (s === ".modal-bar" ? fakeBar : null);
  fakeContent.closest = () => null;
  fakeModal.contains = (el) => el === fakeBar || el === fakeContent || el === fakeBody || el === fakeModal;
  root.querySelector = (s) =>
    s === ".modal" ? fakeModal : s === ".modal-body" ? fakeBody : s === ".modal-bg" ? fakeBg : null;
}
function touchEv(el, x, y) {
  let prevented = false;
  return {
    target: el,
    touches: [{ clientX: x, clientY: y }],
    preventDefault() { prevented = true; },
    get prevented() { return prevented; },
  };
}
const prod0 = state.products.find((p) => !p.archived);
const swipeBasket = { id: "bk-swipe-test", name: "Swipe test basket", days: 7, store: "", notes: "", items: [] };
state.baskets.push(swipeBasket);
window.__media["(max-width: 760px)"] = true;
window.__media["(prefers-reduced-motion: reduce)"] = false;

// fast downward flick from top of .modal-body closes a product view
openView("product", prod0.id);
mountFakeSheet(0);
root._emit("touchstart", touchEv(fakeContent, 180, 120));
const mv1 = touchEv(fakeContent, 182, 160);
fakeContent._emit("touchmove", mv1);
ok(mv1.prevented, "view swipe: downward drag from top locks and prevents default scroll");
ok(fakeModal.classList.contains("sheet-drag"), "…marks the modal with sheet-drag");
eq(fakeModal.style.transform, "translateY(40px)", "…and follows the finger");
await wait(15);
fakeContent._emit("touchmove", touchEv(fakeContent, 183, 210));
fakeContent._emit("touchend", { target: fakeContent, touches: [] });
ok(fakeBg.classList.contains("sheet-closing"), "fast flick fades the backdrop on release");
eq(fakeModal.style.transform, "translateY(100%)", "…and slides the sheet off the bottom");
await wait(VIEW_SWIPE.ms + 40);
eq(viewUI, null, "…closing the product view after the transition");
ok(!fakeModal.classList.contains("sheet-drag") && !fakeBg.classList.contains("sheet-closing"), "…and cleans up drag classes");

// drag past 33% from .modal-bar closes even when .modal-body is scrolled down
openView("basket", swipeBasket.id);
mountFakeSheet(140);
root._emit("touchstart", touchEv(fakeBar, 160, 20));
fakeBar._emit("touchmove", touchEv(fakeBar, 160, 340));
await wait(140); // slow drag: velocity is 0, closes on distance (> 33% of 840)
fakeBar._emit("touchend", { target: fakeBar, touches: [] });
await wait(VIEW_SWIPE.ms + 40);
eq(viewUI, null, "dragging past 33% from .modal-bar closes a basket view even when scrolled down");

// short slow drag springs back without closing
openView("product", prod0.id);
mountFakeSheet(0);
root._emit("touchstart", touchEv(fakeContent, 180, 120));
fakeContent._emit("touchmove", touchEv(fakeContent, 180, 180));
await wait(130); // pause before lift drops flick velocity to 0
fakeContent._emit("touchend", { target: fakeContent, touches: [] });
eq(fakeModal.style.transform, "translateY(0px)", "short slow drag springs back to 0px");
ok(!fakeBg.classList.contains("sheet-closing"), "…without fading the backdrop");
await wait(VIEW_SWIPE.ms + 40);
ok(!!viewUI, "…leaving the view sheet open");
eq(fakeModal.style.transform, "", "…and clears inline transform after spring-back");

// upward reversal springs back without closing
mountFakeSheet(0);
root._emit("touchstart", touchEv(fakeContent, 180, 120));
fakeContent._emit("touchmove", touchEv(fakeContent, 180, 240));
await wait(10);
fakeContent._emit("touchmove", touchEv(fakeContent, 180, 190));
fakeContent._emit("touchend", { target: fakeContent, touches: [] });
await wait(VIEW_SWIPE.ms + 40);
ok(!!viewUI, "upward reversal springs back instead of closing");

// scrolled partway down on .modal-body ignores the gesture
mountFakeSheet(80);
root._emit("touchstart", touchEv(fakeContent, 180, 120));
const mvScrolled = touchEv(fakeContent, 180, 240);
fakeContent._emit("touchmove", mvScrolled);
fakeContent._emit("touchend", { target: fakeContent, touches: [] });
ok(!mvScrolled.prevented && !fakeModal.classList.contains("sheet-drag"), "scrolled .modal-body ignores swipe-down");
ok(!!viewUI, "…so downward flicks scroll back to the top instead of closing");

// editors, ASK, and desktop width ignore the gesture
openProduct(prod0.id);
mountFakeSheet(0);
root._emit("touchstart", touchEv(fakeBar, 180, 20));
fakeBar._emit("touchmove", touchEv(fakeBar, 180, 400));
fakeBar._emit("touchend", { target: fakeBar, touches: [] });
ok(!!prodUI && !fakeModal.classList.contains("sheet-drag"), "product editor ignores swipe-down");
closeModal();

openView("product", prod0.id);
askUI = { msg: "test", buttons: [], resolve: () => {}, back: null };
mountFakeSheet(0);
root._emit("touchstart", touchEv(fakeBar, 180, 20));
fakeBar._emit("touchmove", touchEv(fakeBar, 180, 400));
fakeBar._emit("touchend", { target: fakeBar, touches: [] });
ok(!!viewUI && !fakeModal.classList.contains("sheet-drag"), "ASK confirm blocks view swipe-down");
askUI = null;

window.__media["(max-width: 760px)"] = false;
mountFakeSheet(0);
root._emit("touchstart", touchEv(fakeBar, 180, 20));
fakeBar._emit("touchmove", touchEv(fakeBar, 180, 400));
fakeBar._emit("touchend", { target: fakeBar, touches: [] });
ok(!!viewUI && !fakeModal.classList.contains("sheet-drag"), "desktop width ignores view swipe-down");

// reduced motion: no transform, closes immediately on qualifying release
window.__media["(max-width: 760px)"] = true;
window.__media["(prefers-reduced-motion: reduce)"] = true;
mountFakeSheet(0);
root._emit("touchstart", touchEv(fakeBar, 180, 20));
fakeBar._emit("touchmove", touchEv(fakeBar, 180, 360));
ok(!fakeModal.classList.contains("sheet-drag") && !fakeModal.style.transform, "reduced motion does not move the sheet");
fakeBar._emit("touchend", { target: fakeBar, touches: [] });
eq(viewUI, null, "…and closes immediately on release");

state.baskets = state.baskets.filter((b) => b.id !== swipeBasket.id);
window.__media["(max-width: 760px)"] = false;
window.__media["(prefers-reduced-motion: reduce)"] = false;
root.querySelector = origQuery;

/* ---------- 22. pagination (10 lines per page) & purchase history calendar ---------- */
// pagination maths: 10 lines/page in List (1 col = 10), Cards (2 cols = 20), Gallery (3 cols = 30)
const savedProds = clone(state.products);
const savedBasks = clone(state.baskets);
const savedEnts = clone(state.entries);
const savedPageCols = clone(ui.pageCols);
state.products = [];
for (let i = 1; i <= 35; i++) {
  state.products.push({
    id: "pg-" + String(i).padStart(2, "0"),
    name: "Product " + String(i).padStart(2, "0"),
    category: "Pantry",
    unit: "kg",
    amount: "",
    notes: "",
    link: "",
    best: "",
    updated: "2026-11-20",
  });
}
ui.tab = "products";
ui.q = "";
ui.cat = "";
ui.sort = "name";
ui.shelf.products = false;
ui.page.products = 0;
ui.pageCols.products = 1;
render();
has($("#sec-products").innerHTML, 'data-page-grid="products"', "Products grid carries data-page-grid");
has($("#sec-products").innerHTML, "1–10 of 35 · page 1 of 4", "List view: 10 products per page");
lacks($("#sec-products").innerHTML, "Product 11", "page 1 stops at record 10");

// page 3 in List (records 21–30), then switching to Cards (2 cols = 20/page) keeps index 20 on page 2 (21–35)
turnPage("products", 2);
has($("#sec-products").innerHTML, "21–30 of 35 · page 3 of 4", "turnPage moves to page 3");
has($("#sec-products").innerHTML, "Product 21", "…showing Product 21");
ui.pageCols.products = 2;
const origGCS = window.getComputedStyle;
window.getComputedStyle = () => ({ gridTemplateColumns: "300px 300px" });
const prodSec = $("#sec-products");
const origProdQ = prodSec.querySelector;
prodSec.querySelector = () => ({ dataset: { pageGrid: "products" } });
render();
has(prodSec.innerHTML, "21–35 of 35 · page 2 of 2", "switching to 2-column Cards re-pages without losing records in view");
window.getComputedStyle = () => ({ gridTemplateColumns: "260px 260px 260px" });
render();
has(prodSec.innerHTML, "1–30 of 35 · page 1 of 2", "Gallery (3 cols) fits 30 cards per page");

// fitPage triggers a re-render when column count changes on resize
ui.pageCols.products = 1;
eq(fitPage("products", {}), true, "fitPage detects column count change from 1 to 3");
eq(ui.pageCols.products, 3, "…and updates ui.pageCols");
eq(fitPage("products", {}), false, "…and is a no-op when column count matches");
prodSec.querySelector = origProdQ;
window.getComputedStyle = origGCS;

// ui.reveal turns to the page holding a newly saved record
ui.pageCols.products = 1;
ui.page.products = 0;
ui.reveal = "pg-35";
render();
has($("#sec-products").innerHTML, "31–35 of 35 · page 4 of 4", "ui.reveal turns to the page holding the saved record");
has($("#sec-products").innerHTML, "Product 35", "…showing that record");

// deleting the only records on the last page clamps back to the page before
state.products = state.products.slice(0, 30);
render();
has($("#sec-products").innerHTML, "21–30 of 30 · page 3 of 3", "emptying the last page clamps back to the previous page");

// search resets to page 1
resetPage("products");
eq(ui.page.products, 0, "resetPage returns to index 0");

// pageNumbers inserts ellipsis only for gaps wider than 1
eq(pageNumbers(0, 5), [0, 1, null, 4], "pageNumbers: gap > 1 becomes ellipsis");
eq(pageNumbers(2, 5), [0, 1, 2, 3, 4], "pageNumbers: single-page gaps show the number directly");
eq(pageNumbers(4, 10), [0, null, 3, 4, 5, null, 9], "pageNumbers: middle page shows first, ±1, last");

// Log tab paginates at 10 purchases per page while keeping total shown across all matches
state.entries = [];
for (let i = 1; i <= 14; i++) {
  state.entries.push({
    id: "le-" + String(i).padStart(2, "0"),
    date: "2026-11-" + String(Math.min(28, i)).padStart(2, "0"),
    store: "Lidl",
    product: "",
    name: "Purchase " + i,
    category: "Pantry",
    qty: 1,
    amount: 2,
    notes: "",
  });
}
ui.tab = "log";
ui.lq = "";
ui.store = "";
ui.page.log = 0;
render();
has($("#sec-log").innerHTML, "1–10 of 14 · page 1 of 2", "Log paginates at 10 purchases per page");
has($("#sec-log").innerHTML, "14 purchases", "…while Total shown still counts all matching purchases");
turnPage("log", 1);
has($("#sec-log").innerHTML, "11–14 of 14 · page 2 of 2", "Log page 2 shows remaining 4 purchases");

// shortcut list documents ← →
has(helpModalHtml(), "← →", "shortcut list names ← → for pages and calendar months");

// Stats tab: Purchase history calendar — every day is pickable, empty days show empty message
state.entries = [
  { id: "ce-1", date: "2026-11-10", store: "Lidl", product: "", name: "Oats", category: "Pantry", qty: 1, amount: 1.5, notes: "" },
  { id: "ce-2", date: "2026-11-10", store: "Prisma", product: "", name: "Apples", category: "Produce", qty: 1, amount: 3.2, notes: "" },
  { id: "ce-3", date: "2026-11-15", store: "Lidl", product: "", name: "Coffee", category: "Coffee & tea", qty: 1, amount: 5.5, notes: "" },
];
ui.cal = {};
ui.tab = "stats";
render();
const calHtml = $("#sec-stats").innerHTML;
has(calHtml, "Purchase history", "Stats renders Purchase history card");
has(calHtml, "November 2026", "calendar opens on newest purchase's month");
has(calHtml, "3 purchases on 2 days", "month summary counts purchases and days");
has(calHtml, 'data-cal-day="2026-11-15"', "newest purchase day is rendered as a button");
has(calHtml, 'data-cal-day="2026-11-01"', "empty day is also rendered as a clickable button");
has(calHtml, 'data-en="ce-3"', "newest day's purchase row carries data-en for click-to-edit");
has(calHtml, "Coffee · Lidl", "…showing purchase name and store");
has(calHtml, "€5.50", "…and formatted price");

// picking an empty day shows the empty-day message
ui.cal.purchases.day = "2026-11-01";
render();
has($("#sec-stats").innerHTML, "No purchases on Sunday, 1 November 2026.", "picking an empty day explains there are no purchases");

// picking a multi-purchase day lists both rows
ui.cal.purchases.day = "2026-11-10";
render();
has($("#sec-stats").innerHTML, "Oats · Lidl", "multi-purchase day lists first purchase");
has($("#sec-stats").innerHTML, "Apples · Prisma", "…and second purchase");
has($("#sec-stats").innerHTML, "2 purchases", "…with count in heading");

// clearing the picked day asks to pick a day
ui.cal.purchases.day = "";
render();
has($("#sec-stats").innerHTML, "Pick a day to see its purchases.", "unpicked calendar prompts to pick a day");

// switching month shows empty-month summary
ui.cal.purchases.month = shiftMonth("2026-11", -1);
ui.cal.purchases.day = null;
render();
has($("#sec-stats").innerHTML, "October 2026", "shiftMonth steps to October 2026");
has($("#sec-stats").innerHTML, "No purchases this month", "empty month says no purchases this month");

// balanced markup check on Stats with calendar and Products with pager
["div", "button", "span", "nav"].forEach((t) => {
  const sHtml = $("#sec-stats").innerHTML;
  const open = (sHtml.match(new RegExp("<" + t + "[\\s>]", "g")) || []).length;
  const close = (sHtml.match(new RegExp("</" + t + ">", "g")) || []).length;
  eq(open, close, "Stats calendar: <" + t + "> balanced (" + open + ")");
});

// restore fixture state
state.products = savedProds;
state.baskets = savedBasks;
state.entries = savedEnts;
ui.page = {};
ui.pageCols = savedPageCols;
ui.cal = {};
ui.tab = "products";
render();

/* ---------- 23. tablet & phone bar scroll padding (2026-11-22.5) ---------- */
const padBar = { offsetHeight: 88 };
const padBody = { style: { paddingTop: "" }, closest: () => null };
const padRoot = { querySelector: (s) => (s === ".modal-bar" ? padBar : s === ".modal-body" ? padBody : null) };
window.__media["(max-width: 1024px), (hover: none) and (pointer: coarse)"] = false;
window.__media["(max-width: 760px)"] = false;
syncModalTopPad(padRoot);
eq(padBody.style.paddingTop, "", "desktop clears inline modal top padding");
window.__media["(max-width: 1024px), (hover: none) and (pointer: coarse)"] = true;
syncModalTopPad(padRoot);
eq(padBody.style.paddingTop, "112px", "tablet wrapped modal-bar pushes modal-body down (88 + 24)");
padBar.offsetHeight = 56;
syncModalTopPad(padRoot);
eq(padBody.style.paddingTop, "", "tablet single-row modal-bar uses CSS default padding");
window.__media["(max-width: 760px)"] = true;
padBar.offsetHeight = 96;
syncModalTopPad(padRoot);
eq(padBody.style.paddingTop, "108px", "phone wrapped modal-bar pushes modal-body down (96 + 12)");
window.__media["(max-width: 1024px), (hover: none) and (pointer: coarse)"] = false;
window.__media["(max-width: 760px)"] = false;

/* ---------- 24. Settings Data/About lists, About & Help info sheets (2026-11-22.7–2026-11-23.2) ---------- */
ui.tab = "settings";
render();
const setHtml = __els["#sec-settings"].innerHTML;
has(setHtml, "Safely saved on this device", "Settings Data list shows storage row");
has(setHtml, 'id="dt-backup"', "Settings Data list offers Make a backup");
has(setHtml, 'id="dt-restore"', "Settings Data list offers Restore a backup");
has(setHtml, 'id="dt-erase"', "Settings Data list offers Erase everything");
has(setHtml, 'id="dt-about"', "Settings About list opens About sheet");
has(setHtml, 'id="dt-help"', "Settings About list opens Help sheet");
has(setHtml, "Version " + APP_VERSION, "Settings About row shows APP_VERSION");
lacks(setHtml, "Download seed.js", "Settings no longer shows seed.js sync");
balance(setHtml, "settings page (with Data and About lists)");
eq(APP_KEYS(), [LS, COLS_KEY, THEME_KEY, CUR_KEY, FX_KEY], "APP_KEYS lists every Wise Cart storage key");

openInfo("about");
eq(ui.tab, "settings", "About sheet keeps Settings open underneath");
eq(infoUI, "about", "openInfo sets infoUI to about");
eq(modalOpen(), true, "About sheet counts as an open modal");
eq(modalKey(), "info:about", "modalKey identifies About sheet");
eq(viewSheetOpen(), true, "About sheet accepts phone swipe-down close");
const aboutSheetHtml = infoModalHtml();
has(aboutSheetHtml, "Settings / About", "About sheet crumb reads Settings / About");
has(aboutSheetHtml, "Wise Cart", "About hero names the app");
has(aboutSheetHtml, "What it does", "About shows feature list");
has(aboutSheetHtml, "Your data", "About shows Your data section");
has(aboutSheetHtml, "What's new", "About shows change log");
has(aboutSheetHtml, "Details", "About shows details card");
has(aboutSheetHtml, LS, "About details lists storage key");
balance(aboutSheetHtml, "about sheet");
await onDialogKey({ key: "Escape", target: document.body, preventDefault() {} });
eq(infoUI, "", "Esc closes About sheet");
eq(modalOpen(), false, "…closing the modal");
eq(ui.tab, "settings", "…leaving Settings open");

openInfo("help");
eq(infoUI, "help", "openInfo sets infoUI to help");
eq(modalKey(), "info:help", "modalKey identifies Help sheet");
eq(viewSheetOpen(), true, "Help sheet accepts phone swipe-down close");
const helpSheetHtml = infoModalHtml();
has(helpSheetHtml, "Settings / Help", "Help sheet crumb reads Settings / Help");
has(helpSheetHtml, "Quick guide", "Help shows Quick guide");
has(helpSheetHtml, "On a phone or tablet", "Help shows touch tips card");
has(helpSheetHtml, "Keyboard shortcuts", "Help shows keyboard shortcuts card");
has(helpSheetHtml, "touch-only", "touch tips card is marked touch-only");
has(helpSheetHtml, "kbd-only", "shortcuts card is marked kbd-only");
balance(helpSheetHtml, "help sheet");
/* phone swipe-down closes About and Help info sheets too */
window.__media["(max-width: 760px)"] = true;
window.__media["(prefers-reduced-motion: reduce)"] = true;
mountFakeSheet(0);
root._emit("touchstart", touchEv(fakeBar, 160, 20));
fakeBar._emit("touchmove", touchEv(fakeBar, 160, 340));
fakeBar._emit("touchend", { target: fakeBar, touches: [] });
eq(infoUI, "", "phone swipe-down from .modal-bar closes Help sheet");
openInfo("about");
mountFakeSheet(0);
root._emit("touchstart", touchEv(fakeBar, 160, 20));
fakeBar._emit("touchmove", touchEv(fakeBar, 160, 340));
fakeBar._emit("touchend", { target: fakeBar, touches: [] });
eq(infoUI, "", "phone swipe-down from .modal-bar closes About sheet");
root.querySelector = origQuery;
window.__media["(max-width: 760px)"] = false;
window.__media["(prefers-reduced-motion: reduce)"] = false;
lacks(shortcutsHtml(), "On About or Help: back to Settings", "shortcut list drops sub-page Esc row");

/* ---------- 16. in-place modal shell reuse & live search (2026-11-25) ---------- */
/* live search updates only the list section, never tearing down #tab-tools */
ui.tab = "products";
ui.q = "";
render();
__els["#tab-tools"].innerHTML = "SENTINEL_TOOLS";
ui.q = "oat";
renderProductsList();
eq(__els["#tab-tools"].innerHTML, "SENTINEL_TOOLS", "renderProductsList leaves #tab-tools intact");
has(__els["#sec-products"].innerHTML, "Oat milk", "…while filtering #sec-products");
ui.q = "";
ui.tab = "log";
ui.lq = "";
render();
__els["#tab-tools"].innerHTML = "SENTINEL_LOG_TOOLS";
ui.lq = "lidl";
renderLogList();
eq(__els["#tab-tools"].innerHTML, "SENTINEL_LOG_TOOLS", "renderLogList leaves #tab-tools intact");
has(__els["#sec-log"].innerHTML, "Lidl", "…while filtering #sec-log");
ui.lq = "";
ui.tab = "products";

/* editors expose stable in-place containers */
openProduct("p-oat");
const pmInPlace = productModalHtml();
has(pmInPlace, 'id="pd-vars"', "product editor has #pd-vars container");
has(pmInPlace, 'id="pd-vers"', "product editor has #pd-vers container");
has(pmInPlace, 'id="pd-prices"', "product editor has #pd-prices container");
balance(pmInPlace, "product editor (in-place containers)");
closeModal();
openBasket(null);
baskUI.draft.items.push({ product: "p-oat", amount: 2, variation: "" });
const bmInPlace = basketModalHtml();
has(bmInPlace, 'id="bk-lines"', "basket editor has #bk-lines container");
has(bmInPlace, 'class="hint bl-unit"', "basket line marks unit hint with .bl-unit");
balance(bmInPlace, "basket editor (in-place containers)");
closeModal();
openEntry(null);
const emInPlace = entryModalHtml();
has(emInPlace, 'id="en-plan"', "entry editor has #en-plan container");
balance(emInPlace, "entry editor (in-place containers)");
closeModal();

/* mountModal keeps existing .modal mounted and preserves bar-hide on same modal */
{
  const origCreate = document.createElement;
  const mRoot = origCreate("div");
  const mShell = origCreate("div");
  const mBar = origCreate("div");
  const mBody = origCreate("div");
  mBody.scrollTop = 120;
  mShell.querySelector = (s) => (s === ".modal-bar" ? mBar : s === ".modal-body" ? mBody : null);
  mRoot.querySelector = (s) => (s === ".modal" ? mShell : null);
  document.createElement = (t) => {
    const el = origCreate(t);
    if (t === "template") {
      const nextModal = origCreate("div");
      nextModal.className = "modal sm";
      nextModal.getAttribute = (a) => (a === "aria-label" ? "Next" : null);
      const nextBar = origCreate("div");
      nextBar.className = "modal-bar";
      nextBar.childNodes = ["BAR_NODE"];
      const nextBody = origCreate("div");
      nextBody.childNodes = ["BODY_NODE"];
      nextModal.querySelector = (s) => (s === ".modal-bar" ? nextBar : s === ".modal-body" ? nextBody : null);
      el.content.querySelector = (s) => (s === ".modal" ? nextModal : null);
    }
    return el;
  };
  mountModal(mRoot, '<div class="modal-bg"><div class="modal"></div></div>', true, true);
  eq(mShell.className, "modal sm", "mountModal updates .modal className in place");
  ok(mBar.classList.contains("bar-hide"), "…preserving bar-hide when same modal");
  eq(mBar.childNodes, ["BAR_NODE"], "…replacing .modal-bar children");
  eq(mBody.childNodes, ["BODY_NODE"], "…replacing .modal-body children");
  eq(mBody.scrollTop, 120, "…keeping scrollTop on same modal");
  mountModal(mRoot, '<div class="modal-bg"><div class="modal"></div></div>', false, true);
  eq(mBody.scrollTop, 0, "mountModal resets scrollTop when switching modals");
  ok(!mBar.classList.contains("bar-hide"), "…and clears bar-hide when switching modals");
  document.createElement = origCreate;
}

/* Settings Appearance theme control + Snaptic title bar & Back button (2026-12-04..2026-12-07.7) */
{
  const sHtml = appearanceHtml();
  ok(sHtml.includes('data-theme-choice="os"') && sHtml.includes('data-theme-choice="light"') && sHtml.includes('data-theme-choice="dark"'),
    "appearanceHtml renders OS / Light / Dark segmented buttons");
  chooseTheme("dark");
  eq(document.documentElement.dataset.theme, "dark", "chooseTheme('dark') sets data-theme");
  eq(localStorage.getItem(THEME_KEY), "dark", "…and persists THEME_KEY");
  chooseTheme("os");
  eq(document.documentElement.dataset.theme, undefined, "chooseTheme('os') clears data-theme");
  eq(localStorage.getItem(THEME_KEY), null, "…and removes THEME_KEY");

  const backLog = [];
  window.webxdc = {
    setTitleBar: async () => ({ style: "minimal", applied: true }),
    setBackButton: async (v) => { backLog.push(v); return { style: "minimal", applied: true }; },
  };
  await bindTitleBar();
  ok(document.documentElement.classList.contains("glass-bar"), "bindTitleBar sets html.glass-bar when applied");
  ui.tab = "baskets";
  render();
  backLog.length = 0;
  openSettings();
  eq(ui.tab, "settings", "openSettings switches to settings");
  eq(backLog, [true], "…and shows Back button");
  await goBack();
  eq(ui.tab, "baskets", "goBack returns to tab before Settings");
  eq(backLog, [true, false], "…and hides Back button");
  openHelp();
  eq(backLog, [true, false, true], "opening a dialog shows Back button");
  await goBack();
  eq(modalOpen(), false, "goBack closes the open dialog");
  eq(backLog, [true, false, true, false], "…and hides Back button");
  delete window.webxdc;
  document.documentElement.classList.remove("glass-bar");
  ui.tab = "products";
  render();
}

/* Erase everything clears all APP_KEYS and reloads */
APP_KEYS().forEach((k) => localStorage.setItem(k, "1"));
localStorage.setItem("unrelated-other-app", "keep");
window.__confirmAnswer = false;
window.__reloaded = false;
await eraseEverything();
eq(window.__reloaded, false, "cancelling Erase does not reload");
ok(localStorage.getItem(LS) === "1", "…and keeps data");
window.__confirmAnswer = undefined;
await eraseEverything();
eq(window.__reloaded, true, "confirming Erase reloads the app");
ok(APP_KEYS().every((k) => localStorage.getItem(k) === null), "…after clearing every APP_KEYS entry");
eq(localStorage.getItem("unrelated-other-app"), "keep", "…without touching other apps' keys");
ui.tab = "products";
}

/* ---------- run: the app scripts (in index.html order) and the checks in one context ---------- */
/* wrapped in an async function so a check can await an action that asks first */
const testsSrc =
  "__run = (async () => {" +
  checks
    .toString()
    .replace(/^async function checks\(\) \{/, "")
    .replace(/\}\s*$/, "") +
  "\n})();";
const seedSrc = fs.readFileSync(DIR + "/tests/selfcheck-fixture.js", "utf8"); // fixed examples, not the live seed
const html = fs.readFileSync(DIR + "/index.html", "utf8");
const appScripts = [...html.matchAll(/<script\s+src="((?:js\/[^"]+|script\.js))"><\/script>/g)].map((m) => m[1]);
const appSrc = appScripts.map((p) => fs.readFileSync(DIR + "/" + p, "utf8")).join("\n");
(async () => {
try {
  vm.runInContext(seedSrc + "\n" + appSrc + "\n" + testsSrc, ctx, { filename: "wise-cart + checks" });
  await ctx.__run;
} catch (e) {
  console.log("THREW: " + (e && e.stack ? e.stack : e));
  process.exit(1);
}
/* data/seed.js must compile cleanly as JavaScript */
ctx.__checks++;
try {
  new vm.Script(fs.readFileSync(DIR + "/data/seed.js", "utf8"));
  console.log("ok    data/seed.js compiles as JavaScript");
} catch (e) {
  ctx.__fails++;
  console.log("FAIL  data/seed.js is not valid JavaScript: " + e.message);
}

console.log("\n" + ctx.__checks + " checks, " + ctx.__fails + " failed");
if (ctx.__fails) console.log("Something in the comparison or a rendered view broke — read the FAIL lines above.");
process.exit(ctx.__fails ? 1 : 0);
})();
