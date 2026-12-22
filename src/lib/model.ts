import { CUR_KEY, FX_KEY } from "@/lib/currency";
import { dateOr, normUnit, numOrEmpty, today, uid, type Unit } from "@/lib/units";

export const STORAGE_KEY = "wise-cart-v1";
export const COLS_KEY = "wise-cart-cols";
export const THEME_KEY = "wise-cart-theme";
export const APP_KEYS = [STORAGE_KEY, COLS_KEY, THEME_KEY, CUR_KEY, FX_KEY] as const;

export const COLOURS = [
  "gray",
  "brown",
  "orange",
  "yellow",
  "green",
  "cyan",
  "blue",
  "purple",
  "pink",
  "red",
] as const;
export type Colour = (typeof COLOURS)[number];

const PILL_COLOURS: Colour[] = ["gray", "blue", "green", "purple", "orange", "red", "yellow"];

export const colourOf = (c: unknown): Colour =>
  COLOURS.includes(c as Colour) ? (c as Colour) : "gray";

export function hashColour(text: string): Colour {
  const s = String(text || "");
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
  return PILL_COLOURS[h % PILL_COLOURS.length];
}

export type Product = {
  id: string;
  name: string;
  category: string;
  unit: Unit;
  amount: number | "";
  notes: string;
  link: string;
  best: string;
  updated: string;
  archived?: string;
};

export type Variation = {
  id: string;
  product: string;
  name: string;
  brand: string;
  pack: number | "";
  unit: Unit;
  notes: string;
};

export type Version = {
  id: string;
  product: string;
  label: string;
  date: string;
  notes: string;
};

export type PriceRow = {
  id: string;
  product: string;
  variation: string;
  version: string;
  market: string;
  date: string;
  price: number | "";
  pack: number | "";
  unit: Unit;
  notes: string;
};

export type BasketItem = {
  product: string;
  amount: number | "";
  variation: string;
};

export type Basket = {
  id: string;
  name: string;
  days: number;
  store: string;
  notes: string;
  items: BasketItem[];
  updated: string;
  archived?: string;
};

export type Entry = {
  id: string;
  date: string;
  store: string;
  product: string;
  name: string;
  category: string;
  qty: number | "";
  amount: number | "";
  notes: string;
};

export type CategorySetting = {
  name: string;
  color: Colour;
};

export type Settings = {
  categories: CategorySetting[];
};

export type AppState = {
  products: Product[];
  variations: Variation[];
  versions: Version[];
  prices: PriceRow[];
  baskets: Basket[];
  entries: Entry[];
  settings: Settings;
  _settingsV?: number;
};

export type ProductPool = {
  product: Product;
  variations: Variation[];
  versions: Version[];
  prices: PriceRow[];
};

export const emptyState = (): AppState => ({
  products: [],
  variations: [],
  versions: [],
  prices: [],
  baskets: [],
  entries: [],
  settings: { categories: [] },
  _settingsV: 1,
});

export function isData(d: unknown): d is Record<string, unknown> {
  return (
    !!d &&
    typeof d === "object" &&
    Array.isArray((d as Record<string, unknown>).products) &&
    Array.isArray((d as Record<string, unknown>).prices)
  );
}

type Loose = Record<string, unknown>;
const arr = (v: unknown): Loose[] => (Array.isArray(v) ? (v as Loose[]) : []);

/**
 * Drop references that no longer resolve: a basket line pinned to a removed variation falls back
 * to the suggestion, and a line whose product is gone is dropped. An expense entry is history —
 * deleting a product keeps the money spent, so its link is cleared and its name/category stay.
 */
export function sweepRefs(s: AppState): void {
  const vids = new Set(s.variations.map((v) => v.id));
  for (const b of s.baskets) {
    for (const it of b.items) {
      if (it.variation && !vids.has(it.variation)) it.variation = "";
    }
  }
  const pids = new Set(s.products.map((p) => p.id));
  for (const e of s.entries) {
    if (e.product && !pids.has(e.product)) e.product = "";
  }
}

