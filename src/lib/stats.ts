import { estimateFromShape } from "@/lib/comparison";
import {
  type AppState,
  type Entry,
  basketToDraft,
  basketShape,
  entryName,
  live,
  productById,
} from "@/lib/model";
import { dateOr, today, toNum } from "@/lib/units";

export type RangeKey = "30" | "90" | "365" | "all";
export const RANGES: readonly { value: RangeKey; label: string }[] = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "Year" },
  { value: "all", label: "All" },
];

export function rangeFrom(r: RangeKey, now: Date = new Date()): string {
  if (r === "all") return "";
  const n = Math.max(1, parseInt(r, 10) || 30);
  const t = new Date(now);
  t.setHours(12, 0, 0, 0);
  t.setDate(t.getDate() - (n - 1));
  return t.toISOString().slice(0, 10);
}

export const entryTotal = (list: Entry[]): number =>
  list.reduce((sum, e) => sum + (toNum(e.amount) || 0), 0);

const WDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function dayLabel(d: string): string {
  if (!d) return "No date";
  const t = Date.parse(d + "T00:00:00");
  if (Number.isNaN(t)) return d;
  return WDAYS[new Date(t).getDay()] + " " + d;
}

export function spanDays(list: Entry[]): number {
  const dates = list
    .map((e) => dateOr(e.date))
    .filter(Boolean)
    .toSorted();
  if (!dates.length) return 0;
  const a = Date.parse(dates[0] + "T00:00:00");
  const b = Date.parse(dates[dates.length - 1] + "T00:00:00");
  if (Number.isNaN(a) || Number.isNaN(b)) return 1;
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}

export function groupSum(
  list: Entry[],
  keyOf: (e: Entry) => string,
): { label: string; amount: number }[] {
  const map = new Map<string, number>();
  for (const e of list) {
    const k = keyOf(e);
    if (!k) continue;
    map.set(k, (map.get(k) || 0) + (toNum(e.amount) || 0));
  }
  return [...map.entries()]
    .map(([label, amount]) => ({ label, amount }))
    .toSorted((a, b) => b.amount - a.amount);
}

export type PlanVsActualRow = {
  id: string;
  name: string;
  perDay: number;
  actual: number;
  linked: number;
  missing: number;
  rows: number;
};

export function planVsActual(s: AppState, from: string): PlanVsActualRow[] {
  const inRange = s.entries.filter((e) => !from || dateOr(e.date) >= from);
  const days = spanDays(inRange) || 1;
  return live(s.baskets).map((b) => {
    const est = estimateFromShape(s, basketShape(s, basketToDraft(s, b.id)));
    const pids = new Set(est.rows.map((r) => r.product.id));
    const linked = inRange.filter((e) => e.product && pids.has(e.product));
    return {
      id: b.id,
      name: b.name || "Untitled basket",
      perDay: est.perDay,
      actual: entryTotal(linked) / days,
      linked: linked.length,
      missing: est.missing,
      rows: est.rows.length,
    };
  });
}

export type HistoryDayItem = {
  id: string;
  label: string;
  amount: number;
};

export function purchaseHistoryDays(s: AppState): Record<string, HistoryDayItem[]> {
  const days: Record<string, HistoryDayItem[]> = {};
  const sorted = s.entries.toSorted(
    (a, b) =>
      dateOr(b.date).localeCompare(dateOr(a.date)) || String(b.id).localeCompare(String(a.id)),
  );
  for (const e of sorted) {
    const d = dateOr(e.date);
    if (!d) continue;
    const bits = [entryName(s, e)];
    if (e.store) bits.push(e.store);
    (days[d] = days[d] || []).push({
      id: e.id,
      label: bits.join(" · "),
      amount: toNum(e.amount) || 0,
    });
  }
  return days;
}

export function shiftMonth(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}

export function lastDayIn(days: Record<string, unknown[]>, month: string): string {
  return (
    Object.keys(days)
      .filter((d) => d.startsWith(month + "-") && days[d].length > 0)
      .toSorted()
      .pop() || ""
  );
}

export function defaultCalendarMonth(days: Record<string, unknown[]>): string {
  return (Object.keys(days).toSorted().pop() || today()).slice(0, 7);
}

export function productNameForEntry(s: AppState, e: Entry): string {
  return productById(s, e.product)?.name ?? "";
}
