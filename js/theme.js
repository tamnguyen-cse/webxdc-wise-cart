/* ============ THEME ============
   "os" follows prefers-color-scheme (no data-theme attribute); "light"/"dark" force one.
   A per-browser display preference, so it lives in its own localStorage key, not in state
   (and never reaches a backup). index.html applies it before first paint. */
const THEME_KEY = "wise-cart-theme";
function applyTheme(mode) {
  if (mode === "light" || mode === "dark") document.documentElement.dataset.theme = mode;
  else delete document.documentElement.dataset.theme;
}
/* The button shows the chosen mode's icon; the menu ticks it. */
function showThemeChoice() {
  const cur = document.documentElement.dataset.theme || "os";
  menuItems("theme").forEach((it) => {
    const on = it.dataset.themeChoice === cur;
    it.setAttribute("aria-checked", String(on));
    if (on) {
      $("#theme-btn").innerHTML = it.querySelector(".ico").outerHTML;
      $("#theme-btn").title = "Theme: " + it.textContent.trim();
    }
  });
}
function chooseTheme(mode) {
  applyTheme(mode);
  try {
    if (mode === "os") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, mode);
  } catch (e) {
    console.warn("Theme not saved (storage unavailable):", e);
  }
  showThemeChoice();
  closeMenu("theme");
}
function bindTheme() {
  showThemeChoice();
  menuItems("theme").forEach((it) =>
    it.addEventListener("click", () => chooseTheme(it.dataset.themeChoice)),
  );
}
