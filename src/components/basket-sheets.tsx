import { useMemo, useState } from "react";

import { StarIcon } from "@/components/icons";
import { Banner, Hint } from "@/components/ui";
import { type BasketEstimate, type EstimateLine, estimateOfBasket } from "@/lib/comparison";
import { money, unitText } from "@/lib/currency";
import {
  type BasketDraft,
  type BasketItemDraft,
  basketById,
  basketShape,
  basketToDraft,
  commitBasket,
  deleteBasketFromState,
  markets,
  productById,
  productOptionName,
  sortedProducts,
  variationsOf,
} from "@/lib/model";
import { type AppCtx, type Nav } from "@/lib/nav";
import { packText, plural, today, uid, unitLabel } from "@/lib/units";
import {
  BlockTitle,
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

/** Confirm deleting or archiving a basket. */
export async function runDeleteBasket(ctx: AppCtx, id: string, onDone?: () => void): Promise<void> {
  const b = basketById(ctx.data, id);
  if (!b) return;
  const picked = await confirmDelete({
    name: b.name || "this basket",
    canArchive: !b.archived,
    detail: "The products and prices behind it stay.",
  });
  if (!picked) return;
  if (picked === "archive") {
    ctx.change((draft) => {
      const target = basketById(draft, id);
      if (target) target.archived = today();
    });
    onDone?.();
    ctx.notify("Basket archived");
  } else {
    ctx.change((draft) => deleteBasketFromState(draft, id));
    onDone?.();
    ctx.notify("Basket deleted");
  }
}

function BasketEstimateBlock({ est, ctx }: { est: BasketEstimate; ctx: AppCtx }) {
  const away = est.rows.filter((r) => r.elsewhere);
  return (
    <div className="flex flex-col gap-3">
      <Rows>
        <Row label={`For ${plural(est.days, "day")}`}>
          <strong className="tabular-nums">{money(est.total, ctx.curPick, ctx.fx)}</strong>
        </Row>
        <Row label="Per day">
          <span className="tabular-nums">{money(est.perDay, ctx.curPick, ctx.fx)}</span>
        </Row>
        <Row label="≈ Per 30 days">
          <span className="tabular-nums">{money(est.perDay * 30, ctx.curPick, ctx.fx)}</span>
        </Row>
        <Row label="In whole packs">
          <span className="tabular-nums">{money(est.packsCost, ctx.curPick, ctx.fx)}</span>
        </Row>
      </Rows>

      <Hint>
        “Worth” values the exact amount at unit prices; “whole packs” rounds up to packs sold at the
        till.
      </Hint>

      {est.missing > 0 && (
        <Hint warn>
          {plural(est.missing, "line")} without a usable price:{" "}
          {est.rows
            .filter((r) => !r.offer)
            .map((r) => r.product.name || "Untitled")
            .join(", ")}
        </Hint>
      )}

      {est.chosen && away.length > 0 && (
        <Hint>
          {est.chosen} has no price for {plural(away.length, "line")} (
          {away.map((r) => r.product.name || "Untitled").join(", ")}); priced at cheapest store.
        </Hint>
      )}

      <BlockTitle>{est.chosen ? `At ${est.chosen}` : "Cost per store"}</BlockTitle>
      {est.stores.length === 0 ? (
        <Hint>No store has a price for these products yet.</Hint>
      ) : (
        <Rows>
          {est.stores.map((st, k) => (
            <div
              key={st.market}
              className="flex items-center justify-between gap-3 border-b border-black/5 py-2.5 last:border-b-0 dark:border-white/10"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium">{st.market}</span>
                  {st.market === est.chosen ? (
                    <Pill colour="blue">chosen</Pill>
                  ) : k === 0 ? (
                    <span
                      title="Cheapest store"
                      className="inline-flex items-center text-amber-500 [&>svg]:size-3.5"
                    >
                      <StarIcon />
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-neutral-500">
                  {st.here} of {est.rows.length} here
                  {st.away ? ` · ${st.away} elsewhere` : ""}
                </p>
              </div>
              <span className="shrink-0 font-semibold tabular-nums">
                {money(st.total, ctx.curPick, ctx.fx)}
              </span>
            </div>
          ))}
          {est.stores.length > 1 && (
            <div className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="font-semibold">Each line at its cheapest store</p>
                <p className="text-xs text-neutral-500">
                  {est.stores[0].total - est.mixTotal > 0.005
                    ? `Saves ${money(est.stores[0].total - est.mixTotal, ctx.curPick, ctx.fx)} vs ${est.stores[0].market} alone`
                    : "Same cost as shopping at one store"}
                </p>
              </div>
              <span className="shrink-0 font-bold tabular-nums">
                {money(est.mixTotal, ctx.curPick, ctx.fx)}
              </span>
            </div>
          )}
        </Rows>
      )}
    </div>
  );
}

export function BasketViewSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  if (nav?.kind !== "basket") return null;
  const basket = basketById(ctx.data, nav.id);
  if (!basket) return null;

  const est = estimateOfBasket(ctx.data, basketToDraft(ctx.data, basket.id));
  const close = () => ctx.go(null);

  const restore = () => {
    ctx.change((draft) => {
      const target = basketById(draft, basket.id);
      if (target) delete target.archived;
    });
    ctx.notify("Basket restored");
  };

  return (
    <RecordPage
      crumb={basket.archived ? "Baskets / Archive" : "Baskets"}
      title={basket.name || "Untitled basket"}
      onDelete={() => void runDeleteBasket(ctx, basket.id, close)}
      onClose={close}
      {...(basket.archived
        ? { onRestore: restore }
        : {
            onEdit: () => ctx.go({ kind: "basket-edit", id: basket.id, fromView: true }),
          })}
    >
      {basket.archived && (
        <Banner>
          <Pill colour="gray">{`Archived ${basket.archived}`}</Pill> Hidden from lists and new use.
          Restore it to edit or use it again.
        </Banner>
      )}

      <Rows>
        <Row label="Period">{plural(est.days, "day")}</Row>
        <Row label="Buy at">{est.chosen || "Cheapest store per line"}</Row>
        <Row label="Total">
          {est.rows.length
            ? `${money(est.total, ctx.curPick, ctx.fx)} worth · ${money(est.packsCost, ctx.curPick, ctx.fx)} packs`
            : ""}
        </Row>
        <Row label="Updated">{basket.updated || ""}</Row>
      </Rows>

      <BlockTitle>{est.rows.length ? `Lines (${est.rows.length})` : "Lines"}</BlockTitle>
      {est.rows.length === 0 ? (
        <Hint>No products in this basket yet.</Hint>
      ) : (
        <Rows>
          {est.rows.map((r) => {
            const amt = packText(r.need, r.product.unit);
            const sub =
              !r.offer || r.unitPrice === null
                ? `${amt} · no comparable price yet`
                : `${amt} · ${r.variation ? r.variation.name : "cheapest"} at ${r.market || "—"} · ${unitText(r.unitPrice, r.offer.row.unit, ctx.curPick, ctx.fx)} · ${plural(r.packs, "pack")} (${money(r.packsCost, ctx.curPick, ctx.fx)})${r.elsewhere ? " · elsewhere" : ""}`;
            return (
              <div
                key={`${r.i}-${r.product.id}`}
                className="flex items-start justify-between gap-3 border-b border-black/5 py-2.5 last:border-b-0 dark:border-white/10"
              >
                <div className="min-w-0">
                  <p className="font-medium">{r.product.name || "Untitled"}</p>
                  <p className="text-xs text-neutral-500">{sub}</p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums">
                  {r.offer ? money(r.cost, ctx.curPick, ctx.fx) : "—"}
                </span>
              </div>
            );
          })}
        </Rows>
      )}

      <BlockTitle>Estimate</BlockTitle>
      <BasketEstimateBlock est={est} ctx={ctx} />

      {basket.notes && (
        <>
          <BlockTitle>Notes</BlockTitle>
          <p className="px-1 whitespace-pre-line">{basket.notes}</p>
        </>
      )}
    </RecordPage>
  );
}

function BasketItemCard({
  it,
  lineEst,
  ctx,
  onChange,
  onRemove,
}: {
  it: BasketItemDraft;
  lineEst: EstimateLine | undefined;
  ctx: AppCtx;
  onChange: (patch: Partial<BasketItemDraft>) => void;
  onRemove: () => void;
}) {
  const p = productById(ctx.data, it.product);
  const prodOpts = [
    { value: NONE, label: "— pick a product —" },
    ...sortedProducts(ctx.data, it.product).map((x) => ({
      value: x.id,
      label: productOptionName(x),
    })),
  ];
  const varOpts = [
    { value: NONE, label: "Cheapest (auto)" },
    ...(p
      ? variationsOf(ctx.data, p.id).map((v) => ({
          value: v.id,
          label: v.name.trim() || "(untitled)",
        }))
      : []),
  ];

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-white p-3 shadow-xs dark:bg-neutral-900">
      <div className="flex items-center gap-2">
        <GlassSelect
          label="Product"
          search="Search products…"
          value={it.product || NONE}
          onValueChange={(val) =>
            onChange({ product: !val || val === NONE ? "" : val, variation: "" })
          }
          options={prodOpts}
          className="min-w-0 flex-1"
        />
        <button
          type="button"
          aria-label="Remove line"
          onClick={onRemove}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-current/8 [&_svg]:size-4"
        >
          <CloseIcon />
        </button>
      </div>

      {p && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <input
                aria-label="Amount"
                type="text"
                inputMode="decimal"
                value={it.amount}
                onChange={(e) => onChange({ amount: e.target.value })}
                placeholder={p.amount === "" || p.amount == null ? "0" : String(p.amount)}
                className={`${FIELD} w-24 text-right tabular-nums`}
              />
              <span className="shrink-0 text-xs text-neutral-500">{unitLabel(p.unit)}</span>
            </div>
            <GlassSelect
              label="Variation"
              value={it.variation || NONE}
              onValueChange={(val) => onChange({ variation: !val || val === NONE ? "" : val })}
              options={varOpts}
              className="min-w-0 flex-1"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 tabular-nums">
            <span>
              {lineEst?.offer && lineEst.unitPrice !== null
                ? `${unitText(lineEst.unitPrice, lineEst.offer.row.unit, ctx.curPick, ctx.fx)} · ${lineEst.market || "—"} · ${plural(lineEst.packs, "pack")}`
                : "No price yet"}
            </span>
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">
              {lineEst?.offer ? money(lineEst.cost, ctx.curPick, ctx.fx) : "—"}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function BasketEditor({
  ctx,
  id,
  fromView,
}: {
  ctx: AppCtx;
  id: string | null;
  fromView: boolean;
}) {
  const [draft, setDraft] = useState<BasketDraft>(() => basketToDraft(ctx.data, id ?? ""));
  const [stamp] = useState(() => JSON.stringify(basketShape(ctx.data, draft)));
  const [tried, setTried] = useState(false);

  const saved = id ? basketById(ctx.data, id) : undefined;
  const dirty = useMemo(
    () => JSON.stringify(basketShape(ctx.data, draft)) !== stamp,
    [ctx.data, draft, stamp],
  );
  const problem = !draft.name.trim() ? "Give the basket a name first." : "";
  const est = useMemo(() => estimateOfBasket(ctx.data, draft), [ctx.data, draft]);
  const storeOptions = useMemo(
    () => [
      { value: NONE, label: "Cheapest store per line" },
      ...markets(ctx.data).map((m) => ({ value: m, label: m })),
    ],
    [ctx.data],
  );

  const onClose = () => {
    if (fromView && saved) ctx.go({ kind: "basket", id: saved.id });
    else ctx.go(null);
  };

  const save = () => {
    setTried(true);
    if (problem) return;
    if (dirty) {
      ctx.change((state) => commitBasket(state, draft));
      ctx.notify(saved ? "Basket saved" : "Basket added");
    }
    onClose();
  };

  return (
    <EditorPage
      crumb={saved ? "Baskets / Edit" : "Baskets / New"}
      dirty={dirty}
      onSave={save}
      onClose={onClose}
    >
      <TitleField
        value={draft.name}
        placeholder="New basket"
        error={tried && problem ? problem : undefined}
        onChange={(name) => setDraft((prev) => ({ ...prev, name }))}
      />

      <Rows>
        <Row label="Period">
          <input
            aria-label="Days"
            type="text"
            inputMode="decimal"
            value={draft.days}
            onChange={(e) => setDraft((prev) => ({ ...prev, days: e.target.value }))}
            className={`${FIELD} w-20 text-right tabular-nums`}
          />
          <span className="shrink-0 text-sm text-neutral-500">days</span>
        </Row>
      </Rows>

      <BlockTitle>Buy at</BlockTitle>
      <GlassSelect
        label="Buy at"
        search={storeOptions.length >= 10 ? "Search stores…" : undefined}
        value={draft.store || NONE}
        onValueChange={(val) =>
          setDraft((prev) => ({ ...prev, store: !val || val === NONE ? "" : val }))
        }
        options={storeOptions}
        className="w-full"
      />

      <BlockTitle>Products</BlockTitle>
      {draft.items.length === 0 ? (
        <Hint>Add the products you go through in {plural(est.days, "day")}.</Hint>
      ) : (
        <div className="flex flex-col gap-2">
          {draft.items.map((it, idx) => (
            <BasketItemCard
              key={it.id}
              it={it}
              lineEst={est.rows.find((r) => r.i === idx)}
              ctx={ctx}
              onChange={(patch) =>
                setDraft((prev) => ({
                  ...prev,
                  items: prev.items.map((x) => (x.id === it.id ? { ...x, ...patch } : x)),
                }))
              }
              onRemove={() =>
                setDraft((prev) => ({
                  ...prev,
                  items: prev.items.filter((x) => x.id !== it.id),
                }))
              }
            />
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          const first = sortedProducts(ctx.data)[0];
          setDraft((prev) => ({
            ...prev,
            items: [
              ...prev.items,
              {
                id: uid(),
                product: first ? first.id : "",
                amount: "",
                variation: "",
              },
            ],
          }));
        }}
        className="h-10 w-fit shrink-0 whitespace-nowrap rounded-full bg-current/8 px-4 text-sm font-medium"
      >
        + Add product
      </button>

      <BlockTitle>Estimate</BlockTitle>
      <BasketEstimateBlock est={est} ctx={ctx} />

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

export function BasketEditSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  if (nav?.kind !== "basket-edit") return null;
  return (
    <BasketEditor
      key={`${nav.id ?? "new"}-${nav.fromView}`}
      ctx={ctx}
      id={nav.id}
      fromView={nav.fromView}
    />
  );
}