export function normalize(input: unknown): AppState {
  const raw = input && typeof input === "object" ? (input as Loose) : {};
  const rawSettings =
    raw.settings && typeof raw.settings === "object" ? (raw.settings as Loose) : {};
  const seenCat = new Set<string>();
  const catList: CategorySetting[] = arr(rawSettings.categories)
    .filter((t) => t && String(t.name || "").trim())
    .map((t) => ({ name: String(t.name).trim(), color: colourOf(t.color) }))
    .filter((t) => {
      const k = t.name.toLowerCase();
      if (seenCat.has(k)) return false;
      seenCat.add(k);
      return true;
    });

  const products: Product[] = arr(raw.products).map((p) => ({
    id: String(p.id || ""),
    name: String(p.name || ""),
    category: String(p.category || ""),
    unit: normUnit(p.unit) || "piece",
    amount: numOrEmpty(p.amount),
    notes: String(p.notes || ""),
    link: String(p.link || ""),
    best: String(p.best || ""),
    updated: String(p.updated || ""),
    ...(p.archived ? { archived: String(p.archived) } : {}),
  }));

  const prodMap = new Map(products.map((p) => [p.id, p]));

  const variations: Variation[] = arr(raw.variations).map((v) => {
    const prod = prodMap.get(String(v.product || ""));
    return {
      id: String(v.id || ""),
      product: String(v.product || ""),
      name: String(v.name || ""),
      brand: String(v.brand || ""),
      pack: numOrEmpty(v.pack),
      unit: normUnit(v.unit) || (prod ? prod.unit : "piece"),
      notes: String(v.notes || ""),
    };
  });

  const varMap = new Map(variations.map((v) => [v.id, v]));

  const versions: Version[] = arr(raw.versions).map((v) => ({
    id: String(v.id || ""),
    product: String(v.product || ""),
    label: String(v.label || ""),
    date: dateOr(v.date),
    notes: String(v.notes || ""),
  }));

  const prices: PriceRow[] = arr(raw.prices).map((r) => {
    const v = varMap.get(String(r.variation || ""));
    const p = prodMap.get(String(r.product || ""));
    return {
      id: String(r.id || ""),
      product: String(r.product || ""),
      variation: String(r.variation || ""),
      version: String(r.version || ""),
      market: String(r.market || "").trim(),
      date: dateOr(r.date) || today(),
      price: numOrEmpty(r.price),
      pack: numOrEmpty(r.pack),
      unit: normUnit(r.unit) || (v ? v.unit : p ? p.unit : "piece"),
      notes: String(r.notes || ""),
    };
  });

  const baskets: Basket[] = arr(raw.baskets).map((b) => ({
    id: String(b.id || ""),
    name: String(b.name || ""),
    days: Math.max(1, parseInt(String(b.days ?? 7), 10) || 7),
    store: String(b.store || ""),
    notes: String(b.notes || ""),
    items: arr(b.items).map((it) => ({
      product: String(it.product || ""),
      amount: numOrEmpty(it.amount),
      variation: String(it.variation || ""),
    })),
    updated: String(b.updated || ""),
    ...(b.archived ? { archived: String(b.archived) } : {}),
  }));

  const entries: Entry[] = arr(raw.entries).map((e) => ({
    id: String(e.id || ""),
    date: dateOr(e.date) || today(),
    store: String(e.store || "").trim(),
    product: String(e.product || ""),
    name: String(e.name || "").trim(),
    category: String(e.category || "").trim(),
    qty: numOrEmpty(e.qty),
    amount: numOrEmpty(e.amount),
    notes: String(e.notes || ""),
  }));

  const settingsVer = raw["_settingsV"];
  const out: AppState = {
    products,
    variations,
    versions,
    prices,
    baskets,
    entries,
    settings: { categories: catList },
    ...(settingsVer ? { _settingsV: Number(settingsVer) } : {}),
  };
  sweepRefs(out);
  return out;
}

