// Answers of the AI helper come with light Markdown: paragraphs, bold, lists, headings, code, tables and links. Turned into
// elements, never into HTML. A link only works when its address is known: a place in the program (pgb:live) or one that the
// caller lists, because a language model also invents addresses.
const el = (tag, text = "") => { const node = document.createElement(tag); if (text) node.textContent = text; return node; };
/** Pure: text → blocks [{type: "p"|"h"|"ul"|"ol"|"quote"|"code"|"table", …}]; a list keeps the lists inside it in subs[index of the item]. */
export function blocksOf(text) {
  const blocks = [];
  let list = null, code = null;
  for (const line of String(text ?? "").replaceAll("\r", "").split("\n")) {
    if (/^\s*```/.test(line)) { if (code) { blocks.push(code); code = null; } else { code = {type: "code", lines: []}; list = null; } continue; }
    if (code) { code.lines.push(line); continue; }
    const bullet = /^(\s*)(?:([-*•–])|(\d{1,3})[.)])\s+(.*)$/.exec(line), head = /^\s*#{1,6}\s+(.*)$/.exec(line), row = /^\s*\|(.+)\|\s*$/.exec(line), quote = /^\s*>\s?(.*)$/.exec(line);
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { list = null; blocks.push({type: "gap"}); continue; }
    if (row) {
      const cells = row[1].split("|").map(cell => cell.trim());
      if (cells.every(cell => /^:?-{2,}:?$/.test(cell))) continue;
      if (blocks.at(-1)?.type === "table" && !list) blocks.at(-1).rows.push(cells); else blocks.push({type: "table", rows: [cells]});
      list = null;
    } else if (bullet) {
      const type = bullet[2] ? "ul" : "ol", start = Number(bullet[3]) || 1;
      if (list && list.items.length && (bullet[1].length >= 2 || type === "ul" && list.type === "ol" && bullet[1].length)) {
        // Indented: belongs to the item above.
        const subs = list.subs ??= {}, at = list.items.length - 1, inner = subs[at] ??= {type, start, items: []};
        inner.items.push(bullet[4]);
        continue;
      }
      if (!list || list.type !== type) { list = {type, start, items: []}; blocks.push(list); }
      list.items.push(bullet[4]);
    } else if (!line.trim()) { if (["p", "quote"].includes(blocks.at(-1)?.type)) blocks.push({type: "gap"}); }
    else if (head) { list = null; blocks.push({type: "h", text: head[1]}); }
    else if (quote) { list = null; const before = blocks.at(-1); if (before?.type === "quote") before.text += `\n${quote[1]}`; else blocks.push({type: "quote", text: quote[1]}); }
    else if (list && /^\s{2,}/.test(line)) list.items[list.items.length - 1] += ` ${line.trim()}`;
    else { list = null; const before = blocks.at(-1); if (before?.type === "p") before.text += `\n${line.trim()}`; else blocks.push({type: "p", text: line.trim()}); }
  }
  if (code) blocks.push(code);
  return blocks.filter(({type}) => type !== "gap");
}
const pattern = /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\[[^\][\n]{1,200}\]\((?:https?:\/\/|pgb:)[^\s()]*(?:\([^\s()]*\)[^\s()]*)*\)|https?:\/\/[^\s<>()"“”]+(?:\([^\s()]*\)[^\s<>()"“”]*)*|\[\d{1,2}\]|(?<![\p{L}\p{N}*])\*[^\s*][^*\n]*(?<!\s)\*(?![\p{L}\p{N}*]))/u;
/** Pure: one line → [{type: "text"|"strong"|"em"|"code"|"link"|"mark", text, url?}]. A mark is the number of a source: [1]. */
export function inlineOf(text) {
  const parts = [], add = part => { const before = parts.at(-1); if (part.type === "text" && before?.type === "text") before.text += part.text; else if (part.text) parts.push(part); };
  for (const part of String(text ?? "").split(pattern)) {
    if (!part) continue;
    const link = /^\[([^\]]+)\]\(((?:https?:\/\/|pgb:).+)\)$/.exec(part);
    if (link) add({type: "link", text: link[1].replace(/\*\*|__|`/g, ""), url: link[2]});
    else if (/^\[\d{1,2}\]$/.test(part)) add({type: "mark", text: part.slice(1, -1)});
    else if (/^https?:\/\//.test(part)) { const url = part.replace(/[.,;:!?…]+$/, ""); add({type: "link", text: url, url, bare: true}); add({type: "text", text: part.slice(url.length)}); }
    else if (/^(\*\*|__).+\1$/s.test(part)) add({type: "strong", text: part.slice(2, -2)});
    else if (/^`.+`$/s.test(part)) add({type: "code", text: part.slice(1, -1)});
    else if (/^\*[^*]+\*$/.test(part)) add({type: "em", text: part.slice(1, -1)});
    else add({type: "text", text: part.replaceAll("**", "")});
  }
  return parts;
}
const plainLine = text => inlineOf(text).map(part => part.type === "mark" ? `[${part.text}]` : part.type === "link" && !part.bare && !part.url.startsWith("pgb:") ? `${part.text} (${part.url})` : part.text).join("");
/** Without the marks, for the clipboard and for lists; table cells stand apart with tabs. */
export const plainText = text => blocksOf(text).map(block => {
  if (block.type === "code") return block.lines.join("\n");
  if (block.type === "table") return block.rows.map(cells => cells.map(plainLine).join("\t")).join("\n");
  const lines = (list, gap = "") => list.items.flatMap((item, index) => [`${gap}${list.type === "ol" ? `${list.start + index}.` : "•"} ${plainLine(item)}`, ...(list.subs?.[index] ? lines(list.subs[index], `${gap}   `) : [])]);
  return block.items ? lines(block).join("\n") : block.text.split("\n").map(plainLine).join("\n");
}).join("\n\n");
const sameUrl = (one, two) => { try { return new URL(one).href.replace(/\/$/, "") === new URL(two).href.replace(/\/$/, ""); } catch { return false; } };
/**
 * links: {open(url), known: [addresses that may be opened], sources: [{title, url}] for the numbers in square brackets}.
 */
