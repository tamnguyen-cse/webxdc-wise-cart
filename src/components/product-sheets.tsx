import { useMemo, useState } from "react";

import { ExternalLinkIcon, StarIcon, UndoIcon } from "@/components/icons";
import { Banner, Hint } from "@/components/ui";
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
import { type AppCtx, type Nav } from "@/lib/nav";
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
import {
  BlockTitle,
  ChoicePopover,
  CloseIcon,
  EditorPage,
  FIELD,
  GlassSelect,
  Pill,
  RecordPage,
  Row,
  Rows,
  TitleField,
  confirmDelete,
} from "@/ui";

const NONE = "__none__";
const SHORT_UNITS = UNITS.map((u) => ({ value: u, label: unitLabel(u) }));
const FULL_UNITS = UNITS.map((u) => ({ value: u, label: `${unitLabel(u)} (${UNIT_FULL[u]})` }));

/** Confirm deleting or archiving a product. */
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
    `${plural(vars, "variation")}, ${plural(ps, "price")}` +
    (used.length ? ` and ${plural(used.length, "basket line")} go with it.` : " go with it.") +
    (bought ? " Logged purchases stay, unlinked." : "");

  const picked = await confirmDelete({
    name: p.name || "this product",
    canArchive: !p.archived,
    uses: uses || undefined,
    detail,
  });
  if (!picked) return;
  if (picked === "archive") {
    ctx.change((draft) => {
      const target = productById(draft, id);
      if (target) target.archived = today();
    });
    onDone?.();
    ctx.notify("Product archived");
  } else {
    ctx.change((draft) => deleteProductFromState(draft, id));
    onDone?.();
    ctx.notify("Product deleted");
  }
}

function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "link";
  }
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

