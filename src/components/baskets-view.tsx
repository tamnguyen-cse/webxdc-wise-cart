import { useMemo, useState } from "react";

import { Hero, Stat } from "@/components/hero";
import { GlassCard } from "@/components/liquid-glass";
import {
  GlassMenuGroup,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
} from "@/components/liquid-glass/glass-menu";
import { ListTools } from "@/components/list-tools";
import { Hint, Pager, Panel, Pill } from "@/components/ui";
import { estimateOfBasket } from "@/lib/comparison";
import { money } from "@/lib/currency";
import { type Basket, basketToDraft, live, productById } from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { plural } from "@/lib/units";

const PAGE_SIZE = 15;

function BasketRow({ b, ctx, onOpen }: { b: Basket; ctx: AppCtx; onOpen: () => void }) {
  const est = estimateOfBasket(ctx.data, basketToDraft(ctx.data, b.id));
  const lineCount = (b.items || []).length;

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3.5 text-left shadow-sm transition-colors hover:bg-neutral-50 dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
      >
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
            <Pill text={b.store} colour="blue" />
          ) : (
            <Pill text="cheapest store per line" colour="gray" />
          )}
          {est.missing > 0 && (
            <Pill text={`${plural(est.missing, "line")} unpriced`} colour="orange" />
          )}
          {b.archived && <Pill text={`archived ${b.archived}`} colour="gray" />}
        </span>

        <span className="text-sm text-neutral-600 dark:text-neutral-400">
          {est.rows.length > 0
            ? `${money(est.perDay, ctx.curPick, ctx.fx)}/day · ${money(est.packsCost, ctx.curPick, ctx.fx)} in whole packs · ${plural(lineCount, "line")}`
            : `No products yet · period ${plural(est.days, "day")}`}
        </span>

        {b.notes && (
          <span className="line-clamp-2 text-sm whitespace-pre-line text-neutral-500">
            {b.notes}
          </span>
        )}
      </button>
    </li>
  );
}

export function BasketsView({ ctx }: { ctx: AppCtx }) {
  const [query, setQuery] = useState("");
  const [archivedShelf, setArchivedShelf] = useState(false);
  const [page, setPage] = useState(0);

  const liveBaskets = useMemo(() => live(ctx.data.baskets), [ctx.data.baskets]);
  const liveCount = liveBaskets.length;
  const archivedCount = ctx.data.baskets.length - liveCount;

  const leadSummary = useMemo(() => {
    const first = liveBaskets[0];
    if (!first) return { value: "—", label: "daily estimate" };
    const est = estimateOfBasket(ctx.data, basketToDraft(ctx.data, first.id));
    if (!est.rows.length) return { value: "—", label: first.name || "empty basket" };
    return {
      value: `${money(est.perDay, ctx.curPick, ctx.fx)}/d`,
      label: first.name || "lead basket",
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

  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const rows = list.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const filters = (
    <GlassMenuGroup>
      <GlassMenuLabel>Show</GlassMenuLabel>
      <GlassMenuRadioGroup
        value={archivedShelf ? "archive" : "active"}
        onValueChange={(v) => {
          setArchivedShelf(v === "archive");
          setPage(0);
        }}
      >
        <GlassMenuRadioItem value="active">Active ({liveCount})</GlassMenuRadioItem>
        <GlassMenuRadioItem value="archive">Archive ({archivedCount})</GlassMenuRadioItem>
      </GlassMenuRadioGroup>
    </GlassMenuGroup>
  );

  return (
    <div>
      <Hero tone="orange">
        <GlassCard className="mx-auto w-full max-w-sm p-4">
          <p className="mb-2 text-xs font-semibold tracking-wide uppercase opacity-70">
            Shopping plans · unit & whole-pack totals
            {archivedCount > 0 ? ` · ${archivedCount} archived` : ""}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Stat
              value={String(liveCount)}
              label={liveCount === 1 ? "active basket" : "active baskets"}
            />
            <Stat value={leadSummary.value} label={leadSummary.label} />
          </div>
        </GlassCard>
        <ListTools
          query={query}
          onQuery={(v) => {
            setQuery(v);
            setPage(0);
          }}
          searchPlaceholder="Search baskets…"
          filters={filters}
          filtered={archivedShelf}
          newLabel="New basket"
          onNew={
            archivedShelf ? null : () => ctx.go({ kind: "basket-edit", id: null, fromView: false })
          }
        />
      </Hero>

      {archivedShelf && <p className="mb-2 px-1 text-sm font-semibold">Archive</p>}

      {rows.length === 0 ? (
        <Panel className="py-8 text-center">
          <Hint>
            {query.trim()
              ? `Nothing matches “${query.trim()}”.`
              : archivedShelf
                ? "Nothing archived."
                : "No baskets yet — add one with + to estimate a period of shopping in unit prices and whole packs."}
          </Hint>
        </Panel>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((b) => (
            <BasketRow
              key={b.id}
              b={b}
              ctx={ctx}
              onOpen={() => ctx.go({ kind: "basket", id: b.id })}
            />
          ))}
        </ul>
      )}

      <Pager
        page={safePage}
        pages={pages}
        total={list.length}
        pageSize={PAGE_SIZE}
        onPage={setPage}
      />
    </div>
  );
}
