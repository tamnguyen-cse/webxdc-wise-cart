import { describe, expect, it } from "vitest";

import { bestPickOf, estimateOfBasket, offerFor, unitPriceOf } from "@/lib/comparison";
import { FX_SOURCES, loadFx, money, money3, perUnit, shownCur, unitText } from "@/lib/currency";
import {
  COLOURS,
  STORAGE_KEY,
  basketToDraft,
  catColour,
  catNames,
  categories,
  commitBasket,
  commitEntry,
  commitProduct,
  deleteProductFromState,
  entryName,
  hashColour,
  isData,
  listCategory,
  loadState,
  markets,
  normalize,
  poolOf,
  productById,
  productShape,
  upgrade,
} from "@/lib/model";
import { entryTotal, groupSum, planVsActual, purchaseHistoryDays } from "@/lib/stats";
import { normUnit, packText, plural, toBase } from "@/lib/units";

const FIXTURE = {
  products: [
    {
      id: "p-oat",
      name: "Oat milk",
      category: "Dairy alternatives",
      unit: "l",
      amount: 1,
      notes: "Example row.",
      link: "",
      best: "",
      updated: "2026-09-22",
    },
    {
      id: "p-eggs",
      name: "Eggs, free range",
      category: "Dairy & eggs",
      unit: "piece",
      amount: 10,
      notes: "Example row.",
      link: "",
      best: "",
      updated: "2026-09-22",
    },
    {
      id: "p-coffee",
      name: "Ground coffee",
      category: "Coffee & tea",
      unit: "kg",
      amount: 0.5,
      notes: "Example row.",
      link: "",
      best: "",
      updated: "2026-09-21",
    },
  ],
  variations: [
    {
      id: "v-oat-pirkka",
      product: "p-oat",
      name: "Pirkka oat drink 1 l",
      brand: "Pirkka",
      pack: 1,
      unit: "l",
      notes: "",
    },
    {
      id: "v-oat-kotimaista",
      product: "p-oat",
      name: "Kotimaista oat drink 1 l",
      brand: "Kotimaista",
      pack: 1,
      unit: "l",
      notes: "",
    },
    {
      id: "v-oat-oatly",
      product: "p-oat",
      name: "Oatly Barista 1 l",
      brand: "Oatly",
      pack: 1,
      unit: "l",
      notes: "",
    },
    {
      id: "v-eggs-kotimaista",
      product: "p-eggs",
      name: "Kotimaista free range 10",
      brand: "Kotimaista",
      pack: 10,
      unit: "piece",
      notes: "",
    },
    {
      id: "v-eggs-pirkka",
      product: "p-eggs",
      name: "Pirkka free range 10",
      brand: "Pirkka",
      pack: 10,
      unit: "piece",
      notes: "",
    },
    {
      id: "v-eggs-freeway",
      product: "p-eggs",
      name: "Freeway eggs 10",
      brand: "Freeway",
      pack: 10,
      unit: "piece",
      notes: "",
    },
    {
      id: "v-cof-juhla",
      product: "p-coffee",
      name: "Juhla Mokka 500 g",
      brand: "Paulig",
      pack: 0.5,
      unit: "kg",
      notes: "",
    },
    {
      id: "v-cof-pirkka",
      product: "p-coffee",
      name: "Pirkka Fairtrade 500 g",
      brand: "Pirkka",
      pack: 0.5,
      unit: "kg",
      notes: "",
    },
    {
      id: "v-cof-xtra",
      product: "p-coffee",
      name: "Xtra ground coffee 500 g",
      brand: "Xtra",
      pack: 0.5,
      unit: "kg",
      notes: "",
    },
  ],
  versions: [
    {
      id: "ve-oat-2025",
      product: "p-oat",
      label: "1 l carton (2025)",
      date: "2025-01-15",
      notes: "",
    },
    { id: "ve-oat-2026", product: "p-oat", label: "2026 recipe", date: "2026-03-01", notes: "" },
    {
      id: "ve-cof-2025",
      product: "p-coffee",
      label: "Ground, 500 g bag",
      date: "2025-06-01",
      notes: "",
    },
    { id: "ve-cof-2026", product: "p-coffee", label: "2026 roast", date: "2026-01-20", notes: "" },
  ],
  prices: [
    {
      id: "r1",
      product: "p-oat",
      variation: "v-oat-pirkka",
      version: "ve-oat-2026",
      market: "Lidl",
      date: "2026-09-22",
      price: 1.19,
      pack: 1,
      unit: "l",
      notes: "",
    },
    {
      id: "r2",
      product: "p-oat",
      variation: "v-oat-pirkka",
      version: "ve-oat-2026",
      market: "K-Citymarket",
      date: "2026-09-20",
      price: 1.35,
      pack: 1,
      unit: "l",
      notes: "",
    },
    {
      id: "r3",
      product: "p-oat",
      variation: "v-oat-pirkka",
      version: "ve-oat-2025",
      market: "Lidl",
      date: "2026-02-10",
      price: 1.25,
      pack: 1,
      unit: "l",
      notes: "",
    },
    {
      id: "r4",
      product: "p-oat",
      variation: "v-oat-kotimaista",
      version: "ve-oat-2026",
      market: "Prisma",
      date: "2026-09-21",
      price: 1.29,
      pack: 1,
      unit: "l",
      notes: "",
    },
    {
      id: "r5",
      product: "p-oat",
      variation: "v-oat-oatly",
      version: "ve-oat-2026",
      market: "K-Citymarket",
      date: "2026-09-20",
      price: 2.49,
      pack: 1,
      unit: "l",
      notes: "",
    },
    {
      id: "r6",
      product: "p-eggs",
      variation: "v-eggs-freeway",
      version: "",
      market: "Lidl",
      date: "2026-09-22",
      price: 2.99,
      pack: 10,
      unit: "piece",
      notes: "",
    },
    {
      id: "r7",
      product: "p-eggs",
      variation: "v-eggs-kotimaista",
      version: "",
      market: "Prisma",
      date: "2026-09-21",
      price: 3.29,
      pack: 10,
      unit: "piece",
      notes: "",
    },
    {
      id: "r8",
      product: "p-eggs",
      variation: "v-eggs-kotimaista",
      version: "",
      market: "Prisma",
      date: "2026-08-21",
      price: 2.99,
      pack: 10,
      unit: "piece",
      notes: "",
    },
    {
      id: "r9",
      product: "p-eggs",
      variation: "v-eggs-pirkka",
      version: "",
      market: "K-Citymarket",
      date: "2026-09-20",
      price: 3.49,
      pack: 10,
      unit: "piece",
      notes: "",
    },
    {
      id: "r10",
      product: "p-coffee",
      variation: "v-cof-xtra",
      version: "ve-cof-2026",
      market: "Prisma",
      date: "2026-09-21",
      price: 5.49,
      pack: 0.5,
      unit: "kg",
      notes: "",
    },
    {
      id: "r11",
      product: "p-coffee",
      variation: "v-cof-pirkka",
      version: "ve-cof-2026",
      market: "K-Citymarket",
      date: "2026-09-20",
      price: 5.99,
      pack: 0.5,
      unit: "kg",
      notes: "",
    },
    {
      id: "r12",
      product: "p-coffee",
      variation: "v-cof-juhla",
      version: "ve-cof-2026",
      market: "K-Citymarket",
      date: "2026-09-20",
      price: 7.49,
      pack: 0.5,
      unit: "kg",
      notes: "",
    },
  ],
  baskets: [
    {
      id: "b-weekly",
      name: "Weekly basics",
      days: 7,
      store: "",
      notes: "",
      items: [
        { product: "p-oat", amount: 4, variation: "" },
        { product: "p-eggs", amount: 12, variation: "" },
        { product: "p-coffee", amount: 0.75, variation: "" },
      ],
      updated: "2026-09-22",
    },
  ],
  entries: [
    {
      id: "e1",
      date: "2026-10-08",
      store: "Lidl",
      product: "p-oat",
      name: "",
      category: "",
      qty: 2,
      amount: 2.38,
      notes: "",
    },
    {
      id: "e2",
      date: "2026-10-08",
      store: "Lidl",
      product: "p-eggs",
      name: "",
      category: "",
      qty: 1,
      amount: 2.99,
      notes: "",
    },
    {
      id: "e3",
      date: "2026-10-05",
      store: "Prisma",
      product: "p-coffee",
      name: "",
      category: "",
      qty: 1,
      amount: 5.49,
      notes: "",
    },
    {
      id: "e4",
      date: "2026-10-04",
      store: "K-Citymarket",
      product: "",
      name: "Dishwasher tablets",
      category: "Household",
      qty: 1,
      amount: 8.9,
      notes: "",
    },
    {
      id: "e5",
      date: "2026-10-01",
      store: "Lidl",
      product: "p-oat",
      name: "",
      category: "",
      qty: 1,
      amount: 1.19,
      notes: "",
    },
    {
      id: "e6",
      date: "2026-09-28",
      store: "Prisma",
      product: "p-eggs",
      name: "",
      category: "",
      qty: 1,
      amount: 3.29,
      notes: "",
    },
  ],
};

