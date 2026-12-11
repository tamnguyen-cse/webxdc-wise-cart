/* Units and number/date helpers.
   Prices are only comparable inside one family — mass (g, kg), volume (ml, l), count (piece).
   Every comparison happens on the unit price: what you paid divided by the amount in the pack,
   expressed per base unit (€/kg, €/l, €/pc). */

export const UNITS = ["kg", "g", "l", "ml", "piece"] as const;
export type Unit = (typeof UNITS)[number];

export const UNIT_FULL: Record<Unit, string> = {
  kg: "kilogram",
  g: "gram",
  l: "liter",
  ml: "milliliter",
  piece: "piece",
};

export const UNIT_BASE: Record<Unit, "kg" | "l" | "piece"> = {
  g: "kg",
  kg: "kg",
  ml: "l",
  l: "l",
  piece: "piece",
};

export const UNIT_SCALE: Record<Unit, number> = {
  g: 0.001,
  kg: 1,
  ml: 0.001,
  l: 1,
  piece: 1,
};

export function uid(): string {
  return "x" + Math.random().toString(36).slice(2, 9);
}

export function today(now: Date = new Date()): string {
  return (
    now.getFullYear() +
    "-" +
    String(now.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(now.getDate()).padStart(2, "0")
  );
}

/** "1 entry", "2 entries", "2 days": a consonant + y takes -ies, everything else -s. */
export function plural(n: number, word: string): string {
  if (n === 1) return n + " " + word;
  return n + " " + (/[^aeiou]y$/.test(word) ? word.slice(0, -1) + "ies" : word + "s");
}

export function qty(n: number | string): string {
  const v = Number(n);
  return Number.isInteger(v) ? String(v) : String(Math.round(v * 1000) / 1000);
}

/**
 * Numbers as typed or hand-written: "1,5" is read as 1.5 (a comma decimal, not a thousands mark —
 * everything counted here is grocery-sized).
 */
export function toNum(v: unknown): number {
  if (v === "" || v === null || v === undefined) return NaN;
  return parseFloat(String(v).trim().replace(",", "."));
}

/** Keeps "" for an empty or non-numeric field instead of NaN. */
export function numOrEmpty(v: unknown): number | "" {
  const n = toNum(v);
  return Number.isNaN(n) ? "" : Math.round(n * 10000) / 10000;
}

export const dateOr = (d: unknown): string => String(d || "").slice(0, 10);

export function normUnit(u: unknown): Unit | "" {
  const s = String(u || "")
    .trim()
    .toLowerCase();
  if (["kg", "kilo", "kilogram", "kilograms"].includes(s)) return "kg";
  if (["g", "gr", "gram", "grams"].includes(s)) return "g";
  if (["l", "lt", "liter", "litre", "liters", "litres"].includes(s)) return "l";
  if (["ml", "milliliter", "millilitre", "milliliters", "millilitres"].includes(s)) return "ml";
  if (["piece", "pieces", "pc", "pcs", "kpl", "unit", "units", "each", "ea", "pack"].includes(s)) {
    return "piece";
  }
  return "";
}

export const baseUnit = (u: unknown): "kg" | "l" | "piece" => {
  const n = normUnit(u);
  return n ? UNIT_BASE[n] : "piece";
};

/** Data keeps "piece", the screen says "pc" (same in singular and plural). */
export const unitLabel = (u: unknown): string => {
  const n = normUnit(u) || "piece";
  return n === "piece" ? "pc" : n;
};

export const unitScale = (u: unknown): number => {
  const n = normUnit(u);
  return n ? UNIT_SCALE[n] : 1;
};

/** amount + unit -> the same amount in base units (kg / l / piece); null when unusable. */
export function toBase(amount: unknown, unit: unknown): number | null {
  const a = toNum(amount);
  const u = normUnit(unit);
  if (!(a > 0) || !u) return null;
  return a * UNIT_SCALE[u];
}

/** A pack written the way it is sold: "1 l", "0.5 kg", "10 pc". */
export const packText = (amount: number | string, unit: unknown): string =>
  qty(amount) + " " + unitLabel(unit);
