/* ============ ARCHIVE — retire a record without losing it ============
   `archived: "YYYY-MM-DD"` on a product or basket hides it from its tab's list, from the
   product pickers in baskets and the Log, and from Stats' plan vs actual; anything that
   already references it keeps working, and purchases linked to it still count. Each tab's
   shelf select (Active / Archive) lists the archived ones; their view offers Restore and
   Delete forever. Archiving has no button of its own: Delete on an active record offers it. */
const live = (list) => list.filter((x) => !x.archived);
const shelfOn = () => !!ui.shelf[ui.tab];
const shelfList = (list) => list.filter((x) => !!x.archived === shelfOn());
function shelfSelect(list) {
  const n = list.length - live(list).length;
  return (
    '<select id="shelf" title="Active or archived records">' +
    '<option value=""' + (shelfOn() ? "" : " selected") + ">Active (" + (list.length - n) + ")</option>" +
    '<option value="1"' + (shelfOn() ? " selected" : "") + ">Archive (" + n + ")</option></select>"
  );
}
function chooseShelf(v) {
  ui.shelf[ui.tab] = !!v;
  resetPage(ui.tab);
  render();
}
function setArchived(x, on) {
  if (on) x.archived = today();
  else delete x.archived;
  saveState();
  closeModal();
}
const archivedNote = (x) => (x.archived ? " · archived " + x.archived : "");
/* Resolves true to go on deleting; archiving happens here and resolves false. */
async function confirmDelete(x, name, uses, detail) {
  if (x.archived) {
    const msg = 'Delete "' + name + '" forever?' + (detail ? "\n\n" + detail : "");
    return ask(msg, "Delete forever", true);
  }
  const lead = uses ? '"' + name + '" is used by ' + uses + "." : 'Delete "' + name + '"?';
  const pick = await choose(
    lead + "\n\nArchive it to hide it from lists and new use while keeping its history — " +
      "or delete it. Deleting cannot be undone." + (detail ? "\n\n" + detail : ""),
    [["", "Cancel", ""], ["delete", "Delete", "danger"], ["archive", "Archive", "primary"]],
  );
  if (pick === "archive") setArchived(x, true);
  return pick === "delete";
}