export function ProductViewSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  if (nav?.kind !== "product") return null;
  const product: Product | undefined = productById(ctx.data, nav.id);
  const pool = poolOf(ctx.data, product);
  if (!product || !pool) return null;

  const pick = bestPickOf(pool);
  const ranked = rankOf(pool);
  const newestId = basisVersionsOf(pool)[0]?.id ?? "";
  const versions = versionsSorted(versionsOf(ctx.data, product.id));
  const prices = pricesOf(ctx.data, product.id).toSorted(
    (a, b) =>
      dateOr(b.date).localeCompare(dateOr(a.date)) ||
      String(a.market || "").localeCompare(String(b.market || "")),
  );
  const storeCount = new Set(prices.map((r) => r.market).filter(Boolean)).size;
  const close = () => ctx.go(null);

  const restore = () => {
    ctx.change((draft) => {
      const target = productById(draft, product.id);
      if (target) delete target.archived;
    });
    ctx.notify("Product restored");
  };

  return (
    <RecordPage
      crumb={product.archived ? "Products / Archive" : "Products"}
      title={product.name || "Untitled product"}
      onDelete={() => void runDeleteProduct(ctx, product.id, close)}
      onClose={close}
      {...(product.archived
        ? { onRestore: restore }
        : {
            onEdit: () => ctx.go({ kind: "product-edit", id: product.id, fromView: true }),
          })}
    >
      {product.archived && (
        <Banner>
          <Pill colour="gray">{`Archived ${product.archived}`}</Pill> Hidden from lists and new use.
          Restore it to edit or use it again.
        </Banner>
      )}

      <Rows>
        <Row label="Category">
          {product.category ? (
            <Pill colour={catColour(ctx.data, product.category)}>{product.category}</Pill>
          ) : (
            ""
          )}
        </Row>
        <Row label="Unit">
          {unitLabel(product.unit)} ({perUnit(product.unit, ctx.curPick, ctx.fx)})
        </Row>
        <Row label="Usually bought">
          {toNum(product.amount) > 0 ? packText(product.amount, product.unit) : ""}
        </Row>
        <Row label="Prices">
          {prices.length
            ? `${plural(variationsOf(ctx.data, product.id).length, "variation")} · ${plural(prices.length, "price")} · ${plural(storeCount, "store")}`
            : ""}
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
              {linkHost(product.link)}
            </a>
          </Row>
        )}
        <Row label="Updated">{product.updated || ""}</Row>
      </Rows>

      <BlockTitle>What to buy</BlockTitle>
      <PickBanner pool={pool} ctx={ctx} />

      {ranked.length > 0 && (
        <>
          <BlockTitle>{`Variations (${ranked.length})`}</BlockTitle>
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
                        {isPick && !pick.isCheapest && <Pill colour="blue">pinned</Pill>}
                        {r.offer.version !== newestId && <Pill colour="gray">older version</Pill>}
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
          <BlockTitle>Versions</BlockTitle>
          <Rows>
            {versions.map((v, i) => (
              <div
                key={v.id}
                className="flex items-center justify-between gap-3 border-b border-black/5 py-2.5 last:border-b-0 dark:border-white/10"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium">{v.label || "Version"}</span>
                    {i === 0 && <Pill colour="blue">newest</Pill>}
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

      <BlockTitle>{prices.length ? `Prices (${prices.length})` : "Prices"}</BlockTitle>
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
          className={`${FIELD} flex-1`}
        />
        <button
          type="button"
          onClick={onCommit}
          className="h-10 shrink-0 rounded-xl bg-current/10 px-3 text-sm font-medium"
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
        className="h-10 shrink-0 rounded-full bg-current/8 px-3.5 text-sm font-medium"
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
        {linkHost(link)}
      </a>
      <button
        type="button"
        onClick={onStartEdit}
        className="h-8 rounded-full bg-current/8 px-3 text-xs font-medium"
      >
        Change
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
    <div className="flex flex-col gap-2 rounded-2xl bg-white p-3 shadow-xs dark:bg-neutral-900">
      <div className="flex items-center gap-2">
        <input
          aria-label="Variation name"
          type="text"
          value={v.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="Pack name (e.g. Pirkka 1 l)"
          className={`${FIELD} flex-1`}
        />
        <button
          type="button"
          aria-label={`Remove ${v.name || "variation"}`}
          onClick={onRemove}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-current/8 [&_svg]:size-4"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Brand"
          type="text"
          value={v.brand}
          onChange={(e) => onChange({ brand: e.target.value })}
          placeholder="Brand"
          className={`${FIELD} min-w-28 flex-1`}
        />
        <input
          aria-label="Pack size"
          type="text"
          inputMode="decimal"
          value={v.pack}
          onChange={(e) => onChange({ pack: e.target.value })}
          placeholder="1"
          className={`${FIELD} w-20 text-right tabular-nums`}
        />
        <GlassSelect
          label="Pack unit"
          value={v.unit}
          onValueChange={(val) => onChange({ unit: (normUnit(val) || "piece") as Unit })}
          options={SHORT_UNITS}
          className="w-24"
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
    <div className="flex flex-col gap-2 rounded-2xl bg-white p-3 shadow-xs dark:bg-neutral-900">
      <div className="flex items-center gap-2">
        <input
          aria-label="Version label"
          type="text"
          value={v.label}
          onChange={(e) => onChange({ label: e.target.value })}
          placeholder="e.g. 2026 recipe"
          className={`${FIELD} flex-1`}
        />
        {isNewest && <Pill colour="blue">newest</Pill>}
        <button
          type="button"
          aria-label={`Remove ${v.label || "version"}`}
          onClick={onRemove}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-current/8 [&_svg]:size-4"
        >
          <CloseIcon />
        </button>
      </div>
      <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-2">
        <input
          aria-label="Version date"
          type="date"
          value={v.date}
          onChange={(e) => onChange({ date: e.target.value })}
          className={FIELD}
        />
        <input
          aria-label="What changed"
          type="text"
          value={v.notes}
          onChange={(e) => onChange({ notes: e.target.value })}
          placeholder="What changed"
          className={FIELD}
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
    <div className="flex flex-col gap-2 rounded-2xl bg-white p-3 shadow-xs dark:bg-neutral-900">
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
          className="grid size-10 shrink-0 place-items-center rounded-full bg-current/8 [&_svg]:size-4"
        >
          <CloseIcon />
        </button>
      </div>

      <GlassSelect
        label="Variation"
        value={r.variation || NONE}
        onValueChange={(val) => onPickVariation(!val || val === NONE ? "" : val)}
        options={varOpts}
        className="w-full"
      />
      {hasVersions && (
        <GlassSelect
          label="Version"
          value={r.version || NONE}
          onValueChange={(val) => onChange({ version: !val || val === NONE ? "" : val })}
          options={verOpts}
          className="w-full"
        />
      )}

      <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-2">
        <input
          aria-label="Price date"
          type="date"
          value={r.date}
          onChange={(e) => onChange({ date: e.target.value })}
          className={FIELD}
        />
        <input
          aria-label="Store"
          type="text"
          list="wc-market-options"
          value={r.market}
          onChange={(e) => onChange({ market: e.target.value })}
          placeholder="Store"
          className={FIELD}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Pack amount"
          type="text"
          inputMode="decimal"
          value={r.pack}
          onChange={(e) => onChange({ pack: e.target.value })}
          placeholder="Pack"
          className={`${FIELD} w-20 text-right tabular-nums`}
        />
        <GlassSelect
          label="Price unit"
          value={r.unit}
          onValueChange={(val) => onChange({ unit: (normUnit(val) || "piece") as Unit })}
          options={SHORT_UNITS}
          className="w-24"
        />
        <div className="flex min-w-24 flex-1 items-center gap-1">
          <input
            aria-label="Paid in euro"
            type="text"
            inputMode="decimal"
            value={r.price}
            onChange={(e) => onChange({ price: e.target.value })}
            placeholder="0.00"
            className={`${FIELD} flex-1 text-right tabular-nums`}
          />
          <span className="shrink-0 text-sm text-neutral-500">€</span>
        </div>
      </div>

      <input
        aria-label="Price note"
        type="text"
        value={r.notes}
        onChange={(e) => onChange({ notes: e.target.value })}
        placeholder="Note (offer, club price…)"
        className={`${FIELD} w-full`}
      />
    </div>
  );
}

function ProductEditor({
  ctx,
  id,
  fromView,
}: {
  ctx: AppCtx;
  id: string | null;
  fromView: boolean;
}) {
  const [draft, setDraft] = useState<ProductDraft>(() => productToDraft(ctx.data, id ?? ""));
  const [stamp] = useState(() => JSON.stringify(productShape(draft)));
  const [editingLink, setEditingLink] = useState(false);
  const [linkInput, setLinkInput] = useState(draft.link);
  const [tried, setTried] = useState(false);

  const saved = id ? productById(ctx.data, id) : undefined;
  const effectiveLink = editingLink ? normalizeUrl(linkInput) : draft.link;
  const dirty = useMemo(
    () => JSON.stringify(productShape({ ...draft, link: effectiveLink })) !== stamp,
    [draft, effectiveLink, stamp],
  );
  const problem = !draft.name.trim() ? "Give the product a name first." : "";

  const pool = useMemo(() => draftPool(draft), [draft]);
  const pick = useMemo(() => bestPickOf(pool), [pool]);
  const catOptions = useMemo(() => {
    const names = categories(ctx.data);
    if (draft.category && !names.includes(draft.category)) names.push(draft.category);
    return [
      { value: NONE, label: "None", colour: "gray" as const },
      ...names.map((c) => ({ value: c, label: c, colour: catColour(ctx.data, c) })),
    ];
  }, [ctx.data, draft.category]);
  const useCatSelect = catOptions.length > 10;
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

  const onClose = () => {
    if (fromView && saved) ctx.go({ kind: "product", id: saved.id });
    else ctx.go(null);
  };

  const save = () => {
    setTried(true);
    if (problem) return;
    const finalDraft = { ...draft, link: effectiveLink };
    if (dirty) {
      ctx.change((state) => commitProduct(state, finalDraft));
      ctx.notify(saved ? "Product saved" : "Product added");
    }
    onClose();
  };

  const removeVariation = (vid: string) => {
    setDraft((prev) => ({
      ...prev,
      variations: prev.variations.filter((x) => x.id !== vid),
      prices: prev.prices.filter((r) => r.variation !== vid),
      best: prev.best === vid ? "" : prev.best,
    }));
  };

  const removeVersion = (rid: string) => {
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
    : [{ value: NONE, label: "— add a variation first —" }];
  const verSelectOpts = [
    { value: NONE, label: "— no version —" },
    ...versionsSorted(draft.versions).map((v) => ({
      value: v.id,
      label: (v.label.trim() || "version") + (dateOr(v.date) ? ` · ${dateOr(v.date)}` : ""),
    })),
  ];

  return (
    <EditorPage
      crumb={saved ? "Products / Edit" : "Products / New"}
      dirty={dirty}
      onSave={save}
      onClose={onClose}
    >
      <datalist id="wc-market-options">
        {storeOptions.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      <TitleField
        value={draft.name}
        placeholder="New product"
        error={tried && problem ? problem : undefined}
        onChange={(name) => setDraft((prev) => ({ ...prev, name }))}
      />

      <Rows>
        {!useCatSelect && (
          <Row label="Category">
            <ChoicePopover
              title="Category"
              value={draft.category || NONE}
              options={catOptions}
              onChange={(val) =>
                setDraft((prev) => ({ ...prev, category: val === NONE ? "" : val }))
              }
            />
          </Row>
        )}
        <Row label="Usually bought">
          <input
            aria-label="Usually bought"
            type="text"
            inputMode="decimal"
            value={draft.amount}
            onChange={(e) => setDraft((prev) => ({ ...prev, amount: e.target.value }))}
            placeholder="1"
            className={`${FIELD} w-28 text-right tabular-nums`}
          />
          <span className="shrink-0 text-sm text-neutral-500">{unitLabel(draft.unit)}</span>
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

      {useCatSelect && (
        <>
          <BlockTitle>Category</BlockTitle>
          <GlassSelect
            label="Category"
            search="Search categories…"
            value={draft.category || NONE}
            onValueChange={(val) =>
              setDraft((prev) => ({ ...prev, category: !val || val === NONE ? "" : val }))
            }
            options={catOptions.map((o) => ({ value: o.value, label: o.label }))}
            className="w-full"
          />
        </>
      )}

      <BlockTitle>Unit</BlockTitle>
      <GlassSelect
        label="Unit"
        value={draft.unit}
        onValueChange={(v) => setDraft((prev) => ({ ...prev, unit: normUnit(v) || "piece" }))}
        options={FULL_UNITS}
        className="w-full"
      />

      <BlockTitle>What to buy</BlockTitle>
      <PickBanner pool={pool} ctx={ctx} />

      <BlockTitle>Variations</BlockTitle>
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
              onRemove={() => removeVariation(v.id)}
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
        className="h-10 w-fit shrink-0 whitespace-nowrap rounded-full bg-current/8 px-4 text-sm font-medium"
      >
        + Add variation
      </button>

      <BlockTitle>Prices</BlockTitle>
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
        className="h-10 w-fit shrink-0 whitespace-nowrap rounded-full bg-current/8 px-4 text-sm font-medium"
      >
        + Add price
      </button>

      <BlockTitle>Versions</BlockTitle>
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
              onRemove={() => removeVersion(v.id)}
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
        className="h-10 w-fit shrink-0 whitespace-nowrap rounded-full bg-current/8 px-4 text-sm font-medium"
      >
        + Add version
      </button>

      <BlockTitle>Notes</BlockTitle>
      <textarea
        aria-label="Notes"
        rows={3}
        value={draft.notes}
        onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
        placeholder="Add notes…"
        className="w-full rounded-2xl bg-white p-4 outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[#3291FF] dark:bg-neutral-900"
      />
    </EditorPage>
  );
}

export function ProductEditSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  if (nav?.kind !== "product-edit") return null;
  return (
    <ProductEditor
      key={`${nav.id ?? "new"}-${nav.fromView}`}
      ctx={ctx}
      id={nav.id}
      fromView={nav.fromView}
    />
  );
}
