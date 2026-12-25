import { useMemo, useState } from "react";

import { Banner, Hint } from "@/components/ui";
import { bestPickOf } from "@/lib/comparison";
import { money, unitText } from "@/lib/currency";
import {
  type EntryDraft,
  catColour,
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
import { type AppCtx, type Nav } from "@/lib/nav";
import { toNum } from "@/lib/units";
import {
  BlockTitle,
  ChoicePopover,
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

/** Confirm deleting a logged purchase and remove it from state. */
export async function runDeleteEntry(ctx: AppCtx, id: string, onDone?: () => void): Promise<void> {
  const e = entryById(ctx.data, id);
  if (!e) return;
  const picked = await confirmDelete({
    name: entryName(ctx.data, e),
    canArchive: false,
    detail: `Remove this ${money(toNum(e.amount) || 0, ctx.curPick, ctx.fx)} purchase from the log.`,
  });
  if (!picked) return;
  ctx.change((draft) => deleteEntryFromState(draft, id));
  onDone?.();
  ctx.notify("Purchase deleted");
}

export function EntryViewSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  if (nav?.kind !== "entry") return null;
  const entry = entryById(ctx.data, nav.id);
  if (!entry) return null;

  const name = entryName(ctx.data, entry);
  const amount = toNum(entry.amount) || 0;
  const qty = toNum(entry.qty);
  const linkedProd = productById(ctx.data, entry.product);
  const pick = linkedProd ? bestPickOf(poolOf(ctx.data, linkedProd)) : null;
  const close = () => ctx.go(null);

  return (
    <RecordPage
      crumb="Log"
      title={name}
      onEdit={() => ctx.go({ kind: "entry-edit", id: entry.id, fromView: true })}
      onDelete={() => void runDeleteEntry(ctx, entry.id, close)}
      onClose={close}
    >
      <Rows>
        <Row label="Paid">
          <strong className="tabular-nums">{money(amount, ctx.curPick, ctx.fx)}</strong>
        </Row>
        <Row label="Qty">{qty > 0 ? String(qty) : ""}</Row>
        <Row label="Date">{entry.date || ""}</Row>
        <Row label="Store">{entry.store || ""}</Row>
        <Row label="Category">
          {entry.category ? (
            <Pill colour={catColour(ctx.data, entry.category)}>{entry.category}</Pill>
          ) : (
            ""
          )}
        </Row>
        <Row label="Linked product">{linkedProd ? linkedProd.name : ""}</Row>
      </Rows>

      {linkedProd && pick && (
        <Banner>
          Plan for {linkedProd.name}:{" "}
          {unitText(pick.unitPrice, pick.offer.row.unit, ctx.curPick, ctx.fx)} at{" "}
          {pick.offer.row.market || "anywhere"}
          {amount > 0
            ? ` — this purchase is ${money(amount / (qty || 1), ctx.curPick, ctx.fx)} per unit`
            : ""}
          .
        </Banner>
      )}

      {entry.notes && (
        <>
          <BlockTitle>Notes</BlockTitle>
          <p className="px-1 whitespace-pre-line">{entry.notes}</p>
        </>
      )}
    </RecordPage>
  );
}

function EntryEditor({ ctx, id, fromView }: { ctx: AppCtx; id: string | null; fromView: boolean }) {
  const [draft, setDraft] = useState<EntryDraft>(() => entryToDraft(ctx.data, id ?? ""));
  const [stamp] = useState(() => JSON.stringify(entryShape(draft)));
  const [tried, setTried] = useState(false);

  const saved = id ? entryById(ctx.data, id) : undefined;
  const dirty = useMemo(() => JSON.stringify(entryShape(draft)) !== stamp, [draft, stamp]);
  const problem = !(toNum(draft.amount) > 0) ? "Enter how much it cost in euro." : "";

  const linkedProd = productById(ctx.data, draft.product);
  const pick = linkedProd ? bestPickOf(poolOf(ctx.data, linkedProd)) : null;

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
  const prodSelectOpts = useMemo(
    () => [
      { value: NONE, label: "None (unlinked spend)" },
      ...sortedProducts(ctx.data, draft.product).map((x) => ({
        value: x.id,
        label: productOptionName(x),
      })),
    ],
    [ctx.data, draft.product],
  );

  const onClose = () => {
    if (fromView && saved) ctx.go({ kind: "entry", id: saved.id });
    else ctx.go(null);
  };

  const save = () => {
    setTried(true);
    if (problem) return;
    if (dirty) {
      ctx.change((state) => commitEntry(state, draft));
      ctx.notify(saved ? "Purchase saved" : "Purchase added");
    }
    onClose();
  };

  return (
    <EditorPage
      crumb={saved ? "Log / Edit" : "Log / New"}
      dirty={dirty}
      onSave={save}
      onClose={onClose}
    >
      <datalist id="wc-en-market-options">
        {storeOptions.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      <TitleField
        value={draft.name}
        placeholder={linkedProd ? linkedProd.name : "New purchase"}
        onChange={(name) => setDraft((prev) => ({ ...prev, name }))}
      />

      <Rows>
        <Row label="Paid" error={tried && problem ? problem : undefined}>
          <input
            aria-label="Paid in euro"
            aria-invalid={tried && problem ? true : undefined}
            type="text"
            inputMode="decimal"
            value={draft.amount}
            onChange={(e) => setDraft((prev) => ({ ...prev, amount: e.target.value }))}
            placeholder="0.00"
            className={`${FIELD} w-28 text-right tabular-nums`}
          />
          <span className="shrink-0 text-sm text-neutral-500">€</span>
        </Row>
        <Row label="Qty">
          <input
            aria-label="Qty"
            type="text"
            inputMode="decimal"
            value={draft.qty}
            onChange={(e) => setDraft((prev) => ({ ...prev, qty: e.target.value }))}
            placeholder="1"
            className={`${FIELD} w-24 text-right tabular-nums`}
          />
        </Row>
        <Row label="Date">
          <input
            aria-label="Date"
            type="date"
            value={draft.date}
            onChange={(e) => setDraft((prev) => ({ ...prev, date: e.target.value }))}
            className={`${FIELD} w-44`}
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
            className={`${FIELD} w-44 text-right`}
          />
        </Row>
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

      <BlockTitle>Linked product</BlockTitle>
      <GlassSelect
        label="Linked product"
        search="Search products…"
        value={draft.product || NONE}
        onValueChange={(val) => {
          const next = !val || val === NONE ? "" : val;
          const p = productById(ctx.data, next);
          setDraft((prev) => ({
            ...prev,
            product: next,
            name: !prev.name.trim() && p ? p.name : prev.name,
            category: !prev.category.trim() && p ? p.category : prev.category,
          }));
        }}
        options={prodSelectOpts}
        className="w-full"
      />
      <Hint>
        Linking a product includes this purchase in Stats plan-vs-actual and fills blank name and
        category fields.
      </Hint>

      {linkedProd && pick && (
        <Banner>
          Plan for {linkedProd.name}:{" "}
          {unitText(pick.unitPrice, pick.offer.row.unit, ctx.curPick, ctx.fx)} at{" "}
          {pick.offer.row.market || "anywhere"}
          {toNum(draft.amount) > 0
            ? ` — this purchase is ${money(toNum(draft.amount) / (toNum(draft.qty) || 1), ctx.curPick, ctx.fx)} per unit`
            : ""}
          .
        </Banner>
      )}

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

export function EntryEditSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  if (nav?.kind !== "entry-edit") return null;
  return (
    <EntryEditor
      key={`${nav.id ?? "new"}-${nav.fromView}`}
      ctx={ctx}
      id={nav.id}
      fromView={nav.fromView}
    />
  );
}
