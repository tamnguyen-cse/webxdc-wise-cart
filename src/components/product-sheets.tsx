import { useMemo, useState } from "react";

import { ask, confirmArchive, confirmDelete } from "@/components/ask";
import { ExternalLinkIcon, StarIcon, UndoIcon } from "@/components/icons";
import { type MoreAction, RecordPage } from "@/components/record-page";
import { Sheet } from "@/components/sheet";
import { Banner, BlockTitle, Hint, Pill, Row, Rows, Select, fieldClass } from "@/components/ui";
import { basisVersionsOf, bestPickOf, offerFor, rankOf, unitPriceOf } from "@/lib/comparison";
import { money3, perUnit, unitText } from "@/lib/currency";
import {
  type PriceDraft,
  type Product,
  type ProductDraft,
  type ProductPool,
  type VariationDraft,
  type VersionDraft,
  catColour,
  categories,
  commitProduct,
  deleteProductFromState,
  draftPool,
  markets,
  poolOf,
  pricesOf,
  productById,
  productShape,
  productToDraft,
  variationsOf,
  versionsOf,
  versionsSorted,
} from "@/lib/model";
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import {
  UNITS,
  UNIT_FULL,
  type Unit,
  baseUnit,
  dateOr,
  normUnit,
  numOrEmpty,
  packText,
  plural,
  toNum,
  today,
  uid,
  unitLabel,
} from "@/lib/units";
import { GlassButton, GlassDialogClose, TINTED } from "@/ui";

const SHORT_UNITS = UNITS.map((u) => ({ value: u, label: unitLabel(u) }));
const FULL_UNITS = UNITS.map((u) => ({ value: u, label: `${unitLabel(u)} (${UNIT_FULL[u]})` }));

/** Confirm archiving a product and mark it archived. */
export async function runArchiveProduct(
  ctx: AppCtx,
  id: string,
  onDone?: () => void,
): Promise<void> {
  const p = productById(ctx.data, id);
  if (!p || p.archived) return;
  if (!(await confirmArchive(p.name || "this product"))) return;
  ctx.change((draft) => {
    const target = productById(draft, id);
    if (target) target.archived = today();
  });
  onDone?.();
  ctx.notify("Product archived");
}

/** Confirm deleting a product permanently and remove it from state. */
export async function runDeleteProduct(
  ctx: AppCtx,
  id: string,
  onDone?: () => void,
): Promise<void> {
  const p = productById(ctx.data, id);
  if (!p) return;
  const vars = variationsOf(ctx.data, id).length;
  const ps = pricesOf(ctx.data, id).length;
  const used = ctx.data.baskets.filter((b) => (b.items || []).some((it) => it.product === id));
  const bought = ctx.data.entries.filter((e) => e.product === id).length;
  const uses = [
    used.length ? plural(used.length, "basket") : "",
    bought ? plural(bought, "logged purchase") : "",
  ]
    .filter(Boolean)
    .join(" and ");
  const detail =
    (uses ? `Used by ${uses}. ` : "") +
    `${plural(vars, "variation")}, ${plural(ps, "price")}` +
    (used.length ? ` and ${plural(used.length, "basket line")} go with it.` : " go with it.") +
    (bought ? " Logged purchases stay, unlinked." : "");

  const ok = await confirmDelete(p.name || "this product", !!p.archived, detail);
  if (!ok) return;
  ctx.change((draft) => deleteProductFromState(draft, id));
  onDone?.();
  ctx.notify("Product deleted");
}

