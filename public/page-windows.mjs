// Library, inventory and printing are modal windows that fill the working area like a page. This keeps them
// between title bar and status line and lets one click on the menu leave them, as with every other page.
const pages = "dialog:is(.iv-dialog,.fl-dialog,.pc-dialog)";

export function mountPageWindows(root) {
  const top = root.querySelector(".pgb-top"), bottom = root.querySelector(".lp-output");
  const place = () => {
    root.style.setProperty("--page-top", `${Math.round(top.getBoundingClientRect().bottom)}px`);
    root.style.setProperty("--page-bottom", `${Math.round(bottom.getBoundingClientRect().height)}px`);
  };
  const observer = new ResizeObserver(place);
  observer.observe(top);
  observer.observe(bottom);
  place();
  root.addEventListener("click", event => {
    const dialog = event.target;
    if (!(dialog instanceof HTMLDialogElement) || !dialog.matches(pages) || !event.isTrusted) return;
    const box = dialog.getBoundingClientRect(), {clientX: x, clientY: y} = event;
    if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return;
    // The window decides itself whether it may close (unsaved entries), exactly as with Escape.
    if (!dialog.dispatchEvent(new Event("cancel", {cancelable: true}))) return;
    dialog.close();
    document.elementFromPoint(x, y)?.closest("button,summary,a,input")?.click();
  });
}
