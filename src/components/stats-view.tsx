import { useMemo, useState } from "react";

import { type DayEntry, HistoryCalendar } from "@/components/history-calendar";
import { StatsIcon } from "@/components/icons";
import { Hint, Panel, Pill, SectionTitle } from "@/components/ui";
import { money } from "@/lib/currency";
import { catColour, productById } from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import {
  RANGES,
  type RangeKey,
  entryTotal,
  groupSum,
  planVsActual,
  purchaseHistoryDays,
  rangeFrom,
  spanDays,
} from "@/lib/stats";
import { dateOr, plural } from "@/lib/units";
import { GlassTabs, TAB_HIGHLIGHT, TabHero } from "@/ui";

/** Open on the narrowest range that holds the latest logged purchase so Stats opens on data. */
function defaultRangeFor(latest: string): RangeKey {
  if (!latest) return "30";
  for (const r of RANGES) {
    const from = rangeFrom(r.value);
    if (!from || latest >= from) return r.value;
  }
  return "all";
}

function CategoryBars({
  rows,
  total,
  ctx,
}: {
  rows: { label: string; amount: number }[];
  total: number;
  ctx: AppCtx;
}) {
  if (!rows.length) return <Hint>No categorised purchases in this range.</Hint>;
  const max = Math.max(1, rows[0]?.amount ?? 1);
  return (
    <div className="flex flex-col gap-2.5">
      {rows.map((r) => {
        const colour = catColour(ctx.data, r.label);
        const pct = Math.max(3, Math.round((r.amount / max) * 100));
        const share = total > 0 ? `${Math.round((r.amount / total) * 100)}%` : "";
        return (
          <div
            key={r.label}
            className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-2.5"
          >
            <span className="min-w-0">
              <Pill text={r.label} colour={colour} />
            </span>
            <span className="h-2.5 overflow-hidden rounded-full bg-current/6">
              <span
                className={`tag-${colour} block h-full rounded-full !bg-current`}
                style={{ width: `${pct}%` }}
              />
            </span>
            <span className="text-sm font-medium tabular-nums">
              {money(r.amount, ctx.curPick, ctx.fx)}
              {share && <span className="ml-1 text-xs text-neutral-500">{share}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function BarPanel({
  title,
  rows,
  total,
  ctx,
}: {
  title: string;
  rows: { label: string; amount: number }[];
  total: number;
  ctx: AppCtx;
}) {
  if (!rows.length) return null;
  const max = Math.max(1, ...rows.map((r) => r.amount));
  return (
    <Panel>
      <SectionTitle>{title}</SectionTitle>
      <div className="flex flex-col gap-2.5">
        {rows.map((r) => {
          const pct = Math.max(2, Math.round((r.amount / max) * 100));
          const share = total > 0 ? `${Math.round((r.amount / total) * 100)}%` : "";
          return (
            <div key={r.label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
              <span className="truncate text-sm font-medium">{r.label}</span>
              <span className="text-sm font-semibold tabular-nums">
                {money(r.amount, ctx.curPick, ctx.fx)}
                {share && (
                  <span className="ml-1 text-xs font-normal text-neutral-500">{share}</span>
                )}
              </span>
              <div className="col-span-2 h-2 overflow-hidden rounded-full bg-current/6">
                <div
                  className="h-full rounded-full bg-emerald-500 dark:bg-emerald-400"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

export function StatsView({ ctx }: { ctx: AppCtx }) {
  const latestDate = useMemo(() => {
    const dates = ctx.data.entries
      .map((x) => dateOr(x.date))
      .filter(Boolean)
      .toSorted();
    return dates[dates.length - 1] ?? "";
  }, [ctx.data.entries]);
  const [range, setRange] = useState<RangeKey>(() => defaultRangeFor(latestDate));

  const from = useMemo(() => rangeFrom(range), [range]);
  const list = useMemo(
    () => ctx.data.entries.filter((e) => !from || dateOr(e.date) >= from),
    [ctx.data.entries, from],
  );
  const total = useMemo(() => entryTotal(list), [list]);
  const days = useMemo(() => spanDays(list), [list]);

  const byCat = useMemo(() => groupSum(list, (e) => String(e.category || "").trim()), [list]);
  const byStore = useMemo(() => groupSum(list, (e) => String(e.store || "").trim()), [list]);
  const byProduct = useMemo(
    () => groupSum(list, (e) => productById(ctx.data, e.product)?.name ?? ""),
    [ctx.data, list],
  );
  const byMonth = useMemo(
    () =>
      groupSum(list, (e) => String(dateOr(e.date)).slice(0, 7)).toSorted((a, b) =>
        a.label.localeCompare(b.label),
      ),
    [list],
  );
  const pva = useMemo(() => planVsActual(ctx.data, from), [ctx.data, from]);

  const calDays = useMemo(() => {
    const raw = purchaseHistoryDays(ctx.data);
    const out: Record<string, DayEntry[]> = {};
    for (const [iso, items] of Object.entries(raw)) {
      out[iso] = items.map((item) => ({
        key: item.id,
        label: item.label,
        right: money(item.amount, ctx.curPick, ctx.fx),
        onOpen: () => ctx.go({ kind: "entry-edit", id: item.id }),
      }));
    }
    return out;
  }, [ctx]);

  return (
    <div className="flex flex-col gap-3">
      <TabHero
        tone="emerald"
        icon={<StatsIcon />}
        title="Stats"
        summary={
          ctx.data.entries.length
            ? `${plural(ctx.data.entries.length, "purchase")} logged`
            : "Nothing logged yet"
        }
        kicker={from ? `Since ${from}` : "All time"}
        stats={[
          {
            value: list.length ? money(total, ctx.curPick, ctx.fx) : "—",
            label: "total spent",
          },
          {
            value: days ? money(total / days, ctx.curPick, ctx.fx) : "—",
            label: "per logged day",
          },
          { value: days ? plural(days, "day") : "—", label: "logged span" },
          {
            value: byCat[0]?.label ?? "—",
            label: byCat[0]
              ? `top · ${money(byCat[0].amount, ctx.curPick, ctx.fx)}`
              : "top category",
          },
        ]}
      >
        <div className="flex justify-center">
          <GlassTabs
            aria-label="Stats range"
            size="md"
            value={range}
            onValueChange={(v) => setRange(v as RangeKey)}
            options={RANGES}
            highlightClassName={TAB_HIGHLIGHT}
            className="!bg-white/75 shadow-xs backdrop-blur-md dark:!bg-neutral-900/75"
          />
        </div>
      </TabHero>

      {list.length === 0 ? (
        <Panel>
          <Hint>
            {latestDate
              ? `Nothing logged in this range — latest purchase was on ${latestDate}. Pick a wider range to inspect it.`
              : "Nothing logged yet. Record purchases on the Log tab to see category, store, product, and monthly breakdowns here."}
          </Hint>
        </Panel>
      ) : (
        <>
          <Panel>
            <SectionTitle>Spending by category</SectionTitle>
            <CategoryBars rows={byCat} total={total} ctx={ctx} />
          </Panel>
          <BarPanel title="By store" rows={byStore} total={total} ctx={ctx} />
          <BarPanel title="Top products" rows={byProduct.slice(0, 8)} total={total} ctx={ctx} />
          <BarPanel title="By month" rows={byMonth} total={total} ctx={ctx} />
        </>
      )}

      <Panel>
        <SectionTitle>Plan vs actual</SectionTitle>
        {pva.length === 0 ? (
          <Hint>
            No active baskets yet — build one on the Baskets tab to compare its daily estimate with
            real spending.
          </Hint>
        ) : (
          <div className="flex flex-col gap-3">
            {pva.map((r) => {
              const diff = r.actual - r.perDay;
              return (
                <div
                  key={r.id}
                  className="flex flex-col gap-1 border-b border-black/5 pb-2.5 last:border-b-0 last:pb-0 dark:border-white/10"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <strong className="font-semibold">{r.name}</strong>
                      {r.missing > 0 && (
                        <Pill text={`${plural(r.missing, "line")} unpriced`} colour="orange" />
                      )}
                    </div>
                    <span className="text-sm tabular-nums">
                      Plan {r.rows ? money(r.perDay, ctx.curPick, ctx.fx) : "—"}/d · Actual{" "}
                      {r.linked ? money(r.actual, ctx.curPick, ctx.fx) : "—"}/d
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                    {!r.linked ? (
                      <span>No linked purchases in this range</span>
                    ) : (
                      <>
                        <span>{plural(r.linked, "linked purchase")}</span>
                        {Math.abs(diff) >= 0.005 && (
                          <Pill
                            text={
                              diff > 0
                                ? `${money(diff, ctx.curPick, ctx.fx)} over plan`
                                : `${money(-diff, ctx.curPick, ctx.fx)} under plan`
                            }
                            colour={diff > 0 ? "orange" : "green"}
                          />
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            <Hint>
              Counts purchases linked to a product in each basket, spread over the logged days in
              this range.
            </Hint>
          </div>
        )}
      </Panel>

      <Panel>
        <SectionTitle>Purchase history</SectionTitle>
        <HistoryCalendar days={calDays} unit="purchase" />
      </Panel>
    </div>
  );
}
