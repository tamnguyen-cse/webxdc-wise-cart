import {
  type AppState,
  type BasketDraft,
  type BasketShapeRow,
  type PriceRow,
  type Product,
  type ProductPool,
  type Variation,
  basketShape,
  markets,
  poolOf,
  productById,
  variationById,
  versionsSorted,
} from "@/lib/model";
import { baseUnit, dateOr, toBase, toNum, unitScale } from "@/lib/units";

/* The comparison basis is the unit price, and the only version that competes is the newest one:
   once a product is reformulated, an old price is history, not an option. Older versions are
   walked only as a fallback, so a product whose newest version has no prices yet still gets a
   suggestion (marked "older version"). A price whose unit is a different family never takes part.
   Within a store, only the latest observation counts; between stores the cheapest wins. */

export type Offer = {
  row: PriceRow;
  unitPrice: number;
  version: string;
};

export type RankedVariation = {
  variation: Variation;
  offer: Offer | null;
  unitPrice: number | null;
};

export type BestPick = {
  variation: Variation;
  offer: Offer;
  unitPrice: number;
  pinned: boolean;
  pinMissing: boolean;
  isCheapest: boolean;
  cheapest: RankedVariation | null;
  dearest: RankedVariation | null;
  compared: number;
  onNewest: boolean;
};

export function unitPriceOf(row: {
  pack: number | string;
  unit: string;
  price: number | string;
}): number | null {
  const b = toBase(row.pack, row.unit);
  const price = toNum(row.price);
  if (b === null || !(b > 0) || !(price > 0)) return null;
  return price / b;
}

export function basisVersionsOf(pool: ProductPool): { id: string; label: string; date: string }[] {
  const list = versionsSorted(pool.versions).map((v) => ({
    id: v.id,
    label: v.label || "version",
    date: dateOr(v.date),
  }));
  if (pool.prices.some((r) => !r.version)) list.push({ id: "", label: "no version", date: "" });
  return list;
}

export function offerFor(pool: ProductPool, variationId: string, market = ""): Offer | null {
  const fam = baseUnit(pool.product.unit);
  const basis = basisVersionsOf(pool);
  for (const basisVer of basis) {
    const latest: Record<string, Offer> = {};
    for (const r of pool.prices) {
      if (r.variation !== variationId || (r.version || "") !== basisVer.id) continue;
      if (market && (r.market || "") !== market) continue;
      const up = unitPriceOf(r);
      if (up == null || baseUnit(r.unit) !== fam) continue;
      const key = r.market || "";
      const cur = latest[key];
      if (!cur || dateOr(r.date) >= dateOr(cur.row.date)) {
        latest[key] = { row: r, unitPrice: up, version: basisVer.id };
      }
    }
    let best: Offer | null = null;
    for (const k of Object.keys(latest)) {
      if (!best || latest[k].unitPrice < best.unitPrice - 1e-9) best = latest[k];
    }
    if (best) return best;
  }
  return null;
}

export function rankOf(pool: ProductPool, market = ""): RankedVariation[] {
  return pool.variations
    .map((v) => {
      const offer = offerFor(pool, v.id, market);
      return { variation: v, offer, unitPrice: offer ? offer.unitPrice : null };
    })
    .toSorted(
      (a, b) =>
        (a.unitPrice == null ? 1 : 0) - (b.unitPrice == null ? 1 : 0) ||
        (a.unitPrice || 0) - (b.unitPrice || 0) ||
        String(a.variation.name || "").localeCompare(String(b.variation.name || "")),
    );
}

export function bestPickOf(pool: ProductPool | null, market = ""): BestPick | null {
  if (!pool || !pool.variations.length) return null;
  const ranked = rankOf(pool, market);
  const priced = ranked.filter((r) => r.unitPrice != null);
  const cheapest = priced[0] || null;
  const pinnedRow = pool.product.best
    ? ranked.find((r) => r.variation.id === pool.product.best) || null
    : null;
  const pick = pinnedRow && pinnedRow.unitPrice != null ? pinnedRow : cheapest;
  if (!pick || !pick.offer || pick.unitPrice == null) return null;
  const newest = basisVersionsOf(pool)[0];
  return {
    variation: pick.variation,
    offer: pick.offer,
    unitPrice: pick.unitPrice,
    pinned: !!pinnedRow,
    pinMissing: !!pinnedRow && pinnedRow.unitPrice == null,
    isCheapest: !!cheapest && cheapest.variation.id === pick.variation.id,
    cheapest,
    dearest: priced.length ? priced[priced.length - 1] : null,
    compared: priced.length,
    onNewest: !newest || pick.offer.version === newest.id,
  };
}