function PickBanner({ pool, ctx }: { pool: ProductPool; ctx: AppCtx }) {
  const pick = bestPickOf(pool);
  const unit = pool.product.unit;
  if (!pool.variations.length) {
    return (
      <Banner>
        No variations yet — add one row per pack you can buy (store brand, other brands, other
        sizes). Amounts are compared as {perUnit(unit, ctx.curPick, ctx.fx)}.
      </Banner>
    );
  }
  if (!pick) {
    return (
      <Banner>
        No comparable price yet. Prices compete within one unit family ({unitLabel(unit)} →{" "}
        {perUnit(unit, ctx.curPick, ctx.fx)}), so record each price with its pack size.
      </Banner>
    );
  }
  const row = pick.offer.row;
  const pin = pool.variations.find((v) => v.id === pool.product.best);
  return (
    <Banner>
      <p>
        Suggested buy: <strong>{pick.variation.name}</strong> —{" "}
        <strong>{unitText(pick.unitPrice, row.unit, ctx.curPick, ctx.fx)}</strong> for{" "}
        {packText(row.pack, row.unit)} at <strong>{row.market || "—"}</strong>
        {dateOr(row.date) ? ` (${dateOr(row.date)})` : ""}
      </p>
      {pick.compared > 1 &&
        pick.dearest &&
        pick.dearest.unitPrice !== null &&
        pick.dearest.unitPrice - pick.unitPrice > 1e-9 && (
          <p className="mt-1 text-xs text-neutral-500">
            Cheapest of {plural(pick.compared, "priced variation")} — dearest is{" "}
            {unitText(
              pick.dearest.unitPrice,
              pick.dearest.offer?.row.unit ?? row.unit,
              ctx.curPick,
              ctx.fx,
            )}{" "}
            ({pick.dearest.variation.name}).
          </p>
        )}
      {pick.pinned && pick.pinMissing && (
        <p className="mt-1 text-xs text-neutral-500">
          Pinned “{pin?.name || "variation"}” has no comparable price yet — showing cheapest.
        </p>
      )}
      {pick.pinned && !pick.isCheapest && pick.cheapest && pick.cheapest.unitPrice !== null && (
        <p className="mt-1 text-xs text-neutral-500">
          Pinned by you. Cheapest is <strong>{pick.cheapest.variation.name}</strong> at{" "}
          {unitText(
            pick.cheapest.unitPrice,
            pick.cheapest.offer?.row.unit ?? row.unit,
            ctx.curPick,
            ctx.fx,
          )}{" "}
          ({unitText(pick.unitPrice - pick.cheapest.unitPrice, row.unit, ctx.curPick, ctx.fx)}{" "}
          less).
        </p>
      )}
      {!pick.onNewest && (
        <p className="mt-1 text-xs text-neutral-500">
          Newest version has no price yet — showing the newest version with a price.
        </p>
      )}
    </Banner>
  );
}

/* The page stays open under its editor so Save or Cancel lands back on it. */
const productPageId = (n: Nav): string | null =>
  n?.kind === "product" ? n.id : n?.kind === "product-edit" && n.fromView ? n.id : null;

