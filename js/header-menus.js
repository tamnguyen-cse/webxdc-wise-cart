/* ============ HEADER MENUS ============
   The theme and the currency are popovers of the same shape: a button, a menu of
   menuitemradio choices, the current one ticked. Only one is open at a time. */
const MENUS = ["theme", "cur"];
const menuItems = (name) => [...document.querySelectorAll("#" + name + "-menu [role=menuitemradio]")];
const openMenuName = () => MENUS.find((m) => !$("#" + m + "-menu").hidden) || "";
function toggleMenu(name, open) {
  MENUS.forEach((m) => {
    $("#" + m + "-menu").hidden = !(open && m === name);
    $("#" + m + "-btn").setAttribute("aria-expanded", String(open && m === name));
  });
  if (!open) return;
  const items = menuItems(name);
  (items.find((it) => it.getAttribute("aria-checked") === "true") || items[0]).focus();
}
function closeMenu(name) {
  toggleMenu(name, false);
  $("#" + name + "-btn").focus();
}
/* An open menu owns the keyboard: Esc closes it, ↑↓ move between choices. */
function onMenuKey(e) {
  const name = openMenuName();
  const items = menuItems(name);
  if (e.key === "Escape") closeMenu(name);
  else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
  } else return;
  e.preventDefault();
}
function bindMenus() {
  MENUS.forEach((m) =>
    $("#" + m + "-btn").addEventListener("click", () => toggleMenu(m, openMenuName() !== m)),
  );
  document.addEventListener("click", (e) => {
    if (openMenuName() && !e.target.closest(".menu-wrap")) toggleMenu("", false);
  });
}
