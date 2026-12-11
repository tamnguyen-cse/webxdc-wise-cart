/**
 * OS / Light / Dark. A per-device display choice, so it has its own localStorage key and never
 * reaches the data or a backup. index.html applies it before first paint.
 */

export const THEME_KEY = "wise-cart-theme";
export type Theme = "os" | "light" | "dark";

export const THEME_CHOICES: readonly { value: Theme; label: string }[] = [
  { value: "os", label: "OS" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function currentTheme(): Theme {
  const t = document.documentElement.dataset.theme;
  return t === "light" || t === "dark" ? t : "os";
}

export function chooseTheme(mode: Theme): void {
  if (mode === "os") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = mode;
  try {
    if (mode === "os") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, mode);
  } catch (error) {
    console.warn("Theme not saved (storage unavailable):", error);
  }
}