/* 2026-11-21: categories get a list of their own in state.settings, where the Settings page
   edits their colours. Older data starts with the categories it already uses, in the colour
   each was shown in, so nothing changes on screen; after that an emptied list stays empty. */
function migrateSettings(input: Loose): Loose {
  if (input["_settingsV"]) return input;
  const settings =
    input.settings && typeof input.settings === "object"
      ? structuredClone(input.settings as Loose)
      : {};
  if (!Array.isArray(settings.categories)) {
    const seen = new Set<string>();
    for (const r of arr(input.products).concat(arr(input.entries))) {
      const c = String((r && r.category) || "").trim();
      if (c) seen.add(c);
    }
    settings.categories = [...seen]
      .toSorted((a, b) => a.localeCompare(b))
      .map((name) => ({ name, color: hashColour(name) }));
  }
  return { ...input, settings, _settingsV: 1 };
}

export function upgrade(input: unknown): AppState {
  if (!isData(input)) return normalize(migrateSettings({ ...emptyState(), _settingsV: undefined }));
  const cloned = structuredClone(input) as Loose;
  delete cloned["_synced"];
  return normalize(migrateSettings(cloned));
}

export function loadState(storage: Pick<Storage, "getItem">, seed: unknown): AppState {
  const text = storage.getItem(STORAGE_KEY);
  if (text === null) {
    return upgrade(isData(seed) ? seed : { products: [], prices: [] });
  }
  const value: unknown = JSON.parse(text);
  if (!isData(value)) {
    throw new Error(`Stored data under "${STORAGE_KEY}" is not valid Wise Cart data`);
  }
  return upgrade(value);
}

export function saveState(storage: Pick<Storage, "setItem">, state: AppState): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ---- lookups + derived lists ---- */

export const live = <T extends { archived?: string }>(list: T[]): T[] =>
  list.filter((x) => !x.archived);

export const productById = (s: AppState, id: string): Product | undefined =>
  s.products.find((x) => x.id === id);

export const variationById = (s: AppState, id: string): Variation | undefined =>
  s.variations.find((x) => x.id === id);

export const variationsOf = (s: AppState, pid: string): Variation[] =>
  s.variations.filter((v) => v.product === pid);

export const versionsOf = (s: AppState, pid: string): Version[] =>
  s.versions.filter((v) => v.product === pid);

export const pricesOf = (s: AppState, pid: string): PriceRow[] =>
  s.prices.filter((r) => r.product === pid);

export const basketById = (s: AppState, id: string): Basket | undefined =>
  s.baskets.find((b) => b.id === id);

export const entryById = (s: AppState, id: string): Entry | undefined =>
  s.entries.find((e) => e.id === id);

export function versionsSorted<T extends { date?: string; label?: string }>(list: T[]): T[] {
  return list.toSorted(
    (a, b) =>
      dateOr(b.date).localeCompare(dateOr(a.date)) ||
      String(a.label || "").localeCompare(String(b.label || "")),
  );
}

/** Everything a product can be found by: its brands and the stores its prices were seen in. */
export function productHay(s: AppState, p: Product): string {
  return [
    p.name,
    p.category,
    p.notes,
    variationsOf(s, p.id)
      .map((v) => (v.name || "") + " " + (v.brand || ""))
      .join(" "),
    pricesOf(s, p.id)
      .map((r) => r.market || "")
      .join(" "),
  ]
    .map((x) => String(x ?? ""))
    .join(" ")
    .toLowerCase();
}

export function entryName(s: AppState, e: Entry): string {
  return String(e.name || "").trim() || productById(s, e.product)?.name || "Purchase";
}

export function entryHay(s: AppState, e: Entry): string {
  return [e.name, e.store, e.category, e.notes, productById(s, e.product)?.name]
    .map((x) => String(x ?? ""))
    .join(" ")
    .toLowerCase();
}