export function bestUnitPrice(s: AppState, p: Product): number | null {
  const pick = bestPickOf(poolOf(s, p));
  return pick ? pick.unitPrice : null;
}

export type EstimateLine = {
  i: number;
  product: Product;
  need: number;
  needBase: number;
  pinned: boolean;
  pinMissing: boolean;
  variation: Variation | null;
  offer: Offer | null;
  unitPrice: number | null;
  market: string;
  onNewest: boolean;
  cost: number;
  packs: number;
  packsCost: number;
  mixCost: number | null;
  elsewhere: boolean;
};

export type StoreEstimate = {
  market: string;
  total: number;
  here: number;
  away: number;
};

export type BasketEstimate = {
  rows: EstimateLine[];
  days: number;
  chosen: string;
  total: number;
  mixTotal: number;
  packsCost: number;
  missing: number;
  perDay: number;
  stores: StoreEstimate[];
};

export function estimateFromShape(
  s: AppState,
  shaped: { rec: { days: number; store: string }; rows: BasketShapeRow[] },
): BasketEstimate {
  const days = shaped.rec.days;
  const chosen = shaped.rec.store;
  const rows: EstimateLine[] = [];
  let total = 0;
  let mixTotal = 0;
  let packsCost = 0;
  let missing = 0;

  for (const it of shaped.rows) {
    const p = productById(s, it.product);
    if (!p) continue;
    const pool = poolOf(s, p);
    if (!pool) continue;
    const need = toNum(it.amount) || 0;
    const needBase = need * unitScale(p.unit);
    const pinned = it.variation ? variationById(s, it.variation) || null : null;
    const own = pinned ? offerFor(pool, pinned.id, "") : null;
    const mix = own && pinned ? { variation: pinned, offer: own } : bestPickOf(pool, "");
    const atStore = chosen
      ? pinned
        ? (() => {
            const o = offerFor(pool, pinned.id, chosen);
            return o ? { variation: pinned, offer: o } : null;
          })()
        : bestPickOf(pool, chosen)
      : null;
    const use = atStore && atStore.offer ? atStore : mix;
    const newest = basisVersionsOf(pool)[0];
    const row: EstimateLine = {
      i: it.src,
      product: p,
      need,
      needBase,
      pinned: !!pinned,
      pinMissing: !!pinned && !own,
      variation: use ? use.variation : null,
      offer: use && use.offer ? use.offer : null,
      unitPrice: use && use.offer ? use.offer.unitPrice : null,
      market: use && use.offer ? use.offer.row.market : "",
      onNewest: !!(use && use.offer) && (!newest || use.offer.version === newest.id),
      cost: 0,
      packs: 0,
      packsCost: 0,
      mixCost: null,
      elsewhere: !!chosen && !atStore,
    };
    if (row.offer && row.unitPrice != null) {
      const packBase = toBase(row.offer.row.pack, row.offer.row.unit);
      row.cost = row.unitPrice * needBase;
      row.packs =
        needBase > 0 && packBase && packBase > 0 ? Math.ceil(needBase / packBase - 1e-9) : 0;
      row.packsCost = row.packs * (toNum(row.offer.row.price) || 0);
    }
    row.mixCost = mix && mix.offer ? mix.offer.unitPrice * needBase : null;
    if (row.mixCost != null) mixTotal += row.mixCost;
    if (row.offer) {
      total += row.cost;
      packsCost += row.packsCost;
    } else {
      missing++;
    }
    rows.push(row);
  }

  const stores: StoreEstimate[] = markets(s)
    .map((m) => {
      let t = 0;
      let here = 0;
      let away = 0;
      for (const r of rows) {
        const pool = poolOf(s, r.product);
        const o = pool
          ? r.pinned && r.variation
            ? (() => {
                const off = offerFor(pool, r.variation.id, m);
                return off ? { offer: off, unitPrice: off.unitPrice } : null;
              })()
            : bestPickOf(pool, m)
          : null;
        if (o && o.offer) {
          t += o.unitPrice * r.needBase;
          here++;
        } else {
          t += r.mixCost || 0;
          away++;
        }
      }
      return { market: m, total: t, here, away };
    })
    .toSorted((a, b) => a.total - b.total);

  return {
    rows,
    days,
    chosen,
    total,
    mixTotal,
    packsCost,
    missing,
    perDay: total / days,
    stores,
  };
}

export function estimateOfBasket(s: AppState, d: BasketDraft): BasketEstimate {
  return estimateFromShape(s, basketShape(s, d));
}
