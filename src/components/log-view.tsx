import { useMemo, useState } from "react";

import { runDeleteEntry } from "@/components/entry-sheet";
import { LogIcon } from "@/components/icons";
import { ListTools } from "@/components/list-tools";
import { Hint, Pager, Panel, Pill } from "@/components/ui";
import { money } from "@/lib/currency";
import {
  type Entry,
  catColour,
  categories,
  entryHay,
  entryName,
  markets,
  productById,
} from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { dayLabel, entryTotal, rangeFrom } from "@/lib/stats";
import { dateOr, plural, toNum } from "@/lib/units";
import {
  CloseIcon,
  GlassMenuItem,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
  TabHero,
} from "@/ui";

const PAGE_SIZE = 20;

function EntryRow({
  e,
  ctx,
  onOpen,
  onDelete,
}: {
  e: Entry;
  ctx: AppCtx;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const name = entryName(ctx.data, e);
  const prod = productById(ctx.data, e.product);
  const qty = toNum(e.qty);
  const hasPills = !!(e.category || (prod && name !== prod.name));

  return (
    <li className="group relative">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full flex-col gap-1 rounded-2xl bg-white px-4 py-3 pr-12 text-left shadow-sm transition-colors hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
      >
        <span className="flex w-full items-baseline justify-between gap-3">
          <span className="min-w-0 truncate font-medium">
            {name}
            {qty > 1 && <span className="font-normal text-neutral-500"> × {qty}</span>}
          </span>
          <span className="shrink-0 font-semibold tabular-nums">
            {money(toNum(e.amount) || 0, ctx.curPick, ctx.fx)}
          </span>
        </span>

        {hasPills && (
          <span className="flex flex-wrap gap-1.5">
            {e.category && <Pill text={e.category} colour={catColour(ctx.data, e.category)} />}
            {prod && name !== prod.name && <Pill text={`→ ${prod.name}`} colour="green" />}
          </span>
        )}

        {(e.store || e.notes) && (
          <span className="truncate text-xs text-neutral-500">
            {[e.store, e.notes].filter(Boolean).join(" · ")}
          </span>
        )}
      </button>
      <button
        type="button"
        aria-label={`Delete ${name}`}
        title="Delete"
        onClick={onDelete}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-neutral-400 opacity-100 hover:bg-black/5 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:opacity-100 [&_svg]:size-4"
      >
        <CloseIcon />
      </button>
    </li>
  );
}

export function LogView({ ctx }: { ctx: AppCtx }) {
  const [query, setQuery] = useState("");
  const [store, setStore] = useState("");
  const [cat, setCat] = useState("");
  const [page, setPage] = useState(0);

  const storeList = useMemo(
    () => markets(ctx.data).filter((m) => ctx.data.entries.some((e) => (e.store || "") === m)),
    [ctx.data],
  );
  const catList = useMemo(
    () =>
      categories(ctx.data).filter((c) => ctx.data.entries.some((e) => (e.category || "") === c)),
    [ctx.data],
  );

  const latestDate = useMemo(() => {
    const dates = ctx.data.entries
      .map((x) => dateOr(x.date))
      .filter(Boolean)
      .toSorted();
    return dates[dates.length - 1] ?? "";
  }, [ctx.data.entries]);

  const last30Total = useMemo(() => {
    const from = rangeFrom("30");
    return entryTotal(ctx.data.entries.filter((e) => dateOr(e.date) >= from));
  }, [ctx.data.entries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = ctx.data.entries.toSorted(
      (a, b) =>
        dateOr(b.date).localeCompare(dateOr(a.date)) || String(b.id).localeCompare(String(a.id)),
    );
    if (store) list = list.filter((e) => (e.store || "") === store);
    if (cat) list = list.filter((e) => (e.category || "") === cat);
    if (q) list = list.filter((e) => entryHay(ctx.data, e).includes(q));
    return list;
  }, [cat, ctx.data, query, store]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const rows = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const groups = useMemo(() => {
    const out: { date: string; rows: Entry[] }[] = [];
    let cur: { date: string; rows: Entry[] } | null = null;
    for (const e of rows) {
      const d = dateOr(e.date);
      if (!cur || cur.date !== d) {
        cur = { date: d, rows: [] };
        out.push(cur);
      }
      cur.rows.push(e);
    }
    return out;
  }, [rows]);

  const hasFilters = !!(store || cat);
  const filterMenu =
    storeList.length > 0 || catList.length > 0 ? (
      <>
        {storeList.length > 0 && (
          <GlassMenuSub>
            <GlassMenuSubTrigger>Store{store ? `: ${store}` : ""}</GlassMenuSubTrigger>
            <GlassMenuSubContent>
              <GlassMenuRadioGroup
                className="max-h-72 overflow-y-auto"
                value={store || "*"}
                onValueChange={(v) => {
                  setStore(v === "*" ? "" : v);
                  setPage(0);
                }}
              >
                <GlassMenuRadioItem value="*">All stores</GlassMenuRadioItem>
                {storeList.map((m) => (
                  <GlassMenuRadioItem key={m} value={m}>
                    {m}
                  </GlassMenuRadioItem>
                ))}
              </GlassMenuRadioGroup>
            </GlassMenuSubContent>
          </GlassMenuSub>
        )}
        {catList.length > 0 && (
          <GlassMenuSub>
            <GlassMenuSubTrigger>Category{cat ? `: ${cat}` : ""}</GlassMenuSubTrigger>
            <GlassMenuSubContent>
              <GlassMenuRadioGroup
                className="max-h-72 overflow-y-auto"
                value={cat || "*"}
                onValueChange={(v) => {
                  setCat(v === "*" ? "" : v);
                  setPage(0);
                }}
              >
                <GlassMenuRadioItem value="*">All categories</GlassMenuRadioItem>
                {catList.map((c) => (
                  <GlassMenuRadioItem key={c} value={c}>
                    {c}
                  </GlassMenuRadioItem>
                ))}
              </GlassMenuRadioGroup>
            </GlassMenuSubContent>
          </GlassMenuSub>
        )}
        {hasFilters && (
          <>
            <GlassMenuSeparator />
            <GlassMenuItem
              onSelect={() => {
                setStore("");
                setCat("");
                setPage(0);
              }}
            >
              Reset filters
            </GlassMenuItem>
          </>
        )}
      </>
    ) : undefined;

  const allTimeTotal = useMemo(() => entryTotal(ctx.data.entries), [ctx.data.entries]);

  return (
    <div>
      <TabHero
        tone="blue"
        icon={<LogIcon />}
        title="Log"
        summary={
          ctx.data.entries.length
            ? `${plural(ctx.data.entries.length, "purchase")}${latestDate ? ` · latest ${latestDate}` : ""}`
            : "No purchases logged yet"
        }
        kicker="Spending"
        stats={[
          {
            value: last30Total > 0 ? money(last30Total, ctx.curPick, ctx.fx) : "—",
            label: "last 30 days",
          },
          {
            value: allTimeTotal > 0 ? money(allTimeTotal, ctx.curPick, ctx.fx) : "—",
            label: "all time",
          },
        ]}
      >
        <ListTools
          query={query}
          onQuery={(v) => {
            setQuery(v);
            setPage(0);
          }}
          searchPlaceholder="Search purchases…"
          filters={filterMenu}
          filtered={hasFilters}
          newLabel="Log purchase"
          onNew={() => ctx.go({ kind: "entry-edit", id: null })}
        />
      </TabHero>

      {(query.trim() || hasFilters) && filtered.length > 0 && (
        <p className="mb-3 px-1 text-sm text-neutral-500">
          {[
            store ? `Store: ${store}` : "",
            cat ? `Category: ${cat}` : "",
            `${plural(filtered.length, "purchase")} · ${money(entryTotal(filtered), ctx.curPick, ctx.fx)}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}

      {rows.length === 0 ? (
        <Panel className="py-8 text-center">
          <Hint>
            {ctx.data.entries.length
              ? "Nothing matches these filters."
              : "No purchases logged yet — tap + to record date, store, item and what you paid."}
          </Hint>
        </Panel>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((g) => (
            <section key={g.date || "none"}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h2 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
                  {dayLabel(g.date)}
                </h2>
                <span className="text-xs font-medium text-neutral-500 tabular-nums">
                  {money(entryTotal(g.rows), ctx.curPick, ctx.fx)}
                </span>
              </div>
              <ul className="flex flex-col gap-2">
                {g.rows.map((e) => (
                  <EntryRow
                    key={e.id}
                    e={e}
                    ctx={ctx}
                    onOpen={() => ctx.go({ kind: "entry-edit", id: e.id })}
                    onDelete={() => void runDeleteEntry(ctx, e.id)}
                  />
                ))}
              </ul>
            </section>
          ))}

          <div className="flex items-center justify-between border-t border-black/10 px-1 pt-3 text-sm dark:border-white/10">
            <strong>Total shown</strong>
            <span className="text-neutral-500 tabular-nums">
              {plural(filtered.length, "purchase")} ·{" "}
              {money(entryTotal(filtered), ctx.curPick, ctx.fx)}
            </span>
          </div>
        </div>
      )}

      <Pager
        page={safePage}
        pages={pages}
        total={filtered.length}
        pageSize={PAGE_SIZE}
        onPage={setPage}
      />
    </div>
  );
}
