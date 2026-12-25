import { useMemo, useState } from "react";

import { runDeleteBasket } from "@/components/basket-sheets";
import { BasketsIcon } from "@/components/icons";
import { estimateOfBasket } from "@/lib/comparison";
import { money } from "@/lib/currency";
import { type Basket, basketToDraft, live, productById } from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { plural } from "@/lib/units";
import {
  EmptyPanel,
  GlassMenuGroup,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GrowingList,
  ListTools,
  Pill,
  RowCard,
  TabHero,
} from "@/ui";

const STEP = 20;

function emptyText(query: string, archivedShelf: boolean): string {
  const q = query.trim();
  if (q) return `No baskets match “${q}”.`;
  return archivedShelf ? "Nothing archived." : "No baskets yet. Add one with +.";
}

function BasketRow({
  b,
  ctx,
  onOpen,
  onDelete,
}: {
  b: Basket;
  ctx: AppCtx;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const est = estimateOfBasket(ctx.data, basketToDraft(ctx.data, b.id));
  const lineCount = (b.items || []).length;

  return (
    <RowCard name={b.name || "basket"} onOpen={onOpen} onDelete={onDelete}>
      <span className="flex w-full items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-[16px] font-semibold tracking-tight">
          {b.name || "Untitled basket"}
        </span>
        {est.rows.length > 0 ? (
          <span className="shrink-0 font-semibold tabular-nums">
            {money(est.total, ctx.curPick, ctx.fx)}
            <span className="text-xs font-normal text-neutral-500"> / {est.days}d</span>
          </span>
        ) : (
          <span className="shrink-0 text-xs text-neutral-400">Empty</span>
        )}
      </span>

      <span className="flex flex-wrap gap-1.5">
        {b.store ? (
          <Pill colour="blue">{b.store}</Pill>
        ) : (
          <Pill colour="gray">cheapest store per line</Pill>
        )}
        {est.missing > 0 && (
          <Pill colour="orange">{`${plural(est.missing, "line")} unpriced`}</Pill>
        )}
        {b.archived && <Pill colour="gray">{`archived ${b.archived}`}</Pill>}
      </span>

      <span className="text-sm text-neutral-600 dark:text-neutral-400">
        {est.rows.length > 0
          ? `${money(est.perDay, ctx.curPick, ctx.fx)}/day · ${money(est.packsCost, ctx.curPick, ctx.fx)} in whole packs · ${plural(lineCount, "line")}`
          : `No products yet · period ${plural(est.days, "day")}`}
      </span>

      {b.notes && (
        <span className="line-clamp-2 text-sm whitespace-pre-line text-neutral-500">{b.notes}</span>
      )}
    </RowCard>
  );
}

export function BasketsView({ ctx }: { ctx: AppCtx }) {
  const [query, setQuery] = useState("");
  const [archivedShelf, setArchivedShelf] = useState(false);

  const liveBaskets = useMemo(() => live(ctx.data.baskets), [ctx.data.baskets]);
  const liveCount = liveBaskets.length;
  const archivedCount = ctx.data.baskets.length - liveCount;

  const leadSummary = useMemo(() => {
    const first = liveBaskets[0];
    if (!first) {
      return {
        kicker: "Estimate",
        perDay: "—",
        total: "—",
        totalLabel: "whole packs",
      };
    }
    const est = estimateOfBasket(ctx.data, basketToDraft(ctx.data, first.id));
    if (!est.rows.length) {
      return {
        kicker: first.name || "Lead plan",
        perDay: "—",
        total: "—",
        totalLabel: `for ${plural(est.days, "day")}`,
      };
    }
    return {
      kicker: first.name || "Lead plan",
      perDay: `${money(est.perDay, ctx.curPick, ctx.fx)}/d`,
      total: money(est.packsCost, ctx.curPick, ctx.fx),
      totalLabel: `${plural(est.days, "day")} · whole packs`,
    };
  }, [ctx.curPick, ctx.data, ctx.fx, liveBaskets]);

  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return ctx.data.baskets
      .filter((x) => !!x.archived === archivedShelf)
      .filter((b) => {
        if (!needle) return true;
        const itemNames = (b.items || [])
          .map((it) => productById(ctx.data, it.product)?.name ?? "")
          .join(" ");
        return `${b.name} ${b.store} ${b.notes} ${itemNames}`.toLowerCase().includes(needle);
      })
      .toSorted(
        (a, b) =>
          String(b.updated || "").localeCompare(String(a.updated || "")) ||
          String(a.name || "").localeCompare(String(b.name || "")),
      );
  }, [archivedShelf, ctx.data, query]);

  const filters = (
    <GlassMenuGroup>
      <GlassMenuLabel>Show</GlassMenuLabel>
      <GlassMenuRadioGroup
        value={archivedShelf ? "archive" : "active"}
        onValueChange={(v) => setArchivedShelf(v === "archive")}
      >
        <GlassMenuRadioItem value="active">Active ({liveCount})</GlassMenuRadioItem>
        <GlassMenuRadioItem value="archive">Archive ({archivedCount})</GlassMenuRadioItem>
      </GlassMenuRadioGroup>
    </GlassMenuGroup>
  );

  return (
    <div>
      <TabHero
        tone="orange"
        icon={<BasketsIcon />}
        title="Baskets"
        summary={`${plural(liveCount, "basket")}${archivedCount ? ` · ${archivedCount} archived` : ""}`}
        kicker={archivedShelf ? "Archive" : leadSummary.kicker}
        stats={
          archivedShelf
            ? [
                { value: archivedCount ? String(archivedCount) : "—", label: "archived" },
                { value: leadSummary.perDay, label: "lead per day" },
              ]
            : [
                { value: leadSummary.perDay, label: "per day" },
                { value: leadSummary.total, label: leadSummary.totalLabel },
              ]
        }
      >
        <ListTools
          query={query}
          onQuery={setQuery}
          searchLabel="Search baskets"
          menu={filters}
          menuChanged={archivedShelf}
          newLabel="New basket"
          onNew={
            archivedShelf ? null : () => ctx.go({ kind: "basket-edit", id: null, fromView: false })
          }
        />
      </TabHero>

      {archivedShelf && <p className="mb-2 px-1 text-sm font-semibold">Archive</p>}

      {list.length === 0 ? (
        <EmptyPanel>{emptyText(query, archivedShelf)}</EmptyPanel>
      ) : (
        <GrowingList
          items={list}
          step={STEP}
          resetKey={`${query}|${archivedShelf}`}
          keyOf={(b) => b.id}
        >
          {(b) => (
            <BasketRow
              b={b}
              ctx={ctx}
              onOpen={() => ctx.go({ kind: "basket", id: b.id })}
              onDelete={() => void runDeleteBasket(ctx, b.id)}
            />
          )}
        </GrowingList>
      )}
    </div>
  );
}
