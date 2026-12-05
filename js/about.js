/* ============ ABOUT SHEET ============
   Opened as a read-only sheet from Settings → About (the app's row): who the app is for,
   how its data is kept, what changed in each version, and a few details for support. Add a
   CHANGES entry (newest first) for every build handed out — the top one is the version
   shown everywhere. */
const ABOUT = {
  summary: "Compare grocery unit prices across stores, estimate shopping baskets, and track what you spend.",
  features: [
    "Products: record variations (packs), product versions and dated store prices; the cheapest " +
      "€/kg, €/l or €/pc is picked automatically, or you can pin your preferred pack.",
    "Baskets: estimate any period in unit prices and in whole packs, and compare the cheapest " +
      "single store against buying each product where it is cheapest.",
    "Log: record real purchases day by day, optionally linked to a product in your library.",
    "Stats: see spending by month, category, store and product, compare baskets against real " +
      "spend, and browse purchases on a month calendar.",
    "Currency: keep all prices in euro and view amounts in EUR, USD or VND with cached rates.",
    "Archive products and baskets you no longer buy without losing your spending history.",
  ],
};
const CHANGES = [
  {
    v: "1.0.0",
    date: "2026-12-05",
    what:
      "Initial public release: products with variations, versions and dated store prices, " +
      "unit-price comparison, basket cost estimates, purchase log and stats, currency " +
      "conversion, and backup/restore in Settings.",
  },
];
const APP_VERSION = CHANGES[0].v;
function runsIn() {
  return window.webxdc ? "Delta Chat (mini app)" : "Web browser";
}
function aboutHeroHtml() {
  return (
    '<div class="card about-hero"><img class="about-app" src="icon.png" alt="">' +
    '<h2 class="about-name">Wise Cart</h2>' +
    '<p class="about-ver">Version ' +
    esc(APP_VERSION) +
    " · updated " +
    esc(CHANGES[0].date) +
    "</p>" +
    '<p class="about-sum">' +
    esc(ABOUT.summary) +
    "</p></div>"
  );
}
function aboutFeaturesHtml() {
  return (
    '<div class="card"><div class="stat-t">What it does</div><ul class="about-list">' +
    ABOUT.features.map((f) => "<li>" + esc(f) + "</li>").join("") +
    "</ul></div>"
  );
}
function aboutDataHtml() {
  return (
    '<div class="stat-t set-group">Your data</div><div class="card set-list">' +
    setRow({
      icon: "saved",
      title: "Stays on this device",
      sub: "Nothing is uploaded. Erasing the app or this device's storage deletes it.",
    }) +
    setRow({
      icon: "offline",
      title: "Works offline",
      sub: "Prices, baskets and the log work offline. In a browser, only EUR exchange rates are fetched when you switch to USD or VND.",
    }) +
    setRow({
      icon: "backup",
      title: "Back up to keep a copy",
      sub: "Settings → Make a backup saves everything in one file you can restore later.",
    }) +
    "</div>"
  );
}
function aboutChangesHtml() {
  return (
    '<div class="card"><div class="stat-t">What\'s new</div><ul class="about-changes">' +
    CHANGES.map(
      (c) =>
        '<li><span class="pill tag-purple">' +
        esc(c.v) +
        '</span><span class="about-date">' +
        esc(c.date) +
        '</span><p class="about-what">' +
        esc(c.what) +
        "</p></li>",
    ).join("") +
    "</ul></div>"
  );
}
function aboutDetailsHtml() {
  let size = "unavailable";
  try {
    size = fmtSize(storageUse().app);
  } catch (e) {
    console.warn("Storage size unavailable:", e);
  }
  return (
    '<div class="card"><div class="stat-t">Details</div><div class="props about-props">' +
    prop("Version", esc(APP_VERSION), "#") +
    prop("Updated", esc(CHANGES[0].date), "◷") +
    prop("Runs in", esc(runsIn()), "▢") +
    prop(
      "Saved data",
      esc(size) +
        " · " +
        plural(state.products.length, "product") +
        " · " +
        plural(state.prices.length, "price") +
        " · " +
        plural(state.entries.length, "purchase"),
      "≡",
    ) +
    prop("Storage key", "<code>" + esc(LS) + "</code>", "⚿") +
    "</div></div>"
  );
}
function aboutHtml() {
  return (
    aboutHeroHtml() + aboutFeaturesHtml() + aboutDataHtml() + aboutChangesHtml() + aboutDetailsHtml()
  );
}
