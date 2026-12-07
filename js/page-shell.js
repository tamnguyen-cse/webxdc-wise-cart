/* Gallery layout picker: Auto fills 260px cards; the others fix the column count (css/phone.css
   caps Gallery at 2 on phones). A per-browser view preference like the theme, so it has its
   own localStorage key and never reaches state or a backup. */
const COLS_KEY = "wise-cart-cols";
const VIEWS = [
  ["", "Auto", "As many columns as fit"],
  ["1", "List", "1 column"],
  ["2", "Cards", "2 columns"],
  ["3", "Gallery", "3 columns"],
];
function loadCols() {
  try {
    const v = localStorage.getItem(COLS_KEY) || "";
    return VIEWS.some(([k]) => k === v) ? v : "";
  } catch (e) {
    return "";
  }
}
function colsSelect() {
  return (
    '<select id="cols" title="Layout">' +
    VIEWS.map(
      ([v, name, hint]) =>
        '<option value="' + v + '" title="' + hint + '"' + (v === ui.cols ? " selected" : "") +
        ">View: " + name + "</option>",
    ).join("") +
    "</select>"
  );
}
function chooseCols(v) {
  ui.cols = v;
  try {
    if (v) localStorage.setItem(COLS_KEY, v);
    else localStorage.removeItem(COLS_KEY);
  } catch (e) {
    console.warn("Layout not saved (storage unavailable):", e);
  }
  render();
}
const gridOpen = (key) =>
  '<div class="grid"' +
  (key ? ' data-page-grid="' + key + '"' : "") +
  (ui.cols ? ' data-cols="' + ui.cols + '"' : "") +
  ">";
/* Toolbar controls live in #tab-tools (see setTools): the search, the two pickers and each
   tab's New button, all outside the sections so they are never re-rendered with a list. */
function bindTools() {
  $("#tab-tools").addEventListener("click", (e) => {
    const el = e.target;
    if (el.closest("#pd-new")) return openProduct(null);
    if (el.closest("#bk-new")) return openBasket(null);
    if (el.closest("#en-new")) return openEntry(null);
  });
  // search: update only the list so #q / #lq stay mounted and keep focus/selection
  $("#tab-tools").addEventListener("input", (e) => {
    const id = e.target.id;
    if (id !== "q" && id !== "lq") return;
    if (id === "q") {
      ui.q = e.target.value;
      resetPage("products");
      renderProductsList();
    } else {
      ui.lq = e.target.value;
      resetPage("log");
      renderLogList();
    }
  });
  $("#tab-tools").addEventListener("change", (e) => {
    if (e.target.id === "cols") chooseCols(e.target.value);
    else if (e.target.id === "shelf") chooseShelf(e.target.value);
    else if (e.target.id === "f-cat") {
      ui.cat = e.target.value;
      resetPage("products");
      render();
    } else if (e.target.id === "f-sort") {
      ui.sort = e.target.value;
      resetPage("products");
      render();
    } else if (e.target.id === "f-store") {
      ui.store = e.target.value;
      resetPage("log");
      render();
    } else if (e.target.id === "f-range") {
      ui.range = e.target.value;
      render();
    }
  });
}
/* ============ PAGE SHELL: render dispatch + dialogs ============ */
let modalEl = null;
function modalRoot() {
  if (!modalEl) {
    modalEl = document.createElement("div");
    modalEl.id = "modal-root";
    document.body.appendChild(modalEl);
  }
  return modalEl;
}
function closeModal() {
  const back = (prodUI || baskUI) && editFromView;
  prodUI = null;
  baskUI = null;
  entUI = null;
  helpUI = false;
  infoUI = "";
  viewUI = null;
  editFromView = null;
  if (back && viewItem(back)) {
    viewUI = back; // an editor opened from a view goes back to it, unless the record was deleted
    render();
    return;
  }
  render();
  refocusRow();
}
/* Unsaved edits in the open editor (the view and the shortcut list have none). Each draft
   is compared with itself as it was when the editor opened, so opening and clicking around
   without changing anything is not dirty. */
function editorDirty() {
  if (prodUI) return prodUI.stamp !== JSON.stringify(productShape(prodUI.draft));
  if (baskUI) return baskUI.stamp !== JSON.stringify(basketShape(baskUI.draft));
  if (entUI) return entUI.stamp !== JSON.stringify(entryShape(entUI.draft));
  return false;
}
/* Esc, ✕ and the backdrop cancel: unsaved edits are dropped, after asking. */
async function cancelModal() {
  if (editorDirty() && !(await ask("Discard unsaved changes?", "Discard", true))) return;
  closeModal();
}
const PAGES = {
  products: "Products",
  baskets: "Baskets",
  log: "Log",
  stats: "Stats",
  settings: "Settings",
};
/* Each tab's heading tile has its own colour: a tag colour class, so both themes are covered.
   Give a new tab a colour no other tab uses. */
