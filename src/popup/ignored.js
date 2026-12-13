import { element } from "./dom.js";

export const renderIgnored = ({ site, query, limit, onRestore }) => {
  element("count").textContent = site.ignored.length;
  element("undo").disabled = !site.ignored.length;
  element("clear").hidden = !site.ignored.length;
  const items = [...site.ignored]
    .reverse()
    .filter((item) => item.title.toLowerCase().includes(query));
  element("ignored").replaceChildren();
  for (const item of items.slice(0, limit)) {
    const row = document.createElement("li");
    const copy = document.createElement("div");
    copy.className = "item-copy";
    const title = document.createElement("span");
    title.className = "title";
    title.textContent = item.title;
    title.title = item.title;
    const date = document.createElement("span");
    date.className = "date";
    date.textContent = `Ignored ${new Date(item.at).toLocaleDateString()}`;
    const restore = document.createElement("button");
    restore.className = "quiet";
    restore.textContent = "Restore";
    restore.setAttribute("aria-label", `Restore ${item.title}`);
    restore.onclick = () => onRestore(item.key);
    copy.append(title, date);
    row.append(copy, restore);
    element("ignored").append(row);
  }
  if (!items.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = query
      ? "No matching listings."
      : "Nothing ignored yet. Your next search starts fresh.";
    element("ignored").append(empty);
  }
  element("more").hidden = items.length <= limit;
};