function inline(node, text, links = {}) {
  const {open = null, known = [], sources = []} = links, anchor = (label, url, title) => {
    const link = el("a", label);
    link.href = url.startsWith("pgb:") ? "#" : url;
    link.title = title ?? (url.startsWith("pgb:") ? "" : url);
    link.addEventListener("click", event => { event.preventDefault(); open(url); });
    return link;
  };
  for (const part of inlineOf(text)) {
    if (part.type === "text") node.append(part.text);
    else if (part.type === "mark") { const source = sources[Number(part.text) - 1]; if (source && open) { const mark = anchor(part.text, source.url, source.title); mark.className = "pgb-helper-mark"; node.append(mark); } else node.append(`[${part.text}]`); }
    else if (part.type === "link") {
      if (open && (/^pgb:[a-z-]{2,20}$/.test(part.url) || [...known, ...sources.map(({url}) => url)].some(url => sameUrl(url, part.url)))) node.append(anchor(part.text, part.url));
      else node.append(part.bare || part.url.startsWith("pgb:") ? part.text : `${part.text} (${part.url})`);
    } else node.append(el(part.type, part.text));
  }
  return node;
}
export function richText(text, links) {
  const box = el("div");
  box.className = "pgb-helper-text";
  box.dataset.localized = "";
  const listOf = block => { const list = el(block.type); if (block.type === "ol" && block.start > 1) list.start = block.start; list.append(...block.items.map((item, index) => { const line = inline(el("li"), item, links); if (block.subs?.[index]) line.append(listOf(block.subs[index])); return line; })); return list; };
  for (const block of blocksOf(text)) {
    if (block.type === "p") box.append(inline(el("p"), block.text, links));
    else if (block.type === "h") box.append(inline(el("h4"), block.text, links));
    else if (block.type === "quote") box.append(inline(el("blockquote"), block.text, links));
    else if (block.type === "code") box.append(el("pre", block.lines.join("\n")));
    else if (block.type === "table") { const wrap = el("div"), table = el("table"); wrap.className = "pgb-helper-table"; block.rows.forEach((cells, index) => { const row = el("tr"); row.append(...cells.map(cell => inline(el(index || block.rows.length < 2 ? "td" : "th"), cell, links))); table.append(row); }); wrap.append(table); box.append(wrap); }
    else box.append(listOf(block));
  }
  return box;
}