export function ProductViewSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const id = productPageId(nav);
  const product: Product | undefined = id ? productById(ctx.data, id) : undefined;
  const pool = poolOf(ctx.data, product);
  const pick = bestPickOf(pool);
  const ranked = pool ? rankOf(pool) : [];
  const newestId = pool ? (basisVersionsOf(pool)[0]?.id ?? "") : "";
  const versions = product ? versionsSorted(versionsOf(ctx.data, product.id)) : [];
  const prices = product
    ? pricesOf(ctx.data, product.id).toSorted(
        (a, b) =>
          dateOr(b.date).localeCompare(dateOr(a.date)) ||
          String(a.market || "").localeCompare(String(b.market || "")),
      )
    : [];
  const storeCount = new Set(prices.map((r) => r.market).filter(Boolean)).size;
  const close = () => ctx.go(null);

  const restore = () => {
    if (!product) return;
    ctx.change((draft) => {
      const target = productById(draft, product.id);
      if (target) delete target.archived;
    });
    ctx.notify("Product restored");
  };

  const main = !product ? null : product.archived ? (
    <GlassButton material="tinted" className={TINTED} onClick={restore}>
      Restore
    </GlassButton>
  ) : (
    <GlassButton
      material="tinted"
      className={TINTED}
      onClick={() => ctx.go({ kind: "product-edit", id: product.id, fromView: true })}
    >
      Edit
    </GlassButton>
  );

  const more: MoreAction[] = !product
    ? []
    : product.archived
      ? [
          {
            label: "Delete Forever",
            run: () => void runDeleteProduct(ctx, product.id, close),
            destructive: true,
          },
        ]
      : [
          { label: "Archive", run: () => void runArchiveProduct(ctx, product.id, close) },
          {
            label: "Delete",
            run: () => void runDeleteProduct(ctx, product.id, close),
            destructive: true,
          },
        ];

  return (
    <RecordPage
      open={!!product}
      crumb="Products"
      title={product?.name || "Untitled product"}
      main={main}
      more={more}
      onClose={close}
    >
      {product && pool && (
        <>
          {product.archived && (
            <Banner>
              <Pill text={`Archived ${product.archived}`} colour="gray" /> Hidden from lists and new
              use. Restore it to edit or use it again.
            </Banner>
          )}

          <Rows>
            <Row label="Category">
              {product.category ? (
                <Pill text={product.category} colour={catColour(ctx.data, product.category)} />
              ) : (
                <span className="opacity-45">None</span>
              )}
            </Row>
            <Row label="Unit">
              <span>
                {unitLabel(product.unit)} ({perUnit(product.unit, ctx.curPick, ctx.fx)})
              </span>
            </Row>
            <Row label="Usually bought">
              {toNum(product.amount) > 0 ? (
                <span>{packText(product.amount, product.unit)}</span>
              ) : (
                <span className="opacity-45">None</span>
              )}
            </Row>
            <Row label="Prices">
              {prices.length ? (
                <span>
                  {plural(variationsOf(ctx.data, product.id).length, "variation")} ·{" "}
                  {plural(prices.length, "price")} · {plural(storeCount, "store")}
                </span>
              ) : (
                <span className="opacity-45">None</span>
              )}
            </Row>
            {product.link && (
              <Row label="Link">
                <a
                  href={product.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#3291FF] hover:underline [&>svg]:size-3.5"
                >
                  <ExternalLinkIcon />
                  Open link
                </a>
              </Row>
            )}
            <Row label="Updated">
              <span>{product.updated || "—"}</span>
            </Row>
          </Rows>

          <BlockTitle hint={pick ? undefined : "nothing comparable yet"}>What to buy</BlockTitle>
          <PickBanner pool={pool} ctx={ctx} />

          {ranked.length > 0 && (
            <>
              <BlockTitle hint={plural(ranked.length, "pack")}>Variations</BlockTitle>
              <Rows>
                {ranked.map((r) => {
                  const v = r.variation;
                  const isPick = pick && pick.variation.id === v.id;
                  const isCheapest =
                    (isPick && pick.isCheapest) ||
                    (pick?.cheapest && pick.cheapest.variation.id === v.id);
                  return (
                    <div
                      key={v.id}
                      className="flex items-start justify-between gap-3 border-b border-black/5 py-2.5 last:border-b-0 dark:border-white/10"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">
                          {v.name || "(untitled)"}{" "}
                          {v.brand && <span className="text-neutral-500">({v.brand})</span>}
                        </p>
                        {r.offer ? (
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                            <span>
                              {packText(r.offer.row.pack, r.offer.row.unit)} at{" "}
                              {r.offer.row.market || "—"}
                              {dateOr(r.offer.row.date) ? `, ${dateOr(r.offer.row.date)}` : ""}
                            </span>
                            {isCheapest && (
                              <span
                                title="Cheapest"
                                className="inline-flex items-center text-amber-500 [&>svg]:size-3.5"
                              >
                                <StarIcon />
                              </span>
                            )}
                            {isPick && !pick.isCheapest && <Pill text="pinned" colour="blue" />}
                            {r.offer.version !== newestId && (
                              <Pill text="older version" colour="gray" />
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-neutral-500">No comparable price</p>
                        )}
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {r.offer && r.unitPrice !== null
                          ? unitText(r.unitPrice, r.offer.row.unit, ctx.curPick, ctx.fx)
                          : "—"}
                      </span>
                    </div>
                  );
                })}
              </Rows>
            </>
          )}

          {versions.length > 0 && (
            <>
              <BlockTitle hint="newest compared">Versions</BlockTitle>
              <Rows>
                {versions.map((v, i) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-3 border-b border-black/5 py-2.5 last:border-b-0 dark:border-white/10"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">{v.label || "Version"}</span>
                        {i === 0 && <Pill text="newest" colour="blue" />}
                      </div>
                      {v.notes && <p className="text-xs text-neutral-500">{v.notes}</p>}
                    </div>
                    <span className="shrink-0 text-xs text-neutral-500 tabular-nums">
                      {dateOr(v.date) || "no date"}
                    </span>
                  </div>
                ))}
              </Rows>
            </>
          )}

          <BlockTitle hint={prices.length ? "newest first" : "none yet"}>Prices</BlockTitle>
          {prices.length === 0 ? (
            <Hint>No prices recorded yet.</Hint>
          ) : (
            <Rows>
              {prices.map((r) => {
                const v = variationsOf(ctx.data, product.id).find((x) => x.id === r.variation);
                const ver = versionsOf(ctx.data, product.id).find((x) => x.id === r.version);
                const up = unitPriceOf(r);
                const bits = [
                  v?.name || "(variation removed)",
                  `${packText(r.pack, r.unit)} for ${money3(r.price, ctx.curPick, ctx.fx)}`,
                ];
                if (ver) bits.push(ver.label || "version");
                if (r.notes) bits.push(r.notes);
                return (
                  <div
                    key={r.id}
                    className="flex items-start justify-between gap-3 border-b border-black/5 py-2.5 last:border-b-0 dark:border-white/10"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">
                        {dateOr(r.date) || "no date"} · {r.market || "no store"}
                      </p>
                      <p className="text-xs text-neutral-500">{bits.join(" · ")}</p>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {up === null ? "—" : unitText(up, r.unit, ctx.curPick, ctx.fx)}
                    </span>
                  </div>
                );
              })}
            </Rows>
          )}

          {product.notes && (
            <>
              <BlockTitle>Notes</BlockTitle>
              <p className="px-1 whitespace-pre-line">{product.notes}</p>
            </>
          )}
        </>
      )}
    </RecordPage>
  );
}

function normalizeUrl(raw: string): string {
  const v = raw.trim();
  return v && !/^https?:\/\//i.test(v) ? `https://${v}` : v;
}

function LinkField({
  link,
  editing,
  input,
  onStartEdit,
  onCancelEdit,
  onInput,
  onCommit,
  onClear,
}: {
  link: string;
  editing: boolean;
  input: string;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onInput: (val: string) => void;
  onCommit: () => void;
  onClear: () => void;
}) {
  if (editing) {
    return (
      <div className="flex w-full items-center gap-1.5">
        <input
          aria-label="Product link"
          type="url"
          value={input}
          onChange={(e) => onInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onCommit();
            } else if (e.key === "Escape") {
              e.stopPropagation();
              onCancelEdit();
            }
          }}
          placeholder="https://…"
          className={`${fieldClass} flex-1`}
        />
        <button
          type="button"
          onClick={onCommit}
          className="h-10 rounded-xl bg-current/10 px-3 text-sm font-medium"
        >
          Set
        </button>
      </div>
    );
  }
  if (!link) {
    return (
      <button
        type="button"
        onClick={onStartEdit}
        className="h-9 rounded-full bg-current/8 px-3.5 text-sm font-medium"
      >
        + Add link
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-sm font-medium text-[#3291FF] hover:underline [&>svg]:size-3.5"
      >
        <ExternalLinkIcon />
        Link
      </a>
      <button
        type="button"
        onClick={onStartEdit}
        className="h-8 rounded-full bg-current/8 px-3 text-xs font-medium"
      >
        Edit
      </button>
      <button
        type="button"
        onClick={onClear}
        className="h-8 rounded-full bg-current/8 px-3 text-xs font-medium text-red-600 dark:text-red-400"
      >
        Remove
      </button>
    </div>
  );
}

function VariationCard({
  v,
  pool,
  bestId,
  cheapestId,
  ctx,
  onChange,
  onPin,
  onRemove,
}: {
  v: VariationDraft;
  pool: ProductPool;
  bestId: string;
  cheapestId: string;
  ctx: AppCtx;
  onChange: (patch: Partial<VariationDraft>) => void;
  onPin: (id: string) => void;
  onRemove: () => void;
}) {
  const offer = offerFor(pool, v.id, "");
  const pinned = bestId === v.id;
  const cheapest = !pinned && cheapestId === v.id;

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-current/5 p-3">
      <div className="flex items-center gap-2">
        <input
          aria-label="Variation name"
          type="text"
          value={v.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="Pack name (e.g. Pirkka 1 l)"
          className={`${fieldClass} flex-1`}
        />
        <button
          type="button"
          aria-label={`Remove ${v.name || "variation"}`}
          onClick={onRemove}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-current/8 text-sm"
        >
          ✕
        </button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_5rem_4.75rem] gap-2">
        <input
          aria-label="Brand"
          type="text"
          value={v.brand}
          onChange={(e) => onChange({ brand: e.target.value })}
          placeholder="Brand"
          className={fieldClass}
        />
        <input
          aria-label="Pack size"
          type="number"
          step="any"
          min="0"
          value={v.pack}
          onChange={(e) => onChange({ pack: e.target.value })}
          placeholder="1"
          className={`${fieldClass} text-right tabular-nums`}
        />
        <Select
          label="Pack unit"
          value={v.unit}
          onChange={(val) => onChange({ unit: (normUnit(val) || "piece") as Unit })}
          options={SHORT_UNITS}
          className="w-full"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-neutral-500">
          {offer
            ? `${unitText(offer.unitPrice, offer.row.unit, ctx.curPick, ctx.fx)} · ${offer.row.market || "—"}`
            : "No price yet"}
        </span>
        <div className="flex items-center gap-1.5">
          {cheapest && (
            <span className="inline-flex items-center gap-1 font-medium text-amber-500 [&>svg]:size-3.5">
              <StarIcon />
              Cheapest
            </span>
          )}
          {pinned ? (
            <button
              type="button"
              onClick={() => onPin("")}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-[#3291FF]/15 px-3 font-medium text-[#3291FF] [&>svg]:size-3.5"
            >
              <UndoIcon />
              Auto
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onPin(v.id)}
              className="h-8 rounded-full bg-current/8 px-3 font-medium"
            >
              Pin
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function VersionCard({
  v,
  isNewest,
  onChange,
  onRemove,
}: {
  v: VersionDraft;
  isNewest: boolean;
  onChange: (patch: Partial<VersionDraft>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-current/5 p-3">
      <div className="flex items-center gap-2">
        <input
          aria-label="Version label"
          type="text"
          value={v.label}
          onChange={(e) => onChange({ label: e.target.value })}
          placeholder="e.g. 2026 recipe"
          className={`${fieldClass} flex-1`}
        />
        {isNewest && <Pill text="newest" colour="blue" />}
        <button
          type="button"
          aria-label={`Remove ${v.label || "version"}`}
          onClick={onRemove}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-current/8 text-sm"
        >
          ✕
        </button>
      </div>
      <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] gap-2">
        <input
          aria-label="Version date"
          type="date"
          value={v.date}
          onChange={(e) => onChange({ date: e.target.value })}
          className={fieldClass}
        />
        <input
          aria-label="What changed"
          type="text"
          value={v.notes}
          onChange={(e) => onChange({ notes: e.target.value })}
          placeholder="What changed"
          className={fieldClass}
        />
      </div>
    </div>
  );
}

function PriceCard({
  r,
  fam,
  varOpts,
  verOpts,
  hasVersions,
  ctx,
  onChange,
  onPickVariation,
  onRemove,
}: {
  r: PriceDraft;
  fam: "kg" | "l" | "piece";
  varOpts: { value: string; label: string }[];
  verOpts: { value: string; label: string }[];
  hasVersions: boolean;
  ctx: AppCtx;
  onChange: (patch: Partial<PriceDraft>) => void;
  onPickVariation: (vid: string) => void;
  onRemove: () => void;
}) {
  const up = unitPriceOf(r);
  const off = up !== null && baseUnit(r.unit) !== fam;

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-current/5 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tabular-nums">
          {up === null ? (
            <span className="text-neutral-500">Receipt</span>
          ) : (
            <span
              className={
                off
                  ? "text-orange-600 dark:text-orange-400"
                  : "text-emerald-700 dark:text-emerald-400"
              }
            >
              {unitText(up, r.unit, ctx.curPick, ctx.fx)}
              {off ? " ≠ unit mismatch" : ""}
            </span>
          )}
        </span>
        <button
          type="button"
          aria-label="Remove price"
          onClick={onRemove}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-current/8 text-xs"
        >
          ✕
        </button>
      </div>

      <Select
        label="Variation"
        value={r.variation}
        onChange={onPickVariation}
        options={varOpts}
        className="w-full"
      />
      {hasVersions && (
        <Select
          label="Version"
          value={r.version}
          onChange={(version) => onChange({ version })}
          options={verOpts}
          className="w-full"
        />
      )}

      <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] gap-2">
        <input
          aria-label="Price date"
          type="date"
          value={r.date}
          onChange={(e) => onChange({ date: e.target.value })}
          className={fieldClass}
        />
        <input
          aria-label="Store"
          type="text"
          list="wc-market-options"
          value={r.market}
          onChange={(e) => onChange({ market: e.target.value })}
          placeholder="Store"
          className={fieldClass}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_4.75rem_minmax(0,1fr)] gap-2">
        <input
          aria-label="Pack amount"
          type="number"
          step="any"
          min="0"
          value={r.pack}
          onChange={(e) => onChange({ pack: e.target.value })}
          placeholder="Pack"
          className={`${fieldClass} text-right tabular-nums`}
        />
        <Select
          label="Price unit"
          value={r.unit}
          onChange={(val) => onChange({ unit: (normUnit(val) || "piece") as Unit })}
          options={SHORT_UNITS}
          className="w-full"
        />
        <input
          aria-label="Paid in euro"
          type="number"
          step="0.01"
          min="0"
          value={r.price}
          onChange={(e) => onChange({ price: e.target.value })}
          placeholder="€ 0.00"
          className={`${fieldClass} text-right tabular-nums`}
        />
      </div>

      <input
        aria-label="Price note"
        type="text"
        value={r.notes}
        onChange={(e) => onChange({ notes: e.target.value })}
        placeholder="Note (offer, club price…)"
        className={`${fieldClass} w-full`}
      />
    </div>
  );
}

export function ProductEditSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "product-edit" ? n : null));
  const [forNav, setForNav] = useState(value);
  const [draft, setDraft] = useState<ProductDraft>(() => productToDraft(ctx.data, value?.id ?? ""));
  const [stamp, setStamp] = useState(() => JSON.stringify(productShape(draft)));
  const [editingLink, setEditingLink] = useState(false);
  const [linkInput, setLinkInput] = useState(draft.link);
  const [tried, setTried] = useState(false);

  if (value !== forNav) {
    const fresh = productToDraft(ctx.data, value?.id ?? "");
    setForNav(value);
    setDraft(fresh);
    setStamp(JSON.stringify(productShape(fresh)));
    setEditingLink(false);
    setLinkInput(fresh.link);
    setTried(false);
  }

  const saved = value?.id ? productById(ctx.data, value.id) : undefined;
  const effectiveLink = editingLink ? normalizeUrl(linkInput) : draft.link;
  const dirty = useMemo(
    () => JSON.stringify(productShape({ ...draft, link: effectiveLink })) !== stamp,
    [draft, effectiveLink, stamp],
  );
  const problem = !draft.name.trim() ? "Give the product a name first." : "";

  const pool = useMemo(() => draftPool(draft), [draft]);
  const pick = useMemo(() => bestPickOf(pool), [pool]);
  const cats = useMemo(() => categories(ctx.data), [ctx.data]);
  const storeOptions = useMemo(() => markets(ctx.data), [ctx.data]);
  const newestVersionId = useMemo(
    () => versionsSorted(draft.versions)[0]?.id ?? "",
    [draft.versions],
  );
  const fam = baseUnit(draft.unit);
  const hasMismatch = draft.prices.some((r) => {
    const up = unitPriceOf(r);
    return up !== null && baseUnit(r.unit) !== fam;
  });

  const save = () => {
    setTried(true);
    if (problem) throw new Error(problem);
    const finalDraft = { ...draft, link: effectiveLink };
    if (JSON.stringify(productShape(finalDraft)) !== stamp) {
      ctx.change((state) => commitProduct(state, finalDraft));
      ctx.notify(saved ? "Product saved" : "Product added");
    }
  };

  const onClose = () => {
    if (value?.fromView && saved) ctx.go({ kind: "product", id: saved.id });
    else ctx.go(null);
  };

  const removeVariation = async (vid: string) => {
    const v = draft.variations.find((x) => x.id === vid);
    if (!v) return;
    const n = draft.prices.filter((r) => r.variation === vid).length;
    if (n > 0) {
      const ok = await ask(
        `Remove “${v.name.trim() || "this variation"}”?`,
        `${plural(n, "price")} recorded for it go too.`,
        "Remove",
      );
      if (!ok) return;
    }
    setDraft((prev) => ({
      ...prev,
      variations: prev.variations.filter((x) => x.id !== vid),
      prices: prev.prices.filter((r) => r.variation !== vid),
      best: prev.best === vid ? "" : prev.best,
    }));
  };

  const removeVersion = async (rid: string) => {
    const v = draft.versions.find((x) => x.id === rid);
    if (!v) return;
    const n = draft.prices.filter((r) => r.version === rid).length;
    if (n > 0) {
      const ok = await ask(
        `Remove version “${v.label.trim() || dateOr(v.date) || "this version"}”?`,
        `Its ${plural(n, "price")} stay on “no version”.`,
        "Remove",
      );
      if (!ok) return;
    }
    setDraft((prev) => ({
      ...prev,
      versions: prev.versions.filter((x) => x.id !== rid),
      prices: prev.prices.map((r) => (r.version === rid ? { ...r, version: "" } : r)),
    }));
  };

  const varSelectOpts = draft.variations.some((v) => v.name.trim())
    ? draft.variations
        .filter((v) => v.name.trim())
        .map((v) => ({
          value: v.id,
          label:
            v.name.trim() + (numOrEmpty(v.pack) !== "" ? ` (${packText(v.pack, v.unit)})` : ""),
        }))
    : [{ value: "", label: "— add a variation first —" }];
  const verSelectOpts = [
    { value: "", label: "— no version —" },
    ...versionsSorted(draft.versions).map((v) => ({
      value: v.id,
      label: (v.label.trim() || "version") + (dateOr(v.date) ? ` · ${dateOr(v.date)}` : ""),
    })),
  ];

  return (
    <Sheet
      open={open}
      dirty={dirty}
      title={saved ? "Edit Product" : "New Product"}
      onClose={onClose}
      footer={
        <>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassDialogClose variant="solid" value="save" action={save}>
            Save
          </GlassDialogClose>
        </>
      }
    >
      <datalist id="wc-cat-options">
        {cats.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="wc-market-options">
        {storeOptions.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      <input
        aria-label="Product name"
        type="text"
        value={draft.name}
        onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
        placeholder="Product name (e.g. Oat milk)"
        className={`${fieldClass} h-12 w-full text-[17px] font-semibold`}
      />

      <Rows>
        <Row label="Category">
          <input
            aria-label="Category"
            type="text"
            list="wc-cat-options"
            value={draft.category}
            onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
            placeholder="e.g. Dairy"
            className={`${fieldClass} w-44 text-right`}
          />
        </Row>
        <Row label="Unit">
          <Select
            label="Unit"
            value={draft.unit}
            onChange={(v) => setDraft((prev) => ({ ...prev, unit: normUnit(v) || "piece" }))}
            options={FULL_UNITS}
            className="w-44"
          />
        </Row>
        <Row label="Usually bought">
          <input
            aria-label="Usually bought"
            type="number"
            step="any"
            min="0"
            value={draft.amount}
            onChange={(e) => setDraft((prev) => ({ ...prev, amount: e.target.value }))}
            placeholder="1"
            className={`${fieldClass} w-28 text-right tabular-nums`}
          />
        </Row>
        <Row label="Link">
          <LinkField
            link={draft.link}
            editing={editingLink}
            input={linkInput}
            onStartEdit={() => {
              setLinkInput(draft.link);
              setEditingLink(true);
            }}
            onCancelEdit={() => {
              setLinkInput(draft.link);
              setEditingLink(false);
            }}
            onInput={setLinkInput}
            onCommit={() => {
              const next = normalizeUrl(linkInput);
              setDraft((prev) => ({ ...prev, link: next }));
              setLinkInput(next);
              setEditingLink(false);
            }}
            onClear={() => {
              setDraft((prev) => ({ ...prev, link: "" }));
              setLinkInput("");
            }}
          />
        </Row>
      </Rows>

      <BlockTitle>What to buy</BlockTitle>
      <PickBanner pool={pool} ctx={ctx} />

      <BlockTitle hint="one row per buyable pack">Variations</BlockTitle>
      {draft.variations.length === 0 ? (
        <Hint>None yet — add store brands, other brands, or pack sizes to compare.</Hint>
      ) : (
        <div className="flex flex-col gap-2">
          {draft.variations.map((v) => (
            <VariationCard
              key={v.id}
              v={v}
              pool={pool}
              bestId={draft.best}
              cheapestId={pick?.variation.id ?? ""}
              ctx={ctx}
              onChange={(patch) =>
                setDraft((prev) => ({
                  ...prev,
                  variations: prev.variations.map((x) => (x.id === v.id ? { ...x, ...patch } : x)),
                }))
              }
              onPin={(best) => setDraft((prev) => ({ ...prev, best }))}
              onRemove={() => void removeVariation(v.id)}
            />
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() =>
          setDraft((prev) => ({
            ...prev,
            variations: [
              ...prev.variations,
              {
                id: uid(),
                product: prev.id,
                name: "",
                brand: "",
                pack: "",
                unit: normUnit(prev.unit) || "piece",
                notes: "",
              },
            ],
          }))
        }
        className="h-10 w-fit rounded-full bg-current/8 px-4 text-sm font-medium"
      >
        + Add variation
      </button>

      <BlockTitle hint="receipts, newest first">Prices</BlockTitle>
      {draft.prices.length === 0 ? (
        <Hint>No prices yet — record pack, store, date, and euro price.</Hint>
      ) : (
        <div className="flex flex-col gap-2">
          {draft.prices.map((r) => (
            <PriceCard
              key={r.id}
              r={r}
              fam={fam}
              varOpts={varSelectOpts}
              verOpts={verSelectOpts}
              hasVersions={draft.versions.length > 0}
              ctx={ctx}
              onChange={(patch) =>
                setDraft((prev) => ({
                  ...prev,
                  prices: prev.prices.map((x) => (x.id === r.id ? { ...x, ...patch } : x)),
                }))
              }
              onPickVariation={(val) =>
                setDraft((prev) => {
                  const chosen = prev.variations.find((v) => v.id === val);
                  return {
                    ...prev,
                    prices: prev.prices.map((x) =>
                      x.id === r.id
                        ? {
                            ...x,
                            variation: val,
                            ...(chosen && numOrEmpty(x.pack) === ""
                              ? { pack: chosen.pack, unit: chosen.unit }
                              : {}),
                          }
                        : x,
                    ),
                  };
                })
              }
              onRemove={() =>
                setDraft((prev) => ({
                  ...prev,
                  prices: prev.prices.filter((x) => x.id !== r.id),
                }))
              }
            />
          ))}
          {hasMismatch && (
            <Hint warn>
              “≠” marks a price in a different unit family from {unitLabel(draft.unit)}; it is kept
              but excluded from unit comparison.
            </Hint>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={() =>
          setDraft((prev) => {
            const v = prev.variations.find((x) => x.name.trim()) || null;
            const vers = versionsSorted(prev.versions);
            return {
              ...prev,
              prices: [
                {
                  id: uid(),
                  product: prev.id,
                  variation: v ? v.id : "",
                  version: vers[0]?.id ?? "",
                  market: markets(ctx.data)[0] || "",
                  date: today(),
                  price: "",
                  pack: v ? v.pack : prev.amount,
                  unit: v ? v.unit : normUnit(prev.unit) || "piece",
                  notes: "",
                },
                ...prev.prices,
              ],
            };
          })
        }
        className="h-10 w-fit rounded-full bg-current/8 px-4 text-sm font-medium"
      >
        + Add price
      </button>

      <BlockTitle hint="reformulations or pack changes">Versions</BlockTitle>
      {draft.versions.length > 0 && (
        <div className="flex flex-col gap-2">
          {draft.versions.map((v) => (
            <VersionCard
              key={v.id}
              v={v}
              isNewest={v.id === newestVersionId}
              onChange={(patch) =>
                setDraft((prev) => ({
                  ...prev,
                  versions: prev.versions.map((x) => (x.id === v.id ? { ...x, ...patch } : x)),
                }))
              }
              onRemove={() => void removeVersion(v.id)}
            />
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() =>
          setDraft((prev) => ({
            ...prev,
            versions: [
              { id: uid(), product: prev.id, label: "", date: today(), notes: "" },
              ...prev.versions,
            ],
          }))
        }
        className="h-10 w-fit rounded-full bg-current/8 px-4 text-sm font-medium"
      >
        + Add version
      </button>

      <BlockTitle>Notes</BlockTitle>
      <textarea
        aria-label="Notes"
        rows={3}
        value={draft.notes}
        onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
        placeholder="Brand notes, what to check next time…"
        className={`${fieldClass} h-auto w-full py-2`}
      />

      {tried && problem && (
        <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {problem}
        </p>
      )}
    </Sheet>
  );
}
