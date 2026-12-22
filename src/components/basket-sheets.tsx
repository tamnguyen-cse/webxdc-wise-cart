import { useMemo, useState } from "react";

import { confirmArchive, confirmDelete } from "@/components/ask";
import { StarIcon } from "@/components/icons";
import { type MoreAction, RecordPage } from "@/components/record-page";
import { Sheet } from "@/components/sheet";
import { Banner, BlockTitle, Hint, Pill, Row, Rows, Select, fieldClass } from "@/components/ui";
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
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import { packText, plural, today, uid, unitLabel } from "@/lib/units";
import { GlassButton, GlassDialogClose, TINTED } from "@/ui";

/** Confirm archiving a basket and mark it archived. */
export async function runArchiveBasket(
  ctx: AppCtx,
  id: string,
  onDone?: () => void,
): Promise<void> {
  const b = basketById(ctx.data, id);
  if (!b || b.archived) return;
  if (!(await confirmArchive(b.name || "this basket"))) return;
  ctx.change((draft) => {
    const target = basketById(draft, id);
    if (target) target.archived = today();
  });
  onDone?.();
  ctx.notify("Basket archived");
}

/** Confirm deleting a basket permanently and remove it from state. */
export async function runDeleteBasket(ctx: AppCtx, id: string, onDone?: () => void): Promise<void> {
  const b = basketById(ctx.data, id);
  if (!b) return;
  const ok = await confirmDelete(
    b.name || "this basket",
    !!b.archived,
    "The products and prices behind it stay.",
  );
  if (!ok) return;
  ctx.change((draft) => deleteBasketFromState(draft, id));
  onDone?.();
  ctx.notify("Basket deleted");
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
                    <Pill text="chosen" colour="blue" />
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

/* The page stays open under its editor so Save or Cancel lands back on it. */
const basketPageId = (n: Nav): string | null =>
  n?.kind === "basket" ? n.id : n?.kind === "basket-edit" && n.fromView ? n.id : null;

export function BasketViewSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const id = basketPageId(nav);
  const basket = id ? basketById(ctx.data, id) : undefined;
  const est = basket ? estimateOfBasket(ctx.data, basketToDraft(ctx.data, basket.id)) : null;
  const close = () => ctx.go(null);

  const restore = () => {
    if (!basket) return;
    ctx.change((draft) => {
      const target = basketById(draft, basket.id);
      if (target) delete target.archived;
    });
    ctx.notify("Basket restored");
  };

  const main = !basket ? null : basket.archived ? (
    <GlassButton material="tinted" className={TINTED} onClick={restore}>
      Restore
    </GlassButton>
  ) : (
    <GlassButton
      material="tinted"
      className={TINTED}
      onClick={() => ctx.go({ kind: "basket-edit", id: basket.id, fromView: true })}
    >
      Edit
    </GlassButton>
  );

  const more: MoreAction[] = !basket
    ? []
    : basket.archived
      ? [
          {
            label: "Delete Forever",
            run: () => void runDeleteBasket(ctx, basket.id, close),
            destructive: true,
          },
        ]
      : [
          { label: "Archive", run: () => void runArchiveBasket(ctx, basket.id, close) },
          {
            label: "Delete",
            run: () => void runDeleteBasket(ctx, basket.id, close),
            destructive: true,
          },
        ];

  return (
    <RecordPage
      open={!!basket}
      crumb="Baskets"
      title={basket?.name || "Untitled basket"}
      main={main}
      more={more}
      onClose={close}
    >
      {basket && est && (
        <>
          {basket.archived && (
            <Banner>
              <Pill text={`Archived ${basket.archived}`} colour="gray" /> Hidden from lists and new
              use. Restore it to edit or use it again.
            </Banner>
          )}

          <Rows>
            <Row label="Period">
              <span>{plural(est.days, "day")}</span>
            </Row>
            <Row label="Buy at">
              <span>{est.chosen || "Cheapest store per line"}</span>
            </Row>
            <Row label="Total">
              {est.rows.length ? (
                <span>
                  {money(est.total, ctx.curPick, ctx.fx)} worth ·{" "}
                  {money(est.packsCost, ctx.curPick, ctx.fx)} packs
                </span>
              ) : (
                <span className="opacity-45">Empty</span>
              )}
            </Row>
            <Row label="Updated">
              <span>{basket.updated || "—"}</span>
            </Row>
          </Rows>

          <BlockTitle hint={est.rows.length ? plural(est.rows.length, "line") : "none yet"}>
            Lines
          </BlockTitle>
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
    { value: "", label: "— pick a product —" },
    ...sortedProducts(ctx.data, it.product).map((x) => ({
      value: x.id,
      label: productOptionName(x),
    })),
  ];
  const varOpts = [
    { value: "", label: "Cheapest (auto)" },
    ...(p
      ? variationsOf(ctx.data, p.id).map((v) => ({
          value: v.id,
          label: v.name.trim() || "(untitled)",
        }))
      : []),
  ];

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-current/5 p-3">
      <div className="flex items-center gap-2">
        <Select
          label="Product"
          value={it.product}
          onChange={(product) => onChange({ product, variation: "" })}
          options={prodOpts}
          className="min-w-0 flex-1"
        />
        <button
          type="button"
          aria-label="Remove line"
          onClick={onRemove}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-current/8 text-sm"
        >
          ✕
        </button>
      </div>

      {p && (
        <>
          <div className="grid grid-cols-[7.25rem_minmax(0,1fr)] items-center gap-2">
            <div className="flex items-center gap-1.5">
              <input
                aria-label="Amount"
                type="number"
                step="any"
                min="0"
                value={it.amount}
                onChange={(e) => onChange({ amount: e.target.value })}
                placeholder={p.amount === "" || p.amount == null ? "0" : String(p.amount)}
                className={`${fieldClass} w-full text-right tabular-nums`}
              />
              <span className="shrink-0 text-xs text-neutral-500">{unitLabel(p.unit)}</span>
            </div>
            <Select
              label="Variation"
              value={it.variation}
              onChange={(variation) => onChange({ variation })}
              options={varOpts}
              className="w-full"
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

export function BasketEditSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "basket-edit" ? n : null));
  const [forNav, setForNav] = useState(value);
  const [draft, setDraft] = useState<BasketDraft>(() => basketToDraft(ctx.data, value?.id ?? ""));
  const [stamp, setStamp] = useState(() => JSON.stringify(basketShape(ctx.data, draft)));
  const [tried, setTried] = useState(false);

  if (value !== forNav) {
    const fresh = basketToDraft(ctx.data, value?.id ?? "");
    setForNav(value);
    setDraft(fresh);
    setStamp(JSON.stringify(basketShape(ctx.data, fresh)));
    setTried(false);
  }

  const saved = value?.id ? basketById(ctx.data, value.id) : undefined;
  const dirty = useMemo(
    () => JSON.stringify(basketShape(ctx.data, draft)) !== stamp,
    [ctx.data, draft, stamp],
  );
  const problem = !draft.name.trim() ? "Give the basket a name first." : "";
  const est = useMemo(() => estimateOfBasket(ctx.data, draft), [ctx.data, draft]);
  const storeOptions = useMemo(
    () => [
      { value: "", label: "Cheapest store per line" },
      ...markets(ctx.data).map((m) => ({ value: m, label: m })),
    ],
    [ctx.data],
  );

  const save = () => {
    setTried(true);
    if (problem) throw new Error(problem);
    if (JSON.stringify(basketShape(ctx.data, draft)) !== stamp) {
      ctx.change((state) => commitBasket(state, draft));
      ctx.notify(saved ? "Basket saved" : "Basket added");
    }
  };

  const onClose = () => {
    if (value?.fromView && saved) ctx.go({ kind: "basket", id: saved.id });
    else ctx.go(null);
  };

  return (
    <Sheet
      open={open}
      dirty={dirty}
      title={saved ? "Edit Basket" : "New Basket"}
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
      <input
        aria-label="Basket name"
        type="text"
        value={draft.name}
        onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
        placeholder="Basket name (e.g. Weekly basics)"
        className={`${fieldClass} h-12 w-full text-[17px] font-semibold`}
      />

      <Rows>
        <Row label="Period (days)">
          <input
            aria-label="Days"
            type="number"
            min="1"
            value={draft.days}
            onChange={(e) => setDraft((prev) => ({ ...prev, days: e.target.value }))}
            className={`${fieldClass} w-24 text-right tabular-nums`}
          />
        </Row>
        <Row label="Buy at">
          <Select
            label="Buy at"
            value={draft.store}
            onChange={(store) => setDraft((prev) => ({ ...prev, store }))}
            options={storeOptions}
            className="w-48"
          />
        </Row>
      </Rows>

      <BlockTitle hint={`amounts for ${plural(est.days, "day")}`}>Products</BlockTitle>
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
        className="h-10 w-fit rounded-full bg-current/8 px-4 text-sm font-medium"
      >
        + Add product
      </button>

      <BlockTitle>Estimate</BlockTitle>
      <BasketEstimateBlock est={est} ctx={ctx} />

      <BlockTitle>Notes</BlockTitle>
      <textarea
        aria-label="Notes"
        rows={2}
        value={draft.notes}
        onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
        placeholder="What this basket is for…"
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