export function markets(s: AppState): string[] {
  const seen = new Set<string>();
  for (const r of s.prices) {
    const m = String(r.market || "").trim();
    if (m) seen.add(m);
  }
  for (const e of s.entries) {
    const m = String(e.store || "").trim();
    if (m) seen.add(m);
  }
  return [...seen].toSorted((a, b) => a.localeCompare(b));
}

export const catNames = (s: AppState): string[] => s.settings.categories.map((t) => t.name);

export function catColour(s: AppState, text: string): Colour {
  const name = String(text || "").trim();
  const t = s.settings.categories.find((x) => x.name === name);
  return t ? t.color : hashColour(name);
}

/**
 * Category suggestions: the Settings list in its own order, then any other category a record
 * carries (one removed from the list, or typed before it was added).
 */
export function categories(s: AppState): string[] {
  const seen = new Set<string>();
  for (const p of s.products) {
    const c = String(p.category || "").trim();
    if (c) seen.add(c);
  }
  for (const e of s.entries) {
    const c = String(e.category || "").trim();
    if (c) seen.add(c);
  }
  const listed = catNames(s);
  const rest = [...seen].filter((c) => !listed.includes(c)).toSorted((a, b) => a.localeCompare(b));
  return listed.concat(rest);
}

export function poolOf(s: AppState, p: Product | undefined): ProductPool | null {
  return p
    ? {
        product: p,
        variations: variationsOf(s, p.id),
        versions: versionsOf(s, p.id),
        prices: pricesOf(s, p.id),
      }
    : null;
}

