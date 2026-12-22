import { useMemo, useState } from "react";

import { runDeleteBasket } from "@/components/basket-sheets";
import { BasketsIcon } from "@/components/icons";
import { ListTools } from "@/components/list-tools";
import { Hint, Pager, Panel, Pill } from "@/components/ui";
import { estimateOfBasket } from "@/lib/comparison";
import { money } from "@/lib/currency";
import { type Basket, basketToDraft, live, productById } from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { plural } from "@/lib/units";
import {
  CloseIcon,
  GlassMenuGroup,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  TabHero,
} from "@/ui";

const PAGE_SIZE = 15;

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
    <li className="group relative">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3.5 pr-12 text-left shadow-sm transition-colors hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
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
      <button
        type="button"
        aria-label={`Delete ${b.name || "basket"}`}
        title="Delete"
        onClick={onDelete}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-neutral-400 opacity-100 hover:bg-black/5 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:opacity-100 [&_svg]:size-4"
      >
        <CloseIcon />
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
      </TabHero>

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
              onDelete={() => void runDeleteBasket(ctx, b.id)}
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
