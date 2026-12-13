import { element } from "./dom.js";

import { validateRule } from "../shared/validation.js";

export const renderRules = ({ site, onSave, onDelete, action }) => {
  element("rule-count").textContent = site.rules.length;
  element("rules").replaceChildren();
  for (const rule of site.rules) {
    const form =
      element("rule-template").content.firstElementChild.cloneNode(true);
    for (const name of ["name", "selector", "linkSelector", "attribute"])
      form.elements[name].value = rule[name];
    form.elements.mode.value = rule.mode;

    const fields = () => {
      form.querySelector(".link-field").hidden =
        form.elements.mode.value !== "link";
      form.querySelector(".attribute-field").hidden =
        form.elements.mode.value !== "attribute";
    };

    form.onchange = fields;
    fields();
    form.onsubmit = action(async (event) => {
      event.preventDefault();
      const updated = validateRule({
        id: rule.id,
        ...Object.fromEntries(new FormData(form)),
      });
      document.querySelector(updated.selector);
      if (updated.mode === "link")
        document.querySelector(updated.linkSelector || "a[href]");
      await onSave(updated);
    });
    form.querySelector(".delete").onclick = () => onDelete(rule.id);
    element("rules").append(form);
  }
  if (!site.rules.length)
    element("rules").textContent = "Choose an item pattern to get started.";
};
