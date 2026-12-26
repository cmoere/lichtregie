"use strict";

// The window describes its menus as plain data; here they become the menu bar of macOS. Nothing but text, checks,
// shortcuts and a few known roles is taken over, a click only sends the place of the entry back to the window.
const roles = new Set(["cut", "copy", "paste", "minimize", "zoom"]);
const accelerator = /^(?:(?:CmdOrCtrl|Ctrl|Alt|Shift)\+){0,4}(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|Up|Down|Left|Right|Return|Plus|Space|Backspace|[-,.?=])$/;
const text = value => typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").slice(0, 120) : "";

function entries(items, send, depth) {
  if (!Array.isArray(items) || depth > 4) return [];
  return items.slice(0, 200).flatMap(item => {
    if (item?.type === "separator") return [{type: "separator"}];
    const label = text(item?.label).replace(/&/g, "&&");
    if (!label) return [];
    if (Array.isArray(item.items)) return [{label, enabled: item.enabled !== false, submenu: entries(item.items, send, depth + 1)}];
    // Copy and paste belong to text fields too, so these entries are never grey.
    if (roles.has(item.role)) return [{label, role: item.role}];
    if (typeof item.id !== "string" || !item.id.startsWith("[") || item.id.length > 600) return [];
    const id = item.id;
    return [{label, enabled: item.enabled !== false, ...(typeof item.checked === "boolean" ? {type: "checkbox", checked: item.checked} : {}),
      ...(accelerator.test(item.accelerator ?? "") ? {accelerator: item.accelerator} : {}), click: () => send(id)}];
  });
}
/** menus: [{label, items}] from the window; send(id) runs an entry there. */
function menuTemplate(menus, send) {
  if (!Array.isArray(menus)) return [];
  return menus.slice(0, 12).map(menu => ({label: text(menu?.label), submenu: entries(menu?.items, send, 0)})).filter(menu => menu.label && menu.submenu.length);
}
module.exports = {menuTemplate};
