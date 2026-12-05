/* ============ MODAL ROOT BINDINGS ============ */
function bindModal() {
  const root = modalRoot();
  root.addEventListener("click", (e) => {
    if ((e.target.dataset && e.target.dataset.closeBg) || e.target.closest("[data-close]")) {
      cancelModal();
      return;
    }
    if (prodUI) productClick(e);
    else if (baskUI) basketClick(e);
    else if (entUI) entryClick(e);
    else if (viewUI) viewClick(e);
  });
  root.addEventListener("input", (e) => {
    if (prodUI) productInput(e);
    else if (baskUI) basketInput(e);
    else if (entUI) entryInput(e);
  });
  root.addEventListener("change", (e) => {
    if (prodUI) productChange(e);
    else if (baskUI) basketChange(e);
    else if (entUI) entryChange(e);
  });
  root.addEventListener("keydown", (e) => {
    // an editable title is one line: Enter leaves it instead of adding a line break
    const inTitle = e.target.classList && e.target.classList.contains("modal-title");
    if (inTitle && e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      e.target.blur();
      return;
    }
    if (prodUI) productKey(e);
  });
}