const PAGE_TINT = { products: "green", baskets: "orange", log: "blue", stats: "purple", settings: "gray" };
const archivedCount = (list) => {
  const n = list.length - live(list).length;
  return n ? " · " + n + " archived" : "";
};
/* The line under the page title: a short live summary of the tab (counts, latest date…). */
function pageSummary() {
  if (ui.tab === "products") {
    const stores = new Set(state.prices.map((x) => String(x.market || "").trim()).filter(Boolean));
    return (
      plural(live(state.products).length, "product") +
      " · " +
      plural(state.prices.length, "price") +
      " · " +
      plural(stores.size, "store") +
      archivedCount(state.products)
    );
  }
  if (ui.tab === "baskets") return plural(live(state.baskets).length, "basket") + archivedCount(state.baskets);
  if (ui.tab === "log") {
    const dates = state.entries.map((x) => x.date).filter(Boolean).sort();
    const n = plural(state.entries.length, "purchase");
    return dates.length ? n + " · latest " + dates[dates.length - 1] : n;
  }
  if (ui.tab === "stats") {
    const from = rangeFrom();
    const n = state.entries.filter((x) => !from || String(x.date || "") >= from).length;
    const range = (RANGES.find((r) => r[0] === String(ui.range || "30")) || RANGES[0])[1];
    return range + " · " + plural(n, "purchase");
  }
  return "Theme, categories, currency, data on this device, about";
}
/* The active tab's toolbar sits in the tab bar: inline when it fits, wrapped below when not. */
function setTools(html) {
  $("#tab-tools").innerHTML = html;
}
let shownTab = "";
let lastWinY = 0; // window.scrollY the top bar last reacted to (bindBarScroll)
function render() {
  showCurChoice();
  if (ui.tab !== shownTab) {
    shownTab = ui.tab;
    $(".hdr")?.classList.remove("bar-hide");
    $(".tabs")?.classList.remove("bar-compact");
    lastWinY = Math.max(0, window.scrollY);
  }
  const title = PAGES[ui.tab] || PAGES.products;
  // the page heading shows the same line icon as the active tab (Settings: the gear's)
  const tabIcon = document.querySelector(
    ui.tab === "settings" ? "#settings-btn svg" : '.tab[data-t="' + ui.tab + '"] .tab-ic svg',
  );
  $("#settings-btn").classList.toggle("on", ui.tab === "settings");
  $("#page-icon").replaceChildren(tabIcon.cloneNode(true));
  $("#page-icon").className = "page-icon tag-" + (PAGE_TINT[ui.tab] || "gray");
  $("#page-title").textContent = title;
  $("#page-sub").textContent = pageSummary();
  document
    .querySelectorAll(".tab")
    .forEach((b) => b.classList.toggle("on", b.dataset.t === ui.tab));
  placeTabIndicator();
  document
    .querySelectorAll(".sec")
    .forEach((s) => s.classList.toggle("on", s.id === "sec-" + ui.tab));
  setTools("");
  if (ui.tab === "products") renderProducts();
  else if (ui.tab === "baskets") renderBaskets();
  else if (ui.tab === "log") renderLog();
  else if (ui.tab === "stats") renderStats();
  else renderSettings();
  renderModal();
}
/* Which dialog is showing — re-rendering the same one keeps its scroll and focused field. */
function modalKey() {
  if (prodUI) return "prod:" + prodUI.draft.id;
  if (baskUI) return "basket:" + baskUI.draft.id;
  if (entUI) return "entry:" + entUI.draft.id;
  if (viewUI) return "view:" + viewUI.kind + ":" + viewUI.id;
  if (infoUI) return "info:" + infoUI;
  return helpUI ? "help" : "";
}
let shownModal = "";
function focusedFieldSelector(root) {
  const el = document.activeElement;
  if (!el || !root.contains(el)) return "";
  if (el.id) return "#" + el.id;
  const cls = el.classList[0];
  if (!cls) return "";
  const ds = Object.keys(el.dataset);
  return "." + cls + ds.map((k) => "[data-" + k + '="' + el.dataset[k] + '"]').join("");
}
/* Keep .modal-bg and .modal mounted while a dialog is open so updates never replay the
   sheet-up / pop-in / fade-in entrance animation. Only opening from closed mounts fresh. */