export function sortedProducts(s: AppState, keep = ""): Product[] {
  return s.products
    .filter((p) => !p.archived || p.id === keep)
    .toSorted((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

export const productOptionName = (p: Product): string =>
  (p.name || "Untitled") + (p.archived ? " (archived)" : "");

/** A category typed into an editor that the list does not have yet joins it on Save. */
export function listCategory(s: AppState, name: string, before = ""): void {
  const c = String(name || "").trim();
  if (!c || c === String(before || "").trim()) return;
  const list = s.settings.categories;
  if (list.some((t) => t.name.toLowerCase() === c.toLowerCase())) return;
  list.push({ name: c, color: hashColour(c) });
}

/* ---- Drafts & Mutations ---- */

export type VariationDraft = {
  id: string;
  product: string;
  name: string;
  brand: string;
  pack: string;
  unit: Unit;
  notes: string;
};

export type VersionDraft = {
  id: string;
  product: string;
  label: string;
  date: string;
  notes: string;
};

export type PriceDraft = {
  id: string;
  product: string;
  variation: string;
  version: string;
  market: string;
  date: string;
  price: string;
  pack: string;
  unit: Unit;
  notes: string;
};

export type ProductDraft = {
  id: string;
  name: string;
  category: string;
  unit: Unit;
  amount: string;
  notes: string;
  link: string;
  best: string;
  variations: VariationDraft[];
  versions: VersionDraft[];
  prices: PriceDraft[];
};

export function blankProduct(): ProductDraft {
  return {
    id: uid(),
    name: "",
    category: "",
    unit: "kg",
    amount: "1",
    notes: "",
    link: "",
    best: "",
    variations: [],
    versions: [],
    prices: [],
  };
}

export function productToDraft(s: AppState, id: string): ProductDraft {
  const p = productById(s, id);
  if (!p) return blankProduct();
  const verIds = new Set(versionsOf(s, p.id).map((v) => v.id));
  const sortedVers = versionsSorted(versionsOf(s, p.id)).map((v) => ({
    id: v.id,
    product: v.product,
    label: v.label || "",
    date: dateOr(v.date),
    notes: v.notes || "",
  }));
  const sortedPrices = pricesOf(s, p.id)
    .toSorted(
      (a, b) =>
        dateOr(b.date).localeCompare(dateOr(a.date)) ||
        String(a.market || "").localeCompare(String(b.market || "")),
    )
    .map((r) => ({
      id: r.id,
      product: r.product,
      variation: r.variation,
      version: verIds.has(r.version) ? r.version : "",
      market: r.market || "",
      date: dateOr(r.date),
      price: r.price === "" || r.price == null ? "" : String(r.price),
      pack: r.pack === "" || r.pack == null ? "" : String(r.pack),
      unit: normUnit(r.unit) || "piece",
      notes: r.notes || "",
    }));
  return {
    id: p.id,
    name: p.name || "",
    category: p.category || "",
    unit: normUnit(p.unit) || "piece",
    amount: p.amount === "" || p.amount == null ? "" : String(p.amount),
    notes: p.notes || "",
    link: p.link || "",
    best: p.best || "",
    variations: variationsOf(s, p.id).map((v) => ({
      id: v.id,
      product: v.product,
      name: v.name || "",
      brand: v.brand || "",
      pack: v.pack === "" || v.pack == null ? "" : String(v.pack),
      unit: normUnit(v.unit) || p.unit,
      notes: v.notes || "",
    })),
    versions: sortedVers,
    prices: sortedPrices,
  };
}

export function productShape(d: ProductDraft): {
  empty: boolean;
  rec: Omit<Product, "updated"> & { updated: number };
  variations: Variation[];
  versions: Version[];
  prices: PriceRow[];
} {
  const pUnit = normUnit(d.unit) || "piece";
  const variations: Variation[] = d.variations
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
  const vids = new Set(variations.map((v) => v.id));

  const versions: Version[] = d.versions
    .filter((v) => String(v.label || "").trim() || dateOr(v.date))
    .map((v) => ({
      id: v.id,
      product: d.id,
      label: String(v.label || "").trim(),
      date: dateOr(v.date),
      notes: String(v.notes || "").trim(),
    }));
  const rids = new Set(versions.map((v) => v.id));

  const prices: PriceRow[] = d.prices
    .filter(
      (r) =>
        vids.has(r.variation) &&
        String(r.market || "").trim() &&
        numOrEmpty(r.price) !== "" &&
        numOrEmpty(r.pack) !== "",
    )
    .map((r) => ({
      id: r.id,
      product: d.id,
      variation: r.variation,
      version: rids.has(r.version) ? r.version : "",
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
    best: vids.has(d.best) ? d.best : "",
    updated: 0,
  };
  const empty =
    !rec.name &&
    !rec.category &&
    !rec.notes &&
    !rec.link &&
    !variations.length &&
    !versions.length &&
    !prices.length;
  return { empty, rec, variations, versions, prices };
}

export function draftPool(d: ProductDraft): ProductPool {
  const s = productShape(d);
  return {
    product: { ...s.rec, updated: "" },
    variations: s.variations,
    versions: s.versions,
    prices: s.prices,
  };
}

export function commitProduct(s: AppState, d: ProductDraft): void {
  const shaped = productShape(d);
  const id = shaped.rec.id;
  const cur = productById(s, id);
  const rec: Product = {
    ...shaped.rec,
    updated: today(),
    ...(cur?.archived ? { archived: cur.archived } : {}),
  };
  listCategory(s, rec.category, cur?.category);
  if (cur) Object.assign(cur, rec);
  else s.products.push(rec);
  s.variations = s.variations.filter((v) => v.product !== id).concat(shaped.variations);
  s.versions = s.versions.filter((v) => v.product !== id).concat(shaped.versions);
  s.prices = s.prices.filter((r) => r.product !== id).concat(shaped.prices);
  sweepRefs(s);
}

export function deleteProductFromState(s: AppState, id: string): void {
  s.products = s.products.filter((x) => x.id !== id);
  s.variations = s.variations.filter((v) => v.product !== id);
  s.versions = s.versions.filter((v) => v.product !== id);
  s.prices = s.prices.filter((r) => r.product !== id);
  for (const b of s.baskets) {
    b.items = b.items.filter((it) => it.product !== id);
  }
  sweepRefs(s);
}

export type BasketItemDraft = {
  id: string;
  product: string;
  amount: string;
  variation: string;
};

export type BasketDraft = {
  id: string;
  name: string;
  days: string;
  store: string;
  notes: string;
  items: BasketItemDraft[];
};

export function blankBasket(): BasketDraft {
  return { id: uid(), name: "", days: "7", store: "", notes: "", items: [] };
}

export function basketToDraft(s: AppState, id: string): BasketDraft {
  const b = basketById(s, id);
  if (!b) return blankBasket();
  return {
    id: b.id,
    name: b.name || "",
    days: String(b.days ?? 7),
    store: b.store || "",
    notes: b.notes || "",
    items: (b.items || []).map((it, idx) => ({
      id: `${b.id}-${idx}-${it.product}`,
      product: it.product,
      amount: it.amount === "" || it.amount == null ? "" : String(it.amount),
      variation: it.variation || "",
    })),
  };
}

export type BasketShapeRow = {
  src: number;
  product: string;
  amount: number | "";
  variation: string;
};

export function basketShape(s: AppState, d: BasketDraft) {
  const items: BasketItem[] = [];
  const rows: BasketShapeRow[] = [];
  d.items.forEach((it, idx) => {
    if (!it.product || !productById(s, it.product)) return;
    const row: BasketShapeRow = {
      src: idx,
      product: it.product,
      amount: numOrEmpty(it.amount),
      variation: it.variation && variationById(s, it.variation) ? it.variation : "",
    };
    rows.push(row);
    items.push({ product: row.product, amount: row.amount, variation: row.variation });
  });
  const rec = {
    id: d.id,
    name: String(d.name || "").trim(),
    days: Math.max(1, parseInt(String(d.days || 7), 10) || 7),
    store: String(d.store || ""),
    notes: String(d.notes || "").trim(),
    updated: 0,
  };
  return { empty: !rec.name && !items.length && !rec.notes, rec, items, rows };
}

export function commitBasket(s: AppState, d: BasketDraft): void {
  const shaped = basketShape(s, d);
  const cur = basketById(s, shaped.rec.id);
  const rec: Basket = {
    ...shaped.rec,
    items: shaped.items,
    updated: today(),
    ...(cur?.archived ? { archived: cur.archived } : {}),
  };
  if (cur) Object.assign(cur, rec);
  else s.baskets.push(rec);
}

export function deleteBasketFromState(s: AppState, id: string): void {
  s.baskets = s.baskets.filter((x) => x.id !== id);
}

export type EntryDraft = {
  id: string;
  date: string;
  store: string;
  product: string;
  name: string;
  category: string;
  qty: string;
  amount: string;
  notes: string;
};

export function blankEntry(): EntryDraft {
  return {
    id: uid(),
    date: today(),
    store: "",
    product: "",
    name: "",
    category: "",
    qty: "1",
    amount: "",
    notes: "",
  };
}

export function entryToDraft(s: AppState, id: string): EntryDraft {
  const e = entryById(s, id);
  if (!e) return blankEntry();
  return {
    id: e.id,
    date: e.date || today(),
    store: e.store || "",
    product: e.product || "",
    name: e.name || "",
    category: e.category || "",
    qty: e.qty === "" || e.qty == null ? "" : String(e.qty),
    amount: e.amount === "" || e.amount == null ? "" : String(e.amount),
    notes: e.notes || "",
  };
}

export function entryShape(d: EntryDraft): { rec: Entry } {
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

export function commitEntry(s: AppState, d: EntryDraft): void {
  const shaped = entryShape(d);
  const cur = entryById(s, shaped.rec.id);
  listCategory(s, shaped.rec.category, cur?.category);
  if (cur) Object.assign(cur, shaped.rec);
  else s.entries.push(shaped.rec);
}

export function deleteEntryFromState(s: AppState, id: string): void {
  s.entries = s.entries.filter((x) => x.id !== id);
}
