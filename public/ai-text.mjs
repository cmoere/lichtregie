// Answers of the language model come with light Markdown: bold, lists, headings, code. Turned into elements, never into HTML.
const el = (tag, text = "") => { const node = document.createElement(tag); if (text) node.textContent = text; return node; };
/** Pure: text → blocks [{type: "p"|"h"|"ul"|"ol"|"code"|"table", …}], for tests and for the page. */
export function blocksOf(text) {
  const blocks = [];
  let list = null, code = null;
  for (const line of String(text ?? "").replaceAll("\r", "").split("\n")) {
    if (/^\s*```/.test(line)) { if (code) { blocks.push(code); code = null; } else { code = {type: "code", lines: []}; list = null; } continue; }
    if (code) { code.lines.push(line); continue; }
    const bullet = /^(\s*)(?:([-*•])|(\d{1,3})[.)])\s+(.*)$/.exec(line), head = /^\s*#{1,6}\s+(.*)$/.exec(line), row = /^\s*\|(.+)\|\s*$/.exec(line);
    if (row) {
      const cells = row[1].split("|").map(cell => cell.trim());
      if (cells.every(cell => /^:?-{2,}:?$/.test(cell))) continue;
      if (blocks.at(-1)?.type === "table" && !list) blocks.at(-1).rows.push(cells); else blocks.push({type: "table", rows: [cells]});
      list = null;
    } else if (bullet) {
      const type = bullet[2] ? "ul" : "ol";
      if (!list || list.type !== type && !bullet[1]) { list = {type, start: Number(bullet[3]) || 1, items: []}; blocks.push(list); }
      list.items.push(bullet[4]);
    } else if (!line.trim()) { if (blocks.at(-1)?.type === "p") blocks.push({type: "gap"}); }
    else if (head) { list = null; blocks.push({type: "h", text: head[1]}); }
    else if (list && /^\s{2,}/.test(line)) list.items[list.items.length - 1] += ` ${line.trim()}`;
    else { list = null; const before = blocks.at(-1); if (before?.type === "p") before.text += `\n${line.trim()}`; else blocks.push({type: "p", text: line.trim()}); }
  }
  if (code) blocks.push(code);
  return blocks.filter(({type}) => type !== "gap");
}
/** Without the marks, for the clipboard and for lists; table cells stand apart with tabs. */
export const plainText = text => blocksOf(text).map(block => block.type === "code" ? block.lines.join("\n") : (block.type === "table" ? block.rows.map(cells => cells.join("\t")).join("\n") : block.items ? block.items.map((item, index) => `${block.type === "ol" ? `${block.start + index}.` : "•"} ${item}`).join("\n") : block.text).replace(/\*\*|__|`/g, "")).join("\n\n");
function inline(node, text) {
  for (const part of text.split(/(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`)/)) {
    if (!part) continue;
    if (/^(\*\*|__).+\1$/s.test(part)) node.append(el("strong", part.slice(2, -2)));
    else if (/^`.+`$/.test(part)) node.append(el("code", part.slice(1, -1)));
    else node.append(part.replaceAll("**", ""));
  }
  return node;
}
export function richText(text) {
  const box = el("div");
  box.className = "pgb-helper-text";
  box.dataset.localized = "";
  for (const block of blocksOf(text)) {
    if (block.type === "p") box.append(inline(el("p"), block.text));
    else if (block.type === "h") box.append(inline(el("h4"), block.text));
    else if (block.type === "code") box.append(el("pre", block.lines.join("\n")));
    else if (block.type === "table") { const wrap = el("div"), table = el("table"); wrap.className = "pgb-helper-table"; block.rows.forEach((cells, index) => { const row = el("tr"); row.append(...cells.map(cell => inline(el(index || block.rows.length < 2 ? "td" : "th"), cell))); table.append(row); }); wrap.append(table); box.append(wrap); }
    else { const list = el(block.type); if (block.type === "ol" && block.start > 1) list.start = block.start; list.append(...block.items.map(item => inline(el("li"), item))); box.append(list); }
  }
  return box;
}
