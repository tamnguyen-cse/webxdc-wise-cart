/* ============ HELP SHEET ============
   Opened as a read-only sheet from Settings → Help: a short guide in plain steps, then
   touch tips (phones and tablets only) and the keyboard shortcuts (hidden on phones, which
   have no keyboard — the .touch-only / .kbd-only rules in css/settings.css and css/phone.css). */
const HELP = {
  steps: [
    [
      "Add a product and its prices",
      "Products tab → New: name, unit, variations (packs) and store prices. The cheapest " +
        "€/kg, €/l or €/pc is picked automatically.",
    ],
    [
      "Check history or pin a pack",
      "Tap a product card to see ranked variations and receipt history. Edit to add new " +
        "prices, versions, or pin a preferred variation.",
    ],
    [
      "Estimate a basket",
      "Baskets tab → New: pick products, amounts and period days to see unit cost, " +
        "whole-pack cost and the cheapest single store.",
    ],
    [
      "Log what you spent",
      "Log tab → Log purchase: record date, store, amount and an optional linked product, " +
        "then check Stats and the purchase calendar.",
    ],
    [
      "Make it yours",
      "Settings: edit category colours, refresh currency rates, and make or restore a backup.",
    ],
  ],
  touch: [
    "Swipe the page sideways to switch tabs.",
    "Swipe down on an open product or basket card to close it.",
    "Scroll down to hide the top bar; scroll up to bring it back.",
  ],
};
function helpStepsHtml() {
  return (
    '<div class="card"><div class="stat-t">Quick guide</div><ol class="help-steps">' +
    HELP.steps
      .map(([title, text]) => "<li><b>" + esc(title) + "</b><span>" + esc(text) + "</span></li>")
      .join("") +
    "</ol></div>"
  );
}
function helpTouchHtml() {
  return (
    '<div class="card touch-only"><div class="stat-t">On a phone or tablet</div>' +
    '<ul class="about-list">' +
    HELP.touch.map((t) => "<li>" + esc(t) + "</li>").join("") +
    "</ul></div>"
  );
}
function guideHtml() {
  return (
    helpStepsHtml() +
    helpTouchHtml() +
    '<div class="card kbd-only"><div class="stat-t">Keyboard shortcuts</div>' +
    shortcutsHtml() +
    "</div>"
  );
}

/* ============ INFO SHEETS (About, Help) ============
   Read-only dialogs over Settings: a bottom sheet on phones that a swipe down closes (VIEW
   SWIPE), a centred page peek on wider screens. No editing, so nothing to save. */
function infoModalHtml() {
  const about = infoUI === "about";
  return modalWrap({
    crumb: "Settings / " + (about ? "About" : "Help"),
    title: about ? "About" : "Help",
    body: about ? aboutHtml() : guideHtml(),
    size: "sm",
  });
}
function openInfo(name) {
  if (modalOpen()) return;
  infoUI = name;
  renderModal();
}