describe("units and formatting", () => {
  it("normalizes aliases and parses Finnish comma decimals", () => {
    expect(normUnit("KPL")).toBe("piece");
    expect(normUnit("kilograms")).toBe("kg");
    expect(toBase(500, "g")).toBe(0.5);
    expect(toBase("1,5", "kg")).toBe(1.5);
    expect(toBase("", "kg")).toBeNull();
    expect(packText(10, "piece")).toBe("10 pc");
    expect(plural(1, "entry")).toBe("1 entry");
    expect(plural(2, "entry")).toBe("2 entries");
    expect(plural(2, "day")).toBe("2 days");
  });

  it("computes unit prices", () => {
    expect(unitPriceOf({ price: 1.19, pack: 1, unit: "l" })).toBeCloseTo(1.19, 3);
    expect(unitPriceOf({ price: 2.99, pack: 10, unit: "piece" })).toBeCloseTo(0.299, 3);
    expect(unitPriceOf({ price: 5.49, pack: 0.5, unit: "kg" })).toBeCloseTo(10.98, 3);
    expect(unitPriceOf({ price: 1.19, pack: "", unit: "l" })).toBeNull();
    expect(unitPriceOf({ price: "", pack: 1, unit: "l" })).toBeNull();
  });
});

describe("comparison and baskets", () => {
  it("picks the cheapest variation on the newest version", () => {
    const state = upgrade(FIXTURE);
    const oatPool = poolOf(state, productById(state, "p-oat"));
    const oat = bestPickOf(oatPool);
    expect(oat?.variation.id).toBe("v-oat-pirkka");
    expect(oat?.unitPrice).toBeCloseTo(1.19, 3);
    expect(oat?.offer.row.market).toBe("Lidl");
    expect(oat?.onNewest).toBe(true);
    expect(oat?.compared).toBe(3);
    expect(oat?.dearest?.unitPrice).toBeCloseTo(2.49, 3);
    expect(oatPool && offerFor(oatPool, "v-oat-pirkka", "K-Citymarket")?.unitPrice).toBeCloseTo(
      1.35,
      3,
    );
    expect(oatPool && offerFor(oatPool, "v-oat-pirkka", "Prisma")).toBeNull();
    expect(oatPool && offerFor(oatPool, "v-oat-pirkka")?.version).toBe("ve-oat-2026");

    const eggsPool = poolOf(state, productById(state, "p-eggs"));
    const eggs = bestPickOf(eggsPool);
    expect(eggs?.variation.id).toBe("v-eggs-freeway");
    expect(eggs?.unitPrice).toBeCloseTo(0.299, 3);
    expect(eggsPool && offerFor(eggsPool, "v-eggs-kotimaista", "Prisma")?.unitPrice).toBeCloseTo(
      0.329,
      3,
    );
  });

  it("ignores different unit families and falls back across empty versions", () => {
    const state = upgrade(FIXTURE);
    state.prices.push({
      id: "tmp-ml",
      product: "p-coffee",
      variation: "v-cof-xtra",
      version: "ve-cof-2026",
      market: "Lidl",
      date: "2026-09-22",
      price: 1,
      pack: 500,
      unit: "ml",
      notes: "",
    });
    const coffee = bestPickOf(poolOf(state, productById(state, "p-coffee")));
    expect(coffee?.unitPrice).toBeCloseTo(10.98, 3);
    expect(coffee?.offer.row.id).toBe("r10");

    state.versions.push({
      id: "ve-eggs-2026",
      product: "p-eggs",
      label: "2026 pack",
      date: "2026-05-01",
      notes: "",
    });
    const eggs = bestPickOf(poolOf(state, productById(state, "p-eggs")));
    expect(eggs?.unitPrice).toBeCloseTo(0.299, 3);
    expect(eggs?.onNewest).toBe(false);
  });

  it("respects pinned variations and estimates baskets across stores", () => {
    const state = upgrade(FIXTURE);
    const est = estimateOfBasket(state, basketToDraft(state, "b-weekly"));
    expect(est.rows).toHaveLength(3);
    expect(est.total).toBeCloseTo(16.583, 3);
    expect(est.packsCost).toBeCloseTo(21.72, 2);
    expect(est.perDay).toBeCloseTo(2.369, 3);
    expect(est.stores.map((s) => s.market)).toEqual(["Lidl", "Prisma", "K-Citymarket"]);
    expect(est.stores[0].here).toBe(2);
    expect(est.stores[0].away).toBe(1);
    expect(est.rows[1].packs).toBe(2);

    const storeEst = estimateOfBasket(state, {
      id: "b-store",
      name: "Lidl only",
      days: "7",
      store: "Lidl",
      notes: "",
      items: [
        { id: "1", product: "p-oat", amount: "2", variation: "" },
        { id: "2", product: "p-coffee", amount: "0.5", variation: "" },
      ],
    });
    expect(storeEst.total).toBeCloseTo(2 * 1.19 + 0.5 * 10.98, 3);
    expect(storeEst.rows[1].elsewhere).toBe(true);
  });
});