function mountModal(root, html, same, barHide) {
  if (!html) {
    root.innerHTML = "";
    return;
  }
  const existing = root.querySelector(".modal");
  if (!existing) {
    root.innerHTML = html;
    return;
  }
  const tmp = document.createElement("template");
  tmp.innerHTML = html;
  const next = tmp.content.querySelector(".modal");
  if (!next) {
    root.innerHTML = html;
    return;
  }
  existing.className = next.className;
  existing.setAttribute("aria-label", next.getAttribute("aria-label") || "");
  const oldBar = existing.querySelector(".modal-bar");
  const newBar = next.querySelector(".modal-bar");
  const oldBody = existing.querySelector(".modal-body");
  const newBody = next.querySelector(".modal-body");
  if (oldBar && newBar) {
    oldBar.className = newBar.className;
    if (same && barHide) oldBar.classList.add("bar-hide");
    oldBar.replaceChildren(...newBar.childNodes);
  }
  if (oldBody && newBody) {
    oldBody.replaceChildren(...newBody.childNodes);
    if (!same) oldBody.scrollTop = 0;
  } else {
    existing.replaceChildren(...next.childNodes);
  }
}
function renderModal() {
  syncBackButton();
  const root = modalRoot();
  const key = modalKey();
  const same = key && key === shownModal;
  const body = root.querySelector(".modal-body");
  const scroll = same && body ? body.scrollTop : 0;
  const barHide = same && !!root.querySelector(".modal-bar.bar-hide");
  const focusSel = same ? focusedFieldSelector(root) : "";
  let html = "";
  if (prodUI) html = productModalHtml();
  else if (baskUI) html = basketModalHtml();
  else if (entUI) html = entryModalHtml();
  else if (viewUI) html = viewModalHtml();
  else if (infoUI) html = infoModalHtml();
  else if (helpUI) html = helpModalHtml();
  mountModal(root, html, same, barHide);
  shownModal = html ? modalKey() : "";
  lastModalY = same ? scroll : 0;
  if (same) {
    const nb = root.querySelector(".modal-body");
    if (nb) nb.scrollTop = scroll;
    const f = focusSel && root.querySelector(focusSel);
    if (f) f.focus({ preventScroll: true });
  }
  syncModalTopPad(root);
  renderDatalists();
  setBgInert(modalOpen());
  shortcutTitles();
}
/* On phones and tablets (.modal-bar is absolute), keep .modal-body's top padding below a wrapped bar. */
function syncModalTopPad(root) {
  const bar = root.querySelector(".modal-bar");
  const body = root.querySelector(".modal-body");
  if (!bar || !body) return;
  const compact = window.matchMedia("(max-width: 1024px), (hover: none) and (pointer: coarse)").matches;
  if (!compact) {
    body.style.paddingTop = "";
    return;
  }
  const phone = window.matchMedia("(max-width: 760px)").matches;
  const base = phone ? 56 : 60;
  const gap = phone ? 12 : body.closest(".modal.sm") ? 16 : 24;
  body.style.paddingTop = bar.offsetHeight > base ? bar.offsetHeight + gap + "px" : "";
}
/* While a dialog is open the page behind it is inert: no clicks, no tab focus. */
function setBgInert(on) {
  on = on || !!askUI; // the ask dialog can outlive the dialog that opened it
  // the page behind stays put, so the sheet's body is the only thing that scrolls
  document.documentElement.classList.toggle("modal-open", on);
  [".hdr", ".main"].forEach((sel) => {
    const el = document.querySelector(sel);
    if (!el) return;
    if (on) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  });
}
/* Notion page peek: a bar with the breadcrumb on the left and the actions + ✕ on the right,
   then the page itself (big title + body) scrolling under it.
   opts: { crumb, title, body, bar (action buttons html), size,
           titleId — makes the title the record's editable name field,
           placeholder — shown while an editable title is empty }
   size: "" = wide peek (a record's view and editor), "sm" = 560 px helper dialog. */
function titleHtml(opts) {
  if (opts.titleId)
    return (
      '<h1 class="modal-title" id="' +
      opts.titleId +
      '" contenteditable="plaintext-only" spellcheck="false" title="Click to rename"' +
      ' data-placeholder="' +
      esc(opts.placeholder || "Untitled") +
      '">' +
      esc(opts.title) +
      "</h1>"
    );
  return opts.title ? '<h1 class="modal-title">' + esc(opts.title) + "</h1>" : "";
}
/* Text of an editable title: one line, spaces collapsed. */
function titleText(el) {
  return el.textContent.replace(/\s+/g, " ");
}
function modalWrap(opts) {
  return (
    '<div class="modal-bg" data-close-bg="1"><div class="modal' +
    (opts.size ? " " + opts.size : "") +
    '" role="dialog" aria-modal="true" aria-label="' +
    esc(opts.title || opts.crumb) +
    '">' +
    '<div class="modal-bar' +
    (opts.extra ? " has-extra" : "") +
    '"><span class="modal-crumb">' +
    esc(opts.crumb) +
    "</span>" +
    (opts.extra ? '<div class="bar-actions bar-extra">' + opts.extra + "</div>" : "") +
    '<div class="bar-actions">' +
    (opts.bar || "") +
    '<button class="iconbtn" data-close="1" title="Close (Esc)" aria-label="Close">✕</button>' +
    "</div></div>" +
    '<div class="modal-body">' +
    titleHtml(opts) +
    opts.body +
    "</div></div></div>"
  );
}
