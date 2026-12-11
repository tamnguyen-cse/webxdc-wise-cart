import { useMemo, useState } from "react";

import { ask } from "@/components/ask";
import { GlassDialogClose } from "@/components/liquid-glass/glass-dialog";
import { Sheet } from "@/components/sheet";
import { BlockTitle, DangerButton, Hint, Row, Rows, Select, fieldClass } from "@/components/ui";
import { bestPickOf } from "@/lib/comparison";
import { money, unitText } from "@/lib/currency";
import {
  type EntryDraft,
  categories,
  commitEntry,
  deleteEntryFromState,
  entryById,
  entryName,
  entryShape,
  entryToDraft,
  markets,
  poolOf,
  productById,
  productOptionName,
  sortedProducts,
} from "@/lib/model";
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import { toNum } from "@/lib/units";

/** Confirm deleting a logged purchase and remove it from state. */
export async function runDeleteEntry(ctx: AppCtx, id: string, onDone?: () => void): Promise<void> {
  const e = entryById(ctx.data, id);
  if (!e) return;
  const ok = await ask(
    `Delete “${entryName(ctx.data, e)}”?`,
    `Remove this ${money(toNum(e.amount) || 0, ctx.curPick, ctx.fx)} purchase from the log. You can’t undo this.`,
    "Delete",
  );
  if (!ok) return;
  ctx.change((draft) => deleteEntryFromState(draft, id));
  onDone?.();
  ctx.notify("Purchase deleted");
}

export function EntryEditSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "entry-edit" ? n : null));
  const [forNav, setForNav] = useState(value);
  const [draft, setDraft] = useState<EntryDraft>(() => entryToDraft(ctx.data, value?.id ?? ""));
  const [stamp, setStamp] = useState(() => JSON.stringify(entryShape(draft)));
  const [tried, setTried] = useState(false);

  if (value !== forNav) {
    const fresh = entryToDraft(ctx.data, value?.id ?? "");
    setForNav(value);
    setDraft(fresh);
    setStamp(JSON.stringify(entryShape(fresh)));
    setTried(false);
  }

  const saved = value?.id ? entryById(ctx.data, value.id) : undefined;
  const dirty = useMemo(() => JSON.stringify(entryShape(draft)) !== stamp, [draft, stamp]);
  const problem = !(toNum(draft.amount) > 0) ? "Enter how much it cost in euro." : "";

  const linkedProd = productById(ctx.data, draft.product);
  const pick = linkedProd ? bestPickOf(poolOf(ctx.data, linkedProd)) : null;

  const cats = useMemo(() => categories(ctx.data), [ctx.data]);
  const storeOptions = useMemo(() => markets(ctx.data), [ctx.data]);
  const prodSelectOpts = useMemo(
    () => [
      { value: "", label: "None (unlinked spend)" },
      ...sortedProducts(ctx.data, draft.product).map((x) => ({
        value: x.id,
        label: productOptionName(x),
      })),
    ],
    [ctx.data, draft.product],
  );

  const save = () => {
    setTried(true);
    if (problem) throw new Error(problem);
    if (JSON.stringify(entryShape(draft)) !== stamp) {
      ctx.change((state) => commitEntry(state, draft));
      ctx.notify(saved ? "Purchase saved" : "Purchase logged");
    }
  };

  return (
    <Sheet
      open={open}
      dirty={dirty}
      title={saved ? "Edit Purchase" : "Log Purchase"}
      onClose={() => ctx.go(null)}
      footer={
        <>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassDialogClose variant="solid" value="save" action={save}>
            Save
          </GlassDialogClose>
        </>
      }
    >
      <datalist id="wc-en-cat-options">
        {cats.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="wc-en-market-options">
        {storeOptions.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      <input
        aria-label="Purchase name"
        type="text"
        value={draft.name}
        onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
        placeholder={linkedProd ? linkedProd.name : "What did you buy?"}
        className={`${fieldClass} h-12 w-full text-[17px] font-semibold`}
      />

      <Rows>
        <Row label="Paid (€)">
          <input
            aria-label="Paid in euro"
            type="number"
            step="0.01"
            min="0"
            value={draft.amount}
            onChange={(e) => setDraft((prev) => ({ ...prev, amount: e.target.value }))}
            placeholder="0.00"
            className={`${fieldClass} w-28 text-right tabular-nums`}
          />
        </Row>
        <Row label="Qty">
          <input
            aria-label="Qty"
            type="number"
            step="any"
            min="0"
            value={draft.qty}
            onChange={(e) => setDraft((prev) => ({ ...prev, qty: e.target.value }))}
            placeholder="1"
            className={`${fieldClass} w-24 text-right tabular-nums`}
          />
        </Row>
        <Row label="Date">
          <input
            aria-label="Date"
            type="date"
            value={draft.date}
            onChange={(e) => setDraft((prev) => ({ ...prev, date: e.target.value }))}
            className={`${fieldClass} w-40`}
          />
        </Row>
        <Row label="Store">
          <input
            aria-label="Store"
            type="text"
            list="wc-en-market-options"
            value={draft.store}
            onChange={(e) => setDraft((prev) => ({ ...prev, store: e.target.value }))}
            placeholder="Store"
            className={`${fieldClass} w-44 text-right`}
          />
        </Row>
        <Row label="Linked product">
          <Select
            label="Linked product"
            value={draft.product}
            onChange={(val) => {
              const p = productById(ctx.data, val);
              setDraft((prev) => ({
                ...prev,
                product: val,
                name: !prev.name.trim() && p ? p.name : prev.name,
                category: !prev.category.trim() && p ? p.category : prev.category,
              }));
            }}
            options={prodSelectOpts}
            className="w-44"
          />
        </Row>
        <Row label="Category">
          <input
            aria-label="Category"
            type="text"
            list="wc-en-cat-options"
            value={draft.category}
            onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
            placeholder="Optional"
            className={`${fieldClass} w-44 text-right`}
          />
        </Row>
      </Rows>

      <Hint>
        Linking a product includes this purchase in Stats plan-vs-actual and fills blank name and
        category fields.
      </Hint>

      {linkedProd && pick && (
        <Hint>
          Plan for {linkedProd.name}:{" "}
          {unitText(pick.unitPrice, pick.offer.row.unit, ctx.curPick, ctx.fx)} at{" "}
          {pick.offer.row.market || "anywhere"}
          {toNum(draft.amount) > 0
            ? ` — this purchase is ${money(toNum(draft.amount) / (toNum(draft.qty) || 1), ctx.curPick, ctx.fx)} per unit`
            : ""}
          .
        </Hint>
      )}

      <BlockTitle>Notes</BlockTitle>
      <textarea
        aria-label="Notes"
        rows={2}
        value={draft.notes}
        onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
        placeholder="Optional notes…"
        className={`${fieldClass} h-auto w-full py-2`}
      />

      {tried && problem && (
        <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {problem}
        </p>
      )}

      {saved && (
        <DangerButton onClick={() => void runDeleteEntry(ctx, saved.id, () => ctx.go(null))}>
          Delete Purchase
        </DangerButton>
      )}
    </Sheet>
  );
}
