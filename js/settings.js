/* ============ SETTINGS PAGE ============
   Opened from the gear in the top bar (or ","), not a tab: the Category list (add, remove,
   colour), Currency (exchange rates), then Data and About lists (storage, backup, restore,
   erase; About and Help sheets). Settings changes apply at once, like the theme — no Save. */
function catRowHtml(t, i) {
  const swatches = COLOURS.map(
    (c) =>
      '<button type="button" class="swatch tag-' +
      c +
      (c === t.color ? " on" : "") +
      '" data-cat-i="' +
      i +
      '" data-cat-colour="' +
      c +
      '" title="' +
      c +
      '" aria-label="' +
      esc(t.name) +
      ": " +
      c +
      '" aria-pressed="' +
      (c === t.color) +
      '"></button>',
  ).join("");
  return (
    '<li class="opt-row"><span class="opt-name"><span class="pill tag-' +
    t.color +
    '">' +
    esc(t.name) +
    '</span></span><span class="swatches" role="group" aria-label="' +
    esc(t.name) +
    ' colour">' +
    swatches +
    '</span><button type="button" class="iconbtn opt-del" data-cat-del="' +
    i +
    '" title="Remove ' +
    esc(t.name) +
    '" aria-label="Remove ' +
    esc(t.name) +
    '">✕</button></li>'
  );
}
function catCardHtml() {
  const tags = state.settings.categories;
  const rows = tags.map((t, i) => catRowHtml(t, i)).join("");
  return (
    '<div class="card"><div class="stat-t">Categories <span class="opt-count">' +
    tags.length +
    '</span></div><p class="hint">The Category pill on products and purchases, the Products filter and ' +
    "the suggestions in both editors. Pick a colour for each. Removing one keeps it on records that already use it.</p>" +
    '<ul class="opt-list">' +
    rows +
    "</ul>" +
    '<form class="opt-add" id="cat-add"><input id="cat-new" placeholder="New category" ' +
    'aria-label="New category" maxlength="40"><button type="submit" class="btn">Add</button></form>' +
    "</div>"
  );
}
function appearanceHtml() {
  const cur = currentTheme();
  const btns = THEME_CHOICES.map(
    ([id, label, svg]) =>
      '<button type="button" class="seg-btn' +
      (id === cur ? " on" : "") +
      '" data-theme-choice="' +
      id +
      '" aria-pressed="' +
      (id === cur) +
      '">' +
      svg +
      "<span>" +
      label +
      "</span></button>",
  ).join("");
  return (
    '<div class="stat-t set-group">Appearance</div><div class="card set-list">' +
    '<div class="set-row theme-row">' +
    setIcon("theme") +
    '<span class="set-tx"><b>Theme</b><span>Follow system, light, or dark.</span></span>' +
    '<div class="seg" role="group" aria-label="Theme">' +
    btns +
    "</div></div></div>"
  );
}
function syncSettingsMeta() {
  const count = $("#sec-settings .opt-count");
  if (count) count.textContent = String(state.settings.categories.length);
  const sub = $("#sec-settings .data-list .set-row:first-child .set-tx span");
  if (sub) sub.innerHTML = storageLine();
}
function reindexCatRows() {
  document.querySelectorAll("#sec-settings .opt-list > .opt-row").forEach((row, idx) => {
    row.querySelectorAll("[data-cat-i]").forEach((b) => {
      b.dataset.catI = String(idx);
    });
    const del = row.querySelector("[data-cat-del]");
    if (del) del.dataset.catDel = String(idx);
  });
}
function renderSettings() {
  $("#sec-settings").innerHTML =
    appearanceHtml() + catCardHtml() + currencyCardHtml() + dataListHtml() + aboutListHtml();
}
function setCatColour(i, colour) {
  const t = state.settings.categories[i];
  if (!t || !COLOURS.includes(colour)) return;
  t.color = colour;
  saveState();
  const row = document.querySelectorAll("#sec-settings .opt-list > .opt-row")[i];
  if (!row) return renderSettings();
  const pill = row.querySelector(".opt-name .pill");
  if (pill) pill.className = "pill tag-" + colour;
  row.querySelectorAll("[data-cat-colour]").forEach((b) => {
    const on = b.dataset.catColour === colour;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  syncSettingsMeta();
}
async function removeCat(i) {
  const t = state.settings.categories[i];
  if (!t) return;
  const used =
    state.products.filter((x) => x.category === t.name).length +
    state.entries.filter((x) => x.category === t.name).length;
  const msg =
    "Remove “" + t.name + "”?\n\n" + plural(used, "record") + " use it and keep it.";
  if (used && !(await ask(msg, "Remove", true))) return;
  const idx = state.settings.categories.indexOf(t);
  if (idx < 0) return;
  state.settings.categories.splice(idx, 1);
  saveState();
  const row = document.querySelectorAll("#sec-settings .opt-list > .opt-row")[idx];
  if (!row) return renderSettings();
  row.classList.remove("opt-row");
  reindexCatRows();
  syncSettingsMeta();
  removeAnimated(row);
}
function addCat(name) {
  const tags = state.settings.categories;
  if (!name) return;
  if (tags.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
    tell("“" + name + "” is already in the list.");
    return;
  }
  // the first colour no value uses yet, so a new one stands apart
  const color = COLOURS.find((c) => c !== "gray" && !tags.some((t) => t.color === c)) || "gray";
  const tag = { name, color };
  tags.push(tag);
  saveState();
  const list = $("#sec-settings .opt-list");
  if (!list) return renderSettings();
  const row = htmlToEl(catRowHtml(tag, tags.length - 1));
  if (!row) return renderSettings();
  list.appendChild(row);
  animateIn(row);
  syncSettingsMeta();
  const inp = $("#cat-new");
  if (inp) {
    inp.value = "";
    inp.focus({ preventScroll: true });
  }
}
let tabBeforeSettings = "products";
function openSettings() {
  if (modalOpen()) return; // a dialog is modal: the page stays put until it closes
  if (ui.tab !== "settings") tabBeforeSettings = ui.tab;
  ui.tab = "settings";
  render();
}
function closeSettings() {
  if (modalOpen() || ui.tab !== "settings") return;
  ui.tab = tabBeforeSettings;
  render();
}

/* A category typed into an editor that the list does not have yet joins it on Save, so it gets
   a colour to set. A category the record already carried is left out: that is one the user
   removed from the list, and saving the record must not bring it back. */
function listCategory(name, before) {
  const c = String(name || "").trim();
  if (!c || c === String(before || "").trim()) return;
  const list = state.settings.categories;
  if (list.some((t) => t.name.toLowerCase() === c.toLowerCase())) return;
  list.push({ name: c, color: hashColour(c) });
}

/* ---- Currency card: display currency and cached EUR exchange rates ---- */
function currencyCardHtml() {
  return (
    '<div class="card"><div class="stat-t">Currency — ' +
    esc(CURRENCIES[shownCur()].name) +
    "</div>" +
    '<p class="hint">Amounts are stored and typed in euro; the header\'s currency menu (' +
    esc(curSym()) +
    ") shows them in USD or VND at the latest EUR rate. Rates are fetched at most every 12 h " +
    "and cached on this device, so the conversion works offline.</p>" +
    '<p class="hint" id="dt-fx-line">' +
    esc(fxStatus()) +
    "</p>" +
    '<div class="savebar"><button type="button" class="btn" id="dt-fx-refresh" title="Fetch today\'s rates now">Refresh rates</button></div></div>'
  );
}

/* ---- Data and About lists: storage, backup, restore, erase; version, help ----
   Data lives only in this device's localStorage. A backup is the one way to move it: in Delta
   Chat (window.webxdc) it is shared into the chat, where downloads do nothing; in a browser
   it downloads. Syncing with the vault through the chat comes later (references/webxdc.md §5). */
/* Every localStorage key this app writes. Erase clears exactly these; a new key joins here. */
const APP_KEYS = () => [LS, COLS_KEY, THEME_KEY, CUR_KEY, FX_KEY];
/* localStorage holds about 5 MB per origin, and Chrome and Arc give every file:// page the
   same origin, so free space counts every app opened from disk. Sizes are in characters,
   which is what browsers count against the quota. */
const STORAGE_QUOTA = 5 * 1024 * 1024;
const SET_ICONS = {
  theme:
    '<circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none" />',
  saved:
    '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" />',
  backup:
    '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" /><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />',
  restore:
    '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" /><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />',
  erase: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />',
  offline:
    '<path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.8M14.5 10.4A10 10 0 0 1 19 13" />' +
    '<path d="M2 9.5a14.5 14.5 0 0 1 4.2-2.7M10.6 5.6A14.5 14.5 0 0 1 22 9.5M12 20h.01" />',
  help:
    '<path d="M2.5 9L12 4.5 21.5 9 12 13.5z" /><path d="M6.5 11v4.5c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3V11M21.5 9v5" />',
};
function setIcon(name) {
  return (
    '<span class="set-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    SET_ICONS[name] +
    "</svg></span>"
  );
}
/* One row of a settings list: a button (with a chevron) when it has an id, else plain text. */
function setRow({ id = "", icon = "", lead = "", title, sub, danger = false }) {
  const tag = id ? "button" : "div";
  return (
    "<" +
    tag +
    (id ? ' type="button" id="' + id + '"' : "") +
    ' class="set-row' +
    (danger ? " danger" : "") +
    '">' +
    (lead || setIcon(icon)) +
    '<span class="set-tx"><b>' +
    esc(title) +
    "</b><span>" +
    sub +
    "</span></span>" +
    (id
      ? '<svg class="set-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M9 6l6 6-6 6" /></svg>'
      : "") +
    "</" +
    tag +
    ">"
  );
}
function fmtSize(n) {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / 1024 / 1024).toFixed(1) + " MB";
}
function storageUse() {
  const mine = APP_KEYS();
  let app = 0;
  let all = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) || "";
    const n = k.length + (localStorage.getItem(k) || "").length;
    all += n;
    if (mine.includes(k)) app += n;
  }
  return { app: app, all: all };
}
function storageLine() {
  let use;
  try {
    use = storageUse();
  } catch (e) {
    return "Storage size unavailable: " + esc(e.message || String(e));
  }
  const free = Math.max(0, STORAGE_QUOTA - use.all);
  const line =
    plural(state.products.length, "product") +
    " · " +
    plural(state.prices.length, "price") +
    " · " +
    plural(state.baskets.length, "basket") +
    " · " +
    plural(state.entries.length, "purchase") +
    "<br>" +
    fmtSize(use.app) +
    " used · " +
    fmtSize(free) +
    " available";
  return use.all / STORAGE_QUOTA < 0.7
    ? line
    : line + '<br><span class="warn">Almost full: back up, then erase old records.</span>';
}
function dataListHtml() {
  return (
    '<div class="stat-t set-group">Data</div><div class="card set-list data-list">' +
    setRow({ icon: "saved", title: "Safely saved on this device", sub: storageLine() }) +
    setRow({
      id: "dt-backup",
      icon: "backup",
      title: "Make a backup",
      sub: "All your products, prices, baskets, purchases and settings in one file.",
    }) +
    setRow({
      id: "dt-restore",
      icon: "restore",
      title: "Restore a backup",
      sub: "Bring back your prices and log from a backup file.",
    }) +
    setRow({
      id: "dt-erase",
      icon: "erase",
      title: "Erase everything",
      sub: "Deletes every product, price, basket and purchase on this device.",
      danger: true,
    }) +
    '</div><input id="dt-import" type="file" accept=".json,application/json" hidden>'
  );
}
function aboutListHtml() {
  return (
    '<div class="stat-t set-group">About</div><div class="card set-list">' +
    setRow({
      id: "dt-about",
      lead: '<img class="set-app" src="icon.png" alt="">',
      title: "Wise Cart",
      sub: "Version " + esc(APP_VERSION) + " · what it does, your data, what's new",
    }) +
    setRow({
      id: "dt-help",
      icon: "help",
      title: "Help",
      sub: "A quick guide to using the app.",
    }) +
    "</div>"
  );
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
async function makeBackup() {
  const name = "wise-cart-backup-" + today() + ".json";
  const text = JSON.stringify(state, null, 2);
  if (!window.webxdc) {
    download(name, text, "application/json");
    return;
  }
  try {
    await window.webxdc.sendToChat({
      file: { name: name, plainText: text },
      text: "Wise Cart backup · " + today(),
    });
  } catch (e) {
    tell("Backup failed: " + (e && e.message ? e.message : e));
  }
}
async function restoreBackup() {
  if (!window.webxdc) {
    $("#dt-import").click(); // its change handler reads the picked file
    return;
  }
  try {
    const [file] = await window.webxdc.importFiles({ extensions: [".json"] });
    if (file) await importBackup(await file.text());
  } catch (e) {
    tell("Restore failed: " + (e && e.message ? e.message : e));
  }
}
async function importBackup(text) {
  let p = null;
  try {
    p = JSON.parse(String(text || ""));
  } catch (err) {
    tell("Restore failed: the file is not a JSON backup (" + err.message + ").");
    return;
  }
  if (!p || !Array.isArray(p.products)) {
    tell("Restore failed: not a Wise Cart backup (no products list).");
    return;
  }
  const msg =
    "Replace everything on this device with this backup?\n\n" +
    plural(p.products.length, "product") +
    " · " +
    plural((p.prices || []).length, "price") +
    " · " +
    plural((p.baskets || []).length, "basket") +
    " · " +
    plural((p.entries || []).length, "purchase") +
    "\n\nThis cannot be undone.";
  if (!(await ask(msg, "Replace", true))) return;
  state = upgrade(p);
  saveState();
  render();
}
async function eraseEverything() {
  const msg =
    "Erase everything?\n\n" +
    plural(state.products.length, "product") +
    ", " +
    plural(state.prices.length, "price") +
    ", " +
    plural(state.baskets.length, "basket") +
    ", " +
    plural(state.entries.length, "purchase") +
    ", your settings and display choices are deleted from this device. " +
    "Make a backup first if you may want them back.\n\nThis cannot be undone.";
  if (!(await ask(msg, "Erase", true))) return;
  try {
    APP_KEYS().forEach((k) => localStorage.removeItem(k));
  } catch (e) {
    tell("Erase failed: " + (e && e.message ? e.message : e));
    return;
  }
  location.reload(); // start clean: data, layout, currency and theme back to a fresh install
}
function bindSettings() {
  $("#settings-btn").addEventListener("click", openSettings);
  const sec = $("#sec-settings");
  sec.addEventListener("submit", (e) => {
    if (e.target.id !== "cat-add") return;
    e.preventDefault();
    addCat($("#cat-new").value.trim());
  });
  const actions = {
    "dt-backup": makeBackup,
    "dt-restore": restoreBackup,
    "dt-erase": eraseEverything,
    "dt-about": () => openInfo("about"),
    "dt-help": () => openInfo("help"),
  };
  sec.addEventListener("click", (e) => {
    const el = e.target;
    const th = el.closest("[data-theme-choice]");
    const sw = el.closest("[data-cat-colour]");
    const del = el.closest("[data-cat-del]");
    const row = el.closest("button.set-row");
    if (th) chooseTheme(th.dataset.themeChoice);
    else if (sw) setCatColour(+sw.dataset.catI, sw.dataset.catColour);
    else if (del) removeCat(+del.dataset.catDel);
    else if (el.closest("#dt-fx-refresh")) refreshFx(true);
    else if (row && actions[row.id]) actions[row.id](); // inside the click: pickers need it
  });
  sec.addEventListener("change", (e) => {
    if (e.target.id !== "dt-import" || !e.target.files[0]) return;
    const r = new FileReader();
    r.onload = () => {
      e.target.value = ""; // allow re-picking the same file
      importBackup(r.result);
    };
    r.readAsText(e.target.files[0]);
  });
}