describe("state, migrations, drafts, and currency", () => {
  it("cleans drafts and commits/deletes cleanly", () => {
    const shaped = productShape({
      id: "d1",
      name: "  Test  ",
      category: "",
      unit: "kg",
      amount: "1,5",
      notes: "",
      link: "",
      best: "v1",
      variations: [
        {
          id: "v1",
          product: "d1",
          name: "  Real pack  ",
          brand: "",
          pack: "1",
          unit: "kg",
          notes: "",
        },
        { id: "v2", product: "d1", name: "   ", brand: "", pack: "", unit: "kg", notes: "" },
      ],
      versions: [
        { id: "x1", product: "d1", label: "v1", date: "2026-01-01", notes: "" },
        { id: "x2", product: "d1", label: "", date: "", notes: "" },
      ],
      prices: [
        {
          id: "r1",
          product: "d1",
          variation: "v1",
          version: "x1",
          market: " Lidl ",
          date: "2026-09-22",
          price: "2,50",
          pack: "1",
          unit: "kg",
          notes: "",
        },
        {
          id: "r2",
          product: "d1",
          variation: "v1",
          version: "x1",
          market: "",
          date: "",
          price: "9",
          pack: "1",
          unit: "kg",
          notes: "",
        },
        {
          id: "r3",
          product: "d1",
          variation: "v2",
          version: "",
          market: "Lidl",
          date: "",
          price: "1",
          pack: "1",
          unit: "kg",
          notes: "",
        },
      ],
    });
    expect(shaped.variations).toHaveLength(1);
    expect(shaped.versions).toHaveLength(1);
    expect(shaped.prices).toHaveLength(1);
    expect(shaped.rec.name).toBe("Test");
    expect(shaped.rec.amount).toBe(1.5);
    expect(shaped.prices[0].price).toBe(2.5);
    expect(shaped.prices[0].market).toBe("Lidl");

    const state = upgrade(FIXTURE);
    commitProduct(state, {
      id: "p-rice",
      name: "Rice",
      category: "Grains",
      unit: "kg",
      amount: "1",
      notes: "",
      link: "",
      best: "",
      variations: [
        {
          id: "vr-new",
          product: "p-rice",
          name: "Basmati 1 kg",
          brand: "",
          pack: "1",
          unit: "kg",
          notes: "",
        },
      ],
      versions: [],
      prices: [
        {
          id: "pr-new",
          product: "p-rice",
          variation: "vr-new",
          version: "",
          market: "Prisma",
          date: "2026-09-22",
          price: "2.49",
          pack: "1",
          unit: "kg",
          notes: "",
        },
      ],
    });
    expect(productById(state, "p-rice")?.name).toBe("Rice");
    expect(catNames(state)).toContain("Grains");

    deleteProductFromState(state, "p-eggs");
    expect(productById(state, "p-eggs")).toBeUndefined();
    expect(state.baskets[0].items.some((i) => i.product === "p-eggs")).toBe(false);
    expect(state.entries.some((e) => e.id === "e2" && e.product === "")).toBe(true);
  });

  it("migrates categories once and normalizes legacy backups", () => {
    const state = upgrade(FIXTURE);
    expect(state["_settingsV"]).toBe(1);
    expect(catNames(state)).toEqual([
      "Coffee & tea",
      "Dairy & eggs",
      "Dairy alternatives",
      "Household",
    ]);
    expect(state.settings.categories.every((t) => t.color === hashColour(t.name))).toBe(true);
    expect(categories(state)).toEqual(catNames(state));
    expect(markets(state)).toEqual(["K-Citymarket", "Lidl", "Prisma"]);

    const emptied = upgrade({
      products: [{ id: "a", name: "A", category: "Snacks" }],
      prices: [],
      entries: [],
      settings: { categories: [] },
      _settingsV: 1,
    });
    expect(emptied.settings.categories).toEqual([]);

    const normed = normalize({
      products: [{ id: "a", name: "n", unit: "kg" }],
      variations: [{ id: "v", product: "a", pack: 1 }],
      prices: [{ id: "r", product: "a", variation: "v", market: " Lidl ", price: 3, pack: 1 }],
      settings: {
        categories: [
          { name: " X ", color: "nope" },
          { name: "x", color: "red" },
        ],
      },
    });
    expect(normed.variations[0].unit).toBe("kg");
    expect(normed.prices[0].unit).toBe("kg");
    expect(normed.settings.categories).toEqual([{ name: "X", color: "gray" }]);
    expect(COLOURS).toHaveLength(12);

    listCategory(state, "Bakery", "");
    expect(catNames(state)).toContain("Bakery");
    expect(catColour(state, "Bakery")).toBe(hashColour("Bakery"));
    expect(isData(FIXTURE)).toBe(true);
  });

  it("throws on unreadable localStorage so damaged data is never overwritten", () => {
    const map = new Map<string, string>([[STORAGE_KEY, "{bad"]]);
    const storage = { getItem: (k: string) => map.get(k) ?? null };
    expect(() => loadState(storage, FIXTURE)).toThrow();
  });

  it("handles currency conversion, FX caching, and stats", () => {
    expect(shownCur("USD", null)).toBe("EUR");
    const fx = {
      rates: { USD: 1.1, VND: 29000 },
      date: "2026-10-10",
      source: "test",
      fetched: new Date().toISOString(),
    };
    expect(shownCur("USD", fx)).toBe("USD");
    expect(money(10, "USD", fx)).toBe("$11.00");
    expect(money3(0.299, "USD", fx)).toBe("$0.329");
    expect(perUnit("piece", "USD", fx)).toBe("$/pc");
    expect(unitText(0.299, "piece", "VND", fx)).toBe("₫8,671/pc");

    expect(loadFx({ getItem: () => "{bad" })).toBeNull();
    expect(loadFx({ getItem: () => JSON.stringify({ rates: { USD: 1.1 } }) })).toBeNull();
    expect(
      FX_SOURCES[0].read({
        result: "success",
        time_last_update_unix: 1791590400,
        rates: { USD: 1.12, VND: 28993 },
      }),
    ).toEqual({ USD: 1.12, VND: 28993, date: "2026-10-10" });
    expect(FX_SOURCES[1].read({ date: "2026-10-09", eur: { usd: 1.1238, vnd: 29034.5 } })).toEqual({
      USD: 1.1238,
      VND: 29034.5,
      date: "2026-10-09",
    });

    const state = upgrade(FIXTURE);
    expect(entryTotal(state.entries)).toBeCloseTo(24.24, 2);
    expect(entryName(state, state.entries[0])).toBe("Oat milk");
    expect(groupSum(state.entries, (e) => e.store)[0].label).toBe("K-Citymarket");
    const pva = planVsActual(state, "");
    expect(pva[0].linked).toBe(5);
    expect(Object.keys(purchaseHistoryDays(state))).toContain("2026-10-08");

    commitBasket(state, { id: "b2", name: "Trip", days: "3", store: "", notes: "", items: [] });
    commitEntry(state, {
      id: "e-new",
      date: "2026-10-09",
      store: "Lidl",
      product: "",
      name: "Bread",
      category: "Bakery",
      qty: "1",
      amount: "2.5",
      notes: "",
    });
    expect(state.baskets).toHaveLength(2);
    expect(state.entries).toHaveLength(7);
  });
});
