import { baseUnit, unitLabel } from "@/lib/units";

/* Every amount is stored and typed in euro. The display currency (EUR · USD · VND) is a
   per-browser view preference like the theme, so it never reaches state or a backup:
   amounts are converted only when shown, at the latest EUR rate. */

export const CUR_KEY = "wise-cart-currency";
export const FX_KEY = "wise-cart-fx";
export const FX_MAX_AGE_MS = 12 * 3600 * 1000;

export type CurCode = "EUR" | "USD" | "VND";

export const CURRENCIES: Record<CurCode, { sym: string; name: string }> = {
  EUR: { sym: "€", name: "Euro" },
  USD: { sym: "$", name: "US dollar" },
  VND: { sym: "₫", name: "Vietnamese dong" },
};

export type FxRates = { USD: number; VND: number };
export type FxCache = {
  rates: FxRates;
  date: string;
  source: string;
  fetched: string;
};

type FxReply = FxRates & { date: string };

export const FX_SOURCES: {
  name: string;
  url: string;
  read: (d: unknown) => FxReply | null;
}[] = [
  {
    name: "open.er-api.com",
    url: "https://open.er-api.com/v6/latest/EUR",
    read: (d) => {
      const obj = d as {
        result?: string;
        rates?: Record<string, unknown>;
        time_last_update_unix?: number;
      } | null;
      if (
        obj &&
        obj.result === "success" &&
        obj.rates &&
        typeof obj.rates["USD"] === "number" &&
        typeof obj.rates["VND"] === "number" &&
        typeof obj.time_last_update_unix === "number"
      ) {
        return {
          USD: obj.rates["USD"],
          VND: obj.rates["VND"],
          date: new Date(obj.time_last_update_unix * 1000).toISOString().slice(0, 10),
        };
      }
      return null;
    },
  },
  {
    name: "fawazahmed0/currency-api",
    url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json",
    read: (d) => {
      const obj = d as { date?: string; eur?: Record<string, unknown> } | null;
      if (
        obj &&
        obj.eur &&
        typeof obj.eur["usd"] === "number" &&
        typeof obj.eur["vnd"] === "number" &&
        typeof obj.date === "string"
      ) {
        return { USD: obj.eur["usd"], VND: obj.eur["vnd"], date: obj.date };
      }
      return null;
    },
  },
];

export function loadFx(storage: Pick<Storage, "getItem"> = localStorage): FxCache | null {
  try {
    const raw = storage.getItem(FX_KEY);
    if (!raw) return null;
    const f = JSON.parse(raw) as Partial<FxCache> | null;
    if (f && f.rates && f.rates.USD > 0 && f.rates.VND > 0) {
      return f as FxCache;
    }
    return null;
  } catch {
    return null;
  }
}

export function loadCur(storage: Pick<Storage, "getItem"> = localStorage): CurCode {
  try {
    const c = storage.getItem(CUR_KEY);
    return c === "USD" || c === "VND" || c === "EUR" ? c : "EUR";
  } catch {
    return "EUR";
  }
}

export function saveCur(
  c: CurCode,
  storage: Pick<Storage, "setItem" | "removeItem"> = localStorage,
): void {
  try {
    if (c === "EUR") storage.removeItem(CUR_KEY);
    else storage.setItem(CUR_KEY, c);
  } catch (error) {
    console.warn("Currency not saved (storage unavailable):", error);
  }
}

/** The currency actually on screen: the pick, unless there is no rate for it yet. */
export function shownCur(curPick: CurCode, fx: FxCache | null): CurCode {
  return curPick !== "EUR" && fx && fx.rates[curPick] > 0 ? curPick : "EUR";
}

export function curSym(curPick: CurCode, fx: FxCache | null): string {
  return CURRENCIES[shownCur(curPick, fx)].sym;
}

export function fmtMoney(
  n: number | string,
  fine: boolean,
  curPick: CurCode,
  fx: FxCache | null,
): string {
  const c = shownCur(curPick, fx);
  const rate = c === "EUR" || !fx ? 1 : fx.rates[c];
  const v = Number(n) * rate;
  const dp = c === "VND" ? 0 : fine && Math.abs(v) < 1 ? 3 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: c,
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  }).format(v);
}

export const money = (n: number | string, curPick: CurCode, fx: FxCache | null): string =>
  fmtMoney(n, false, curPick, fx);

export const money3 = (n: number | string, curPick: CurCode, fx: FxCache | null): string =>
  fmtMoney(n, true, curPick, fx);

export const perUnit = (u: unknown, curPick: CurCode, fx: FxCache | null): string =>
  curSym(curPick, fx) + "/" + unitLabel(baseUnit(u));

export function unitText(up: number, unit: unknown, curPick: CurCode, fx: FxCache | null): string {
  return money3(up, curPick, fx) + "/" + unitLabel(baseUnit(unit));
}

export function fxLine(fx: FxCache | null): string {
  if (!fx) return "No exchange rates yet — every amount is shown in euro.";
  return (
    "1 € = $" +
    fx.rates.USD.toFixed(4) +
    " · ₫" +
    Math.round(fx.rates.VND).toLocaleString("en-US") +
    " · rates of " +
    fx.date +
    " (" +
    fx.source +
    ")"
  );
}

export function fxStatus(fx: FxCache | null, fxNote: string): string {
  return fxLine(fx) + (fxNote ? " · " + fxNote : "");
}

export async function fetchLatestFx(
  currentFx: FxCache | null,
  force: boolean,
  storage: Pick<Storage, "setItem"> = localStorage,
): Promise<{ fx: FxCache | null; note: string; updated: boolean }> {
  if (!force && currentFx && Date.now() - Date.parse(currentFx.fetched) < FX_MAX_AGE_MS) {
    return { fx: currentFx, note: "", updated: false };
  }
  const errors: string[] = [];
  const trySource = async (index: number): Promise<FxCache | null> => {
    const src = FX_SOURCES[index];
    if (!src) return null;
    try {
      const r = await fetch(src.url, { cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const got = src.read(await r.json());
      if (!got || !(got.USD > 0) || !(got.VND > 0)) {
        throw new Error("no USD/VND rate in the reply");
      }
      return {
        rates: { USD: got.USD, VND: got.VND },
        date: got.date,
        source: src.name,
        fetched: new Date().toISOString(),
      };
    } catch (error) {
      errors.push(src.name + ": " + (error instanceof Error ? error.message : String(error)));
      return trySource(index + 1);
    }
  };

  const next = await trySource(0);
  if (next) {
    let note = "";
    try {
      storage.setItem(FX_KEY, JSON.stringify(next));
    } catch {
      note = "rates not cached (storage unavailable)";
    }
    return { fx: next, note, updated: true };
  }
  console.warn("Exchange rates not refreshed —", errors.join("; "));
  const note = currentFx ? "offline — using the cached rates" : "could not fetch rates (offline?)";
  return { fx: currentFx, note, updated: false };
}
