import { inferCard, learnPattern } from "./patterns.js";

import { identity } from "../shared/identity.js";

export const createPicker = ({ ui, onChange, onSave }) => {
  const { host, sheet, panel, outline, notify } = ui;
  let picking = false;
  let selected = null;
  let candidate = null;
  let rule = null;
  const previewed = new Set();

  const updateOutline = () => {
    const target = selected || candidate;
    if (!target || !picking) {
      outline.style.display = "none";
      return;
    }
    const rect = target.getBoundingClientRect();
    Object.assign(outline.style, {
      display: "block",
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
  };

  const clearPreview = () => {
    for (const card of previewed)
      card.removeAttribute("data-dom-ignorer-preview");
    previewed.clear();
  };

  const stopPicker = () => {
    picking = false;
    selected = null;
    candidate = null;
    rule = null;
    panel.hidden = true;
    clearPreview();
    updateOutline();
    onChange();
  };

  const startPicker = () => {
    stopPicker();
    picking = true;
    panel.hidden = false;
    panel.innerHTML =
      '<div class="eyebrow">SEEN IT / NEW PATTERN</div><h2>Show me one item.</h2><p>Click the outline of a single item. We’ll use its structure to find matching items across the page and give each an Ignore button.</p><p>Escape cancels at any time.</p><button id="cancel">Cancel</button>';
    panel.querySelector("#cancel").onclick = stopPicker;
    onChange();
  };

  const choose = (target) => {
    if (
      !target ||
      target === document.body ||
      target === document.documentElement
    )
      return;
    selected = target;
    rule = {
      id: crypto.randomUUID(),
      name: "Items",
      ...learnPattern(target),
      attribute: "",
    };
    panel.innerHTML = `<div class="eyebrow">SEEN IT / PREVIEW PATTERN</div><h2>Match this item’s outline.</h2><p>Every outlined item will get an Ignore button, including matching items loaded later. Adjust the boundary to cover one whole item.</p>
      <div class="row"><button id="larger">Larger card</button><button id="smaller">Smaller card</button><button id="again">Pick again</button></div>
      <label>Pattern name<input id="name" maxlength="120" value="Items"></label>
      <details><summary>Matching settings</summary><label>Card selector<input id="selector" class="code"></label>
      <label>Identify each listing by<select id="mode"><option value="link">Listing link</option><option value="attribute">Card attribute / ID</option><option value="text">Exact card text</option></select></label>
      <label id="linkLabel">Link inside the card<input id="linkSelector" class="code"></label>
      <label id="attributeLabel">Attribute on the card<input id="attribute" class="code" placeholder="data-id"></label></details>
      <p id="count" role="status"></p><p id="sample"></p><div class="row"><button class="primary" id="save">Use this pattern</button><button id="cancel">Cancel</button></div>`;
    for (const name of ["selector", "mode", "linkSelector", "attribute"]) {
      const input = panel.querySelector(`#${name}`);
      input.value = rule[name];
      input.oninput = () => {
        rule[name] = input.value;
        preview();
      };
    }
    panel.querySelector("#name").oninput = (event) => {
      rule.name = event.target.value;
    };
    panel.querySelector("#larger").onclick = () =>
      choose(selected.parentElement);
    panel.querySelector("#smaller").onclick = () =>
      choose(selected.firstElementChild);
    panel.querySelector("#larger").disabled =
      selected.parentElement === document.body;
    panel.querySelector("#smaller").disabled = !selected.firstElementChild;
    panel.querySelector("#again").onclick = startPicker;
    panel.querySelector("#cancel").onclick = stopPicker;
    panel.querySelector("#save").onclick = async () => {
      const button = panel.querySelector("#save");
      button.disabled = true;
      try {
        const savedSite = await onSave(rule);
        stopPicker();
        notify(
          savedSite.paused
            ? "Pattern saved. Resume this site from the popup to ignore items."
            : "Pattern saved. Every matching item now has an Ignore button.",
        );
      } catch (error) {
        button.disabled = false;
        notify(error.message);
      }
    };
    preview();
    updateOutline();
  };

  const preview = () => {
    clearPreview();
    const count = panel.querySelector("#count");
    const save = panel.querySelector("#save");
    panel.querySelector("#linkLabel").hidden = rule.mode !== "link";
    panel.querySelector("#attributeLabel").hidden = rule.mode !== "attribute";
    panel.querySelector("#sample").textContent = "";
    try {
      const cards = [...document.querySelectorAll(rule.selector)];
      if (
        cards.some(
          (card) =>
            card === document.body || card.contains(host) || card === sheet,
        )
      )
        throw new Error("Choose a listing card, not the whole page.");
      const keys = cards.map((card) => identity(card, rule, location.href));
      const unique = new Set(keys.filter(Boolean));
      for (const card of cards) {
        card.setAttribute("data-dom-ignorer-preview", "true");
        previewed.add(card);
      }
      count.className = "";
      count.textContent = `${cards.length} cards · ${unique.size} distinct identities${keys.includes(null) ? " · some cards have missing or multiple identities and will be skipped" : ""}. ${rule.mode === "text" ? "Text changes will count as a new listing." : "Duplicate identities will be ignored together."}`;
      panel.querySelector("#sample").textContent =
        keys.find(Boolean) ||
        "No identity found. Adjust the matching settings.";
      save.disabled = unique.size === 0;
    } catch (error) {
      count.className = "error";
      count.textContent = error.message;
      save.disabled = true;
    }
  };

  document.addEventListener(
    "pointerover",
    (event) => {
      if (!picking || selected || event.composedPath().includes(host)) return;
      candidate = inferCard(event.target);
      updateOutline();
    },
    true,
  );
  document.addEventListener(
    "click",
    (event) => {
      if (!picking || event.composedPath().includes(host)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!selected) choose(candidate || inferCard(event.target));
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (picking && event.key === "Escape") {
        event.preventDefault();
        stopPicker();
      }
    },
    true,
  );

  return { start: startPicker, updateOutline, isActive: () => picking };
};
