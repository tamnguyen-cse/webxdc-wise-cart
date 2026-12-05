/* ============ UNITS ============
   Prices are only comparable inside one family — mass (g, kg), volume (ml, l), count
   (piece). Every comparison happens on the **unit price**: what you paid divided by the
   amount in the pack, expressed per base unit (€/kg, €/l, €/pc). That is what makes a
   400 g pack comparable with a 1 kg pack, and what "price per performance" means here. */
const UNITS = ["kg", "g", "l", "ml", "piece"];
const UNIT_FULL = { kg: "kilogram", g: "gram", l: "liter", ml: "milliliter", piece: "piece" };
const UNIT_BASE = { g: "kg", kg: "kg", ml: "l", l: "l", piece: "piece" };
const UNIT_SCALE = { g: 0.001, kg: 1, ml: 0.001, l: 1, piece: 1 };
function normUnit(u) {
  const s = String(u || "")
    .trim()
    .toLowerCase();
  if (["kg", "kilo", "kilogram", "kilograms"].includes(s)) return "kg";
  if (["g", "gr", "gram", "grams"].includes(s)) return "g";
  if (["l", "lt", "liter", "litre", "liters", "litres"].includes(s)) return "l";
  if (["ml", "milliliter", "millilitre", "milliliters", "millilitres"].includes(s)) return "ml";
  if (["piece", "pieces", "pc", "pcs", "kpl", "unit", "units", "each", "ea", "pack"].includes(s)) return "piece";
  return "";
}
const baseUnit = (u) => UNIT_BASE[normUnit(u)] || "piece";
/* How a unit is shown: data keeps "piece", the screen says "pc" (same in singular and plural). */
const unitLabel = (u) => (normUnit(u) || "piece") === "piece" ? "pc" : normUnit(u);
const unitScale = (u) => UNIT_SCALE[normUnit(u)] || 1;
const perUnit = (u) => curSym() + "/" + unitLabel(baseUnit(u));
/* amount + unit → the same amount in base units (kg / l / piece); null when unusable */
function toBase(amount, unit) {
  const a = toNum(amount);
  const u = normUnit(unit);
  if (!(a > 0) || !u) return null;
  return a * UNIT_SCALE[u];
}
/* A pack written the way it is sold: "1 l", "0.5 kg", "10 pc" */
const packText = (amount, unit) => qty(amount) + " " + unitLabel(unit);
/* short = bare unit names, for table cells too narrow for "kg (kilogram)" */
const unitOpts = (sel, short) => {
  const s = normUnit(sel);
  return UNITS.map(
    (u) =>
      '<option value="' + u + '"' + (u === s ? " selected" : "") + ">" + unitLabel(u) + (short ? "" : " (" + UNIT_FULL[u] + ")") + "</option>",
  ).join("");
};
